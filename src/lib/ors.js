// Browser side of routing: calls our own /api/routes, which calls OpenRouteService.
// The ORS key never reaches the browser.
import { apiFetch } from './supabase.js';

// One route that keeps clear of these [lng, lat] spots. → route or null if there is no way around them.
export async function fetchRouteAround(start, end, profile, avoid) {
  const { routes } = await apiFetch('/api/routes', { start: { lat: start.lat, lng: start.lng }, end: { lat: end.lat, lng: end.lng }, profile, avoid });
  return routes[0] ? { ...routes[0], id: 'around', around: true } : null;
}

export function fetchRoutes(start, end, profile) {
  // → { routes: [{ id, distanceKm, durationMin, coordinates, detour }], note }
  return apiFetch('/api/routes', {
    start: { lat: start.lat, lng: start.lng },
    end: { lat: end.lat, lng: end.lng },
    profile,
  });
}
