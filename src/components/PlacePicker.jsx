// Full-screen map to choose an exact start or destination: the pin stays in the middle and the user
// moves the map under it (easier than tapping, because a finger never covers the spot).
import { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, Circle, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import { LocateFixed, Minus, Plus, X } from 'lucide-react';
import { Button, Notice } from './ui.jsx';
import { BENGALURU_CENTER } from '../lib/geo.js';
import { inBengaluru } from '../lib/reports.js';
import { locateMe, ROUGH_ACCURACY_M } from '../lib/locate.js';

const MIN_PICK_ZOOM = 15; // further out, one pixel is too many metres to call it exact
const CLOSE_ZOOM = 18;

// Reports only the zoom level: re-rendering on every move made the map stutter on phones.
function Controller({ mapRef, onZoom }) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    map.getContainer().focus({ preventScroll: true }); // arrow keys and +/− move the map
  }, [map, mapRef]);
  useMapEvents({
    zoomend: () => onZoom(map.getZoom()),
    click: (e) => map.setView(e.latlng, Math.max(map.getZoom(), 17)), // tap a spot: bring it under the pin
  });
  return null;
}

// which: 'from' | 'to' · start: { lat, lng, accuracy? } | null · other: the already chosen other end
export default function PlacePicker({ which, start, other, onPick, onClose }) {
  const isFrom = which === 'from';
  const centre = start ?? other;
  const initial = { center: centre ? { lat: centre.lat, lng: centre.lng } : { lat: BENGALURU_CENTER[0], lng: BENGALURU_CENTER[1] }, zoom: start ? CLOSE_ZOOM : other ? 14 : 12 };
  const [zoom, setZoom] = useState(initial.zoom);
  const [me, setMe] = useState(start?.accuracy ? start : null);
  const [locating, setLocating] = useState(false);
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

  async function goToMe() {
    setLocating(true);
    setError('');
    try {
      const p = await locateMe();
      if (!open.current) return;
      if (!inBengaluru(p)) return setError('You seem to be outside Bengaluru. Move the map to pick a place in the city.');
      setMe(p);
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
    onPick(p);
  }

  const tooFar = zoom < MIN_PICK_ZOOM;
  const round = 'flex size-12 items-center justify-center rounded-md border border-ink/20 bg-white text-ink shadow-[var(--shadow-float)] disabled:opacity-60';
  return (
    <div className="fixed inset-0 z-[2000] flex flex-col bg-mist" role="dialog" aria-modal="true" aria-labelledby="picker-title">
      <div className="flex shrink-0 items-center gap-2 border-b border-line bg-white py-2 pl-4 pr-2">
        <h2 id="picker-title" className="display min-w-0 flex-1 text-xl">{isFrom ? 'Set your start' : 'Set your destination'}</h2>
        <button type="button" onClick={onClose} aria-label="Close map" className="flex size-12 items-center justify-center rounded-md">
          <X aria-hidden="true" className="size-6" />
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <MapContainer center={[initial.center.lat, initial.center.lng]} zoom={initial.zoom} zoomControl={false} scrollWheelZoom="center" touchZoom="center" doubleClickZoom={false} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />
          <Controller mapRef={mapRef} onZoom={setZoom} />
          {other && <CircleMarker center={[other.lat, other.lng]} radius={8} interactive={false} pathOptions={{ color: '#fff', weight: 3, fillColor: isFrom ? '#b42318' : '#1f7a4d', fillOpacity: 1 }} />}
          {me && <Circle center={[me.lat, me.lng]} radius={me.accuracy} interactive={false} pathOptions={{ color: '#3d5fc4', weight: 1, fillOpacity: 0.12 }} />}
          {me && <CircleMarker center={[me.lat, me.lng]} radius={6} interactive={false} pathOptions={{ color: '#fff', weight: 2, fillColor: '#3d5fc4', fillOpacity: 1 }} />}
        </MapContainer>

        {/* The tip of the pin is exactly the centre of the map. */}
        <svg viewBox="0 0 32 44" aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-[1000] h-11 w-8 -translate-x-1/2 -translate-y-full drop-shadow-md">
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
          {locating
            ? 'Finding your exact location…'
            : tooFar
              ? 'Tap your area on the map to zoom in.'
              : me && me.accuracy > ROUGH_ACCURACY_M
                ? `Your location is only accurate to about ${Math.round(me.accuracy)} m. Move the map to the exact spot.`
                : 'Move the map until the pin is on the exact spot.'}
        </p>
        <Button block size="lg" onClick={confirm} disabled={tooFar}>
          {tooFar ? 'Zoom in to place the pin' : isFrom ? 'Start from here' : 'Go to this spot'}
        </Button>
      </div>
    </div>
  );
}
