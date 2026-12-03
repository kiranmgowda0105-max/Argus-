// Browser side of OpenStreetMap data: asks /api/osm for map tiles (served from the osm_cache table).
// Tiles are kept in memory, so a second search in the same area needs no request.
// If Overpass is down, missing tiles are retried with backoff (5 s, 15 s, 45 s, 2 min) while the app
// keeps working with whatever it already has.

import { apiFetch } from './supabase.js';

const BATCH = 4; // tiles per request (api/osm.js limit)
const RETRY_DELAYS_MS = [5000, 15000, 45000, 120000];
const tileCache = new Map(); // key → data (status ok or stale)

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    });
  });

// Combine tiles into one data set, removing items that appear in two neighbouring tiles.
export function mergeTiles(keys) {
  const merged = { police: [], hospital: [], clinic: [], ngo: [], activity: [], road: [] };
  const seen = new Set();
  for (const key of keys) {
    const data = tileCache.get(key);
    if (!data) continue;
    for (const [type, items] of Object.entries(data)) {
      if (!merged[type]) continue;
      for (const item of items) {
        const id = `${type}:${item.id}`;
        if (seen.has(id)) continue;
        seen.add(id);
        merged[type].push(item);
      }
    }
  }
  return merged;
}

// Loads all `keys`. Calls onUpdate({ data, loaded, total, done, failed }) after every response.
export async function loadOsmTiles(keys, { signal, onUpdate } = {}) {
  const report = (done, failed = false) => {
    const loaded = keys.filter((k) => tileCache.has(k)).length;
    onUpdate?.({ data: mergeTiles(keys), loaded, total: keys.length, done, failed });
  };

  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    if (attempt > 0) await sleep(RETRY_DELAYS_MS[attempt - 1], signal);
    const missing = keys.filter((k) => !tileCache.has(k));
    if (!missing.length) break;
    let anyUnavailable = false;
    for (let i = 0; i < missing.length; i += BATCH) {
      if (signal?.aborted) return;
      try {
        const { tiles } = await apiFetch('/api/osm', { tiles: missing.slice(i, i + BATCH) });
        for (const [key, t] of Object.entries(tiles)) {
          if (t.data) tileCache.set(key, t.data);
          if (t.status !== 'ok') anyUnavailable = true;
        }
      } catch (err) {
        if (signal?.aborted) return;
        console.warn('[osm]', err.message);
        anyUnavailable = true;
      }
      report(false);
    }
    if (!anyUnavailable) break;
  }
  if (signal?.aborted) return;
  const complete = keys.every((k) => tileCache.has(k));
  report(true, !complete);
}
