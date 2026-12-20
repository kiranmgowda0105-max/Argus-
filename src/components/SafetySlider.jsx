import { formatKm, formatMin } from '../lib/geo.js';

// Fastest ↔ safest slider (handbook 7.6). value is 0–1.
export default function SafetySlider({ value, onChange, routes, recommendedId, fastestId }) {
  const rec = routes.find((r) => r.id === recommendedId);
  const fastest = routes.find((r) => r.id === fastestId);
  const idx = routes.indexOf(rec);
  const extraKm = rec && fastest ? rec.distanceKm - fastest.distanceKm : 0;
  const extraMin = rec && fastest ? rec.durationMin - fastest.durationMin : 0;
  const gain = rec && fastest ? rec.safety.score - fastest.safety.score : 0;
  const pct = Math.round(value * 100);

  return (
    <div className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4">
      <label htmlFor="safety-slider" className="display block text-lg">What matters more to you?</label>
      <input
        id="safety-slider"
        type="range"
        min="0"
        max="100"
        step="5"
        value={pct}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        aria-valuetext={`${100 - pct}% speed, ${pct}% safety`}
        className="mt-4 h-8 w-full cursor-pointer accent-ink"
      />
      <div className="flex justify-between text-sm font-semibold text-ink/60">
        <span>Faster</span>
        <span>Safer</span>
      </div>
      {rec && (
        <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed">
          <span className="font-semibold">Recommended: route {idx + 1}</span>
          {rec.id === fastestId ? (
            ', which is also the fastest.'
          ) : (
            <>
              . It adds <span className="num">{formatMin(Math.max(0, extraMin))}</span> and <span className="num">{formatKm(Math.max(0, extraKm))}</span>
              {gain > 0 ? (
                <>
                  {' '}for <span className="num font-semibold text-safe">{Math.round(gain)} more safety points</span> than the fastest route.
                </>
              ) : (
                ' compared with the fastest route.'
              )}
            </>
          )}
        </p>
      )}
    </div>
  );
}
