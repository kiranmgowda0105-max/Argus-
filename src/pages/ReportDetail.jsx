import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PinPicker from '../components/PinPicker.jsx';
import { SampleBadge, StatusBadge, CategoryChip } from '../components/Badges.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { fetchReport, hasConfirmed, confirmReport, setReportStatus } from '../lib/reports.js';
import { timeAgo, formatDateTime } from '../lib/format.js';

export default function ReportDetail() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const [report, setReport] = useState(undefined); // undefined = loading, null = not found
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchReport(id), hasConfirmed(id)])
      .then(([r, c]) => {
        if (cancelled) return;
        setReport(r);
        setConfirmed(c);
      })
      .catch((err) => !cancelled && (setError(err.message), setReport(null)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      await confirmReport(id);
      setConfirmed(true);
      setReport(await fetchReport(id)); // confirm_count is updated by a database trigger
      setMessage('Thanks for confirming. Confirmed reports count a little more in route scores.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function moderate(status) {
    setBusy(true);
    setError('');
    try {
      await setReportStatus(id, status);
      setReport(await fetchReport(id));
      setMessage(status === 'approved' ? 'Approved: now on the heatmap and in route scores.' : 'Rejected: hidden from everyone except the reporter.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (report === undefined) return <p className="p-6 text-slate-500">Loading…</p>;
  if (report === null) {
    return (
      <div className="mx-auto max-w-md p-6">
        <h1 className="mb-2 text-xl font-bold">Report not available</h1>
        <p className="text-slate-700">It may not exist, or it is not approved yet.</p>
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
        <Link to="/" className="mt-5 inline-block font-semibold text-indigo-700">Back to the map</Link>
      </div>
    );
  }

  const own = report.created_by === user.id;
  const canConfirm = report.status === 'approved' && !own && !confirmed;
  const confirmHint = own
    ? 'You reported this, so you can’t confirm it.'
    : report.status !== 'approved'
      ? 'Reports can be confirmed once a moderator approves them.'
      : confirmed
        ? 'You confirmed this report.'
        : '';

  return (
    <div className="h-full overflow-y-auto">
      <div className="h-52 md:h-72">
        <PinPicker pin={{ lat: report.lat, lng: report.lng }} />
      </div>
      <div className="mx-auto max-w-xl space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <CategoryChip category={report.category} />
          <StatusBadge status={report.status} />
          {report.is_sample && <SampleBadge />}
          {own && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800">Your report</span>}
        </div>
        <p className="text-sm text-slate-600">
          Reported {timeAgo(report.created_at)} ({formatDateTime(report.created_at)}) · confirmed by {report.confirm_count} user{report.confirm_count === 1 ? '' : 's'}
        </p>
        {report.comment && <p className="rounded-xl bg-white p-4 shadow-sm">{report.comment}</p>}
        {report.photo_url && (report.status === 'approved' || own || isAdmin) && (
          <img src={report.photo_url} alt="Photo of the reported place" className="max-h-80 w-full rounded-xl object-cover" />
        )}

        {message && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-900">{message}</p>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        <div>
          <button
            type="button"
            onClick={confirm}
            disabled={!canConfirm || busy}
            className="h-12 w-full rounded-xl bg-indigo-700 text-lg font-semibold text-white disabled:bg-slate-300 disabled:text-slate-600"
          >
            {confirmed ? '✓ Confirmed' : 'I saw this too: confirm'}
          </button>
          {confirmHint && <p className="mt-1 text-center text-xs text-slate-500">{confirmHint}</p>}
        </div>

        {isAdmin && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="mb-2 text-sm font-semibold text-amber-900">Moderator</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy || report.status === 'approved'} onClick={() => moderate('approved')} className="h-12 rounded-xl bg-green-700 font-semibold text-white disabled:opacity-40">Approve</button>
              <button type="button" disabled={busy || report.status === 'rejected'} onClick={() => moderate('rejected')} className="h-12 rounded-xl bg-red-700 font-semibold text-white disabled:opacity-40">Reject</button>
            </div>
          </div>
        )}
        <Link to="/" className="block py-2 text-center font-semibold text-indigo-700">Back to the map</Link>
      </div>
    </div>
  );
}
