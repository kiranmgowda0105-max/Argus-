// Map for Ride Mode (trip screen, driver screen, public tracking page):
// chosen route bold, other suggested routes dashed, the person's live position and the destination.
import { useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Circle, Tooltip, useMap } from 'react-leaflet';
import { BENGALURU_CENTER, toLatLng } from '../lib/geo.js';

function Fit({ route, me, follow }) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !route?.length) return;
    const pts = route.map(toLatLng);
    if (me) pts.push([me.lat, me.lng]);
    map.fitBounds(pts, { padding: [30, 30] });
    fitted.current = true;
  }, [map, route, me]);
  useEffect(() => {
    if (follow && me) map.panTo([me.lat, me.lng], { animate: true });
  }, [map, follow, me]);
  return null;
}

export default function RideMap({ route, alternatives = [], me, dest, follow = false, thick = false, className = 'h-full w-full' }) {
  return (
    <MapContainer center={me ? [me.lat, me.lng] : BENGALURU_CENTER} zoom={14} className={className} scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {alternatives.map((r, i) => (
        <Polyline key={i} positions={r.map(toLatLng)} pathOptions={{ color: '#64748b', weight: 4, opacity: 0.5, dashArray: '6 8' }} />
      ))}
      {route?.length > 1 && (
        <>
          <Polyline positions={route.map(toLatLng)} pathOptions={{ color: '#ffffff', weight: thick ? 14 : 10, opacity: 0.9 }} />
          <Polyline positions={route.map(toLatLng)} pathOptions={{ color: '#4338ca', weight: thick ? 9 : 6, opacity: 0.95 }} />
        </>
      )}
      {dest && (
        <CircleMarker center={[dest.lat, dest.lng]} radius={10} pathOptions={{ color: '#fff', weight: 3, fillColor: '#dc2626', fillOpacity: 1 }}>
          <Tooltip>Destination</Tooltip>
        </CircleMarker>
      )}
      {me && (
        <>
          {me.accuracy > 20 && <Circle center={[me.lat, me.lng]} radius={Math.min(me.accuracy, 500)} pathOptions={{ color: '#2563eb', weight: 1, fillOpacity: 0.1 }} />}
          <CircleMarker center={[me.lat, me.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }}>
            <Tooltip>Current location</Tooltip>
          </CircleMarker>
        </>
      )}
      <Fit route={route} me={me} follow={follow} />
    </MapContainer>
  );
}
