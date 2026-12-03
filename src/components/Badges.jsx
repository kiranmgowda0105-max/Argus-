import { CATEGORY_LABELS, CATEGORY_COLORS } from '../lib/config.js';

export function SampleBadge({ className = '' }) {
  return <span className={`rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700 ${className}`}>Sample data</span>;
}

const STATUS = {
  pending: 'bg-amber-100 text-amber-900',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};

export function StatusBadge({ status }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${STATUS[status] ?? ''}`}>{status}</span>;
}

export function CategoryChip({ category }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold">
      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[category] }} />
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}
