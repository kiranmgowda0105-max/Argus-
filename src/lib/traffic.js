// Traffic times in the browser. The server marks each answer with trafficUsed; every route also has
// baseMin (time without traffic) and delayMin.

// The same roads = the same route, whatever its number is.
export const shapeKey = (route) => route.coordinates.map((c) => `${c[0]},${c[1]}`).join(';');

const plainTime = (r) => ({ ...r, durationMin: r.baseMin ?? r.durationMin, delayMin: 0 });

// The normal routes with their times without traffic, numbered by time again.
export const withoutTraffic = (routes) =>
  routes.map(plainTime).sort((a, b) => a.durationMin - b.durationMin).map((r, i) => ({ ...r, id: `r${i + 1}` }));

// Adds the route around problems if it is worth showing. If only one side has traffic times,
// all routes go back to the times without traffic, so different kinds are never compared.
export function withAround(routes, trafficUsed, around, worthShowing) {
  if (!around) return { routes, trafficUsed };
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
