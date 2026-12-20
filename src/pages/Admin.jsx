import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { SampleBadge, StatusBadge, CategoryChip } from '../components/Badges.jsx';
import { fetchPendingReports, fetchRecentlyModerated, setReportStatus } from '../lib/reports.js';
import { fetchPendingPlaces, setPlaceStatus, PLACE_TYPES } from '../lib/places.js';
import { timeAgo } from '../lib/format.js';
import { BarChart3, Check, CircleCheck, ExternalLink, X } from 'lucide-react';
import { Button, ButtonLink, Empty, Fine, Notice, Page, PageHeader, Spinner } from '../components/ui.jsx';
import { PLACE_ICONS, iconFor } from '../components/icons.js';

function Decide({ busy, status, onApprove, onReject }) {
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Button variant="safe" disabled={busy || status === 'approved'} onClick={onApprove} icon={Check}>
        Approve
      </Button>
      <Button variant="danger" disabled={busy || status === 'rejected'} onClick={onReject} icon={X}>
        Reject
      </Button>
    </div>
  );
}

const linkCls = 'inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-brand-700 underline-offset-2 hover:underline';

function PlaceCard({ place, busy, onModerate }) {
  const mapUrl = `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=18/${place.lat}/${place.lng}`;
  const Icon = iconFor(PLACE_ICONS, place.type);
  return (
    <li className="p-4">
      <div className="flex items-start gap-3">
        <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-700" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">{place.name}</span>
            <StatusBadge status={place.status} />
          </div>
          <p className="mt-0.5 text-xs text-ink/55">
            {PLACE_TYPES[place.type]?.label}, added {timeAgo(place.created_at)}.{' '}
            <span className="num">
              {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
            </span>
          </p>
          <div className="flex flex-wrap gap-x-4">
            <Link to={`/places/${place.id}`} className={linkCls}>
              Open
            </Link>
            <a href={mapUrl} target="_blank" rel="noopener noreferrer" className={linkCls}>
              Check on OpenStreetMap <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          </div>
        </div>
      </div>
      <Decide busy={busy} onApprove={() => onModerate(place.id, 'approved')} onReject={() => onModerate(place.id, 'rejected')} />
    </li>
  );
}

function ReportCard({ report, busy, onModerate }) {
  return (
    <li className="p-4">
      <div className="flex gap-3">
        {report.photo_url && <img src={report.photo_url} alt="" className="size-20 shrink-0 rounded-md object-cover" />}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryChip category={report.category} />
            <StatusBadge status={report.status} />
            {report.is_sample && <SampleBadge />}
          </div>
          <p className="mt-0.5 text-xs text-ink/55">
            {timeAgo(report.created_at)}.{' '}
            <span className="num">
              {report.lat.toFixed(5)}, {report.lng.toFixed(5)}
            </span>
          </p>
          {report.comment && <p className="mt-1.5 line-clamp-3 text-sm leading-snug">{report.comment}</p>}
          <Link to={`/reports/${report.id}`} className={linkCls}>
            Open on map
          </Link>
        </div>
      </div>
      <Decide busy={busy} status={report.status} onApprove={() => onModerate(report.id, 'approved')} onReject={() => onModerate(report.id, 'rejected')} />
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
  const tabs = [
    ['pending', 'Reports', pending?.length],
    ['places', 'Places', places?.length],
    ['recent', 'Recent', null],
  ];
  return (
    <Page wide>
      <PageHeader
        title="Moderation"
        intro="Approve reports and places that describe a place, not a person. Reject anything with names, phone numbers or faces, private homes, or that looks fake."
        action={
          <ButtonLink to="/admin/stats" variant="secondary" size="sm" icon={BarChart3}>
            Statistics
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-3 rounded-md bg-white p-1" role="tablist" aria-label="Moderation queues">
        {tabs.map(([id, label, n]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors ${
              tab === id ? 'bg-brand-700 text-white' : 'text-ink/65 hover:bg-mist'
            }`}
          >
            {label}
            {n != null && (
              <span className={`num rounded-full px-1.5 text-xs leading-5 ${tab === id ? 'bg-white/20' : n ? 'bg-risk text-white' : 'bg-mist'}`}>{n}</span>
            )}
          </button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {!list && <Spinner />}
      {list && list.length === 0 && (
        <Empty icon={CircleCheck} title={tab === 'recent' ? 'No decisions yet' : 'All caught up'}>
          {tab === 'recent' ? 'No decisions on user reports yet.' : 'Nothing is waiting for review.'}
        </Empty>
      )}
      {list && list.length > 0 && (
        <ul className="divide-y divide-line -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x">
          {tab === 'places'
            ? list.map((p) => <PlaceCard key={p.id} place={p} busy={busyId === p.id} onModerate={(id, st) => moderate(id, st, 'place')} />)
            : list.map((r) => <ReportCard key={r.id} report={r} busy={busyId === r.id} onModerate={moderate} />)}
        </ul>
      )}
      {tab === 'recent' && <Fine className="px-1">Sample data is not listed here. Reports can be re-approved or re-rejected at any time.</Fine>}
    </Page>
  );
}
