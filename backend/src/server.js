import 'dotenv/config';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';

const app = express();
const port = Number(process.env.PORT || 10000);
const allowedOrigin = process.env.FRONTEND_ORIGIN || true;
const submissions = new Map();
const MAX_FIELD_AGE_MS = 2 * 60 * 60 * 1000;
const MAX_FIELD_LENGTH = 500;

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: allowedOrigin, methods: ['GET', 'POST', 'OPTIONS'] }));
app.use(express.json({ limit: '32kb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false }));

const text = z.string().trim().max(MAX_FIELD_LENGTH).optional().or(z.literal(''));
const pageSchemas = {
  1: z.object({ firstName: z.string().trim().min(1).max(80), lastName: z.string().trim().min(1).max(80), nickname: text, age: text, gender: text, country: z.string().trim().min(1).max(100) }),
  2: z.object({ country: z.string().trim().min(1).max(100), callingCode: text, region: text, city: text, postalCode: text, language: text, timezone: text }),
  3: z.object({ colour: text, city: text, country: text, animal: text, food: text, music: text, sport: text, hobbies: text, season: text }),
  4: z.object({ education: text, occupation: text, interests: text, technology: text, socialActivities: text, comments: text })
};

function getSubmission(id) {
  if (!submissions.has(id)) submissions.set(id, { pages: new Set(), data: {}, createdAt: Date.now(), sent: false, sending: false });
  const record = submissions.get(id);
  if (Date.now() - record.createdAt > MAX_FIELD_AGE_MS) { submissions.delete(id); submissions.set(id, { pages: new Set(), data: {}, createdAt: Date.now(), sent: false, sending: false }); }
  return submissions.get(id);
}

function escapeTelegram(value) {
  return String(value ?? '').replace(/[\\_*[\]()~`>#+\-=|{}.!]/g, '\\$&');
}

const pageLabels = {
  1: ['First name', 'firstName', 'Last name', 'lastName', 'Nickname', 'nickname', 'Age / range', 'age', 'Gender', 'gender', 'Country of residence', 'country'],
  2: ['Country', 'country', 'Calling code', 'callingCode', 'Region / state', 'region', 'City', 'city', 'Postal code', 'postalCode', 'Language', 'language', 'Time zone', 'timezone'],
  3: ['Favourite colour', 'colour', 'Favourite city', 'city', 'Favourite country', 'country', 'Animal / pet', 'animal', 'Food', 'food', 'Music genre', 'music', 'Sport', 'sport', 'Hobbies', 'hobbies', 'Season', 'season'],
  4: ['Educational level', 'education', 'Occupation', 'occupation', 'Interests', 'interests', 'Favourite technology', 'technology', 'Social activities', 'socialActivities', 'Additional comments', 'comments']
};

function formatSection(page, data) {
  const labels = pageLabels[page];
  const fields = [];
  for (let i = 0; i < labels.length; i += 2) fields.push(`*${escapeTelegram(labels[i])}:* ${escapeTelegram(data[labels[i + 1]] || 'Not provided')}`);
  return `*Page ${page}*\n${fields.join('\n')}`;
}

function formatCombinedMessage(submissionId, data) {
  return `*Nandi Project submission*\n*Anonymous ID:* \`${escapeTelegram(submissionId)}\`\n\n${[1, 2, 3, 4].map((page) => formatSection(page, data[page])).join('\n\n')}`;
}

async function sendTelegram(submissionId, data) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId || token === 'replace_with_bot_token') throw new Error('Telegram is not configured on the server');
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: formatCombinedMessage(submissionId, data), parse_mode: 'MarkdownV2' })
  });
  if (!response.ok) throw new Error(`Telegram returned HTTP ${response.status}`);
  const result = await response.json();
  if (!result.ok) throw new Error('Telegram rejected the message');
}

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'nandi-project-api', timestamp: new Date().toISOString() }));

app.post('/api/submissions/:page', async (req, res) => {
  const page = Number(req.params.page);
  if (![1, 2, 3, 4].includes(page)) return res.status(404).json({ error: 'Unknown submission page' });
  const submissionId = typeof req.body?.submissionId === 'string' && /^[a-f0-9-]{20,80}$/i.test(req.body.submissionId) ? req.body.submissionId : crypto.randomUUID();
  const parsed = pageSchemas[page].safeParse(req.body?.data);
  if (!parsed.success) return res.status(400).json({ error: 'Please check the required fields and try again.', details: parsed.error.flatten().fieldErrors });
  const record = getSubmission(submissionId);
  if (record.pages.has(page) || record.sent || record.sending) return res.status(409).json({ error: 'This page or submission has already been submitted.', submissionId });
  if (page > 1 && [1, 2, 3].some((requiredPage) => page > requiredPage && !record.pages.has(requiredPage))) return res.status(409).json({ error: 'Please submit the previous pages before continuing.', submissionId });
  if (page === 4 && [1, 2, 3].some((requiredPage) => !record.pages.has(requiredPage))) return res.status(409).json({ error: 'Please submit the previous pages before completing the final page.', submissionId, missingPages: [1, 2, 3].filter((requiredPage) => !record.pages.has(requiredPage)) });

  record.data[page] = parsed.data;
  record.pages.add(page);
  if (page < 4) return res.status(202).json({ ok: true, submissionId, page, message: 'Page saved. Telegram notification will be sent after Page 4.' });

  record.sending = true;
  try {
    await sendTelegram(submissionId, record.data);
    record.sent = true;
    record.sending = false;
    res.status(201).json({ ok: true, submissionId, page, message: 'Complete submission sent to Telegram.' });
  } catch (error) {
    record.pages.delete(page);
    delete record.data[page];
    record.sending = false;
    console.error(`[telegram] combined submission=${submissionId}`, error.message);
    res.status(502).json({ error: 'The notification service is unavailable. Please try again.' });
  }
});

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) app.listen(port, () => console.log(`Nandi Project API listening on port ${port}`));

export { app, formatCombinedMessage };
