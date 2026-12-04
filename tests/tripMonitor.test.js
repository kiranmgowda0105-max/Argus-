import { describe, it, expect } from 'vitest';
import {
  evaluatePing,
  resolveCheck,
  checkExpired,
  trimLineEnds,
  lineLengthKm,
  simplifyLine,
  pickWaypoints,
  googleMapsUrl,
  distanceToRoutesKm,
  looksLikeVehicleNumber,
  normaliseVehicleNumber,
} from '../src/lib/tripMonitor.js';
import { TRIP } from '../src/lib/config.js';

// Test geometry: straight east–west roads along latitude 12.97 (Bengaluru).
const LAT = 12.97;
const LNG0 = 77.6;
const KM_LNG = 111.32 * Math.cos((LAT * Math.PI) / 180);
const KM_LAT = 110.574;
const at = (alongKm, northKm = 0) => ({ lng: LNG0 + alongKm / KM_LNG, lat: LAT + northKm / KM_LAT });
const line = (km, northKm = 0, steps = 20) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const p = at((km * i) / steps, northKm);
    return [p.lng, p.lat];
  });

const T0 = new Date('2026-12-04T20:00:00+05:30');
const later = (sec) => new Date(T0.getTime() + sec * 1000);

// Chosen route along y = 0; an alternative route 1 km north. Destination at the end (5 km).
function trip(extra = {}) {
  const dest = at(5);
  return {
    route_geometry: line(5),
    alt_geometries: [line(5, 1)],
    dest_lat: dest.lat,
    dest_lng: dest.lng,
    off_route_count: 0,
    check_started_at: null,
    check_alert_sent: false,
    ...extra,
  };
}
// Apply a ping and return the updated trip + event, like api/trip/ping does.
function ping(t, p, when, accuracy = 20) {
  const { patch, event } = evaluatePing(t, { ...p, accuracy }, when);
  return { t: { ...t, ...patch }, event };
}

describe('route deviation', () => {
  it('asks "Are you OK?" after 2 pings in a row more than 300 m from every route', () => {
    let r = ping(trip(), at(1, 0.4), later(0));
    expect(r.event).toBe(null);
    expect(r.t.off_route_count).toBe(1);
    r = ping(r.t, at(1.2, 0.45), later(20));
    expect(r.event).toBe('prompt');
    expect(r.t.check_reason).toBe('deviation');
  });

  it('one off-route ping followed by an on-route ping resets the counter', () => {
    let r = ping(trip(), at(1, 0.4), later(0));
    r = ping(r.t, at(1.2, 0.05), later(20));
    expect(r.t.off_route_count).toBe(0);
    r = ping(r.t, at(1.4, 0.4), later(40));
    expect(r.event).toBe(null);
  });

  it('being on ANOTHER suggested route is not a deviation', () => {
    let r = ping(trip(), at(2, 0.95), later(0));
    r = ping(r.t, at(2.2, 1.0), later(20));
    expect(r.t.off_route_count).toBe(0);
    expect(r.event).toBe(null);
  });

  it('exactly 250 m away counts as on route', () => {
    expect(distanceToRoutesKm(at(2, 0.25), [line(5)])).toBeCloseTo(0.25, 2);
    const r = ping(trip(), at(2, 0.25), later(0));
    expect(r.t.off_route_count).toBe(0);
  });

  it('ignores poor GPS fixes (accuracy worse than 150 m)', () => {
    let r = ping(trip(), at(1, 0.6), later(0), 500);
    r = ping(r.t, at(1, 0.6), later(20), 500);
    expect(r.event).toBe(null);
    expect(r.t.off_route_count).toBe(0);
  });

  it('after "I\'m OK" it does not ask again for 5 minutes', () => {
    let r = ping(trip(), at(1, 0.4), later(0));
    r = ping(r.t, at(1.2, 0.4), later(20));
    const t = { ...r.t, ...resolveCheck(r.t, later(30)) };
    expect(t.check_started_at).toBe(null);
    r = ping(t, at(1.4, 0.4), later(50));
    r = ping(r.t, at(1.6, 0.4), later(70));
    expect(r.event).toBe(null);
    r = ping(r.t, at(2.4, 0.4), later(30 + 5 * 60 + 10));
    expect(r.event).toBe('prompt');
  });
});

describe('long stop', () => {
  it('stopped more than 5 minutes away from the destination → "Are you OK?"', () => {
    let r = ping(trip(), at(2), later(0));
    for (let s = 60; s < 300; s += 60) {
      r = ping(r.t, at(2, 0.01), later(s)); // GPS jitter of 10 m
      expect(r.event).toBe(null);
    }
    r = ping(r.t, at(2.02), later(301));
    expect(r.event).toBe('prompt');
    expect(r.t.check_reason).toBe('stopped');
  });

  it('moving resets the stop timer', () => {
    let r = ping(trip(), at(2), later(0));
    r = ping(r.t, at(2), later(240));
    r = ping(r.t, at(2.3), later(260)); // moved 300 m
    r = ping(r.t, at(2.3), later(400));
    expect(r.event).toBe(null);
  });

  it('a long stop near the destination is fine', () => {
    let r = ping(trip(), at(4.85), later(0));
    r = ping(r.t, at(4.85), later(600));
    expect(r.event).toBe(null);
  });

  it('after "I\'m OK" the stop timer restarts', () => {
    let r = ping(trip(), at(2), later(0));
    r = ping(r.t, at(2), later(301));
    expect(r.event).toBe('prompt');
    const t = { ...r.t, ...resolveCheck(r.t, later(310)) };
    r = ping(t, at(2), later(400));
    expect(r.event).toBe(null);
    r = ping(r.t, at(2), later(310 + 301));
    expect(r.event).toBe('prompt');
  });
});

describe('"Are you OK?" timeout', () => {
  const open = trip({ check_reason: 'stopped', check_started_at: T0.toISOString() });

  it('no answer in 2 minutes → escalate, exactly once', () => {
    expect(ping(open, at(2), later(119)).event).toBe(null);
    const r = ping(open, at(2), later(121));
    expect(r.event).toBe('escalate');
    expect(r.t.check_alert_sent).toBe(true);
    expect(ping(r.t, at(2), later(200)).event).toBe(null);
  });

  it('checkExpired (used by the cron job) agrees', () => {
    expect(checkExpired(open, later(60))).toBe(false);
    expect(checkExpired(open, later(TRIP.checkTimeoutSec))).toBe(true);
    expect(checkExpired({ ...open, check_alert_sent: true }, later(500))).toBe(false);
    expect(checkExpired(trip(), later(500))).toBe(false);
  });
});

describe('privacy trim for route ratings', () => {
  it('removes about 300 m at each end', () => {
    const coords = line(2);
    const trimmed = trimLineEnds(coords, 0.3);
    expect(lineLengthKm(trimmed)).toBeCloseTo(1.4, 2);
    expect(distanceToRoutesKm(at(0), [trimmed])).toBeCloseTo(0.3, 2);
    expect(distanceToRoutesKm(at(2), [trimmed])).toBeCloseTo(0.3, 2);
  });

  it('returns null when the route is too short to keep anything', () => {
    expect(trimLineEnds(line(0.6), 0.3)).toBe(null);
  });
});

describe('route helpers', () => {
  it('simplifies a straight line to its two ends', () => {
    expect(simplifyLine(line(3, 0, 300))).toHaveLength(2);
  });

  it('picks up to 3 waypoints, preferring points away from the other routes', () => {
    // Chosen route bends 600 m north in the middle; the fastest route is straight.
    const chosen = [[at(0).lng, at(0).lat], [at(2).lng, at(2, 0.6).lat], [at(4).lng, at(4).lat]];
    const wps = pickWaypoints(chosen, [line(4)]);
    expect(wps.length).toBe(3);
    const middle = wps[1];
    expect(distanceToRoutesKm({ lng: middle[0], lat: middle[1] }, [line(4)])).toBeGreaterThan(0.4);
  });

  it('builds a Google Maps directions URL with waypoints', () => {
    const url = googleMapsUrl({ destination: [77.6, 12.97], waypoints: [[77.61, 12.98]], travelmode: 'driving' });
    expect(url).toContain('https://www.google.com/maps/dir/?api=1');
    expect(url).toContain('destination=12.970000%2C77.600000');
    expect(url).toContain('waypoints=12.980000%2C77.610000');
    expect(url).not.toContain('origin=');
  });

  it('recognises Indian vehicle numbers (warning only)', () => {
    expect(normaliseVehicleNumber('ka 01 ab 1234')).toBe('KA01AB1234');
    expect(looksLikeVehicleNumber('KA-05-M-123')).toBe(true);
    expect(looksLikeVehicleNumber('22 BH 1234 AA')).toBe(true);
    expect(looksLikeVehicleNumber('hello')).toBe(false);
  });
});
