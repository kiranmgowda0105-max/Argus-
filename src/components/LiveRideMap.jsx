// Live ride map with a 3D / 2D switch. The normal map is always there; 3D is drawn on top when it is ready.
// If 3D cannot load or crashes, it is simply removed, so the ride screen and SOS never depend on it.
import { Component, useCallback, useEffect, useState } from 'react';
import RideMap from './RideMap.jsx';

const KEY = 'argus.ride3d';
const wants3D = () => {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
};

class Guard extends Component {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}

export default function LiveRideMap(props) {
  const [on, setOn] = useState(wants3D);
  const [failed, setFailed] = useState(false);
  const [Map3D, setMap3D] = useState(null);
  const fail = useCallback(() => setFailed(true), []);
  const usable = props.route?.length > 1;

  useEffect(() => {
    if (!on || !usable || Map3D) return;
    import('./RideMap3D.jsx').then((m) => setMap3D(() => m.default)).catch(fail);
  }, [on, usable, Map3D, fail]);

  function toggle() {
    const next = !on || failed;
    setFailed(false);
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? 'on' : 'off');
    } catch {
      /* private mode: the choice lasts until the page is closed */
    }
  }

  const show3D = on && usable && !failed;
  return (
    <>
      <RideMap {...props} />
      {show3D && Map3D && (
        <Guard onFail={fail}>
          <Map3D route={props.route} alternatives={props.alternatives} me={props.me} dest={props.dest} onFail={fail} />
        </Guard>
      )}
      {usable && (
        <button
          type="button"
          onClick={toggle}
          aria-label={show3D ? 'Switch to the normal map' : 'Switch to the 3D map'}
          className="absolute right-2.5 top-2.5 z-[1000] size-11 rounded-md border border-ink/20 bg-white text-sm font-bold text-ink shadow-[var(--shadow-float)]"
        >
          {show3D ? '2D' : '3D'}
        </button>
      )}
    </>
  );
}
