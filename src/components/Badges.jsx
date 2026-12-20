import { CATEGORY_LABELS, CATEGORY_COLORS } from '../lib/config.js';

// Dashed outline = "not real": demo rows seeded with is_sample = true.
export function SampleBadge({ className = '', children = 'Sample data' }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-dashed border-ink/40 bg-white px-1.5 py-px text-[11px] font-semibold text-ink/70 ${className}`}
    >
      {children}
    </span>
  );
}

const STATUS = {
  pending: 'bg-caution-soft text-[#5c3700]',
  approved: 'bg-safe-soft text-safe',
  rejected: 'bg-risk-soft text-risk',
};

const STATUS_LABEL = { pending: 'Waiting for review', approved: 'Approved', rejected: 'Rejected' };

export function StatusBadge({ status }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS[status] ?? 'bg-mist text-ink/70'}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function CategoryChip({ category }) {
  return (
    <span className="inline-flex items-center gap-2 font-semibold">
      <span className="size-3 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: CATEGORY_COLORS[category] }} aria-hidden="true" />
      {CATEGORY_LABELS[category] ?? category}
    </span>
  );
}
