// The map behind every step of the simulation: routes, reported problems, the moving ride and where it left the route.
import { memo, useEffect } from 'react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Pane, Tooltip, useMap } from 'react-leaflet';
import { toLatLng } from '../lib/geo.js';
import { CATEGORY_COLORS, CATEGORY_LABELS, STRETCH } from '../lib/config.js';
import { ROUTE_COLORS } from './MapView.jsx';

function Camera({ points, focus }) {
  const map = useMap();
  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fit = (animate) => map.fitBounds(points.map(toLatLng), { padding: [36, 36], animate, duration: 0.8 });
    fit(!still);
    const onResize = () => fit(false);
    map.on('resize', onResize);
    return () => map.off('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, focus]);
  return null;
}

// Everything that stays still while the ride moves.
const Fixed = memo(function Fixed({ routes, selectedId, onSelect, riding, reports }) {
  const ordered = [...routes].sort((a, b) => (a.id === selectedId) - (b.id === selectedId));
  const selected = routes.find((r) => r.id === selectedId);
  return (
    <>
      {ordered.map((r) => {
        const on = r.id === selectedId;
        return (
          <Polyline
            key={`${r.id}-${on}-${riding}`}
            positions={r.coordinates.map(toLatLng)}
            interactive={Boolean(onSelect)}
            eventHandlers={{ click: () => onSelect?.(r.id) }}
            pathOptions={riding && !on ? { color: '#64748b', weight: 4, opacity: 0.5, dashArray: '6 8' } : { color: ROUTE_COLORS[routes.indexOf(r)], weight: on ? 7 : 4, opacity: on ? 0.95 : 0.55 }}
          />
        );
      })}
      {!riding && selected?.safety.stretches.map((s, i) => (
        <Polyline key={`${selectedId}-${i}-${s.level}-${s.coordinates.length}`} positions={s.coordinates.map(toLatLng)} interactive={false} pathOptions={{ color: STRETCH.colors[s.level], weight: 12, opacity: 1 }} />
      ))}
      <Pane name="demo-reports" style={{ zIndex: 450 }}>
        {reports.map((r) => (
          <CircleMarker key={r.id} center={[r.lat, r.lng]} radius={r.id === 'new' ? 10 : 7} pathOptions={{ color: '#fff', weight: 2, fillColor: CATEGORY_COLORS[r.category], fillOpacity: 0.95 }}>
            <Tooltip>{CATEGORY_LABELS[r.category]} (sample data)</Tooltip>
          </CircleMarker>
        ))}
      </Pane>
    </>
  );
});

export default function DemoMap({ routes, selectedId, onSelect, riding, reports, from, to, focus, focusPoints, me, trail, off }) {
  return (
    <MapContainer center={[from.lat, from.lng]} zoom={13} className="h-full w-full" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Fixed routes={routes} selectedId={selectedId} onSelect={onSelect} riding={riding} reports={reports} />
      <Pane name="demo-ride" style={{ zIndex: 460 }}>
        {trail?.length > 1 && <Polyline positions={trail.map(toLatLng)} interactive={false} pathOptions={{ color: '#c4122f', weight: 5, opacity: 0.95, dashArray: '2 9' }} />}
        {[[from, '#1f7a4d', 'Start'], [to, '#b42318', 'Home']].map(([p, color, label]) => (
          <CircleMarker key={label} center={[p.lat, p.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: color, fillOpacity: 1 }}>
            <Tooltip>{label}: {p.name}</Tooltip>
          </CircleMarker>
        ))}
        {me && <CircleMarker center={[me.lat, me.lng]} radius={19} interactive={false} pathOptions={{ stroke: false, fillColor: off ? '#c4122f' : '#2563eb', fillOpacity: 0.22 }} />}
        {me && <CircleMarker center={[me.lat, me.lng]} radius={10} interactive={false} pathOptions={{ color: '#fff', weight: 3, fillColor: off ? '#c4122f' : '#2563eb', fillOpacity: 1 }} />}
      </Pane>
      <Camera points={focusPoints} focus={focus} />
    </MapContainer>
  );
}
