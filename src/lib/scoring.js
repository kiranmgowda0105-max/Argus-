// Safety scoring engine (handbook section 7).
// A weighted spatial risk model, not machine learning: every point can be explained.

import { lineString, point } from '@turf/helpers';
import { length } from '@turf/length';
import { pointToLineDistance } from '@turf/point-to-line-distance';
import { along } from '@turf/along';
import { distance } from '@turf/distance';
import {
  SEVERITY,
  HALF_LIFE_DAYS,
  TIME_BANDS,
  CONFIRM_STEP,
  CONFIRM_CAP,
  REPORT_RADIUS_KM,
  RISK_SCALE_K,
  MAX_RISK_POINTS,
  POLICE_MAX_BONUS,
  POLICE_RADIUS_KM,
  SAMPLE_STEP_KM,
  SHORT_ROUTE_KM,
  BANDS,
} from './config.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// --- Individual factors -------------------------------------------------

export function freshness(ageDays) {
  return 0.5 ** (Math.max(0, ageDays) / HALF_LIFE_DAYS);
}

export function confirmationBoost(confirmCount = 0) {
  return 1 + CONFIRM_STEP * Math.min(Math.max(0, confirmCount), CONFIRM_CAP);
}

// Which time band a departure time falls in: { id, label, mult }
export function timeBand(when = new Date()) {
  const h = when.getHours();
  if (h >= TIME_BANDS.night.from || h < TIME_BANDS.night.to) return { id: 'night', ...TIME_BANDS.night };
  if (h >= TIME_BANDS.evening.from && h < TIME_BANDS.evening.to) return { id: 'evening', ...TIME_BANDS.evening };
  return { id: 'day', ...TIME_BANDS.day };
}

export function ageInDays(report, now = new Date()) {
  return (now.getTime() - new Date(report.created_at).getTime()) / DAY_MS;
}

export function reportRisk(report, when, now) {
  const severity = report.severity ?? SEVERITY[report.category] ?? 0;
  return severity * freshness(ageInDays(report, now)) * timeBand(when).mult * confirmationBoost(report.confirm_count);
}

export function bandFor(score) {
  return BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1];
}

// Share (0–1) of the route within POLICE_RADIUS_KM of any station.
// Samples a point every SAMPLE_STEP_KM; routes under SHORT_ROUTE_KM check only start and end.
export function policeCoverage(line, lengthKm, stations) {
  if (!stations?.length) return 0;
  const coords = line.geometry.coordinates;
  let samples;
  if (lengthKm < SHORT_ROUTE_KM) {
    samples = [point(coords[0]), point(coords[coords.length - 1])];
  } else {
    samples = [];
    for (let d = 0; d < lengthKm; d += SAMPLE_STEP_KM) samples.push(along(line, d));
    samples.push(point(coords[coords.length - 1]));
  }
  const stationPoints = stations.map((s) => point([s.lng, s.lat]));
  const covered = samples.filter((p) => stationPoints.some((s) => distance(p, s) <= POLICE_RADIUS_KM)).length;
  return covered / samples.length;
}

// --- Main scoring function (algorithm 7.2) ------------------------------
// route:    { coordinates: [[lng, lat], ...], durationMin }
// reports:  [{ id, lat, lng, category, severity?, confirm_count, created_at, status }]
// stations: [{ name, lat, lng }]
// when:     planned departure time (Date)   now: current time, used for report age

export function scoreRoute(route, reports = [], stations = [], { when = new Date(), now = new Date() } = {}) {
  const line = lineString(route.coordinates);
  const lengthKm = length(line); // km
  const band = timeBand(when);

  // Steps 3–4: reports within 50 m of the route.
  const hits = [];
  for (const r of reports) {
    if (r.status && r.status !== 'approved') continue; // only approved reports count
    const d = pointToLineDistance(point([r.lng, r.lat]), line); // km
    if (d > REPORT_RADIUS_KM) continue;
    hits.push({
      id: r.id,
      category: r.category,
      ageDays: ageInDays(r, now),
      confirmCount: r.confirm_count ?? 0,
      isSample: !!r.is_sample,
      risk: reportRisk(r, when, now),
    });
  }
  const totalRisk = hits.reduce((s, h) => s + h.risk, 0);

  // Step 5: risk per km → points. Guard against zero length.
  const perKm = RISK_SCALE_K / Math.max(lengthKm, 0.001);
  const rawRiskPoints = totalRisk * perKm;
  const riskPoints = Math.min(MAX_RISK_POINTS, rawRiskPoints);
  const capScale = rawRiskPoints > 0 ? riskPoints / rawRiskPoints : 1; // shrink each factor if capped

  // Step 6: police coverage bonus.
  const coverage = policeCoverage(line, lengthKm, stations);
  const policeBonus = POLICE_MAX_BONUS * coverage;

  // Step 7.
  const score = clamp(100 - riskPoints + policeBonus, 0, 100);

  // Explanation list (7.5): each report's share of riskPoints, biggest first, then the police bonus.
  const factors = hits
    .map((h) => ({ type: 'report', ...h, points: -h.risk * perKm * capScale, timeBand: band.id }))
    .sort((a, b) => a.points - b.points);
  factors.push({ type: 'police', coverage, points: policeBonus });

  return {
    score,
    band: bandFor(score).id,
    lengthKm,
    durationMin: route.durationMin,
    riskPoints,
    policeBonus,
    coverage,
    reportCount: hits.length,
    noCommunityData: hits.length === 0,
    timeBand: band,
    factors,
  };
}

// --- Fastest ↔ safest slider (7.6) --------------------------------------
// scored: [{ id, durationMin, distanceKm, safety: { score } }], s ∈ [0, 1] (0 = fastest, 1 = safest)
// Returns { recommendedId, fastestId, safestId, blended: { [id]: value } }

export function recommend(scored, s) {
  if (!scored.length) return { recommendedId: null, fastestId: null, safestId: null, blended: {} };
  const fastest = scored.reduce((a, b) => (b.durationMin < a.durationMin ? b : a));
  // Safest: highest score; on a tie, the quicker route.
  const safest = scored.reduce((a, b) =>
    b.safety.score > a.safety.score || (b.safety.score === a.safety.score && b.durationMin < a.durationMin) ? b : a
  );
  const blended = {};
  let best = null;
  for (const r of scored) {
    const timeScore = (100 * fastest.durationMin) / r.durationMin;
    blended[r.id] = (1 - s) * timeScore + s * r.safety.score;
    if (!best || blended[r.id] > blended[best.id] + 1e-9) best = r;
  }
  return { recommendedId: best.id, fastestId: fastest.id, safestId: safest.id, blended };
}
