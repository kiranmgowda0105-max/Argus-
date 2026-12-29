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
  DARK,
  SAME_PROBLEM_KM,
  MERGE_CATEGORIES,
  CONFIDENCE,
  RISK_SCALE_K,
  RISK_WARNING,
  STRETCH,
  UNKNOWN_BAND,
  DUPLICATE_MAX_DAYS,
  MAX_RISK_POINTS,
  ENV,
  ASSUMED_LIT,
  LIGHT_MAP,
  AVOID,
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

export function isDark(when = new Date()) {
  const h = when.getHours() + when.getMinutes() / 60;
  return h >= DARK.from || h < DARK.to;
}

export function ageInDays(item, now = new Date()) {
  return (now.getTime() - new Date(item.created_at).getTime()) / DAY_MS;
}

export function reportRisk(report, when, now) {
  if (report.category === 'lighting' && !isDark(when)) return 0; // a dark street is not a problem at noon
  const severity = report.severity ?? SEVERITY[report.category] ?? 0;
  return severity * freshness(ageInDays(report, now)) * timeBand(when).mult * confirmationBoost(report.confirm_count);
}

// Total risk → points out of 100 (see RISK_SCALE_K).
export const riskToPoints = (totalRisk) => MAX_RISK_POINTS * (1 - Math.exp((-RISK_SCALE_K * totalRisk) / MAX_RISK_POINTS));

// Reports of the same street problem close together → one problem. The newest report leads; every other
// report counts as one confirmation. spots = all their positions, so a route near any of them is affected.
export function mergeReports(reports, project = makeProjector()) {
  const problems = [];
  const newestFirst = [...reports].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  for (const r of newestFirst) {
    const [x, y] = project(r.lng, r.lat);
    const same = MERGE_CATEGORIES.includes(r.category)
      ? problems.find((p) => p.category === r.category && Math.hypot(p.x - x, p.y - y) <= SAME_PROBLEM_KM)
      : null;
    if (same) {
      same.spots.push([r.lng, r.lat]);
      same.merged++;
      same.confirm_count += 1 + (r.confirm_count ?? 0);
      same.is_sample = same.is_sample || !!r.is_sample;
    } else {
      problems.push({ ...r, confirm_count: r.confirm_count ?? 0, is_sample: !!r.is_sample, x, y, merged: 1, spots: [[r.lng, r.lat]] });
    }
  }
  return problems;
}

// The nearest recent report of the same street problem at this pin, or null. Never for harassment: each
// report may be a separate incident.
export function findSameProblem(reports, { lat, lng, category }, now = new Date()) {
  if (!MERGE_CATEGORIES.includes(category)) return null;
  const project = makeProjector();
  const [x, y] = project(lng, lat);
  let best = null;
  for (const r of reports) {
    if (r.category !== category || r.fixed_at || r.status === 'rejected' || ageInDays(r, now) > DUPLICATE_MAX_DAYS) continue;
    const [rx, ry] = project(r.lng, r.lat);
    const km = Math.hypot(rx - x, ry - y);
    if (km <= SAME_PROBLEM_KM && (!best || km < best.distanceM / 1000)) best = { report: r, distanceM: km * 1000 };
  }
  return best;
}

// Parts of the route near problems that count against it, for the map: [{ level: 'some' | 'high', coordinates }]
// problems: [{ risk, spots: [[lng, lat], ...] }]
export function riskStretches(coordinates, problems, project = makeProjector()) {
  const active = problems.filter((p) => p.risk > 0).map((p) => ({ risk: p.risk, spots: p.spots.map((s) => project(...s)) }));
  if (!active.length) return [];
  const levelAt = ([lng, lat]) => {
    const [x, y] = project(lng, lat);
    let risk = 0;
    for (const p of active) if (p.spots.some(([sx, sy]) => Math.hypot(sx - x, sy - y) <= STRETCH.radiusKm)) risk += p.risk;
    return risk >= STRETCH.highRisk ? 'high' : risk >= STRETCH.minRisk ? 'some' : null;
  };
  const stretches = [];
  let open = null;
  const add = (a, b) => {
    const level = levelAt([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    if (open && open.level === level) open.coordinates.push(b);
    else {
      open = level && { level, coordinates: [a, b] };
      if (open) stretches.push(open);
    }
  };
  for (let i = 1; i < coordinates.length; i++) {
    const [a, b] = [coordinates[i - 1], coordinates[i]];
    const [ax, ay] = project(...a);
    const [bx, by] = project(...b);
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.02)); // pieces of at most 20 m
    let prev = a;
    for (let s = 1; s <= steps; s++) {
      const next = s === steps ? b : [a[0] + ((b[0] - a[0]) * s) / steps, a[1] + ((b[1] - a[1]) * s) / steps];
      add(prev, next);
      prev = next;
    }
  }
  return stretches;
}

export function bandFor(score) {
  return BANDS.find((b) => score >= b.min) ?? BANDS[BANDS.length - 1];
}

// The band to SHOW: never a green "Safer" on a route we know little about.
export function displayBand({ score, confidence }) {
  const band = bandFor(score);
  return band.id === 'green' && confidence?.level === 'low' ? UNKNOWN_BAND : band;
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
//   lights:   [[lng, lat], ...]             (city street light map)
//   ratings:  [{ id, rating, tags, geometry: [[lng, lat]...], created_at, is_sample }]
//   envLoaded: true once OSM data for the area has arrived
// }

export function prepareContext({ reports = [], police = [], activity = [], roads = [], lights = [], ratings = [], envLoaded = false, envComplete = envLoaded } = {}) {
  const project = makeProjector();
  const approved = reports.filter((r) => (!r.status || r.status === 'approved') && !r.fixed_at); // only approved, unfixed reports count
  const problems = mergeReports(approved, project);
  return {
    project,
    envLoaded,
    envComplete, // false while some street data is still missing
    problems,
    problemGrid: pointGrid(problems, project, 0.25),
    policeGrid: pointGrid(police, project, 0.5),
    mainRoadGrid: lineGrid(roads.filter((r) => r.main), project, 0.1),
    litGrid: lineGrid(roads.filter((r) => r.lit === 'yes'), project, 0.1),
    unlitGrid: lineGrid(roads.filter((r) => r.lit === 'no'), project, 0.1),
    lightGrid: pointGrid(lights.map(([lng, lat]) => ({ lng, lat, xy: project(lng, lat) })), project, 0.05),
    assumedLit: envLoaded || roads.length ? ASSUMED_LIT : 0, // no estimate before any street data has arrived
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

// Is this spot lit after dark? → { lit: 0 to 1, known: from real data, not our estimate }
function lightingAt(ctx, x, y) {
  const r = ENV.lighting.radiusKm;
  if (ctx.lightGrid.any(x, y, r) || ctx.litGrid.any(x, y, r)) return { lit: 1, known: true };
  const sides = new Set();
  ctx.lightGrid.near(x, y, LIGHT_MAP.radiusKm, ({ xy }) => {
    sides.add((xy[0] > x ? 1 : 0) + (xy[1] > y ? 2 : 0));
    return sides.size >= LIGHT_MAP.minSides; // enough: stop looking
  });
  if (sides.size >= LIGHT_MAP.minSides || ctx.unlitGrid.any(x, y, r)) return { lit: 0, known: true };
  return { lit: ctx.assumedLit, known: false };
}

// --- Main scoring function ------------------------------------------------
// route: { coordinates: [[lng, lat], ...], durationMin }
// when:  planned departure time (Date)   now: current time, used for report and rating age

export function scoreRoute(route, ctx, { when = new Date(), now = new Date() } = {}) {
  const line = lineString(route.coordinates);
  const lengthKm = length(line);
  const band = timeBand(when);

  // 1. Reported problems within 50 m of the route → risk points.
  const hits = [];
  const nearby = []; // the same problems with their positions, for the map
  for (const r of ctx.problems) {
    const d = Math.min(...r.spots.map((p) => pointToLineDistance(point(p), line))); // km
    if (d > REPORT_RADIUS_KM) continue;
    hits.push({
      id: r.id,
      category: r.category,
      ageDays: ageInDays(r, now),
      confirmCount: r.confirm_count,
      merged: r.merged, // number of reports of this same problem
      isSample: r.is_sample,
      risk: reportRisk(r, when, now),
    });
    nearby.push({ risk: hits.at(-1).risk, spots: r.spots });
  }
  const totalRisk = hits.reduce((s, h) => s + h.risk, 0);
  const riskPoints = riskToPoints(totalRisk);
  const perRisk = totalRisk > 0 ? riskPoints / totalRisk : 0; // each problem's share, for the explanation

  // 2. Environment: share of 100 m sample points meeting each condition.
  const samples = sampleLine(route.coordinates, SAMPLE_STEP_KM, SHORT_ROUTE_KM, ctx.project);
  const activityGrid = activityGridFor(ctx, when, band);
  const dark = isDark(when);
  let nPolice = 0, nActive = 0, nMain = 0, nLit = 0, nLightKnown = 0;
  const ratingHits = new Map(); // rating id → number of samples near it
  const recent = (item) => ageInDays(item, now) <= CONFIDENCE.maxAgeDays;
  const known = new Map(); // recent community items near the route: id → is it sample data?
  let nKnown = 0;
  for (const [x, y] of samples) {
    if (ctx.policeGrid.any(x, y, ENV.police.radiusKm)) nPolice++;
    if (activityGrid.any(x, y, ENV.activity.radiusKm)) nActive++;
    if (ctx.mainRoadGrid.any(x, y, ENV.mainRoad.radiusKm)) nMain++;
    if (dark) {
      const { lit, known: certain } = lightingAt(ctx, x, y);
      nLit += lit;
      if (certain) nLightKnown++;
    }
    const seen = new Set();
    let covered = false;
    ctx.problemGrid.near(x, y, CONFIDENCE.radiusKm, (r) => {
      if (!recent(r)) return;
      covered = true;
      known.set(`p${r.id}`, r.is_sample);
    });
    ctx.ratingGrid.near(x, y, RATING.radiusKm, (r) => {
      if (!seen.has(r.id)) {
        seen.add(r.id);
        ratingHits.set(r.id, (ratingHits.get(r.id) ?? 0) + 1);
        if (recent(r)) {
          covered = true;
          known.set(`r${r.id}`, !!r.is_sample);
        }
      }
    });
    if (covered) nKnown++;
  }
  const n = samples.length;
  const coverage = {
    police: nPolice / n,
    activity: nActive / n,
    mainRoad: nMain / n,
    lighting: dark ? nLit / n : 1, // daylight: the whole route counts as lit
  };
  const bonus = {
    police: ENV.police.max * coverage.police,
    activity: ENV.activity.max * coverage.activity,
    mainRoad: ENV.mainRoad.max * (dark ? coverage.mainRoad : 1), // by day small roads count the same
    lighting: ENV.lighting.max * coverage.lighting,
  };

  // 3. Post-trip ratings on overlapping roads → adjustment (see RATING).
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
    .map((h) => ({ type: 'report', ...h, points: h.risk ? -h.risk * perRisk : 0, timeBand: band.id }))
    .sort((a, b) => a.points - b.points);
  for (const k of ['police', 'activity', 'mainRoad', 'lighting']) {
    factors.push({ type: k, coverage: coverage[k], points: bonus[k], daylight: (k === 'lighting' || k === 'mainRoad') && !dark, ...(k === 'lighting' && { known: nLightKnown / n }) });
  }
  if (usedRatings.length) {
    const avg = wSum ? wrSum / wSum : 0;
    factors.push({ type: 'ratings', count: usedRatings.length, avg, points: ratingAdj, isSample: usedRatings.some((r) => r.isSample) });
  }

  // 5. How much is known (shown next to the score, never changes it).
  const confidence = confidenceFor({ coverage: nKnown / n, items: known.size, envLoaded: ctx.envLoaded, envComplete: ctx.envComplete });
  confidence.sampleItems = [...known.values()].filter(Boolean).length;

  return {
    score,
    confidence,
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
    stretches: riskStretches(route.coordinates, nearby, ctx.project),
    factors,
  };
}

// coverage = share of the route with recent community data near it; items = number of reports + ratings.
export function confidenceFor({ coverage, items, envLoaded, envComplete }) {
  const enough = (c) => coverage >= c.coverage && items >= c.items;
  let level = 'low';
  if (envLoaded && enough(CONFIDENCE.high) && envComplete) level = 'high';
  else if (envLoaded && enough(CONFIDENCE.medium)) level = 'medium';
  return { level, coverage, items };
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

// Warning for the selected route: null unless it is in the red band.
// safer = the route to offer instead (null if none is clearly safer), extraMin = its extra travel time.
export function riskWarning(scored, selectedId) {
  const selected = scored.find((r) => r.id === selectedId);
  if (!selected || bandFor(selected.safety.score).id !== 'red') return null;
  const extra = (r) => r.durationMin - selected.durationMin;
  const limit = Math.max(RISK_WARNING.maxExtraMin, RISK_WARNING.maxExtraShare * selected.durationMin);
  const better = scored.filter((r) => r.safety.score - selected.safety.score >= RISK_WARNING.minGain);
  const quick = better.filter((r) => extra(r) <= limit);
  const safer = (quick.length ? quick : better).reduce((a, b) => (!a || b.safety.score > a.safety.score ? b : a), null);
  return { safer, extraMin: safer ? extra(safer) : 0 };
}

// --- Route around reported problems -----------------------------------------
// Positions of the problems on these routes that a detour should keep clear of, worst first.
export function spotsToAvoid(ctx, routes, { when, now = new Date() }) {
  if (!routes.length) return [];
  const xy = (p) => ctx.project(p[0], p[1]);
  const far = (a, b, km) => Math.hypot(a[0] - b[0], a[1] - b[1]) > km;
  const ends = [routes[0].coordinates[0], routes[0].coordinates.at(-1)].map(xy);
  const lines = routes.map((r) => lineString(r.coordinates));
  return ctx.problems
    .map((p) => ({ spots: p.spots, risk: reportRisk(p, when, now) }))
    .filter((p) => p.risk >= AVOID.minRisk && p.spots.some((s) => lines.some((l) => pointToLineDistance(point(s), l) <= REPORT_RADIUS_KM)))
    .sort((a, b) => b.risk - a.risk)
    .flatMap((p) => p.spots)
    .filter((s) => ends.every((e) => far(xy(s), e, AVOID.endsKm)))
    .slice(0, AVOID.maxSpots);
}

// Is the detour a real extra choice? Every other route must be clearly worse or slower.
export function worthShowing(detour, others) {
  const fastest = Math.min(...others.map((r) => r.durationMin));
  return (
    detour.durationMin <= AVOID.maxTime * fastest &&
    others.every((r) => detour.safety.score >= r.safety.score + AVOID.minGain || detour.durationMin < r.durationMin - 1) &&
    others.some((r) => detour.safety.score >= r.safety.score + AVOID.minGain)
  );
}

// The recommendation in plain terms, compared with the fastest route.
// kind: fine | unchecked (fastest has no problems) · avoids | streets (another route is recommended, and why)
//       tradeoff (fastest recommended, but a clearly safer one exists) · no-better
export function compareWithFastest(scored, recommendedId) {
  const { fastestId, safestId } = recommend(scored, 1);
  const byId = (id) => scored.find((r) => r.id === id);
  const [fastest, rec, safest] = [byId(fastestId), byId(recommendedId), byId(safestId)];
  if (!fastest || !rec) return null;
  const count = (r) => r.safety.factors.filter((f) => f.type === 'report' && f.points <= -0.5).length;
  const versus = (other) => ({
    other,
    otherProblems: count(other),
    fastestProblems: count(fastest),
    extraMin: Math.round(other.durationMin) - Math.round(fastest.durationMin),
    gain: Math.round(other.safety.score) - Math.round(fastest.safety.score),
  });
  if (rec !== fastest) {
    const v = versus(rec);
    if (v.otherProblems < v.fastestProblems) return { kind: 'avoids', ...v };
    const diff = {};
    for (const k of ['police', 'activity', 'mainRoad', 'lighting']) diff[k] = rec.safety.bonus[k] - fastest.safety.bonus[k];
    diff.ratings = rec.safety.ratingAdj - fastest.safety.ratingAdj;
    const reason = Object.keys(diff).reduce((a, b) => (diff[b] > diff[a] ? b : a));
    return { kind: 'streets', reason, unchecked: rec.safety.confidence.level === 'low', ...v };
  }
  if (!count(fastest)) return { kind: fastest.safety.confidence.level === 'low' ? 'unchecked' : 'fine', ...versus(fastest) };
  const v = versus(safest);
  return { kind: v.gain >= RISK_WARNING.minGain ? 'tradeoff' : 'no-better', ...v };
}
