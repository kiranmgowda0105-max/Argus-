// Browser features Ride Mode needs while the trip screen is open.
import { useEffect, useState } from 'react';

// Keeps the screen on (Screen Wake Lock API: Chrome/Android, Safari 16.4+), because a web page
// cannot track location once the phone is locked. Re-acquired when the user comes back to the tab.
export function useWakeLock(enabled) {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled || !supported) return;
    let lock = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) return lock.release();
        setActive(true);
        lock.addEventListener('release', () => setActive(false));
      } catch {
        setActive(false);
      }
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      lock?.release().catch(() => {});
      setActive(false);
    };
  }, [enabled, supported]);
  return { supported, active };
}

// Watches the phone's GPS while `enabled`. position = { lat, lng, accuracy, ts } | null
export function useGeolocation(enabled) {
  const [position, setPosition] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled) return;
    if (!('geolocation' in navigator)) {
      setError('This browser cannot share location.');
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setError('');
        setPosition({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, ts: p.timestamp });
      },
      (e) =>
        setError(
          e.code === 1
            ? 'Location is blocked. Your contacts cannot see where you are. Allow location for this site in your browser settings.'
            : 'Waiting for GPS… Move near a window or outdoors.'
        ),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
  return { position, error };
}

// Re-renders every `ms` (for countdowns).
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

// One-off position (for SOS without an active trip, or the Start Ride form).
export function getPositionOnce(timeout = 8000) {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 30000 }
    );
  });
}

// Short beep + vibration to get attention for "Are you OK?".
export function alertUser() {
  try {
    navigator.vibrate?.([400, 200, 400, 200, 400]);
  } catch {
    /* not supported */
  }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.value = 0.25;
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch {
    /* audio blocked */
  }
}
