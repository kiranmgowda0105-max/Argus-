// Browser side of routing: calls our own /api/routes, which calls OpenRouteService.
// The ORS key never reaches the browser.
import { apiFetch } from './supabase.js';

export function fetchRoutes(start, end, profile) {
  // → { routes: [{ id, distanceKm, durationMin, coordinates, detour }], note }
  return apiFetch('/api/routes', {
    start: { lat: start.lat, lng: start.lng },
    end: { lat: end.lat, lng: end.lng },
    profile,
  });
}
