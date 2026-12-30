import { formatKm, formatMin } from '../lib/geo.js';
import { displayBand } from '../lib/scoring.js';
import { routeTrafficLabel } from '../lib/traffic.js';
import { CONFIDENCE_LABELS } from '../lib/config.js';

// One route option, styled like a metro line strip: the route's map colour as a stripe, the travel time
// and the 0–100 score in signage numerals. The selected route turns ink.
export default function RouteCard({ route, index, color, fastest, safest, recommended, selected, onSelect, trafficLabel: tripLabel }) {
  const trafficLabel = routeTrafficLabel(route, tripLabel);
  const score = Math.round(route.safety.score);
  const band = displayBand(route.safety);
  const { level, items, sampleItems } = route.safety.confidence;
  const data = `${CONFIDENCE_LABELS[level]}${sampleItems > items / 2 ? ' (mostly sample data)' : ''}`;
  const tags = [recommended && 'Recommended', fastest && 'Fastest', safest && (band.id === 'unknown' ? 'Highest score' : 'Safest'), route.detour && 'Via detour', route.around && 'Goes around problems'].filter(Boolean);
  const delay = trafficLabel && route.delayMin >= 1 ? `+${formatMin(route.delayMin)} traffic` : null;
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`Route ${index + 1}: ${formatMin(route.durationMin)}${trafficLabel ? ` (${[trafficLabel, delay].filter(Boolean).join(', ')})` : ''}, ${formatKm(route.distanceKm)}, safety score ${score} out of 100, ${band.label}, data confidence ${data}${tags.length ? `, ${tags.join(', ')}` : ''}`}
        className={`flex w-full items-stretch gap-4 py-4 pl-4 pr-4 text-left transition-colors ${selected ? 'bg-ink text-white' : 'hover:bg-mist'}`}
      >
        <span className="w-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className={`flex flex-wrap items-baseline gap-x-2 text-sm ${selected ? 'text-white/70' : 'text-ink/60'}`}>
            <span className={`font-bold ${selected ? 'text-white' : 'text-ink'}`}>Route {index + 1}</span>
            {tags.map((t) => (
              <span key={t} className={t === 'Recommended' ? (selected ? 'font-semibold text-[#7fd6cf]' : 'font-semibold text-brand-700') : ''}>
                {t}
              </span>
            ))}
          </span>
          <span className="mt-1.5 flex items-baseline gap-3">
            <span className="signage text-[2.1rem]">{formatMin(route.durationMin)}</span>
            <span className={`num text-sm ${selected ? 'text-white/70' : 'text-ink/60'}`}>{formatKm(route.distanceKm)}</span>
          </span>
          {trafficLabel && (
            <span className={`mt-1 flex flex-wrap gap-x-2 text-xs ${selected ? 'text-white/70' : 'text-ink/60'}`}>
              {trafficLabel}
              {delay && <b className={`num ${selected ? 'text-white' : 'text-ink'}`}>{delay}</b>}
            </span>
          )}
          <span className={`mt-1.5 block text-xs ${selected ? 'text-white/70' : 'text-ink/60'}`}>
            Data confidence: <b className={selected ? 'text-white' : 'text-ink'}>{data}</b>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end justify-end" aria-hidden="true">
          <span className="signage text-[2.6rem]" style={{ color: selected ? band.onDark : band.hex }}>
            {score}
          </span>
          <span className="mt-1 whitespace-nowrap text-xs font-bold" style={{ color: selected ? band.onDark : band.hex }}>
            {band.label}
          </span>
        </span>
      </button>
    </li>
  );
}
