import { describe, expect, it } from 'vitest';
import { DEMO, CHOSEN, LIMIT_M, PATHS, ROUTE_LINES, metresOff, moveAlong, scoreDemo } from '../src/lib/demoRide.js';
import { compareWithFastest, recommend } from '../src/lib/scoring.js';
import { evaluatePing, pointDistanceKm } from '../src/lib/tripMonitor.js';
import { DEFAULT_SAFETY_WEIGHT } from '../src/lib/config.js';

const gapM = (a, b) => 1000 * pointDistanceKm({ lng: a[0], lat: a[1] }, { lng: b[0], lat: b[1] });

describe('simulation ride', () => {
  it('recommends route 2, because the fastest route passes reported problems', () => {
    const routes = scoreDemo();
    const rec = recommend(routes, DEFAULT_SAFETY_WEIGHT);
    expect(rec.recommendedId).toBe(routes[CHOSEN].id);
    expect(rec.fastestId).toBe('r1');
    expect(compareWithFastest(routes, rec.recommendedId)).toMatchObject({ kind: 'avoids', fastestProblems: 3, otherProblems: 0 });
  });

  it('scores change with the time and with the new report', () => {
    const [night, day, after] = [scoreDemo(), scoreDemo({ time: 'day' }), scoreDemo({ withNewReport: true })];
    expect(day[0].safety.score).toBeGreaterThan(night[0].safety.score);
    expect(after[CHOSEN].safety.score).toBeLessThan(night[CHOSEN].safety.score);
  });

  it('is one continuous drive from start to home', () => {
    expect(gapM(PATHS.ride.at(-1), PATHS.off[0])).toBeLessThan(40);
    expect(gapM(PATHS.off.at(-1), PATHS.home[0])).toBeLessThan(40);
    expect(gapM(PATHS.home.at(-1), ROUTE_LINES[CHOSEN].at(-1))).toBeLessThan(5);
  });

  it('would really trigger "Are you OK?" and then the alert', () => {
    expect(metresOff(moveAlong('ride', 0.5).me)).toBeLessThan(10);
    const me = moveAlong('off', 1).me;
    expect(metresOff(me)).toBeGreaterThan(LIMIT_M);
    const t0 = new Date(2026, 11, 29, 21, 40);
    const later = (s) => new Date(t0.getTime() + s * 1000);
    let trip = { route_geometry: ROUTE_LINES[CHOSEN], alt_geometries: ROUTE_LINES.filter((_, i) => i !== CHOSEN), dest_lat: DEMO.to.lat, dest_lng: DEMO.to.lng };
    const events = [0, 20, 40, 145].map((s) => {
      const { patch, event } = evaluatePing(trip, me, later(s));
      trip = { ...trip, ...patch };
      return event;
    });
    expect(events).toEqual([null, 'prompt', null, 'escalate']);
  });

  it('marks every made-up report and rating as sample data', () => {
    expect([...DEMO.reports, DEMO.newReport, ...DEMO.ratings].every((r) => r.is_sample)).toBe(true);
  });
});
