// Tell Telegram where to send bot messages (run once after deploying, handbook Phase 8).
//
//   npm run telegram:webhook -- https://your-app.vercel.app     set the webhook
//   npm run telegram:webhook -- --info                          show the current webhook
//   npm run telegram:webhook -- https://your-app.vercel.app --print   only PRINT the setWebhook URL to open in a browser
//   npm run telegram:webhook -- --delete                        remove it (needed for npm run telegram:poll)
//
// Sends the secret header value that api/telegram/webhook.js checks, so only Telegram can call it.
import { telegram, webhookSecret } from '../api/_lib/telegram.js';

const arg = process.argv[2] || process.env.APP_BASE_URL;
try {
  if (arg === '--info') {
    console.log(await telegram('getWebhookInfo', {}));
  } else if (arg === '--delete') {
    await telegram('deleteWebhook', {});
    console.log('Webhook removed. Telegram now keeps messages until `npm run telegram:poll` fetches them.');
  } else {
    if (!arg || !/^https:\/\//.test(arg)) {
      console.error('Give the public https URL of the app, e.g.  npm run telegram:webhook -- https://argus.vercel.app');
      process.exit(1);
    }
    const url = `${arg.replace(/\/+$/, '')}/api/telegram/webhook`;
    if (process.argv.includes('--print')) {
      const q = new URLSearchParams({ url, secret_token: webhookSecret(), drop_pending_updates: 'true' });
      console.log('Open this URL in a browser (it contains your bot token: do not share or screenshot it):\n');
      console.log(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/setWebhook?${q}`);
      console.log('\nTelegram should answer {"ok":true,"result":true,"description":"Webhook was set"}.');
      process.exit(0);
    }
    await telegram('setWebhook', { url, secret_token: webhookSecret(), allowed_updates: ['message'], drop_pending_updates: true });
    const me = await telegram('getMe', {});
    console.log(`✓ @${me.username} now sends messages to ${url}`);
  }
} catch (err) {
  console.error('✗', err.message);
  process.exit(1);
}
