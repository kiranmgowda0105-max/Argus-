import { useState } from 'react';
import MapView, { ROUTE_COLORS } from '../components/MapView.jsx';
import RouteCard from '../components/RouteCard.jsx';
import { geocode } from '../lib/nominatim.js';
import { fetchRoutes } from '../lib/ors.js';

const EMPTY = { text: '', options: [], selected: null };
const PROFILES = [
  { id: 'foot-walking', label: 'Walk' },
  { id: 'driving-car', label: 'Drive' },
];

function PlaceField({ label, placeholder, field, onChange, onPick }) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      <input
        value={field.text}
        onChange={(e) => onChange({ text: e.target.value, options: [], selected: null })}
        placeholder={placeholder}
        className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base focus:border-indigo-600 focus:outline-none"
      />
      {field.selected && <p className="mt-1 truncate text-xs text-green-700">✓ {field.selected.fullName}</p>}
      {field.options.length > 1 && (
        <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2">
          <p className="px-2 pb-1 text-sm font-medium text-amber-900">Which one did you mean?</p>
          {field.options.map((opt, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onPick(opt)}
              className="block min-h-12 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-amber-100"
            >
              {opt.fullName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const [from, setFrom] = useState(EMPTY);
  const [to, setTo] = useState(EMPTY);
  const [profile, setProfile] = useState('foot-walking');
  const [status, setStatus] = useState('idle'); // idle | geocoding | routing
  const [error, setError] = useState('');
  const [routes, setRoutes] = useState([]);
  const [note, setNote] = useState('');
  const [selectedId, setSelectedId] = useState(null);

  async function loadRoutes(start, end, prof) {
    setStatus('routing');
    setError('');
    setRoutes([]);
    try {
      const data = await fetchRoutes(start, end, prof);
      setRoutes(data.routes);
      setNote(data.note || '');
      setSelectedId(data.routes[0]?.id ?? null);
    } catch (err) {
      setError(err.message);
    } finally {
      setStatus('idle');
    }
  }

  // Returns the chosen place, or null if the user must pick from several results.
  async function resolve(field, setField, label) {
    if (field.selected) return field.selected;
    const results = await geocode(field.text);
    if (!results.length) throw new Error(`No place found for "${field.text}" (${label}). Try a nearby landmark.`);
    if (results.length === 1) {
      setField({ ...field, options: [], selected: results[0] });
      return results[0];
    }
    setField({ ...field, options: results });
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!from.text.trim() || !to.text.trim()) return setError('Enter both From and To.');
    setError('');
    setStatus('geocoding');
    try {
      const s = await resolve(from, setFrom, 'From');
      const d = await resolve(to, setTo, 'To');
      if (s && d) await loadRoutes(s, d, profile);
      else setStatus('idle');
    } catch (err) {
      setError(err.message);
      setStatus('idle');
    }
  }

  function pick(which, place) {
    const field = which === 'from' ? from : to;
    const updated = { ...field, options: [], selected: place };
    if (which === 'from') setFrom(updated);
    else setTo(updated);
    const other = which === 'from' ? to.selected : from.selected;
    if (other) loadRoutes(which === 'from' ? place : other, which === 'from' ? other : place, profile);
  }

  function changeProfile(p) {
    setProfile(p);
    if (from.selected && to.selected) loadRoutes(from.selected, to.selected, p);
  }

  const busy = status !== 'idle';
  const fastestId = routes.length ? routes.reduce((a, b) => (b.durationMin < a.durationMin ? b : a)).id : null;

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="h-[45vh] shrink-0 md:h-full md:flex-1">
        <MapView routes={routes} selectedId={selectedId} onSelect={setSelectedId} from={from.selected} to={to.selected} />
      </div>

      <section className="flex-1 overflow-y-auto p-4 md:w-[420px] md:flex-none">
        <form onSubmit={handleSubmit} className="space-y-3">
          <PlaceField label="From" placeholder="e.g. Koramangala" field={from} onChange={setFrom} onPick={(p) => pick('from', p)} />
          <PlaceField label="To" placeholder="e.g. MG Road" field={to} onChange={setTo} onPick={(p) => pick('to', p)} />

          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Travel mode">
            {PROFILES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => changeProfile(p.id)}
                className={`h-12 rounded-xl border font-medium ${profile === p.id ? 'border-indigo-700 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white'}`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-indigo-700 text-lg font-semibold text-white disabled:opacity-60">
            {status === 'geocoding' ? 'Finding places…' : status === 'routing' ? 'Finding routes…' : 'Search routes'}
          </button>
        </form>

        {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}

        {routes.length > 0 && (
          <div className="mt-5 space-y-2">
            <h2 className="font-semibold">{routes.length} route{routes.length > 1 ? 's' : ''} found</h2>
            {note && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">{note}</p>}
            {routes.map((r, i) => (
              <RouteCard
                key={r.id}
                route={r}
                index={i}
                color={ROUTE_COLORS[i % ROUTE_COLORS.length]}
                fastest={r.id === fastestId}
                selected={r.id === selectedId}
                onSelect={() => setSelectedId(r.id)}
              />
            ))}
            <p className="pt-2 text-xs text-slate-500">Safety scores for each route are added in the next phase.</p>
          </div>
        )}
      </section>
    </div>
  );
}
