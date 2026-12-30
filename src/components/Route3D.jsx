// Full-screen 3D view of the chosen route: starts with the start at the bottom and the destination ahead,
// can be turned and tilted, and can follow the road from start to destination.
// MapLibre is big, so this file is loaded only when the user opens it (see Home.jsx).
import { useEffect, useRef, useState } from 'react';
import { Map as GlMap, Marker, NavigationControl, LngLatBounds } from 'maplibre-gl';
import { Pause, Play, Route as RouteIcon, X } from 'lucide-react';
import { STYLE, addLine, dot } from './map3d.js';
import { ROUTE_COLORS } from './MapView.jsx';
import { SampleBadge } from './Badges.jsx';
import { Button, Fine, Notice } from './ui.jsx';
import { CATEGORY_COLORS, CATEGORY_LABELS, SCORE_DISCLAIMER, STRETCH } from '../lib/config.js';
import { formatKm, formatMin, haversineKm } from '../lib/geo.js';
import { displayBand } from '../lib/scoring.js';
import { bearingTo, routePath, turnTowards } from '../lib/routeCamera.js';

const NEAR_KM = 0.06; // a report this close to the road is announced on the way
const LOOK_AHEAD_KM = 0.12;

export default function Route3D({ routes, selectedId, reports, onClose }) {
  const box = useRef(null);
  const view = useRef(null); // { map, me, path, km, bearing } once the map is ready
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // km from the start, rounded to 0.1
  const [near, setNear] = useState(null); // report next to the road right now
  // The route as it was when the view opened; later score updates must not rebuild the map.
  const [trip] = useState(() => {
    const index = routes.findIndex((r) => r.id === selectedId);
    return { index, route: routes[index], routes, reports, path: routePath(routes[index].coordinates) };
  });
  const { route, index, path } = trip;
  const band = displayBand(route.safety);

  function showWhole(animate = true) {
    const { map } = view.current;
    const c = route.coordinates;
    const bounds = c.reduce((b, p) => b.extend(p), new LngLatBounds(c[0], c[0]));
    map.fitBounds(bounds, { bearing: bearingTo(c[0], c[c.length - 1]), pitch: 45, padding: { top: 70, bottom: 50, left: 45, right: 45 }, duration: animate ? 1200 : 0 });
  }

  useEffect(() => {
    let map;
    try {
      map = new GlMap({ container: box.current, style: STYLE, center: route.coordinates[0], zoom: 13, maxPitch: 70, attributionControl: { compact: true } });
    } catch {
      setFailed(true); // no WebGL on this device
      return undefined;
    }
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    let loaded = false;
    const slow = setTimeout(() => !loaded && setFailed(true), 20000);
    map.on('load', () => {
      loaded = true;
      clearTimeout(slow);
      setFailed(false);
      const add = (id, coordinates, color, width, opacity = 1) => addLine(map, id, coordinates, { 'line-color': color, 'line-width': width, 'line-opacity': opacity });
      trip.routes.forEach((r, i) => r !== route && add(`other-${i}`, r.coordinates, ROUTE_COLORS[i % ROUTE_COLORS.length], 5, 0.45));
      add('chosen-edge', route.coordinates, '#ffffff', 12);
      add('chosen', route.coordinates, ROUTE_COLORS[index % ROUTE_COLORS.length], 8);
      (route.safety.stretches ?? []).forEach((s, i) => add(`risk-${i}`, s.coordinates, STRETCH.colors[s.level], 10));
      trip.reports.forEach((r) => new Marker({ element: dot(CATEGORY_COLORS[r.category] ?? '#b42318', 16) }).setLngLat([r.lng, r.lat]).addTo(map));
      const ends = [route.coordinates[0], route.coordinates[route.coordinates.length - 1]];
      new Marker({ element: dot('#1f7a4d', 24) }).setLngLat(ends[0]).addTo(map);
      new Marker({ element: dot('#b42318', 24) }).setLngLat(ends[1]).addTo(map);
      const me = new Marker({ element: dot('#10212b', 22) }).setLngLat(ends[0]).addTo(map);
      view.current = { map, me, km: 0, bearing: null };
      showWhole(false);
      setReady(true);
    });
    // Touching the map stops the ride, so the user can look around.
    const stop = (e) => e.originalEvent && setPlaying(false);
    for (const type of ['dragstart', 'rotatestart', 'zoomstart', 'pitchstart']) map.on(type, stop);
    return () => {
      clearTimeout(slow);
      view.current = null;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const v = view.current;
    if (v.km >= path.totalKm) {
      v.km = 0;
      v.bearing = null;
    }
    const seconds = Math.min(60, Math.max(15, path.totalKm * 6)); // whole route, start to destination
    let frame;
    let last = null;
    let intro = 0; // fly down to the road first
    const heading = () => bearingTo(path.at(Math.min(v.km, path.totalKm - 0.01)), path.at(v.km + LOOK_AHEAD_KM));
    const camera = () => ({ center: path.at(v.km), bearing: v.bearing, zoom: 16.3, pitch: 60 });
    v.bearing = heading();
    v.me.setLngLat(path.at(v.km));
    v.map.easeTo({ ...camera(), duration: 1500 });
    const step = (now) => {
      const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      intro += dt;
      if (intro > 1.55) {
        v.km = Math.min(path.totalKm, v.km + (path.totalKm / seconds) * dt);
        const p = path.at(v.km);
        if (path.totalKm - v.km > 0.02) v.bearing = turnTowards(v.bearing, heading(), Math.min(1, dt * 2.5));
        v.me.setLngLat(p);
        v.map.jumpTo(camera());
        setProgress(Math.round(v.km * 10) / 10);
        const here = { lng: p[0], lat: p[1] };
        setNear(trip.reports.map((r) => ({ r, d: haversineKm(here, r) })).filter((x) => x.d <= NEAR_KM).sort((a, b) => a.d - b.d)[0]?.r ?? null);
        if (v.km >= path.totalKm) return setPlaying(false);
      }
      frame = requestAnimationFrame(step);
      return undefined;
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      if (view.current) v.map.stop(); // not when the view was closed: the map is gone
    };
  }, [playing, path, trip]);

  useEffect(() => {
    const key = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);

  const arrived = progress > 0 && !playing && progress >= Math.round(path.totalKm * 10) / 10;
  return (
    <div className="fixed inset-0 z-[2000] flex flex-col bg-mist" role="dialog" aria-modal="true" aria-labelledby="route3d-title">
      <div className="flex shrink-0 items-center gap-3 border-b border-line bg-white py-2 pl-4 pr-2">
        <div className="min-w-0 flex-1">
          <h2 id="route3d-title" className="display text-xl">Route {index + 1}</h2>
          <p className="num text-sm text-ink/65">
            {formatMin(route.durationMin)}, {formatKm(route.distanceKm)}
          </p>
        </div>
        <span className="signage text-[2rem]" style={{ color: band.hex }} aria-label={`Safety score ${Math.round(route.safety.score)}, ${band.label}`}>
          {Math.round(route.safety.score)}
        </span>
        <button type="button" autoFocus onClick={onClose} aria-label="Close 3D view" className="flex size-12 items-center justify-center rounded-md">
          <X aria-hidden="true" className="size-6" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div ref={box} className="h-full w-full" />
        {!ready && !failed && <p role="status" className="absolute inset-x-0 top-1/2 text-center font-semibold text-ink/70">Loading the 3D map…</p>}
        {failed && !ready && (
          <div className="absolute inset-x-4 top-4">
            <Notice tone="error">The 3D map could not load on this phone or connection. The normal map still works.</Notice>
          </div>
        )}
        {!near && trip.reports.some((r) => r.is_sample) && (
          <div className="absolute left-3 top-3">
            <SampleBadge>Includes sample data</SampleBadge>
          </div>
        )}
        {near && (
          <p role="status" className="absolute left-3 top-3 max-w-[70%] rounded-md bg-white px-3 py-2 text-sm font-semibold shadow-[var(--shadow-float)]">
            <span className="mr-2 inline-block size-3 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[near.category] }} aria-hidden="true" />
            Reported here: {CATEGORY_LABELS[near.category]}
            {near.is_sample && <SampleBadge className="ml-2" />}
          </p>
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t border-line bg-white px-4 pt-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
        <p className="num text-center text-sm text-ink/70">
          {progress > 0 ? `${formatKm(progress)} of ${formatKm(path.totalKm)}` : 'Turn the map with two fingers, or by dragging with the right mouse button.'}
        </p>
        <div className="flex gap-2">
          <Button block size="lg" disabled={!ready} icon={playing ? Pause : Play} onClick={() => setPlaying((p) => !p)}>
            {playing ? 'Pause' : arrived ? 'Watch again' : progress > 0 ? 'Continue' : 'Follow the route'}
          </Button>
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              setPlaying(false);
              setNear(null);
              setTimeout(() => view.current && showWhole(), 50); // after the ride's camera has stopped
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-md border border-ink/20 px-3 text-sm font-semibold hover:border-ink/45 disabled:opacity-60"
          >
            <RouteIcon aria-hidden="true" className="size-5" />
            Whole route
          </button>
        </div>
        <Fine className="text-center">{SCORE_DISCLAIMER}</Fine>
      </div>
    </div>
  );
}
