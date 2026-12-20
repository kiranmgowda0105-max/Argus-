// OpenStreetMap data is fetched and cached per square "tile" of the map (0.05° ≈ 5.5 km).
// Shared by the browser (which tiles a route needs) and api/osm.js (what to fetch and cache).

import { OSM_TILE_DEG } from './config.js';

const idx = (deg) => Math.floor(deg / OSM_TILE_DEG);

// Key like "258:1552" (lat index : lng index). Stored as osm_cache.area_key.
export function tileKey(lat, lng) {
  return `${idx(lat)}:${idx(lng)}`;
}

export function isTileKey(key) {
  return typeof key === 'string' && /^-?\d{1,5}:-?\d{1,5}$/.test(key);
}

// { south, west, north, east } of a tile.
export function tileBounds(key) {
  const [a, b] = key.split(':').map(Number);
  const r = (v) => Math.round(v * 1e6) / 1e6;
  return { south: r(a * OSM_TILE_DEG), west: r(b * OSM_TILE_DEG), north: r((a + 1) * OSM_TILE_DEG), east: r((b + 1) * OSM_TILE_DEG) };
}

// Every tile within `marginDeg` of any route point (0.006° ≈ 650 m covers the 500 m police radius).
export function tilesForRoutes(routes, marginDeg = 0.006) {
  const keys = new Set();
  for (const r of routes) {
    for (const [lng, lat] of r.coordinates) {
      for (const dLat of [-marginDeg, 0, marginDeg]) {
        for (const dLng of [-marginDeg, 0, marginDeg]) keys.add(tileKey(lat + dLat, lng + dLng));
      }
    }
  }
  return [...keys].sort();
}

// Bounding box around all routes, padded (used to load reports and ratings for the area).
export function routesBBox(routes, padDeg = 0.002) {
  let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
  for (const r of routes) {
    for (const [lng, lat] of r.coordinates) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }
  }
  return { minLat: minLat - padDeg, minLng: minLng - padDeg, maxLat: maxLat + padDeg, maxLng: maxLng + padDeg };
}

// Tiles covering a circle of about `radiusKm` around one point (for the Support directory).
export function tilesAround(lat, lng, radiusKm = 3) {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  const keys = new Set();
  for (const a of [-dLat, 0, dLat]) for (const b of [-dLng, 0, dLng]) keys.add(tileKey(lat + a, lng + b));
  return [...keys].sort();
}
