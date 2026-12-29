// Place search with Nominatim (OpenStreetMap).
// Usage policy: max 1 request per second, no autocomplete, identify the app, cache results.
// So we search only when the user presses Search, queue requests 1.1 s apart,
// and keep results in memory.

  const URL_BASE = 'https://nominatim.openstreetmap.org/search';
  const REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse';
  // Bengaluru area: left, top, right, bottom
  const VIEWBOX = '77.35,13.20,77.90,12.70';
  const MIN_GAP_MS = 1100;

const cache = new Map();
let lastRequest = 0;
let queue = Promise.resolve();

function schedule(fn) {
  const run = queue.then(async () => {
    const wait = lastRequest + MIN_GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequest = Date.now();
    return fn();
  });
  queue = run.catch(() => {});
  return run;
}

// Is this a whole area (Koramangala, a long road) or one spot (a building, a bus stop)? ~300 m decides.
export function isArea(boundingbox) {
  const [south, north, west, east] = (boundingbox ?? []).map(Number);
  return Math.max(north - south, east - west) > 0.003;
}

// Returns up to 5 places, best match first: [{ name, fullName, lat, lng, area }]
export async function geocode(query) {
  const q = query.trim();
  if (!q) return [];
  const key = q.toLowerCase();
  if (cache.has(key)) return cache.get(key);

  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    limit: '5',
    countrycodes: 'in',
    viewbox: VIEWBOX,
    bounded: '1',
    'accept-language': 'en',
  });
  const email = import.meta.env.VITE_NOMINATIM_EMAIL;
  if (email) params.set('email', email);

  const data = await schedule(async () => {
    const res = await fetch(`${URL_BASE}?${params}`);
    if (res.status === 429) throw new Error('Place search is busy. Wait a few seconds and try again.');
    if (!res.ok) throw new Error(`Place search failed (${res.status})`);
    return res.json();
  });

  const results = data.map((p) => ({
    name: p.display_name.split(',').slice(0, 3).join(','),
    fullName: p.display_name,
    lat: Number(p.lat),
    lng: Number(p.lon),
    area: isArea(p.boundingbox),
  }));
  cache.set(key, results);
  return results;
}

// Address of a dropped pin: { name, fullName }, or null if there is none or the search fails.
// Only for the label: the route always uses the exact pin, never the address's own position.
export async function reverseGeocode({ lat, lng }) {
  const key = `@${lat.toFixed(5)},${lng.toFixed(5)}`;
  if (cache.has(key)) return cache.get(key);
  const params = new URLSearchParams({ lat: lat.toFixed(5), lon: lng.toFixed(5), format: 'jsonv2', zoom: '18', 'accept-language': 'en' });
  const email = import.meta.env.VITE_NOMINATIM_EMAIL;
  if (email) params.set('email', email);
  try {
    const p = await schedule(async () => {
      const res = await fetch(`${REVERSE_URL}?${params}`);
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    });
    if (!p.display_name) return null;
    const place = { name: p.display_name.split(',').slice(0, 3).join(','), fullName: p.display_name };
    cache.set(key, place);
    return place;
  } catch {
    return null;
  }
}
