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
    <div role="status" className="fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+4rem)] z-[3000] mx-auto flex max-w-md items-center gap-2 rounded-md bg-ink p-3 pl-4 text-sm text-white shadow-[var(--shadow-float)]">
      <span className="flex-1 font-medium">A new version of ARGUS is ready.</span>
      <button type="button" onClick={() => updateServiceWorker(true)} className="min-h-10 rounded-md bg-white px-4 font-semibold text-ink">
        Refresh
      </button>
      <button type="button" onClick={() => setNeedRefresh(false)} className="min-h-10 rounded-md px-3 text-white/70">
        Later
      </button>
    </div>
  );
}
