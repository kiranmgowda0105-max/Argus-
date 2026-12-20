import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import PinPicker from '../components/PinPicker.jsx';
import { SampleBadge, StatusBadge, CategoryChip } from '../components/Badges.jsx';
import { Check, MapPin, ThumbsUp, X } from 'lucide-react';
import { Button, ButtonLink, Card, Empty, Fine, Notice, Page, Spinner } from '../components/ui.jsx';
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

  if (report === undefined) return <Page><Spinner /></Page>;
  if (report === null) {
    return (
      <Page>
        <Empty icon={MapPin} title="Report not available" action={<ButtonLink to="/" variant="secondary" className="mt-2">Back to the map</ButtonLink>}>
          It may not exist, or it is not approved yet.
        </Empty>
        {error && <Notice tone="error">{error}</Notice>}
      </Page>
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
      <div className="relative z-[1001] -mt-5 rounded-t-[20px] bg-mist">
        <div className="mx-auto max-w-xl space-y-4 px-4 pb-10 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl">
              <CategoryChip category={report.category} />
            </h1>
            <StatusBadge status={report.status} />
            {report.is_sample && <SampleBadge />}
            {own && <span className="rounded-md bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-800">Your report</span>}
          </div>
          <p className="text-sm text-ink/65">
            Reported {timeAgo(report.created_at)} ({formatDateTime(report.created_at)}). Confirmed by {report.confirm_count} user
            {report.confirm_count === 1 ? '' : 's'}.
          </p>
          {report.comment && <p className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4 leading-relaxed">{report.comment}</p>}
          {report.photo_url && (report.status === 'approved' || own || isAdmin) && (
            <img src={report.photo_url} alt="Photo of the reported place" className="max-h-80 w-full rounded-md object-cover" />
          )}

          {message && <Notice tone="success">{message}</Notice>}
          {error && <Notice tone="error">{error}</Notice>}

          <div className="space-y-1.5">
            <Button onClick={confirm} disabled={!canConfirm || busy} block size="lg" icon={confirmed ? Check : ThumbsUp}>
              {confirmed ? 'Confirmed' : 'I saw this too'}
            </Button>
            {confirmHint && <Fine className="text-center">{confirmHint}</Fine>}
          </div>

          {isAdmin && (
            <Card className="space-y-3">
              <p className="text-sm font-bold">Moderator</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="safe" disabled={busy || report.status === 'approved'} onClick={() => moderate('approved')} icon={Check}>
                  Approve
                </Button>
                <Button variant="danger" disabled={busy || report.status === 'rejected'} onClick={() => moderate('rejected')} icon={X}>
                  Reject
                </Button>
              </div>
            </Card>
          )}
          <ButtonLink to="/" variant="quiet" block>
            Back to the map
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
