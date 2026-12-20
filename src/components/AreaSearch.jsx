import { useState } from 'react';
import { geocode } from '../lib/nominatim.js';
import { inBengaluru } from '../lib/reports.js';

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
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Area, e.g. Koramangala"
          aria-label="Area to search"
          className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-base focus:border-indigo-600 focus:outline-none"
        />
        <button type="submit" disabled={busy} className="h-12 rounded-xl bg-indigo-700 px-4 font-semibold text-white disabled:opacity-60">
          Search
        </button>
      </form>
      <button type="button" onClick={useMyLocation} disabled={busy} className="h-12 w-full rounded-xl border border-slate-300 bg-white font-medium disabled:opacity-60">
        {busy ? 'Please wait…' : '📍 Use my location (once)'}
      </button>
      {results.length > 1 && (
        <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button type="button" onClick={() => pick(r)} className="min-h-12 w-full px-3 py-2 text-left text-sm">{r.name}</button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </div>
  );
}
