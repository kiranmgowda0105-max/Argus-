import { Moon, Sun, Sunset } from 'lucide-react';
import { timeBand } from '../lib/scoring.js';

const BAND = {
  night: { Icon: Moon, cls: 'bg-ink text-white' },
  evening: { Icon: Sunset, cls: 'bg-caution-soft text-[#5c3700]' },
  day: { Icon: Sun, cls: 'border border-ink/20 bg-white text-ink/70' },
};

// value: '' (leave now) or a datetime-local string "YYYY-MM-DDTHH:mm"
export default function DepartureTime({ value, onChange }) {
  const when = value ? new Date(value) : new Date();
  const band = timeBand(when);
  const { Icon, cls } = BAND[band.id];
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <label htmlFor="depart" className="text-sm font-semibold text-ink/70">Leaving</label>
        <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold ${cls}`}>
          <Icon aria-hidden="true" className="size-3.5" />
          {band.label}
          {band.mult !== 1 && <span className="font-normal opacity-80">(report risk ×{band.mult})</span>}
        </span>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChange('')}
          aria-pressed={!value}
          className={`min-h-12 shrink-0 rounded-md px-4 font-semibold transition-colors ${
            !value ? 'border border-ink bg-ink text-white' : 'border border-ink/20 bg-white text-ink/75 hover:border-ink/45'
          }`}
        >
          Now
        </button>
        <input
          id="depart"
          type="datetime-local"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Departure date and time"
          className={`h-12 min-w-0 flex-1 rounded-md border bg-white px-3 text-base text-ink focus:outline-none focus:ring-2 focus:ring-brand-600/20 ${
            value ? 'border-brand-700' : 'border-line text-ink/60'
          }`}
        />
      </div>
    </div>
  );
}
