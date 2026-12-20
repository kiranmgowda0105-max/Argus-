// SOS + Call 112: always visible at the bottom of the active trip screen.
// SOS sends the live location to every linked contact after a 3-second countdown (protects against
// pocket taps, needs no second tap). Never contacts the police automatically.
import { useEffect, useRef, useState } from 'react';
import { Phone, Siren } from 'lucide-react';
import { sendSos } from '../lib/trips.js';
import { getPositionOnce } from '../hooks/useRideSensors.js';

const COUNTDOWN = 3;

export default function EmergencyBar({ tripId = null, position = null, onSent }) {
  const [count, setCount] = useState(null); // null = idle; number = counting down
  const [state, setState] = useState({ kind: 'idle', text: '' }); // idle | sending | sent | error
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);

  async function send() {
    setCount(null);
    setState({ kind: 'sending', text: 'Sending SOS…' });
    try {
      const pos = position ?? (await getPositionOnce());
      const r = await sendSos({ tripId, lat: pos?.lat, lng: pos?.lng, accuracy: pos?.accuracy });
      if (r.duplicate) setState({ kind: 'sent', text: 'SOS already sent a moment ago. Your contacts can follow your live location.' });
      else if (!r.total) setState({ kind: 'error', text: 'No trusted contact has linked Telegram, so nobody was alerted. Call 112 now if you are in danger.' });
      else setState({ kind: 'sent', text: `SOS sent to ${r.sent} of ${r.total} contact${r.total > 1 ? 's' : ''} with your location.${tripId ? ' Keep this screen open so they can follow you live.' : ''}` });
      onSent?.();
    } catch (err) {
      setState({ kind: 'error', text: `SOS could not be sent (${err.message}). Call 112 now if you are in danger.` });
    }
  }

  function startCountdown() {
    if (count !== null || state.kind === 'sending') return;
    setState({ kind: 'idle', text: '' });
    let n = COUNTDOWN;
    setCount(n);
    timer.current = setInterval(() => {
      n -= 1;
      if (n <= 0) {
        clearInterval(timer.current);
        send();
      } else setCount(n);
    }, 1000);
  }

  function cancel() {
    clearInterval(timer.current);
    setCount(null);
  }

  const tone =
    state.kind === 'error' ? 'bg-risk-soft text-[#7a1810]' : state.kind === 'sent' ? 'bg-safe-soft text-[#124d30]' : 'bg-mist text-ink/80';

  return (
    <div className="shrink-0 border-t border-line bg-white px-3 pt-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
      {state.text && (
        <p className={`mb-2.5 rounded-md px-3 py-2.5 text-sm leading-snug ${tone}`} role="status">
          {state.text}
        </p>
      )}
      {count !== null ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={send}
            className="relative h-16 flex-1 overflow-hidden rounded-md bg-signal text-lg font-bold text-white"
          >
            <span className="absolute inset-y-0 left-0 bg-white/20 transition-[width] duration-1000 ease-linear" style={{ width: `${((COUNTDOWN - count + 1) / COUNTDOWN) * 100}%` }} aria-hidden="true" />
            <span className="relative flex items-center justify-center gap-3">
              <span className="signage text-[2.4rem]">{count}</span>
              <span className="text-left text-sm font-semibold leading-tight">Sending SOS<br />Tap to send now</span>
            </span>
          </button>
          <button type="button" onClick={cancel} className="h-16 w-28 rounded-md bg-white text-lg font-semibold text-ink ring-2 ring-inset ring-ink/20">
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={startCountdown}
            disabled={state.kind === 'sending'}
            className="flex h-16 flex-1 items-center justify-center gap-2.5 rounded-md bg-signal text-white transition-colors hover:bg-signal-dark disabled:opacity-60"
          >
            <Siren aria-hidden="true" className="size-6" strokeWidth={2.25} />
            <span className="signage text-[2.4rem] tracking-[0.04em]">SOS</span>
          </button>
          <a href="tel:112" aria-label="Call 112" className="flex h-16 flex-1 items-center justify-center gap-2.5 rounded-md bg-ink text-white">
            <Phone aria-hidden="true" className="size-6" strokeWidth={2.25} />
            <span className="text-base font-bold">Call</span>
            <span className="signage text-[2.4rem]">112</span>
          </a>
        </div>
      )}
      <p className="mt-2 text-center text-xs text-ink/55">SOS alerts your trusted contacts. ARGUS never contacts the police for you.</p>
    </div>
  );
}
