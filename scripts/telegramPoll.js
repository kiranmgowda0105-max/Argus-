// Local development without deploying: fetch bot messages from Telegram ("long polling") and pass
// them to the same code the webhook uses, so contacts can link from a phone while the app runs on
// localhost.  Stop with Ctrl+C.
//
//   npm run telegram:poll
//
// Telegram allows EITHER a webhook OR polling. If a webhook is set, this script tells you how to remove it.
import { telegram } from '../api/_lib/telegram.js';
import { handleUpdate } from '../api/telegram/webhook.js';

const me = await telegram('getMe', {});
const info = await telegram('getWebhookInfo', {});
if (info.url) {
  console.error(`A webhook is set (${info.url}), so polling is not allowed.\nRun  npm run telegram:webhook -- --delete  first (and set it again after testing).`);
  process.exit(1);
}
console.log(`Listening for messages to @${me.username}… (Ctrl+C to stop)`);
let offset = 0;
for (;;) {
  try {
    const updates = await telegram('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] });
    for (const u of updates) {
      offset = u.update_id + 1;
      console.log(`← ${u.message?.from?.first_name ?? '?'}: ${u.message?.text ?? '(no text)'}`);
      await handleUpdate(u).catch((err) => console.error('  error:', err.message));
    }
  } catch (err) {
    console.error('Polling error:', err.message);
    await new Promise((r) => setTimeout(r, 5000));
  }
}
