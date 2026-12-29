// Builds public/places-index.json: every named school, college, hospital, shop, temple, station, office,
// area… in Greater Bengaluru, from OpenStreetMap (Overpass). The planner searches this file on the phone.
//
//   npm run places:build        (needs internet, no keys; run again every month or two to refresh)
//
// Data © OpenStreetMap contributors, ODbL.
import fs from 'node:fs';

const BBOX = '12.70,77.35,13.20,77.90';
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const OUT = 'public/places-index.json';

// Separate, independent questions, so one slow answer does not lose the others.
const PARTS = {
  amenity: ['nwr[name][amenity][amenity!~"^(parking|parking_space|bench|toilets|waste_basket|drinking_water|telephone|post_box|vending_machine|atm)$"]'],
  shops: ['nwr[name][shop]'],
  areas: ['nwr[name][place~"^(suburb|neighbourhood|quarter|locality|village|town|hamlet)$"]'],
  other: ['nwr[name][office]', 'nwr[name][healthcare][!amenity]', 'nwr[name][tourism]', 'nwr[name][leisure~"^(park|stadium|sports_centre|fitness_centre|garden|playground)$"]', 'nwr[name][railway~"^(station|halt)$"]', 'nwr[name][historic]', 'nwr[name][aeroway~"^(aerodrome|terminal)$"]', 'nwr[name][landuse~"^(residential|commercial|industrial|retail|education)$"]'],
  buildings: ['wr[name][building][!amenity][!shop][!office][!tourism][!leisure]'],
};

async function ask(name, selectors, first) {
  const query = `[out:json][timeout:50][bbox:${BBOX}];(${selectors.map((s) => `${s};`).join('')});out tags center qt;`;
  for (let i = 0; i < SERVERS.length * 2; i++) {
    const url = SERVERS[(first + i) % SERVERS.length];
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'User-Agent': 'ARGUS student project', 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(query)}`, signal: AbortSignal.timeout(55000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.remark?.includes('error')) throw new Error(data.remark.slice(0, 80));
      if (!data.elements.length) throw new Error('empty answer');
      console.log(`${name}: ${data.elements.length} from ${new URL(url).host}`);
      return data.elements;
    } catch (err) {
      console.log(`${name}: ${new URL(url).host} failed (${err.message})`);
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw new Error(`No server answered for "${name}". ${OUT} was not changed; try again later.`);
}

const kindOf = (t) =>
  t.place ? 'area' : t.railway ? 'station' : t.aeroway ? 'airport' : t.amenity ?? t.healthcare ?? t.shop ?? t.tourism ?? t.leisure ?? t.office ?? t.historic ?? (t.landuse ? 'layout' : 'building');

const lists = await Promise.all(Object.entries(PARTS).map(([name, sel], i) => ask(name, sel, i % SERVERS.length)));
const kinds = [];
const seen = new Set();
const places = [];
for (const e of lists.flat()) {
  const t = e.tags;
  const lat = e.lat ?? e.center?.lat;
  const lng = e.lon ?? e.center?.lon;
  const name = (t['name:en'] || t.name).replace(/\s+/g, ' ').trim().slice(0, 90);
  if (!lat || !/[a-z0-9]/i.test(name) || name.length < 2) continue;
  const id = `${name.toLowerCase()}|${lat.toFixed(3)}|${lng.toFixed(3)}`; // node + building of the same place
  if (seen.has(id)) continue;
  seen.add(id);
  const kind = kindOf(t).split(';')[0];
  let k = kinds.indexOf(kind);
  if (k < 0) k = kinds.push(kind) - 1;
  const alt = [...new Set([t.alt_name, t.short_name, t.old_name].filter((x) => x && /[a-z]/i.test(x)))].join(';').slice(0, 80);
  const row = [name, Math.round(lat * 1e5), Math.round(lng * 1e5), k];
  const hint = t['addr:suburb'] || '';
  if (alt || hint) row.push(alt);
  if (hint) row.push(hint.slice(0, 40));
  places.push(row);
}
places.sort((a, b) => a[1] - b[1] || a[2] - b[2]);
fs.writeFileSync(OUT, JSON.stringify({ built: new Date().toISOString().slice(0, 10), source: '© OpenStreetMap contributors, ODbL', kinds, places }));
console.log(`Saved ${places.length} places (${Math.round(fs.statSync(OUT).size / 1024)} KB) to ${OUT}`);
