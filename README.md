# Nandi Project

A responsive four-page information and preferences form with secure server-side aggregation and one combined Telegram notification.

## Architecture

- `frontend/`: React + Vite single-page application with responsive light/dark UI.
- `backend/`: Express API with Helmet, CORS, rate limiting, Zod validation, duplicate page protection, and Telegram Bot API integration.
- `render.yaml`: Render Blueprint for both the frontend Static Site and backend Web Service.

The Telegram bot token and chat ID are server-only environment variables. They are never placed in the frontend or repository.

## Local development

```bash
npm install
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
npm run dev
```

Set real Telegram values only in `backend/.env` on a local machine. The frontend runs at `http://localhost:5173`; the API runs at `http://localhost:10000`.

## Render deployment

1. In Render, create a **New Blueprint Instance** and select this GitHub repository. The blueprint creates two services: `nandi-project-frontend` and `nandi-project-api`.
2. The frontend is a Static Site with root directory `frontend`, build command `npm ci && npm run build`, and publish directory `dist`. Its environment variable is `VITE_API_BASE_URL`, set to the deployed backend URL.
3. The backend is a Node Web Service with root directory `backend`, build command `npm ci`, start command `npm start`, and health check path `/health`.
4. Add these environment variables to the backend service in Render's Environment dashboard:
   - `TELEGRAM_BOT_TOKEN`: the token from BotFather.
   - `TELEGRAM_CHAT_ID`: the destination chat ID.
   - `FRONTEND_ORIGIN`: the exact deployed frontend origin, for example `https://your-site.example`.
5. Set `FRONTEND_ORIGIN` to the exact frontend Static Site URL, then deploy both services.
6. Open the frontend Static Site URL for the form. The backend health check is available at `https://YOUR-BACKEND-SERVICE.onrender.com/health` and should return JSON with `status: "ok"`.

Never commit `.env`, bot tokens, passwords, OTPs, or recovery codes. Use the official Render/GitHub authorization screens for account access.

## API

- `GET /health` — deployment health check.
- `POST /api/submissions/1` through `/api/submissions/4` — validates and stores each page in the backend memory for the anonymous submission.
- Pages 1–3 return a successful saved response but do not contact Telegram.
- Page 4 requires Pages 1–3, combines all four pages, and sends exactly one Telegram message.
- The first successful page creates an anonymous submission ID. The ID is returned to the frontend and reused for subsequent pages.

## Testing

```bash
npm test
npm run build
```

For an end-to-end test, configure the Render environment variables, submit all four pages with non-sensitive test data, and verify one combined message in the configured Telegram chat. Do not use real sensitive personal information while testing.

## Privacy and reliability notes

The form asks for voluntary information and clearly marks optional fields. The current four-page aggregation, duplicate protection, and submission association are in-memory because the project does not require persistent storage; an instance restart clears an incomplete submission. Render Free services can sleep after inactivity and may have cold starts, so uninterrupted 24/7 availability is not guaranteed. Use Render logs, service status, and manual redeploy/restart controls when troubleshooting.
