// Safety scoring engine (handbook section 7).
// A weighted spatial risk model, not machine learning: every point can be explained.
//
// score = clamp(BASE_SCORE + police + activity + mainRoad + lighting + ratings − riskPoints, 0, 100)

import { lineString, point } from '@turf/helpers';
import { length } from '@turf/length';
import { pointToLineDistance } from '@turf/point-to-line-distance';
import {
  BASE_SCORE,
  SEVERITY,
  HALF_LIFE_DAYS,
  TIME_BANDS,
  CONFIRM_STEP,
  CONFIRM_CAP,
  REPORT_RADIUS_KM,
  RISK_SCALE_K,
  MAX_RISK_POINTS,
  ENV,
  MAIN_ROADS_COUNT_AS_LIT,
  SAMPLE_STEP_KM,
  SHORT_ROUTE_KM,
  RATING,
  BANDS,
} from './config.js';
import { makeProjector, pointGrid, lineGrid, sampleLine } from './spatial.js';
import { isOpenAt } from './openingHours.js';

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

export function ageInDays(item, now = new Date()) {
  return (now.getTime() - new Date(item.created_at).getTime()) / DAY_MS;
}

export function reportRisk(report, when, now) {
  const severity = report.severity ?? SEVERITY[report.category] ?? 0;
  return severity * freshness(ageInDays(report, now)) * timeBand(when).mult * confirmationBoost(report.confirm_count);
}

export function bandFor(score) {
  return BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1];
}

// Does an OSM place count as "activity" at this time?
// Night: only places known to be open (incl. 24/7). Day/evening: any place not known to be closed.
export function placeCountsAt(place, when, band = timeBand(when)) {
  const open = place.oh ? isOpenAt(place.oh, when) : null;
  return band.id === 'night' ? open === true : open !== false;
}

// --- Context: everything the scorer needs about the area, indexed once ----
// data: {
//   reports:  [{ id, lat, lng, category, severity?, confirm_count, created_at, status, is_sample }]
//   police:   [{ name, lat, lng }]
//   activity: [{ lat, lng, oh? }]           (oh = OSM opening_hours)
//   roads:    [{ c: [[lng, lat]...], main: bool, lit: 'yes' | 'no' | undefined }]
//   ratings:  [{ id, rating, tags, geometry: [[lng, lat]...], created_at, is_sample }]
//   envLoaded: true once OSM data for the area has arrived
// }

export function prepareContext({ reports = [], police = [], activity = [], roads = [], ratings = [], envLoaded = false } = {}) {
  const project = makeProjector();
  const litRoads = roads.filter((r) => r.lit === 'yes' || (MAIN_ROADS_COUNT_AS_LIT && r.main && r.lit !== 'no'));
  return {
    project,
    envLoaded,
    reports: reports.filter((r) => !r.status || r.status === 'approved'), // only approved reports count
    policeGrid: pointGrid(police, project, 0.5),
    mainRoadGrid: lineGrid(roads.filter((r) => r.main), project, 0.1),
    litGrid: lineGrid(litRoads, project, 0.1),
    activity,
    activityGrids: new Map(), // memoised per departure minute (opening hours depend on it)
    ratings,
    ratingGrid: lineGrid(
      ratings.filter((r) => Array.isArray(r.geometry) && r.geometry.length > 1).map((r) => ({ ...r, c: r.geometry })),
      project,
      0.1
    ),
  };
}

function activityGridFor(ctx, when, band) {
  const key = `${when.getDay()}-${when.getHours()}-${when.getMinutes()}`;
  if (!ctx.activityGrids.has(key)) {
    const counted = ctx.activity.filter((p) => placeCountsAt(p, when, band));
    ctx.activityGrids.set(key, pointGrid(counted, ctx.project, 0.2));
  }
  return ctx.activityGrids.get(key);
}

// --- Main scoring function ------------------------------------------------
// route: { coordinates: [[lng, lat], ...], durationMin }
// when:  planned departure time (Date)   now: current time, used for report and rating age

export function scoreRoute(route, ctx, { when = new Date(), now = new Date() } = {}) {
  const line = lineString(route.coordinates);
  const lengthKm = length(line);
  const band = timeBand(when);

  // 1. Reports within 50 m of the route → risk points.
  const hits = [];
  for (const r of ctx.reports) {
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
  const perKm = RISK_SCALE_K / Math.max(lengthKm, 0.001);
  const rawRiskPoints = totalRisk * perKm;
  const riskPoints = Math.min(MAX_RISK_POINTS, rawRiskPoints);
  const capScale = rawRiskPoints > 0 ? riskPoints / rawRiskPoints : 1; // shrink each factor if capped

  // 2. Environment: share of 100 m sample points meeting each condition.
  const samples = sampleLine(route.coordinates, SAMPLE_STEP_KM, SHORT_ROUTE_KM, ctx.project);
  const activityGrid = activityGridFor(ctx, when, band);
  let nPolice = 0, nActive = 0, nMain = 0, nLit = 0;
  const ratingHits = new Map(); // rating id → number of samples near it
  for (const [x, y] of samples) {
    if (ctx.policeGrid.any(x, y, ENV.police.radiusKm)) nPolice++;
    if (activityGrid.any(x, y, ENV.activity.radiusKm)) nActive++;
    if (ctx.mainRoadGrid.any(x, y, ENV.mainRoad.radiusKm)) nMain++;
    if (ctx.litGrid.any(x, y, ENV.lighting.radiusKm)) nLit++;
    const seen = new Set();
    ctx.ratingGrid.near(x, y, RATING.radiusKm, (r) => {
      if (!seen.has(r.id)) {
        seen.add(r.id);
        ratingHits.set(r.id, (ratingHits.get(r.id) ?? 0) + 1);
      }
    });
  }
  const n = samples.length;
  const coverage = {
    police: nPolice / n,
    activity: nActive / n,
    mainRoad: nMain / n,
    lighting: band.id === 'day' ? 1 : nLit / n, // daylight: the whole route counts as lit
  };
  const bonus = {
    police: ENV.police.max * coverage.police,
    activity: ENV.activity.max * coverage.activity,
    mainRoad: ENV.mainRoad.max * coverage.mainRoad,
    lighting: ENV.lighting.max * coverage.lighting,
  };

  // 3. Post-trip ratings on overlapping roads → adjustment between −10 and +10.
  let wSum = 0, wrSum = 0;
  const usedRatings = [];
  for (const r of ctx.ratings) {
    const hitsN = ratingHits.get(r.id);
    if (!hitsN) continue;
    const overlap = hitsN / n;
    const w = overlap * freshness(ageInDays(r, now));
    wSum += w;
    wrSum += w * r.rating;
    usedRatings.push({ id: r.id, rating: r.rating, overlap, isSample: !!r.is_sample });
  }
  const shrunkAvg = (wrSum + RATING.neutral * RATING.prior) / (wSum + RATING.prior);
  const ratingAdj = usedRatings.length ? (RATING.max * (shrunkAvg - RATING.neutral)) / 2 : 0;

  // 4. Final score.
  const envTotal = bonus.police + bonus.activity + bonus.mainRoad + bonus.lighting;
  const score = clamp(BASE_SCORE + envTotal + ratingAdj - riskPoints, 0, 100);

  // Explanation list (7.5): biggest report first, then environment, then ratings.
  const factors = hits
    .map((h) => ({ type: 'report', ...h, points: -h.risk * perKm * capScale, timeBand: band.id }))
    .sort((a, b) => a.points - b.points);
  for (const k of ['police', 'activity', 'mainRoad', 'lighting']) {
    factors.push({ type: k, coverage: coverage[k], points: bonus[k], daylight: k === 'lighting' && band.id === 'day' });
  }
  if (usedRatings.length) {
    const avg = wSum ? wrSum / wSum : 0;
    factors.push({ type: 'ratings', count: usedRatings.length, avg, points: ratingAdj, isSample: usedRatings.some((r) => r.isSample) });
  }

  return {
    score,
    band: bandFor(score).id,
    base: BASE_SCORE,
    lengthKm,
    durationMin: route.durationMin,
    riskPoints,
    bonus,
    coverage,
    ratingAdj,
    envLoaded: ctx.envLoaded,
    reportCount: hits.length,
    noCommunityData: hits.length === 0 && usedRatings.length === 0,
    timeBand: band,
    factors,
  };
}

// --- Fastest ↔ safest slider (7.6) --------------------------------------
// scored: [{ id, durationMin, distanceKm, safety: { score } }], s ∈ [0, 1] (0 = fastest, 1 = safest)

export function recommend(scored, s) {
  if (!scored.length) return { recommendedId: null, fastestId: null, safestId: null, blended: {} };
  const fastest = scored.reduce((a, b) => (b.durationMin < a.durationMin ? b : a));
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
