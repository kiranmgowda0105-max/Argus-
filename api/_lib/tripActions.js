// Ride Mode trip actions, served by api/trip/[action].js:
//   POST /api/trip/start     create the trip, message contacts the tracking link
//   POST /api/trip/ping      save location; detect route deviation / long stop; escalate unanswered checks
//   POST /api/trip/ok        the user answered "I'm OK"
//   POST /api/trip/extend    push the ETA back (also "I'm OK, still on the way" after a missed-ETA alert)
//   POST /api/trip/reached   arrived safely → message contacts
//   POST /api/trip/cancel    end the ride without arriving
//   GET  /api/trip/track?token=…   public tracking data (no login)
// All writes use the service role; the browser can only read its own trips (RLS).

import { supabaseAdmin } from './supabaseAdmin.js';
import { requireUser } from './auth.js';
import {
  PHOTO_BUCKET,
  baseUrl,
  trackUrl,
  firstName,
  notifyContacts,
  startMessage,
  arrivedMessage,
  cancelledMessage,
  checkAlertMessage,
  okAfterAlertMessage,
  etaChangedMessage,
  platePhotoUrl,
} from './alerts.js';
import { RIDE_TYPES, TRIP } from '../../src/lib/config.js';
import { evaluatePing, resolveCheck, simplifyLine, normaliseVehicleNumber } from '../../src/lib/tripMonitor.js';

const ONGOING = ['active', 'alerted'];
const MAX_POINTS = 2000; // same limit as route_ratings.geometry

const inIndia = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 37 && lng >= 68 && lng <= 98;
const isPoint = (p) => p && inIndia(p.lat, p.lng);
const isLine = (c) => Array.isArray(c) && c.length >= 2 && c.length <= 50000 && c.every((p) => Array.isArray(p) && inIndia(p[1], p[0]));
const text = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

// Store a compact route: simplify to ~10 m, and more if still too many points.
function compact(coords) {
  let tol = 0.01;
  let out = simplifyLine(coords, tol);
  while (out.length > MAX_POINTS) out = simplifyLine(coords, (tol *= 2));
  return out;
}

// What the trip screen needs to know about the "Are you OK?" check.
export function checkState(t) {
  if (!t.check_started_at) return null;
  return {
    reason: t.check_reason,
    startedAt: t.check_started_at,
    deadline: new Date(new Date(t.check_started_at).getTime() + TRIP.checkTimeoutSec * 1000).toISOString(),
    alertSent: t.check_alert_sent,
  };
}

const summary = (t) => ({ id: t.id, status: t.status, eta: t.eta, alert_sent: t.alert_sent, check: checkState(t), sos_at: t.sos_at });

async function ownTrip(db, userId, id) {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await db.from('trips').select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  return data;
}

// Common start of every logged-in action: POST + user + their ongoing trip.
async function load(req, res, { ongoing = true } = {}) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' }), null;
  const user = await requireUser(req, res);
  if (!user) return null;
  const db = supabaseAdmin();
  const trip = await ownTrip(db, user.id, req.body?.tripId);
  if (!trip) return res.status(404).json({ error: 'Trip not found.' }), null;
  if (ongoing && !ONGOING.includes(trip.status)) return res.status(409).json({ error: 'This ride has already ended.', trip: summary(trip) }), null;
  return { user, db, trip };
}

async function update(db, id, patch) {
  const { data, error } = await db.from('trips').update(patch).eq('id', id).select('*').single();
  if (error) throw new Error(error.message);
  return data;
}

// ---------------------------------------------------------------------------
async function start(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const user = await requireUser(req, res);
  if (!user) return;
  const db = supabaseAdmin();
  const b = req.body || {};

  if (!isPoint(b.source) || !isPoint(b.dest)) return res.status(400).json({ error: 'Start and destination are missing.' });
  if (!isLine(b.route)) return res.status(400).json({ error: 'The chosen route is missing.' });
  const alternatives = (Array.isArray(b.alternatives) ? b.alternatives : []).filter(isLine).slice(0, 3);
  if (!RIDE_TYPES.some((r) => r.id === b.ride_type)) return res.status(400).json({ error: 'Choose how you are travelling.' });
  const eta = new Date(b.eta);
  const minutes = (eta - Date.now()) / 60000;
  if (!Number.isFinite(minutes) || minutes < TRIP.minEtaMin - 0.5 || minutes > TRIP.maxEtaMin) {
    return res.status(400).json({ error: `Expected arrival must be between ${TRIP.minEtaMin} minutes and 12 hours from now.` });
  }
  const photo = text(b.plate_photo_path, 200);
  if (photo && !photo.startsWith(`${user.id}/`)) return res.status(400).json({ error: 'Invalid photo.' });

  const { data: existing } = await db.from('trips').select('id').eq('user_id', user.id).in('status', ONGOING).maybeSingle();
  if (existing) return res.status(409).json({ error: 'You already have a ride in progress.', tripId: existing.id });

  const loc = isPoint(b.location) ? b.location : null;
  const row = {
    user_id: user.id,
    source_name: text(b.source_name, 200) || 'Start',
    dest_name: text(b.dest_name, 200) || 'Destination',
    source_lat: b.source.lat,
    source_lng: b.source.lng,
    dest_lat: b.dest.lat,
    dest_lng: b.dest.lng,
    profile: b.profile === 'driving-car' ? 'driving-car' : 'foot-walking',
    route_geometry: compact(b.route),
    alt_geometries: alternatives.map(compact),
    safety_score: Number.isFinite(b.safety_score) ? Math.round(b.safety_score) : null,
    eta: eta.toISOString(),
    ride_type: b.ride_type,
    vehicle_number: b.ride_type === 'walk' ? null : normaliseVehicleNumber(b.vehicle_number) || null,
    driver_name: b.ride_type === 'walk' ? null : text(b.driver_name, 60),
    plate_photo_path: b.ride_type === 'walk' ? null : photo,
    ...(loc ? { last_lat: loc.lat, last_lng: loc.lng, last_ts: new Date().toISOString(), last_accuracy: loc.accuracy ?? null } : {}),
  };
  const { data: trip, error } = await db.from('trips').insert(row).select('*').single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'You already have a ride in progress.' });
    return res.status(500).json({ error: `Could not start the ride: ${error.message}` });
  }

  const url = trackUrl(baseUrl(req), trip);
  const name = await firstName(db, user.id);
  let notified = { sent: 0, total: 0 };
  try {
    notified = await notifyContacts(db, user.id, {
      html: startMessage(trip, name, url),
      photoUrl: await platePhotoUrl(db, trip),
      photoCaption: 'Number plate photo',
    });
  } catch (err) {
    console.error('Start notification failed:', err.message);
  }
  return res.status(200).json({ trip: summary(trip), trackUrl: url, notified });
}

async function ping(req, res) {
  const ctx = await load(req, res);
  if (!ctx) return;
  const { db, trip, user } = ctx;
  const { lat, lng, accuracy } = req.body;
  if (!inIndia(lat, lng)) return res.status(400).json({ error: 'Invalid location.' });

  // Ignore pings closer than 4 s apart (double-firing timers).
  if (trip.last_ts && Date.now() - new Date(trip.last_ts) < 4000 && !trip.check_started_at) {
    return res.status(200).json({ trip: summary(trip) });
  }

  const { patch, event } = evaluatePing(trip, { lat, lng, accuracy: Number(accuracy) }, new Date());
  let updated;
  if (event === 'escalate') {
    // Only one of ping / cron may send the alert: update only if nobody has sent it yet.
    const { data } = await db.from('trips').update(patch).eq('id', trip.id).eq('check_alert_sent', false).select('*');
    updated = data?.[0];
    if (updated) {
      try {
        const name = await firstName(db, user.id);
        await notifyContacts(db, user.id, { kind: 'check', tripId: trip.id, html: checkAlertMessage(updated, name, trackUrl(baseUrl(req), updated)), location: { lat, lng } });
      } catch (err) {
        await db.from('trips').update({ check_alert_sent: false }).eq('id', trip.id); // nothing went out: the next ping or cron run tries again
        throw err;
      }
    } else {
      delete patch.check_alert_sent;
      updated = await update(db, trip.id, patch);
    }
  } else {
    updated = await update(db, trip.id, patch);
  }
  return res.status(200).json({ trip: summary(updated), event });
}

async function ok(req, res) {
  const ctx = await load(req, res);
  if (!ctx) return;
  const { db, trip, user } = ctx;
  if (!trip.check_started_at) return res.status(200).json({ trip: summary(trip) });
  const updated = await update(db, trip.id, resolveCheck(trip, new Date()));
  if (trip.check_alert_sent) {
    await notifyContacts(db, user.id, { kind: 'update', tripId: trip.id, html: okAfterAlertMessage(await firstName(db, user.id)) });
  }
  return res.status(200).json({ trip: summary(updated) });
}

async function extend(req, res) {
  const ctx = await load(req, res);
  if (!ctx) return;
  const { db, trip, user } = ctx;
  const minutes = Number(req.body.minutes);
  if (!Number.isFinite(minutes) || minutes < 5 || minutes > 120) return res.status(400).json({ error: 'Add between 5 and 120 minutes.' });
  const wasAlerted = trip.status === 'alerted';
  const from = Math.max(Date.now(), new Date(trip.eta).getTime());
  const updated = await update(db, trip.id, {
    eta: new Date(from + minutes * 60000).toISOString(),
    status: 'active',
    alert_sent: false,
  });
  await notifyContacts(db, user.id, { kind: 'update', tripId: trip.id, html: etaChangedMessage(updated, await firstName(db, user.id), wasAlerted) });
  return res.status(200).json({ trip: summary(updated) });
}

async function finish(req, res, status) {
  const ctx = await load(req, res);
  if (!ctx) return;
  const { db, trip, user } = ctx;
  const updated = await update(db, trip.id, {
    status,
    ended_at: new Date().toISOString(),
    check_reason: null,
    check_started_at: null,
  });
  const name = await firstName(db, user.id);
  const notified = await notifyContacts(db, user.id, {
    kind: 'update',
    tripId: trip.id,
    html: status === 'reached' ? arrivedMessage(updated, name) : cancelledMessage(updated, name),
  });
  return res.status(200).json({ trip: summary(updated), notified });
}

// Public: anyone with the 64-character link token. Read-only, through the service role.
async function track(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Use GET' });
  res.setHeader('Cache-Control', 'no-store');
  const token = String(req.query?.token || '');
  if (!/^[0-9a-f]{64}$/.test(token)) return res.status(404).json({ error: 'This tracking link is not valid.' });
  const db = supabaseAdmin();
  const { data: t } = await db.from('trips').select('*').eq('share_token', token).maybeSingle();
  if (!t) return res.status(404).json({ error: 'This tracking link has expired. Trips are deleted after 7 days.' });

  const base = {
    status: t.status,
    name: await firstName(db, t.user_id),
    source_name: t.source_name,
    dest_name: t.dest_name,
    ride_type: t.ride_type,
    started_at: t.started_at,
    eta: t.eta,
    ended_at: t.ended_at,
  };
  // Privacy: once the ride is over, stop showing where the person is.
  if (!ONGOING.includes(t.status)) return res.status(200).json(base);
  return res.status(200).json({
    ...base,
    vehicle_number: t.vehicle_number,
    driver_name: t.driver_name,
    photo_url: await platePhotoUrl(db, t, 600),
    route: t.route_geometry,
    alternatives: t.alt_geometries,
    dest: Number.isFinite(t.dest_lat) ? { lat: t.dest_lat, lng: t.dest_lng } : null,
    last: Number.isFinite(t.last_lat) ? { lat: t.last_lat, lng: t.last_lng, ts: t.last_ts, accuracy: t.last_accuracy } : null,
    check: checkState(t),
    sos_at: t.sos_at,
  });
}

export const actions = {
  start,
  ping,
  ok,
  extend,
  reached: (req, res) => finish(req, res, 'reached'),
  cancel: (req, res) => finish(req, res, 'cancelled'),
  track,
};

export { PHOTO_BUCKET };
