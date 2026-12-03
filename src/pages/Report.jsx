import { useState } from 'react';
import { Link } from 'react-router-dom';
import PinPicker from '../components/PinPicker.jsx';
import ReportForm from '../components/ReportForm.jsx';
import { submitReport, inBengaluru } from '../lib/reports.js';

export default function Report() {
  const [pin, setPin] = useState(null);
  const [flyTo, setFlyTo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const [sentId, setSentId] = useState(null);
  const [formKey, setFormKey] = useState(0);

  function pick(p) {
    setFlyTo(false);
    if (!inBengaluru(p)) return setError('ARGUS covers Bengaluru only. Please pick a place in the city.');
    setError('');
    setPin(p);
  }

  // Only runs when the user taps the button (handbook: location only when dropping a pin).
  function useMyLocation() {
    if (!navigator.geolocation) return setError('Your browser cannot share location. Tap the map instead.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!inBengaluru(p)) return setError('You seem to be outside Bengaluru. Tap the map to pick the place.');
        setError('');
        setFlyTo(true);
        setPin(p);
      },
      () => {
        setLocating(false);
        setError('Could not get your location. Tap the map instead.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(values) {
    setBusy(true);
    setError('');
    try {
      setSentId(await submitReport({ ...pin, ...values }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (sentId) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-6">
        <h1 className="text-2xl font-bold">Thank you</h1>
        <p className="text-slate-700">Your report was sent. A moderator will review it, and once approved it will appear on the heatmap and count in route scores.</p>
        <Link to={`/reports/${sentId}`} className="flex h-12 items-center justify-center rounded-xl border border-indigo-700 font-semibold text-indigo-700">View your report</Link>
        <button
          type="button"
          onClick={() => {
            setSentId(null);
            setPin(null);
            setFormKey((k) => k + 1);
          }}
          className="h-12 w-full rounded-xl bg-indigo-700 font-semibold text-white"
        >
          Report another place
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="relative h-[40vh] shrink-0 md:h-full md:flex-1">
        <PinPicker pin={pin} onPick={pick} flyOnChange={flyTo} />
        <div className="pointer-events-none absolute inset-x-0 top-2 z-[1000] flex justify-center px-4">
          <span className="rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium shadow">
            {pin ? 'Pin placed. Tap again to move it.' : 'Tap the map where it happened'}
          </span>
        </div>
      </div>
      <section className="flex-1 overflow-y-auto p-4 md:w-[440px] md:flex-none">
        <h1 className="mb-3 text-xl font-bold">Report an unsafe spot</h1>
        <button
          type="button"
          onClick={useMyLocation}
          disabled={locating}
          className="mb-4 h-12 w-full rounded-xl border border-slate-300 bg-white font-medium disabled:opacity-60"
        >
          {locating ? 'Finding you…' : '📍 Use my current location'}
        </button>
        {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <ReportForm key={formKey} hasPin={Boolean(pin)} busy={busy} onSubmit={handleSubmit} />
      </section>
    </div>
  );
}
