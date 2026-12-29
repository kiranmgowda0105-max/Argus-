// POST /api/sos — send the user's location (and live tracking link, if on a ride) to every linked contact NOW.
// Body: { tripId?, lat?, lng?, accuracy? }
// Never contacts the police: the app offers a one-tap call to 112 instead.
import { supabaseAdmin } from './_lib/supabaseAdmin.js';
import { requireUser } from './_lib/auth.js';
import { baseUrl, trackUrl, firstName, notifyContacts, sosMessage } from './_lib/alerts.js';

const inIndia = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 37 && lng >= 68 && lng <= 98;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const user = await requireUser(req, res);
  if (!user) return;
  const db = supabaseAdmin();
  const { tripId, lat, lng, accuracy } = req.body || {};
  const hasLoc = inIndia(lat, lng);

  let trip = null;
  if (typeof tripId === 'string' && /^[0-9a-f-]{36}$/.test(tripId)) {
    const { data } = await db.from('trips').select('*').eq('id', tripId).eq('user_id', user.id).in('status', ['active', 'alerted']).maybeSingle();
    trip = data;
  }
  if (trip) {
    // A second press within 15 s (double tap) doesn't send everything again.
    if (trip.sos_at && Date.now() - new Date(trip.sos_at) < 15000) return res.status(200).json({ duplicate: true, sent: null });
    const patch = { sos_at: new Date().toISOString() };
    // An open "Are you OK?" check is answered by the SOS itself: don't send a second "no answer" alert.
    if (trip.check_started_at) patch.check_alert_sent = true;
    if (hasLoc) Object.assign(patch, { last_lat: lat, last_lng: lng, last_ts: patch.sos_at, last_accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : null });
    await db.from('trips').update(patch).eq('id', trip.id);
  }

  const name = await firstName(db, user.id);
  const result = await notifyContacts(db, user.id, {
    kind: 'sos',
    tripId: trip?.id,
    html: sosMessage(name, { lat: hasLoc ? lat : NaN, lng, trip, url: trip ? trackUrl(baseUrl(req), trip) : null }),
    location: hasLoc ? { lat, lng } : null,
  });
  return res.status(200).json(result);
}
