import { useEffect, useState } from 'react';
import { CircleCheck, LocateFixed, MapPin, MapPinPlus } from 'lucide-react';
import { Button, ButtonLink, Notice, Page } from '../components/ui.jsx';
import PinPicker from '../components/PinPicker.jsx';
import ReportForm from '../components/ReportForm.jsx';
import SameProblem from '../components/SameProblem.jsx';
import { submitReport, inBengaluru, findDuplicate, confirmReport } from '../lib/reports.js';

export default function Report() {
  const [pin, setPin] = useState(null);
  const [flyTo, setFlyTo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);
  const [sentId, setSentId] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [category, setCategory] = useState('');
  const [match, setMatch] = useState(null); // the same problem, already reported near the pin
  const [confirmedId, setConfirmedId] = useState(null);

  // Only a hint: if the check fails, the report can still be sent.
  useEffect(() => {
    let cancelled = false;
    setMatch(null);
    if (!pin || !category) return;
    findDuplicate({ ...pin, category })
      .then((m) => !cancelled && setMatch(m))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pin, category]);

  async function confirmMatch() {
    setBusy(true);
    setError('');
    try {
      await confirmReport(match.report.id);
      setConfirmedId(match.report.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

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

  const doneId = sentId ?? confirmedId;
  if (doneId) {
    return (
      <Page>
        <div className="space-y-2 pt-4">
          <CircleCheck aria-hidden="true" className="size-10 text-safe" strokeWidth={1.75} />
          <h1 className="display text-[2rem]">{sentId ? 'Report sent' : 'Report confirmed'}</h1>
          <p className="leading-relaxed text-ink/70">
            {sentId
              ? 'A moderator will review it. Once approved, it appears on the heatmap and counts in route scores.'
              : 'Thank you. Confirmed reports count a little more in route scores.'}
          </p>
        </div>
        <div className="grid gap-2">
          <Button
            onClick={() => {
              setSentId(null);
              setConfirmedId(null);
              setCategory('');
              setPin(null);
              setFormKey((k) => k + 1);
            }}
            icon={MapPinPlus}
          >
            Report another place
          </Button>
          <ButtonLink to={`/reports/${doneId}`} variant="secondary">
            {sentId ? 'View your report' : 'View the report'}
          </ButtonLink>
        </div>
      </Page>
    );
  }

  return (
    <div className="flex h-full flex-col md:flex-row">
      <div className="relative h-[40vh] shrink-0 md:h-full md:flex-1">
        <PinPicker pin={pin} onPick={pick} flyOnChange={flyTo} />
        <div className="pointer-events-none absolute inset-x-0 top-3 z-[1000] flex justify-center px-4">
          <span className="inline-flex items-center gap-2 rounded-md border border-ink/15 bg-white px-3 py-2 text-sm font-semibold shadow-[var(--shadow-float)]">
            <MapPin aria-hidden="true" className={`size-4 ${pin ? 'text-safe' : 'text-brand-700'}`} />
            {pin ? 'Pin placed. Tap again to move it.' : 'Tap the map where it happened'}
          </span>
        </div>
      </div>
      <section className="relative z-[1001] -mt-5 flex-1 overflow-y-auto rounded-t-[20px] bg-mist shadow-[var(--shadow-sheet)] md:mt-0 md:w-[440px] md:flex-none md:rounded-none md:border-l md:border-line md:shadow-none">
        <div className="mx-auto max-w-xl space-y-4 px-4 pb-8 pt-2.5">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-ink/15 md:hidden" aria-hidden="true" />
          <h1 className="display text-[1.75rem] leading-tight">Report an unsafe spot</h1>
          <Button variant="secondary" block onClick={useMyLocation} disabled={locating} icon={LocateFixed}>
            {locating ? 'Finding you…' : 'Use my current location'}
          </Button>
          {error && <Notice tone="error">{error}</Notice>}
          <ReportForm
            key={formKey}
            hasPin={Boolean(pin)}
            busy={busy}
            onSubmit={handleSubmit}
            onCategory={setCategory}
            duplicate={match && <SameProblem match={match} busy={busy} onConfirm={confirmMatch} />}
          />
        </div>
      </section>
    </div>
  );
}
