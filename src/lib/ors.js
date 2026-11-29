// Browser side of routing: calls our own /api/routes, which calls OpenRouteService.
// The ORS key never reaches the browser.

export async function fetchRoutes(start, end, profile) {
  const res = await fetch('/api/routes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      start: { lat: start.lat, lng: start.lng },
      end: { lat: end.lat, lng: end.lng },
      profile,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Route search failed (${res.status})`);
  return data; // { routes: [{ id, distanceKm, durationMin, coordinates, detour }], note }
}
