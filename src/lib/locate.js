// One accurate GPS position, asked for only when the user taps a location button.
// A phone's first fix is often rough (Wi-Fi / cell tower), so listen a few seconds more and use the
// best one. Resolves { lat, lng, accuracy } (metres); rejects with a message to show.
//
// No clock runs while the "Allow location?" popup is open: the browser's own `timeout` starts only
// after the user has answered it, and our short wait starts at the first fix.
export const GOOD_ACCURACY_M = 25; // good enough: stop waiting
export const ROUGH_ACCURACY_M = 60; // worse than this: ask the user to check the pin on the map

const BLOCKED = 'Location is blocked for this site. Allow it in your browser settings, or pick the place on the map.';
const NOT_FOUND = "Could not get your location. Check that your phone's Location is on, or pick the place on the map.";

const toPoint = ({ coords }) => ({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });

export function locateMe({ settle = 4000, timeout = 12000, geolocation = globalThis.navigator?.geolocation } = {}) {
  return new Promise((resolve, reject) => {
    if (!geolocation) return reject(new Error('This browser cannot share location. Pick the place on the map instead.'));
    let best = null;
    let done = false;
    let watchId = null;
    let timer = null;
    const stop = () => {
      done = true;
      clearTimeout(timer);
      if (watchId !== null) geolocation.clearWatch(watchId);
    };
    const finish = () => {
      if (done) return;
      stop();
      resolve(best);
    };
    watchId = geolocation.watchPosition(
      (pos) => {
        if (done) return;
        const p = toPoint(pos);
        if (!best || p.accuracy < best.accuracy) best = p;
        if (best.accuracy <= GOOD_ACCURACY_M) finish();
        else timer ??= setTimeout(finish, settle);
      },
      (e) => {
        if (done || (best && e.code !== 1)) return; // we have a position: keep the short wait
        stop();
        if (e.code === 1) return reject(new Error(BLOCKED));
        // No GPS (common indoors): a rough Wi-Fi / cell position still puts the map in the right area.
        geolocation.getCurrentPosition(
          (pos) => resolve(toPoint(pos)),
          (e2) => reject(new Error(e2.code === 1 ? BLOCKED : NOT_FOUND)),
          { enableHighAccuracy: false, maximumAge: 60000, timeout: 8000 }
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout }
    );
    if (done) geolocation.clearWatch(watchId); // finished before watchPosition returned
  });
}
