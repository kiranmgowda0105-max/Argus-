// Full-screen map to choose an exact start or destination: the pin stays in the middle and the user
// moves the map under it (easier than tapping, because a finger never covers the spot).
import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Circle, CircleMarker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import { LocateFixed, Minus, Plus, Search, X } from 'lucide-react';
import { Button, Notice } from './ui.jsx';
import { BENGALURU_CENTER, haversineKm } from '../lib/geo.js';
import { findPlace, loadPlaceIndex } from '../lib/findPlace.js';
import { inBengaluru } from '../lib/reports.js';
import { locateMe, ROUGH_ACCURACY_M } from '../lib/locate.js';

const MIN_PICK_ZOOM = 15; // further out, one pixel is too many metres to call it exact
const CLOSE_ZOOM = 18;
const AREA_ZOOM = 16;

// Reports only the zoom level: re-rendering on every move made the map stutter on phones.
function Controller({ mapRef, onZoom, onTap }) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    map.getContainer().focus({ preventScroll: true }); // arrow keys and +/− move the map
  }, [map, mapRef]);
  useMapEvents({
    zoomend: () => onZoom(map.getZoom()),
    click: (e) => {
      onTap();
      map.setView(e.latlng, Math.max(map.getZoom(), 17)); // tap a spot: bring it under the pin
    },
  });
  return null;
}

// which: 'from' | 'to' · start: { lat, lng, accuracy? } | null · other: the already chosen other end
// query: what the user typed; the map goes straight to the best match with the pin on it.
// onPick(point, place): place = the found { name, fullName } if the pin was left on it, else null.
export default function PlacePicker({ which, start, other, query = '', onPick, onClose }) {
  const isFrom = which === 'from';
  const centre = start ?? other;
  const initial = { center: centre ? { lat: centre.lat, lng: centre.lng } : { lat: BENGALURU_CENTER[0], lng: BENGALURU_CENTER[1] }, zoom: start ? CLOSE_ZOOM : other ? 14 : 12 };
  const [zoom, setZoom] = useState(initial.zoom);
  const [me, setMe] = useState(start?.accuracy ? start : null);
  const [locating, setLocating] = useState(false);
  const [text, setText] = useState(query);
  const [found, setFound] = useState(null);
  const [matches, setMatches] = useState([]); // several places fit: all shown on the map, the user taps one
  const [searching, setSearching] = useState(Boolean(query.trim()));
  const searchRun = useRef(0); // only the newest search may move the map
  const [error, setError] = useState('');
  const mapRef = useRef(null);
  const open = useRef(true);

  useEffect(() => {
    open.current = true;
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      open.current = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  function choose(place) {
    setFound(place);
    mapRef.current?.setView([place.lat, place.lng], place.area ? AREA_ZOOM : CLOSE_ZOOM, { animate: false });
  }

  async function goToPlace(q) {
    if (!q.trim()) return;
    const run = ++searchRun.current;
    setSearching(true);
    setError('');
    try {
      const { places, unsure } = await findPlace(q, { near: other ?? me });
      if (!open.current || run !== searchRun.current) return;
      setMatches(unsure ? places : []);
      setFound(null);
      if (!places.length) return setError(`"${q.trim()}" was not found. Add the area name, or move the map to the place.`);
      if (!unsure) return choose(places[0]);
      mapRef.current?.fitBounds(places.map((p) => [p.lat, p.lng]), { padding: [50, 50], maxZoom: 16, animate: false });
    } catch (err) {
      if (open.current && run === searchRun.current) setError(err.message);
    } finally {
      if (open.current && run === searchRun.current) setSearching(false);
    }
  }
  useEffect(() => {
    loadPlaceIndex().catch(() => {}); // start the download while the user is still typing
    goToPlace(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSearch(e) {
    e.preventDefault();
    document.activeElement?.blur(); // hide the phone keyboard so the map is visible
    goToPlace(text);
  }

  async function goToMe() {
    searchRun.current++;
    setSearching(false);
    setLocating(true);
    setError('');
    try {
      const p = await locateMe();
      if (!open.current) return;
      if (!inBengaluru(p)) return setError('You seem to be outside Bengaluru. Move the map to pick a place in the city.');
      setMe(p);
      setMatches([]);
      setFound(null);
      mapRef.current?.setView([p.lat, p.lng], CLOSE_ZOOM);
    } catch (err) {
      if (open.current) setError(err.message);
    } finally {
      if (open.current) setLocating(false);
    }
  }

  function confirm() {
    const { lat, lng } = mapRef.current.getCenter();
    const p = { lat, lng };
    if (!inBengaluru(p)) return setError('ARGUS covers Bengaluru only. Please pick a place in the city.');
    onPick(p, found && haversineKm(p, found) < 0.01 ? found : null);
  }

  const tooFar = zoom < MIN_PICK_ZOOM;
  const choosing = matches.length > 1 && !found;
  const round = 'flex size-12 items-center justify-center rounded-md border border-ink/20 bg-white text-ink shadow-[var(--shadow-float)] disabled:opacity-60';
  return (
    <div className="fixed inset-0 z-[2000] flex flex-col bg-mist" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-white py-2 pl-4 pr-2">
        <h2 id="picker-title" className="display min-w-0 flex-1 text-xl">{isFrom ? 'Set your start' : 'Set your destination'}</h2>
        <button type="button" onClick={onClose} aria-label="Close map" className="flex size-12 items-center justify-center rounded-md">
          <X aria-hidden="true" className="size-6" />
        </button>
      </div>

      <form onSubmit={handleSearch} role="search" className="flex shrink-0 items-center gap-2 border-b border-line bg-white px-4 py-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Search for a place"
          placeholder="School, shop, area, landmark…"
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 min-w-0 flex-1 rounded-md border border-ink/20 bg-white px-3 text-base text-ink placeholder:text-ink/40 focus:border-ink focus:outline-none"
        />
        <button type="submit" aria-label="Search" disabled={searching} className="flex size-12 shrink-0 items-center justify-center rounded-md bg-ink text-white disabled:opacity-60">
          <Search aria-hidden="true" className="size-5" />
        </button>
      </form>

      <div className="relative min-h-0 flex-1">
        <MapContainer center={[initial.center.lat, initial.center.lng]} zoom={initial.zoom} zoomControl={false} scrollWheelZoom="center" touchZoom="center" doubleClickZoom={false} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <Controller mapRef={mapRef} onZoom={setZoom} onTap={() => setMatches([])} />
          {other && <CircleMarker center={[other.lat, other.lng]} radius={8} interactive={false} pathOptions={{ color: '#fff', weight: 3, fillColor: isFrom ? '#b42318' : '#1f7a4d', fillOpacity: 1 }} />}
          {matches.map((m) => (
            <CircleMarker
              key={`${m.lat},${m.lng}`}
              center={[m.lat, m.lng]}
              radius={11}
              bubblingMouseEvents={false}
              pathOptions={{ color: '#fff', weight: 3, fillColor: m === found ? '#0e7c86' : '#10212b', fillOpacity: 1 }}
              eventHandlers={{ click: () => choose(m) }}
            >
              <Tooltip permanent interactive direction="auto" offset={[10, 0]} className="place-label" eventHandlers={{ click: () => choose(m) }}>{m.name}</Tooltip>
            </CircleMarker>
          ))}
          {me && <Circle center={[me.lat, me.lng]} radius={me.accuracy} interactive={false} pathOptions={{ color: '#3d5fc4', weight: 1, fillOpacity: 0.12 }} />}
          {me && <CircleMarker center={[me.lat, me.lng]} radius={6} interactive={false} pathOptions={{ color: '#fff', weight: 2, fillColor: '#3d5fc4', fillOpacity: 1 }} />}
        </MapContainer>

        {/* The tip of the pin is exactly the centre of the map. Hidden while the user still has to choose a match. */}
        <svg viewBox="0 0 32 44" aria-hidden="true" className={`${choosing ? 'hidden ' : ''}pointer-events-none absolute left-1/2 top-1/2 z-[1000] h-11 w-8 -translate-x-1/2 -translate-y-full drop-shadow-md`}>
          <path d="M16 44C16 44 31 25.5 31 15.5A15 15 0 0 0 1 15.5C1 25.5 16 44 16 44Z" fill={isFrom ? '#1f7a4d' : '#b42318'} stroke="#fff" strokeWidth="1.5" />
          <circle cx="16" cy="15.5" r="5.5" fill="#fff" />
        </svg>

        <div className="absolute bottom-8 right-3 z-[1000] grid gap-2">
          <button type="button" className={round} aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn()}><Plus aria-hidden="true" className="size-6" /></button>
          <button type="button" className={round} aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut()}><Minus aria-hidden="true" className="size-6" /></button>
          <button type="button" className={round} aria-label="Go to my location" onClick={goToMe} disabled={locating}>
            <LocateFixed aria-hidden="true" className={`size-6 text-brand-700 ${locating ? 'animate-pulse' : ''}`} />
          </button>
        </div>
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-line bg-white px-4 pt-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
        {error && <Notice tone="error">{error}</Notice>}
        <p className="text-center text-sm text-ink/70" role="status">
          {searching
            ? `Finding ${text.trim()}…`
            : locating
            ? 'Finding your exact location…'
            : choosing
              ? `${matches.length} places match. Tap the right one on the map.`
              : tooFar
              ? 'Tap your area on the map to zoom in.'
              : me && me.accuracy > ROUGH_ACCURACY_M
                ? `Your location is only accurate to about ${Math.round(me.accuracy)} m. Move the map to the exact spot.`
                : found
                  ? `Showing ${found.name}. Move the map if the pin is not on the exact spot.`
                  : 'Move the map until the pin is on the exact spot.'}
        </p>
        <Button block size="lg" onClick={confirm} disabled={tooFar || searching || choosing}>
          {searching ? 'Finding the place…' : choosing ? 'Tap a place on the map' : tooFar ? 'Zoom in to place the pin' : isFrom ? 'Start from here' : 'Go to this spot'}
        </Button>
      </div>
    </div>
  );
}
