import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MapView, { ROUTE_COLORS } from '../components/MapView.jsx';
import RouteCard from '../components/RouteCard.jsx';
import WhyPanel from '../components/WhyPanel.jsx';
import SafetySlider from '../components/SafetySlider.jsx';
import DepartureTime from '../components/DepartureTime.jsx';
import { geocode } from '../lib/nominatim.js';
import { fetchRoutes } from '../lib/ors.js';
import { scoreRoute, recommend, prepareContext } from '../lib/scoring.js';
import { DEFAULT_SAFETY_WEIGHT, SCORE_DISCLAIMER } from '../lib/config.js';
import { useScoringData } from '../hooks/useScoringData.js';
import { fetchApprovedReports, heatPoints } from '../lib/reports.js';
import { saveDraft } from '../lib/trips.js';

const EMPTY = { text: '', options: [], selected: null };
const PROFILES = [
  { id: 'foot-walking', label: 'Walk' },
  { id: 'driving-car', label: 'Drive' },
];

function EnvStatus({ status }) {
  if (status.state === 'loading') {
    return (
      <p className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
        Loading street data (police, lighting, open places)… {status.loaded}/{status.total} map areas
      </p>
    );
  }
  if (status.state === 'partial') {
    return (
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        OpenStreetMap is busy, so street data is missing for {status.total - status.loaded} of {status.total} map areas.
        Police, lighting and open-place bonuses may be lower than they should be. Search again in a few minutes.
      </p>
    );
  }
  return null;
}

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
  const navigate = useNavigate();
  const [from, setFrom] = useState(EMPTY);
  const [to, setTo] = useState(EMPTY);
  const [profile, setProfile] = useState('foot-walking');
  const [departAt, setDepartAt] = useState(''); // '' = leave now
  const [safetyWeight, setSafetyWeight] = useState(DEFAULT_SAFETY_WEIGHT);
  const [status, setStatus] = useState('idle'); // idle | geocoding | routing
  const [error, setError] = useState('');
  const [routes, setRoutes] = useState([]);
  const [note, setNote] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [showHeat, setShowHeat] = useState(true);
  const [heat, setHeat] = useState([]);

  // Heatmap of unsafe areas: approved reports only (RLS + the status filter keep pending/rejected out).
  useEffect(() => {
    fetchApprovedReports()
      .then((r) => setHeat(heatPoints(r)))
      .catch(() => setHeat([]));
  }, []);

  // Reports, route ratings and OpenStreetMap data for the area around the routes.
  const { reports, ratings, env, envStatus, error: dataError } = useScoringData(routes);
  const ctx = useMemo(
    () =>
      prepareContext({
        reports,
        ratings,
        police: env.police,
        activity: env.activity,
        roads: env.road,
        envLoaded: envStatus.loaded > 0,
      }),
    [reports, ratings, env, envStatus.loaded]
  );

  // Score every route in the browser. Changing the departure time re-scores instantly (no new API call).
  const scored = useMemo(() => {
    const now = new Date();
    const when = departAt ? new Date(departAt) : now;
    return routes.map((r) => ({ ...r, safety: scoreRoute(r, ctx, { when, now }) }));
  }, [routes, departAt, ctx]);

  const rec = useMemo(() => recommend(scored, safetyWeight), [scored, safetyWeight]);

  // Whenever the recommendation changes (new routes, time or slider), highlight it.
  useEffect(() => {
    setSelectedId(rec.recommendedId);
  }, [rec.recommendedId]);

  async function loadRoutes(start, end, prof) {
    setStatus('routing');
    setError('');
    setRoutes([]);
    try {
      const data = await fetchRoutes(start, end, prof);
      setRoutes(data.routes);
      setNote(data.note || '');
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

  // Hand the chosen route (and the alternatives, for deviation checks) to the Start Ride form.
  function startRide() {
    const draft = {
      from: { name: from.selected.name, lat: from.selected.lat, lng: from.selected.lng },
      to: { name: to.selected.name, lat: to.selected.lat, lng: to.selected.lng },
      profile,
      selectedId,
      recommendedId: rec.recommendedId,
      routes: scored.map((r) => ({ id: r.id, coordinates: r.coordinates, distanceKm: r.distanceKm, durationMin: r.durationMin, score: r.safety.score })),
    };
    saveDraft(draft);
    navigate('/ride/new', { state: { draft } });
  }

  const busy = status !== 'idle';
  const selectedIndex = scored.findIndex((r) => r.id === selectedId);
  const selected = scored[selectedIndex];
  const usesSample = reports.some((r) => r.is_sample) || ratings.some((r) => r.is_sample);

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="relative h-[45vh] shrink-0 md:h-full md:flex-1">
        <button
          type="button"
          onClick={() => setShowHeat((v) => !v)}
          aria-pressed={showHeat}
          className="absolute right-2 top-2 z-[1000] h-11 rounded-full bg-white px-4 text-sm font-semibold shadow"
        >
          {showHeat ? '🔥 Heatmap on' : 'Heatmap off'}
        </button>
        <MapView
          heatPoints={showHeat ? heat : []}
          routes={scored}
          selectedId={selectedId}
          onSelect={setSelectedId}
          from={from.selected}
          to={to.selected}
          reports={scored.length ? reports : []}
          stations={scored.length ? env.police : []}
        />
      </div>

      <section className="flex-1 overflow-y-auto p-4 md:w-[440px] md:flex-none">
        <form onSubmit={handleSubmit} className="space-y-3">
          <PlaceField label="From" placeholder="e.g. Koramangala" field={from} onChange={setFrom} onPick={(p) => pick('from', p)} />
          <PlaceField label="To" placeholder="e.g. MG Road" field={to} onChange={setTo} onPick={(p) => pick('to', p)} />
          <DepartureTime value={departAt} onChange={setDepartAt} />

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

        {scored.length > 0 && (
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{scored.length} route{scored.length > 1 ? 's' : ''} found</h2>
              {usesSample && <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">Includes sample data</span>}
            </div>
            {note && <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">{note}</p>}
            {dataError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{dataError}</p>}
            <EnvStatus status={envStatus} />

            <div className="space-y-2">
              {scored.map((r, i) => (
                <RouteCard
                  key={r.id}
                  route={r}
                  index={i}
                  color={ROUTE_COLORS[i % ROUTE_COLORS.length]}
                  fastest={r.id === rec.fastestId}
                  safest={scored.length > 1 && r.id === rec.safestId}
                  recommended={scored.length > 1 && r.id === rec.recommendedId}
                  selected={r.id === selectedId}
                  onSelect={() => setSelectedId(r.id)}
                />
              ))}
            </div>

            {selected && from.selected && to.selected && (
              <button type="button" onClick={startRide} className="h-14 w-full rounded-xl bg-green-700 text-lg font-bold text-white shadow">
                🛡️ Start Ride Mode on Route {selectedIndex + 1}
              </button>
            )}

            {scored.length > 1 && (
              <SafetySlider
                value={safetyWeight}
                onChange={setSafetyWeight}
                routes={scored}
                recommendedId={rec.recommendedId}
                fastestId={rec.fastestId}
              />
            )}

            {selected && <WhyPanel route={selected} index={selectedIndex} />}
            {!selected && <p className="text-xs text-slate-500">{SCORE_DISCLAIMER}</p>}
          </div>
        )}
      </section>
    </div>
  );
}
