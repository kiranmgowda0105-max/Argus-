import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Check, Navigation, Star, X } from 'lucide-react';
import { Button, ButtonLink, Card, Chip, Empty, Fine, Notice, Page, Spinner } from '../components/ui.jsx';
import { PLACE_ICONS, iconFor } from '../components/icons.js';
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
          className="flex size-12 items-center justify-center rounded-md hover:bg-mist"
        >
          <Star aria-hidden="true" className={`size-8 ${n <= value ? 'fill-[#e5a50a] text-[#e5a50a]' : 'text-ink/25'}`} strokeWidth={1.75} />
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

  if (place === undefined) return <Page><Spinner /></Page>;
  if (place === null) {
    return (
      <Page>
        <Empty icon={Star} title="Place not available" action={<ButtonLink to="/places" variant="secondary" className="mt-2">Back to safe places</ButtonLink>}>
          It may not exist, or it is not approved yet.
        </Empty>
        {error && <Notice tone="error">{error}</Notice>}
      </Page>
    );
  }

  const own = place.created_by === user.id;
  const canRate = place.status === 'approved' && !own;
  const toggleTag = (t) => setTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length < 6 ? [...cur, t] : cur));

  const TypeIcon = iconFor(PLACE_ICONS, place.type);

  return (
    <div className="h-full overflow-y-auto">
      <div className="h-48 md:h-64">
        <PinPicker pin={{ lat: place.lat, lng: place.lng }} />
      </div>
      <div className="relative z-[1001] -mt-5 rounded-t-[20px] bg-mist">
        <div className="mx-auto max-w-xl space-y-4 px-4 pb-10 pt-5">
          <div className="flex items-start gap-3">
            <TypeIcon aria-hidden="true" className="mt-1.5 size-6 shrink-0 text-brand-700" />
            <div className="min-w-0">
              <h1 className="display text-[1.75rem] leading-tight">{place.name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-sm text-ink/60">{PLACE_TYPES[place.type]?.label}</span>
                {place.status !== 'approved' && <StatusBadge status={place.status} />}
                {place.is_sample && <SampleBadge />}
                {own && <span className="rounded-md bg-brand-100 px-1.5 py-px text-xs font-semibold text-brand-800">Added by you</span>}
              </div>
            </div>
          </div>

          <Card className="flex items-center justify-between gap-3">
            {place.rating_count ? (
              <p className="leading-tight" style={{ color: ratingColor(place.avg_safety) }}>
                <span className="inline-flex items-center gap-1.5">
                  <Star aria-hidden="true" className="size-6 fill-current" />
                  <span className="signage text-[2.6rem]">{place.avg_safety.toFixed(1)}</span>
                  <span className="text-base font-semibold">/ 5</span>
                </span>
                <span className="block text-sm text-ink/60">
                  from {place.rating_count} rating{place.rating_count > 1 ? 's' : ''}
                </span>
              </p>
            ) : (
              <p className="text-ink/65">No ratings yet.</p>
            )}
            <ButtonLink href={directionsUrl(place)} external variant="secondary" size="sm" icon={Navigation}>
              Directions
            </ButtonLink>
          </Card>

          {message && <Notice tone="success">{message}</Notice>}
          {error && <Notice tone="error">{error}</Notice>}

          {canRate ? (
            <form
              className="space-y-4 -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!score) return setError('Choose 1 to 5 stars.');
                run(() => saveRating(place.id, { score, tags, comment }, mine?.id), mine ? 'Your rating was updated.' : 'Thanks for rating this place.');
              }}
            >
              <p className="font-bold">{mine ? 'Your rating' : 'How safe did you feel here?'}</p>
              <StarPicker value={score} onChange={setScore} />
              <div className="flex flex-wrap gap-2">
                {Object.entries(PLACE_TAGS).map(([t, cfg]) => (
                  <Chip key={t} selected={tags.includes(t)} onClick={() => toggleTag(t)} tone={cfg.good ? 'safe' : 'risk'}>
                    {cfg.label}
                  </Chip>
                ))}
              </div>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={500}
                rows={2}
                aria-label="Comment"
                placeholder="Anything others should know? (optional, no names)"
                className="w-full rounded-md border border-line p-3 text-base placeholder:text-ink/40 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
              />
              <Button type="submit" disabled={busy} block>
                {busy ? 'Saving…' : mine ? 'Update rating' : 'Save rating'}
              </Button>
              {mine && (
                <Button variant="quiet" block disabled={busy} onClick={() => run(() => deleteMyRating(mine.id), 'Your rating was removed.')} className="text-risk">
                  Remove my rating
                </Button>
              )}
              <Fine>One rating per person. Others see only the average, never your name or comment.</Fine>
            </form>
          ) : (
            <Notice tone="info">{own ? "You added this place, so you can't rate it." : 'Places can be rated once a moderator approves them.'}</Notice>
          )}

          {isAdmin && (
            <Card className="space-y-3">
              <div>
                <p className="text-sm font-bold">Moderator</p>
                <p className="text-xs text-ink/55">Added {formatDateTime(place.created_at)}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="safe"
                  disabled={busy || place.status === 'approved'}
                  onClick={() => run(() => setPlaceStatus(place.id, 'approved'), 'Approved: now visible to everyone.')}
                  icon={Check}
                >
                  Approve
                </Button>
                <Button
                  variant="danger"
                  disabled={busy || place.status === 'rejected'}
                  onClick={() => run(() => setPlaceStatus(place.id, 'rejected'), 'Rejected: hidden from everyone except the person who added it.')}
                  icon={X}
                >
                  Reject
                </Button>
              </div>
            </Card>
          )}
          <ButtonLink to="/places" variant="quiet" block>
            Back to safe places
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
