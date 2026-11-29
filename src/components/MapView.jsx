import { useEffect } from 'react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import { BENGALURU_CENTER, toLatLng } from '../lib/geo.js';

// Route colours. Green / amber / red are kept for safety score bands (Phase 2).
export const ROUTE_COLORS = ['#2563eb', '#7c3aed', '#0891b2'];

// Zooms the map to show the routes (or the chosen places) whenever they change.
function FitBounds({ routes, from, to }) {
  const map = useMap();
  useEffect(() => {
    const points = routes.flatMap((r) => r.coordinates.map(toLatLng));
    if (from) points.push([from.lat, from.lng]);
    if (to) points.push([to.lat, to.lng]);
    if (points.length === 1) map.setView(points[0], 15);
    else if (points.length > 1) map.fitBounds(points, { padding: [30, 30] });
  }, [map, routes, from, to]);
  return null;
}

export default function MapView({ routes = [], selectedId, onSelect, from, to }) {
  // Draw the selected route last so it sits on top.
  const ordered = [...routes].sort((a, b) => (a.id === selectedId) - (b.id === selectedId));
  return (
    <MapContainer center={BENGALURU_CENTER} zoom={12} className="h-full w-full" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {ordered.map((r) => {
        const idx = routes.indexOf(r);
        const selected = r.id === selectedId;
        return (
          <Polyline
            key={r.id}
            positions={r.coordinates.map(toLatLng)}
            pathOptions={{ color: ROUTE_COLORS[idx % ROUTE_COLORS.length], weight: selected ? 7 : 4, opacity: selected ? 0.95 : 0.55 }}
            eventHandlers={{ click: () => onSelect?.(r.id) }}
          />
        );
      })}
      {from && (
        <CircleMarker center={[from.lat, from.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#16a34a', fillOpacity: 1 }}>
          <Tooltip>From: {from.name}</Tooltip>
        </CircleMarker>
      )}
      {to && (
        <CircleMarker center={[to.lat, to.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#dc2626', fillOpacity: 1 }}>
          <Tooltip>To: {to.name}</Tooltip>
        </CircleMarker>
      )}
      <FitBounds routes={routes} from={from} to={to} />
    </MapContainer>
  );
}
