import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { locateMe } from '../src/lib/locate.js';

const fix = (lat, accuracy) => ({ coords: { latitude: lat, longitude: 77.6, accuracy } });
function fakeGps(network) {
  const g = {
    clearWatch: vi.fn(),
    watchPosition: (ok, err) => ((g.ok = (lat, acc) => ok(fix(lat, acc))), (g.err = (code) => err({ code })), 7),
    getCurrentPosition: vi.fn((ok, err) => network(ok, err)),
  };
  return g;
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('locateMe', () => {
  it('waits past a rough first fix and stops at an accurate one', async () => {
    const g = fakeGps();
    const p = locateMe({ geolocation: g });
    g.ok(12.9, 900);
    g.ok(12.95, 12);
    expect(await p).toEqual({ lat: 12.95, lng: 77.6, accuracy: 12 });
    expect(g.clearWatch).toHaveBeenCalledWith(7);
  });
  it('does not give up while the permission popup is open', async () => {
    const g = fakeGps();
    const p = locateMe({ geolocation: g });
    vi.advanceTimersByTime(45000); // user is still reading the popup
    g.ok(12.95, 10);
    expect((await p).accuracy).toBe(10);
  });
  it('returns the best fix a few seconds after the first one', async () => {
    const g = fakeGps();
    const p = locateMe({ geolocation: g, settle: 4000 });
    g.ok(12.9, 80);
    vi.advanceTimersByTime(2000);
    g.ok(12.8, 300);
    g.err(3);
    vi.advanceTimersByTime(2000);
    expect((await p).accuracy).toBe(80);
  });
  it('falls back to a rough network position when GPS finds nothing', async () => {
    const g = fakeGps((ok) => ok(fix(12.9, 700)));
    const p = locateMe({ geolocation: g });
    g.err(3);
    expect((await p).accuracy).toBe(700);
  });
  it('explains a blocked, switched-off or missing location', async () => {
    let g = fakeGps();
    let p = locateMe({ geolocation: g });
    g.err(1);
    await expect(p).rejects.toThrow(/blocked/);
    g = fakeGps((ok, err) => err({ code: 2 }));
    p = locateMe({ geolocation: g });
    g.err(2);
    await expect(p).rejects.toThrow(/Location is on/);
    await expect(locateMe({ geolocation: null })).rejects.toThrow(/cannot share location/);
  });
});
