// Browser side of routing: calls our own /api/routes, which calls OpenRouteService
// (and TomTom for traffic times when driving).
// The keys never reach the browser.
import { apiFetch } from './supabase.js';

// departAt: '' = now, or a datetime-local value (the phone's own time zone) → ISO time for the server.
const iso = (departAt) => {
  const d = departAt ? new Date(departAt) : null;
  return d && !Number.isNaN(d.getTime()) ? { departAt: d.toISOString() } : {};
};

// One route that keeps clear of these [lng, lat] spots. → route or null if there is no way around them.
export async function fetchRouteAround(start, end, profile, avoid, departAt) {
  const { routes, trafficUsed } = await apiFetch('/api/routes', { start: { lat: start.lat, lng: start.lng }, end: { lat: end.lat, lng: end.lng }, profile, avoid, ...iso(departAt) });
  return routes[0] ? { ...routes[0], id: 'around', around: true, trafficUsed } : null;
}

export function fetchRoutes(start, end, profile, departAt) {
  // → { routes: [{ id, distanceKm, durationMin, baseMin, delayMin, coordinates, detour }], note, trafficUsed, trafficAvailable, departAt }
  return apiFetch('/api/routes', {
    start: { lat: start.lat, lng: start.lng },
    end: { lat: end.lat, lng: end.lng },
    profile,
    ...iso(departAt),
  });
}
