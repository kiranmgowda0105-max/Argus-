// Real street light positions from the city (BBMP, 2024), made by scripts/importStreetlights.js.
// One small static file per map tile, loaded only for the tiles a route touches.
// They show where lights were installed in 2024, not whether they work tonight.

import { tileBounds } from './tiles.js';

const STEP = 1e-5; // about 1 m
const cache = new Map(); // tile key → promise of [[lng, lat], ...]

// [[lng, lat], ...] ↔ [x1, y1, x2, y2, ...] whole steps from the tile's south-west corner.
export function packLights(key, lights) {
  const { south, west } = tileBounds(key);
  return lights.flatMap(([lng, lat]) => [Math.round((lng - west) / STEP), Math.round((lat - south) / STEP)]);
}
export function unpackLights(key, packed) {
  const { south, west } = tileBounds(key);
  const out = [];
  for (let i = 0; i < packed.length; i += 2) out.push([west + packed[i] * STEP, south + packed[i + 1] * STEP]);
  return out;
}

function loadTile(key) {
  if (!cache.has(key)) {
    const p = fetch(`/streetlights/${key.replace(':', '_')}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((packed) => unpackLights(key, packed));
    p.catch(() => cache.delete(key)); // try again next time
    cache.set(key, p);
  }
  return cache.get(key);
}

// Lights in these tiles. A tile that is not covered or fails to load gives none: the score then uses its estimate.
export async function loadStreetlights(keys) {
  const { default: available } = await import('../data/streetlightTiles.json');
  const parts = await Promise.all(
    keys.filter((k) => available.includes(k)).map((k) =>
      loadTile(k).catch((err) => {
        console.warn('[streetlights]', k, err.message);
        return [];
      })
    )
  );
  return parts.flat();
}
