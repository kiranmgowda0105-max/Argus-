// Safe places (Phase 6): places women rate for safety (PG, hostel, café, bus stop, ATM…).
// Tables places + place_ratings from 001_init.sql; rating rules tightened in 003_places.sql.
// Row Level Security decides what each call may see or change.

import { supabase } from './supabase.js';
import { BENGALURU_BOUNDS } from './reports.js';

export const PLACE_TYPES = {
  pg: { label: 'PG', icon: '🏠' },
  hostel: { label: 'Hostel', icon: '🛏️' },
  cafe: { label: 'Café', icon: '☕' },
  busstop: { label: 'Bus stop', icon: '🚏' },
  atm: { label: 'ATM', icon: '🏧' },
  other: { label: 'Other', icon: '📍' },
};

// Keep in sync with the check constraint in supabase/migrations/003_places.sql.
export const PLACE_TAGS = {
  well_lit: { label: 'Well lit', good: true },
  crowded: { label: 'People around', good: true },
  staff_helpful: { label: 'Helpful staff', good: true },
  cctv: { label: 'CCTV', good: true },
  women_staff: { label: 'Women staff', good: true },
  clean: { label: 'Clean', good: true },
  poorly_lit: { label: 'Poorly lit', good: false },
  deserted: { label: 'Deserted', good: false },
  felt_unsafe: { label: 'Felt unsafe', good: false },
  harassment_seen: { label: 'Saw harassment', good: false },
};

const COLUMNS = 'id, name, type, lat, lng, avg_safety, rating_count, created_by, status, is_sample, created_at';

// Colour for an average rating (same bands idea as route scores): ≥4 green, ≥2.5 amber, else red.
export function ratingColor(avg) {
  if (avg == null) return '#64748b';
  if (avg >= 4) return '#15803d';
  if (avg >= 2.5) return '#b45309';
  return '#b91c1c';
}

export async function fetchPlaces(bounds = BENGALURU_BOUNDS) {
  const { data, error } = await supabase
    .from('places')
    .select(COLUMNS)
    .gte('lat', bounds.minLat).lte('lat', bounds.maxLat)
    .gte('lng', bounds.minLng).lte('lng', bounds.maxLng)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw new Error(error.message);
  return data; // approved for everyone, plus your own pending/rejected, plus everything for admins
}

export async function fetchPlace(id) {
  const { data, error } = await supabase.from('places').select(COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function addPlace({ name, type, lat, lng }) {
  const clean = String(name || '').trim();
  if (!clean) throw new Error('Give the place a name.');
  if (!PLACE_TYPES[type]) throw new Error('Choose what kind of place it is.');
  // The database sets created_by, status = 'pending', no ratings, not sample.
  const { data, error } = await supabase.from('places').insert({ name: clean.slice(0, 120), type, lat, lng }).select('id').single();
  if (error) throw new Error(`Could not save the place: ${error.message}`);
  return data.id;
}

export async function fetchMyRating(placeId) {
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user?.id;
  if (!uid) return null;
  const { data: row, error } = await supabase.from('place_ratings').select('id, score, tags, comment').eq('place_id', placeId).eq('user_id', uid).maybeSingle();
  if (error) throw new Error(error.message);
  return row;
}

// One rating per user per place: insert the first time, update afterwards.
export async function saveRating(placeId, { score, tags = [], comment = '' }, existingId = null) {
  const row = { score, tags: tags.filter((t) => PLACE_TAGS[t]), comment: comment.trim().slice(0, 500) || null };
  const q = existingId
    ? supabase.from('place_ratings').update(row).eq('id', existingId).select('id')
    : supabase.from('place_ratings').insert({ place_id: placeId, ...row }).select('id');
  const { data, error } = await q;
  if (error) {
    if (error.code === '23505') throw new Error('You have already rated this place.');
    if (error.code === '42501') throw new Error("You can't rate this place (it's yours, or not approved).");
    throw new Error(error.message);
  }
  if (!data?.length) throw new Error("You can't change this rating.");
  return data[0].id;
}

export async function deleteMyRating(id) {
  const { error } = await supabase.from('place_ratings').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// --- Moderation (admins; RLS refuses everyone else) --------------------------
export async function setPlaceStatus(id, status) {
  const { data, error } = await supabase.from('places').update({ status }).eq('id', id).select('id, status');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Not allowed: only admins can approve places.');
  return data[0];
}

export async function fetchPendingPlaces() {
  const { data, error } = await supabase.from('places').select(COLUMNS).eq('status', 'pending').order('created_at', { ascending: true }).limit(100);
  if (error) throw new Error(error.message);
  return data;
}

export async function countPendingPlaces() {
  const { count } = await supabase.from('places').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  return count ?? 0;
}
