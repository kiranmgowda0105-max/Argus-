import { describe, it, expect, vi, afterEach } from 'vitest';
import { locateMe } from '../src/lib/locate.js';

function fakeGps() {
  const g = { clearWatch: vi.fn(), watchPosition: (ok, err) => ((g.ok = (lat, accuracy) => ok({ coords: { latitude: lat, longitude: 77.6, accuracy } })), (g.err = (code) => err({ code })), 7) };
  return g;
}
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
  it('returns the best fix so far when time runs out', async () => {
    vi.useFakeTimers();
    const g = fakeGps();
    const p = locateMe({ geolocation: g, timeout: 5000 });
    g.ok(12.9, 80);
    g.ok(12.8, 300);
    g.err(3);
    vi.advanceTimersByTime(5000);
    expect((await p).accuracy).toBe(80);
  });
  it('explains a blocked or missing location', async () => {
    const g = fakeGps();
    const p = locateMe({ geolocation: g });
    g.err(1);
    await expect(p).rejects.toThrow(/blocked/);
    await expect(locateMe({ geolocation: null })).rejects.toThrow(/cannot share location/);
  });
});
