// Driving times with traffic, from the TomTom Routing API. OpenRouteService finds the routes; TomTom only
// times them: we send the shape of our route and it rebuilds that same route on its own map.
// Docs: https://docs.tomtom.com/routing-api/documentation/tomtom-maps/calculate-route
// A route it cannot follow gets an estimate from the trip's other routes. If TomTom times none of them
// (no key, limit reached, slow), the OpenRouteService times stay.
// Errors are swallowed on purpose and never logged: the request address contains the key.

import { estimateTraffic } from '../../src/lib/traffic.js';

const TOMTOM_URL = 'https://api.tomtom.com/routing/1/calculateRoute';
export const TRAFFIC_TIMEOUT_MS = 3000;
const MAX_LENGTH_DIFF = 0.1; // more than 10% longer or shorter = TomTom timed a different route

export const trafficConfigured = () => Boolean(process.env.TOMTOM_API_KEY?.trim());

// Optional ISO departure time from the browser → Date in the future, or null for "now" (missing, invalid or past).
export function parseDepartAt(value, now = Date.now()) {
  if (typeof value !== 'string') return null;
  const t = Date.parse(value);
  return Number.isFinite(t) && t > now ? new Date(t) : null;
}

// How TomTom rebuilds our shape. 'track' is what it recommends for shapes from another routing service, but it
// sometimes takes a shortcut; 'update' then stays on our roads.
const MODES = ['track', 'update'];

const BUSY_WAIT_MS = 600; // TomTom's free plan allows only a few requests per second
const BUSY_TRIES = 2;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// → { durationMin, delayMin } or null. All tries share one time limit.
async function timeRoute(route, departAt, key) {
  const signal = AbortSignal.timeout(TRAFFIC_TIMEOUT_MS); // covers reading the answers too
  for (const mode of MODES) {
    let answer = await askTomTom(route, departAt, key, mode, signal);
    for (let i = 0; i < BUSY_TRIES && answer.busy && !signal.aborted; i++) {
      await wait(BUSY_WAIT_MS * (1 + Math.random() / 2)); // not all at the same moment again
      answer = await askTomTom(route, departAt, key, mode, signal);
    }
    const { time, retry } = answer;
    if (time) return time;
    if (!retry) return null;
  }
  return null;
}

// retry: TomTom answered, but could not follow our roads this way. Not for a bad key or timeouts.
// busy: too many requests this second.
async function askTomTom(route, departAt, key, mode, signal) {
  try {
    const points = route.coordinates.map(([longitude, latitude]) => ({ latitude, longitude }));
    const at = (p) => `${p.latitude},${p.longitude}`;
    const query = new URLSearchParams({
      key,
      traffic: 'true',
      travelMode: 'car',
      departAt: departAt ? departAt.toISOString() : 'now',
      computeTravelTimeFor: 'all', // adds noTrafficTravelTimeInSeconds
      reconstructionMode: mode,
      routeRepresentation: 'summaryOnly',
    });
    const res = await fetch(`${TOMTOM_URL}/${at(points[0])}:${at(points[points.length - 1])}/json?${query}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supportingPoints: points }),
      signal,
    });
    if (!res.ok) return { retry: res.status === 400, busy: res.status === 429 }; // 400: this shape could not be rebuilt
    const s = (await res.json())?.routes?.[0]?.summary;
    const [length, time, free] = [s?.lengthInMeters, s?.travelTimeInSeconds, s?.noTrafficTravelTimeInSeconds];
    if (!(length > 0) || !(time > 0)) return { retry: false };
    if (Math.abs(length / 1000 - route.distanceKm) > MAX_LENGTH_DIFF * route.distanceKm) return { retry: true };
    return { time: { durationMin: time / 60, delayMin: free > 0 ? Math.max(0, (time - free) / 60) : 0 } };
  } catch {
    return { retry: false };
  }
}

// All routes get a traffic time (measured or estimated), or none does, so two kinds of time are never compared.
// baseMin keeps the OpenRouteService time, so the browser can go back to it.
export async function addTraffic(routes, { profile, departAt }) {
  const plain = { trafficUsed: false, routes: routes.map((r) => ({ ...r, baseMin: r.durationMin, delayMin: 0 })) };
  const key = process.env.TOMTOM_API_KEY?.trim();
  if (profile !== 'driving-car' || !key || !routes.length) return plain;
  const times = await Promise.all(routes.map((r) => timeRoute(r, departAt, key)));
  const timed = plain.routes.map((r, i) => (times[i] ? { ...r, ...times[i] } : null));
  const measured = timed.filter(Boolean);
  if (!measured.length) return plain;
  return { trafficUsed: true, routes: timed.map((r, i) => r ?? estimateTraffic(plain.routes[i], measured)) };
}
