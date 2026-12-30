import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import MapView, { ROUTE_COLORS } from '../components/MapView.jsx';
import RouteCard from '../components/RouteCard.jsx';
import WhyPanel from '../components/WhyPanel.jsx';
import RouteVerdict from '../components/RouteVerdict.jsx';
import RiskWarning from '../components/RiskWarning.jsx';
import SafetySlider from '../components/SafetySlider.jsx';
import DepartureTime from '../components/DepartureTime.jsx';
import PlacePicker from '../components/PlacePicker.jsx';
import { reverseGeocode } from '../lib/nominatim.js';
import { locateMe, ROUGH_ACCURACY_M } from '../lib/locate.js';
import { fetchRoutes, fetchRouteAround } from '../lib/ors.js';
import { shapeKey, trafficLabel, withAround, withoutTraffic } from '../lib/traffic.js';
import { scoreRoute, recommend, prepareContext, spotsToAvoid, worthShowing } from '../lib/scoring.js';
import { DEFAULT_SAFETY_WEIGHT, SCORE_DISCLAIMER, STRETCH } from '../lib/config.js';
import { useScoringData } from '../hooks/useScoringData.js';
import { fetchApprovedReports, heatPoints, inBengaluru } from '../lib/reports.js';
import { saveDraft } from '../lib/trips.js';
import { Box, Car, Check, CirclePlay, Flame, Footprints, LocateFixed, MapPinned, Search, ShieldCheck } from 'lucide-react';
import { Button, ButtonLink, Fine, Notice, Segmented } from '../components/ui.jsx';
import { SampleBadge } from '../components/Badges.jsx';

const EMPTY = { text: '', selected: null };
const PROFILES = [
  { value: 'foot-walking', label: 'Walk', icon: Footprints },
  { value: 'driving-car', label: 'Drive', icon: Car },
];

function EnvStatus({ status }) {
  if (status.state === 'loading') {
    return (
      <Notice tone="info">
        Loading street data (police, lighting, open places): {status.loaded} of {status.total} map areas
      </Notice>
    );
  }
  if (status.state === 'partial') {
    return (
      <Notice tone="warn">
        OpenStreetMap is busy, so street data is missing for {status.total - status.loaded} of {status.total} map areas. Police, lighting and
        open-place bonuses may be lower than they should be. Search again in a few minutes.
      </Notice>
    );
  }
  return null;
}

// Explains the coloured parts of the selected route on the map.
function StretchLegend({ stretches }) {
  const levels = [['high', 'Higher risk'], ['some', 'Some risk']].filter(([l]) => stretches.some((s) => s.level === l));
  if (!levels.length) return null;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/70">
      <span>On the map, near reported problems:</span>
      {levels.map(([l, label]) => (
        <span key={l} className="inline-flex items-center gap-1.5 font-semibold text-ink">
          <span className="h-2 w-5 rounded-sm" style={{ backgroundColor: STRETCH.colors[l] }} aria-hidden="true" />
          {label}
        </span>
      ))}
    </p>
  );
}

// One of the two stacked place inputs. The dot on the left matches the start / end marker on the map.
function PlaceField({ id, label, placeholder, field, onChange, onMap, onLocate, locating, locateError, dot }) {
  const tool = 'inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-brand-700 hover:bg-mist disabled:opacity-60';
  const typed = Boolean(field.text.trim()) && !field.selected;
  return (
    <div>
      <div className="flex items-center gap-3 px-3">
        <span className={`size-3 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
        <label htmlFor={id} className="w-9 shrink-0 text-sm font-semibold text-ink/60">{label}</label>
        <input
          id={id}
          value={field.text}
          onChange={(e) => onChange({ text: e.target.value, selected: null })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !typed) return;
            e.preventDefault(); // search this place on the map instead of submitting the whole form
            e.currentTarget.blur();
            onMap();
          }}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          className="h-12 min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink/40 focus:outline-none"
        />
        {field.selected && <Check aria-label="Place found" className="size-5 shrink-0 text-safe" strokeWidth={2.5} />}
      </div>
      {field.selected && <p className="-mt-1.5 truncate pb-2 pl-[4.25rem] pr-3 text-xs text-ink/55">{field.selected.fullName}</p>}
      <div className="flex flex-wrap gap-x-2 pb-1 pl-[3.75rem] pr-2">
        {onLocate && (
          <button type="button" onClick={onLocate} disabled={locating} className={tool}>
            <LocateFixed aria-hidden="true" className={`size-4 ${locating ? 'animate-pulse' : ''}`} />
            {locating ? 'Finding you…' : 'My location'}
          </button>
        )}
        <button type="button" onClick={onMap} aria-label={`${label}: ${field.selected ? 'adjust on map' : typed ? 'find on map' : 'pick on map'}`} className={tool}>
          <MapPinned aria-hidden="true" className="size-4" />
          {field.selected ? 'Adjust on map' : typed ? 'Find on map' : 'Pick on map'}
        </button>
      </div>
      {locateError && (
        <div className="px-3 pb-3">
          <Notice tone="error">{locateError}</Notice>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const navigate = useNavigate();
  const [from, setFrom] = useState(EMPTY);
  const [to, setTo] = useState(EMPTY);
  const [profile, setProfile] = useState('foot-walking');
  const [departAt, setDepartAt] = useState(''); // '' = leave now
  const [safetyWeight, setSafetyWeight] = useState(DEFAULT_SAFETY_WEIGHT);
  const [status, setStatus] = useState('idle'); // idle | routing
  const [error, setError] = useState('');
  const [routes, setRoutes] = useState([]);
  const [search, setSearch] = useState(null); // { start, end, profile, departAt, timing } of these routes; timing = traffic details from the server
  const [around, setAround] = useState(null); // extra route that keeps clear of reported problems
  const [note, setNote] = useState('');
  const [picked, setPicked] = useState(null); // shape of the route the user tapped; null = follow the recommendation
  const [showHeat, setShowHeat] = useState(true);
  const [heat, setHeat] = useState([]);
  const [picker, setPicker] = useState(null); // { which: 'from' | 'to', start } while the full-screen map is open
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState(''); // shown right under the button, not below the form
  const latest = useRef({}); // current values for GPS / address answers that arrive later
  latest.current = { from, to, profile, departAt };
  const [View3D, setView3D] = useState(null); // the 3D view while it is open; its code is loaded on demand
  const [error3D, setError3D] = useState('');
  const locateRun = useRef(0); // typing or picking another start cancels a GPS search
  const routeRun = useRef(0); // only the newest route search may show its result

  // Heatmap of unsafe areas: approved reports only (RLS + the status filter keep pending/rejected out).
  useEffect(() => {
    fetchApprovedReports()
      .then((r) => setHeat(heatPoints(r)))
      .catch(() => setHeat([]));
  }, []);

  // Reports, route ratings and OpenStreetMap data for the area around the routes.
  const allRoutes = useMemo(() => (around ? [...routes, around] : routes), [routes, around]);
  // New times for the same roads must not load the street data again.
  const roadsKey = allRoutes.map(shapeKey).sort().join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const roads = useMemo(() => allRoutes, [roadsKey]);
  const { reports, ratings, env, lights, envStatus, error: dataError } = useScoringData(roads);
  const ctx = useMemo(
    () =>
      prepareContext({
        reports,
        ratings,
        police: env.police,
        activity: env.activity,
        roads: env.road,
        lights,
        envLoaded: envStatus.loaded > 0,
        envComplete: envStatus.total > 0 && envStatus.loaded === envStatus.total,
      }),
    [reports, ratings, env, lights, envStatus.loaded, envStatus.total]
  );

  // Score every route in the browser. Changing the departure time re-scores instantly;
  // driving times follow a moment later.
  const { routes: scored, trafficUsed } = useMemo(() => {
    const now = new Date();
    const when = departAt ? new Date(departAt) : now;
    const list = allRoutes.map((r) => ({ ...r, safety: scoreRoute(r, ctx, { when, now }) }));
    return withAround(list.filter((r) => !r.around), Boolean(search?.timing.trafficUsed), list.find((r) => r.around), worthShowing);
  }, [allRoutes, search, departAt, ctx]);

  // Driving times depend on when you leave. Not needed if the server has no traffic service.
  const timesCurrent = !search?.timing.trafficAvailable || search.departAt === departAt;
  useEffect(() => {
    if (!search || timesCurrent) return;
    let cancelled = false; // a newer time or search makes this answer old
    const timer = setTimeout(async () => {
      try {
        const { routes: fresh, note: freshNote, ...timing } = await fetchRoutes(search.start, search.end, search.profile, departAt);
        if (cancelled) return;
        if (!fresh?.length) throw new Error('no routes');
        setRoutes(fresh);
        setNote(freshNote || '');
        setSearch({ ...search, departAt, timing });
      } catch {
        if (cancelled) return;
        setRoutes((r) => withoutTraffic(r)); // keep the routes, but not times for another hour
        setSearch({ ...search, departAt, timing: { ...search.timing, trafficUsed: false, departAt: null } });
      }
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, departAt, timesCurrent]);

  // Do the suggested routes pass reported problems? Then ask once for a route around them.
  // The spots depend on the time (a dark street only counts at night), so they are compared as text.
  const spots = useMemo(() => JSON.stringify(spotsToAvoid(ctx, routes, { when: departAt ? new Date(departAt) : new Date() })), [ctx, routes, departAt]);
  useEffect(() => {
    setAround(null);
    const avoid = JSON.parse(spots);
    if (!search || !timesCurrent || !avoid.length) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchRouteAround(search.start, search.end, search.profile, avoid, search.departAt)
        .then((r) => !cancelled && setAround(r))
        .catch(() => {}); // an extra: the normal routes stay
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [spots, search, timesCurrent]);

  const rec = useMemo(() => recommend(scored, safetyWeight), [scored, safetyWeight]);

  // The recommendation is highlighted until the user taps a route. That choice is remembered by its shape,
  // because new driving times can change the route numbers.
  const selectedId = (picked && scored.find((r) => shapeKey(r) === picked)?.id) || rec.recommendedId;
  const selectRoute = (id) => {
    const route = scored.find((r) => r.id === id);
    if (route) setPicked(shapeKey(route));
  };
  // Moving the slider to another recommendation highlights that one.
  function changeWeight(w) {
    if (recommend(scored, w).recommendedId !== rec.recommendedId) setPicked(null);
    setSafetyWeight(w);
  }

  async function loadRoutes(start, end, prof) {
    const run = ++routeRun.current;
    setStatus('routing');
    setError('');
    setRoutes([]);
    setSearch(null);
    setPicked(null);
    const leaving = latest.current.departAt;
    try {
      const { routes: found, note: foundNote, ...timing } = await fetchRoutes(start, end, prof, leaving);
      if (run !== routeRun.current) return;
      setRoutes(found);
      setSearch({ start, end, profile: prof, departAt: leaving, timing });
      setNote(foundNote || '');
    } catch (err) {
      if (run === routeRun.current) setError(err.message);
    } finally {
      if (run === routeRun.current) setStatus('idle');
    }
  }

  // A typed place opens the map right there, with the pin on it, to confirm or move.
  function handleSubmit(e) {
    e.preventDefault();
    if (!from.text.trim() || !to.text.trim()) return setError('Enter both From and To.');
    setError('');
    if (!from.selected) openPicker('from');
    else if (!to.selected) openPicker('to');
    else loadRoutes(from.selected, to.selected, profile);
  }

  // An exact point (GPS or map pin). The route uses these coordinates; the address is only a label.
  // address: already known when the pin was left on a searched place.
  function setPoint(which, point, label, address = null) {
    const setField = which === 'from' ? setFrom : setTo;
    const place = { name: address?.name ?? label, fullName: address?.fullName ?? `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`, lat: point.lat, lng: point.lng };
    if (which === 'from') cancelLocate();
    setError('');
    setField({ text: place.name, selected: place });
    const { from: f, to: t, profile: prof } = latest.current;
    const other = which === 'from' ? t.selected : f.selected;
    if (other) loadRoutes(which === 'from' ? place : other, which === 'from' ? other : place, prof);
    if (address) return;
    reverseGeocode(point).then((found) => {
      if (!found) return;
      setField((cur) =>
        cur.selected?.lat === place.lat && cur.selected?.lng === place.lng
          ? { ...cur, text: label === 'My location' ? label : found.name, selected: { ...cur.selected, ...found } }
          : cur
      );
    });
  }

  function cancelLocate() {
    locateRun.current++;
    setLocating(false);
    setLocateError('');
  }

  // Runs only when the user taps "My location". A rough fix opens the map so the pin can be corrected.
  async function useMyLocation() {
    const run = ++locateRun.current;
    setLocating(true);
    setLocateError('');
    try {
      const p = await locateMe();
      if (run !== locateRun.current) return;
      if (!inBengaluru(p)) setLocateError('You seem to be outside Bengaluru, and ARGUS covers only the city. Search or pick a start on the map.');
      else if (p.accuracy > ROUGH_ACCURACY_M) setPicker({ which: 'from', start: p });
      else setPoint('from', p, 'My location');
    } catch (err) {
      if (run === locateRun.current) setLocateError(err.message);
    } finally {
      if (run === locateRun.current) setLocating(false);
    }
  }

  function openPicker(which) {
    cancelLocate();
    const field = latest.current[which];
    setPicker({ which, start: field.selected, query: field.selected ? '' : field.text });
  }
  const closePicker = useCallback(() => setPicker(null), []);

  function changeProfile(p) {
    setProfile(p);
    if (from.selected && to.selected) loadRoutes(from.selected, to.selected, p);
  }

  const timesLabel = !search ? null : timesCurrent ? trafficLabel({ ...search.timing, profile: search.profile, trafficUsed }) : 'Updating time…';

  const close3D = useCallback(() => setView3D(null), []);
  function open3D() {
    setError3D('');
    import('../components/Route3D.jsx')
      .then((m) => setView3D(() => m.default))
      .catch(() => setError3D('The 3D view could not load. Check your connection, or refresh the page and try again.'));
  }

  // Hand the chosen route (and the alternatives, for deviation checks) to the Start Ride form.
  function startRide() {
    const draft = {
      from: { name: from.selected.name, lat: from.selected.lat, lng: from.selected.lng },
      to: { name: to.selected.name, lat: to.selected.lat, lng: to.selected.lng },
      profile,
      selectedId,
      recommendedId: rec.recommendedId,
      trafficLabel: timesLabel,
      routes: scored.map((r) => ({ id: r.id, coordinates: r.coordinates, distanceKm: r.distanceKm, durationMin: r.durationMin, estimated: r.estimated, score: r.safety.score, confidence: r.safety.confidence })),
    };
    saveDraft(draft);
    navigate('/ride/new', { state: { draft } });
  }

  const busy = status !== 'idle';
  const selectedIndex = scored.findIndex((r) => r.id === selectedId);
  const selected = scored[selectedIndex];
  const usesSample = reports.some((r) => r.is_sample) || ratings.some((r) => r.is_sample);

  return (
    <div className="flex h-full flex-col md:flex-row">
      {picker && (
        <PlacePicker
          key={picker.which}
          query={picker.query}
          which={picker.which}
          start={picker.start}
          other={picker.which === 'from' ? to.selected : from.selected}
          onClose={closePicker}
          onPick={(p, place) => {
            setPoint(picker.which, p, 'Dropped pin', place);
            // The other place was typed but not found yet: go straight on to it.
            const next = picker.which === 'from' ? 'to' : 'from';
            if (latest.current[next].text.trim() && !latest.current[next].selected) openPicker(next);
            else setPicker(null);
          }}
        />
      )}
      {View3D && selected && <View3D routes={scored} selectedId={selectedId} reports={reports} onClose={close3D} />}
      <div className="relative h-[40vh] shrink-0 md:h-full md:flex-1">
        <button
          type="button"
          onClick={() => setShowHeat((v) => !v)}
          aria-pressed={showHeat}
          className={`absolute right-3 top-3 z-[1000] inline-flex min-h-11 items-center gap-2 rounded-md border px-3.5 text-sm font-semibold shadow-[var(--shadow-float)] transition-colors ${
            showHeat ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white text-ink'
          }`}
        >
          <Flame aria-hidden="true" className={`size-4 ${showHeat ? 'text-[#ffb27a]' : 'text-ink/50'}`} />
          {showHeat ? 'Reports heatmap on' : 'Reports heatmap off'}
        </button>
        {selected && envStatus.state !== 'loading' && timesCurrent && ( // the view keeps the score it opens with, so wait for the final one
          <button
            type="button"
            onClick={open3D}
            className="absolute right-3 top-[4.25rem] z-[1000] inline-flex min-h-11 items-center gap-2 rounded-md border border-ink/20 bg-white px-3.5 text-sm font-semibold text-ink shadow-[var(--shadow-float)]"
          >
            <Box aria-hidden="true" className="size-4 text-brand-700" />
            3D view
          </button>
        )}
        <MapView
          heatPoints={showHeat ? heat : []}
          routes={scored}
          selectedId={selectedId}
          onSelect={selectRoute}
          from={from.selected}
          to={to.selected}
          reports={scored.length ? reports : []}
          stations={scored.length ? env.police : []}
        />
      </div>

      <section className="relative z-[1001] -mt-5 flex-1 overflow-y-auto rounded-t-[20px] bg-mist shadow-[var(--shadow-sheet)] md:mt-0 md:w-[440px] md:flex-none md:rounded-none md:border-l md:border-line md:shadow-none">
        <div className="mx-auto max-w-xl space-y-4 px-4 pb-8 pt-2.5">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-ink/15 md:hidden" aria-hidden="true" />
          <h1 className="display text-[1.75rem] leading-tight">Where are you going?</h1>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="divide-y divide-line rounded-md border border-ink/20 bg-white focus-within:border-ink">
              <PlaceField id="from" label="From" placeholder="e.g. Koramangala" field={from} onChange={(f) => { cancelLocate(); setFrom(f); }} onMap={() => openPicker('from')} onLocate={useMyLocation} locating={locating} locateError={locateError} dot="bg-white ring-[3px] ring-inset ring-safe" />
              <PlaceField id="to" label="To" placeholder="e.g. MG Road" field={to} onChange={setTo} onMap={() => openPicker('to')} dot="bg-risk" />
            </div>

            <DepartureTime value={departAt} onChange={setDepartAt} />
            <Segmented label="Travel mode" options={PROFILES} value={profile} onChange={changeProfile} />

            <Button type="submit" disabled={busy} block size="lg" icon={busy ? undefined : Search}>
              {busy && <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />}
              {status === 'routing' ? 'Finding routes…' : 'Find safer routes'}
            </Button>
          </form>

          {error && <Notice tone="error">{error}</Notice>}
          {error3D && <Notice tone="error">{error3D}</Notice>}

          {scored.length > 0 && (
            <div className="space-y-3 pt-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="display text-lg">
                  {scored.length} route{scored.length > 1 ? 's' : ''} found
                </h2>
                {usesSample && <SampleBadge>Includes sample data</SampleBadge>}
              </div>
              {note && <Notice tone="info">{note}</Notice>}
              {dataError && <Notice tone="error">{dataError}</Notice>}
              <EnvStatus status={envStatus} />
              {scored.length > 1 && envStatus.state !== 'loading' && <RouteVerdict routes={scored} recommendedId={rec.recommendedId} />}

              <ul className="-mx-4 divide-y divide-line border-y border-line bg-white sm:mx-0 sm:overflow-hidden sm:rounded-md sm:border-x">
                {scored.map((r, i) => (
                  <RouteCard
                    key={r.id}
                    route={r}
                    index={i}
                    color={ROUTE_COLORS[i % ROUTE_COLORS.length]}
                    fastest={r.id === rec.fastestId}
                    safest={scored.length > 1 && r.id === rec.safestId}
                    recommended={scored.length > 1 && r.id === rec.recommendedId}
                    selected={r.id === selectedId}
                    onSelect={() => selectRoute(r.id)}
                    trafficLabel={timesLabel}
                  />
                ))}
              </ul>

              {selected && <StretchLegend stretches={selected.safety.stretches} />}

              {/* Not while street data loads: scores are still too low then, and the warning would flash. */}
              {envStatus.state !== 'loading' && <RiskWarning routes={scored} selectedId={selectedId} onSelect={selectRoute} />}

              {selected && from.selected && to.selected && (
                <Button onClick={startRide} block size="lg" variant="safe" icon={ShieldCheck}>
                  Start Ride Mode on route {selectedIndex + 1}
                </Button>
              )}

              {scored.length > 1 && (
                <SafetySlider value={safetyWeight} onChange={changeWeight} routes={scored} recommendedId={rec.recommendedId} fastestId={rec.fastestId} />
              )}

              {selected && <WhyPanel route={selected} index={selectedIndex} />}
              {!selected && <Fine>{SCORE_DISCLAIMER}</Fine>}
            </div>
          )}

          {scored.length === 0 && !error && status === 'idle' && (
            <div className="space-y-3">
            <p className="text-sm leading-relaxed text-ink/60">
              ARGUS compares the routes between two places and scores each one from 0 to 100 using community reports, police stations,
              street lighting and busy places along the way.
            </p>
            <ButtonLink to="/demo" variant="secondary" block icon={CirclePlay}>See how it works on a sample ride</ButtonLink>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
