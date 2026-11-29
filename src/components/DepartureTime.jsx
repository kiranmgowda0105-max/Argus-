import { timeBand } from '../lib/scoring.js';

const CHIP = {
  night: 'bg-indigo-900 text-white',
  evening: 'bg-orange-100 text-orange-900',
  day: 'bg-yellow-100 text-yellow-900',
};

// value: '' (leave now) or a datetime-local string "YYYY-MM-DDTHH:mm"
export default function DepartureTime({ value, onChange }) {
  const when = value ? new Date(value) : new Date();
  const band = timeBand(when);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor="depart" className="text-sm font-medium text-slate-700">Departure time</label>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${CHIP[band.id]}`}>
          {band.label}{band.mult !== 1 ? ` · risk ×${band.mult}` : ''}
        </span>
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onChange('')}
          className={`h-12 shrink-0 rounded-xl border px-4 font-medium ${!value ? 'border-indigo-700 bg-indigo-50 text-indigo-800' : 'border-slate-300 bg-white'}`}
        >
          Now
        </button>
        <input
          id="depart"
          type="datetime-local"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`h-12 min-w-0 flex-1 rounded-xl border bg-white px-3 text-base ${value ? 'border-indigo-700' : 'border-slate-300'}`}
        />
      </div>
    </div>
  );
}
