// Driving times with traffic, from the TomTom Routing API. OpenRouteService finds the routes; TomTom only
// times them: we send the shape of our route and it rebuilds that same route on its own map.
// Docs: https://docs.tomtom.com/routing-api/documentation/tomtom-maps/calculate-route
// Any problem (no key, limit reached, slow, another route) → null, and the OpenRouteService times stay.
// Errors are swallowed on purpose and never logged: the request address contains the key.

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

// → { durationMin, delayMin } or null. Both tries share one time limit.
async function timeRoute(route, departAt, key) {
  const signal = AbortSignal.timeout(TRAFFIC_TIMEOUT_MS); // covers reading the answers too
  for (const mode of MODES) {
    const { time, retry } = await askTomTom(route, departAt, key, mode, signal);
    if (time) return time;
    if (!retry) return null;
  }
  return null;
}

// retry: TomTom answered, but could not follow our roads this way. Not for limits, a bad key or timeouts.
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
    if (!res.ok) return { retry: res.status === 400 }; // 400: this shape could not be rebuilt
    const s = (await res.json())?.routes?.[0]?.summary;
    const [length, time, free] = [s?.lengthInMeters, s?.travelTimeInSeconds, s?.noTrafficTravelTimeInSeconds];
    if (!(length > 0) || !(time > 0)) return { retry: false };
    if (Math.abs(length / 1000 - route.distanceKm) > MAX_LENGTH_DIFF * route.distanceKm) return { retry: true };
    return { time: { durationMin: time / 60, delayMin: free > 0 ? Math.max(0, (time - free) / 60) : 0 } };
  } catch {
    return { retry: false };
  }
}

// All routes get a traffic time, or none does, so two kinds of time are never compared.
// baseMin keeps the OpenRouteService time, so the browser can go back to it.
export async function addTraffic(routes, { profile, departAt }) {
  const plain = { trafficUsed: false, routes: routes.map((r) => ({ ...r, baseMin: r.durationMin, delayMin: 0 })) };
  const key = process.env.TOMTOM_API_KEY?.trim();
  if (profile !== 'driving-car' || !key || !routes.length) return plain;
  const times = await Promise.all(routes.map((r) => timeRoute(r, departAt, key)));
  if (times.some((t) => !t)) return plain;
  return { trafficUsed: true, routes: plain.routes.map((r, i) => ({ ...r, ...times[i] })) };
}
