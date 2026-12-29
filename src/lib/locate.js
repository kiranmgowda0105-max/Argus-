// One accurate GPS position, asked for only when the user taps a location button.
// A phone's first fix is often rough (Wi-Fi / cell tower), so keep listening for a few seconds and
// use the best one. Resolves { lat, lng, accuracy } (metres); rejects with a message to show.
export const GOOD_ACCURACY_M = 20; // good enough: stop waiting
export const ROUGH_ACCURACY_M = 60; // worse than this: ask the user to check the pin on the map

export function locateMe({ timeout = 10000, geolocation = globalThis.navigator?.geolocation } = {}) {
  return new Promise((resolve, reject) => {
    if (!geolocation) return reject(new Error('This browser cannot share location. Pick the place on the map instead.'));
    let best = null;
    let done = false;
    let watchId = null;
    const finish = (error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (watchId !== null) geolocation.clearWatch(watchId);
      if (best) resolve(best);
      else reject(new Error(error ?? 'Could not get your location. Move near a window, or pick the place on the map.'));
    };
    const timer = setTimeout(finish, timeout);
    watchId = geolocation.watchPosition(
      ({ coords }) => {
        if (!best || coords.accuracy < best.accuracy) best = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
        if (best.accuracy <= GOOD_ACCURACY_M) finish();
      },
      (e) => {
        if (e.code === 1) finish('Location is blocked for this site. Allow it in your browser settings, or pick the place on the map.');
        // other errors: a later fix may still arrive before the timeout
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout }
    );
    if (done) geolocation.clearWatch(watchId); // finished before watchPosition returned
  });
}
