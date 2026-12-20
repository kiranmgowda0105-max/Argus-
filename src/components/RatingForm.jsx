// Post-ride "Rate this route": 1–5 stars + tags (+ private comment) → route_ratings.
// Other users' route scores use it anonymously; ~300 m at each end is removed before saving.
import { useState } from 'react';
import { RATING_TAGS } from '../lib/config.js';
import { saveRouteRating } from '../lib/trips.js';
import { Star } from 'lucide-react';
import { Button, Chip, Notice } from './ui.jsx';

export default function RatingForm({ trip, onDone }) {
  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const toggle = (t) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  async function submit(e) {
    e.preventDefault();
    if (!rating) return setError('Tap the stars to choose a rating.');
    setBusy(true);
    setError('');
    try {
      await saveRouteRating(trip, { rating, tags, comment });
      onDone();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4">
      <div>
        <h2 className="display text-xl">How safe did this route feel?</h2>
        <p className="mt-1 text-sm leading-snug text-ink/65">Your rating helps other women choose safer routes. It is anonymous, and the first and last 300 m are never saved.</p>
      </div>
      <div className="flex justify-center gap-1" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
            onClick={() => setRating(n)}
            className="flex size-14 items-center justify-center rounded-md hover:bg-mist"
          >
            <Star aria-hidden="true" className={`size-9 ${n <= rating ? 'fill-[#e5a50a] text-[#e5a50a]' : 'text-ink/25'}`} strokeWidth={1.75} />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(RATING_TAGS).map(([id, label]) => (
          <Chip key={id} selected={tags.includes(id)} onClick={() => toggle(id)}>
            {label}
          </Chip>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="Anything else? (private, only you can see this)"
        className="w-full rounded-md border border-line p-3 text-base placeholder:text-ink/40 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
      />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="flex-1">
          {busy ? 'Saving…' : 'Save rating'}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Skip
        </Button>
      </div>
    </form>
  );
}
