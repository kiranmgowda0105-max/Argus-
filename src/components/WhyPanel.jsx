import { CATEGORY_LABELS, CONFIDENCE_LABELS, SCORE_DISCLAIMER } from '../lib/config.js';
import { displayBand } from '../lib/scoring.js';
import { SampleBadge } from './Badges.jsx';

const signed = (n) => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(1)}`;
const pct = (x) => `${Math.round(x * 100)}%`;

function ageText(days) {
  const d = Math.floor(days);
  if (d <= 0) return 'today';
  return d === 1 ? '1 day ago' : `${d} days ago`;
}

const TIME_TEXT = { night: ', night-time', evening: ', evening', day: '' };

function reportLine(f) {
  const label = CATEGORY_LABELS[f.category] ?? f.category;
  const what = f.merged > 1 ? `${label}: ${f.merged} reports of the same problem, latest ${ageText(f.ageDays)}` : `${label} report ${ageText(f.ageDays)}`;
  const others = f.confirmCount - (f.merged - 1);
  const conf = others > 0 ? `, confirmed by ${others} user${others > 1 ? 's' : ''}` : '';
  if (f.category === 'lighting' && !f.risk) return `${what}${conf}. Does not count in daylight`;
  return `${what}${conf}${TIME_TEXT[f.timeBand] ?? ''}`;
}

function confidenceText(c, envLoaded) {
  if (!envLoaded) return 'Street data has not loaded yet.';
  if (!c.items) return 'Nobody has reported or rated anything near this route in the last 90 days. That does not mean it is safe.';
  const sample = c.sampleItems ? (c.sampleItems === c.items ? ' All of it is sample data.' : ` ${c.sampleItems} of these are sample data.`) : '';
  return `${c.items} recent report${c.items > 1 ? 's or ratings' : ' or rating'} near ${pct(c.coverage)} of the route.${sample}`;
}

function envLine(f, night) {
  switch (f.type) {
    case 'police':
      return `${pct(f.coverage)} of the route is within 500 m of a police station`;
    case 'activity':
      return `${pct(f.coverage)} passes ${night ? 'places open at this hour (or 24 h)' : 'shops, eateries or stations'}`;
    case 'mainRoad':
      return f.daylight ? 'Daylight: small roads count the same as main roads' : `${pct(f.coverage)} is on main roads`;
    case 'lighting':
      return f.daylight ? 'Daylight: the whole route counts as lit' : `Street lights: about ${pct(f.coverage)} of the route${f.known >= 0.05 ? ', from the city\'s 2024 light map and OpenStreetMap' : ''}${f.known < 0.95 ? ' (estimated where there is no data)' : ''}`;
    default:
      return '';
  }
}


function Row({ points, tone, children }) {
  const color = tone ?? (points > 0.05 ? 'text-safe' : points < -0.05 ? 'text-risk' : 'text-ink/45');
  return (
    <li className="flex gap-3 py-2">
      <span className={`num w-11 shrink-0 font-bold ${color}`}>{points === null ? '' : signed(points)}</span>
      <span className="min-w-0 flex-1 leading-snug">{children}</span>
    </li>
  );
}

export default function WhyPanel({ route, index }) {
  const s = route.safety;
  const band = displayBand(s);
  const night = s.timeBand.id === 'night';
  const reports = s.factors.filter((f) => f.type === 'report');
  const env = s.factors.filter((f) => ['police', 'activity', 'mainRoad', 'lighting'].includes(f.type));
  const ratings = s.factors.find((f) => f.type === 'ratings');
  const anySample = reports.some((f) => f.isSample) || ratings?.isSample;

  return (
    <section className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x" aria-labelledby="why-title">
      <div className="flex items-end justify-between gap-3 border-b border-line px-4 pb-3 pt-4">
        <div>
          <h3 id="why-title" className="display text-lg leading-tight">How route {index + 1} was scored</h3>
          {s.timeBand.id !== 'day' && (
            <p className="mt-0.5 text-sm text-ink/60">
              {s.timeBand.label} departure, so report risk counts ×{s.timeBand.mult}
            </p>
          )}
        </div>
        <p className="shrink-0 text-right" style={{ color: band.hex }}>
          <span className="signage text-[2.6rem]">{Math.round(s.score)}</span>
          <span className="block text-xs font-bold">{band.label}</span>
        </p>
      </div>

      <p className="border-b border-line px-4 py-3 text-sm leading-snug">
        <b>Data confidence: {CONFIDENCE_LABELS[s.confidence.level]}.</b> {confidenceText(s.confidence, s.envLoaded)}
        {band.id === 'unknown' && ' The score comes mostly from the type of streets, so we don\'t call this route safer.'}
      </p>

      <ul className="divide-y divide-line px-4 text-sm">
        <Row points={null}><span className="font-semibold">Every route starts at {s.base}</span></Row>

        {reports.map((f) => (
          <Row key={f.id} points={f.points}>
            {reportLine(f)}
            {f.isSample && <SampleBadge className="ml-1.5" />}
          </Row>
        ))}
        {reports.length === 0 && (
          <Row points={0}>{s.confidence.level === 'low' ? 'Not enough community data here. No reports' : 'No reported problems'} within 50 m of this route.</Row>
        )}

        {s.envLoaded ? (
          env.map((f) => <Row key={f.type} points={f.points}>{envLine(f, night)}</Row>)
        ) : (
          <>
            <Row points={env.find((f) => f.type === 'lighting')?.daylight ? 10 : 0}>
              {env.find((f) => f.type === 'lighting')?.daylight ? 'Daylight: the whole route counts as lit' : 'Lighting: street data not loaded'}
            </Row>
            {env.find((f) => f.type === 'mainRoad')?.daylight && <Row points={10}>Daylight: small roads count the same as main roads</Row>}
            <Row points={null}>
              <span className="text-ink/60">Police, open places and main-road bonuses appear once OpenStreetMap data loads.</span>
            </Row>
          </>
        )}

        {ratings && (
          <Row points={ratings.points}>
            {ratings.count} trip rating{ratings.count > 1 ? 's' : ''} on shared roads (average {ratings.avg.toFixed(1)} of 5)
            {ratings.isSample && <SampleBadge className="ml-1.5" />}
          </Row>
        )}
      </ul>

      <div className="space-y-1.5 border-t border-line px-4 py-3 text-xs leading-relaxed text-ink/55">
        {anySample && <p>Items marked "Sample data" are demo examples, not real incidents or reviews.</p>}
        <p>{SCORE_DISCLAIMER}</p>
      </div>
    </section>
  );
}
