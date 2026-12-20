import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SampleBadge, StatusBadge, CategoryChip } from '../components/Badges.jsx';
import { fetchPendingReports, fetchRecentlyModerated, setReportStatus } from '../lib/reports.js';
import { fetchPendingPlaces, setPlaceStatus, PLACE_TYPES } from '../lib/places.js';
import { timeAgo } from '../lib/format.js';

function PlaceCard({ place, busy, onModerate }) {
  const mapUrl = `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=18/${place.lat}/${place.lng}`;
  return (
    <li className="rounded-xl bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">{PLACE_TYPES[place.type]?.icon} {place.name}</span>
        <StatusBadge status={place.status} />
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {PLACE_TYPES[place.type]?.label} · added {timeAgo(place.created_at)} · {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
      </p>
      <div className="mt-1 flex gap-4 text-sm font-semibold text-indigo-700">
        <Link to={`/places/${place.id}`}>Open →</Link>
        <a href={mapUrl} target="_blank" rel="noopener noreferrer">Check on OpenStreetMap ↗</a>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => onModerate(place.id, 'approved')} className="h-12 rounded-xl bg-green-700 font-semibold text-white disabled:opacity-40">Approve</button>
        <button type="button" disabled={busy} onClick={() => onModerate(place.id, 'rejected')} className="h-12 rounded-xl bg-red-700 font-semibold text-white disabled:opacity-40">Reject</button>
      </div>
    </li>
  );
}

function ReportCard({ report, busy, onModerate }) {
  return (
    <li className="rounded-xl bg-white p-4 shadow-sm">
      <div className="flex gap-3">
        {report.photo_url && <img src={report.photo_url} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryChip category={report.category} />
            <StatusBadge status={report.status} />
            {report.is_sample && <SampleBadge />}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {timeAgo(report.created_at)} · {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
          </p>
          {report.comment && <p className="mt-1 line-clamp-3 text-sm">{report.comment}</p>}
          <Link to={`/reports/${report.id}`} className="mt-1 inline-block text-sm font-semibold text-indigo-700">Open on map →</Link>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" disabled={busy || report.status === 'approved'} onClick={() => onModerate(report.id, 'approved')} className="h-12 rounded-xl bg-green-700 font-semibold text-white disabled:opacity-40">Approve</button>
        <button type="button" disabled={busy || report.status === 'rejected'} onClick={() => onModerate(report.id, 'rejected')} className="h-12 rounded-xl bg-red-700 font-semibold text-white disabled:opacity-40">Reject</button>
      </div>
    </li>
  );
}

export default function Admin() {
  const [params, setParams] = useSearchParams();
  const tab = ['pending', 'places', 'recent'].includes(params.get('tab')) ? params.get('tab') : 'pending';
  const setTab = (t) => setParams(t === 'pending' ? {} : { tab: t }, { replace: true });
  const [pending, setPending] = useState(null);
  const [places, setPlaces] = useState(null);
  const [recent, setRecent] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [p, pl, r] = await Promise.all([fetchPendingReports(), fetchPendingPlaces(), fetchRecentlyModerated()]);
      setPending(p);
      setPlaces(pl);
      setRecent(r);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function moderate(id, status, kind = 'report') {
    setBusyId(id);
    setError('');
    try {
      await (kind === 'place' ? setPlaceStatus(id, status) : setReportStatus(id, status));
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const list = tab === 'pending' ? pending : tab === 'places' ? places : recent;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl p-4">
        <div className="mb-1 flex items-center gap-3">
          <h1 className="flex-1 text-xl font-bold">Moderation</h1>
          <Link to="/admin/stats" className="flex h-10 items-center rounded-xl border border-indigo-700 px-3 text-sm font-semibold text-indigo-700">📊 Statistics & CSV</Link>
        </div>
        <p className="mb-4 text-sm text-slate-600">
          Approve reports and places that describe a place, not a person. Reject anything with names, phone numbers or faces, private homes, or that looks fake.
        </p>
        <div className="mb-4 grid grid-cols-3 gap-2" role="tablist">
          {[
            ['pending', `Reports${pending ? ` (${pending.length})` : ''}`],
            ['places', `Places${places ? ` (${places.length})` : ''}`],
            ['recent', 'Recent'],
          ].map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-12 rounded-xl border text-sm font-medium ${tab === id ? 'border-indigo-700 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {!list && <p className="text-slate-500">Loading…</p>}
        {list && list.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-slate-600 shadow-sm">
            {tab === 'recent' ? 'No decisions on user reports yet.' : 'Nothing waiting for review. 🎉'}
          </p>
        )}
        {list && list.length > 0 && (
          <ul className="space-y-3">
            {tab === 'places'
              ? list.map((p) => <PlaceCard key={p.id} place={p} busy={busyId === p.id} onModerate={(id, st) => moderate(id, st, 'place')} />)
              : list.map((r) => <ReportCard key={r.id} report={r} busy={busyId === r.id} onModerate={moderate} />)}
          </ul>
        )}
        {tab === 'recent' && <p className="mt-3 text-xs text-slate-500">Sample data is not listed here. Reports can be re-approved or re-rejected at any time.</p>}
      </div>
    </div>
  );
}
