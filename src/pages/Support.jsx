import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Circle, useMap, useMapEvents } from 'react-leaflet';
import AreaSearch from '../components/AreaSearch.jsx';
import { BackLink, Call112, Disclaimer } from '../components/HelpParts.jsx';
import { BENGALURU_CENTER } from '../lib/geo.js';
import { loadOsmTiles } from '../lib/overpass.js';
import { tilesAround } from '../lib/tiles.js';
import { inBengaluru } from '../lib/reports.js';
import { SUPPORT_TYPES, nearbyServices, directionsUrl, telHref } from '../lib/support.js';

const RADIUS_KM = 3;

function Recentre({ area }) {
  const map = useMap();
  useEffect(() => {
    if (area) map.setView([area.lat, area.lng], 14);
  }, [map, area]);
  return null;
}

function TapToChoose({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng, label: 'Chosen on map' }) });
  return null;
}

function PlaceLinks({ p }) {
  return (
    <span className="mt-2 flex flex-wrap gap-2">
      {p.phone && <a href={telHref(p.phone)} className="flex h-10 items-center rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white">📞 {p.phone}</a>}
      <a href={directionsUrl(p)} target="_blank" rel="noopener noreferrer" className="flex h-10 items-center rounded-lg border border-indigo-700 px-3 text-sm font-semibold text-indigo-700">
        Directions ↗
      </a>
    </span>
  );
}

// Police stations, hospitals, clinics and NGOs near a chosen area, from OpenStreetMap (osm_cache via /api/osm).
export default function Support() {
  const [area, setArea] = useState(null);
  const [types, setTypes] = useState(Object.keys(SUPPORT_TYPES));
  const [osm, setOsm] = useState({ data: null, done: false, failed: false });
  const [error, setError] = useState('');

  function chooseArea(a) {
    if (!inBengaluru(a)) return setError('ARGUS covers Bengaluru only. Choose a place in the city.');
    setError('');
    setArea(a);
  }

  useEffect(() => {
    if (!area) return;
    const ctrl = new AbortController();
    setOsm({ data: null, done: false, failed: false });
    loadOsmTiles(tilesAround(area.lat, area.lng, RADIUS_KM), {
      signal: ctrl.signal,
      onUpdate: ({ data, done, failed }) => setOsm({ data, done, failed }),
    });
    return () => ctrl.abort();
  }, [area]);

  const places = useMemo(() => (area && osm.data ? nearbyServices(osm.data, area, { types, radiusKm: RADIUS_KM }) : []), [area, osm.data, types]);
  const toggle = (t) => setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="relative h-[38vh] shrink-0 md:h-full md:flex-1">
        <MapContainer center={BENGALURU_CENTER} zoom={12} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <TapToChoose onPick={chooseArea} />
          <Recentre area={area} />
          {area && <Circle center={[area.lat, area.lng]} radius={RADIUS_KM * 1000} pathOptions={{ color: '#4338ca', weight: 1, fillOpacity: 0.04 }} />}
          {places.map((p) => (
            <CircleMarker key={`${p.type}:${p.id}`} center={[p.lat, p.lng]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: SUPPORT_TYPES[p.type].color, fillOpacity: 1 }}>
              <Popup>
                <b>{p.name}</b>
                <br />
                {SUPPORT_TYPES[p.type].label} · {p.km.toFixed(1)} km
                <PlaceLinks p={p} />
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
        {!area && (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-[1000] flex justify-center px-4">
            <span className="rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium shadow">Search an area or tap the map</span>
          </div>
        )}
      </div>

      <section className="flex-1 overflow-y-auto p-4 md:w-[440px] md:flex-none">
        <BackLink />
        <h1 className="mb-3 text-xl font-bold">Support near you</h1>
        <Call112 className="mb-3" />
        <AreaSearch onArea={chooseArea} />
        {error && <p className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        <div className="my-3 flex flex-wrap gap-2" role="group" aria-label="Show">
          {Object.entries(SUPPORT_TYPES).map(([t, cfg]) => (
            <button
              key={t}
              type="button"
              aria-pressed={types.includes(t)}
              onClick={() => toggle(t)}
              className={`flex h-10 items-center gap-1.5 rounded-full border px-3 text-sm font-medium ${types.includes(t) ? 'border-indigo-700 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white text-slate-500'}`}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cfg.color }} /> {cfg.label}
            </button>
          ))}
        </div>

        {area && (
          <p className="mb-2 text-sm text-slate-600">
            Within {RADIUS_KM} km of <b>{area.label}</b>
            {!osm.done && ' · loading street data…'}
          </p>
        )}
        {area && osm.done && osm.failed && !places.length && (
          <p className="mb-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">OpenStreetMap data could not be loaded right now. Try again in a minute.</p>
        )}
        {area && osm.done && !osm.failed && !places.length && (
          <p className="mb-2 rounded-xl bg-white p-3 text-sm text-slate-700">Nothing of these types is mapped in OpenStreetMap near here. Try a wider area or call a helpline.</p>
        )}

        <ul className="space-y-2">
          {places.map((p) => (
            <li key={`${p.type}:${p.id}`} className="rounded-xl bg-white p-3 shadow-sm">
              <p className="font-semibold">
                <span aria-hidden="true">{SUPPORT_TYPES[p.type].icon}</span> {p.name}
              </p>
              <p className="text-sm text-slate-600">
                {SUPPORT_TYPES[p.type].label} · {p.km.toFixed(1)} km away{p.addr ? ` · ${p.addr}` : ''}
              </p>
              <PlaceLinks p={p} />
            </li>
          ))}
        </ul>

        <div className="mt-4">
          <Disclaimer>
            From OpenStreetMap, a community map: it may be incomplete or out of date, and phone numbers are not checked by ARGUS. Distances are straight-line. In an emergency call 112.
          </Disclaimer>
        </div>
      </section>
    </div>
  );
}
