// Full-screen "Are you OK?" check, shown when the ride leaves every suggested route or stops for a long time.
// If not answered before the deadline, the server alerts the trusted contacts.
import { useEffect, useRef } from 'react';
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
    <div className="fixed inset-0 z-[2000] flex flex-col items-center justify-center gap-5 bg-amber-400 p-6 text-center text-amber-950" role="alertdialog" aria-labelledby="ok-title">
      <h2 id="ok-title" className="text-4xl font-extrabold">Are you OK?</h2>
      <p className="max-w-sm text-lg">{reason}</p>
      {check.alertSent ? (
        <p className="max-w-sm rounded-xl bg-red-700 p-3 font-semibold text-white">
          No answer in time, so your trusted contacts were alerted. Tap “I'm OK” to tell them you are fine.
        </p>
      ) : (
        <p className="text-lg font-semibold">
          Your contacts will be alerted in <span className="text-3xl tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
        </p>
      )}
      <button type="button" onClick={onOk} disabled={busy} className="h-20 w-full max-w-sm rounded-2xl bg-green-700 text-2xl font-bold text-white shadow-lg disabled:opacity-60">
        ✅ I'm OK
      </button>
      <button type="button" onClick={onSos} className="h-16 w-full max-w-sm rounded-2xl bg-red-600 text-xl font-bold text-white shadow-lg">
        🆘 I need help: send SOS
      </button>
      <a href="tel:112" className="flex h-14 w-full max-w-sm items-center justify-center rounded-2xl bg-slate-900 text-lg font-bold text-white">
        📞 Call 112
      </a>
    </div>
  );
}
