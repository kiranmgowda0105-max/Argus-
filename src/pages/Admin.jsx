import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { SampleBadge, StatusBadge, CategoryChip } from '../components/Badges.jsx';
import { fetchPendingReports, fetchRecentlyModerated, setReportStatus } from '../lib/reports.js';
import { timeAgo } from '../lib/format.js';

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
  const [tab, setTab] = useState('pending');
  const [pending, setPending] = useState(null);
  const [recent, setRecent] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [p, r] = await Promise.all([fetchPendingReports(), fetchRecentlyModerated()]);
      setPending(p);
      setRecent(r);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function moderate(id, status) {
    setBusyId(id);
    setError('');
    try {
      await setReportStatus(id, status);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const list = tab === 'pending' ? pending : recent;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl p-4">
        <h1 className="mb-1 text-xl font-bold">Moderation</h1>
        <p className="mb-4 text-sm text-slate-600">
          Approve reports that describe a place, not a person. Reject anything with names, phone numbers or faces, or that looks fake.
        </p>
        <div className="mb-4 grid grid-cols-2 gap-2" role="tablist">
          {[
            ['pending', `Pending${pending ? ` (${pending.length})` : ''}`],
            ['recent', 'Recent decisions'],
          ].map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              type="button"
              onClick={() => setTab(id)}
              className={`h-12 rounded-xl border font-medium ${tab === id ? 'border-indigo-700 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {!list && <p className="text-slate-500">Loading…</p>}
        {list && list.length === 0 && (
          <p className="rounded-xl bg-white p-6 text-center text-slate-600 shadow-sm">
            {tab === 'pending' ? 'Nothing waiting for review. 🎉' : 'No decisions on user reports yet.'}
          </p>
        )}
        {list && list.length > 0 && (
          <ul className="space-y-3">
            {list.map((r) => (
              <ReportCard key={r.id} report={r} busy={busyId === r.id} onModerate={moderate} />
            ))}
          </ul>
        )}
        {tab === 'recent' && <p className="mt-3 text-xs text-slate-500">Sample data is not listed here. Reports can be re-approved or re-rejected at any time.</p>}
      </div>
    </div>
  );
}
