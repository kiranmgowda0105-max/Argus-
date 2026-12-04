// DEV ONLY: fake GPS movement for testing Ride Mode on a laptop (shown only under `npm run dev`).
// Moves a pretend phone along the chosen route; you can pause it (long stop), push it off the route
// (deviation) or jump to the destination. The trip screen uses this position instead of real GPS,
// so pings, "Are you OK?" checks and the public tracking page all behave as on a real ride.
import { useEffect, useRef, useState } from 'react';
import { pointAlong, lineLengthKm } from '../lib/tripMonitor.js';

const KM_PER_DEG_LAT = 110.574;
const SPEEDS = [
  { kmh: 5, label: 'Walk 5 km/h' },
  { kmh: 25, label: 'Auto 25 km/h' },
  { kmh: 120, label: 'Fast ×' },
];

// Position `km` along the route, moved `offsetKm` sideways (to the left of the direction of travel).
function positionAt(route, km, offsetKm) {
  const { coord } = pointAlong(route, km);
  if (!offsetKm) return { lng: coord[0], lat: coord[1] };
  const ahead = pointAlong(route, km + 0.05).coord;
  const behind = pointAlong(route, Math.max(0, km - 0.05)).coord;
  const kx = 111.32 * Math.cos((coord[1] * Math.PI) / 180);
  const dx = (ahead[0] - behind[0]) * kx;
  const dy = (ahead[1] - behind[1]) * KM_PER_DEG_LAT;
  const len = Math.hypot(dx, dy) || 1;
  // left normal = (-dy, dx)
  return { lng: coord[0] + ((-dy / len) * offsetKm) / kx, lat: coord[1] + ((dx / len) * offsetKm) / KM_PER_DEG_LAT };
}

export function useRideSimulator(route) {
  const [enabled, setEnabled] = useState(false);
  const [km, setKm] = useState(0);
  const [speed, setSpeed] = useState(25);
  const [paused, setPaused] = useState(true);
  const [offsetKm, setOffsetKm] = useState(0);
  const total = route?.length > 1 ? lineLengthKm(route) : 0;
  const totalRef = useRef(total);
  totalRef.current = total;

  useEffect(() => {
    if (!enabled || paused) return;
    const id = setInterval(() => setKm((k) => Math.min(totalRef.current, k + speed / 3600)), 1000);
    return () => clearInterval(id);
  }, [enabled, paused, speed]);

  const position = enabled && total ? { ...positionAt(route, km, offsetKm), accuracy: 10, ts: Date.now() } : null;
  return { enabled, setEnabled, km, setKm, total, speed, setSpeed, paused, setPaused, offsetKm, setOffsetKm, position };
}

export default function RideSimulatorPanel({ sim, onPingNow }) {
  const [stoppedAt, setStoppedAt] = useState(null);
  useEffect(() => {
    setStoppedAt(sim.paused ? Date.now() : null);
  }, [sim.paused]);
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);

  if (!sim.enabled) {
    return (
      <button type="button" onClick={() => sim.setEnabled(true)} className="h-11 w-full rounded-xl border-2 border-dashed border-fuchsia-400 text-sm font-semibold text-fuchsia-800">
        🧪 Simulate movement (dev only)
      </button>
    );
  }
  const btn = 'h-11 rounded-lg border text-sm font-semibold';
  const stoppedSec = stoppedAt ? Math.round((Date.now() - stoppedAt) / 1000) : 0;
  return (
    <div className="space-y-2 rounded-xl border-2 border-dashed border-fuchsia-400 bg-fuchsia-50 p-3 text-fuchsia-950">
      <div className="flex items-center justify-between">
        <p className="font-bold">🧪 Simulated GPS</p>
        <button type="button" onClick={() => sim.setEnabled(false)} className="text-sm underline">Use real GPS</button>
      </div>
      <p className="text-sm">
        {sim.km.toFixed(2)} / {sim.total.toFixed(2)} km along the route
        {sim.offsetKm ? ` · ${Math.round(sim.offsetKm * 1000)} m off route` : ' · on route'}
        {sim.paused ? ` · stopped ${Math.floor(stoppedSec / 60)}:${String(stoppedSec % 60).padStart(2, '0')}` : ' · moving'}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => sim.setPaused((p) => !p)} className={`${btn} border-fuchsia-600 bg-white`}>
          {sim.paused ? '▶ Move' : '⏸ Stop here'}
        </button>
        <button type="button" onClick={() => sim.setOffsetKm((o) => (o ? 0 : 0.5))} className={`${btn} border-fuchsia-600 bg-white`}>
          {sim.offsetKm ? '↩ Back on route' : '↪ Go 500 m off route'}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {SPEEDS.map((s) => (
          <button key={s.kmh} type="button" onClick={() => sim.setSpeed(s.kmh)} className={`${btn} ${sim.speed === s.kmh ? 'border-fuchsia-700 bg-fuchsia-200' : 'border-fuchsia-300 bg-white'}`}>
            {s.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={() => sim.setKm(0)} className={`${btn} border-fuchsia-300 bg-white`}>⏮ Start</button>
        <button type="button" onClick={() => sim.setKm(Math.max(0, sim.total - 0.05))} className={`${btn} border-fuchsia-300 bg-white`}>⏭ Destination</button>
        <button type="button" onClick={onPingNow} className={`${btn} border-fuchsia-300 bg-white`}>📡 Ping now</button>
      </div>
      <p className="text-xs">
        Off route: “Are you OK?” after 2 pings (about 20–40 s, or tap Ping now twice, 5 s apart). Long stop: stop for 5 real minutes away from the destination.
        No answer for 2 minutes → contacts alerted.
      </p>
    </div>
  );
}
