// Place search on the phone, over public/places-index.json (≈50,000 named OpenStreetMap places in
// Bengaluru, built by `npm run places:build`). Pure code, no network: see findPlace.js for the rest.
// Handles what people really type: wrong spellings (Basveshwanagar), split names (Basaveshwara Nagara),
// kind + area ("school Basaveshwaranagar"), and initials (NPS, RVCE).

const STOP = new Set(['the', 'of', 'in', 'at', 'near', 'and', 'to', 'opp', 'opposite', 'bangalore', 'bengaluru', 'karnataka', 'india']);

// Typed word → OpenStreetMap kinds it means.
const KIND_WORDS = {
  school: ['school', 'kindergarten'], college: ['college', 'university'], university: ['university'], hospital: ['hospital'], clinic: ['clinic', 'doctors', 'hospital'],
  temple: ['place_of_worship'], church: ['place_of_worship'], mosque: ['place_of_worship'], masjid: ['place_of_worship'], mall: ['mall'], metro: ['station'], station: ['station', 'police', 'bus_station'],
  police: ['police'], bank: ['bank'], hotel: ['hotel', 'guest_house', 'restaurant'], restaurant: ['restaurant', 'fast_food'], cafe: ['cafe'], pharmacy: ['pharmacy', 'chemist'], medical: ['pharmacy', 'chemist'],
  park: ['park', 'garden'], gym: ['fitness_centre', 'gym'], supermarket: ['supermarket'], theatre: ['cinema', 'theatre'], cinema: ['cinema'], library: ['library'], hostel: ['hostel', 'guest_house', 'dormitory'], pg: ['hostel', 'guest_house'], airport: ['airport'],
};
// These say which building it is, so a kind match alone is not enough ("church" must not find temples).
const NEEDS_NAME = new Set(['temple', 'church', 'mosque', 'masjid', 'metro', 'station', 'medical']);

// Everyday names that OpenStreetMap does not have.
const LOCAL_NAMES = { majestic: 'kempegowda bus station' };

export function words(text) {
  const raw = text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’`.]/g, (c) => (c === '.' ? ' ' : '')).split(/[^a-z0-9]+/).filter(Boolean);
  const out = [];
  let single = false;
  for (const w of raw) {
    // "R. V. College" and "J P Nagar" → "rv college", "jp nagar"
    if (w.length === 1 && /[a-z]/.test(w)) {
      if (single) out[out.length - 1] += w;
      else out.push(w);
      single = true;
    } else {
      single = false;
      if (!STOP.has(w)) out.push(w);
    }
  }
  return out;
}

// Kannada and Hindi names have many English spellings; bring the common variants together.
const foldCache = new Map();
export function fold(w) {
  let f = foldCache.get(w);
  if (f === undefined) {
    f = w.replace(/sh|z/g, 's').replace(/([tdbkgpcj])h/g, '$1').replace(/w/g, 'v').replace(/oo/g, 'u').replace(/ee/g, 'i').replace(/y\b/g, 'i').replace(/(.)\1+/g, '$1').replace(/nagara$/, 'nagar').replace(/puram?$/, 'pur');
    foldCache.set(w, f);
  }
  return f;
}
const bones = (f) => f[0] + f.slice(1).replace(/[aeiou]/g, '');

function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < low) low = cur[j];
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

// How alike two words are, 0–1 (0 = different words).
export function similar(q, v) {
  if (q === v) return 1;
  if (/\d/.test(q) || /\d/.test(v)) return 0; // "1st Block" is not "2nd Block"
  const a = fold(q);
  const b = fold(v);
  if (a === b) return 0.97;
  if (a.length < 4 || b.length < 4) return 0;
  if (a[0] !== b[0]) return 0;
  if (b.startsWith(a)) return 0.86;
  const longest = Math.max(a.length, b.length);
  const max = Math.floor(longest * 0.3);
  const d = distance(a, b, max);
  if (d > max) return 0;
  const alike = 1 - d / longest;
  if (alike >= 0.8 && longest >= 5) return alike * 0.97;
  const x = bones(a);
  const y = bones(b);
  return x.length >= 4 && distance(x, y, 1) <= 1 ? 0.82 : 0;
}

const kmBetween = (aLat, aLng, bLat, bLng) => Math.hypot((aLat - bLat) * 110.57, (aLng - bLng) * 108.5);

export function buildIndex({ kinds, places }) {
  const vocab = new Map(); // word → place numbers
  const byKind = kinds.map(() => []);
  const areas = [];
  const add = (w, i) => {
    const list = vocab.get(w);
    if (!list) vocab.set(w, [i]);
    else if (list[list.length - 1] !== i) list.push(i);
  };
  const items = places.map(([name, lat, lng, k, alt = '', hint = ''], i) => {
    const ws = words(name);
    byKind[k].push(i);
    const every = [ws, ...alt.split(';').filter(Boolean).map(words)];
    for (const list of every) {
      list.forEach((w, n) => {
        add(w, i);
        if (n + 1 < list.length && w.length + list[n + 1].length >= 5) add(w + list[n + 1], i); // "basaveshwara nagara"
      });
      // Initials: "National Public School Rajajinagar" → nps, npsr
      for (let n = 3; n <= Math.min(list.length, 5); n++) add(list.slice(0, n).map((w) => (w.length <= 2 ? w : w[0])).join(''), i);
    }
    const item = { name, lat: lat / 1e5, lng: lng / 1e5, kind: kinds[k], hint, n: ws.length };
    if (item.kind === 'area') areas.push({ i, key: ws.join('') });
    return item;
  });
  return { items, vocab, kinds, byKind, areas, total: items.length };
}

// Every query word (or two words typed apart) against every known word.
function matchWord(index, q) {
  const hits = new Map(); // place → similarity
  let common = 0;
  for (const [v, list] of index.vocab) {
    const s = similar(q, v);
    if (!s) continue;
    if (s >= 0.95) common += list.length;
    for (const i of list) if (s > (hits.get(i) ?? 0)) hits.set(i, s);
  }
  return { hits, weight: Math.min(7, Math.max(1, Math.log(index.total / Math.max(common, 20)))) };
}

// Longest run of words that names an area, e.g. "basveshwanagar" → its centre(s).
function findArea(index, ws) {
  let best = null;
  for (let len = Math.min(4, ws.length); len >= 1; len--) {
    for (let from = 0; from + len <= ws.length; from++) {
      const key = ws.slice(from, from + len).join('');
      if (key.length < 3) continue;
      const found = [];
      let top = 0;
      for (const a of index.areas) {
        const s = similar(key, a.key);
        if (s < 0.76 || s === 0.86) continue; // 0.86 = only the beginning matches
        found.push({ ...a, s });
        top = Math.max(top, s);
      }
      if (found.length && (!best || top * len > best.top * best.len)) best = { from, len, top, places: found.filter((a) => a.s >= top - 0.02).map((a) => index.items[a.i]) };
    }
  }
  return best;
}

// near: { lat, lng } breaks ties (the other end of the trip).
// → { results: [{ name, fullName, lat, lng, kind, area, score }], unsure }
//   unsure = several places fit equally well, so show them all on the map.
export function searchPlaces(index, query, { near = null, limit = 6 } = {}) {
  const ws = words(LOCAL_NAMES[words(query).join(' ')] ?? query);
  if (!ws.length) return { results: [], unsure: false };
  const area = findArea(index, ws);
  const inArea = (t) => area && t >= area.from && t < area.from + area.len;
  const areaDistance = (p) => Math.min(...area.places.map((a) => kmBetween(a.lat, a.lng, p.lat, p.lng)));

  const terms = ws.map((w) => {
    const m = matchWord(index, w);
    const kindWord = KIND_WORDS[w] ? w : w.endsWith('s') && KIND_WORDS[w.slice(0, -1)] ? w.slice(0, -1) : null;
    if (kindWord) {
      m.weight = Math.min(m.weight, 2.5);
      m.isKind = true;
      if (!NEEDS_NAME.has(kindWord)) {
        for (const k of KIND_WORDS[kindWord]) {
          const n = index.kinds.indexOf(k);
          if (n >= 0) for (const i of index.byKind[n]) m.hits.set(i, Math.max(m.hits.get(i) ?? 0, 0.96));
        }
      }
    }
    return m;
  });
  for (let t = 0; t + 1 < ws.length; t++) {
    if (ws[t].length + ws[t + 1].length < 5) continue;
    for (const [i, s] of matchWord(index, ws[t] + ws[t + 1]).hits) {
      for (const m of [terms[t], terms[t + 1]]) if (s > (m.hits.get(i) ?? 0)) m.hits.set(i, s);
    }
  }

  // Words outside the area name decide which places are looked at; "school X" → schools near X.
  const deciding = terms.filter((_, t) => !inArea(t));
  const candidates = new Set((deciding.length ? deciding : terms).flatMap((m) => [...m.hits.keys()]));
  const total = terms.reduce((s, m) => s + m.weight, 0);
  const scored = [];
  for (const i of candidates) {
    const p = index.items[i];
    let got = 0;
    let named = 0;
    let km = null;
    terms.forEach((m, t) => {
      let s = m.hits.get(i) ?? 0;
      if (s) named++;
      if (inArea(t) && deciding.length) {
        km ??= areaDistance(p);
        s = Math.max(s * (km > 6 ? 0.6 : 1), km <= 1 ? 0.97 : Math.max(0, 0.97 - (km - 1) * 0.12));
      }
      got += s * m.weight;
    });
    const extra = Math.max(0, p.n - named) / Math.max(p.n, 1);
    let score = got / total - 0.12 * extra;
    if (p.kind === 'area' && !deciding.length) score += 0.05;
    if (p.kind === 'station' && !ws.some((w) => w === 'metro' || w === 'station')) score -= 0.06; // the place itself before its metro stop
    if (p.kind === 'building' || p.kind === 'layout') score -= 0.02;
    scored.push({ p, score, km: near ? kmBetween(near.lat, near.lng, p.lat, p.lng) : 0 });
  }
  scored.sort((a, b) => b.score - 0.002 * Math.min(b.km, 20) - (a.score - 0.002 * Math.min(a.km, 20)));

  const results = [];
  for (const { p, score } of scored) {
    if (results.length >= limit || score < 0.6 || score < scored[0].score - 0.15) break;
    if (results.some((r) => kmBetween(r.lat, r.lng, p.lat, p.lng) < (r.kind === 'area' ? 1.5 : 0.2) && (r.kind === p.kind || words(r.name)[0] === words(p.name)[0]))) continue; // same place twice
    results.push({ name: p.name, fullName: [p.name, p.hint, nearestArea(index, p)].filter((x, n, all) => x && all.indexOf(x) === n).join(', '), lat: p.lat, lng: p.lng, kind: p.kind, area: p.kind === 'area', score });
  }
  const onlyKind = deciding.length > 0 && deciding.every((m) => m.isKind);
  const close = results.filter((r) => r.score >= (results[0]?.score ?? 0) - (onlyKind ? 0.12 : 0.03));
  const unsure = close.length > 1 && !(results[0].area && !deciding.length); // an area name means the area
  return { results: unsure ? close : results.slice(0, 1), unsure };
}

export function nearestArea(index, p) {
  let best = null;
  let bestKm = 2;
  for (const a of index.areas) {
    const q = index.items[a.i];
    const km = kmBetween(q.lat, q.lng, p.lat, p.lng);
    if (km < bestKm && q !== p) {
      best = q;
      bestKm = km;
    }
  }
  return best?.name ?? '';
}
