// Ride Mode in the browser. Every change to a trip goes through /api/trip/* (service role on the
// server); the browser can only READ its own trips (RLS).
import { supabase, apiFetch } from './supabase.js';
import { compressImage } from './reports.js';
import { trimLineEnds } from './tripMonitor.js';
import { TRIP } from './config.js';

export const ONGOING = ['active', 'alerted'];
const PHOTO_BUCKET = 'ride-photos';
const DRAFT_KEY = 'argus.rideDraft';

// --- Ride draft (route chosen on the planner → Start Ride form). Survives a page refresh. ---
export function saveDraft(draft) {
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}
export function loadDraft() {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY));
  } catch {
    return null;
  }
}
export const clearDraft = () => sessionStorage.removeItem(DRAFT_KEY);

// --- Reading ------------------------------------------------------------------
export async function fetchTrip(id) {
  const { data, error } = await supabase.from('trips').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchOngoingTrip() {
  const { data } = await supabase.from('trips').select('id, status, dest_name, eta').in('status', ONGOING).maybeSingle();
  return data;
}

export async function fetchRecentTrips() {
  const { data, error } = await supabase
    .from('trips')
    .select('id, status, source_name, dest_name, ride_type, started_at, ended_at')
    .order('started_at', { ascending: false })
    .limit(10);
  if (error) throw new Error(error.message);
  return data;
}

// --- Actions --------------------------------------------------------------------
export const startTrip = (payload) => apiFetch('/api/trip/start', payload);
export const tripAction = (action, tripId, extra = {}) => apiFetch(`/api/trip/${action}`, { tripId, ...extra });
export const sendSos = (body) => apiFetch('/api/sos', body);

export async function uploadPlatePhoto(file) {
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user?.id;
  if (!userId) throw new Error('Please log in again.');
  const blob = await compressImage(file); // ≤ 1 MB, EXIF/GPS removed
  const path = `${userId}/${crypto.randomUUID()}.jpg`; // private bucket, own folder only
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error(`Photo upload failed: ${error.message}`);
  return path;
}

// Public tracking page (no login): read-only data through the server.
export async function fetchTrack(token) {
  const res = await fetch(`/api/trip/track?token=${encodeURIComponent(token)}`, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Could not load (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

// --- Post-ride rating → route_ratings (used by the scoring engine for everyone) ---
export async function hasRated(tripId) {
  const { data } = await supabase.from('route_ratings').select('id').eq('trip_id', tripId).maybeSingle();
  return Boolean(data);
}

// Privacy: ~300 m is cut off each end so the user's home / destination are never stored.
export async function saveRouteRating(trip, { rating, tags, comment }) {
  const geometry = trimLineEnds(trip.route_geometry, TRIP.trimKm);
  if (!geometry) throw new Error('This ride was too short to rate the roads (we remove 300 m at each end for your privacy).');
  const { error } = await supabase
    .from('route_ratings')
    .insert({ trip_id: trip.id, rating, tags, comment: comment?.trim() || null, geometry });
  if (error) {
    if (error.code === '23505') throw new Error('You already rated this ride.');
    throw new Error(`Could not save the rating: ${error.message}`);
  }
}
