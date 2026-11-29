import { formatKm, formatMin } from '../lib/geo.js';

// Fastest ↔ safest slider (handbook 7.6). value is 0–1.
export default function SafetySlider({ value, onChange, routes, recommendedId, fastestId }) {
  const rec = routes.find((r) => r.id === recommendedId);
  const fastest = routes.find((r) => r.id === fastestId);
  const idx = routes.indexOf(rec);
  const extraKm = rec && fastest ? rec.distanceKm - fastest.distanceKm : 0;
  const extraMin = rec && fastest ? rec.durationMin - fastest.durationMin : 0;
  const gain = rec && fastest ? rec.safety.score - fastest.safety.score : 0;

  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <label htmlFor="safety-slider" className="block font-semibold">What matters more?</label>
      <input
        id="safety-slider"
        type="range"
        min="0"
        max="100"
        step="5"
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className="mt-3 h-8 w-full cursor-pointer accent-indigo-700"
      />
      <div className="flex justify-between text-sm font-medium text-slate-600">
        <span>Fastest</span>
        <span>Safest</span>
      </div>
      {rec && (
        <p className="mt-3 text-sm">
          <span className="font-semibold">Recommended: Route {idx + 1}</span>
          {rec.id === fastestId ? (
            ' (the fastest route).'
          ) : (
            <>
              {' '}· +{formatKm(Math.max(0, extraKm))}, +{formatMin(Math.max(0, extraMin))} vs fastest
              {gain > 0 && <>, <span className="font-semibold text-green-700">+{Math.round(gain)} safety points</span></>}.
            </>
          )}
        </p>
      )}
    </div>
  );
}
