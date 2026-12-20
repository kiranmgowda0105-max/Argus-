// Admin statistics and CSV export (Phase 7). Pure functions, tested in tests/stats.test.js.
import { AREAS, AREA_RADIUS_KM, CATEGORY_LABELS } from './config.js';
import { haversineKm } from './geo.js';

// Nearest named area within AREA_RADIUS_KM, else 'Other'.
export function areaOf(point, areas = AREAS, radiusKm = AREA_RADIUS_KM) {
  let best = null;
  let bestKm = Infinity;
  for (const a of areas) {
    const km = haversineKm(point, a);
    if (km < bestKm) [best, bestKm] = [a, km];
  }
  return best && bestKm <= radiusKm ? best.name : 'Other';
}

// Monday 00:00 (local time) of the week containing `d`.
export function weekStart(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Counts for the three charts and the status tiles.
export function reportStats(reports, { now = new Date(), weeks = 12 } = {}) {
  const byStatus = { pending: 0, approved: 0, rejected: 0 };
  const byCategory = Object.fromEntries(Object.keys(CATEGORY_LABELS).map((c) => [c, 0]));
  const byArea = {};
  const firstWeek = weekStart(now);
  firstWeek.setDate(firstWeek.getDate() - 7 * (weeks - 1));
  const weekKeys = Array.from({ length: weeks }, (_, i) => {
    const d = new Date(firstWeek);
    d.setDate(d.getDate() + 7 * i);
    return isoDay(d);
  });
  const byWeek = Object.fromEntries(weekKeys.map((k) => [k, 0]));

  for (const r of reports) {
    byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
    if (r.status === 'rejected') continue; // charts show reports that are (or may become) real data
    byCategory[r.category] = (byCategory[r.category] ?? 0) + 1;
    const area = areaOf(r);
    byArea[area] = (byArea[area] ?? 0) + 1;
    const wk = isoDay(weekStart(r.created_at));
    if (wk in byWeek) byWeek[wk] += 1;
  }
  // Areas sorted by count, "Other" last.
  const areaList = Object.entries(byArea).sort((a, b) => (a[0] === 'Other') - (b[0] === 'Other') || b[1] - a[1]);
  return { total: reports.length, byStatus, byCategory, byArea: areaList, byWeek: Object.entries(byWeek) };
}

// --- CSV -------------------------------------------------------------------------
// A cell that starts with = + - @ (or tab/CR) could run as a formula in Excel/Sheets: prefix it with '.
export function csvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_COLUMNS = ['created_at', 'category', 'severity', 'status', 'confirm_count', 'lat', 'lng', 'area', 'comment', 'has_photo', 'is_sample'];

// Reports → CSV text. No user ids are exported.
export function reportsToCsv(reports) {
  const rows = reports.map((r) => [
    r.created_at, r.category, r.severity, r.status, r.confirm_count, r.lat, r.lng, areaOf(r), r.comment ?? '', r.photo_url ? 'yes' : 'no', r.is_sample ? 'yes' : 'no',
  ]);
  return [CSV_COLUMNS, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
