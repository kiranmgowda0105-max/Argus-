// End-to-end Ride Mode check (handbook 13.4) against the running dev server and the real database.
//
//   npm run dev            (in one terminal)
//   npm run check:ride     (in another)
//
// Creates a temporary user, drives one ride through every API call (start, ping, deviation,
// "Are you OK?", timeout, missed-ETA cron alert exactly once, SOS, reached, rating, 7-day cleanup),
// then deletes the user and everything they created. Waiting times (2 min, ETA, 7 days) are
// skipped by moving timestamps back in the database with the service role.
// No real messages are sent: the temporary contacts are not linked to Telegram, and the retry checks
// replace Telegram with a fake one inside this script.

import { createClient } from '@supabase/supabase-js';
import { trimLineEnds } from '../src/lib/tripMonitor.js';
import { notifyContacts, retryAlerts } from '../api/_lib/alerts.js';

const BASE = process.argv[2] || 'http://localhost:5173';
const URL = process.env.SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const CRON = process.env.CRON_SECRET;
if (!URL || !ANON || !SERVICE || !CRON) {
  console.error('SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY and CRON_SECRET must be set in .env');
  process.exit(1);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, opts);
let passed = 0, failed = 0, userId = null, tripId = null;

function check(name, ok, detail = '') {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}

// Straight 3 km road along latitude 12.935 (Koramangala), alternative 1 km north.
const LAT = 12.935, LNG0 = 77.61, KM_LNG = 111.32 * Math.cos((LAT * Math.PI) / 180), KM_LAT = 110.574;
const at = (km, north = 0) => [LNG0 + km / KM_LNG, LAT + north / KM_LAT];
const line = (km, north = 0) => Array.from({ length: 31 }, (_, i) => at((km * i) / 30, north));
const pt = (km, north = 0) => ({ lng: at(km, north)[0], lat: at(km, north)[1], accuracy: 15 });

async function main() {
  const stamp = Date.now();
  const email = `argus-ride-${stamp}@example.com`;
  const password = `Ride-${stamp}-${Math.random().toString(36).slice(2)}`;
  const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: 'Test Rider' } });
  if (error) throw new Error(`createUser: ${error.message}`);
  userId = created.user.id;
  const db = createClient(URL, ANON, opts);
  const { data: login, error: e2 } = await db.auth.signInWithPassword({ email, password });
  if (e2) throw new Error(`signIn: ${e2.message}`);
  const token = login.session.access_token;

  const api = async (path, body, method = 'POST') => {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const cron = async () => (await fetch(`${BASE}/api/cron/check-trips`, { headers: { 'x-cron-secret': CRON } })).json();
  const setTrip = (patch) => admin.from('trips').update(patch).eq('id', tripId);
  const ago = (sec) => new Date(Date.now() - sec * 1000).toISOString();

  try {
    await fetch(`${BASE}/api/trip/track?token=x`);
  } catch {
    throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  }

  await db.from('contacts').insert({ name: 'Unlinked test contact' });

  // Start
  const startBody = {
    source_name: 'Test start', dest_name: 'Test destination',
    source: { lat: at(0)[1], lng: at(0)[0] }, dest: { lat: at(3)[1], lng: at(3)[0] },
    profile: 'driving-car', route: line(3), alternatives: [line(3, 1)], safety_score: 72,
    eta: new Date(Date.now() + 10 * 60000).toISOString(), ride_type: 'auto', vehicle_number: 'ka 01 ab 1234', driver_name: 'Test Driver',
  };
  const tooSoon = await api('/api/trip/start', { ...startBody, eta: new Date(Date.now() + 30000).toISOString() });
  check('An ETA under 2 minutes is refused', tooSoon.status === 400, tooSoon.body);
  const start = await api('/api/trip/start', startBody);
  tripId = start.body.trip?.id;
  check('Start ride → trip created, tracking URL returned', start.status === 200 && tripId && /\/track\/[0-9a-f]{64}$/.test(start.body.trackUrl), start.body);
  check('No linked contacts → nobody notified (0 of 0)', start.body.notified?.total === 0, start.body.notified);
  const again = await api('/api/trip/start', startBody);
  check('A second ride cannot start while one is active', again.status === 409 && again.body.tripId === tripId, again.body);
  const { data: row } = await admin.from('trips').select('vehicle_number, route_geometry').eq('id', tripId).single();
  check('Vehicle number is normalised (KA01AB1234) and route simplified', row.vehicle_number === 'KA01AB1234' && row.route_geometry.length === 2, row);

  const shareToken = start.body.trackUrl.split('/').pop();
  const track = await api(`/api/trip/track?token=${shareToken}`, null, 'GET');
  check('Public tracking page data works without login', track.status === 200 && track.body.status === 'active' && track.body.route?.length >= 2, track.body);
  check('Tracking data has no user id, email or trip id', !('user_id' in track.body) && !('id' in track.body) && !JSON.stringify(track.body).includes('@example.com'));

  // Pings: deviation
  let p = await api('/api/trip/ping', { tripId, ...pt(0.5, 0.02) });
  check('Ping on the route → no prompt', p.status === 200 && p.body.event === null && !p.body.trip.check, p.body);
  await setTrip({ last_ts: ago(30) });
  p = await api('/api/trip/ping', { tripId, ...pt(1, 0.45) });
  check('1st ping 450 m off every route → no prompt yet', p.body.event === null, p.body);
  await setTrip({ last_ts: ago(30) });
  p = await api('/api/trip/ping', { tripId, ...pt(1.2, 0.45) });
  check('2nd ping in a row off route → "Are you OK?" (deviation)', p.body.event === 'prompt' && p.body.trip.check?.reason === 'deviation', p.body);
  const ok = await api('/api/trip/ok', { tripId });
  check('"I\'m OK" closes the check', ok.status === 200 && ok.body.trip.check === null, ok.body);

  // Timeout via ping
  await setTrip({ check_reason: 'stopped', check_started_at: ago(130), check_alert_sent: false, last_ts: ago(30) });
  p = await api('/api/trip/ping', { tripId, ...pt(1.5) });
  check('Unanswered for 2 min → next ping escalates (alert contacts)', p.body.event === 'escalate' && p.body.trip.check?.alertSent === true, p.body);
  await setTrip({ last_ts: ago(30) });
  p = await api('/api/trip/ping', { tripId, ...pt(1.5) });
  check('…and only once', p.body.event !== 'escalate', p.body);
  await api('/api/trip/ok', { tripId });

  // Unanswered check via cron (phone locked)
  await setTrip({ check_reason: 'deviation', check_started_at: ago(130), check_alert_sent: false });
  let c = await cron();
  check('Cron alerts an unanswered check when the phone went quiet', c.checkAlerts >= 1, c);
  c = await cron();
  const { data: afterCheck } = await admin.from('trips').select('check_alert_sent').eq('id', tripId).single();
  check('…exactly once', afterCheck.check_alert_sent === true && c.checkAlerts === 0, c);
  await api('/api/trip/ok', { tripId });

  // Missed ETA
  await setTrip({ eta: ago(60) });
  c = await cron();
  const { data: alerted } = await admin.from('trips').select('status, alert_sent').eq('id', tripId).single();
  check('Missed ETA → cron alerts contacts, status "alerted"', c.etaAlerts >= 1 && alerted.status === 'alerted' && alerted.alert_sent, { c, alerted });
  c = await cron();
  const { data: still } = await admin.from('trips').select('status').eq('id', tripId).single();
  check('Missed-ETA alert is sent exactly once', still.status === 'alerted' && c.etaAlerts === 0, c);
  const ext = await api('/api/trip/extend', { tripId, minutes: 15 });
  check('"I\'m OK, +15 min" after the alert → active again with a new ETA', ext.body.trip?.status === 'active' && new Date(ext.body.trip.eta) > new Date(), ext.body);

  // SOS
  const sos = await api('/api/sos', { tripId, ...pt(1.6) });
  check('SOS works (0 linked contacts → reports 0 of 0)', sos.status === 200 && sos.body.total === 0, sos.body);
  const sos2 = await api('/api/sos', { tripId, ...pt(1.6) });
  check('A double-tap on SOS within 15 s is not sent twice', sos2.body.duplicate === true, sos2.body);

  // Alerts are retried until delivered. Telegram is faked here, and only this user's alerts are touched.
  const realFetch = globalThis.fetch;
  let failFor = new Set(), texts = [];
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith('https://api.telegram.org/')) return realFetch(url, init);
    const body = JSON.parse(init.body);
    if (failFor.has(body.chat_id)) return new Response(JSON.stringify({ ok: false, error_code: 502, description: 'Bad Gateway' }), { status: 502 });
    if (String(url).endsWith('/sendMessage')) texts.push(body);
    return new Response(JSON.stringify({ ok: true, result: {} }));
  };
  try {
    const { error: fakeErr } = await admin.from('contacts').insert([
      { user_id: userId, name: 'Fake 1', telegram_chat_id: -101 },
      { user_id: userId, name: 'Fake 2', telegram_chat_id: -102 },
    ]);
    if (fakeErr) throw new Error(fakeErr.message);
    const waiting = async () => (await admin.from('alert_queue').select('id').eq('user_id', userId)).data?.length;
    const due = () => admin.from('alert_queue').update({ next_try_at: ago(1) }).eq('user_id', userId);
    const retry = () => retryAlerts(admin, { userId });
    const alert = (kind) => notifyContacts(admin, userId, { kind, tripId, html: `test ${kind}`, location: { lat: LAT, lng: LNG0 } });

    let r = await alert('sos');
    check('Alert delivered to everyone → nothing left waiting', r.sent === 2 && (await waiting()) === 0, r);
    failFor = new Set([-102]);
    texts = [];
    r = await alert('sos');
    check('Telegram fails for one contact → that one waits, the other got it', r.sent === 1 && r.retrying === 1 && (await waiting()) === 1, r);
    let again = await retry();
    check('Not retried before its time', again.retried === 0 && again.waiting === 0, again);
    await due();
    again = await retry();
    check('Still failing → stays waiting', again.waiting === 1 && (await waiting()) === 1, again);
    failFor = new Set();
    texts = [];
    await due();
    const both = await Promise.all([retry(), retry()]);
    check('Telegram is back → delivered once, even with two cron runs at the same time',
      texts.length === 1 && texts[0].chat_id === -102 && texts[0].text.includes('Delayed message') && (await waiting()) === 0, { both, n: texts.length });
    failFor = new Set([-101, -102]);
    await alert('eta'); // the ride is active again, so "has not arrived" is no longer true
    failFor = new Set();
    texts = [];
    await due();
    again = await retry();
    check('An alert that is no longer true is dropped, not sent late', again.dropped === 2 && texts.length === 0 && (await waiting()) === 0, again);
    failFor = new Set([-101]);
    await alert('sos');
    await admin.from('alert_queue').update({ created_at: ago(61 * 60), next_try_at: ago(1) }).eq('user_id', userId);
    again = await retry();
    check('Given up after 1 hour and reported as an error', again.dropped === 1 && again.errors.length === 1 && (await waiting()) === 0, again);
    const { data: seen, error: seenErr } = await db.from('alert_queue').select('id').limit(1);
    check('Users cannot read the alert queue', Boolean(seenErr) || seen.length === 0);
  } finally {
    globalThis.fetch = realFetch;
    await admin.from('contacts').delete().eq('user_id', userId).lt('telegram_chat_id', 0);
  }

  // Reached
  const done = await api('/api/trip/reached', { tripId });
  check('Reached safely → status "reached"', done.body.trip?.status === 'reached', done.body);
  const track2 = await api(`/api/trip/track?token=${shareToken}`, null, 'GET');
  check('After arrival the tracking page no longer shows location or route', track2.body.status === 'reached' && !track2.body.last && !track2.body.route, track2.body);
  p = await api('/api/trip/ping', { tripId, ...pt(3) });
  check('Pings after arrival are refused', p.status === 409, p.body);

  // Rating
  const { data: tripRow } = await db.from('trips').select('id, route_geometry').eq('id', tripId).single();
  const geometry = trimLineEnds(line(3), 0.3);
  const { error: rErr } = await db.from('route_ratings').insert({ trip_id: tripRow.id, rating: 4, tags: ['well_lit', 'crowded'], geometry });
  check('Post-ride rating saved with ~300 m trimmed off each end', !rErr && geometry[0][0] > at(0.29)[0] && geometry.at(-1)[0] < at(2.71)[0], rErr?.message);
  const { error: r2 } = await db.from('route_ratings').insert({ trip_id: tripRow.id, rating: 1, geometry });
  check('Only one rating per ride', Boolean(r2));

  // 7-day cleanup
  await setTrip({ started_at: ago(8 * 86400) });
  const { data: old } = await admin.from('trips').insert({ user_id: userId, eta: ago(8 * 86400), started_at: ago(8 * 86400), status: 'reached' }).select('id').single();
  c = await cron();
  const { data: gone } = await admin.from('trips').select('id').in('id', [old.id, tripId]);
  check('Cron deletes trips older than 7 days', gone.length === 0 && c.deleted >= 2, c);
  const { data: ratingKept } = await admin.from('route_ratings').select('trip_id').eq('user_id', userId);
  check('The route rating stays (trip link removed) when its trip is deleted', ratingKept.length === 1 && ratingKept[0].trip_id === null, ratingKept);
}

try {
  await main();
} catch (err) {
  failed++;
  console.error('✗ Check aborted:', err.message);
} finally {
  if (userId) await admin.auth.admin.deleteUser(userId); // cascades trips, contacts, ratings
  console.log(`\n${passed} passed, ${failed} failed. The temporary user and their data were deleted.`);
  process.exit(failed ? 1 : 0);
}
