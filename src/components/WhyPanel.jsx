import { CATEGORY_LABELS, SCORE_DISCLAIMER } from '../lib/config.js';
import { bandFor } from '../lib/scoring.js';

const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`;
const pct = (x) => `${Math.round(x * 100)}%`;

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

function envLine(f, night) {
  switch (f.type) {
    case 'police':
      return `${pct(f.coverage)} of the route is within 500 m of a police station`;
    case 'activity':
      return `${pct(f.coverage)} passes ${night ? 'places open at this hour (or 24 h)' : 'shops, eateries or stations'}`;
    case 'mainRoad':
      return `${pct(f.coverage)} is on main roads`;
    case 'lighting':
      return f.daylight ? 'Daylight: the whole route counts as lit' : `${pct(f.coverage)} is on lit roads`;
    default:
      return '';
  }
}

const SampleBadge = () => (
  <span className="ml-1.5 rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">Sample data</span>
);

function Row({ points, tone, children }) {
  const color = tone ?? (points > 0.05 ? 'text-green-700' : points < -0.05 ? 'text-red-700' : 'text-slate-500');
  return (
    <li className="flex gap-2">
      <span className={`w-14 shrink-0 text-right font-mono font-semibold ${color}`}>{points === null ? '' : signed(points)}</span>
      <span>{children}</span>
    </li>
  );
}

export default function WhyPanel({ route, index }) {
  const s = route.safety;
  const band = bandFor(s.score);
  const night = s.timeBand.id === 'night';
  const reports = s.factors.filter((f) => f.type === 'report');
  const env = s.factors.filter((f) => ['police', 'activity', 'mainRoad', 'lighting'].includes(f.type));
  const ratings = s.factors.find((f) => f.type === 'ratings');
  const anySample = reports.some((f) => f.isSample) || ratings?.isSample;

  return (
    <section className={`rounded-xl p-4 ${band.soft}`} aria-labelledby="why-title">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="why-title" className="font-semibold">Why Route {index + 1}?</h3>
        <span className={`font-bold ${band.text}`}>{Math.round(s.score)}/100 · {band.label}</span>
      </div>
      {s.timeBand.id !== 'day' && (
        <p className="mt-1 text-sm text-slate-600">{s.timeBand.label} departure: report risk ×{s.timeBand.mult}.</p>
      )}

      <ul className="mt-3 space-y-2 text-sm">
        <Row points={null}><span className="font-medium">Starts at {s.base}</span></Row>

        {reports.map((f) => (
          <Row key={f.id} points={f.points}>
            {reportLine(f)}
            {f.isSample && <SampleBadge />}
          </Row>
        ))}
        {reports.length === 0 && (
          <Row points={0}>Not enough community data here. No reports within 50 m of this route.</Row>
        )}

        {s.envLoaded ? (
          env.map((f) => <Row key={f.type} points={f.points}>{envLine(f, night)}</Row>)
        ) : (
          <>
            <Row points={env.find((f) => f.type === 'lighting')?.daylight ? 10 : 0}>
              {env.find((f) => f.type === 'lighting')?.daylight ? 'Daylight: the whole route counts as lit' : 'Lighting: street data not loaded'}
            </Row>
            <Row points={null}>
              <span className="text-slate-600">Police, open places and main-road bonuses appear once OpenStreetMap data loads.</span>
            </Row>
          </>
        )}

        {ratings && (
          <Row points={ratings.points}>
            {ratings.count} trip rating{ratings.count > 1 ? 's' : ''} on shared roads (avg {ratings.avg.toFixed(1)}★)
            {ratings.isSample && <SampleBadge />}
          </Row>
        )}
      </ul>

      {anySample && <p className="mt-3 text-xs text-slate-600">Items marked "Sample data" are demo examples, not real incidents or reviews.</p>}
      <p className="mt-2 text-xs text-slate-600">{SCORE_DISCLAIMER}</p>
    </section>
  );
}
