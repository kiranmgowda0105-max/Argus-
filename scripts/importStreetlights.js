// Turn BBMP streetlight maps (KML) into small files the app can load: public/streetlights/<tile>.json
//
//   npm run lights:import -- <file.kml> [more.kml ...]      (pass every zone's file: it replaces all tiles)
//
// Source: https://data.opencity.in/dataset/bengaluru-zone-wise-streetlights (BBMP, 2024, public domain).
// Download by hand: the site does not allow automated downloads.
// Only positions of poles that have a light are kept; poles listed as EMPTY or with 0 lights are left out.
import fs from 'node:fs';
import path from 'node:path';
import { tileKey } from '../src/lib/tiles.js';
import { packLights } from '../src/lib/streetlights.js';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Usage: npm run lights:import -- <file.kml> [more.kml ...]');
  process.exit(1);
}
const field = (s, name) => s.match(new RegExp(`name="${name}">([^<]*)<`))?.[1].trim() ?? '';
const tiles = new Map();
const seen = new Set();
let total = 0, empty = 0, bad = 0;
for (const f of files) {
  for (const [, s] of fs.readFileSync(f, 'utf8').matchAll(/<Placemark[^>]*>([\s\S]*?)<\/Placemark>/g)) {
    total++;
    if (field(s, 'Type') === 'EMPTY' || field(s, 'No\\. of Lights') === '0') {
      empty++;
      continue;
    }
    const [lng, lat] = (s.match(/<coordinates>([^<]*)</)?.[1] ?? '').split(',').map(Number);
    if (!(lng > 77.3 && lng < 77.9 && lat > 12.7 && lat < 13.3)) {
      bad++;
      continue;
    }
    const id = `${lng.toFixed(5)},${lat.toFixed(5)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const key = tileKey(lat, lng);
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push([lng, lat]);
  }
}
if (!seen.size) throw new Error('No streetlights found. Is this the right KML file?');

const dir = path.resolve('public/streetlights');
fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync(dir)) if (/^\d+_\d+\.json$/.test(f)) fs.unlinkSync(path.join(dir, f));
let bytes = 0;
for (const [key, lights] of tiles) {
  const json = JSON.stringify(packLights(key, lights));
  bytes += json.length;
  fs.writeFileSync(path.join(dir, `${key.replace(':', '_')}.json`), json);
}
fs.writeFileSync('src/data/streetlightTiles.json', JSON.stringify([...tiles.keys()].sort()) + '\n');
console.log(`${total} poles: ${empty} without a light, ${bad} outside Bengaluru, ${seen.size} different lights saved in ${tiles.size} tiles (${Math.round(bytes / 1024)} KB).`);
