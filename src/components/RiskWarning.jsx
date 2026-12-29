import { ShieldAlert } from 'lucide-react';
import { bandFor, riskWarning } from '../lib/scoring.js';
import { formatMin } from '../lib/geo.js';
import { Button, Notice } from './ui.jsx';

// Shown when the selected route is in the red band: says so plainly and offers a safer route if there is one.
export default function RiskWarning({ routes, selectedId, onSelect }) {
  const warning = riskWarning(routes, selectedId);
  if (!warning) return null;
  const { safer } = warning;
  const name = (r) => `Route ${routes.indexOf(r) + 1}`;
  const selected = routes.find((r) => r.id === selectedId);
  // Difference of the rounded times, so it matches the times shown on the route cards.
  const extra = safer ? Math.round(safer.durationMin) - Math.round(selected.durationMin) : 0;
  const time = extra > 0 ? `takes ${formatMin(extra)} more` : extra < 0 ? `is ${formatMin(-extra)} faster` : 'takes about the same time';

  return (
    <div className="space-y-3 rounded-md border border-risk bg-risk-soft p-4">
      <Notice tone="error">
        <b className="block text-base">
          {name(selected)} is risky ({Math.round(selected.safety.score)} out of 100)
        </b>
        {safer ? (
          <>
            {name(safer)} scores {Math.round(safer.safety.score)} and {time}.
            {safer.safety.confidence.level === 'low' && ' Few people have checked it, so we know less about it.'}
            {bandFor(safer.safety.score).id === 'red' && ' It is still risky, but less so.'}
          </>
        ) : (
          `${routes.length > 1 ? 'None of the other routes is clearly safer.' : 'We found no other route.'} If you can, go with someone or travel at another time.`
        )}
      </Notice>
      {safer && (
        <Button onClick={() => onSelect(safer.id)} block icon={ShieldAlert}>
          Switch to {name(safer).toLowerCase()}
        </Button>
      )}
    </div>
  );
}
