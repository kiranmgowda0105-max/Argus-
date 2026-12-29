// GET /api/cron/check-trips — called by cron-job.org every 2 minutes with the CRON_SECRET header.
//   1. Missed ETA: active trips past their ETA, not alerted yet → alert contacts ONCE (status → alerted)
//   2. Unanswered "Are you OK?" checks older than 2 min (phone may be locked or offline) → alert ONCE
//   3. Alerts that Telegram did not accept → send again until delivered (up to 1 hour)
//   4. Privacy: delete trips (and number-plate photos) older than 7 days
// Header: "x-cron-secret: <CRON_SECRET>"  or  "Authorization: Bearer <CRON_SECRET>"
import crypto from 'node:crypto';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { PHOTO_BUCKET, baseUrl, trackUrl, firstName, notifyContacts, retryAlerts, etaMissedMessage, checkAlertMessage } from '../_lib/alerts.js';
import { TRIP } from '../../src/lib/config.js';

function authorised(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.authorization || '';
  const got = req.headers['x-cron-secret'] || (auth.startsWith('Bearer ') ? auth.slice(7) : '');
  const a = Buffer.from(String(got));
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export default async function handler(req, res) {
  if (!authorised(req)) return res.status(401).json({ error: 'Unauthorized' });
  const db = supabaseAdmin();
  const now = new Date();
  const base = baseUrl(req);
  const out = { etaAlerts: 0, checkAlerts: 0, deleted: 0, errors: [] };

  // 1. Missed ETA
  const { data: late } = await db.from('trips').select('id').eq('status', 'active').eq('alert_sent', false).lt('eta', now.toISOString());
  for (const { id } of late ?? []) {
    // Conditional update = the "exactly once" guarantee, even if two cron runs overlap.
    const { data } = await db.from('trips').update({ status: 'alerted', alert_sent: true })
      .eq('id', id).eq('status', 'active').eq('alert_sent', false).select('*');
    const t = data?.[0];
    if (!t) continue;
    try {
      await notifyContacts(db, t.user_id, {
        kind: 'eta',
        tripId: t.id,
        html: etaMissedMessage(t, await firstName(db, t.user_id), trackUrl(base, t)),
        location: Number.isFinite(t.last_lat) ? { lat: t.last_lat, lng: t.last_lng } : null,
      });
      out.etaAlerts++;
    } catch (err) {
      await db.from('trips').update({ status: 'active', alert_sent: false }).eq('id', id).eq('status', 'alerted'); // nothing went out: next run tries again
      out.errors.push(err.message);
    }
  }

  // 2. Unanswered "Are you OK?" checks
  const cutoff = new Date(now.getTime() - TRIP.checkTimeoutSec * 1000).toISOString();
  const { data: open } = await db.from('trips').select('id').in('status', ['active', 'alerted'])
    .eq('check_alert_sent', false).not('check_started_at', 'is', null).lt('check_started_at', cutoff);
  for (const { id } of open ?? []) {
    const { data } = await db.from('trips').update({ check_alert_sent: true }).eq('id', id).eq('check_alert_sent', false).select('*');
    const t = data?.[0];
    if (!t) continue;
    try {
      await notifyContacts(db, t.user_id, {
        kind: 'check',
        tripId: t.id,
        html: checkAlertMessage(t, await firstName(db, t.user_id), trackUrl(base, t)),
        location: Number.isFinite(t.last_lat) ? { lat: t.last_lat, lng: t.last_lng } : null,
      });
      out.checkAlerts++;
    } catch (err) {
      await db.from('trips').update({ check_alert_sent: false }).eq('id', id);
      out.errors.push(err.message);
    }
  }

  // 3. Alerts still waiting to be delivered
  const retry = await retryAlerts(db);
  Object.assign(out, { retried: retry.retried, waiting: retry.waiting });
  out.errors.push(...retry.errors);

  // 4. Delete trips older than 7 days (route ratings keep their trimmed geometry; trip_id becomes null)
  const old = new Date(now.getTime() - TRIP.keepDays * 86400000).toISOString();
  const { data: expired } = await db.from('trips').select('id, plate_photo_path').lt('started_at', old).limit(500);
  if (expired?.length) {
    const photos = expired.map((t) => t.plate_photo_path).filter(Boolean);
    if (photos.length) await db.storage.from(PHOTO_BUCKET).remove(photos);
    const { error } = await db.from('trips').delete().in('id', expired.map((t) => t.id));
    if (error) out.errors.push(error.message);
    else out.deleted = expired.length;
  }

  return res.status(200).json(out);
}
