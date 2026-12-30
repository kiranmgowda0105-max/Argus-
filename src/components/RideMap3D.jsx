// 3D version of the live ride map: drawn over the normal map once it has loaded, and follows the person
// with the road ahead pointing up. Any problem calls onFail, and the normal map underneath is used.
import { useEffect, useRef, useState } from 'react';
import { Map as GlMap, Marker, NavigationControl, LngLatBounds } from 'maplibre-gl';
import { LocateFixed } from 'lucide-react';
import { STYLE, addLine, dot } from './map3d.js';
import { bearingTo, routePath, turnTowards } from '../lib/routeCamera.js';

const LOAD_TIMEOUT_MS = 20000;
const FAR_KM = 1; // further from the route than this: show the person and the whole route
const NEAR_KM = 0.15; // this close to the route, the map points along it

export default function RideMap3D({ route, alternatives, me, dest, onFail }) {
  const box = useRef(null);
  const view = useRef(null); // { map, marker, path, bearing } once loaded
  const [ready, setReady] = useState(false);
  const [following, setFollowing] = useState(true);

  useEffect(() => {
    let map;
    let loaded = false;
    try {
      map = new GlMap({ container: box.current, style: STYLE, center: route[0], zoom: 13, maxPitch: 70, attributionControl: { compact: true } });
    } catch {
      onFail(); // no WebGL on this phone
      return undefined;
    }
    const slow = setTimeout(() => !loaded && onFail(), LOAD_TIMEOUT_MS);
    map.on('webglcontextlost', () => onFail()); // the phone ran short of memory
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right');
    map.on('load', () => {
      loaded = true;
      clearTimeout(slow);
      alternatives.forEach((r, i) => r.length > 1 && addLine(map, `other-${i}`, r, { 'line-color': '#64748b', 'line-width': 5, 'line-opacity': 0.5 }));
      addLine(map, 'ride-edge', route, { 'line-color': '#ffffff', 'line-width': 13 });
      addLine(map, 'ride', route, { 'line-color': '#0e6b73', 'line-width': 9 });
      new Marker({ element: dot('#dc2626', 24) }).setLngLat([dest.lng, dest.lat]).addTo(map);
      map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); // stays behind its (i) button
      view.current = { map, marker: null, path: routePath(route), bearing: bearingTo(route[0], route[route.length - 1]) };
      setReady(true);
    });
    const look = (e) => e.originalEvent && setFollowing(false); // the user moves the map: stop following
    for (const type of ['dragstart', 'rotatestart', 'zoomstart', 'pitchstart']) map.on(type, look);
    return () => {
      clearTimeout(slow);
      view.current = null;
      map.remove();
    };
    // Built once per ride: the route does not change during a ride.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lat = me?.lat;
  const lng = me?.lng;
  const placed = useRef(false);
  useEffect(() => {
    const v = view.current;
    if (!ready || !v) return;
    const p = Number.isFinite(lat) && Number.isFinite(lng) ? [lng, lat] : null;
    if (p) {
      if (!v.marker) v.marker = new Marker({ element: dot('#2563eb', 24) }).setLngLat(p).addTo(v.map);
      v.marker.setLngLat(p);
    }
    if (!following) return;
    const near = p && v.path.nearest(p);
    const duration = placed.current ? 1000 : 0;
    placed.current = true;
    if (!p || near.offKm > FAR_KM) {
      const bounds = route.reduce((b, c) => b.extend(c), new LngLatBounds(route[0], route[0]));
      if (p) bounds.extend(p);
      v.map.fitBounds(bounds, { bearing: bearingTo(route[0], route[route.length - 1]), pitch: 40, padding: { top: 60, bottom: 40, left: 40, right: 60 }, duration });
      return;
    }
    if (near.offKm <= NEAR_KM && near.km < v.path.totalKm - 0.02) {
      const ahead = bearingTo(v.path.at(near.km), v.path.at(near.km + 0.12));
      v.bearing = turnTowards(v.bearing, ahead, 1);
    }
    v.map.easeTo({ center: p, bearing: v.bearing, zoom: 16.2, pitch: 58, duration });
  }, [ready, following, lat, lng, route]);

  return (
    <div className={`ride-3d absolute inset-0 z-[1000] ${ready ? '' : 'pointer-events-none invisible'}`}>
      <div ref={box} className="h-full w-full" />
      {ready && !following && (
        <button
          type="button"
          onClick={() => setFollowing(true)}
          className="absolute bottom-7 left-1/2 inline-flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-md border border-ink/20 bg-white px-3.5 text-sm font-semibold text-ink shadow-[var(--shadow-float)]"
        >
          <LocateFixed aria-hidden="true" className="size-4 text-brand-700" />
          Follow me again
        </button>
      )}
    </div>
  );
}
