// Ride Mode home (bottom tab "Ride"): goes straight to the ongoing ride, otherwise explains the steps.
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { RIDE_TYPES } from '../lib/config.js';
import { fetchOngoingTrip, fetchRecentTrips } from '../lib/trips.js';
import { listContacts, isLinked } from '../lib/contacts.js';
import { formatDateTime } from '../lib/format.js';

const STATUS = {
  reached: ['Reached', 'bg-green-100 text-green-800'],
  cancelled: ['Ended', 'bg-slate-200 text-slate-700'],
  alerted: ['Alerted', 'bg-red-100 text-red-800'],
  active: ['Active', 'bg-indigo-100 text-indigo-800'],
};

export default function Ride() {
  const [ongoing, setOngoing] = useState(undefined);
  const [trips, setTrips] = useState([]);
  const [linked, setLinked] = useState(null);

  useEffect(() => {
    fetchOngoingTrip().then((t) => setOngoing(t ?? null)).catch(() => setOngoing(null));
    fetchRecentTrips().then(setTrips).catch(() => {});
    listContacts().then((c) => setLinked(c.filter(isLinked).length)).catch(() => setLinked(0));
  }, []);

  if (ongoing === undefined) return <p className="p-6 text-slate-500">Loading…</p>;
  if (ongoing) return <Navigate to={`/trip/${ongoing.id}`} replace />;

  const Step = ({ n, done, title, children }) => (
    <li className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm">
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold ${done ? 'bg-green-600 text-white' : 'bg-indigo-100 text-indigo-800'}`}>{done ? '✓' : n}</span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <div className="text-sm text-slate-700">{children}</div>
      </div>
    </li>
  );

  return (
    <div className="mx-auto h-full max-w-lg space-y-4 overflow-y-auto p-4">
      <div>
        <h1 className="text-2xl font-bold">Ride Mode</h1>
        <p className="text-slate-700">For cabs, autos, bike taxis or walking: your family can follow the ride live and is alerted if something seems wrong.</p>
      </div>
      <ol className="space-y-3">
        <Step n={1} done={linked > 0} title="Add trusted contacts">
          {linked > 0 ? `${linked} contact${linked > 1 ? 's' : ''} linked on Telegram. ` : 'Parents or guardians link once through Telegram. '}
          <Link to="/contacts" className="font-semibold text-indigo-700 underline">{linked > 0 ? 'Manage' : 'Add contacts'}</Link>
        </Step>
        <Step n={2} title="Plan your route">
          Pick the route you want the driver to follow. <Link to="/" className="font-semibold text-indigo-700 underline">Plan a route</Link>
        </Step>
        <Step n={3} title="Start the ride">
          Tap <b>Start Ride Mode</b> under the routes, add the vehicle number and your expected arrival time.
        </Step>
      </ol>
      <div className="rounded-2xl bg-slate-100 p-4 text-sm text-slate-700">
        <p className="mb-1 font-semibold">During the ride ARGUS:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>shares your live location with your contacts (every 20 seconds, only while the ride is on)</li>
          <li>asks “Are you OK?” if the ride goes more than 300 m away from all suggested routes, or stops for 5+ minutes away from your destination; no answer in 2 minutes alerts your contacts</li>
          <li>alerts your contacts if you don't tap “Reached safely” by your arrival time</li>
          <li>keeps <b>SOS</b> and <b>Call 112</b> on screen at all times</li>
        </ul>
      </div>
      {trips.length > 0 && (
        <div>
          <h2 className="mb-2 font-semibold">Recent rides (deleted after 7 days)</h2>
          <ul className="space-y-2">
            {trips.map((t) => {
              const [label, cls] = STATUS[t.status] ?? [t.status, ''];
              return (
                <li key={t.id}>
                  <Link to={`/trip/${t.id}`} className="flex items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
                    <span className="text-2xl" aria-hidden="true">{RIDE_TYPES.find((r) => r.id === t.ride_type)?.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.dest_name}</span>
                      <span className="text-xs text-slate-500">{formatDateTime(t.started_at)}</span>
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
