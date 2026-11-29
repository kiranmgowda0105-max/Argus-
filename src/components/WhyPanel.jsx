import { CATEGORY_LABELS, SCORE_DISCLAIMER } from '../lib/config.js';
import { bandFor } from '../lib/scoring.js';

const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`;

function ageText(days) {
  const d = Math.floor(days);
  if (d <= 0) return 'today';
  return d === 1 ? '1 day ago' : `${d} days ago`;
}

const TIME_TEXT = { night: ', night-time', evening: ', evening', day: '' };

function reportLine(f) {
  const what = `${CATEGORY_LABELS[f.category] ?? f.category} report ${ageText(f.ageDays)}`;
  const conf = f.confirmCount > 0 ? `, confirmed by ${f.confirmCount} user${f.confirmCount > 1 ? 's' : ''}` : '';
  return `${what}${conf}${TIME_TEXT[f.timeBand] ?? ''}`;
}

export default function WhyPanel({ route, index }) {
  const s = route.safety;
  const band = bandFor(s.score);
  const reports = s.factors.filter((f) => f.type === 'report');
  const police = s.factors.find((f) => f.type === 'police');
  const anySample = reports.some((f) => f.isSample);

  return (
    <section className={`rounded-xl p-4 ${band.soft}`} aria-labelledby="why-title">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="why-title" className="font-semibold">Why Route {index + 1}?</h3>
        <span className={`font-bold ${band.text}`}>{Math.round(s.score)}/100 · {band.label}</span>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        Starts at 100. {s.timeBand.id !== 'day' && `${s.timeBand.label} departure: report risk ×${s.timeBand.mult}.`}
      </p>

      <ul className="mt-3 space-y-2 text-sm">
        {reports.map((f) => (
          <li key={f.id} className="flex gap-2">
            <span className="w-14 shrink-0 text-right font-mono font-semibold text-red-700">{signed(f.points)}</span>
            <span>
              {reportLine(f)}
              {f.isSample && <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">Sample data</span>}
            </span>
          </li>
        ))}
        {reports.length === 0 && (
          <li className="flex gap-2">
            <span className="w-14 shrink-0 text-right font-mono text-slate-500">0.0</span>
            <span>Not enough community data here. No reports within 50 m of this route.</span>
          </li>
        )}
        {police && (
          <li className="flex gap-2">
            <span className={`w-14 shrink-0 text-right font-mono font-semibold ${police.points > 0 ? 'text-green-700' : 'text-slate-500'}`}>{signed(police.points)}</span>
            <span>{Math.round(police.coverage * 100)}% of the route is within 500 m of a police station</span>
          </li>
        )}
      </ul>

      {anySample && <p className="mt-3 text-xs text-slate-600">Reports marked "Sample data" are demo examples, not real incidents.</p>}
      <p className="mt-2 text-xs text-slate-600">{SCORE_DISCLAIMER}</p>
    </section>
  );
}
