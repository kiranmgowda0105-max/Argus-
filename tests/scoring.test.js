import { describe, it, expect } from 'vitest';
import {
  scoreRoute,
  prepareContext,
  freshness,
  confirmationBoost,
  timeBand,
  bandFor,
  displayBand,
  recommend,
  placeCountsAt,
  riskToPoints,
  isDark,
  riskWarning,
  riskStretches,
  findSameProblem,
  spotsToAvoid,
  worthShowing,
  compareWithFastest,
} from '../src/lib/scoring.js';
import { BASE_SCORE } from '../src/lib/config.js';

// Test geometry: a straight east–west road along latitude 12.97 (Bengaluru).
const LAT = 12.97;
const LNG0 = 77.6;
const KM_PER_DEG_LNG = 111.195 * Math.cos((LAT * Math.PI) / 180);
const KM_PER_DEG_LAT = 111.195;

function straightRoute(km, durationMin = 10) {
  const steps = Math.max(1, Math.round(km * 10));
  const coordinates = Array.from({ length: steps + 1 }, (_, i) => [LNG0 + (km * i) / steps / KM_PER_DEG_LNG, LAT]);
  return { coordinates, durationMin };
}
// A point `alongKm` along the test road and `offsetKm` north of it.
const at = (alongKm, offsetKm = 0) => ({ lng: LNG0 + alongKm / KM_PER_DEG_LNG, lat: LAT + offsetKm / KM_PER_DEG_LAT });
// A road line from a to b km along the test road (offset north by offsetKm).
const road = (a, b, extra = {}, offsetKm = 0) => ({ c: [[at(a, offsetKm).lng, at(a, offsetKm).lat], [at(b, offsetKm).lng, at(b, offsetKm).lat]], ...extra });

const NOW = new Date(2026, 10, 29, 12, 0); // Sunday 29 Nov 2026, noon
const DAY = new Date(2026, 10, 29, 12, 0);
const EVENING = new Date(2026, 10, 29, 19, 0);
const NIGHT = new Date(2026, 10, 29, 23, 0);
const daysAgo = (d) => new Date(NOW.getTime() - d * 86400000).toISOString();

let nextId = 1;
const report = (pos, extra = {}) => ({
  id: `t${nextId++}`,
  ...pos,
  category: 'harassment',
  confirm_count: 0,
  created_at: daysAgo(0),
  status: 'approved',
  ...extra,
});
const rating = (geometryKm, stars, extra = {}) => ({
  id: `rt${nextId++}`,
  rating: stars,
  tags: [],
  geometry: road(...geometryKm).c,
  created_at: daysAgo(0),
  ...extra,
});

const score = (route, data, when = DAY) => scoreRoute(route, prepareContext(data), { when, now: NOW });

describe('report distance (50 m rule)', () => {
  const route = straightRoute(2);
  it('counts a report on the route', () => {
    expect(score(route, { reports: [report(at(1, 0))] }).reportCount).toBe(1);
  });
  it('counts a report 40 m away', () => {
    expect(score(route, { reports: [report(at(1, 0.04))] }).reportCount).toBe(1);
  });
  it('ignores a report 60 m away', () => {
    const r = score(route, { reports: [report(at(1, 0.06))] });
    expect(r.reportCount).toBe(0);
    expect(r.riskPoints).toBe(0);
  });
});

describe('freshness decay', () => {
  it('gives weights 1, 0.5 and 0.25 at 0, 30 and 60 days', () => {
    expect(freshness(0)).toBe(1);
    expect(freshness(30)).toBeCloseTo(0.5, 10);
    expect(freshness(60)).toBeCloseTo(0.25, 10);
  });
  it('an older report removes fewer points', () => {
    const route = straightRoute(2);
    const fresh = score(route, { reports: [report(at(1), { created_at: daysAgo(0) })] });
    const old = score(route, { reports: [report(at(1), { created_at: daysAgo(60) })] });
    expect(fresh.riskPoints).toBeCloseTo(riskToPoints(5), 6);
    expect(old.riskPoints).toBeCloseTo(riskToPoints(5 * 0.25), 6);
  });
});

describe('time of day', () => {
  it('night gives higher risk than day for the same report', () => {
    const route = straightRoute(2);
    const reports = [report(at(1))];
    const day = score(route, { reports }, DAY);
    const night = score(route, { reports }, NIGHT);
    expect(day.riskPoints).toBeCloseTo(riskToPoints(5), 6);
    expect(night.riskPoints).toBeCloseTo(riskToPoints(5 * 1.6), 6);
    expect(night.score).toBeLessThan(day.score);
  });
  it('uses the right band at the boundaries', () => {
    const h = (hour, min = 0) => timeBand(new Date(2026, 10, 29, hour, min)).id;
    expect(h(4, 59)).toBe('night');
    expect(h(5, 0)).toBe('day');
    expect(h(16, 59)).toBe('day');
    expect(h(17, 0)).toBe('evening');
    expect(h(20, 59)).toBe('evening');
    expect(h(21, 0)).toBe('night');
    expect(h(0, 0)).toBe('night');
  });
});

describe('score range and baseline', () => {
  it('is never below 0', () => {
    const route = straightRoute(1);
    const reports = Array.from({ length: 30 }, (_, i) => report(at(i / 30), { confirm_count: 5 }));
    const r = score(route, { reports }, NIGHT);
    expect(r.riskPoints).toBeGreaterThan(99);
    expect(r.riskPoints).toBeLessThanOrEqual(100);
    expect(r.score).toBe(0);
  });
  it('never goes above 100 and reaches 100 with every bonus', () => {
    const route = straightRoute(0.8);
    const r = score(route, {
      police: [{ name: 'PS', ...at(0.4) }],
      activity: Array.from({ length: 9 }, (_, i) => ({ ...at(i / 10), oh: '24/7' })),
      roads: [road(-0.1, 0.9, { main: true, lit: 'yes' })],
      ratings: [rating([-0.1, 0.9], 5)],
      envLoaded: true,
    }, NIGHT);
    expect(r.bonus).toMatchObject({ police: 10, activity: 10, mainRoad: 10, lighting: 10 });
    expect(r.score).toBe(100);
  });
  it('a route with no reports and no environment data scores the base at night', () => {
    const r = score(straightRoute(3), {}, NIGHT);
    expect(r.score).toBe(BASE_SCORE);
    expect(r.noCommunityData).toBe(true);
  });
  it('by day the lighting and main-road bonuses are full (daylight)', () => {
    const r = score(straightRoute(3), {}, DAY);
    expect(r.coverage.lighting).toBe(1);
    expect(r.score).toBe(BASE_SCORE + 20);
  });
});

describe('confirmation boost', () => {
  it('is capped at +50%', () => {
    expect(confirmationBoost(0)).toBe(1);
    expect(confirmationBoost(3)).toBeCloseTo(1.3, 10);
    expect(confirmationBoost(5)).toBeCloseTo(1.5, 10);
    expect(confirmationBoost(50)).toBeCloseTo(1.5, 10);
  });
});

describe('moderation', () => {
  it('ignores pending and rejected reports', () => {
    const route = straightRoute(2);
    const reports = [report(at(0.5), { status: 'pending' }), report(at(1), { status: 'rejected' })];
    expect(score(route, { reports }).reportCount).toBe(0);
  });
});

describe('worked example (handbook 7.4, route A risk)', () => {
  it('gives about 29 risk points for a total risk of 17.16 at night', () => {
    const route = straightRoute(4.2);
    const reports = [
      report(at(1), { category: 'isolated', created_at: daysAgo(10), confirm_count: 2 }),
      report(at(2), { category: 'harassment', created_at: daysAgo(5), confirm_count: 3 }),
      report(at(3), { category: 'lighting', created_at: daysAgo(20), confirm_count: 1 }),
    ];
    const r = score(route, { reports }, NIGHT);
    expect(r.lengthKm).toBeCloseTo(4.2, 2);
    expect(r.riskPoints).toBeCloseTo(29.0, 0);
  });
});

describe('police bonus (max +10)', () => {
  it('covers about a quarter of a 2 km route from a station at the start', () => {
    const r = score(straightRoute(2), { police: [{ name: 'PS', ...at(0) }] });
    expect(r.coverage.police).toBeGreaterThan(0.2);
    expect(r.coverage.police).toBeLessThan(0.35);
    expect(r.bonus.police).toBeCloseTo(10 * r.coverage.police, 10);
  });
  it('checks only start and end points on a route under 300 m', () => {
    const r = score(straightRoute(0.2), { police: [{ name: 'PS', ...at(-0.45) }] });
    expect(r.coverage.police).toBe(0.5); // start within 500 m, end (650 m away) is not
  });
});

describe('main road and lighting', () => {
  const route = straightRoute(2);
  it('counts the share of the route on a main road', () => {
    const r = score(route, { roads: [road(0, 1, { main: true })] }, NIGHT);
    expect(r.coverage.mainRoad).toBeGreaterThan(0.45);
    expect(r.coverage.mainRoad).toBeLessThan(0.6);
  });
  it('ignores a main road 60 m away', () => {
    const r = score(route, { roads: [road(0, 2, { main: true }, 0.06)] }, NIGHT);
    expect(r.coverage.mainRoad).toBe(0);
  });
  it('uses the estimate for an untagged road at night, and nothing if tagged lit=no', () => {
    const lit = score(route, { roads: [road(0, 2, { main: true })] }, NIGHT);
    const dark = score(route, { roads: [road(0, 2, { main: true, lit: 'no' })] }, NIGHT);
    expect(lit.coverage.lighting).toBeCloseTo(0.7, 6);
    expect(dark.coverage.lighting).toBe(0);
  });
  it('estimates a side road the same as a main road, and counts it fully when tagged lit=yes', () => {
    const untagged = score(route, { roads: [road(0, 2, { main: false })] }, NIGHT);
    const tagged = score(route, { roads: [road(0, 2, { main: false, lit: 'yes' })] }, NIGHT);
    expect(untagged.coverage.lighting).toBeCloseTo(0.7, 6);
    expect(tagged.coverage.lighting).toBe(1);
  });
});

describe('activity (open places)', () => {
  const route = straightRoute(1);
  const places = (oh) => Array.from({ length: 11 }, (_, i) => ({ ...at(i / 10), ...(oh ? { oh } : {}) }));
  it('counts places with unknown hours by day and evening, but not at night', () => {
    expect(score(route, { activity: places() }, DAY).coverage.activity).toBe(1);
    expect(score(route, { activity: places() }, EVENING).coverage.activity).toBe(1);
    expect(score(route, { activity: places() }, NIGHT).coverage.activity).toBe(0);
  });
  it('counts 24/7 places at night', () => {
    expect(score(route, { activity: places('24/7') }, NIGHT).coverage.activity).toBe(1);
  });
  it('drops places that are closed at the departure time', () => {
    expect(score(route, { activity: places('Mo-Su 09:00-18:00') }, EVENING).coverage.activity).toBe(0);
    expect(score(route, { activity: places('Mo-Su 09:00-18:00') }, DAY).coverage.activity).toBe(1);
    expect(score(route, { activity: places('Mo-Su 18:00-02:00') }, NIGHT).coverage.activity).toBe(1);
  });
  it('placeCountsAt follows the night rule', () => {
    expect(placeCountsAt({ oh: 'Mo-Su 10:00-22:00' }, NIGHT)).toBe(false);
    expect(placeCountsAt({}, NIGHT)).toBe(false);
    expect(placeCountsAt({}, DAY)).toBe(true);
  });
});

describe('route ratings', () => {
  const route = straightRoute(2);
  it('no ratings → no adjustment', () => {
    expect(score(route, {}).ratingAdj).toBe(0);
  });
  it('a good rating on the same roads gives a bonus, a bad one a penalty', () => {
    const good = score(route, { ratings: [rating([0, 2], 5)] });
    const bad = score(route, { ratings: [rating([0, 2], 1)] });
    expect(good.ratingAdj).toBeCloseTo(7.5, 6); // (5 + 3) / 2 = 4 stars → 15 × (4 − 3) / 2
    expect(bad.ratingAdj).toBeCloseTo(-7.5, 6);
  });
  it('a rating on roads the route does not use has no effect', () => {
    const r = score(route, { ratings: [rating([0, 2], 1, {}, 0)].map((x) => ({ ...x, geometry: road(0, 2, {}, 0.2).c })) });
    expect(r.ratingAdj).toBe(0);
  });
  it('partial overlap and age reduce the effect', () => {
    const full = score(route, { ratings: [rating([0, 2], 5)] }).ratingAdj;
    const half = score(route, { ratings: [rating([0, 1], 5)] }).ratingAdj;
    const old = score(route, { ratings: [rating([0, 2], 5, { created_at: daysAgo(60) })] }).ratingAdj;
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(full);
    expect(old).toBeLessThan(full);
  });
  it('many good ratings approach the +15 cap', () => {
    const many = Array.from({ length: 40 }, () => rating([0, 2], 5));
    const r = score(route, { ratings: many });
    expect(r.ratingAdj).toBeGreaterThan(14);
    expect(r.ratingAdj).toBeLessThanOrEqual(15);
  });
});

describe('explanation factors', () => {
  it('report points add up to the risk points; each bonus has a line', () => {
    const route = straightRoute(2);
    const reports = [report(at(0.5)), report(at(1.5), { category: 'cctv' })];
    const r = score(route, { reports, police: [{ name: 'PS', ...at(0) }] }, NIGHT);
    const reportPoints = r.factors.filter((f) => f.type === 'report').reduce((s, f) => s + f.points, 0);
    expect(-reportPoints).toBeCloseTo(r.riskPoints, 6);
    expect(r.factors.find((f) => f.type === 'police').points).toBeCloseTo(r.bonus.police, 10);
    for (const t of ['activity', 'mainRoad', 'lighting']) expect(r.factors.some((f) => f.type === t)).toBe(true);
  });
  it('still adds up when many reports flatten out near 100', () => {
    const route = straightRoute(1);
    const reports = Array.from({ length: 30 }, (_, i) => report(at(i / 30)));
    const r = score(route, { reports }, NIGHT);
    const sum = r.factors.filter((f) => f.type === 'report').reduce((s, f) => s + f.points, 0);
    expect(sum).toBeCloseTo(-r.riskPoints, 6);
    expect(r.riskPoints).toBeLessThan(100);
  });
});

describe('poor lighting counts only in the dark', () => {
  const route = straightRoute(2);
  const reports = [report(at(1), { category: 'lighting' })];
  const time = (h, m = 0) => new Date(2026, 10, 29, h, m);
  it('costs nothing at noon but does at night', () => {
    expect(score(route, { reports }, DAY).riskPoints).toBe(0);
    expect(score(route, { reports }, DAY).factors[0]).toMatchObject({ category: 'lighting', points: 0 });
    expect(score(route, { reports }, NIGHT).riskPoints).toBeGreaterThan(0);
  });
  it('starts at 18:30 and ends at 06:00', () => {
    expect([time(18, 29), time(18, 30), time(5, 59), time(6)].map(isDark)).toEqual([false, true, true, false]);
  });
  it('other categories still count at noon', () => {
    for (const category of ['harassment', 'isolated', 'cctv']) expect(score(route, { reports: [report(at(1), { category })] }, DAY).riskPoints).toBeGreaterThan(0);
  });
});

describe('route length does not dilute danger', () => {
  it('the same report costs the same on a 2 km and an 8 km route', () => {
    const reports = [report(at(1))];
    expect(score(straightRoute(8), { reports }).riskPoints).toBeCloseTo(score(straightRoute(2), { reports }).riskPoints, 6);
  });
  it('more problems always cost more', () => {
    const risk = (n) => score(straightRoute(8), { reports: Array.from({ length: n }, (_, i) => report(at(i))) }, NIGHT).riskPoints;
    expect(risk(2)).toBeGreaterThan(risk(1));
    expect(risk(8)).toBeGreaterThan(risk(7));
  });
});

describe('duplicate reports', () => {
  const route = straightRoute(2);
  const five = (category) => Array.from({ length: 5 }, (_, i) => report(at(1 + i * 0.005), { category, created_at: daysAgo(i) }));
  it('five reports of one broken light are one problem with four confirmations', () => {
    const r = score(route, { reports: five('lighting') }, NIGHT);
    expect(r.reportCount).toBe(1);
    expect(r.factors[0]).toMatchObject({ merged: 5, confirmCount: 4 });
    const one = score(route, { reports: [report(at(1), { category: 'lighting', confirm_count: 4 })] }, NIGHT);
    expect(r.riskPoints).toBeCloseTo(one.riskPoints, 6);
  });
  it('different places, categories and harassment incidents stay separate', () => {
    expect(score(route, { reports: [report(at(0.5), { category: 'cctv' }), report(at(0.6), { category: 'cctv' })] }).reportCount).toBe(2);
    expect(score(route, { reports: [report(at(1), { category: 'cctv' }), report(at(1), { category: 'isolated' })] }).reportCount).toBe(2);
    expect(score(route, { reports: five('harassment') }).reportCount).toBe(5);
  });
  it('a merged problem counts if any of its reports is within 50 m', () => {
    const reports = [report(at(1, 0.07), { category: 'cctv' }), report(at(1, 0.03), { category: 'cctv', created_at: daysAgo(3) })];
    expect(score(route, { reports }).reportCount).toBe(1);
  });
});

describe('data confidence', () => {
  const route = straightRoute(2);
  const spread = Array.from({ length: 6 }, (_, i) => report(at(i * 0.4), { category: 'cctv' }));
  const level = (data) => score(route, data).confidence.level;
  it('is low with no data, a single report, or no street data', () => {
    expect(level({ envLoaded: true })).toBe('low');
    expect(level({ envLoaded: true, reports: [report(at(1))] })).toBe('low');
    expect(level({ reports: spread })).toBe('low');
  });
  it('rises with recent data along the route', () => {
    expect(level({ envLoaded: true, reports: spread.slice(0, 2) })).toBe('medium');
    expect(level({ envLoaded: true, reports: spread })).toBe('high');
    expect(level({ envLoaded: true, envComplete: false, reports: spread })).toBe('medium');
  });
  it('ignores old data and counts sample data separately', () => {
    expect(level({ envLoaded: true, reports: spread.map((r) => ({ ...r, created_at: daysAgo(120) })) })).toBe('low');
    const c = score(route, { envLoaded: true, reports: spread.map((r, i) => ({ ...r, is_sample: i < 4 })) }).confidence;
    expect(c).toMatchObject({ items: 6, sampleItems: 4 });
  });
});

describe('score bands', () => {
  it('maps scores to green, amber and red', () => {
    expect(bandFor(100).id).toBe('green');
    expect(bandFor(70).id).toBe('green');
    expect(bandFor(69.9).id).toBe('amber');
    expect(bandFor(40).id).toBe('amber');
    expect(bandFor(39.9).id).toBe('red');
    expect(bandFor(0).id).toBe('red');
  });
});

describe('fastest ↔ safest slider', () => {
  const routes = [
    { id: 'A', durationMin: 12, distanceKm: 4.2, safety: { score: 61 } },
    { id: 'B', durationMin: 14, distanceKm: 4.9, safety: { score: 98.5 } },
  ];
  it('slider at fastest picks the fastest route', () => {
    expect(recommend(routes, 0).recommendedId).toBe('A');
  });
  it('slider at safest picks the safest route', () => {
    expect(recommend(routes, 1).recommendedId).toBe('B');
  });
  it('labels fastest and safest', () => {
    const r = recommend(routes, 0.5);
    expect(r.fastestId).toBe('A');
    expect(r.safestId).toBe('B');
    expect(r.recommendedId).toBe('B');
  });
});

describe('risky route warning', () => {
  const r = (id, score, durationMin) => ({ id, durationMin, safety: { score } });
  it('warns only when the selected route is red', () => {
    expect(riskWarning([r('A', 40, 10), r('B', 90, 11)], 'A')).toBe(null);
    expect(riskWarning([r('A', 39.9, 10), r('B', 90, 11)], 'A')).not.toBe(null);
    expect(riskWarning([r('A', 30, 10), r('B', 90, 11)], 'B')).toBe(null);
    expect(riskWarning([], null)).toBe(null);
  });
  it('offers the safer route with its extra time', () => {
    const w = riskWarning([r('A', 39, 73), r('B', 48, 82)], 'A');
    expect(w.safer.id).toBe('B');
    expect(w.extraMin).toBe(9);
  });
  it('prefers a safer route that adds little time over a very long one', () => {
    expect(riskWarning([r('A', 20, 20), r('B', 60, 23), r('C', 80, 50)], 'A').safer.id).toBe('B');
    expect(riskWarning([r('A', 20, 20), r('C', 80, 50)], 'A').safer.id).toBe('C');
  });
  it('still warns when no route is clearly safer', () => {
    expect(riskWarning([r('A', 30, 10), r('B', 33, 11)], 'A')).toEqual({ safer: null, extraMin: 0 });
  });
});

describe('fixed reports', () => {
  it('stop lowering the score', () => {
    const r = score(straightRoute(2), { reports: [report(at(1), { category: 'cctv', fixed_at: daysAgo(0) })] });
    expect(r.reportCount).toBe(0);
    expect(r.riskPoints).toBe(0);
    expect(r.stretches).toEqual([]);
  });
});

describe('already reported here', () => {
  const pin = { ...at(1), category: 'lighting' };
  const light = (km, extra = {}) => report(at(km), { category: 'lighting', ...extra });
  it('finds the nearest report of the same problem within 50 m', () => {
    const near = light(1.01);
    const found = findSameProblem([light(1.04), near, light(1.2)], pin, NOW);
    expect(found.report.id).toBe(near.id);
    expect(found.distanceM).toBeCloseTo(10, 0);
    expect(findSameProblem([light(1.06)], pin, NOW)).toBe(null);
  });
  it('ignores other categories, fixed, rejected and old reports', () => {
    const others = [report(at(1), { category: 'cctv' }), light(1, { fixed_at: daysAgo(1) }), light(1, { status: 'rejected' }), light(1, { created_at: daysAgo(31) })];
    expect(findSameProblem(others, pin, NOW)).toBe(null);
  });
  it('never asks for harassment: each report may be a separate incident', () => {
    expect(findSameProblem([report(at(1))], { ...at(1), category: 'harassment' }, NOW)).toBe(null);
  });
});

describe('risky stretches on the map', () => {
  const lengthOf = (s) => (s.coordinates.at(-1)[0] - s.coordinates[0][0]) * KM_PER_DEG_LNG;
  it('colours about 100 m to each side of a problem', () => {
    const { stretches } = score(straightRoute(2), { reports: [report(at(1))] });
    expect(stretches).toHaveLength(1);
    expect(stretches[0].level).toBe('high');
    expect(lengthOf(stretches[0])).toBeGreaterThan(0.15);
    expect(lengthOf(stretches[0])).toBeLessThan(0.25);
  });
  it('follows the time of day and ignores problems off the route', () => {
    const reports = [report(at(1), { category: 'lighting' })];
    expect(score(straightRoute(2), { reports }, DAY).stretches).toEqual([]);
    expect(score(straightRoute(2), { reports }, NIGHT).stretches).toHaveLength(1);
    expect(score(straightRoute(2), { reports: [report(at(1, 0.08))] }).stretches).toEqual([]);
  });
  it('uses the lower level for weaker problems and works on a line with only two points', () => {
    const line = [Object.values(at(0)), Object.values(at(2))].map(([lng, lat]) => [lng, lat]);
    const s = riskStretches(line, [{ risk: 2, spots: [[at(0.5).lng, at(0.5).lat]] }, { risk: 5, spots: [[at(1.5).lng, at(1.5).lat]] }]);
    expect(s.map((x) => x.level)).toEqual(['some', 'high']);
    expect(riskStretches(line, [{ risk: 0.2, spots: [[at(1).lng, at(1).lat]] }])).toEqual([]);
  });
});

describe('band shown to the user', () => {
  const shown = (score, level) => displayBand({ score, confidence: { level } }).id;
  it('never calls a route "Safer" when data confidence is low', () => {
    expect(shown(90, 'low')).toBe('unknown');
    expect(shown(90, 'medium')).toBe('green');
    expect(shown(90, 'high')).toBe('green');
  });
  it('keeps warnings even with little data', () => {
    expect(shown(55, 'low')).toBe('amber');
    expect(shown(20, 'low')).toBe('red');
  });
});

describe('small roads against main roads', () => {
  const route = straightRoute(2);
  const main = { roads: [road(0, 2, { main: true })] };
  it('by day a small road scores the same as a main road', () => {
    expect(score(route, {}, DAY).score).toBe(score(route, main, DAY).score);
  });
  it('after dark a main road scores higher when nothing else is known', () => {
    expect(score(route, main, NIGHT).score).toBeGreaterThan(score(route, {}, NIGHT).score);
  });
  it('after dark a lit small road that people rate well beats a main road nobody rated', () => {
    const small = score(route, { roads: [road(0, 2, { lit: 'yes' })], ratings: [rating([0, 2], 5), rating([0, 2], 5)] }, NIGHT);
    expect(small.score).toBeGreaterThan(score(route, main, NIGHT).score);
  });
});

describe('route around problems', () => {
  const route = straightRoute(4);
  const spots = (reports, when = DAY) => spotsToAvoid(prepareContext({ reports }), [route], { when, now: NOW });
  it('takes problems on the route, worst first', () => {
    const found = spots([report(at(1), { category: 'cctv' }), report(at(2)), report(at(3, 0.2))]);
    expect(found).toEqual([[at(2).lng, at(2).lat], [at(1).lng, at(1).lat]]);
  });
  it('never blocks the start or the destination, and skips old or daytime-irrelevant problems', () => {
    expect(spots([report(at(0.05)), report(at(3.95)), report(at(2), { created_at: daysAgo(120) }), report(at(2), { category: 'lighting' })])).toEqual([]);
    expect(spots([report(at(2), { category: 'lighting' })], NIGHT)).toHaveLength(1);
  });
  it('is shown only when it is a real extra choice', () => {
    const r = (scoreValue, durationMin) => ({ durationMin, safety: { score: scoreValue } });
    expect(worthShowing(r(70, 33), [r(50, 30), r(60, 32)])).toBe(true);
    expect(worthShowing(r(61, 33), [r(50, 30), r(60, 32)])).toBe(false); // hardly better than the second
    expect(worthShowing(r(90, 50), [r(50, 30)])).toBe(false); // far too long
  });
});

describe('recommendation compared with the fastest route', () => {
  const r = (id, durationMin, reports, { level = 'medium', when = NIGHT, data = {} } = {}) => {
    const safety = score(straightRoute(2), { reports, ...data }, when);
    return { id, durationMin, safety: { ...safety, confidence: { level } } };
  };
  const bad = () => [report(at(0.5)), report(at(1.5))];
  it('says the fastest route is fine when nothing is wrong with it', () => {
    expect(compareWithFastest([r('A', 20, []), r('B', 25, [])], 'A').kind).toBe('fine');
    expect(compareWithFastest([r('A', 20, [], { level: 'low' }), r('B', 25, [])], 'A').kind).toBe('unchecked');
  });
  it('says how many problems the other route avoids', () => {
    expect(compareWithFastest([r('A', 20, bad()), r('B', 23, [])], 'B')).toMatchObject({ kind: 'avoids', fastestProblems: 2, otherProblems: 0, extraMin: 3 });
  });
  it('names the street feature that made the difference', () => {
    const v = compareWithFastest([r('A', 20, []), r('B', 21, [], { data: { police: [{ name: 'PS', ...at(1) }] } })], 'B');
    expect(v).toMatchObject({ kind: 'streets', reason: 'police' });
  });
  it('mentions a safer route the slider setting did not pick', () => {
    const safer = r('B', 35, []);
    expect(compareWithFastest([r('A', 20, bad()), safer], 'A')).toMatchObject({ kind: 'tradeoff', other: safer });
    expect(compareWithFastest([r('A', 20, bad()), r('B', 35, bad())], 'A').kind).toBe('no-better');
  });
});

describe('city street light map', () => {
  const route = straightRoute(2);
  const P = (km, north) => [at(km, north).lng, at(km, north).lat];
  const row = (from, to, north) => Array.from({ length: Math.round((to - from) / 0.03) + 1 }, (_, i) => P(from + i * 0.03, north));
  const lit = (lights, extra = {}) => score(route, { lights, envLoaded: true, ...extra }, NIGHT);
  it('a street with real lights counts as fully lit', () => {
    const r = lit(row(0, 2, 0.01));
    expect(r.coverage.lighting).toBe(1);
    expect(r.factors.find((f) => f.type === 'lighting').known).toBe(1);
  });
  it('a street without lights inside the mapped zone counts as dark', () => {
    const r = lit([...row(-0.3, 2.3, 0.1), ...row(-0.3, 2.3, -0.1)], { roads: [road(0, 2, { main: true })] });
    expect(r.coverage.lighting).toBe(0);
  });
  it('at the edge of the map, no light means no data, not dark', () => {
    const r = lit(row(-0.3, 2.3, 0.1)); // lights only on one side
    expect(r.coverage.lighting).toBeCloseTo(0.7, 6);
    expect(r.factors.find((f) => f.type === 'lighting').known).toBe(0);
  });
  it('a lit small street beats an unlit one, and changes nothing by day', () => {
    const dark = [...row(-0.3, 2.3, 0.1), ...row(-0.3, 2.3, -0.1)];
    expect(lit(row(0, 2, 0.01)).score).toBeGreaterThan(lit(dark).score);
    expect(score(route, { lights: dark, envLoaded: true }, DAY).score).toBe(score(route, { envLoaded: true }, DAY).score);
  });
});
