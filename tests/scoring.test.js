import { describe, it, expect } from 'vitest';
import {
  scoreRoute,
  freshness,
  confirmationBoost,
  timeBand,
  bandFor,
  recommend,
} from '../src/lib/scoring.js';

// Test geometry: a straight east–west road along latitude 12.97 (Bengaluru).
const LAT = 12.97;
const LNG0 = 77.6;
const KM_PER_DEG_LNG = 111.195 * Math.cos((LAT * Math.PI) / 180);
const KM_PER_DEG_LAT = 111.195;

// Route of roughly `km` length, with a point every ~100 m.
function straightRoute(km, durationMin = 10) {
  const steps = Math.max(1, Math.round(km * 10));
  const coordinates = Array.from({ length: steps + 1 }, (_, i) => [LNG0 + (km * i) / steps / KM_PER_DEG_LNG, LAT]);
  return { coordinates, durationMin };
}
// A point `alongKm` along the route and `offsetKm` north of it.
const at = (alongKm, offsetKm = 0) => ({ lng: LNG0 + alongKm / KM_PER_DEG_LNG, lat: LAT + offsetKm / KM_PER_DEG_LAT });

const NOW = new Date(2026, 10, 29, 12, 0); // 29 Nov 2026, noon
const DAY = new Date(2026, 10, 29, 12, 0);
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

describe('report distance (50 m rule)', () => {
  const route = straightRoute(2);
  it('counts a report on the route', () => {
    const r = scoreRoute(route, [report(at(1, 0))], [], { when: DAY, now: NOW });
    expect(r.reportCount).toBe(1);
  });
  it('counts a report 40 m away', () => {
    const r = scoreRoute(route, [report(at(1, 0.04))], [], { when: DAY, now: NOW });
    expect(r.reportCount).toBe(1);
  });
  it('ignores a report 60 m away', () => {
    const r = scoreRoute(route, [report(at(1, 0.06))], [], { when: DAY, now: NOW });
    expect(r.reportCount).toBe(0);
    expect(r.score).toBe(100);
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
    const fresh = scoreRoute(route, [report(at(1), { created_at: daysAgo(0) })], [], { when: DAY, now: NOW });
    const old = scoreRoute(route, [report(at(1), { created_at: daysAgo(60) })], [], { when: DAY, now: NOW });
    expect(old.riskPoints).toBeCloseTo(fresh.riskPoints * 0.25, 6);
  });
});

describe('time of day', () => {
  it('night gives higher risk than day for the same report', () => {
    const route = straightRoute(2);
    const reports = [report(at(1))];
    const day = scoreRoute(route, reports, [], { when: DAY, now: NOW });
    const night = scoreRoute(route, reports, [], { when: NIGHT, now: NOW });
    expect(night.riskPoints).toBeCloseTo(day.riskPoints * 1.6, 6);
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

describe('score range', () => {
  it('is never below 0', () => {
    const route = straightRoute(1);
    const reports = Array.from({ length: 30 }, (_, i) => report(at(i / 30), { confirm_count: 5 }));
    const r = scoreRoute(route, reports, [], { when: NIGHT, now: NOW });
    expect(r.riskPoints).toBe(100);
    expect(r.score).toBe(0);
  });
  it('is never above 100, even with full police coverage', () => {
    const route = straightRoute(0.8);
    const r = scoreRoute(route, [], [{ name: 'PS', ...at(0.4) }], { when: DAY, now: NOW });
    expect(r.policeBonus).toBe(15);
    expect(r.score).toBe(100);
  });
  it('a route with no reports and no police coverage scores 100', () => {
    const r = scoreRoute(straightRoute(3), [], [], { when: NIGHT, now: NOW });
    expect(r.score).toBe(100);
    expect(r.noCommunityData).toBe(true);
    expect(r.coverage).toBe(0);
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
    const r = scoreRoute(route, reports, [], { when: DAY, now: NOW });
    expect(r.reportCount).toBe(0);
    expect(r.score).toBe(100);
  });
});

describe('worked example (handbook 7.4, route A risk)', () => {
  it('gives about 40.9 risk points on a 4.2 km route at night', () => {
    const route = straightRoute(4.2);
    const reports = [
      report(at(1), { category: 'isolated', created_at: daysAgo(10), confirm_count: 2 }),
      report(at(2), { category: 'harassment', created_at: daysAgo(5), confirm_count: 3 }),
      report(at(3), { category: 'lighting', created_at: daysAgo(20), confirm_count: 1 }),
    ];
    const r = scoreRoute(route, reports, [], { when: NIGHT, now: NOW });
    expect(r.lengthKm).toBeCloseTo(4.2, 2);
    expect(r.riskPoints).toBeCloseTo(40.9, 0);
  });
});

describe('explanation factors', () => {
  it('report points add up to the risk points, and the police line equals the bonus', () => {
    const route = straightRoute(2);
    const reports = [report(at(0.5)), report(at(1.5), { category: 'cctv' })];
    const r = scoreRoute(route, reports, [{ name: 'PS', ...at(0) }], { when: NIGHT, now: NOW });
    const reportPoints = r.factors.filter((f) => f.type === 'report').reduce((s, f) => s + f.points, 0);
    expect(-reportPoints).toBeCloseTo(r.riskPoints, 6);
    expect(r.factors.at(-1)).toMatchObject({ type: 'police', points: r.policeBonus });
    expect(r.coverage).toBeGreaterThan(0.2);
    expect(r.coverage).toBeLessThan(0.35);
  });
  it('scales factor points down when risk points are capped at 100', () => {
    const route = straightRoute(1);
    const reports = Array.from({ length: 30 }, (_, i) => report(at(i / 30)));
    const r = scoreRoute(route, reports, [], { when: NIGHT, now: NOW });
    const sum = r.factors.filter((f) => f.type === 'report').reduce((s, f) => s + f.points, 0);
    expect(sum).toBeCloseTo(-100, 6);
  });
});

describe('short routes (< 300 m)', () => {
  it('checks police coverage only at the start and end points', () => {
    const route = straightRoute(0.2);
    const r = scoreRoute(route, [], [{ name: 'PS', ...at(-0.45) }], { when: DAY, now: NOW });
    expect(r.coverage).toBe(0.5); // start is within 500 m, end (650 m away) is not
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
    expect(r.recommendedId).toBe('B'); // 0.5×85.7 + 0.5×98.5 beats 0.5×100 + 0.5×61
  });
});
