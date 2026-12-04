// SOS + Call 112: always visible at the bottom of the active trip screen.
// SOS sends the live location to every linked contact after a 3-second countdown (protects against
// pocket taps, needs no second tap). Never contacts the police automatically.
import { useEffect, useRef, useState } from 'react';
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

  return (
    <div className="shrink-0 border-t border-slate-200 bg-white p-2" style={{ paddingBottom: 'calc(0.5rem + env(safe-area-inset-bottom, 0px))' }}>
      {state.text && (
        <p className={`mb-2 rounded-lg p-2 text-sm ${state.kind === 'error' ? 'bg-red-100 text-red-900' : state.kind === 'sent' ? 'bg-green-100 text-green-900' : 'bg-slate-100'}`} role="status">
          {state.text}
        </p>
      )}
      {count !== null ? (
        <div className="flex gap-2">
          <button type="button" onClick={send} className="h-16 flex-1 rounded-xl bg-red-600 text-lg font-bold text-white">
            Sending SOS in {count}… (send now)
          </button>
          <button type="button" onClick={cancel} className="h-16 w-28 rounded-xl border-2 border-slate-300 text-lg font-semibold">
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <button type="button" onClick={startCountdown} disabled={state.kind === 'sending'} className="h-16 flex-1 rounded-xl bg-red-600 text-xl font-extrabold tracking-wide text-white shadow disabled:opacity-60">
            🆘 SOS
          </button>
          <a href="tel:112" className="flex h-16 flex-1 items-center justify-center rounded-xl bg-slate-900 text-xl font-bold text-white shadow">
            📞 Call 112
          </a>
        </div>
      )}
    </div>
  );
}
