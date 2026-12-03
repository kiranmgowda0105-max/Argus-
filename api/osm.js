// POST /api/osm — OpenStreetMap data for up to 4 map tiles, from the osm_cache table.
// Body: { tiles: ["258:1552", ...] }
// Returns: { tiles: { [key]: { status: 'ok' | 'stale' | 'unavailable', data?: { police, activity, road, ... } } } }
//
// Missing or week-old tiles are fetched from Overpass (one tile at a time, within a time budget).
// If Overpass is down the tile comes back 'unavailable' (or 'stale' if old data exists) and the
// app retries later with backoff, so route search never waits on Overpass.

import { requireUser } from './_lib/auth.js';
import { supabaseAdmin } from './_lib/supabaseAdmin.js';
import { fetchTile, saveTile, CACHE_TYPES } from './_lib/overpass.js';
import { isTileKey } from '../src/lib/tiles.js';
import { OSM_CACHE_DAYS } from '../src/lib/config.js';

const MAX_TILES = 4;
const BUDGET_MS = 45000; // stay well inside the 60 s function limit (vercel.json)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const user = await requireUser(req, res);
  if (!user) return;

  const keys = [...new Set(req.body?.tiles || [])];
  if (!keys.length || keys.length > MAX_TILES || !keys.every(isTileKey)) {
    return res.status(400).json({ error: `Send 1–${MAX_TILES} tile keys like "258:1552"` });
  }

  const db = supabaseAdmin();
  const { data: rows, error } = await db.from('osm_cache').select('area_key, type, items, fetched_at').in('area_key', keys);
  if (error) return res.status(500).json({ error: `Reading OSM cache failed: ${error.message}` });

  const cached = {};
  for (const r of rows) (cached[r.area_key] ??= { data: {}, fetchedAt: r.fetched_at }).data[r.type] = r.items;

  const out = {};
  const deadline = Date.now() + BUDGET_MS;
  const maxAgeMs = OSM_CACHE_DAYS * 24 * 60 * 60 * 1000;
  let overpassDown = false;

  for (const key of keys) {
    const c = cached[key];
    const complete = c && CACHE_TYPES.every((t) => c.data[t]);
    const fresh = complete && Date.now() - new Date(c.fetchedAt).getTime() < maxAgeMs;
    if (fresh) {
      out[key] = { status: 'ok', data: c.data };
      continue;
    }
    if (!overpassDown && deadline - Date.now() > 5000) {
      try {
        const data = await fetchTile(key, { deadline });
        await saveTile(db, key, data);
        out[key] = { status: 'ok', data };
        continue;
      } catch (err) {
        overpassDown = true; // don't hammer a busy Overpass with the remaining tiles
        console.warn(`[osm] tile ${key}: ${err.message}`);
      }
    }
    out[key] = complete ? { status: 'stale', data: c.data } : { status: 'unavailable' };
  }

  return res.status(200).json({ tiles: out });
}
