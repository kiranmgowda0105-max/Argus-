// Traffic times: /api/routes with fake OpenRouteService and TomTom answers, and the browser's fallback rules.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../api/_lib/auth.js', () => ({ requireUser: async () => ({ id: 'u1' }) }));
import handler from '../api/routes.js';
import { TRAFFIC_TIMEOUT_MS, parseDepartAt } from '../api/_lib/traffic.js';
import { routeTrafficLabel, shapeKey, trafficLabel, withAround, withoutTraffic } from '../src/lib/traffic.js';

const start = { lat: 12.97, lng: 77.53 }, end = { lat: 12.95, lng: 77.48 };
// Three ORS routes, recognised by the latitude of their middle point.
const ORS = [
  { mid: 12.961, km: 8, min: 20 },
  { mid: 12.962, km: 9, min: 22 },
  { mid: 12.963, km: 10, min: 25 },
];
const AROUND = { mid: 12.97, km: 11, min: 26 };
const feature = ({ mid, km, min }) => ({ properties: { summary: { distance: km * 1000, duration: min * 60 } }, geometry: { coordinates: [[77.53, 12.97], [77.5, mid], [77.48, 12.95]] } });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const summary = (km, min, freeMin) => json({ routes: [{ summary: { lengthInMeters: km * 1000, travelTimeInSeconds: min * 60, noTrafficTravelTimeInSeconds: freeMin * 60 } }] });

// Traffic turns the order around: the first ORS route is now the slowest.
const good = { 12.961: () => summary(8.1, 40, 21), 12.962: () => summary(9, 30, 23), 12.963: () => summary(10.2, 26, 25.5), 12.97: () => summary(11, 28, 27) };
let tomtom, tomtomCalls;

async function call(body) {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method: 'POST', headers: {}, body: { start, end, profile: 'driving-car', ...body } }, res);
  return res;
}
const mids = (res) => res.body.routes.map((r) => r.coordinates[1][1]);
const minutes = (res) => res.body.routes.map((r) => Math.round(r.durationMin));

function expectPlain(res) {
  expect(res.code).toBe(200);
  expect(res.body.trafficUsed).toBe(false);
  expect(mids(res)).toEqual([12.961, 12.962, 12.963]);
  expect(minutes(res)).toEqual([20, 22, 25]);
  expect(res.body.routes.map((r) => [r.id, r.delayMin])).toEqual([['r1', 0], ['r2', 0], ['r3', 0]]);
}

beforeEach(() => {
  vi.stubEnv('ORS_API_KEY', 'ors-test');
  vi.stubEnv('TOMTOM_API_KEY', 'tt-secret');
  tomtom = { ...good };
  tomtomCalls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    const body = JSON.parse(init.body);
    if (!String(url).startsWith('https://api.tomtom.com/')) return json({ features: (body.options ? [AROUND] : ORS).map(feature) });
    tomtomCalls.push({ url: new URL(url), body, init });
    return tomtom[body.supportingPoints[1].latitude](init, new URL(url).searchParams.get('reconstructionMode'));
  }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('/api/routes with traffic', () => {
  it('success: uses traffic times and sorts by them before numbering', async () => {
    const res = await call();
    expect(res.body).toMatchObject({ trafficUsed: true, trafficAvailable: true, departAt: null });
    expect(res.body.routes.map((r) => r.id)).toEqual(['r1', 'r2', 'r3']);
    expect(mids(res)).toEqual([12.963, 12.962, 12.961]);
    expect(minutes(res)).toEqual([26, 30, 40]);
    expect(res.body.routes.map((r) => r.delayMin)).toEqual([0.5, 7, 19]);
    expect(res.body.routes.map((r) => r.baseMin)).toEqual([25, 22, 20]);
  });

  it('sends TomTom the shape of our own route', async () => {
    await call();
    expect(tomtomCalls).toHaveLength(3);
    const { url, body } = tomtomCalls[0];
    expect(url.pathname).toBe('/routing/1/calculateRoute/12.97,77.53:12.95,77.48/json');
    expect(body.supportingPoints).toEqual([{ latitude: 12.97, longitude: 77.53 }, { latitude: 12.961, longitude: 77.5 }, { latitude: 12.95, longitude: 77.48 }]);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ departAt: 'now', traffic: 'true', computeTravelTimeFor: 'all', reconstructionMode: 'track' });
  });

  it('missing key: no TomTom call, times as before', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');
    const res = await call();
    expectPlain(res);
    expect(res.body.trafficAvailable).toBe(false);
    expect(tomtomCalls).toHaveLength(0);
  });

  it('timeout: gives up after 3 seconds, all routes at the same time', async () => {
    expect(TRAFFIC_TIMEOUT_MS).toBe(3000);
    const hang = ({ signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)));
    tomtom = { 12.961: hang, 12.962: hang, 12.963: hang };
    const t = Date.now();
    expectPlain(await call());
    expect(Date.now() - t).toBeGreaterThan(2900);
    expect(Date.now() - t).toBeLessThan(4500);
  }, 10000);

  it.each([
    ['rate limit', () => json({}, 429)],
    ['rejected key', () => json({}, 403)],
    ['server error, not JSON', () => new Response('oops', { status: 500 })],
    ['broken answer', () => new Response('oops')],
    ['no summary', () => json({ routes: [] })],
    ['network error', () => { throw new TypeError('fetch failed'); }],
    ['route 11% longer', () => summary(9.99, 30, 23)],
    ['route 11% shorter', () => summary(8.01, 30, 23)],
    ['rebuild refused', () => json({}, 400)],
  ])('one route fails (%s): it gets an estimate from the others', async (_, answer) => {
    tomtom[12.962] = answer;
    const res = await call();
    expect(res.body.trafficUsed).toBe(true);
    const odd = res.body.routes.find((r) => r.estimated);
    expect(odd.coordinates[1][1]).toBe(12.962);
    expect(odd.durationMin).toBeCloseTo((22 * (40 / 20 + 26 / 25)) / 2); // same slowdown as the timed routes
    expect(odd.delayMin).toBeGreaterThan(0);
    expect(res.body.routes.filter((r) => r.estimated)).toHaveLength(1);
    expect(minutes(res)).toEqual([26, 33, 40]); // still sorted by time
  });

  it.each([429, 403, 400, 500])('no route can be timed (%i): ORS times as before', async (status) => {
    const bad = () => json({}, status);
    tomtom = { 12.961: bad, 12.962: bad, 12.963: bad };
    expectPlain(await call());
  });

  it.each([
    ['takes a shortcut', () => summary(8.01, 30, 23)],
    ['cannot rebuild the shape', () => json({}, 400)],
  ])('TomTom %s: one more try that stays on our roads', async (_, first) => {
    tomtom[12.962] = (init, mode) => (mode === 'update' ? summary(9, 31, 23) : first());
    const res = await call();
    expect(res.body.trafficUsed).toBe(true);
    expect(minutes(res)).toEqual([26, 31, 40]);
    expect(tomtomCalls).toHaveLength(4);
  });

  it('too many requests this second: waits a moment and still gets the real time', async () => {
    let n = 0;
    tomtom[12.962] = () => (n++ ? summary(9, 30, 23) : json({}, 429));
    const res = await call();
    expect(minutes(res)).toEqual([26, 30, 40]);
    expect(res.body.routes.some((r) => r.estimated)).toBe(false);
  });

  it('no second try after a rejected key', async () => {
    tomtom[12.962] = () => json({}, 403);
    expect((await call()).body.trafficUsed).toBe(true);
    expect(tomtomCalls).toHaveLength(3);
  });

  it('a length difference within 10% is fine', async () => {
    tomtom[12.962] = () => summary(9.85, 30, 23);
    expect((await call()).body.trafficUsed).toBe(true);
  });

  it('walking makes no TomTom call', async () => {
    const res = await call({ profile: 'foot-walking' });
    expectPlain(res);
    expect(res.body.trafficAvailable).toBe(false);
    expect(tomtomCalls).toHaveLength(0);
  });

  it('route around problems: also timed, or left for the browser to estimate', async () => {
    const ok = await call({ avoid: [[77.5, 12.961]] });
    expect(ok.body).toMatchObject({ trafficUsed: true, routes: [{ id: 'around', durationMin: 28, baseMin: 26, delayMin: 1 }] });
    tomtom[12.97] = () => json({}, 429);
    const bad = await call({ avoid: [[77.5, 12.961]] });
    expect(bad.body).toMatchObject({ trafficUsed: false, routes: [{ id: 'around', durationMin: 26, delayMin: 0 }] });
  });

  it('departure time: future is sent on; missing, invalid or past means now', async () => {
    const later = new Date(Date.now() + 3 * 3600e3).toISOString();
    expect((await call({ departAt: later })).body.departAt).toBe(later);
    expect(tomtomCalls.every((c) => c.url.searchParams.get('departAt') === later)).toBe(true);
    for (const v of [undefined, null, 5, '', 'tomorrow', '2020-01-01T10:00:00Z']) expect(parseDepartAt(v)).toBe(null);
  });

  it('never logs or returns the key', async () => {
    const spies = ['log', 'warn', 'error', 'info'].map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    tomtom[12.962] = () => { throw new Error('tt-secret'); };
    const res = await call();
    expect(JSON.stringify(res.body)).not.toContain('tt-secret');
    spies.forEach((s) => expect(s).not.toHaveBeenCalled());
  });
});

describe('browser rules', () => {
  const r = (id, durationMin, baseMin) => ({ id, durationMin, baseMin, delayMin: durationMin - baseMin, coordinates: [[77, baseMin]] });
  const main = [r('r1', 26, 25), r('r2', 40, 20)];
  const yes = () => true;

  it('going back to plain times numbers the routes again; the shape still finds the chosen one', () => {
    const chosen = shapeKey(main[1]);
    const plain = withoutTraffic(main);
    expect(plain.map((x) => [x.id, x.durationMin, x.delayMin])).toEqual([['r1', 20, 0], ['r2', 25, 0]]);
    expect(plain.find((x) => shapeKey(x) === chosen).id).toBe('r1');
  });

  it('never mixes traffic and plain times with the route around problems', () => {
    const timed = { ...r('around', 30, 24), trafficUsed: true };
    const untimed = { ...r('around', 24, 24), trafficUsed: false };
    expect(withAround(main, true, timed, yes)).toEqual({ routes: [...main, timed], trafficUsed: true });
    const mixed = withAround(main, true, untimed, yes);
    expect(mixed.trafficUsed).toBe(true);
    expect(mixed.routes.slice(0, 2)).toEqual(main);
    expect(mixed.routes[2]).toMatchObject({ estimated: true, baseMin: 24 });
    expect(mixed.routes[2].durationMin).toBeCloseTo((24 * (26 / 25 + 40 / 20)) / 2);
    expect(routeTrafficLabel(mixed.routes[2], 'Includes traffic')).toBe('Estimated traffic');
    expect(routeTrafficLabel(mixed.routes[0], 'Includes traffic')).toBe('Includes traffic');
    const other = withAround(withoutTraffic(main), false, timed, yes);
    expect(other.trafficUsed).toBe(false);
    expect(other.routes.map((x) => x.durationMin)).toEqual([20, 25, 24]);
    // Not worth showing: the normal routes keep their traffic times.
    expect(withAround(main, true, untimed, () => false)).toEqual({ routes: main, trafficUsed: true });
    expect(withAround(main, true, null, yes)).toEqual({ routes: main, trafficUsed: true });
  });

  it('labels', () => {
    const label = (x) => trafficLabel({ profile: 'driving-car', trafficUsed: true, departAt: null, ...x });
    expect(label()).toBe('Includes traffic');
    expect(label({ departAt: '2030-01-01T00:00:00Z' })).toBe('Expected traffic');
    expect(label({ trafficUsed: false })).toBe('Without traffic');
    expect(label({ profile: 'foot-walking' })).toBe(null);
  });
});
