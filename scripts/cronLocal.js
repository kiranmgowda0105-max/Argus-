// Local development: call /api/cron/check-trips on the dev server every minute, like cron-job.org does
// in production. Run it next to `npm run dev`.  Stop with Ctrl+C.
//
//   npm run cron:local
const url = process.argv[2] || 'http://localhost:5173/api/cron/check-trips';
const secret = process.env.CRON_SECRET;
if (!secret) {
  console.error('CRON_SECRET is not set in .env');
  process.exit(1);
}
async function tick() {
  try {
    const res = await fetch(url, { headers: { 'x-cron-secret': secret } });
    console.log(new Date().toLocaleTimeString(), res.status, await res.text());
  } catch (err) {
    console.error(new Date().toLocaleTimeString(), 'failed:', err.message, '(is npm run dev running?)');
  }
}
tick();
setInterval(tick, 60000);
