// Public live tracking page for trusted contacts: /track/:token. No login.
// Reads only through /api/trip/track (never the trips table) and refreshes every 15 s.
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import RideMap from '../components/RideMap.jsx';
import { RIDE_TYPES } from '../lib/config.js';
import { fetchTrack } from '../lib/trips.js';
import { locationUrl } from '../lib/tripMonitor.js';
import { useNow } from '../hooks/useRideSensors.js';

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

  if (error) return <p className="mx-auto max-w-md p-6 text-center text-lg">{error}</p>;
  if (!data) return <p className="p-6 text-slate-500">Loading live location…</p>;

  const ride = RIDE_TYPES.find((r) => r.id === data.ride_type);

  if (!ongoing) {
    return (
      <div className="mx-auto max-w-md space-y-3 p-6 text-center">
        {data.status === 'reached' ? (
          <p className="rounded-2xl bg-green-600 p-5 text-xl font-bold text-white">
            ✅ {data.name} reached {data.dest_name} safely{data.ended_at ? ` at ${clock(data.ended_at)}` : ''}.
          </p>
        ) : (
          <p className="rounded-2xl bg-slate-200 p-5 text-lg font-semibold">{data.name} ended this ride.</p>
        )}
        <p className="text-sm text-slate-600">Live location is no longer shared. This link stops working after 7 days.</p>
      </div>
    );
  }

  const last = data.last;
  const staleMin = last ? (now - new Date(last.ts)) / 60000 : null;
  const late = new Date(data.eta) < now;

  return (
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <RideMap route={data.route} alternatives={data.alternatives ?? []} me={last} dest={data.dest} follow />
        <span className="absolute left-2 top-2 z-[1000] rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white shadow">● LIVE</span>
      </div>
      <div className="max-h-[55vh] shrink-0 space-y-2 overflow-y-auto p-3">
        {data.sos_at && <p className="rounded-xl bg-red-600 p-3 font-bold text-white">🆘 {data.name} pressed SOS at {clock(data.sos_at)}. Call now. If there is no answer, call 112.</p>}
        {data.check?.alertSent && (
          <p className="rounded-xl bg-red-100 p-3 text-sm font-semibold text-red-900">
            ⚠️ {data.check.reason === 'deviation' ? 'The ride left the planned route' : 'The ride stopped for over 5 minutes'} and the “Are you OK?” check was not answered.
          </p>
        )}
        {(data.status === 'alerted' || late) && <p className="rounded-xl bg-red-100 p-3 text-sm font-semibold text-red-900">⏰ Expected by {clock(data.eta)}, arrival not confirmed yet.</p>}

        <div className="rounded-xl bg-white p-3 shadow-sm">
          <p className="text-lg font-bold">{data.name}'s ride to {data.dest_name}</p>
          <p className="text-sm text-slate-600">From {data.source_name} · started {clock(data.started_at)} · expected by {clock(data.eta)}</p>
          <p className="mt-1">
            {ride?.icon} {ride?.label}
            {data.vehicle_number && <> · <span className="font-mono font-semibold">{data.vehicle_number}</span></>}
            {data.driver_name && <> · Driver: {data.driver_name}</>}
          </p>
          {data.photo_url && <img src={data.photo_url} alt="Number plate" className="mt-2 max-h-40 rounded-lg" />}
        </div>

        {last ? (
          <p className={`rounded-xl p-3 text-sm ${staleMin > 2 ? 'bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-700'}`}>
            Location updated {ago(last.ts, now)}.
            {staleMin > 2 && ' The phone may be locked, in the background or offline, so the location may be out of date.'}{' '}
            <a href={locationUrl(last.lat, last.lng)} target="_blank" rel="noreferrer" className="font-semibold underline">Open in Google Maps</a>
          </p>
        ) : (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No location received yet.</p>
        )}
        {offline && <p className="text-sm text-red-700">Can't reach ARGUS. Retrying…</p>}
        <a href="tel:112" className="flex h-12 items-center justify-center rounded-xl bg-slate-900 font-bold text-white">📞 Call 112 (emergency)</a>
        <p className="text-center text-xs text-slate-500">Shared with you by {data.name} through ARGUS. Updates every 15 seconds.</p>
      </div>
    </div>
  );
}
