import { PAGES, PAGE_NUMBERS } from './fields.js';

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function formatTimestamp(date = new Date()) {
  const eat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Nairobi',
    dateStyle: 'medium',
    timeStyle: 'medium',
  }).format(date);
  return `${eat} EAT (${date.toISOString()})`;
}

function answerLines(pageNumber, data = {}) {
  return PAGES[pageNumber].fields
    .map((field) => {
      const value = String(data[field.name] ?? '').trim();
      return `<b>${escapeHtml(field.label)}:</b> ${escapeHtml(value || 'Not provided')}`;
    })
    .join('\n');
}

export function respondentNickname(respondent) {
  const page1 = respondent.pages[1] || {};
  return String(page1.nickname || page1.firstName || 'Not provided').trim() || 'Not provided';
}

export function formatPageMessage({ respondent, page, updated = false, date = new Date() }) {
  return [
    '<b>NANDI PROJECT — NEW SUBMISSION</b>',
    '',
    `<b>Respondent ID:</b> ${escapeHtml(respondent.id)}`,
    `<b>Page:</b> ${page} of 4 — ${escapeHtml(PAGES[page].title)}`,
    `<b>Nickname:</b> ${escapeHtml(respondentNickname(respondent))}`,
    `<b>Submitted:</b> ${escapeHtml(formatTimestamp(date))}`,
    '',
    answerLines(page, respondent.pages[page]),
    '',
    `<b>Status:</b> Page ${page} ${updated ? 'updated' : 'received'}.`,
  ].join('\n');
}

export function formatCompleteMessage({ respondent, event, date = new Date() }) {
  const sections = PAGE_NUMBERS.map(
    (page) =>
      `<b>— Page ${page} of 4: ${escapeHtml(PAGES[page].title)} —</b>\n${answerLines(page, respondent.pages[page])}`,
  ).join('\n\n');
  return [
    '<b>NANDI PROJECT — COMPLETE SUBMISSION</b>',
    '',
    `<b>Respondent ID:</b> ${escapeHtml(respondent.id)}`,
    `<b>Event ID:</b> ${escapeHtml(event.id)}`,
    `<b>Page 4 submission #:</b> ${event.count}`,
    `<b>Nickname:</b> ${escapeHtml(respondentNickname(respondent))}`,
    `<b>Submitted:</b> ${escapeHtml(formatTimestamp(date))}`,
    '',
    sections,
    '',
    '<b>Status:</b> Complete submission received.',
  ].join('\n');
}

export function telegramConfigured(env = process.env) {
  return Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID);
}

/**
 * Send one Telegram message. Never throws: returns an honest result object.
 * The bot token/chat ID come only from server environment variables.
 */
export async function sendTelegramMessage(text, { env = process.env, fetchImpl = fetch } = {}) {
  if (!telegramConfigured(env)) {
    return { delivered: false, reason: 'not_configured' };
  }
  const url = `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`;
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          chat_id: env.TELEGRAM_CHAT_ID,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (response.ok) return { delivered: true };
      const detail = await response.text().catch(() => '');
      // 4xx from Telegram (bad chat id, blocked bot...) will not fix itself.
      if (response.status >= 400 && response.status < 500) {
        return { delivered: false, reason: 'telegram_rejected', status: response.status, detail: detail.slice(0, 200) };
      }
      lastError = new Error(`Telegram HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
  }
  return { delivered: false, reason: 'telegram_unreachable', detail: String(lastError?.message || lastError).slice(0, 200) };
}
