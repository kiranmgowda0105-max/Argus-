// Warm the OpenStreetMap cache (osm_cache) for the demo areas, so the app never waits on Overpass.
//
//   npm run osm:prefetch            → every tile covering central Bengaluru + Whitefield
//   npm run osm:prefetch -- --force → refetch even tiles that are still fresh
//
// Overpass is a free, often overloaded service. Each tile is retried with exponential backoff
// (10 s, 30 s, 90 s, 270 s). Tiles that still fail are listed at the end: just run the script again
// later — the app also fetches missing tiles on demand and retries in the background.

import { createClient } from '@supabase/supabase-js';
import { fetchTile, saveTile, CACHE_TYPES } from '../api/_lib/overpass.js';
import { tileKey } from '../src/lib/tiles.js';
import { OSM_TILE_DEG, OSM_CACHE_DAYS } from '../src/lib/config.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const force = process.argv.includes('--force');
const BACKOFF_MS = [10000, 30000, 90000, 270000];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Demo area: Majestic/Jayanagar in the west to Whitefield in the east.
const AREA = { south: 12.9, west: 77.55, north: 13.0, east: 77.78 };
const keys = [];
for (let lat = AREA.south + 0.001; lat < AREA.north; lat += OSM_TILE_DEG) {
  for (let lng = AREA.west + 0.001; lng < AREA.east; lng += OSM_TILE_DEG) keys.push(tileKey(lat, lng));
}

const { data: rows, error } = await db.from('osm_cache').select('area_key, type, fetched_at').in('area_key', keys);
if (error) {
  console.error(`Reading osm_cache failed: ${error.message}. Did you run supabase/migrations/001_init.sql?`);
  process.exit(1);
}
const maxAge = OSM_CACHE_DAYS * 24 * 60 * 60 * 1000;
const fresh = new Set(
  keys.filter((k) => {
    const r = rows.filter((x) => x.area_key === k);
    return CACHE_TYPES.every((t) => r.some((x) => x.type === t)) && r.every((x) => Date.now() - new Date(x.fetched_at) < maxAge);
  })
);

const todo = keys.filter((k) => force || !fresh.has(k));
console.log(`${keys.length} tiles in the demo area, ${fresh.size} already cached, ${todo.length} to fetch.`);
const failed = [];
for (const k of todo) {
  let done = false;
  for (let attempt = 0; attempt <= BACKOFF_MS.length && !done; attempt++) {
    if (attempt > 0) {
      console.log(`  retrying ${k} in ${BACKOFF_MS[attempt - 1] / 1000} s…`);
      await sleep(BACKOFF_MS[attempt - 1]);
    }
    try {
      const data = await fetchTile(k, { deadline: Date.now() + 90000, timeoutMs: 40000 });
      await saveTile(db, k, data);
      console.log(`✓ ${k}: ${CACHE_TYPES.map((t) => `${t} ${data[t].length}`).join(', ')}`);
      done = true;
    } catch (err) {
      console.log(`✗ ${k}: ${err.message}`);
    }
  }
  if (!done) failed.push(k);
  await sleep(2000); // be polite to the free servers
}
if (failed.length) {
  console.log(`\n${failed.length} tile(s) still missing (${failed.join(', ')}). Overpass is busy; run this again later.`);
  process.exit(2);
}
console.log('\nAll tiles cached.');
