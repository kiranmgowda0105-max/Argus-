// Everything the app does with reports in Supabase. Row Level Security on the server decides
// what each call may see or change; these functions just make the calls and turn errors into
// plain messages.

import { supabase } from './supabase.js';
import { SEVERITY, HALF_LIFE_DAYS, CONFIRM_STEP, CONFIRM_CAP, MERGE_CATEGORIES } from './config.js';
import { findSameProblem } from './scoring.js';

const COLUMNS = 'id, lat, lng, category, severity, comment, photo_url, created_by, created_at, status, confirm_count, is_sample, fix_count, fixed_at';
const BUCKET = 'report-photos';
const MAX_PHOTO_BYTES = 1_000_000; // handbook: compress to ≤ 1 MB

// Greater Bengaluru, roughly. Reports outside are refused in the form.
export const BENGALURU_BOUNDS = { minLat: 12.7, maxLat: 13.3, minLng: 77.3, maxLng: 77.95 };
export const inBengaluru = ({ lat, lng }) =>
  lat >= BENGALURU_BOUNDS.minLat && lat <= BENGALURU_BOUNDS.maxLat && lng >= BENGALURU_BOUNDS.minLng && lng <= BENGALURU_BOUNDS.maxLng;

// --- Photos ---------------------------------------------------------------
// Re-draws the photo on a canvas as JPEG, shrinking until it is ≤ 1 MB.
// Side effect (on purpose): re-encoding drops EXIF metadata such as the GPS position and phone model.
export async function compressImage(file, maxBytes = MAX_PHOTO_BYTES) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Could not read this photo. Please use a JPEG or PNG image.');
  }
  let maxSide = 1600;
  let quality = 0.82;
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= maxBytes) return blob;
    if (quality > 0.55) quality -= 0.12;
    else maxSide = Math.round(maxSide * 0.75);
  }
  throw new Error('This photo is too large even after compressing. Try another one.');
}

// --- Submitting -------------------------------------------------------------
export async function submitReport({ lat, lng, category, comment, photo }) {
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user?.id;
  if (!userId) throw new Error('Please log in again.');

  let photo_url = null;
  if (photo) {
    const blob = await compressImage(photo);
    const path = `${userId}/${crypto.randomUUID()}.jpg`; // storage policy: users write only to their own folder
    const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
    if (upErr) throw new Error(`Photo upload failed: ${upErr.message}`);
    photo_url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  // The database sets created_by, severity, status = 'pending' and confirm_count itself.
  const { data, error } = await supabase
    .from('reports')
    .insert({ lat, lng, category, comment: comment?.trim() || null, photo_url })
    .select('id')
    .single();
  if (error) throw new Error(`Could not save the report: ${error.message}`);
  return data.id;
}

// --- Reading ---------------------------------------------------------------
export async function fetchReport(id) {
  const { data, error } = await supabase.from('reports').select(COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data; // null if missing, or not visible to this user (e.g. someone else's rejected report)
}

export async function fetchApprovedReports(bounds = BENGALURU_BOUNDS) {
  const { data, error } = await supabase
    .from('reports')
    .select(COLUMNS)
    .eq('status', 'approved')
    .is('fixed_at', null) // repaired problems leave the map
    .gte('lat', bounds.minLat).lte('lat', bounds.maxLat)
    .gte('lng', bounds.minLng).lte('lng', bounds.maxLng)
    .order('created_at', { ascending: false })
    .limit(3000);
  if (error) throw new Error(error.message);
  return data;
}

// Heatmap intensity 0–1: same severity × freshness × confirmations as scoring (no time-of-day factor).
export function heatPoints(reports, now = new Date()) {
  const maxRisk = Math.max(...Object.values(SEVERITY)) * (1 + CONFIRM_STEP * CONFIRM_CAP);
  return reports.map((r) => {
    const age = (now.getTime() - new Date(r.created_at).getTime()) / 86400000;
    const risk = (r.severity || SEVERITY[r.category]) * 0.5 ** (Math.max(0, age) / HALF_LIFE_DAYS) * (1 + CONFIRM_STEP * Math.min(r.confirm_count, CONFIRM_CAP));
    return [r.lat, r.lng, Math.max(0.2, Math.min(1, risk / maxRisk))];
  });
}

// --- Confirmations ------------------------------------------------------------
export async function hasConfirmed(reportId) {
  const { data } = await supabase.from('report_confirmations').select('report_id').eq('report_id', reportId).maybeSingle();
  return Boolean(data);
}

export async function confirmReport(reportId) {
  const { error } = await supabase.from('report_confirmations').insert({ report_id: reportId });
  if (!error) return;
  if (error.code === '23505') throw new Error('You have already confirmed this report.');
  if (error.code === '42501') throw new Error("You can't confirm this report (your own, or not approved yet).");
  throw new Error(error.message);
}

// Has this problem been reported at this spot already? → { report, distanceM, own, confirmed } or null.
// Users can see approved reports and their own pending ones; other people's pending reports stay hidden.
export async function findDuplicate({ lat, lng, category }) {
  if (!MERGE_CATEGORIES.includes(category)) return null;
  const d = 0.0006; // a box a bit wider than 50 m
  const { data, error } = await supabase
    .from('reports')
    .select(COLUMNS)
    .eq('category', category)
    .in('status', ['approved', 'pending'])
    .is('fixed_at', null)
    .gte('lat', lat - d).lte('lat', lat + d)
    .gte('lng', lng - d).lte('lng', lng + d)
    .limit(100);
  if (error) throw new Error(error.message);
  const { data: auth } = await supabase.auth.getSession();
  const userId = auth.session?.user?.id;
  // Admins also see other people's pending reports, but those can't be confirmed yet.
  const match = findSameProblem(data.filter((r) => r.status === 'approved' || r.created_by === userId), { lat, lng, category });
  if (!match) return null;
  const own = match.report.created_by === userId;
  return { ...match, own, confirmed: !own && (await hasConfirmed(match.report.id)) };
}

// --- "Is this fixed?" (rules in 004_report_fixes.sql) ---------------------------
export async function hasSaidFixed(reportId) {
  const { data } = await supabase.from('report_fixes').select('report_id').eq('report_id', reportId).maybeSingle();
  return Boolean(data);
}

export async function sayFixed(reportId) {
  const { error } = await supabase.from('report_fixes').insert({ report_id: reportId });
  if (!error) return;
  if (error.code === '23505') throw new Error('You have already said this is fixed.');
  if (error.code === '42501') throw new Error('This report can\'t be marked as fixed. It may be fixed already.');
  throw new Error(error.message);
}

export async function undoFixed(reportId) {
  const { error } = await supabase.from('report_fixes').delete().eq('report_id', reportId);
  if (error) throw new Error(error.message);
}

export async function reopenReport(reportId) {
  const { error } = await supabase.rpc('reopen_report', { rid: reportId });
  if (error) throw new Error(error.message);
}

// --- Moderation (admins; RLS refuses everyone else) ---------------------------
export async function fetchPendingReports() {
  const { data, error } = await supabase.from('reports').select(COLUMNS).eq('status', 'pending').order('created_at', { ascending: true }).limit(100);
  if (error) throw new Error(error.message);
  return data;
}

export async function fetchRecentlyModerated() {
  const { data, error } = await supabase
    .from('reports')
    .select(COLUMNS)
    .in('status', ['approved', 'rejected'])
    .eq('is_sample', false)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return data;
}

export async function countPendingReports() {
  const { count } = await supabase.from('reports').select('id', { count: 'exact', head: true }).eq('status', 'pending');
  return count ?? 0;
}

export async function setReportStatus(id, status) {
  const { data, error } = await supabase.from('reports').update({ status }).eq('id', id).select('id, status');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Not allowed: only admins can moderate reports.');
  return data[0];
}

// Every report the admin can see (all statuses), for statistics and CSV export.
export async function fetchAllReportsForAdmin({ includeSample = false } = {}) {
  let q = supabase.from('reports').select(COLUMNS).order('created_at', { ascending: false }).limit(10000);
  if (!includeSample) q = q.eq('is_sample', false);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}
