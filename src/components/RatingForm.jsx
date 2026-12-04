// Post-ride "Rate this route": 1–5 stars + tags (+ private comment) → route_ratings.
// Other users' route scores use it anonymously; ~300 m at each end is removed before saving.
import { useState } from 'react';
import { RATING_TAGS } from '../lib/config.js';
import { saveRouteRating } from '../lib/trips.js';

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
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-white p-4 shadow">
      <div>
        <h2 className="text-lg font-bold">How safe did this route feel?</h2>
        <p className="text-sm text-slate-600">Your rating helps other women choose safer routes. It is anonymous, and the first and last 300 m are never saved.</p>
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
            className={`h-14 w-14 text-4xl ${n <= rating ? 'text-amber-400' : 'text-slate-300'}`}
          >
            ★
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {Object.entries(RATING_TAGS).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tags.includes(id)}
            onClick={() => toggle(id)}
            className={`min-h-11 rounded-full border px-3 text-sm font-medium ${tags.includes(id) ? 'border-indigo-700 bg-indigo-50 text-indigo-800' : 'border-slate-300'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        maxLength={500}
        rows={2}
        placeholder="Anything else? (private, only you can see this)"
        className="w-full rounded-xl border border-slate-300 p-3"
      />
      {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="h-12 flex-1 rounded-xl bg-indigo-700 font-semibold text-white disabled:opacity-60">
          {busy ? 'Saving…' : 'Save rating'}
        </button>
        <button type="button" onClick={onDone} className="h-12 rounded-xl border border-slate-300 px-4 font-medium">
          Skip
        </button>
      </div>
    </form>
  );
}
