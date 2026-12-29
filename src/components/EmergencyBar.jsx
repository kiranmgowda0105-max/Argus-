// SOS + Call 112: always visible at the bottom of the active trip screen.
// SOS sends the live location to every linked contact after a 3-second countdown (protects against
// pocket taps, needs no second tap). Never contacts the police automatically.
// If the internet is down or slow, or not every contact was reached, it offers a ready-written SMS.
import { useEffect, useRef, useState } from 'react';
import { MessageSquare, Phone, Siren } from 'lucide-react';
import { sendSos } from '../lib/trips.js';
import { getPositionOnce } from '../hooks/useRideSensors.js';
import { useAuth } from '../hooks/useAuth.jsx';
import { listContacts } from '../lib/contacts.js';
import { loadSosContacts, smsHref, sosSmsText } from '../lib/sosSms.js';

const COUNTDOWN = 3;
const SLOW_MS = 4000; // still not sent after this long → offer the SMS as well

function SmsBackup({ contacts, text }) {
  const cls = 'flex min-h-14 w-full items-center justify-center gap-2 rounded-md bg-white px-3 text-lg font-bold text-ink ring-2 ring-inset ring-ink';
  return (
    <div className={`mb-2.5 grid gap-2 ${contacts.length > 2 ? "grid-cols-2" : ""}`}>
      {contacts.map((c) => (
        <a key={c.id} href={smsHref(c.phone, text)} className={cls}>
          <MessageSquare aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.25} />
          <span className="truncate">SMS {c.name}</span>
        </a>
      ))}
      {!contacts.length && (
        <a href={smsHref('', text)} className={cls}>
          <MessageSquare aria-hidden="true" className="size-5 shrink-0" strokeWidth={2.25} />
          SMS someone you trust
        </a>
      )}
      <p className="col-span-full text-center text-xs text-ink/70">Works without internet. Your SMS app opens with the message ready: press Send.</p>
    </div>
  );
}

export default function EmergencyBar({ tripId = null, position = null, trackUrl = null, sosRequest = 0, onSent }) {
  const { user, profile } = useAuth();
  const [count, setCount] = useState(null); // null = idle; number = counting down
  const [state, setState] = useState({ kind: 'idle', text: '' }); // idle | sending | sent | error
  const [offerSms, setOfferSms] = useState(false);
  const [lastPos, setLastPos] = useState(null); // one-off fix, when the ride has no GPS position yet
  const [contacts, setContacts] = useState([]);
  const timer = useRef(null);

  useEffect(() => () => clearInterval(timer.current), []);

  // Numbers saved on this phone first; refreshed while there is internet.
  const userId = user?.id;
  useEffect(() => {
    setContacts(loadSosContacts(userId));
    listContacts().then((c) => setContacts(c.filter((x) => x.phone))).catch(() => {});
  }, [userId]);

  // "I need help" on the "Are you OK?" screen sends from here too, so it gets the same SMS backup.
  useEffect(() => {
    if (!sosRequest) return;
    clearInterval(timer.current);
    send();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sosRequest]);

  async function send() {
    setCount(null);
    setState({ kind: 'sending', text: 'Sending SOS…' });
    if (navigator.onLine === false) setOfferSms(true);
    const slow = setTimeout(() => {
      setOfferSms(true);
      setState({ kind: 'sending', text: 'Still trying to send over the internet. Send an SMS as well.' });
    }, SLOW_MS);
    try {
      const pos = position ?? (await getPositionOnce());
      if (pos) setLastPos({ ...pos, ts: pos.ts ?? Date.now() });
      const r = await sendSos({ tripId, lat: pos?.lat, lng: pos?.lng, accuracy: pos?.accuracy });
      if (r.duplicate) setState({ kind: 'sent', text: 'SOS already sent a moment ago. Your contacts can follow your live location.' });
      else if (!r.sent) {
        setOfferSms(true);
        const why = r.total ? 'Telegram could not reach your contacts' : 'No trusted contact has linked Telegram';
        setState({ kind: 'error', text: `${why}, so nobody was alerted${r.retrying ? ' yet. ARGUS keeps trying, but don\'t wait for it' : ''}. Send an SMS, or call 112 now if you are in danger.` });
      } else {
        setOfferSms(r.sent < r.total);
        setState({ kind: 'sent', text: `SOS sent to ${r.sent} of ${r.total} contact${r.total > 1 ? 's' : ''} with your location.${tripId ? ' Keep this screen open so they can follow you live.' : ''}` });
      }
      onSent?.();
    } catch (err) {
      setOfferSms(true);
      const why = err.status ? err.message : 'no internet connection';
      setState({ kind: 'error', text: `SOS could not be sent (${why}). Send an SMS, or call 112 now if you are in danger.` });
    } finally {
      clearTimeout(slow);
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
      {offerSms && <SmsBackup contacts={contacts} text={sosSmsText({ name: profile?.name, position: position ?? lastPos, trackUrl })} />}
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
