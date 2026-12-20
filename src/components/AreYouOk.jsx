// Full-screen "Are you OK?" check, shown when the ride leaves every suggested route or stops for a long time.
// If not answered before the deadline, the server alerts the trusted contacts.
import { useEffect, useRef } from 'react';
import { CircleCheck, Phone, Siren } from 'lucide-react';
import { useNow, alertUser } from '../hooks/useRideSensors.js';

export default function AreYouOk({ check, onOk, onSos, onTimeout, busy }) {
  const now = useNow(500);
  const left = Math.max(0, Math.ceil((new Date(check.deadline) - now) / 1000));
  const fired = useRef(false);

  useEffect(() => {
    alertUser();
    const id = setInterval(alertUser, 15000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left === 0 && !check.alertSent && !fired.current) {
      fired.current = true;
      onTimeout?.();
    }
  }, [left, check.alertSent, onTimeout]);

  const reason =
    check.reason === 'deviation'
      ? 'Your ride is more than 300 m away from all the suggested routes.'
      : 'You have not moved for more than 5 minutes, and you are not at your destination yet.';

  return (
    <div
      className="fixed inset-0 z-[2000] flex flex-col items-center justify-center gap-5 overflow-y-auto bg-[#f6c343] p-6 text-center text-[#3a2600]"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="ok-title"
      aria-describedby="ok-reason"
    >
      <h2 id="ok-title" className="display text-5xl">Are you OK?</h2>
      <p id="ok-reason" className="max-w-sm text-lg leading-snug">{reason}</p>
      {check.alertSent ? (
        <p className="max-w-sm rounded-md bg-risk p-4 font-semibold text-white">
          No answer in time, so your trusted contacts were alerted. Tap “I'm OK” to tell them you are fine.
        </p>
      ) : (
        <p className="text-lg font-semibold">
          Your contacts will be alerted in{' '}
          <span className="signage mt-2 block text-[5rem]">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
          </span>
        </p>
      )}
      <div className="w-full max-w-sm space-y-3">
        <button
          type="button"
          onClick={onOk}
          disabled={busy}
          autoFocus
          className="flex h-20 w-full items-center justify-center gap-2 rounded-md bg-safe text-2xl font-bold text-white shadow-lg disabled:opacity-60"
        >
          <CircleCheck aria-hidden="true" className="size-7" strokeWidth={2.25} />
          I'm OK
        </button>
        <button type="button" onClick={onSos} className="flex h-16 w-full items-center justify-center gap-2 rounded-md bg-signal text-xl font-bold text-white">
          <Siren aria-hidden="true" className="size-6" strokeWidth={2.25} />
          I need help: send SOS
        </button>
        <a href="tel:112" className="flex h-14 w-full items-center justify-center gap-2 rounded-md bg-ink text-lg font-bold text-white">
          <Phone aria-hidden="true" className="size-5" strokeWidth={2.25} />
          Call <span className="signage text-[2rem]">112</span>
        </a>
      </div>
    </div>
  );
}
