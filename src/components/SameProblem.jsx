import { Link } from 'react-router-dom';
import { ThumbsUp } from 'lucide-react';
import { CATEGORY_LABELS } from '../lib/config.js';
import { timeAgo } from '../lib/format.js';
import { Button } from './ui.jsx';
import { SampleBadge } from './Badges.jsx';

// "Already reported here. Confirm it?": shown in the report form when the same problem is on the map nearby.
export default function SameProblem({ match, busy, onConfirm }) {
  const { report, distanceM, own, confirmed } = match;
  return (
    <div role="status" className="space-y-3 rounded-md border border-ink bg-white p-4">
      <div className="text-sm leading-relaxed">
        <b className="block text-base">{own ? 'You already reported this' : 'Already reported here'}</b>
        {CATEGORY_LABELS[report.category]}, about {Math.max(5, Math.round(distanceM / 5) * 5)} m from your pin, {timeAgo(report.created_at)}.{' '}
        {report.is_sample && <SampleBadge />}
        {report.comment && <span className="mt-1 line-clamp-2 block text-ink/70">"{report.comment}"</span>}
      </div>
      {own ? (
        <p className="text-sm">{report.status === 'pending' ? 'It is waiting for a moderator.' : 'It already counts in route scores.'} No need to send it again.</p>
      ) : confirmed ? (
        <p className="text-sm">You have already confirmed it. Thank you.</p>
      ) : (
        <Button onClick={onConfirm} disabled={busy} block icon={ThumbsUp}>
          Yes, it's the same. Confirm it
        </Button>
      )}
      <Link to={`/reports/${report.id}`} className="inline-flex min-h-10 items-center text-sm font-semibold text-brand-700 underline">
        View that report
      </Link>
      <p className="text-xs text-ink/55">A different problem? Just continue below.</p>
    </div>
  );
}
