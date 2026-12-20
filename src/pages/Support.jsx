import { useEffect, useMemo, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, Circle, useMap, useMapEvents } from 'react-leaflet';
import AreaSearch from '../components/AreaSearch.jsx';
import { BackLink, Call112, Disclaimer, PageTitle } from '../components/HelpParts.jsx';
import { MapPin, MapPinned, Navigation, Phone } from 'lucide-react';
import { Chip, Empty, Notice } from '../components/ui.jsx';
import { SUPPORT_ICONS, iconFor } from '../components/icons.js';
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

// Inline colours: inside Leaflet popups the map's own link colour would otherwise win over utility classes.
function PlaceLinks({ p }) {
  return (
    <span className="mt-2.5 flex flex-wrap gap-2">
      {p.phone && (
        <a href={telHref(p.phone)} style={{ color: '#fff' }} className="inline-flex min-h-10 items-center gap-1.5 rounded-md bg-ink px-3 text-sm font-semibold">
          <Phone aria-hidden="true" className="size-4" />
          <span className="num">{p.phone}</span>
        </a>
      )}
      <a
        href={directionsUrl(p)}
        target="_blank"
        rel="noopener noreferrer"
        style={{ color: '#0a4a50' }}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-ink/20 bg-white px-3 text-sm font-semibold"
      >
        <Navigation aria-hidden="true" className="size-4" />
        Directions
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
          {area && <Circle center={[area.lat, area.lng]} radius={RADIUS_KM * 1000} pathOptions={{ color: '#0e6b73', weight: 1, fillOpacity: 0.04 }} />}
          {places.map((p) => (
            <CircleMarker key={`${p.type}:${p.id}`} center={[p.lat, p.lng]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: SUPPORT_TYPES[p.type].color, fillOpacity: 1 }}>
              <Popup>
                <b>{p.name}</b>
                <br />
                {SUPPORT_TYPES[p.type].label}, {p.km.toFixed(1)} km away
                <PlaceLinks p={p} />
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
        {!area && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[1000] flex justify-center px-4">
            <span className="inline-flex items-center gap-2 rounded-md border border-ink/15 bg-white px-3 py-2 text-sm font-semibold shadow-[var(--shadow-float)]">
              <MapPin aria-hidden="true" className="size-4 text-brand-700" />
              Search an area or tap the map
            </span>
          </div>
        )}
      </div>

      <section className="relative z-[1001] -mt-5 flex-1 overflow-y-auto rounded-t-[20px] bg-mist shadow-[var(--shadow-sheet)] md:mt-0 md:w-[440px] md:flex-none md:rounded-none md:border-l md:border-line md:shadow-none">
        <div className="mx-auto max-w-xl space-y-4 px-4 pb-8 pt-3">
          <BackLink />
          <PageTitle>Support near you</PageTitle>
          <Call112 />
          <AreaSearch onArea={chooseArea} />
          {error && <Notice tone="error">{error}</Notice>}

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Show">
            {Object.entries(SUPPORT_TYPES).map(([t, cfg]) => {
              const Icon = iconFor(SUPPORT_ICONS, t);
              return (
                <Chip key={t} selected={types.includes(t)} onClick={() => toggle(t)} icon={Icon}>
                  {cfg.label}
                </Chip>
              );
            })}
          </div>

          {area && (
            <p className="px-1 text-sm text-ink/65">
              Within {RADIUS_KM} km of <b className="text-ink">{area.label}</b>
              {!osm.done && ', loading street data…'}
            </p>
          )}
          {area && osm.done && osm.failed && !places.length && <Notice tone="warn">OpenStreetMap data could not be loaded right now. Try again in a minute.</Notice>}
          {area && osm.done && !osm.failed && !places.length && (
            <Empty icon={MapPinned} title="Nothing mapped here yet">
              Nothing of these types is mapped in OpenStreetMap near here. Try a wider area or call a helpline.
            </Empty>
          )}

          {places.length > 0 && (
            <ul className="divide-y divide-line -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x">
              {places.map((p) => {
                const Icon = iconFor(SUPPORT_ICONS, p.type);
                return (
                  <li key={`${p.type}:${p.id}`} className="flex gap-3 p-4">
                    <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" style={{ color: SUPPORT_TYPES[p.type].color }} />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold leading-snug">{p.name}</p>
                      <p className="mt-0.5 text-sm text-ink/60">
                        {SUPPORT_TYPES[p.type].label}, <span className="num">{p.km.toFixed(1)} km</span> away
                        {p.addr ? <span className="block truncate">{p.addr}</span> : null}
                      </p>
                      <PlaceLinks p={p} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <Disclaimer>
            From OpenStreetMap, a community map: it may be incomplete or out of date, and phone numbers are not checked by ARGUS. Distances are
            straight-line. In an emergency call 112.
          </Disclaimer>
        </div>
      </section>
    </div>
  );
}
