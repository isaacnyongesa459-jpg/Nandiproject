# Nandi Project

A mobile-first, four-page information and preferences form. **Each page is submitted
immediately** when the respondent presses Next, and the project administrator receives a
Telegram notification for every page — plus a complete summary on Page 4. Page 4 can be
submitted repeatedly; every intentional submission is its own event with its own
notification, and previous submissions are never overwritten.

Rebuilt from scratch (v2) in the same repository, on the same Render services, with the
same Telegram bot.

## The four pages

| Page | Route | Fields |
| --- | --- | --- |
| 1 · Basics | `/page-1` | First name\*, last name\*, nickname, age or age range, gender, country of residence\* |
| 2 · Place | `/page-2` | Country\*, calling code, region/state/province, city, ZIP/postal code, preferred language, time zone |
| 3 · Favourites | `/page-3` | Favourite colour, city, country, animal or pet, food, music genre, sport, hobbies, season |
| 4 · More | `/page-4` | Educational level, occupation, personal interests, favourite technology, preferred social activities, additional comments, plus a full review |

\* required; everything else is optional and labelled.

## How submission works

1. **Page 1** creates a transparent respondent ID (`NP-XXXXXXXX`) and immediately sends a
   Telegram notification with the respondent ID, nickname, page, answers, and timestamp.
2. **Pages 2–3** reuse the same respondent ID and notify Telegram immediately on each Next.
   Re-submitting a page updates it and sends an "updated" notification.
3. **Page 4** sends a complete summary of all four pages. It can be submitted **multiple
   times**: each intentional submission gets a unique event ID (`EV-XXXXXXXX`), its own
   timestamp and Telegram message, and increments the submission count.
4. Accidental network retries are deduplicated with an `Idempotency-Key` header (the
   frontend generates one key per intentional submit and reuses it only for its automatic
   retry), so duplicates never block genuine repeat submissions.

If Telegram is not configured or unreachable, answers are still accepted and stored, and
the API/frontend honestly report `telegramDelivered: false` instead of pretending success.

## Architecture

- `frontend/` — React + Vite. Four real routed pages (`/page-1` … `/page-4`, deep-linkable
  through the static-site rewrite), progress indicator, light/dark themes, answers kept in
  `sessionStorage`, route guards so pages cannot be skipped.
- `backend/` — Node 20 + Express. Helmet, CORS restricted to `FRONTEND_ORIGIN` (plus local
  dev origins), rate limiting, Zod validation per page, idempotency cache, Telegram Bot API
  via `fetch` with timeout and one retry.
- `render.yaml` — the existing Render Blueprint: `nandi-project-api` (Web Service,
  root `backend`, `npm ci`, `npm start`, health `/health`) and `nandi-project-frontend`
  (Static Site, root `frontend`, `npm ci && npm run build`, publish `dist`, rewrite
  `/* → /index.html`). Service names and structure are unchanged, so the existing services
  simply redeploy from `main`.

Respondent state is held in backend memory with a 24-hour TTL; a restart clears incomplete
sessions (the frontend then asks the respondent to start again from Page 1). Telegram is
the durable record of everything submitted. Render Free services can sleep after
inactivity, so the first request after idle may be slow.

## Environment variables

Values live **only** in Render (or an untracked local `.env`). Never commit them.

Backend (`nandi-project-api`):

| Variable | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | BotFather token for the existing bot |
| `TELEGRAM_CHAT_ID` | Destination chat for notifications |
| `FRONTEND_ORIGIN` | Exact deployed frontend origin (comma-separate multiple) |
| `PORT` | Provided by Render; defaults to `10000` locally |

Frontend (`nandi-project-frontend`):

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Backend URL, e.g. `https://nandi-project-api.onrender.com` (also the production fallback if unset) |

## Local development

```bash
npm install
cp backend/.env.example backend/.env   # fill in local values; never commit
npm run dev                            # API :10000, frontend :5173
```

## API

- `GET /health` → `{ status: "ok", telegramConfigured: boolean }` (no secrets).
- `POST /api/respondents/page/1` — body `{ consent: true, data: { …page 1 fields } }`.
  Creates the respondent, notifies Telegram, returns `{ respondentId, telegramDelivered, … }`.
- `POST /api/respondents/:respondentId/page/:page` — pages 1–4 for an existing respondent.
  Page 4 responses include `eventId` and `submissionCount`.
- Optional `Idempotency-Key` header deduplicates automatic retries for 10 minutes.

## Privacy

The form shows a consent and privacy notice on Page 1: submitted information is
transmitted immediately to the project administrator through Telegram and used only for
the project's stated purpose. Only the intended fields are collected; respondents are
identified by a transparent respondent ID, not device fingerprinting. Never enter
passwords, payment details, or other sensitive information.

## Testing

```bash
npm test        # backend tests (mocked Telegram): flow, association, repeated
                # Page 4, idempotency, validation, honest failure reporting
npm run build   # frontend production build
```

Use non-sensitive test data when verifying against the deployed services.
