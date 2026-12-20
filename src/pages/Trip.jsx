// Active ride screen: live map, ETA countdown, Reached Safely, driver screen, Google Maps hand-off,
// "Are you OK?" checks, and SOS + Call 112 always visible at the bottom.
// While this screen is open it sends a location ping every 20 s (10 s after SOS).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check, CircleCheck, Clock, Copy, Locate, Map as MapIcon, MessageCircle, Navigation, Radio, Route, Send, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { Button, ButtonLink, Empty, Notice, Page, Spinner } from '../components/ui.jsx';
import { RIDE_ICONS, iconFor } from '../components/icons.js';
import RideMap from '../components/RideMap.jsx';
import EmergencyBar from '../components/EmergencyBar.jsx';
import AreYouOk from '../components/AreYouOk.jsx';
import DriverScreen from '../components/DriverScreen.jsx';
import RatingForm from '../components/RatingForm.jsx';
import RideSimulatorPanel, { useRideSimulator } from '../components/RideSimulator.jsx';
import { KeepOpenNotice } from './RideStart.jsx';
import { RIDE_TYPES, TRIP } from '../lib/config.js';
import { ONGOING, fetchTrip, tripAction, sendSos, hasRated } from '../lib/trips.js';
import { pickWaypoints, googleMapsUrl, travelModeFor } from '../lib/tripMonitor.js';
import { useGeolocation, useWakeLock, useNow } from '../hooks/useRideSensors.js';

const clock = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

function checkFromRow(t) {
  if (!t.check_started_at) return null;
  return {
    reason: t.check_reason,
    startedAt: t.check_started_at,
    deadline: new Date(new Date(t.check_started_at).getTime() + TRIP.checkTimeoutSec * 1000).toISOString(),
    alertSent: t.check_alert_sent,
  };
}

function Countdown({ eta, status }) {
  const now = useNow(1000);
  const left = Math.round((new Date(eta) - now) / 1000);
  if (status === 'alerted' || left <= 0) {
    return (
      <div className="-mx-4 bg-risk px-4 py-4 text-white sm:mx-0 sm:rounded-md" role="alert">
        <p className="font-bold">Your expected arrival time ({clock(eta)}) has passed</p>
        <p className="mt-1 text-sm leading-snug text-white/90">
          {status === 'alerted' ? 'Your contacts have been alerted.' : 'Your contacts will be alerted within 2 minutes.'} Tap “Reached safely” if you have
          arrived, or add time if you are still on the way.
        </p>
      </div>
    );
  }
  const m = Math.floor(left / 60);
  const s = left % 60;
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <p className="text-sm font-semibold text-ink/60">Time left</p>
        <p className="signage mt-1 text-[4.5rem]">
          {m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(s).padStart(2, '0')}`}
        </p>
      </div>
      <p className="pb-0.5 text-right text-sm text-ink/65">
        Arrive by
        <span className="signage mt-1 block text-[2rem] text-ink">{clock(eta)}</span>
      </p>
    </div>
  );
}

function ShareTracking({ url }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this tracking link:', url);
    }
  }
  return (
    <section className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4" aria-labelledby="share-contacts">
      <h2 id="share-contacts" className="flex items-center gap-2 font-bold">
        <Users aria-hidden="true" className="size-5 text-brand-700" />
        Share with trusted contacts
      </h2>
      <p className="mb-3 mt-1 text-sm leading-snug text-ink/65">
        This link shows your <b className="text-ink">live location</b>. Share it only with people you trust, never with the driver.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={copy} icon={copied ? Check : Copy} className="text-sm">
          {copied ? 'Copied' : 'Copy link'}
        </Button>
        <ButtonLink href={`https://wa.me/?text=${encodeURIComponent(`Follow my ride live on ARGUS: ${url}`)}`} external variant="secondary" icon={MessageCircle} className="text-sm">
          WhatsApp
        </ButtonLink>
      </div>
    </section>
  );
}

// Driver hand-off: ONLY the Google Maps route link (same safe route with waypoints).
// Never includes the tracking link, the user's name or anything that reveals live location.
function DriverRoute({ mapsUrl, onShowDriver }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(mapsUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Copy this route link:', mapsUrl);
    }
  }
  return (
    <section className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4" aria-labelledby="share-driver">
      <h2 id="share-driver" className="flex items-center gap-2 font-bold">
        <Navigation aria-hidden="true" className="size-5 text-brand-700" />
        Route for the driver
      </h2>
      <p className="mb-3 mt-1 text-sm leading-snug text-ink/65">
        Navigation only: the route link <b className="text-ink">does not show your live location</b>.
      </p>
      <Button onClick={onShowDriver} block icon={Smartphone}>
        Show the driver the route
      </Button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <ButtonLink href={mapsUrl} external variant="secondary" icon={MapIcon} className="text-sm">
          Google Maps
        </ButtonLink>
        <Button variant="secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open} icon={Send} className="text-sm">
          Send to driver
        </Button>
      </div>
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <ButtonLink
            href={`https://wa.me/?text=${encodeURIComponent(`Please follow this route (Google Maps): ${mapsUrl}`)}`}
            external
            variant="safe"
            icon={MessageCircle}
            className="text-sm"
          >
            WhatsApp
          </ButtonLink>
          <Button variant="secondary" onClick={copy} icon={copied ? Check : Copy} className="text-sm">
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-ink/60">
        The link opens the same safe route (through up to 3 points on it). Opening Google Maps on <b>this</b> phone pauses ARGUS tracking: come back to ARGUS
        straight after, or send the link to the driver's phone instead.
      </p>
    </section>
  );
}

function Ended({ trip }) {
  const [rated, setRated] = useState(null);
  useEffect(() => {
    if (trip.status === 'reached') hasRated(trip.id).then(setRated);
  }, [trip.id, trip.status]);
  return (
    <Page>
      {trip.status === 'reached' ? (
        <div className="-mx-4 bg-safe px-4 py-5 text-white sm:mx-0 sm:rounded-md">
          <CircleCheck aria-hidden="true" className="mb-2 size-9" strokeWidth={2} />
          <p className="display text-[2rem]">You reached safely</p>
          <p className="mt-1 leading-snug text-white/90">
            Your contacts were told you arrived at {trip.dest_name}
            {trip.ended_at ? ` at ${clock(trip.ended_at)}` : ''}. Live tracking has stopped.
          </p>
        </div>
      ) : (
        <div className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-5">
          <p className="text-xl font-bold">Ride ended</p>
          <p className="mt-1 text-ink/70">Live tracking has stopped and your contacts were told.</p>
        </div>
      )}
      {trip.status === 'reached' && rated === false && <RatingForm trip={trip} onDone={() => setRated(true)} />}
      {rated === true && <Notice tone="success">Thanks. Your rating now counts towards route scores for everyone.</Notice>}
      <ButtonLink to="/" block icon={Route}>
        Plan another route
      </ButtonLink>
    </Page>
  );
}

export default function Trip() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [trip, setTrip] = useState(undefined); // undefined = loading, null = not found
  const [check, setCheck] = useState(null);
  const [dismissedCheck, setDismissedCheck] = useState(null); // startedAt of a check answered with SOS
  const [notice, setNotice] = useState(location.state?.justStarted ? location.state : null);
  const [pingError, setPingError] = useState('');
  const [lastPing, setLastPing] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [showDriver, setShowDriver] = useState(false);

  const ongoing = Boolean(trip && ONGOING.includes(trip.status));
  // Dev only: simulated movement replaces the real GPS (see RideSimulator.jsx).
  const sim = useRideSimulator(import.meta.env.DEV ? trip?.route_geometry : null);
  const geo = useGeolocation(ongoing && !sim.enabled);
  const position = sim.enabled ? sim.position : geo.position;
  const geoError = sim.enabled ? '' : geo.error;
  const wake = useWakeLock(ongoing);
  const posRef = useRef(null);
  posRef.current = position;

  const load = useCallback(async () => {
    try {
      const t = await fetchTrip(id);
      setTrip(t);
      if (t) setCheck(checkFromRow(t));
    } catch (err) {
      setError(err.message);
      setTrip(null);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  // Apply the short trip summary returned by every /api/trip/* call.
  const apply = useCallback((s) => {
    if (!s) return;
    setTrip((t) => (t ? { ...t, status: s.status, eta: s.eta, alert_sent: s.alert_sent, sos_at: s.sos_at } : t));
    setCheck(s.check);
  }, []);

  // --- Location pings -------------------------------------------------------
  const sendPing = useCallback(async () => {
    const p = posRef.current;
    if (!p) return;
    try {
      const r = await tripAction('ping', id, { lat: p.lat, lng: p.lng, accuracy: p.accuracy });
      apply(r.trip);
      setPingError('');
      setLastPing(Date.now());
    } catch (err) {
      if (err.status === 409) load(); // ended on another device
      else setPingError(err.status ? err.message : 'No internet connection. Retrying…');
    }
  }, [id, apply, load]);

  const hasFix = Boolean(position);
  useEffect(() => {
    if (!ongoing || !hasFix) return;
    sendPing(); // first fix: send straight away
    const every = (trip.sos_at ? TRIP.sosPingSec : TRIP.pingSec) * 1000;
    const timer = setInterval(sendPing, every);
    const onVisible = () => document.visibilityState === 'visible' && sendPing();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ongoing, hasFix, trip?.sos_at, sendPing]);

  // --- Actions --------------------------------------------------------------
  async function act(action, extra, label) {
    setBusy(label);
    setError('');
    try {
      const r = await tripAction(action, id, extra);
      apply(r.trip);
      if (action === 'reached' || action === 'cancel') await load();
      return r;
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  async function reached() {
    if (!window.confirm('Mark this ride as reached? Your contacts will be told you arrived safely.')) return;
    await act('reached', {}, 'reached');
  }
  async function cancel() {
    if (!window.confirm('End this ride without arriving? Live tracking stops and your contacts are told.')) return;
    await act('cancel', {}, 'cancel');
  }
  async function sosFromCheck() {
    setDismissedCheck(check?.startedAt);
    const p = posRef.current;
    try {
      const r = await sendSos({ tripId: id, lat: p?.lat, lng: p?.lng, accuracy: p?.accuracy });
      setNotice({ sos: true, notified: r });
    } catch (err) {
      setError(`SOS failed: ${err.message}. Call 112.`);
    }
    load();
  }

  // --- Render ---------------------------------------------------------------
  if (trip === undefined) return <Page><Spinner label="Loading ride…" /></Page>;
  if (trip === null) {
    return (
      <Page>
        <Empty icon={ShieldCheck} title="Ride not found" action={<ButtonLink to="/" className="mt-2">Plan a route</ButtonLink>}>
          {error || 'Rides are deleted after 7 days.'}
        </Empty>
      </Page>
    );
  }
  if (!ongoing) return <Ended trip={trip} />;

  const ride = RIDE_TYPES.find((r) => r.id === trip.ride_type);
  const RideIcon = iconFor(RIDE_ICONS, trip.ride_type);
  const trackUrl = `${window.location.origin}/track/${trip.share_token}`;
  const dest = { lat: trip.dest_lat, lng: trip.dest_lng };
  const mapsUrl = googleMapsUrl({
    destination: [trip.dest_lng, trip.dest_lat],
    waypoints: pickWaypoints(trip.route_geometry, trip.alt_geometries ?? [], { from: position }),
    travelmode: travelModeFor(trip.ride_type),
  });
  const showCheck = check && check.startedAt !== dismissedCheck;
  const stale = lastPing && Date.now() - lastPing > 3 * TRIP.pingSec * 1000;

  return (
    <div className="flex h-full flex-col">
      {showCheck && (
        <AreYouOk check={check} busy={busy === 'ok'} onOk={() => act('ok', {}, 'ok')} onSos={sosFromCheck} onTimeout={sendPing} />
      )}
      {showDriver && <DriverScreen trip={trip} me={position} mapsUrl={mapsUrl} onClose={() => setShowDriver(false)} />}

      <div className="relative h-[34vh] shrink-0">
        <RideMap route={trip.route_geometry} alternatives={trip.alt_geometries ?? []} me={position} dest={dest} />
        <span className="absolute left-3 top-3 z-[1000] inline-flex items-center gap-2 rounded-md border border-ink/15 bg-white py-1.5 pl-2.5 pr-3 text-sm font-semibold text-ink shadow-[var(--shadow-float)]">
          <span className="relative flex size-2.5" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-signal opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2.5 rounded-full bg-signal" />
          </span>
          Live: your contacts can follow you
        </span>
      </div>

      <div className="relative z-[1001] -mt-4 min-h-0 flex-1 overflow-y-auto rounded-t-[20px] bg-mist shadow-[var(--shadow-sheet)]">
        <div className="mx-auto max-w-xl space-y-4 px-4 pb-6 pt-5">
          {notice?.justStarted && (
            <Notice tone="success">
              <div className="flex items-start gap-2">
                <span className="flex-1">
                  Ride started.{' '}
                  {notice.notified?.total
                    ? `Tracking link sent to ${notice.notified.sent} of ${notice.notified.total} contact${notice.notified.total > 1 ? 's' : ''} on Telegram.`
                    : 'No linked contacts, so nobody got the link. Share it below.'}
                </span>
                <button type="button" onClick={() => setNotice(null)} className="-my-1 min-h-8 rounded-lg px-2 font-semibold underline">
                  OK
                </button>
              </div>
            </Notice>
          )}
          {notice?.sos && <Notice tone="error">SOS sent to {notice.notified?.sent ?? 0} contact(s). Call 112 if you are in danger.</Notice>}
          {trip.sos_at && !notice?.sos && <Notice tone="error">SOS sent at {clock(trip.sos_at)}. Your location now updates every 10 seconds.</Notice>}

          <Countdown eta={trip.eta} status={trip.status} />

          <div className="-mx-4 flex items-center gap-3 border-y border-line bg-white px-4 py-3 sm:mx-0 sm:rounded-md sm:border-x">
            <RideIcon aria-hidden="true" className="size-6 shrink-0 text-brand-700" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">To {trip.dest_name}</p>
              <p className="truncate text-sm text-ink/65">
                {[ride?.label, trip.vehicle_number, trip.driver_name].filter(Boolean).join(', ')}
              </p>
            </div>
          </div>

          <Button onClick={reached} disabled={Boolean(busy)} block size="lg" variant="safe" icon={CircleCheck} className="h-16 text-xl">
            {busy === 'reached' ? 'Telling your contacts…' : 'Reached safely'}
          </Button>

          {geoError && <Notice tone="error">{geoError}</Notice>}
          {pingError && <Notice tone="error">{pingError}</Notice>}
          {error && <Notice tone="error">{error}</Notice>}

          <ul className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-xs text-ink/60">
            <li className="inline-flex items-center gap-1.5">
              <Locate aria-hidden="true" className="size-3.5" />
              {position ? `GPS accurate to ${Math.round(position.accuracy)} m` : 'Waiting for GPS…'}
            </li>
            {lastPing && (
              <li className={`inline-flex items-center gap-1.5 ${stale ? 'font-semibold text-risk' : ''}`}>
                <Radio aria-hidden="true" className="size-3.5" />
                Location sent {stale ? 'over a minute ago' : 'just now'}
              </li>
            )}
            <li className="inline-flex items-center gap-1.5">
              <Smartphone aria-hidden="true" className="size-3.5" />
              {wake.supported ? (wake.active ? 'Screen kept on' : 'Screen may turn off') : 'Keep the screen on yourself'}
            </li>
          </ul>

          {import.meta.env.DEV && <RideSimulatorPanel sim={sim} onPingNow={sendPing} />}

          <KeepOpenNotice />

          <ShareTracking url={trackUrl} />

          <DriverRoute mapsUrl={mapsUrl} onShowDriver={() => setShowDriver(true)} />

          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => act('extend', { minutes: 15 }, 'extend')} disabled={Boolean(busy)} icon={Clock}>
              {busy === 'extend' ? 'Updating…' : trip.status === 'alerted' ? "I'm OK, +15 min" : 'Add 15 min'}
            </Button>
            <Button variant="danger" onClick={cancel} disabled={Boolean(busy)}>
              End ride
            </Button>
          </div>
          <Button variant="quiet" block onClick={() => navigate('/contacts')} icon={Users} className="text-sm">
            Manage trusted contacts
          </Button>
        </div>
      </div>

      <EmergencyBar tripId={id} position={position} onSent={load} />
    </div>
  );
}
