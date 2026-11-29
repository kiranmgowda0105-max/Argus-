import { formatKm, formatMin } from '../lib/geo.js';

export default function RouteCard({ route, index, color, fastest, selected, onSelect }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-center gap-3 rounded-xl border-2 bg-white p-4 text-left shadow-sm transition ${selected ? 'border-indigo-600' : 'border-transparent'}`}
    >
      <span className="h-10 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="flex-1">
        <span className="flex items-center gap-2 font-semibold">
          Route {index + 1}
          {fastest && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">Fastest</span>}
          {route.detour && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Via detour</span>}
        </span>
        <span className="text-slate-600">{formatKm(route.distanceKm)} · {formatMin(route.durationMin)}</span>
      </span>
    </button>
  );
}
