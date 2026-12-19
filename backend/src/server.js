import 'dotenv/config';
import { createApp } from './app.js';
import { telegramConfigured } from './telegram.js';

const port = Number(process.env.PORT || 10000);
const app = createApp();

app.listen(port, () => {
  console.log(`Nandi Project API listening on port ${port}`);
  console.log(
    telegramConfigured()
      ? 'Telegram notifications: configured.'
      : 'Telegram notifications: NOT configured (set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID). Submissions will be stored in memory and reported as not delivered.',
  );
});
