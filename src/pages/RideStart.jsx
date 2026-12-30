// Start Ride form: ride type, vehicle number, optional driver name and number-plate photo, ETA.
// Reached from "Start Ride Mode" on the route planner (the chosen route and its alternatives come with it).
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { RIDE_TYPES, TRIP } from '../lib/config.js';
import { formatKm, formatMin } from '../lib/geo.js';
import { routeTrafficLabel } from '../lib/traffic.js';
import { displayBand } from '../lib/scoring.js';
import { listContacts, isLinked } from '../lib/contacts.js';
import { loadDraft, clearDraft, startTrip, uploadPlatePhoto, fetchOngoingTrip } from '../lib/trips.js';
import { looksLikeVehicleNumber, normaliseVehicleNumber } from '../lib/tripMonitor.js';
import { getPositionOnce } from '../hooks/useRideSensors.js';
import { ArrowRight, Camera, Route, ShieldCheck, Smartphone, X } from 'lucide-react';
import { Button, ButtonLink, Empty, Fine, Notice, Page, PageHeader, inputClass } from '../components/ui.jsx';
import { RIDE_ICONS, iconFor } from '../components/icons.js';

const roundUp5 = (m) => Math.max(TRIP.minEtaMin, Math.ceil(m / 5) * 5);
const clock = (date) => date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export function KeepOpenNotice({ className = '' }) {
  return (
    <Notice tone="warn" icon={false} className={className}>
      <p className="flex items-center gap-2 font-bold">
        <Smartphone aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.25} />
        Keep ARGUS open during the ride
      </p>
      <p className="mt-1">
        A website cannot share your location while the phone is locked or the app is in the background. Keep this screen open (ARGUS keeps it awake). If
        you lock it, your contacts are still alerted if you miss your arrival time.
      </p>
    </Notice>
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
      <Page>
        <Empty icon={Route} title="Plan your route first" action={<ButtonLink to="/" className="mt-2">Plan a route</ButtonLink>}>
          Choose a route on the planner, then tap Start Ride Mode.
        </Empty>
      </Page>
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

  const choice = (on) =>
    `rounded-md text-left transition-colors ${on ? 'border border-ink bg-ink text-white' : 'border border-ink/20 bg-white hover:border-ink/45'}`;
  const legend = 'mb-2 px-1 text-base font-bold';

  return (
    <div className="h-full overflow-y-auto">
      <form onSubmit={start} className="mx-auto max-w-xl space-y-6 px-4 pb-10 pt-4">
        <PageHeader
          title="Start Ride Mode"
          back="/"
          backLabel="Routes"
          intro={
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="truncate">{draft.from.name}</span>
              <ArrowRight aria-label="to" className="size-4 shrink-0" />
              <span className="truncate">{draft.to.name}</span>
            </span>
          }
        />

        {draft.routes.length > 1 && (
          <fieldset>
            <legend className={legend}>Route</legend>
            <div className="grid gap-2">
              {draft.routes.map((r, i) => {
                const band = displayBand(r);
                return (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={r.id === route.id}
                    onClick={() => setRouteId(r.id)}
                    className={`flex min-h-14 items-center gap-3 px-3 ${choice(r.id === route.id)}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="font-bold">Route {i + 1}</span>
                      {r.id === draft.recommendedId && <span className={`ml-2 text-xs font-semibold ${r.id === route.id ? 'text-white/80' : 'text-brand-700'}`}>Recommended</span>}
                      <span className={`num block text-sm ${r.id === route.id ? 'text-white/70' : 'text-ink/65'}`}>
                        {formatMin(r.durationMin)}, {formatKm(r.distanceKm)}
                        {draft.trafficLabel && `, ${routeTrafficLabel(r, draft.trafficLabel).toLowerCase()}`}
                      </span>
                    </span>
                    <span className="signage text-[2rem]" style={{ color: r.id === route.id ? band.onDark : band.hex }} aria-label={`Safety score ${Math.round(r.score)}, ${band.label}`}>
                      {Math.round(r.score)}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <fieldset>
          <legend className={legend}>How are you travelling?</legend>
          <div className="grid grid-cols-4 gap-2">
            {RIDE_TYPES.map((t) => {
              const Icon = iconFor(RIDE_ICONS, t.id);
              const on = rideType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setRideType(t.id)}
                  className={`flex h-[4.5rem] flex-col items-center justify-center gap-1 text-xs font-semibold ${choice(on)} ${on ? '' : 'text-ink/75'}`}
                >
                  <Icon aria-hidden="true" className={`size-6 ${on ? 'text-white' : 'text-ink/55'}`} strokeWidth={1.9} />
                  {t.label}
                </button>
              );
            })}
          </div>
          {modeMismatch && (
            <Notice tone="warn" className="mt-2">
              These routes were planned for {draft.profile === 'foot-walking' ? 'walking' : 'driving'}. For accurate routes,{' '}
              <Link to="/" className="font-semibold underline">
                plan again with “{rideType === 'walk' ? 'Walk' : 'Drive'}”
              </Link>
              .
            </Notice>
          )}
        </fieldset>

        {type.vehicle && (
          <fieldset className="space-y-3">
            <legend className={legend}>Vehicle details</legend>
            <p className="-mt-1 px-1 text-sm text-ink/60">Sent to your trusted contacts with the tracking link.</p>
            <div>
              <input
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value.toUpperCase())}
                onBlur={() => setVehicle((v) => normaliseVehicleNumber(v))}
                maxLength={15}
                autoCapitalize="characters"
                aria-label="Vehicle number"
                placeholder="Vehicle number, e.g. KA01AB1234"
                className={`${inputClass} text-lg font-semibold uppercase tracking-wider placeholder:font-normal placeholder:normal-case placeholder:tracking-normal`}
              />
              {vehicleWarn && <p className="mt-1.5 px-1 text-sm text-caution">That doesn't look like an Indian number plate. Please check it.</p>}
            </div>
            <input value={driver} onChange={(e) => setDriver(e.target.value)} maxLength={60} aria-label="Driver name" placeholder="Driver name (optional)" className={inputClass} />
            <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-md border border-dashed border-ink/30 bg-white px-4 py-2 hover:bg-mist/60">
              <Camera aria-hidden="true" className="size-5 shrink-0 text-brand-700" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{photo ? photo.name : 'Add a number-plate photo (optional)'}</span>
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            </label>
            {photo && (
              <Button variant="quiet" size="sm" onClick={() => setPhoto(null)} icon={X}>
                Remove photo
              </Button>
            )}
          </fieldset>
        )}

        <fieldset>
          <legend className={legend}>When do you expect to arrive?</legend>
          <p className="-mt-1 mb-2 px-1 text-sm text-ink/60">If you don't tap “Reached safely” by then, your contacts are alerted.</p>
          <div className="grid grid-cols-3 gap-2">
            {etaOptions.map((m, i) => (
              <button
                key={i}
                type="button"
                aria-pressed={etaChoice === i}
                onClick={() => setEtaChoice(i)}
                className={`flex h-16 flex-col items-center justify-center ${choice(etaChoice === i)}`}
              >
                <span className="num font-bold">{formatMin(m)}</span>
                <span className={`num text-xs ${etaChoice === i ? 'text-white/70' : 'text-ink/60'}`}>by {clock(new Date(Date.now() + m * 60000))}</span>
              </button>
            ))}
          </div>
          <label className={`mt-2 flex min-h-14 items-center gap-2 px-3 ${choice(etaChoice === 'custom')}`}>
            <input type="radio" checked={etaChoice === 'custom'} onChange={() => setEtaChoice('custom')} className="size-5 accent-white" />
            <span className="font-medium">Other</span>
            <input
              type="number"
              inputMode="numeric"
              min={TRIP.minEtaMin}
              max={TRIP.maxEtaMin}
              value={customMin}
              onFocus={() => setEtaChoice('custom')}
              onChange={(e) => setCustomMin(e.target.value)}
              aria-label="Minutes until arrival"
              placeholder="30"
              className="num ml-auto h-10 w-20 rounded-md border border-ink/20 bg-white px-2 text-center text-base text-ink focus:border-ink focus:outline-none"
            />
            <span className={etaChoice === 'custom' ? 'text-white/80' : 'text-ink/70'}>minutes</span>
          </label>
        </fieldset>

        {contacts &&
          (linked.length ? (
            <Notice tone="success">{linked.map((c) => c.name).join(', ')} will get your ride details and live tracking link on Telegram.</Notice>
          ) : (
            <Notice tone="error">
              No trusted contact has linked Telegram yet, so <b>nobody will be alerted</b>.{' '}
              <Link to="/contacts" className="font-semibold underline">
                Add contacts
              </Link>
            </Notice>
          ))}

        <KeepOpenNotice />

        {error && <Notice tone="error">{error}</Notice>}
        <div className="space-y-2">
          <Button type="submit" disabled={Boolean(busy)} block size="lg" variant="safe" icon={busy ? undefined : ShieldCheck}>
            {busy || 'Start ride'}
          </Button>
          <Fine className="text-center">Your location is shared only during this ride. Rides are deleted after 7 days.</Fine>
        </div>
      </form>
    </div>
  );
}
