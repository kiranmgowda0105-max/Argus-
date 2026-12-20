import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PinPicker from '../components/PinPicker.jsx';
import { SampleBadge, StatusBadge } from '../components/Badges.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { PLACE_TYPES, PLACE_TAGS, fetchPlace, fetchMyRating, saveRating, deleteMyRating, setPlaceStatus, ratingColor } from '../lib/places.js';
import { directionsUrl } from '../lib/support.js';
import { formatDateTime } from '../lib/format.js';

function StarPicker({ value, onChange }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Safety rating, 1 to 5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          onClick={() => onChange(n)}
          className={`h-12 w-12 rounded-xl text-3xl ${n <= value ? 'text-amber-500' : 'text-slate-300'}`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export default function PlaceDetail() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const [place, setPlace] = useState(undefined); // undefined = loading, null = not found
  const [mine, setMine] = useState(null);
  const [score, setScore] = useState(0);
  const [tags, setTags] = useState([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load() {
    const [p, r] = await Promise.all([fetchPlace(id), fetchMyRating(id)]);
    setPlace(p);
    setMine(r);
    setScore(r?.score ?? 0);
    setTags(r?.tags ?? []);
    setComment(r?.comment ?? '');
  }

  useEffect(() => {
    load().catch((err) => (setError(err.message), setPlace(null)));
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(fn, okMessage) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await fn();
      await load();
      setMessage(okMessage);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (place === undefined) return <p className="p-6 text-slate-500">Loading…</p>;
  if (place === null) {
    return (
      <div className="mx-auto max-w-md p-6">
        <h1 className="mb-2 text-xl font-bold">Place not available</h1>
        <p className="text-slate-700">It may not exist, or it is not approved yet.</p>
        {error && <p className="mt-3 text-sm text-red-700">{error}</p>}
        <Link to="/places" className="mt-5 inline-block font-semibold text-indigo-700">Back to safe places</Link>
      </div>
    );
  }

  const own = place.created_by === user.id;
  const canRate = place.status === 'approved' && !own;
  const toggleTag = (t) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length < 6 ? [...cur, t] : cur));

  return (
    <div className="h-full overflow-y-auto">
      <div className="h-48 md:h-64">
        <PinPicker pin={{ lat: place.lat, lng: place.lng }} />
      </div>
      <div className="mx-auto max-w-xl space-y-4 p-4 pb-8">
        <div>
          <h1 className="text-xl font-bold">{PLACE_TYPES[place.type]?.icon} {place.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-600">{PLACE_TYPES[place.type]?.label}</span>
            {place.status !== 'approved' && <StatusBadge status={place.status} />}
            {place.is_sample && <SampleBadge />}
            {own && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800">Added by you</span>}
          </div>
        </div>

        <div className="rounded-xl bg-white p-4 shadow-sm">
          {place.rating_count ? (
            <p className="text-lg font-bold" style={{ color: ratingColor(place.avg_safety) }}>
              ★ {place.avg_safety.toFixed(1)} / 5 <span className="text-sm font-normal text-slate-500">from {place.rating_count} rating{place.rating_count > 1 ? 's' : ''}</span>
            </p>
          ) : (
            <p className="text-slate-600">No ratings yet.</p>
          )}
          <a href={directionsUrl(place)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex h-10 items-center font-semibold text-indigo-700">Directions ↗</a>
        </div>

        {message && <p className="rounded-xl bg-green-50 p-3 text-sm text-green-900">{message}</p>}
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

        {canRate ? (
          <form
            className="space-y-3 rounded-xl bg-white p-4 shadow-sm"
            onSubmit={(e) => {
              e.preventDefault();
              if (!score) return setError('Choose 1 to 5 stars.');
              run(() => saveRating(place.id, { score, tags, comment }, mine?.id), mine ? 'Your rating was updated.' : 'Thanks for rating this place.');
            }}
          >
            <p className="font-semibold">{mine ? 'Your rating' : 'How safe did you feel here?'}</p>
            <StarPicker value={score} onChange={setScore} />
            <div className="flex flex-wrap gap-2">
              {Object.entries(PLACE_TAGS).map(([t, cfg]) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tags.includes(t)}
                  onClick={() => toggleTag(t)}
                  className={`h-10 rounded-full border px-3 text-sm ${tags.includes(t) ? (cfg.good ? 'border-green-700 bg-green-50 text-green-900' : 'border-red-700 bg-red-50 text-red-900') : 'border-slate-300 text-slate-600'}`}
                >
                  {cfg.label}
                </button>
              ))}
            </div>
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={2} placeholder="Anything others should know? (optional, no names)" className="w-full rounded-xl border border-slate-300 p-3 text-base focus:border-indigo-600 focus:outline-none" />
            <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-indigo-700 font-semibold text-white disabled:opacity-60">
              {busy ? 'Saving…' : mine ? 'Update rating' : 'Save rating'}
            </button>
            {mine && (
              <button type="button" disabled={busy} onClick={() => run(() => deleteMyRating(mine.id), 'Your rating was removed.')} className="h-10 w-full text-sm text-red-700">
                Remove my rating
              </button>
            )}
            <p className="text-xs text-slate-500">One rating per person. Others see only the average, never your name or comment.</p>
          </form>
        ) : (
          <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700">
            {own ? "You added this place, so you can't rate it." : 'Places can be rated once a moderator approves them.'}
          </p>
        )}

        {isAdmin && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="mb-1 text-sm font-semibold text-amber-900">Moderator</p>
            <p className="mb-2 text-xs text-amber-900">Added {formatDateTime(place.created_at)}</p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy || place.status === 'approved'} onClick={() => run(() => setPlaceStatus(place.id, 'approved'), 'Approved: now visible to everyone.')} className="h-12 rounded-xl bg-green-700 font-semibold text-white disabled:opacity-40">Approve</button>
              <button type="button" disabled={busy || place.status === 'rejected'} onClick={() => run(() => setPlaceStatus(place.id, 'rejected'), 'Rejected: hidden from everyone except the person who added it.')} className="h-12 rounded-xl bg-red-700 font-semibold text-white disabled:opacity-40">Reject</button>
            </div>
          </div>
        )}
        <Link to="/places" className="block py-2 text-center font-semibold text-indigo-700">Back to safe places</Link>
      </div>
    </div>
  );
}
