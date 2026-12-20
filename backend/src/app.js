import crypto from 'node:crypto';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { z } from 'zod';
import { PAGES, PAGE_NUMBERS } from './fields.js';
import {
  formatCompleteMessage,
  formatPageMessage,
  sendTelegramMessage,
  telegramConfigured,
} from './telegram.js';

const ID_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no easily-confused characters
const RESPONDENT_TTL_MS = 24 * 60 * 60 * 1000;
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;

function randomId(prefix) {
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (const byte of bytes) suffix += ID_ALPHABET[byte % ID_ALPHABET.length];
  return `${prefix}-${suffix}`;
}

function pageSchema(page) {
  const shape = {};
  for (const field of PAGES[page].fields) {
    const max = field.max ?? 300;
    shape[field.name] = field.required
      ? z.string().trim().min(1, `${field.label} is required`).max(max)
      : z.string().trim().max(max).optional().default('');
  }
  return z.object(shape); // unknown keys are stripped
}

const bodySchema = z.object({
  data: z.record(z.string(), z.unknown()),
  consent: z.boolean().optional(),
});

export function createApp({
  env = process.env,
  sendTelegram = (text) => sendTelegramMessage(text, { env }),
  rateLimitMax = 60,
} = {}) {
  const app = express();
  const respondents = new Map(); // id -> { id, pages:{1..4}, page4Events:[], createdAt, updatedAt }
  const idempotency = new Map(); // key -> { status, body, expiresAt }

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [id, respondent] of respondents) {
      if (now - respondent.updatedAt > RESPONDENT_TTL_MS) respondents.delete(id);
    }
    for (const [key, entry] of idempotency) {
      if (entry.expiresAt < now) idempotency.delete(key);
    }
  }, 10 * 60 * 1000);
  cleanup.unref?.();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render sits behind a proxy
  app.use(helmet());
  app.use(express.json({ limit: '32kb' }));

  const allowedOrigins = new Set(
    [
      ...(env.FRONTEND_ORIGIN || '').split(',').map((value) => value.trim()).filter(Boolean),
      'http://localhost:5173',
      'http://localhost:4173',
    ],
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) return callback(null, true);
        return callback(new Error('Origin not allowed by CORS'));
      },
    }),
  );

  const submissionLimiter = rateLimit({
    windowMs: 10 * 60 * 1000,
    max: rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many submissions. Please wait a few minutes and try again.' },
  });

  app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'nandi-project-api', telegramConfigured: telegramConfigured(env) });
  });

  app.get('/', (req, res) => {
    res.json({
      service: 'Nandi Project API',
      health: '/health',
      submit: 'POST /api/respondents/page/1, then POST /api/respondents/:respondentId/page/:page',
    });
  });

  async function handlePageSubmit(req, res, { respondent, page, isNewRespondent = false }) {
    const parsedBody = bodySchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      return res.status(400).json({ error: 'Request body must include a "data" object.' });
    }
    if (isNewRespondent && parsedBody.data.consent !== true) {
      return res.status(400).json({ error: 'Consent is required before submitting.' });
    }
    const parsedPage = pageSchema(page).safeParse(parsedBody.data.data);
    if (!parsedPage.success) {
      return res.status(400).json({
        error: 'Please check the highlighted fields.',
        issues: parsedPage.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    if (page > 1 && !respondent.pages[page - 1]) {
      return res.status(409).json({
        error: `Page ${page - 1} has not been submitted yet for this respondent. Please complete it first.`,
      });
    }

    // Idempotency: an automatic network retry reuses the same key and must
    // not create a second Telegram message. A new intentional submit uses a
    // new key and is always accepted.
    const idempotencyKey = req.get('Idempotency-Key');
    const cacheKey = idempotencyKey ? `${req.method} ${req.path} ${idempotencyKey}` : null;
    if (cacheKey) {
      const cached = idempotency.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return res.status(cached.status).json({ ...cached.body, idempotentReplay: true });
      }
    }

    const updated = Boolean(respondent.pages[page]) && page < 4;
    respondent.pages[page] = parsedPage.data;
    respondent.updatedAt = Date.now();

    let event = null;
    let message;
    if (page === 4) {
      event = {
        id: randomId('EV'),
        count: respondent.page4Events.length + 1,
        submittedAt: new Date().toISOString(),
        data: parsedPage.data,
      };
      respondent.page4Events.push(event);
      message = formatCompleteMessage({ respondent, event });
    } else {
      message = formatPageMessage({ respondent, page, updated });
    }

    const telegram = await sendTelegram(message);
    if (!telegram.delivered) {
      console.error(
        `Telegram delivery failed respondent=${respondent.id} page=${page} reason=${telegram.reason || 'unknown'} status=${telegram.status || '-'} detail=${telegram.detail || '-'}`,
      );
    }

    const body = {
      ok: true,
      respondentId: respondent.id,
      page,
      status: page === 4 ? 'complete' : updated ? 'updated' : 'received',
      telegramDelivered: telegram.delivered,
      ...(telegram.delivered
        ? {}
        : { telegramError: telegram.reason || 'unknown', ...(telegram.status ? { telegramStatus: telegram.status } : {}) }),
      ...(event ? { eventId: event.id, submissionCount: event.count } : {}),
      message: telegram.delivered
        ? page === 4
          ? 'Your complete response was submitted. Thank you!'
          : `Page ${page} received.`
        : 'Your answers were saved, but the Telegram notification could not be delivered right now. The project administrator may not see this page yet.',
    };
    if (cacheKey) {
      idempotency.set(cacheKey, { status: 200, body, expiresAt: Date.now() + IDEMPOTENCY_TTL_MS });
    }
    return res.json(body);
  }

  // Page 1 creates the respondent.
  app.post('/api/respondents/page/1', submissionLimiter, async (req, res, next) => {
    try {
      const respondent = {
        id: randomId('NP'),
        pages: {},
        page4Events: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      respondents.set(respondent.id, respondent);
      const result = await handlePageSubmit(req, res, { respondent, page: 1, isNewRespondent: true });
      // Do not keep empty respondents from rejected first submissions.
      if (!respondent.pages[1]) respondents.delete(respondent.id);
      return result;
    } catch (error) {
      return next(error);
    }
  });

  // Pages 1 (update) through 4 for an existing respondent.
  app.post('/api/respondents/:respondentId/page/:page', submissionLimiter, async (req, res, next) => {
    try {
      const page = Number(req.params.page);
      if (!PAGE_NUMBERS.includes(page)) {
        return res.status(404).json({ error: 'Page must be between 1 and 4.' });
      }
      const respondent = respondents.get(req.params.respondentId);
      if (!respondent) {
        return res.status(404).json({
          error:
            'This respondent session was not found. It may have expired or the server restarted. Please start again from Page 1.',
        });
      }
      return await handlePageSubmit(req, res, { respondent, page });
    } catch (error) {
      return next(error);
    }
  });

  app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((error, req, res, next) => {
    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body must be valid JSON.' });
    }
    if (error?.message === 'Origin not allowed by CORS') {
      return res.status(403).json({ error: 'Origin not allowed.' });
    }
    console.error('Unhandled error:', error);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  app.locals.respondents = respondents; // exposed for tests/diagnostics only
  return app;
}
