// What the planner's map uses to find a typed place. First our own place index on the phone (fast,
// forgives spelling, and the typed text stays on the phone), then Nominatim for roads, house
// addresses and anything the index does not have.
import { geocode } from './nominatim.js';
import { buildIndex, searchPlaces } from './placeSearch.js';

const SURE = 0.8;
const ROAD = /\b(road|rd|street|cross|main|lane)\b|\d+(st|nd|rd|th)\b/i;

let indexPromise = null;
// Downloaded once, when the user first opens the map picker (≈0.7 MB), then kept by the browser.
export function loadPlaceIndex() {
  indexPromise ??= fetch('/places-index.json')
    .then((res) => {
      if (!res.ok) throw new Error(`places-index ${res.status}`);
      return res.json();
    })
    .then(buildIndex);
  indexPromise.catch(() => (indexPromise = null)); // no internet: try again next time
  return indexPromise;
}

// → { places: [{ name, fullName, lat, lng, area }], unsure }. unsure = show them all, the user taps one.
export async function findPlace(query, { near } = {}) {
  let local = { results: [], unsure: false };
  try {
    local = searchPlaces(await loadPlaceIndex(), query, { near });
  } catch {
    /* index not available: Nominatim still works */
  }
  const best = local.results[0]?.score ?? 0;
  if (best >= (ROAD.test(query) ? 0.97 : SURE)) return { places: local.results, unsure: local.unsure };
  try {
    const [place] = await geocode(query);
    if (place) return { places: [place], unsure: false };
  } catch (err) {
    if (!local.results.length) throw err;
  }
  return { places: local.results, unsure: local.unsure };
}
