// Moving along a route line for the 3D view. Coordinates are [lng, lat].
import { haversineKm } from './geo.js';

const RAD = Math.PI / 180;
const xy = (p) => ({ lng: p[0], lat: p[1] });

// Direction from a to b in degrees: 0 = north, 90 = east.
export function bearingTo(a, b) {
  const dLng = (b[0] - a[0]) * RAD;
  const y = Math.sin(dLng) * Math.cos(b[1] * RAD);
  const x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos(dLng);
  return (Math.atan2(y, x) / RAD + 360) % 360;
}

// Turns from one direction towards another the short way round. share 0–1.
export const turnTowards = (from, to, share) => from + (((to - from + 540) % 360) - 180) * share;

// → { totalKm, at(km) → [lng, lat], nearest([lng, lat]) → { km, offKm } }; km before the start or past the end stays on the line.
export function routePath(coordinates) {
  const km = [0];
  for (let i = 1; i < coordinates.length; i++) km.push(km[i - 1] + haversineKm(xy(coordinates[i - 1]), xy(coordinates[i])));
  const totalKm = km[km.length - 1];
  return {
    totalKm,
    // The point of the route closest to p: how far along it is, and how far p is from it.
    nearest(p) {
      const kx = 111.32 * Math.cos(p[1] * RAD);
      const ky = 110.574;
      let best = { km: 0, offKm: Infinity };
      for (let i = 1; i < coordinates.length; i++) {
        const ax = (coordinates[i - 1][0] - p[0]) * kx;
        const ay = (coordinates[i - 1][1] - p[1]) * ky;
        const dx = (coordinates[i][0] - coordinates[i - 1][0]) * kx;
        const dy = (coordinates[i][1] - coordinates[i - 1][1]) * ky;
        const len2 = dx * dx + dy * dy;
        const f = len2 ? Math.min(1, Math.max(0, -(ax * dx + ay * dy) / len2)) : 0;
        const offKm = Math.hypot(ax + f * dx, ay + f * dy);
        if (offKm < best.offKm) best = { km: km[i - 1] + f * (km[i] - km[i - 1]), offKm };
      }
      return best;
    },
    at(d) {
      if (d <= 0) return coordinates[0];
      if (d >= totalKm) return coordinates[coordinates.length - 1];
      let lo = 0;
      let hi = km.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (km[mid] <= d) lo = mid;
        else hi = mid;
      }
      const f = (d - km[lo]) / (km[hi] - km[lo] || 1);
      return coordinates[lo].map((v, i) => v + (coordinates[hi][i] - v) * f);
    },
  };
}
