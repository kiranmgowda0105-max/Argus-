// Small geography helpers shared by the browser and the api/ functions.

export const BENGALURU_CENTER = [12.9716, 77.5946]; // [lat, lng]

// Straight-line distance between two {lat, lng} points, in km.
export function haversineKm(a, b) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// GeoJSON uses [lng, lat]; Leaflet uses [lat, lng].
export const toLatLng = ([lng, lat]) => [lat, lng];

export function formatKm(km) {
  return `${km.toFixed(1)} km`;
}

export function formatMin(min) {
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
