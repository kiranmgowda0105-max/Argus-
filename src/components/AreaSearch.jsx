import { useState } from 'react';
import { geocode } from '../lib/nominatim.js';
import { inBengaluru } from '../lib/reports.js';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { Button, Notice, inputClass } from './ui.jsx';

// Choose the area to look at: search a place (Nominatim, on submit only) or use your location ONCE.
// The location is read only when the button is tapped and is never stored or sent to our server.
export default function AreaSearch({ onArea }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function search(e) {
    e.preventDefault();
    if (!query.trim()) return;
    setBusy(true);
    setError('');
    try {
      const found = await geocode(query);
      if (!found.length) setError('No place found in Bengaluru. Try another name.');
      if (found.length === 1) pick(found[0]);
      else setResults(found);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function pick(p) {
    setResults([]);
    onArea({ lat: p.lat, lng: p.lng, label: p.name });
  }

  function useMyLocation() {
    if (!navigator.geolocation) return setError('Your browser cannot share location. Search a place instead.');
    setBusy(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!inBengaluru(p)) return setError('You seem to be outside Bengaluru. Search a place instead.');
        onArea({ ...p, label: 'Your location' });
      },
      () => {
        setBusy(false);
        setError('Could not get your location. Search a place instead.');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  return (
    <div className="space-y-2">
      <form onSubmit={search} className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-ink/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Area, e.g. Koramangala"
            aria-label="Area to search"
            enterKeyHint="search"
            className={`${inputClass} pl-11`}
          />
        </div>
        <Button type="submit" disabled={busy}>
          Search
        </Button>
      </form>
      <Button variant="secondary" block onClick={useMyLocation} disabled={busy} icon={LocateFixed}>
        {busy ? 'Please wait…' : 'Use my location once'}
      </Button>
      {results.length > 1 && (
        <ul className="divide-y divide-line overflow-hidden rounded-md bg-white">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button type="button" onClick={() => pick(r)} className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-mist/60">
                <MapPin aria-hidden="true" className="size-4 shrink-0 text-brand-700" />
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
