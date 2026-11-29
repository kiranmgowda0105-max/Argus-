import { formatKm, formatMin } from '../lib/geo.js';
import { bandFor } from '../lib/scoring.js';

const Tag = ({ className, children }) => (
  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${className}`}>{children}</span>
);

export default function RouteCard({ route, index, color, fastest, safest, recommended, selected, onSelect }) {
  const score = Math.round(route.safety.score);
  const band = bandFor(route.safety.score);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`flex w-full items-center gap-3 rounded-xl border-2 bg-white p-3 text-left shadow-sm transition ${selected ? 'border-indigo-600' : 'border-transparent'}`}
    >
      <span className="h-12 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5 font-semibold">
          Route {index + 1}
          {recommended && <Tag className="bg-indigo-700 text-white">Recommended</Tag>}
          {fastest && <Tag className="bg-sky-100 text-sky-800">Fastest</Tag>}
          {safest && <Tag className="bg-green-100 text-green-800">Safest</Tag>}
          {route.detour && <Tag className="bg-slate-100 font-medium text-slate-600">Via detour</Tag>}
        </span>
        <span className="text-slate-600">{formatKm(route.distanceKm)} · {formatMin(route.durationMin)}</span>
      </span>
      <span className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-full text-white ${band.bg}`} title={`Safety score ${score} out of 100 (${band.label})`}>
        <span className="text-xl font-bold leading-none">{score}</span>
        <span className="text-[10px] leading-tight opacity-90">/100</span>
      </span>
    </button>
  );
}
