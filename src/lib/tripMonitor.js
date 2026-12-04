// Ride Mode logic shared by the browser and the api/ functions (handbook section 8).
// Pure functions only (no network, no database), so they are easy to unit-test.
//
//   evaluatePing()  — after each location ping: off-route? stopped too long? "Are you OK?" timed out?
//   resolveCheck()  — the user tapped "I'm OK"
//   checkExpired()  — used by the cron job for phones that went quiet
//   trimLineEnds()  — privacy trim for post-ride route ratings
//   pickWaypoints() / googleMapsUrl() — "Open in Google Maps" on the chosen safe route

import { TRIP } from './config.js';
import { makeProjector } from './spatial.js';

const MIN_MS = 60 * 1000;

function projectorFor(coords) {
  return makeProjector(coords?.[0]?.[1]);
}

function pointSegmentKm(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

// Distance in km from a {lat, lng} point to a [lng, lat] line.
export function distanceToLineKm(pt, coords) {
  if (!coords?.length) return Infinity;
  const project = projectorFor(coords);
  const p = project(pt.lng, pt.lat);
  const pts = coords.map(([lng, lat]) => project(lng, lat));
  if (pts.length === 1) return Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) best = Math.min(best, pointSegmentKm(p, pts[i - 1], pts[i]));
  return best;
}

// Shortest distance to any of the suggested routes.
export function distanceToRoutesKm(pt, routes) {
  return Math.min(Infinity, ...routes.map((r) => distanceToLineKm(pt, r)));
}

export function pointDistanceKm(a, b) {
  const project = makeProjector(a.lat);
  const [ax, ay] = project(a.lng, a.lat);
  const [bx, by] = project(b.lng, b.lat);
  return Math.hypot(ax - bx, ay - by);
}

export function lineLengthKm(coords) {
  const project = projectorFor(coords);
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = project(...coords[i - 1]);
    const b = project(...coords[i]);
    total += Math.hypot(a[0] - b[0], a[1] - b[1]);
  }
  return total;
}

// Douglas–Peucker simplification (tolerance in km) so stored routes stay small.
export function simplifyLine(coords, toleranceKm = 0.01) {
  if (!coords || coords.length <= 2) return coords ?? [];
  const project = projectorFor(coords);
  const pts = coords.map(([lng, lat]) => project(lng, lat));
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let maxD = 0, idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = pointSegmentKm(pts[i], pts[s], pts[e]);
      if (d > maxD) (maxD = d), (idx = i);
    }
    if (idx > 0 && maxD > toleranceKm) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return coords.filter((_, i) => keep[i]).map(([lng, lat]) => [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5]);
}

// Point `km` along a line, plus the index of the segment it lies on.
export function pointAlong(coords, km) {
  const project = projectorFor(coords);
  let acc = 0;
  for (let i = 1; i < coords.length; i++) {
    const a = project(...coords[i - 1]);
    const b = project(...coords[i]);
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (acc + d >= km) {
      const t = d ? (km - acc) / d : 0;
      const [lng0, lat0] = coords[i - 1];
      const [lng1, lat1] = coords[i];
      return { coord: [lng0 + t * (lng1 - lng0), lat0 + t * (lat1 - lat0)], index: i };
    }
    acc += d;
  }
  return { coord: coords[coords.length - 1], index: coords.length - 1 };
}

// Cut `km` off both ends of a line (privacy: home and destination are never stored with a rating).
// Returns null if less than 100 m would be left.
export function trimLineEnds(coords, km = TRIP.trimKm) {
  if (!coords || coords.length < 2) return null;
  const total = lineLengthKm(coords);
  if (total - 2 * km < 0.1) return null;
  const start = pointAlong(coords, km);
  const end = pointAlong(coords, total - km);
  return [start.coord, ...coords.slice(start.index, end.index), end.coord];
}

// --- Monitoring -----------------------------------------------------------
// trip: row from the trips table (route_geometry, alt_geometries, dest_lat/lng, off_route_count,
//       stop_lat/lng/since, check_reason, check_started_at, check_alert_sent, deviation_snooze_until)
// ping: { lat, lng, accuracy? }  (accuracy in metres)
// Returns { patch, event }: patch = columns to save; event = null | 'prompt' (ask "Are you OK?")
//                           | 'escalate' (no answer in time → alert contacts).
export function evaluatePing(trip, ping, now = new Date()) {
  const patch = {
    last_lat: ping.lat,
    last_lng: ping.lng,
    last_ts: now.toISOString(),
    last_accuracy: Number.isFinite(ping.accuracy) ? Math.round(ping.accuracy) : null,
  };
  const pt = { lat: ping.lat, lng: ping.lng };
  const goodFix = !Number.isFinite(ping.accuracy) || ping.accuracy <= TRIP.maxAccuracyM;
  const checkOpen = Boolean(trip.check_started_at);
  let event = null;

  if (goodFix) {
    // 1. Route deviation: far from EVERY suggested route (the driver may take another suggested one).
    const routes = [trip.route_geometry, ...(trip.alt_geometries ?? [])].filter((r) => r?.length);
    const offRoute = routes.length > 0 && distanceToRoutesKm(pt, routes) > TRIP.deviationKm;
    const offCount = offRoute ? (trip.off_route_count ?? 0) + 1 : 0;
    patch.off_route_count = offCount;

    // 2. Long stop: still within 75 m of where the phone stopped moving.
    const anchor = trip.stop_since && Number.isFinite(trip.stop_lat) ? { lat: trip.stop_lat, lng: trip.stop_lng } : null;
    let stoppedMin = 0;
    if (!anchor || pointDistanceKm(anchor, pt) > TRIP.stopRadiusKm) {
      patch.stop_lat = ping.lat;
      patch.stop_lng = ping.lng;
      patch.stop_since = now.toISOString();
    } else {
      stoppedMin = (now - new Date(trip.stop_since)) / MIN_MS;
    }
    const hasDest = Number.isFinite(trip.dest_lat) && Number.isFinite(trip.dest_lng);
    const farFromDest = !hasDest || pointDistanceKm(pt, { lat: trip.dest_lat, lng: trip.dest_lng }) > TRIP.nearDestKm;

    if (!checkOpen) {
      const snoozed = trip.deviation_snooze_until && now < new Date(trip.deviation_snooze_until);
      let reason = null;
      if (offCount >= TRIP.deviationPings && !snoozed) reason = 'deviation';
      else if (stoppedMin >= TRIP.stopMin && farFromDest) reason = 'stopped';
      if (reason) {
        Object.assign(patch, { check_reason: reason, check_started_at: now.toISOString(), check_alert_sent: false });
        event = 'prompt';
      }
    }
  }

  if (checkOpen && checkExpired(trip, now)) {
    patch.check_alert_sent = true;
    event = 'escalate';
  }
  return { patch, event };
}

// True when an "Are you OK?" check has gone unanswered for 2 minutes and no alert was sent yet.
export function checkExpired(trip, now = new Date()) {
  return Boolean(trip.check_started_at) && !trip.check_alert_sent &&
    now - new Date(trip.check_started_at) >= TRIP.checkTimeoutSec * 1000;
}

// The user tapped "I'm OK": close the check and don't ask again straight away.
export function resolveCheck(trip, now = new Date()) {
  const patch = { check_reason: null, check_started_at: null, check_alert_sent: false };
  if (trip.check_reason === 'deviation') {
    patch.off_route_count = 0;
    patch.deviation_snooze_until = new Date(now.getTime() + TRIP.deviationSnoozeMin * MIN_MS).toISOString();
  }
  if (trip.check_reason === 'stopped') patch.stop_since = now.toISOString(); // another 5 min before asking again
  return patch;
}

// --- Google Maps hand-off ---------------------------------------------------
// Google Maps URLs allow only 3 waypoints on phones, so pick the 3 points that best force Google
// onto OUR route: split the remaining route into 3 parts and in each take the point farthest from
// the other suggested routes (the place where Google would otherwise choose a different road).
export function pickWaypoints(chosen, others = [], { max = 3, from = null } = {}) {
  if (!chosen || chosen.length < 2) return [];
  let line = chosen;
  if (from) {
    // Only the part still ahead of the current position.
    let bestI = 0, bestD = Infinity;
    chosen.forEach(([lng, lat], i) => {
      const d = pointDistanceKm(from, { lat, lng });
      if (d < bestD) (bestD = d), (bestI = i);
    });
    line = chosen.slice(bestI);
    if (line.length < 2) return [];
  }
  const total = lineLengthKm(line);
  if (total < 0.5) return [];
  const samples = [];
  for (let km = 0.1; km < total - 0.1; km += 0.1) samples.push({ km, coord: pointAlong(line, km).coord });
  const out = [];
  for (let part = 0; part < max; part++) {
    const lo = (total * part) / max;
    const hi = (total * (part + 1)) / max;
    const inPart = samples.filter((s) => s.km >= lo && s.km < hi);
    if (!inPart.length) continue;
    let best = inPart[Math.floor(inPart.length / 2)];
    if (others.length) {
      let bestD = -1;
      for (const s of inPart) {
        const d = distanceToRoutesKm({ lng: s.coord[0], lat: s.coord[1] }, others);
        if (d > bestD) (bestD = d), (best = s);
      }
      if (bestD < 0.05) best = inPart[Math.floor(inPart.length / 2)]; // all routes share this part
    }
    out.push(best.coord);
  }
  return out;
}

const fmt = ([lng, lat]) => `${lat.toFixed(6)},${lng.toFixed(6)}`;

// https://developers.google.com/maps/documentation/urls/get-started#directions-action
// origin omitted = Google uses the phone's current location.
export function googleMapsUrl({ origin = null, destination, waypoints = [], travelmode = 'driving' }) {
  const params = new URLSearchParams({ api: '1', destination: fmt(destination), travelmode });
  if (origin) params.set('origin', fmt(origin));
  if (waypoints.length) params.set('waypoints', waypoints.map(fmt).join('|'));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export const travelModeFor = (rideType) => (rideType === 'walk' ? 'walking' : 'driving');

// Location link that opens in any maps app.
export const locationUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;

// Indian registration numbers, e.g. KA01AB1234, KA05M123, 22BH1234AA. Used only to warn, never to block.
export function normaliseVehicleNumber(v) {
  return (v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15);
}
export function looksLikeVehicleNumber(v) {
  const n = normaliseVehicleNumber(v);
  return /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/.test(n) || /^\d{2}BH\d{4}[A-Z]{1,2}$/.test(n);
}
