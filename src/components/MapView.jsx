import { useEffect } from 'react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Pane, Tooltip, Popup, useMap } from 'react-leaflet';
import { Link } from 'react-router-dom';
import { BENGALURU_CENTER, toLatLng } from '../lib/geo.js';
import { CATEGORY_COLORS, CATEGORY_LABELS, STRETCH } from '../lib/config.js';
import { timeAgo } from '../lib/format.js';
import HeatLayer from './HeatLayer.jsx';
import { SampleBadge } from './Badges.jsx';

// Route colours. Green / amber / red are kept for safety score bands (Phase 2).
export const ROUTE_COLORS = ['#0e7c86', '#3d5fc4', '#8a4bb5', '#7a4a1e'];

// Zooms the map to show the routes (or the chosen places) whenever they change.
function FitBounds({ routes, from, to }) {
  const map = useMap();
  // By position, not by object: when only the address label arrives, the map must not jump again.
  const ends = [from, to].map((p) => (p ? `${p.lat},${p.lng}` : '')).join('|');
  const shapes = routes.map((r) => `${r.id}:${r.coordinates.length}:${r.distanceKm}`).join('|');
  useEffect(() => {
    const points = routes.flatMap((r) => r.coordinates.map(toLatLng));
    if (from) points.push([from.lat, from.lng]);
    if (to) points.push([to.lat, to.lng]);
    if (points.length === 1) map.setView(points[0], 15);
    else if (points.length > 1) map.fitBounds(points, { padding: [30, 30] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, shapes, ends]);
  return null;
}

export default function MapView({ routes = [], selectedId, onSelect, from, to, reports = [], stations = [], heatPoints = [] }) {
  // Draw the selected route last so it sits on top.
  const ordered = [...routes].sort((a, b) => (a.id === selectedId) - (b.id === selectedId));
  return (
    <MapContainer center={BENGALURU_CENTER} zoom={12} className="h-full w-full" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {stations.map((s, i) => (
        <CircleMarker key={`ps-${i}`} center={[s.lat, s.lng]} radius={5} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#2a4fa8', fillOpacity: 0.9 }}>
          <Tooltip>{s.name} (police station, OpenStreetMap)</Tooltip>
        </CircleMarker>
      ))}
      <HeatLayer points={heatPoints} />
      {/* Own layer above the routes (400), so report dots stay visible and tappable. */}
      <Pane name="reports" style={{ zIndex: 450 }}>
        {reports.map((r) => (
          <CircleMarker key={r.id} center={[r.lat, r.lng]} radius={6} pathOptions={{ color: '#fff', weight: 2, fillColor: CATEGORY_COLORS[r.category] ?? '#b42318', fillOpacity: 0.95 }}>
            <Popup>
              <p className="m-0 font-semibold">{CATEGORY_LABELS[r.category]}</p>
              <p className="m-0 text-xs text-ink/60">
                {timeAgo(r.created_at)}, {r.confirm_count} confirmation{r.confirm_count === 1 ? '' : 's'}
              </p>
              {r.is_sample && <SampleBadge className="mt-1" />}
              <Link to={`/reports/${r.id}`} className="mt-1.5 block font-semibold">
                View report
              </Link>
            </Popup>
          </CircleMarker>
        ))}
      </Pane>
      {ordered.map((r) => {
        const idx = routes.indexOf(r);
        const selected = r.id === selectedId;
        return (
          <Polyline
            key={r.id}
            positions={r.coordinates.map(toLatLng)}
            pathOptions={{ color: ROUTE_COLORS[idx % ROUTE_COLORS.length], weight: selected ? 7 : 4, opacity: selected ? 0.95 : 0.5 }}
            eventHandlers={{ click: () => onSelect?.(r.id) }}
          />
        );
      })}
      {/* Risky parts of the selected route. The key changes with the route and time, so they stay on top of it.
          Thick with round ends: on a zoomed-out long route they must still show around the report dots. */}
      {(routes.find((r) => r.id === selectedId)?.safety?.stretches ?? []).map((s, i) => (
        <Polyline
          key={`${selectedId}-${i}-${s.level}-${s.coordinates[0]}-${s.coordinates.length}`}
          positions={s.coordinates.map(toLatLng)}
          interactive={false}
          pathOptions={{ color: STRETCH.colors[s.level], weight: 12, opacity: 1, lineCap: 'round' }}
        />
      ))}
      {from && (
        <CircleMarker center={[from.lat, from.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#1f7a4d', fillOpacity: 1 }}>
          <Tooltip>From: {from.name}</Tooltip>
        </CircleMarker>
      )}
      {to && (
        <CircleMarker center={[to.lat, to.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#b42318', fillOpacity: 1 }}>
          <Tooltip>To: {to.name}</Tooltip>
        </CircleMarker>
      )}
      <FitBounds routes={routes} from={from} to={to} />
    </MapContainer>
  );
}
