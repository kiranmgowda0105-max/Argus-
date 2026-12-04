// Active ride screen: live map, ETA countdown, Reached Safely, driver screen, Google Maps hand-off,
// "Are you OK?" checks, and SOS + Call 112 always visible at the bottom.
// While this screen is open it sends a location ping every 20 s (10 s after SOS).
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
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
      <div className="rounded-xl bg-red-600 p-3 text-white">
        <p className="font-bold">Expected arrival time ({clock(eta)}) has passed</p>
        <p className="text-sm">
          {status === 'alerted' ? 'Your contacts have been alerted.' : 'Your contacts will be alerted within 2 minutes.'} Tap “Reached safely” if you have arrived,
          or add time if you are still on the way.
        </p>
      </div>
    );
  }
  const m = Math.floor(left / 60);
  const s = left % 60;
  return (
    <div className="flex items-baseline justify-between rounded-xl bg-indigo-50 p-3">
      <span className="text-sm text-indigo-900">Arrive by {clock(eta)}</span>
      <span className="text-2xl font-bold tabular-nums text-indigo-900">
        {m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(s).padStart(2, '0')}`}
      </span>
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
    <section className="rounded-xl border-2 border-green-600 bg-green-50 p-3" aria-labelledby="share-contacts">
      <h2 id="share-contacts" className="font-bold text-green-900">👪 For your trusted contacts</h2>
      <p className="mb-2 text-xs text-green-900">This link shows your <b>live location</b>. Share it only with people you trust, never with the driver.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className="h-12 rounded-xl border border-slate-300 bg-white text-sm font-semibold">
          {copied ? '✓ Copied' : 'Copy tracking link'}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(`Follow my ride live on ARGUS: ${url}`)}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-sm font-semibold"
        >
          Share on WhatsApp
        </a>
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
    <section className="rounded-xl border-2 border-indigo-600 bg-indigo-50 p-3" aria-labelledby="share-driver">
      <h2 id="share-driver" className="font-bold text-indigo-900">🚘 For the driver</h2>
      <p className="mb-2 text-xs text-indigo-900">Navigation only: the route link <b>does not show your live location</b>.</p>
      <button type="button" onClick={onShowDriver} className="mb-2 h-14 w-full rounded-xl bg-indigo-700 font-semibold text-white">
        Show driver the route (big map)
      </button>
      <div className="grid grid-cols-2 gap-2">
        <a href={mapsUrl} target="_blank" rel="noreferrer" className="flex h-14 items-center justify-center rounded-xl border-2 border-indigo-700 bg-white text-center text-sm font-semibold text-indigo-800">
          Open in Google Maps
        </a>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="h-14 rounded-xl border-2 border-indigo-700 bg-white text-sm font-semibold text-indigo-800">
          Send route to driver
        </button>
      </div>
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Please follow this route (Google Maps): ${mapsUrl}`)}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-12 items-center justify-center rounded-xl bg-green-600 text-sm font-semibold text-white"
          >
            WhatsApp route
          </a>
          <button type="button" onClick={copy} className="h-12 rounded-xl border border-slate-300 bg-white text-sm font-semibold">
            {copied ? '✓ Copied' : 'Copy route link'}
          </button>
        </div>
      )}
      <p className="mt-2 text-xs text-slate-600">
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
    <div className="mx-auto h-full max-w-lg space-y-4 overflow-y-auto p-4">
      {trip.status === 'reached' ? (
        <div className="rounded-2xl bg-green-600 p-5 text-white">
          <p className="text-2xl font-bold">✅ You reached safely</p>
          <p>Your contacts were told you arrived at {trip.dest_name}{trip.ended_at ? ` at ${clock(trip.ended_at)}` : ''}. Live tracking has stopped.</p>
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-200 p-5">
          <p className="text-xl font-bold">Ride ended</p>
          <p>Live tracking has stopped and your contacts were told.</p>
        </div>
      )}
      {trip.status === 'reached' && rated === false && <RatingForm trip={trip} onDone={() => setRated(true)} />}
      {rated === true && <p className="rounded-xl bg-indigo-50 p-3 text-indigo-900">Thanks! Your rating is now part of the route scores for everyone.</p>}
      <Link to="/" className="flex h-12 items-center justify-center rounded-xl bg-indigo-700 font-semibold text-white">
        Plan another route
      </Link>
    </div>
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
  if (trip === undefined) return <p className="p-6 text-slate-500">Loading ride…</p>;
  if (trip === null) {
    return (
      <div className="p-6 text-center">
        <p className="mb-4">{error || 'Ride not found. Trips are deleted after 7 days.'}</p>
        <Link to="/" className="inline-block rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white">Plan a route</Link>
      </div>
    );
  }
  if (!ongoing) return <Ended trip={trip} />;

  const ride = RIDE_TYPES.find((r) => r.id === trip.ride_type);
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
        <span className="absolute left-2 top-2 z-[1000] rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white shadow">● LIVE</span>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {notice?.justStarted && (
          <div className="rounded-xl bg-green-50 p-3 text-sm text-green-900">
            Ride started.{' '}
            {notice.notified?.total
              ? `Tracking link sent to ${notice.notified.sent} of ${notice.notified.total} contact${notice.notified.total > 1 ? 's' : ''} on Telegram.`
              : 'No linked contacts, so nobody got the link. Share it below.'}
            <button type="button" onClick={() => setNotice(null)} className="ml-2 underline">OK</button>
          </div>
        )}
        {notice?.sos && <p className="rounded-xl bg-red-100 p-3 text-sm font-semibold text-red-900">SOS sent to {notice.notified?.sent ?? 0} contact(s). Call 112 if you are in danger.</p>}
        {trip.sos_at && !notice?.sos && <p className="rounded-xl bg-red-100 p-3 text-sm text-red-900">SOS sent at {clock(trip.sos_at)}. Location updates every 10 s.</p>}

        <Countdown eta={trip.eta} status={trip.status} />

        <div className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
          <span className="text-3xl" aria-hidden="true">{ride?.icon}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">To {trip.dest_name}</p>
            <p className="truncate text-sm text-slate-600">
              {ride?.label}
              {trip.vehicle_number && <> · <span className="font-mono">{trip.vehicle_number}</span></>}
              {trip.driver_name && <> · {trip.driver_name}</>}
            </p>
          </div>
        </div>

        <button type="button" onClick={reached} disabled={Boolean(busy)} className="h-16 w-full rounded-xl bg-green-600 text-xl font-bold text-white shadow disabled:opacity-60">
          {busy === 'reached' ? 'Telling your contacts…' : '✅ Reached safely'}
        </button>

        {geoError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{geoError}</p>}
        {pingError && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{pingError}</p>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <p className="text-xs text-slate-500">
          {position ? `GPS ±${Math.round(position.accuracy)} m` : 'Waiting for GPS…'}
          {lastPing && ` · last sent ${stale ? 'over a minute ago' : 'just now'}`}
          {wake.supported ? (wake.active ? ' · screen kept on' : ' · screen may turn off') : ' · keep the screen on yourself'}
        </p>

        {import.meta.env.DEV && <RideSimulatorPanel sim={sim} onPingNow={sendPing} />}

        <KeepOpenNotice />

        <DriverRoute mapsUrl={mapsUrl} onShowDriver={() => setShowDriver(true)} />

        <ShareTracking url={trackUrl} />

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => act('extend', { minutes: 15 }, 'extend')} disabled={Boolean(busy)} className="h-12 rounded-xl border border-slate-300 bg-white font-semibold disabled:opacity-60">
            {busy === 'extend' ? 'Updating…' : trip.status === 'alerted' ? "I'm OK, +15 min" : '+15 min to ETA'}
          </button>
          <button type="button" onClick={cancel} disabled={Boolean(busy)} className="h-12 rounded-xl border border-slate-300 bg-white font-medium text-slate-700 disabled:opacity-60">
            End ride
          </button>
        </div>
        <button type="button" onClick={() => navigate('/contacts')} className="w-full py-2 text-sm text-indigo-700 underline">
          Manage trusted contacts
        </button>
      </div>

      <EmergencyBar tripId={id} position={position} onSent={load} />
    </div>
  );
}
