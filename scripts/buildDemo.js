// Builds src/data/demoRide.json: the saved sample ride used by the simulation page (/demo).
//   npm run demo:build
// Real: the three routes and the wrong turn (OpenRouteService), street data (OpenStreetMap, from osm_cache) and the
// 2024 street light map. Made up: the reports and trip ratings (is_sample). The page scores them with the app's own
// scoring engine, so only the street data that can change a score is kept (checked at the end).
import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { tilesForRoutes } from '../src/lib/tiles.js';
import { prepareContext, scoreRoute } from '../src/lib/scoring.js';
import { unpackLights } from '../src/lib/streetlights.js';
import { distanceToRoutesKm, distanceToLineKm, lineLengthKm, pointAlong, simplifyLine } from '../src/lib/tripMonitor.js';
import { sampleLine, makeProjector } from '../src/lib/spatial.js';
import { ENV, LIGHT_MAP, SAMPLE_STEP_KM, SHORT_ROUTE_KM } from '../src/lib/config.js';

const FROM = { name: 'Vijayanagar', lat: 12.9719, lng: 77.537 };
const TO = { name: 'Ullal', lat: 12.9505, lng: 77.4826 };

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
async function ors(coordinates, extra = {}) {
  const res = await fetch('https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson', {
    method: 'POST',
    headers: { Authorization: process.env.ORS_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ coordinates, instructions: false, ...extra }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(data).slice(0, 200));
  return data.features.map((f) => ({ distanceKm: f.properties.summary.distance / 1000, durationMin: f.properties.summary.duration / 60, coordinates: f.geometry.coordinates }));
}
const round = ([lng, lat]) => [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
const at = (line, share) => pointAlong(line, share * lineLengthKm(line)).coord;
const slice = (line, a, b) => {
  const total = lineLengthKm(line);
  const s = pointAlong(line, a * total);
  const e = pointAlong(line, b * total);
  return [s.coord, ...line.slice(s.index, e.index), e.coord];
};

// --- 1. The three suggested routes
const routes = (await ors([[FROM.lng, FROM.lat], [TO.lng, TO.lat]], { alternative_routes: { target_count: 3, weight_factor: 1.6, share_factor: 0.6 } }))
  .sort((a, b) => a.durationMin - b.durationMin)
  .map((r, i) => ({ id: `r${i + 1}`, detour: false, distanceKm: +r.distanceKm.toFixed(2), durationMin: +r.durationMin.toFixed(1), coordinates: simplifyLine(r.coordinates, 0.004) }));
const chosen = routes[1].coordinates;
const lines = routes.map((r) => r.coordinates);

// --- 2. The wrong turn: from a point on route 2 to a place well away from every suggested route, and back.
let best = null;
for (const share of [0.4, 0.5]) {
  for (const side of [1, -1]) {
    const start = at(chosen, share);
    const [a, b] = [at(chosen, share - 0.03), at(chosen, share + 0.03)];
    const k = Math.cos((start[1] * Math.PI) / 180);
    const [dx, dy] = [(b[0] - a[0]) * k, b[1] - a[1]];
    const len = Math.hypot(dx, dy);
    const goal = [start[0] + ((-dy / len) * side * 0.0085) / k, start[1] + (dx / len) * side * 0.0085];
    const [r] = await ors([start, goal]);
    const far = distanceToRoutesKm({ lng: r.coordinates.at(-1)[0], lat: r.coordinates.at(-1)[1] }, lines);
    const direct = far / r.distanceKm; // a clean turn away, not a long loop
    console.log(`wrong turn at ${share}, side ${side}: ends ${Math.round(far * 1000)} m away after ${r.distanceKm.toFixed(2)} km`);
    if (far > 0.38 && (!best || direct > best.direct)) best = { share, direct, path: r.coordinates };
  }
}
if (!best) throw new Error('No good wrong turn found: try other places');
// It may first run back along the route: start where it really leaves it.
let leave = 0;
best.path.forEach(([lng, lat], i) => { if (distanceToLineKm({ lng, lat }, chosen) < 0.02) leave = i; });
best.path = best.path.slice(leave);
let nearest = Infinity;
for (let s = 0; s <= 1; s += 0.001) {
  const [lng, lat] = at(chosen, s);
  const d = distanceToLineKm({ lng, lat }, [best.path[0], best.path[0]]);
  if (d < nearest) [nearest, best.share] = [d, +s.toFixed(3)];
}
console.log(`leaves route 2 at ${best.share}`);
const JOIN = best.share + 0.15;
const [back] = await ors([best.path.at(-1), at(chosen, JOIN)]);

// --- 3. Sample reports (made up): mostly on the fastest route
const lonely = (share, line, others, km) => { // a spot near this share of the line that is not on the other routes
  for (let d = 0; d < 0.3; d += 0.01) for (const s of [share + d, share - d]) {
    if (s < 0.08 || s > 0.92) continue;
    const c = at(line, s);
    if (distanceToRoutesKm({ lng: c[0], lat: c[1] }, others) > km) return round(c);
  }
  throw new Error('no such spot');
};
const spot = (i, share, category, daysAgo, confirm_count, id) => {
  const [lng, lat] = lonely(share, lines[i], lines.filter((_, j) => j !== i), 0.13);
  return { id, lng, lat, category, daysAgo, confirm_count, is_sample: true };
};
const reports = [
  spot(0, 0.3, 'harassment', 5, 3, 'd1'),
  spot(0, 0.5, 'lighting', 8, 2, 'd2'),
  spot(0, 0.68, 'isolated', 12, 1, 'd3'),
  spot(2, 0.45, 'lighting', 20, 1, 'd4'),
  spot(2, 0.65, 'cctv', 26, 0, 'd5'),
];
const newReport = { ...spot(1, 0.3, 'lighting', 0, 0, 'new') };
const ratings = [[5, 6, 0.04, 0.96], [4, 14, 0.04, 0.75], [5, 21, 0.3, 0.96], [4, 30, 0.1, 0.9], [4, 41, 0.05, 0.6]].map(([rating, daysAgo, a, b], i) => ({
  id: `t${i + 1}`, rating, daysAgo, tags: [], geometry: simplifyLine(slice(chosen, a, b), 0.008), is_sample: true,
}));

// --- 4. Street data: only what can change a score
const keys = tilesForRoutes(routes);
const { data: rows, error } = await db.from('osm_cache').select('type, items').in('area_key', keys);
if (error) throw error;
const env = { police: [], activity: [], road: [] };
for (const r of rows) env[r.type]?.push(...r.items);
const lights = keys.flatMap((k) => {
  const f = `public/streetlights/${k.replace(':', '_')}.json`;
  return fs.existsSync(f) ? unpackLights(k, JSON.parse(fs.readFileSync(f, 'utf8'))) : [];
});
const project = makeProjector();
const samples = routes.flatMap((r) => sampleLine(r.coordinates, SAMPLE_STEP_KM, SHORT_ROUTE_KM, project));
const near = (xy, km) => samples.some(([x, y]) => Math.hypot(xy[0] - x, xy[1] - y) <= km);
const uniq = (list) => [...new Map(list.map((i) => [i.id ?? JSON.stringify(i), i])).values()];
const slim = {
  police: uniq(env.police).filter((p) => near(project(p.lng, p.lat), ENV.police.radiusKm + 0.01)).map(({ name, lat, lng }) => ({ name, lat, lng })),
  activity: uniq(env.activity).filter((p) => near(project(p.lng, p.lat), ENV.activity.radiusKm + 0.01)).map(({ lat, lng, oh }) => ({ lat, lng, ...(oh && { oh }) })),
  roads: [],
  lights: [],
};
for (const r of uniq(env.road).filter((x) => x.main || x.lit)) {
  let part = null;
  for (let i = 1; i < r.c.length; i++) {
    const [ax, ay] = project(...r.c[i - 1]);
    const [bx, by] = project(...r.c[i]);
    const close = samples.some(([x, y]) => {
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2;
      const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2)) : 0;
      return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) <= 0.035;
    });
    if (close && part) part.c.push(r.c[i]);
    else if (close) slim.roads.push((part = { ...(r.main && { main: true }), ...(r.lit && { lit: r.lit }), c: [r.c[i - 1], r.c[i]] }));
    else part = null;
  }
}
const pts = lights.map((l) => ({ l, xy: project(...l) }));
const keep = new Set();
for (const [x, y] of samples) { // the nearest light, and one per direction: exactly what lightingAt() looks at
  const sides = {};
  for (const p of pts) {
    const d = Math.hypot(p.xy[0] - x, p.xy[1] - y);
    if (d > LIGHT_MAP.radiusKm) continue;
    const side = (p.xy[0] > x ? 1 : 0) + (p.xy[1] > y ? 2 : 0);
    if (!sides[side] || d < sides[side].d) sides[side] = { d, l: p.l };
  }
  for (const s of Object.values(sides)) keep.add(s.l);
}
slim.lights = [...keep].map(([a, b]) => [+a.toFixed(5), +b.toFixed(5)]);

const out = {
  source: 'Routes: OpenRouteService. Street data: OpenStreetMap contributors (ODbL). Street lights: BBMP 2024. Reports and ratings are made up.',
  from: FROM, to: TO, routes, turnAt: best.share, joinAt: JOIN,
  wrongTurn: simplifyLine(best.path, 0.004), wayBack: simplifyLine(back.coordinates, 0.004),
  reports, newReport, ratings, env: slim,
};
fs.writeFileSync('src/data/demoRide.json', JSON.stringify(out));

// --- 5. The small data set must give the same street bonuses as the full one
const full = prepareContext({ police: env.police, activity: env.activity, roads: env.road, lights, envLoaded: true });
const small = prepareContext({ ...slim, envLoaded: true });
const now = new Date();
const dated = (l) => l.map((r) => ({ ...r, created_at: new Date(now - r.daysAgo * 864e5).toISOString() }));
const demo = prepareContext({ ...slim, reports: dated(reports), ratings: dated(ratings), envLoaded: true });
let worst = 0;
for (const h of [14, 21.5]) {
  const when = new Date(now);
  when.setHours(Math.floor(h), (h % 1) * 60, 0, 0);
  for (const r of routes) {
    const d = Math.abs(scoreRoute(r, full, { when, now }).score - scoreRoute(r, small, { when, now }).score);
    worst = Math.max(worst, d);
    const s = scoreRoute(r, demo, { when, now });
    console.log(h, r.id, `${r.distanceKm} km ${r.durationMin} min score ${s.score.toFixed(1)}, ${s.reportCount} reports, data ${s.confidence.level}, difference ${d.toFixed(2)}`);
  }
}
console.log(`Saved ${Math.round(fs.statSync('src/data/demoRide.json').size / 1024)} KB: ${slim.lights.length} lights, ${slim.activity.length} places, ${slim.roads.length} road parts`);
if (worst > 0.3) throw new Error('The slimmed street data changes the scores');
