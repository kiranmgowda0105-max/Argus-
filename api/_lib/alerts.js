// Messages to trusted contacts (Telegram) for Ride Mode. Server only.
import { sendMessage, telegram, esc, istTime, isGone } from './telegram.js';
import { RIDE_TYPES } from '../../src/lib/config.js';
import { locationUrl } from '../../src/lib/tripMonitor.js';

export const TRIP_COLUMNS = '*';
export const PHOTO_BUCKET = 'ride-photos';

// Public base URL for tracking links. In production set APP_BASE_URL (e.g. https://argus.vercel.app);
// otherwise fall back to the address the request came in on (works in local dev).
export function baseUrl(req) {
  const fromEnv = (process.env.APP_BASE_URL || '').replace(/\/+$/, '');
  if (fromEnv) return fromEnv;
  if (req?.headers?.origin) return req.headers.origin;
  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || 'localhost:5173';
  const proto = req?.headers?.['x-forwarded-proto'] || (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}
export const trackUrl = (base, trip) => `${base}/track/${trip.share_token}`;

export async function firstName(db, userId) {
  const { data } = await db.from('profiles').select('name, email').eq('id', userId).maybeSingle();
  const name = (data?.name || '').trim().split(/\s+/)[0];
  return name || 'Your contact';
}

export async function linkedContacts(db, userId) {
  const { data, error } = await db
    .from('contacts')
    .select('id, name, telegram_chat_id')
    .eq('user_id', userId)
    .not('telegram_chat_id', 'is', null);
  if (error) throw new Error(error.message);
  return data;
}

export async function countContacts(db, userId) {
  const { count } = await db.from('contacts').select('id', { count: 'exact', head: true }).eq('user_id', userId);
  return count ?? 0;
}

// Send to every linked contact. msg: { html, location?: {lat, lng}, photoUrl?, photoCaption? }
// A contact who blocked the bot is marked unlinked. Returns { sent, total }.
export async function notifyContacts(db, userId, msg) {
  const contacts = await linkedContacts(db, userId);
  const results = await Promise.all(
    contacts.map(async (c) => {
      try {
        await sendMessage(c.telegram_chat_id, msg.html);
        if (msg.location) {
          await telegram('sendLocation', { chat_id: c.telegram_chat_id, latitude: msg.location.lat, longitude: msg.location.lng }).catch(() => {});
        }
        if (msg.photoUrl) {
          await telegram('sendPhoto', { chat_id: c.telegram_chat_id, photo: msg.photoUrl, caption: msg.photoCaption || '' }).catch(() => {});
        }
        return true;
      } catch (err) {
        if (isGone(err)) await db.from('contacts').update({ telegram_chat_id: null, linked_at: null }).eq('id', c.id);
        console.error(`Telegram to contact ${c.id} failed: ${err.message}`);
        return false;
      }
    })
  );
  return { sent: results.filter(Boolean).length, total: contacts.length };
}

// --- Message texts ----------------------------------------------------------
const rideLabel = (t) => RIDE_TYPES.find((r) => r.id === t.ride_type)?.label ?? 'Ride';

function rideLines(t) {
  const lines = [`🚘 <b>${esc(rideLabel(t))}</b>${t.vehicle_number ? ` · <code>${esc(t.vehicle_number)}</code>` : ''}`];
  if (t.driver_name) lines.push(`👤 Driver: ${esc(t.driver_name)}`);
  return lines;
}

function lastSeen(t) {
  if (!Number.isFinite(t.last_lat)) return 'No location received yet.';
  const mins = Math.max(0, Math.round((Date.now() - new Date(t.last_ts)) / 60000));
  return `📍 Last known location (${mins <= 0 ? 'just now' : `${mins} min ago`}): ${locationUrl(t.last_lat, t.last_lng)}`;
}

const help = (name) => `Try calling ${esc(name)}. If you think ${esc(name)} is in danger, call <b>112</b>.`;

export function startMessage(t, name, url) {
  return [
    `🛡️ <b>${esc(name)} started a ride with ARGUS</b>`,
    `From: ${esc(t.source_name)}`,
    `To: ${esc(t.dest_name)}`,
    ...(t.ride_type === 'walk' ? ['🚶‍♀️ Walking'] : rideLines(t)),
    `⏰ Expected arrival: <b>${istTime(t.eta)}</b>`,
    Number.isFinite(t.safety_score) ? `Route safety score: ${Math.round(t.safety_score)}/100 (estimate)` : null,
    '',
    `🔴 Live tracking: ${url}`,
    '',
    `You'll get a message when ${esc(name)} arrives. If there is no confirmation by the expected time, or the ride leaves the planned route or stops for a long time and the "Are you OK?" check goes unanswered, ARGUS will alert you here.`,
  ].filter((l) => l !== null).join('\n');
}

export const arrivedMessage = (t, name) =>
  `✅ <b>${esc(name)} reached ${esc(t.dest_name)} safely</b> at ${istTime(t.ended_at || new Date())}.\nLive tracking has stopped.`;

export const cancelledMessage = (t, name) =>
  `ℹ️ ${esc(name)} ended the ride to ${esc(t.dest_name)} without reaching it (cancelled in the app). Live tracking has stopped.`;

export const etaMissedMessage = (t, name, url) =>
  [
    `⚠️ <b>${esc(name)} has not confirmed arriving</b>`,
    `Expected at ${esc(t.dest_name)} by ${istTime(t.eta)}.`,
    ...rideLines(t),
    lastSeen(t),
    `🔴 Live tracking: ${url}`,
    '',
    help(name),
  ].join('\n');

export const checkAlertMessage = (t, name, url) =>
  [
    t.check_reason === 'deviation'
      ? `⚠️ <b>${esc(name)}'s ride left the planned route</b> (more than 300 m from every suggested route) and the "Are you OK?" check was not answered within 2 minutes.`
      : `⚠️ <b>${esc(name)} has been stopped for over 5 minutes</b> away from the destination and did not answer the "Are you OK?" check within 2 minutes.`,
    ...rideLines(t),
    lastSeen(t),
    `🔴 Live tracking: ${url}`,
    '',
    help(name),
  ].join('\n');

export const okAfterAlertMessage = (name) => `✅ ${esc(name)} answered "I'm OK" in the app.`;

export const etaChangedMessage = (t, name, wasAlerted) =>
  wasAlerted
    ? `✅ ${esc(name)} says everything is OK and is still on the way. New expected arrival: <b>${istTime(t.eta)}</b>.`
    : `🕒 ${esc(name)} updated the expected arrival to <b>${istTime(t.eta)}</b>.`;

export function sosMessage(name, { lat, lng, trip, url }) {
  return [
    `🆘 <b>SOS from ${esc(name)}</b>`,
    `${esc(name)} pressed the SOS button in ARGUS and may need help now.`,
    Number.isFinite(lat) ? `📍 Location: ${locationUrl(lat, lng)}` : '📍 The phone could not get a location.',
    ...(trip ? rideLines(trip) : []),
    url ? `🔴 Live tracking: ${url}` : null,
    '',
    `Call ${esc(name)} now. If there is no answer, call <b>112</b>.`,
  ].filter((l) => l !== null).join('\n');
}

// Short-lived link to the number-plate photo (private bucket).
export async function platePhotoUrl(db, trip, seconds = 3600) {
  if (!trip.plate_photo_path) return null;
  const { data } = await db.storage.from(PHOTO_BUCKET).createSignedUrl(trip.plate_photo_path, seconds);
  return data?.signedUrl ?? null;
}
