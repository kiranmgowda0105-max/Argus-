// Traffic times in the browser. The server marks each answer with trafficUsed; every route also has
// baseMin (time without traffic) and delayMin.

// The same roads = the same route, whatever its number is.
export const shapeKey = (route) => route.coordinates.map((c) => `${c[0]},${c[1]}`).join(';');

const plainTime = (r) => ({ ...r, durationMin: r.baseMin ?? r.durationMin, delayMin: 0, estimated: false });

// A route TomTom could not time (about 1 in 25 near Nagarbhavi: it does not know the road as drivable) gets the same
// slowdown as the timed routes of this trip. Measured: usually within 8% of the real traffic time, 9 in 10 within 22%.
export function estimateTraffic(route, timed) {
  const base = route.baseMin ?? route.durationMin;
  const mean = (f) => timed.reduce((sum, r) => sum + f(r), 0) / timed.length;
  const durationMin = base * mean((r) => r.durationMin / r.baseMin);
  return { ...route, baseMin: base, durationMin, delayMin: durationMin * mean((r) => r.delayMin / r.durationMin), estimated: true };
}

// The normal routes with their times without traffic, numbered by time again.
export const withoutTraffic = (routes) =>
  routes.map(plainTime).sort((a, b) => a.durationMin - b.durationMin).map((r, i) => ({ ...r, id: `r${i + 1}` }));

// Adds the route around problems if it is worth showing. Without a traffic time of its own it gets an estimate.
// If only that route has traffic, all go back to plain times, so different kinds are never compared.
export function withAround(routes, trafficUsed, extraRoute, worthShowing) {
  if (!extraRoute) return { routes, trafficUsed };
  const timed = routes.filter((r) => !r.estimated);
  const around = trafficUsed && !extraRoute.trafficUsed && timed.length ? { ...estimateTraffic(extraRoute, timed), trafficUsed: true } : extraRoute;
  const same = Boolean(around.trafficUsed) === Boolean(trafficUsed);
  const main = same ? routes : withoutTraffic(routes);
  const extra = same ? around : plainTime(around);
  if (!worthShowing(extra, main)) return { routes, trafficUsed };
  return { routes: [...main, extra], trafficUsed: same && Boolean(trafficUsed) };
}

// departAt: what the server used (null = now). Walking has no traffic, so no label.
export function trafficLabel({ profile, trafficUsed, departAt }) {
  if (profile !== 'driving-car') return null;
  if (!trafficUsed) return 'Without traffic';
  return departAt ? 'Expected traffic' : 'Includes traffic';
}

export const routeTrafficLabel = (route, label) => (label && route.estimated ? 'Estimated traffic' : label);
