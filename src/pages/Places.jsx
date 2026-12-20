import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents } from 'react-leaflet';
import { SampleBadge, StatusBadge } from '../components/Badges.jsx';
import { BackLink } from '../components/HelpParts.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { BENGALURU_CENTER } from '../lib/geo.js';
import { inBengaluru } from '../lib/reports.js';
import { PLACE_TYPES, fetchPlaces, addPlace, ratingColor } from '../lib/places.js';

function TapToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function Stars({ avg, count }) {
  if (!count) return <span className="text-sm text-slate-500">No ratings yet</span>;
  return (
    <span className="text-sm font-semibold" style={{ color: ratingColor(avg) }}>
      ★ {avg.toFixed(1)} <span className="font-normal text-slate-500">({count})</span>
    </span>
  );
}

function AddPlaceForm({ pin, onCancel, onSaved }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!pin) return setError('Tap the map where the place is.');
    setBusy(true);
    setError('');
    try {
      onSaved(await addPlace({ name, type, ...pin }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
      <p className="font-semibold">Add a place</p>
      <p className="text-sm text-slate-600">{pin ? '✓ Pin placed. Tap the map again to move it.' : 'Tap the map where the place is.'}</p>
      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="e.g. Sunrise Women's PG" className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-indigo-600 focus:outline-none" />
      </label>
      <div className="grid grid-cols-3 gap-2">
        {Object.entries(PLACE_TYPES).map(([t, cfg]) => (
          <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={`min-h-12 rounded-xl border-2 text-sm font-medium ${type === t ? 'border-indigo-700 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
            {cfg.icon} {cfg.label}
          </button>
        ))}
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className="h-12 rounded-xl border border-slate-300 font-medium">Cancel</button>
        <button type="submit" disabled={busy} className="h-12 rounded-xl bg-indigo-700 font-semibold text-white disabled:opacity-60">{busy ? 'Saving…' : 'Send for review'}</button>
      </div>
      <p className="text-xs text-slate-500">A moderator checks new places before others can see and rate them. Don't add private homes.</p>
    </form>
  );
}

// Safe places map: approved places for everyone (plus your own pending ones), filter by type,
// add a place (moderated), tap one to rate it.
export default function Places() {
  const { user } = useAuth();
  const [places, setPlaces] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [adding, setAdding] = useState(false);
  const [pin, setPin] = useState(null);
  const [savedId, setSavedId] = useState(null);

  const load = () => fetchPlaces().then(setPlaces).catch((err) => (setError(err.message), setPlaces([])));
  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(() => {
    const list = (places ?? []).filter((p) => filter === 'all' || p.type === filter);
    // Approved first (best rated on top), then your pending/rejected ones.
    return list.sort((a, b) => (b.status === 'approved') - (a.status === 'approved') || (b.avg_safety ?? 0) - (a.avg_safety ?? 0));
  }, [places, filter]);

  function pick(p) {
    if (!adding) return;
    if (!inBengaluru(p)) return setError('ARGUS covers Bengaluru only.');
    setError('');
    setPin(p);
  }

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="relative h-[38vh] shrink-0 md:h-full md:flex-1">
        <MapContainer center={BENGALURU_CENTER} zoom={12} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <TapToPick onPick={pick} />
          {shown.map((p) => (
            <CircleMarker
              key={p.id}
              center={[p.lat, p.lng]}
              radius={9}
              pathOptions={{ color: '#fff', weight: 2, fillColor: p.status === 'approved' ? ratingColor(p.avg_safety) : '#94a3b8', fillOpacity: 1, dashArray: p.status === 'approved' ? null : '3' }}
            >
              <Popup>
                <b>{PLACE_TYPES[p.type]?.icon} {p.name}</b>
                <br />
                <Stars avg={p.avg_safety} count={p.rating_count} />
                <br />
                <Link to={`/places/${p.id}`}>Details & rate</Link>
              </Popup>
            </CircleMarker>
          ))}
          {pin && <CircleMarker center={[pin.lat, pin.lng]} radius={11} pathOptions={{ color: '#fff', weight: 3, fillColor: '#be123c', fillOpacity: 1 }} />}
        </MapContainer>
        {adding && (
          <div className="pointer-events-none absolute inset-x-0 top-2 z-[1000] flex justify-center px-4">
            <span className="rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium shadow">Tap the map where the place is</span>
          </div>
        )}
      </div>

      <section className="flex-1 overflow-y-auto p-4 md:w-[440px] md:flex-none">
        <BackLink />
        <h1 className="mb-1 text-xl font-bold">Safe places</h1>
        <p className="mb-3 text-sm text-slate-600">PGs, hostels, cafés, bus stops and ATMs, rated 1–5 for how safe women felt there.</p>

        {savedId && (
          <p className="mb-3 rounded-xl bg-green-50 p-3 text-sm text-green-900">
            Thanks! Your place was sent for review. <Link to={`/places/${savedId}`} className="font-semibold underline">View it</Link>
          </p>
        )}
        {error && <p className="mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        {adding ? (
          <AddPlaceForm
            pin={pin}
            onCancel={() => (setAdding(false), setPin(null))}
            onSaved={(id) => {
              setAdding(false);
              setPin(null);
              setSavedId(id);
              load();
            }}
          />
        ) : (
          <button type="button" onClick={() => (setAdding(true), setSavedId(null))} className="mb-3 h-12 w-full rounded-xl bg-indigo-700 font-semibold text-white">
            + Add a place
          </button>
        )}

        <div className="my-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter by type">
          {[['all', { label: 'All', icon: '' }], ...Object.entries(PLACE_TYPES)].map(([t, cfg]) => (
            <button key={t} type="button" aria-pressed={filter === t} onClick={() => setFilter(t)} className={`h-10 shrink-0 rounded-full border px-3 text-sm font-medium ${filter === t ? 'border-indigo-700 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white text-slate-600'}`}>
              {cfg.icon} {cfg.label}
            </button>
          ))}
        </div>

        {places === null && <p className="text-slate-500">Loading…</p>}
        {places && !shown.length && <p className="rounded-xl bg-white p-3 text-sm text-slate-700">No places of this type yet. Be the first to add one.</p>}
        <ul className="space-y-2">
          {shown.map((p) => (
            <li key={p.id}>
              <Link to={`/places/${p.id}`} className="block rounded-xl bg-white p-3 shadow-sm">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{PLACE_TYPES[p.type]?.icon} {p.name}</span>
                  {p.status !== 'approved' && <StatusBadge status={p.status} />}
                  {p.is_sample && <SampleBadge />}
                  {p.created_by === user?.id && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800">Yours</span>}
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="text-sm text-slate-600">{PLACE_TYPES[p.type]?.label}</span>
                  <Stars avg={p.avg_safety} count={p.rating_count} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">Ratings are opinions of ARGUS users and may be incomplete. They don't guarantee safety.</p>
      </section>
    </div>
  );
}
