// Public live tracking page for trusted contacts: /track/:token. No login.
// Reads only through /api/trip/track (never the trips table) and refreshes every 15 s.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import RideMap from '../components/RideMap.jsx';
import { RIDE_TYPES } from '../lib/config.js';
import { fetchTrack } from '../lib/trips.js';
import { locationUrl } from '../lib/tripMonitor.js';
import { useNow } from '../hooks/useRideSensors.js';
import { CircleCheck, Radio, Siren } from 'lucide-react';
import { Empty, Fine, Notice, Page, Spinner } from '../components/ui.jsx';
import { Call112 } from '../components/HelpParts.jsx';
import { RIDE_ICONS, iconFor } from '../components/icons.js';

const REFRESH_MS = 15000;
const clock = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

function ago(iso, now) {
  const s = Math.max(0, Math.round((now - new Date(iso)) / 1000));
  if (s < 60) return `${s} s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`;
}

export default function Track() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const now = useNow(5000);

  const load = useCallback(async () => {
    try {
      setData(await fetchTrack(token));
      setOffline(false);
    } catch (err) {
      if (err.status === 404) setError(err.message);
      else setOffline(true);
    }
  }, [token]);

  const ongoing = !data || ['active', 'alerted'].includes(data.status);
  useEffect(() => {
    load();
    if (!ongoing) return;
    const id = setInterval(load, REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load, ongoing]);

  if (error) {
    return (
      <Page>
        <Empty icon={Radio} title="This tracking link has expired">{error}</Empty>
      </Page>
    );
  }
  if (!data) return <Page><Spinner label="Loading live location…" /></Page>;

  const ride = RIDE_TYPES.find((r) => r.id === data.ride_type);
  const RideIcon = iconFor(RIDE_ICONS, data.ride_type);

  if (!ongoing) {
    return (
      <Page>
        {data.status === 'reached' ? (
          <div className="-mx-4 bg-safe px-4 py-5 text-white sm:mx-0 sm:rounded-md">
            <CircleCheck aria-hidden="true" className="mb-2 size-9" />
            <p className="text-xl font-bold leading-snug">
              {data.name} reached {data.dest_name} safely{data.ended_at ? ` at ${clock(data.ended_at)}` : ''}.
            </p>
          </div>
        ) : (
          <div className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-5">
            <p className="text-lg font-bold">{data.name} ended this ride.</p>
          </div>
        )}
        <Fine className="text-center">Live location is no longer shared. This link stops working after 7 days.</Fine>
      </Page>
    );
  }

  const last = data.last;
  const staleMin = last ? (now - new Date(last.ts)) / 60000 : null;
  const late = new Date(data.eta) < now;

  return (
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <RideMap route={data.route} alternatives={data.alternatives ?? []} me={last} dest={data.dest} follow />
        <span className="absolute left-3 top-3 z-[1000] inline-flex items-center gap-2 rounded-md border border-ink/15 bg-white py-1.5 pl-2.5 pr-3 text-sm font-semibold text-ink shadow-[var(--shadow-float)]">
          <span className="relative flex size-2.5" aria-hidden="true">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-signal opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2.5 rounded-full bg-signal" />
          </span>
          Live location
        </span>
      </div>
      <div className="relative z-[1001] -mt-4 max-h-[58vh] shrink-0 overflow-y-auto rounded-t-[20px] bg-mist shadow-[var(--shadow-sheet)]">
        <div className="mx-auto max-w-xl space-y-3 px-4 pt-5" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}>
          {data.sos_at && (
            <div className="-mx-4 flex gap-3 bg-signal px-4 py-4 text-white sm:mx-0 sm:rounded-md" role="alert">
              <Siren aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
              <p className="font-bold leading-snug">
                {data.name} pressed SOS at {clock(data.sos_at)}. Call them now. If there is no answer, call 112.
              </p>
            </div>
          )}
          {data.check?.alertSent && (
            <Notice tone="error">
              <b>{data.check.reason === 'deviation' ? 'The ride left the planned route' : 'The ride stopped for over 5 minutes'}</b> and the “Are you OK?”
              check was not answered.
            </Notice>
          )}
          {(data.status === 'alerted' || late) && (
            <Notice tone="error">
              <b>Expected by {clock(data.eta)}</b>, arrival not confirmed yet.
            </Notice>
          )}

          <div className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4">
            <p className="text-lg font-bold leading-snug">
              {data.name}'s ride to {data.dest_name}
            </p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              <dt className="text-ink/55">From</dt>
              <dd className="min-w-0 truncate">{data.source_name}</dd>
              <dt className="text-ink/55">Started</dt>
              <dd className="num">{clock(data.started_at)}</dd>
              <dt className="text-ink/55">Expected by</dt>
              <dd className="num font-semibold">{clock(data.eta)}</dd>
              <dt className="text-ink/55">Travelling by</dt>
              <dd className="flex items-center gap-1.5">
                <RideIcon aria-hidden="true" className="size-4 text-brand-700" />
                {ride?.label}
              </dd>
              {data.vehicle_number && (
                <>
                  <dt className="text-ink/55">Vehicle</dt>
                  <dd className="font-bold tracking-wider">{data.vehicle_number}</dd>
                </>
              )}
              {data.driver_name && (
                <>
                  <dt className="text-ink/55">Driver</dt>
                  <dd>{data.driver_name}</dd>
                </>
              )}
            </dl>
            {data.photo_url && <img src={data.photo_url} alt="Number plate" className="mt-3 max-h-40 rounded-md" />}
          </div>

          {last ? (
            <Notice tone={staleMin > 2 ? 'warn' : 'info'}>
              Location updated {ago(last.ts, now)}.
              {staleMin > 2 && ' The phone may be locked, in the background or offline, so the location may be out of date.'}{' '}
              <a href={locationUrl(last.lat, last.lng)} target="_blank" rel="noreferrer" className="font-semibold underline">
                Open in Google Maps
              </a>
            </Notice>
          ) : (
            <Notice tone="warn">No location received yet.</Notice>
          )}
          {offline && <Notice tone="error">Can't reach ARGUS. Retrying…</Notice>}
          <Call112 />
          <Fine className="text-center">Shared with you by {data.name} through ARGUS. Updates every 15 seconds.</Fine>
        </div>
      </div>
    </div>
  );
}
