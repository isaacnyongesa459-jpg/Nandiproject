# Security policy

## Secret handling

- The Telegram bot token and chat ID exist **only** as server-side environment variables
  on the Render backend service (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`) or in an
  untracked local `backend/.env`.
- Never commit `.env` files, bot tokens, passwords, OTPs, or recovery codes, and never
  place Telegram credentials in frontend code or public API responses.
- If a token is ever exposed, revoke it with BotFather (`/revoke`) and set the new value
  in Render's Environment dashboard.

## Application protections

- Helmet security headers, CORS restricted to `FRONTEND_ORIGIN` (plus localhost for
  development), JSON body size limits, and per-IP rate limiting on submissions.
- Every page payload is validated with Zod (required fields, length caps, unknown keys
  stripped). User input is HTML-escaped before it is sent to Telegram.
- Respondents are identified by a transparent random ID (`NP-XXXXXXXX`); no device
  fingerprinting and no collection beyond the form's intended fields.
- Idempotency keys prevent duplicate notifications from network retries without blocking
  intentional repeat submissions.
- Submitted data is transmitted to the project administrator via Telegram (disclosed in
  the consent notice) and held only in backend memory with a 24-hour TTL.

## Reporting

Report suspected credential exposure or abuse to the project administrator immediately so
the bot token can be rotated and the Render environment updated.
