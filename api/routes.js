// POST /api/routes — proxy to OpenRouteService so the API key stays on the server.
// Body: { start: {lat, lng}, end: {lat, lng}, profile: 'foot-walking' | 'driving-car', avoid?: [[lng, lat], ...], departAt?: ISO time }
// With avoid: one route that keeps clear of those spots (or none, if there is no way around).
// Returns: { routes: [{ id, distanceKm, durationMin, baseMin, delayMin, estimated?, coordinates: [[lng, lat]...], detour }], note,
//            trafficUsed, trafficAvailable, departAt }
// Driving: TomTom adds traffic to the times (api/_lib/traffic.js). departAt missing, invalid or past = now (returned as null).

import { haversineKm } from '../src/lib/geo.js';
import { AVOID } from '../src/lib/config.js';
import { requireUser } from './_lib/auth.js';
import { addTraffic, parseDepartAt, trafficConfigured } from './_lib/traffic.js';

// api.openrouteservice.org was shut down in Nov 2026; ORS now lives under api.heigit.org (same API, same key).
const ORS_URL = 'https://api.heigit.org/openrouteservice/v2/directions';
const PROFILES = new Set(['foot-walking', 'driving-car']);
// ORS only computes alternative routes for trips up to ~100 km; this app is city-scale.
const MAX_STRAIGHT_KM = 80;

const isPoint = (p) =>
  p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat >= 6 && p.lat <= 37 && p.lng >= 68 && p.lng <= 98; // India

// A square around each spot that the route may not enter.
function avoidPolygons(spots) {
  const dLat = AVOID.halfSizeKm / 111.2;
  return {
    type: 'MultiPolygon',
    coordinates: spots.map(([lng, lat]) => {
      const dLng = dLat / Math.cos((lat * Math.PI) / 180);
      return [[[lng - dLng, lat - dLat], [lng + dLng, lat - dLat], [lng + dLng, lat + dLat], [lng - dLng, lat + dLat], [lng - dLng, lat - dLat]]];
    }),
  };
}

async function orsRequest(profile, coordinates, alternatives, key, avoid = null) {
  const body = { coordinates, instructions: false };
  if (avoid) body.options = { avoid_polygons: avoidPolygons(avoid) };
  if (alternatives) body.alternative_routes = { target_count: 3, weight_factor: 1.6, share_factor: 0.6 };
  const res = await fetch(`${ORS_URL}/${profile}/geojson`, {
    method: 'POST',
    headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/geo+json, application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || data?.error || `OpenRouteService error ${res.status}`;
    const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    err.status = res.status;
    throw err;
  }
  return (data.features || []).map((f) => ({
    distanceKm: (f.properties?.summary?.distance || 0) / 1000,
    durationMin: (f.properties?.summary?.duration || 0) / 60,
    coordinates: f.geometry.coordinates,
  }));
}

// Treat two routes as the same if distance and time are both within 1%.
const isDistinct = (r, list) =>
  list.every(
    (o) =>
      Math.abs(o.distanceKm - r.distanceKm) / o.distanceKm > 0.01 ||
      Math.abs(o.durationMin - r.durationMin) / o.durationMin > 0.01
  );

// Two via-points either side of the straight line, offset by 15% of its length. Returned as [lng, lat].
function detourPoints(s, e) {
  const midLat = (s.lat + e.lat) / 2;
  const midLng = (s.lng + e.lng) / 2;
  const k = Math.cos((midLat * Math.PI) / 180);
  const dx = (e.lng - s.lng) * k;
  const dy = e.lat - s.lat;
  const f = 0.15;
  return [1, -1].map((sign) => [midLng + (sign * -dy * f) / k, midLat + sign * dx * f]);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!(await requireUser(req, res))) return;
  const key = process.env.ORS_API_KEY;
  if (!key) return res.status(500).json({ error: 'ORS_API_KEY is not set on the server. Add it to .env.' });

  const { start, end, profile = 'foot-walking' } = req.body || {};
  if (!isPoint(start) || !isPoint(end)) return res.status(400).json({ error: 'start and end must be {lat, lng} in India' });
  if (!PROFILES.has(profile)) return res.status(400).json({ error: 'Unknown travel mode' });
  const straight = haversineKm(start, end);
  if (straight < 0.05) return res.status(400).json({ error: 'From and To are the same place.' });
  if (straight > MAX_STRAIGHT_KM) return res.status(400).json({ error: `Places are too far apart (max about ${MAX_STRAIGHT_KM} km).` });

  const coords = [[start.lng, start.lat], [end.lng, end.lat]];

  const departAt = parseDepartAt(req.body.departAt);
  const timing = { departAt: departAt?.toISOString() ?? null, trafficAvailable: profile === 'driving-car' && trafficConfigured() };

  const { avoid } = req.body;
  if (avoid !== undefined) {
    const valid = Array.isArray(avoid) && avoid.length > 0 && avoid.length <= AVOID.maxSpots && avoid.every((p) => Array.isArray(p) && isPoint({ lng: p[0], lat: p[1] }));
    if (!valid) return res.status(400).json({ error: `avoid must be 1 to ${AVOID.maxSpots} [lng, lat] points` });
    try {
      const [r] = await orsRequest(profile, coords, false, key, avoid);
      const timed = await addTraffic(r ? [{ id: 'around', detour: false, ...r }] : [], { profile, departAt });
      return res.status(200).json({ ...timed, note: null, ...timing });
    } catch (err) {
      if (err.status === 429) return res.status(429).json({ error: 'Route service limit reached. Try again in a minute.' });
      return res.status(200).json({ routes: [], note: 'No way around the reported problems.' }); // e.g. every road is blocked
    }
  }

  let routes;
  try {
    routes = await orsRequest(profile, coords, true, key);
  } catch (err) {
    if (err.status === 401 || err.status === 403) return res.status(502).json({ error: 'OpenRouteService rejected the API key.' });
    if (err.status === 429) return res.status(429).json({ error: 'Route service limit reached. Try again in a minute.' });
    // Alternatives can fail on some inputs; retry for a single route.
    try {
      routes = await orsRequest(profile, coords, false, key);
    } catch (err2) {
      return res.status(502).json({ error: `No route found: ${err2.message}` });
    }
  }

  // Fallback (handbook 7.7): only one route → try a small detour via-point on each side.
  if (routes.length < 2) {
    for (const via of detourPoints(start, end)) {
      if (routes.length >= 2) break;
      try {
        const [r] = await orsRequest(profile, [coords[0], via, coords[1]], false, key);
        if (r && isDistinct(r, routes)) routes.push({ ...r, detour: true });
      } catch {
        // ignore and try the other side
      }
    }
  }

  const byTime = (a, b) => a.durationMin - b.durationMin;
  const timed = await addTraffic(routes.sort(byTime).slice(0, 3), { profile, departAt });
  const out = timed.routes.sort(byTime).map((r, i) => ({ id: `r${i + 1}`, detour: false, ...r }));
  return res.status(200).json({ routes: out, note: out.length < 2 ? 'No alternative route found.' : null, trafficUsed: timed.trafficUsed, ...timing });
}
