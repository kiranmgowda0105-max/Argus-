// Fetch one map tile of OpenStreetMap data from the Overpass API and sort it into cache types:
//   police, hospital, clinic, ngo : [{ id, name, lat, lng, phone?, addr? }]
//   activity                      : [{ id, lat, lng, oh? }]   (shops, eateries, stations…; oh = opening_hours)
//   road                          : [{ id, main, lit?, c: [[lng, lat], ...] }]  (main roads + lit=yes roads)
// Overpass is a free, often busy service: try several public servers, each with a timeout.

import { tileBounds } from '../../src/lib/tiles.js';

export const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
export const CACHE_TYPES = ['police', 'hospital', 'clinic', 'ngo', 'activity', 'road'];

const MAIN_ROAD = /^(motorway|trunk|primary|secondary)(_link)?$/;
const ACTIVITY_AMENITY = /^(restaurant|cafe|fast_food|bar|pub|pharmacy|fuel|atm|bank|cinema|bus_station|food_court|ice_cream|marketplace|hospital)$/;
const ACTIVITY_SHOP = /^(convenience|supermarket|bakery|mall|department_store|general|kiosk|chemist|variety_store)$/;

function buildQuery({ south, west, north, east }) {
  const b = `(${south},${west},${north},${east})`;
  return `[out:json][timeout:25];
(
  nw["amenity"="police"]${b};
  nw["amenity"~"^(hospital|clinic|doctors)$"]${b};
  nw["office"="ngo"]${b};
  nw["amenity"="social_facility"]${b};
  node["amenity"~"${ACTIVITY_AMENITY.source}"]${b};
  node["shop"~"${ACTIVITY_SHOP.source}"]${b};
  node["railway"="station"]${b};
  node["public_transport"="station"]${b};
  way["highway"~"${MAIN_ROAD.source}"]${b};
  way["highway"]["lit"="yes"]${b};
);
out tags geom qt;`;
}

const r5 = (v) => Math.round(v * 1e5) / 1e5;

function centre(el) {
  if (el.type === 'node') return { lat: r5(el.lat), lng: r5(el.lon) };
  const g = el.geometry || [];
  if (!g.length) return null;
  return { lat: r5(g.reduce((s, p) => s + p.lat, 0) / g.length), lng: r5(g.reduce((s, p) => s + p.lon, 0) / g.length) };
}

// First phone number and a short address from OSM tags (only the fields that exist).
export function contactInfo(t) {
  const out = {};
  const phone = String(t.phone || t['contact:phone'] || t['contact:mobile'] || '').split(/[;,]/)[0].trim();
  if (/^[+0-9][0-9 ()-]{5,24}$/.test(phone)) out.phone = phone;
  const addr = [t['addr:housenumber'], t['addr:street'], t['addr:suburb'] || t['addr:city']].filter(Boolean).join(', ');
  if (addr) out.addr = addr.slice(0, 120);
  return out;
}

export function classify(elements) {
  const out = Object.fromEntries(CACHE_TYPES.map((t) => [t, []]));
  for (const el of elements) {
    const t = el.tags || {};
    const id = `${el.type[0]}${el.id}`;
    const name = t.name || t['name:en'] || '';

    if (el.type === 'way' && t.highway && (MAIN_ROAD.test(t.highway) || t.lit === 'yes') && el.geometry?.length > 1) {
      const road = { id, main: MAIN_ROAD.test(t.highway), c: el.geometry.map((p) => [r5(p.lon), r5(p.lat)]) };
      if (t.lit === 'yes' || t.lit === 'no') road.lit = t.lit;
      out.road.push(road);
      continue;
    }
    const pos = centre(el);
    if (!pos) continue;
    const info = contactInfo(t); // phone / address, shown in the Support directory
    if (t.amenity === 'police') out.police.push({ id, name: name || 'Police station', ...pos, ...info });
    if (t.amenity === 'hospital') out.hospital.push({ id, name: name || 'Hospital', ...pos, ...info });
    if (t.amenity === 'clinic' || t.amenity === 'doctors') out.clinic.push({ id, name: name || 'Clinic', ...pos, ...info });
    if (t.office === 'ngo' || t.amenity === 'social_facility') out.ngo.push({ id, name: name || 'Support organisation', ...pos, ...info });

    const active =
      el.type === 'node' &&
      ((t.amenity && ACTIVITY_AMENITY.test(t.amenity)) || (t.shop && ACTIVITY_SHOP.test(t.shop)) || t.railway === 'station' || t.public_transport === 'station');
    if (active) {
      const place = { id, ...pos };
      const oh = t.amenity === 'hospital' ? '24/7' : t.opening_hours;
      if (oh) place.oh = String(oh).slice(0, 120);
      out.activity.push(place);
    }
  }
  return out;
}

// Fetch a tile. Tries each server once; throws if all fail. `deadline` = epoch ms to give up by.
export async function fetchTile(key, { deadline = Date.now() + 60000, timeoutMs = 25000, servers = OVERPASS_SERVERS } = {}) {
  const query = buildQuery(tileBounds(key));
  const errors = [];
  for (const url of servers) {
    const left = deadline - Date.now();
    if (left < 3000) break;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'ARGUS-safety-route-planner (student project)' },
        body: 'data=' + encodeURIComponent(query),
        signal: AbortSignal.timeout(Math.min(timeoutMs, left)),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (json.remark && /runtime error|timed out/i.test(json.remark)) throw new Error(json.remark);
      return classify(json.elements || []);
    } catch (err) {
      errors.push(`${new URL(url).host}: ${err.name === 'TimeoutError' ? 'timeout' : err.message}`);
    }
  }
  throw new Error(`Overpass unavailable (${errors.join('; ') || 'no time left'})`);
}

// Save a fetched tile into osm_cache (one row per type, all with the same fetched_at).
export async function saveTile(db, key, data) {
  const fetched_at = new Date().toISOString();
  const rows = CACHE_TYPES.map((type) => ({ area_key: key, type, items: data[type] ?? [], fetched_at }));
  const { error } = await db.from('osm_cache').upsert(rows, { onConflict: 'area_key,type' });
  if (error) throw new Error(`Saving OSM cache failed: ${error.message}`);
}
