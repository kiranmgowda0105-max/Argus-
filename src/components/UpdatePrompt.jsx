// Registers the service worker (production only) and shows a small "New version available" bar.
// The page never reloads by itself, so an active ride is never interrupted: the user taps Refresh.
import { useRegisterSW } from 'virtual:pwa-register/react';

const HOUR = 60 * 60 * 1000;

export default function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // Look for a new version every hour while the app stays open.
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => registration.update().catch(() => {}), HOUR);
    },
  });

  if (!needRefresh) return null;
  return (
    <div role="status" className="fixed inset-x-2 top-16 z-[3000] mx-auto flex max-w-md items-center gap-2 rounded-xl bg-slate-900 p-3 text-sm text-white shadow-lg">
      <span className="flex-1">New version available.</span>
      <button type="button" onClick={() => updateServiceWorker(true)} className="h-10 rounded-lg bg-white px-4 font-semibold text-slate-900">
        Refresh
      </button>
      <button type="button" onClick={() => setNeedRefresh(false)} className="h-10 rounded-lg px-3 text-slate-300">
        Later
      </button>
    </div>
  );
}
