// SMS backup for SOS: works without internet (Telegram SOS needs it). The phone's own SMS app opens
// with the message filled in and the user presses Send; a web page cannot send an SMS by itself.
// One contact per SMS on purpose: a group message may go out as MMS, which needs mobile data.

const KEY = 'argus.sosContacts';

// --- Names + numbers kept on this phone, so they are there when the internet isn't -----------
export function saveSosContacts(userId, contacts) {
  if (!userId) return;
  const list = contacts.filter((c) => c.phone).map(({ id, name, phone }) => ({ id, name, phone }));
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, contacts: list }));
  } catch {
    /* storage blocked or full */
  }
}

export function loadSosContacts(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return userId && saved?.userId === userId && Array.isArray(saved.contacts) ? saved.contacts : [];
  } catch {
    return [];
  }
}

export function clearSosContacts() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

// --- Message ---------------------------------------------------------------------------------
const pad = (n) => String(n).padStart(2, '0');

// Plain characters only: one special character makes an SMS much shorter (70 instead of 160).
// The time is when the location was measured, so an old location is not mistaken for a new one.
export function sosSmsText({ name, position, trackUrl, now = Date.now() } = {}) {
  const who = name?.trim().split(/\s+/)[0];
  const parts = [`SOS${who ? ` from ${who}` : ''}! I need help. Please call me now.`];
  if (Number.isFinite(position?.lat) && Number.isFinite(position?.lng)) {
    const at = new Date(position.ts ?? now);
    parts.push(
      `My location at ${pad(at.getHours())}:${pad(at.getMinutes())}: https://maps.google.com/?q=${position.lat.toFixed(5)},${position.lng.toFixed(5)}`
    );
  } else {
    parts.push('My location is not available.');
  }
  if (trackUrl) parts.push(`Ride: ${trackUrl}`);
  return parts.join('\n');
}

// iPhones expect "&body=" after the number, Android expects "?body=".
export function smsHref(phone, text, userAgent = globalThis.navigator?.userAgent ?? '') {
  const sep = /iPhone|iPad|iPod/.test(userAgent) ? '&' : '?';
  return `sms:${(phone || '').replace(/[^\d+]/g, '')}${sep}body=${encodeURIComponent(text)}`;
}
