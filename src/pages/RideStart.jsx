// Start Ride form: ride type, vehicle number, optional driver name and number-plate photo, ETA.
// Reached from "Start Ride Mode" on the route planner (the chosen route and its alternatives come with it).
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { RIDE_TYPES, TRIP } from '../lib/config.js';
import { formatKm, formatMin } from '../lib/geo.js';
import { bandFor } from '../lib/scoring.js';
import { listContacts, isLinked } from '../lib/contacts.js';
import { loadDraft, clearDraft, startTrip, uploadPlatePhoto, fetchOngoingTrip } from '../lib/trips.js';
import { looksLikeVehicleNumber, normaliseVehicleNumber } from '../lib/tripMonitor.js';
import { getPositionOnce } from '../hooks/useRideSensors.js';

const roundUp5 = (m) => Math.max(TRIP.minEtaMin, Math.ceil(m / 5) * 5);
const clock = (date) => date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export function KeepOpenNotice({ className = '' }) {
  return (
    <div className={`rounded-xl border-2 border-amber-400 bg-amber-50 p-3 text-amber-950 ${className}`}>
      <p className="font-bold">📱 Keep ARGUS open during the ride</p>
      <p className="text-sm">
        A website cannot share your location while the phone is locked or the app is in the background. Keep this screen open (ARGUS keeps it awake).
        If you lock it, your contacts are still alerted if you miss your arrival time.
      </p>
    </div>
  );
}

export default function RideStart() {
  const location = useLocation();
  const navigate = useNavigate();
  const draft = useMemo(() => location.state?.draft ?? loadDraft(), [location.state]);

  const [routeId, setRouteId] = useState(draft?.selectedId);
  const [rideType, setRideType] = useState(draft?.profile === 'driving-car' ? 'uber' : 'walk');
  const [vehicle, setVehicle] = useState('');
  const [driver, setDriver] = useState('');
  const [photo, setPhoto] = useState(null);
  const [etaChoice, setEtaChoice] = useState(0); // index into etaOptions, or 'custom'
  const [customMin, setCustomMin] = useState('');
  const [contacts, setContacts] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    listContacts().then(setContacts).catch(() => setContacts([]));
    fetchOngoingTrip().then((t) => t && navigate(`/trip/${t.id}`, { replace: true }));
  }, [navigate]);

  if (!draft?.routes?.length) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="mb-4 text-lg">First plan your route, then tap <b>Start Ride Mode</b>.</p>
        <Link to="/" className="inline-block rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white">Plan a route</Link>
      </div>
    );
  }

  const route = draft.routes.find((r) => r.id === routeId) ?? draft.routes[0];
  const type = RIDE_TYPES.find((t) => t.id === rideType);
  const etaOptions = [roundUp5(route.durationMin + 10), roundUp5(route.durationMin + 20), roundUp5(route.durationMin + 40)];
  const etaMin = etaChoice === 'custom' ? Number(customMin) : etaOptions[etaChoice];
  const linked = contacts?.filter(isLinked) ?? [];
  const modeMismatch = (draft.profile === 'foot-walking') !== (rideType === 'walk');
  const vehicleWarn = type.vehicle && vehicle.trim() && !looksLikeVehicleNumber(vehicle);

  async function start(e) {
    e.preventDefault();
    setError('');
    if (!Number.isFinite(etaMin) || etaMin < TRIP.minEtaMin || etaMin > TRIP.maxEtaMin) {
      return setError(`Expected arrival must be between ${TRIP.minEtaMin} and ${TRIP.maxEtaMin} minutes from now.`);
    }
    try {
      let plate_photo_path = null;
      if (type.vehicle && photo) {
        setBusy('Uploading photo…');
        plate_photo_path = await uploadPlatePhoto(photo);
      }
      setBusy('Starting ride…');
      const loc = await getPositionOnce(5000);
      const others = draft.routes.filter((r) => r.id !== route.id);
      const res = await startTrip({
        source_name: draft.from.name,
        dest_name: draft.to.name,
        source: { lat: draft.from.lat, lng: draft.from.lng },
        dest: { lat: draft.to.lat, lng: draft.to.lng },
        profile: draft.profile,
        route: route.coordinates,
        alternatives: others.map((r) => r.coordinates),
        safety_score: route.score,
        eta: new Date(Date.now() + etaMin * 60000).toISOString(),
        ride_type: rideType,
        vehicle_number: type.vehicle ? vehicle : null,
        driver_name: type.vehicle ? driver : null,
        plate_photo_path,
        location: loc,
      });
      clearDraft();
      navigate(`/trip/${res.trip.id}`, { replace: true, state: { justStarted: true, trackUrl: res.trackUrl, notified: res.notified } });
    } catch (err) {
      if (err.data?.tripId) return navigate(`/trip/${err.data.tripId}`, { replace: true });
      setError(err.message);
      setBusy('');
    }
  }

  return (
    <form onSubmit={start} className="mx-auto h-full max-w-lg space-y-5 overflow-y-auto p-4 pb-8">
      <div>
        <h1 className="text-2xl font-bold">Start Ride Mode</h1>
        <p className="truncate text-slate-700">{draft.from.name} → {draft.to.name}</p>
      </div>

      {draft.routes.length > 1 && (
        <fieldset>
          <legend className="mb-1 font-semibold">Route</legend>
          <div className="grid gap-2">
            {draft.routes.map((r, i) => (
              <button
                key={r.id}
                type="button"
                aria-pressed={r.id === route.id}
                onClick={() => setRouteId(r.id)}
                className={`flex min-h-12 items-center justify-between rounded-xl border-2 px-3 text-left ${r.id === route.id ? 'border-indigo-700 bg-indigo-50' : 'border-slate-200 bg-white'}`}
              >
                <span>
                  Route {i + 1} · {formatKm(r.distanceKm)} · {formatMin(r.durationMin)}
                  {r.id === draft.recommendedId && <span className="ml-2 text-xs font-semibold text-indigo-700">Recommended</span>}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-sm font-bold text-white ${bandFor(r.score).bg}`}>{Math.round(r.score)}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-1 font-semibold">How are you travelling?</legend>
        <div className="grid grid-cols-4 gap-2">
          {RIDE_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={rideType === t.id}
              onClick={() => setRideType(t.id)}
              className={`flex h-16 flex-col items-center justify-center rounded-xl border-2 text-xs font-semibold ${rideType === t.id ? 'border-indigo-700 bg-indigo-50 text-indigo-900' : 'border-slate-200 bg-white'}`}
            >
              <span className="text-2xl" aria-hidden="true">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
        {modeMismatch && (
          <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">
            These routes were planned for {draft.profile === 'foot-walking' ? 'walking' : 'driving'}. For accurate routes,{' '}
            <Link to="/" className="font-semibold underline">plan again with “{rideType === 'walk' ? 'Walk' : 'Drive'}”</Link>.
          </p>
        )}
      </fieldset>

      {type.vehicle && (
        <fieldset className="space-y-3">
          <legend className="mb-1 font-semibold">Vehicle details (sent to your contacts)</legend>
          <div>
            <input
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value.toUpperCase())}
              onBlur={() => setVehicle((v) => normaliseVehicleNumber(v))}
              maxLength={15}
              autoCapitalize="characters"
              placeholder="Vehicle number, e.g. KA01AB1234"
              className="h-12 w-full rounded-xl border border-slate-300 px-4 font-mono text-lg uppercase"
            />
            {vehicleWarn && <p className="mt-1 text-sm text-amber-800">That doesn't look like an Indian number plate. Please check it.</p>}
          </div>
          <input value={driver} onChange={(e) => setDriver(e.target.value)} maxLength={60} placeholder="Driver name (optional)" className="h-12 w-full rounded-xl border border-slate-300 px-4" />
          <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-400 bg-white px-4 py-2">
            <span className="text-2xl" aria-hidden="true">📷</span>
            <span className="flex-1 text-sm">{photo ? `Photo: ${photo.name}` : 'Number-plate photo (optional)'}</span>
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          </label>
          {photo && (
            <button type="button" onClick={() => setPhoto(null)} className="text-sm text-slate-600 underline">
              Remove photo
            </button>
          )}
        </fieldset>
      )}

      <fieldset>
        <legend className="mb-1 font-semibold">Expected arrival</legend>
        <p className="mb-2 text-sm text-slate-600">If you don't tap “Reached safely” by then, your contacts are alerted.</p>
        <div className="grid grid-cols-3 gap-2">
          {etaOptions.map((m, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={etaChoice === i}
              onClick={() => setEtaChoice(i)}
              className={`flex h-16 flex-col items-center justify-center rounded-xl border-2 ${etaChoice === i ? 'border-indigo-700 bg-indigo-50' : 'border-slate-200 bg-white'}`}
            >
              <span className="font-bold">{formatMin(m)}</span>
              <span className="text-xs text-slate-600">by {clock(new Date(Date.now() + m * 60000))}</span>
            </button>
          ))}
        </div>
        <label className="mt-2 flex items-center gap-2">
          <input type="radio" checked={etaChoice === 'custom'} onChange={() => setEtaChoice('custom')} className="h-5 w-5" />
          <span>Other:</span>
          <input
            type="number"
            inputMode="numeric"
            min={TRIP.minEtaMin}
            max={TRIP.maxEtaMin}
            value={customMin}
            onFocus={() => setEtaChoice('custom')}
            onChange={(e) => setCustomMin(e.target.value)}
            placeholder="min"
            className="h-12 w-24 rounded-xl border border-slate-300 px-3"
          />
          <span>minutes</span>
        </label>
      </fieldset>

      {contacts && (
        linked.length ? (
          <p className="rounded-xl bg-green-50 p-3 text-sm text-green-900">
            📨 {linked.map((c) => c.name).join(', ')} will get your ride details and live tracking link on Telegram.
          </p>
        ) : (
          <p className="rounded-xl bg-red-50 p-3 text-sm text-red-900">
            No trusted contact has linked Telegram yet, so <b>nobody will be alerted</b>.{' '}
            <Link to="/contacts" className="font-semibold underline">Add contacts</Link>
          </p>
        )
      )}

      <KeepOpenNotice />

      {error && <p className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      <button type="submit" disabled={Boolean(busy)} className="h-14 w-full rounded-xl bg-indigo-700 text-lg font-bold text-white shadow disabled:opacity-60">
        {busy || 'Start ride'}
      </button>
      <p className="text-center text-xs text-slate-500">Your location is shared only during this ride. Trips are deleted after 7 days.</p>
    </form>
  );
}
