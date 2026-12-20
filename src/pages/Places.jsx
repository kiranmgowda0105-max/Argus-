import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, CircleMarker, Popup, useMapEvents } from 'react-leaflet';
import { SampleBadge, StatusBadge } from '../components/Badges.jsx';
import { BackLink, PageTitle } from '../components/HelpParts.jsx';
import { Check, MapPin, Plus, Star } from 'lucide-react';
import { Button, Chip, Empty, Field, Fine, List, ListRow, Notice, Spinner, inputClass } from '../components/ui.jsx';
import { PLACE_ICONS, iconFor } from '../components/icons.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { BENGALURU_CENTER } from '../lib/geo.js';
import { inBengaluru } from '../lib/reports.js';
import { PLACE_TYPES, fetchPlaces, addPlace, ratingColor } from '../lib/places.js';

function TapToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

export function Stars({ avg, count }) {
  if (!count) return <span className="text-sm text-ink/55">No ratings yet</span>;
  return (
    <span className="inline-flex items-center gap-1 text-sm font-bold" style={{ color: ratingColor(avg) }}>
      <Star aria-hidden="true" className="size-4 fill-current" />
      <span className="num">{avg.toFixed(1)}</span>
      <span className="font-normal text-ink/55">
        ({count} rating{count === 1 ? '' : 's'})
      </span>
    </span>
  );
}

function AddPlaceForm({ pin, onCancel, onSaved }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!pin) return setError('Tap the map where the place is.');
    setBusy(true);
    setError('');
    try {
      onSaved(await addPlace({ name, type, ...pin }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4 -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4">
      <div>
        <p className="font-bold">Add a place</p>
        <p className={`mt-1 flex items-center gap-1.5 text-sm ${pin ? 'text-safe' : 'text-ink/65'}`}>
          {pin ? <Check aria-hidden="true" className="size-4" strokeWidth={2.5} /> : <MapPin aria-hidden="true" className="size-4" />}
          {pin ? 'Pin placed. Tap the map again to move it.' : 'Tap the map where the place is.'}
        </p>
      </div>
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="e.g. Sunrise Women's PG" className={inputClass} />
      </Field>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-ink/80">Type</legend>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(PLACE_TYPES).map(([t, cfg]) => {
            const Icon = iconFor(PLACE_ICONS, t);
            const on = type === t;
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => setType(t)}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-md text-sm font-semibold transition-colors ${
                  on ? 'border border-ink bg-ink text-white' : 'border border-ink/20 bg-white hover:border-ink/45 text-ink/75'
                }`}
              >
                <Icon aria-hidden="true" className={`size-5 ${on ? 'text-white' : 'text-ink/50'}`} />
                {cfg.label}
              </button>
            );
          })}
        </div>
      </fieldset>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Send for review'}
        </Button>
      </div>
      <Fine>A moderator checks new places before others can see and rate them. Don't add private homes.</Fine>
    </form>
  );
}

// Safe places map: approved places for everyone (plus your own pending ones), filter by type,
// add a place (moderated), tap one to rate it.
export default function Places() {
  const { user } = useAuth();
  const [places, setPlaces] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [adding, setAdding] = useState(false);
  const [pin, setPin] = useState(null);
  const [savedId, setSavedId] = useState(null);

  const load = () => fetchPlaces().then(setPlaces).catch((err) => (setError(err.message), setPlaces([])));
  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(() => {
    const list = (places ?? []).filter((p) => filter === 'all' || p.type === filter);
    // Approved first (best rated on top), then your pending/rejected ones.
    return list.sort((a, b) => (b.status === 'approved') - (a.status === 'approved') || (b.avg_safety ?? 0) - (a.avg_safety ?? 0));
  }, [places, filter]);

  function pick(p) {
    if (!adding) return;
    if (!inBengaluru(p)) return setError('ARGUS covers Bengaluru only.');
    setError('');
    setPin(p);
  }

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="relative h-[38vh] shrink-0 md:h-full md:flex-1">
        <MapContainer center={BENGALURU_CENTER} zoom={12} className="h-full w-full">
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <TapToPick onPick={pick} />
          {shown.map((p) => (
            <CircleMarker
              key={p.id}
              center={[p.lat, p.lng]}
              radius={9}
              pathOptions={{ color: '#fff', weight: 2, fillColor: p.status === 'approved' ? ratingColor(p.avg_safety) : '#9aa9ae', fillOpacity: 1, dashArray: p.status === 'approved' ? null : '3' }}
            >
              <Popup>
                <b>{p.name}</b>
                <br />
                <Stars avg={p.avg_safety} count={p.rating_count} />
                <br />
                <Link to={`/places/${p.id}`}>Details & rate</Link>
              </Popup>
            </CircleMarker>
          ))}
          {pin && <CircleMarker center={[pin.lat, pin.lng]} radius={11} pathOptions={{ color: '#fff', weight: 3, fillColor: '#0e6b73', fillOpacity: 1 }} />}
        </MapContainer>
        {adding && (
          <div className="pointer-events-none absolute inset-x-0 top-3 z-[1000] flex justify-center px-4">
            <span className="inline-flex items-center gap-2 rounded-md border border-ink/15 bg-white px-3 py-2 text-sm font-semibold shadow-[var(--shadow-float)]">
              <MapPin aria-hidden="true" className="size-4 text-brand-700" />
              Tap the map where the place is
            </span>
          </div>
        )}
      </div>

      <section className="relative z-[1001] -mt-5 flex-1 overflow-y-auto rounded-t-[20px] bg-mist shadow-[var(--shadow-sheet)] md:mt-0 md:w-[440px] md:flex-none md:rounded-none md:border-l md:border-line md:shadow-none">
        <div className="mx-auto max-w-xl space-y-4 px-4 pb-8 pt-3">
          <BackLink />
          <PageTitle intro="PGs, hostels, cafés, bus stops and ATMs, rated 1 to 5 for how safe women felt there.">Safe places</PageTitle>

          {savedId && (
            <Notice tone="success">
              Your place was sent for review.{' '}
              <Link to={`/places/${savedId}`} className="font-semibold underline">
                View it
              </Link>
            </Notice>
          )}
          {error && <Notice tone="error">{error}</Notice>}

          {adding ? (
            <AddPlaceForm
              pin={pin}
              onCancel={() => (setAdding(false), setPin(null))}
              onSaved={(id) => {
                setAdding(false);
                setPin(null);
                setSavedId(id);
                load();
              }}
            />
          ) : (
            <Button block onClick={() => (setAdding(true), setSavedId(null))} icon={Plus}>
              Add a place
            </Button>
          )}

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by type">
            <Chip selected={filter === 'all'} onClick={() => setFilter('all')}>
              All
            </Chip>
            {Object.entries(PLACE_TYPES).map(([t, cfg]) => (
              <Chip key={t} selected={filter === t} onClick={() => setFilter(t)} icon={iconFor(PLACE_ICONS, t)}>
                {cfg.label}
              </Chip>
            ))}
          </div>

          {places === null && <Spinner />}
          {places && !shown.length && <Empty icon={Star} title="No places of this type yet">Be the first to add one.</Empty>}
          {shown.length > 0 && (
            <List>
              {shown.map((p) => (
                <ListRow
                  key={p.id}
                  to={`/places/${p.id}`}
                  icon={iconFor(PLACE_ICONS, p.type)}
                  title={
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span>{p.name}</span>
                      {p.status !== 'approved' && <StatusBadge status={p.status} />}
                      {p.is_sample && <SampleBadge />}
                      {p.created_by === user?.id && <span className="rounded-md bg-brand-100 px-1.5 py-px text-xs font-semibold text-brand-800">Yours</span>}
                    </span>
                  }
                  subtitle={
                    <span className="flex flex-wrap items-center gap-x-2">
                      <span>{PLACE_TYPES[p.type]?.label}</span>
                      <Stars avg={p.avg_safety} count={p.rating_count} />
                    </span>
                  }
                />
              ))}
            </List>
          )}
          <Fine className="px-1">Ratings are opinions of ARGUS users and may be incomplete. They don't guarantee safety.</Fine>
        </div>
      </section>
    </div>
  );
}
