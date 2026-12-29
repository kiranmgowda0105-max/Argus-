// Loads everything the scoring engine needs for the area around the current routes:
//   approved reports + anonymous route ratings (Supabase), and OpenStreetMap data (/api/osm, cached).
// Reports/ratings arrive in one quick request; OSM tiles may arrive later (or be retried) —
// scores update automatically as each piece lands.

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { routesBBox, tilesForRoutes } from '../lib/tiles.js';
import { loadOsmTiles } from '../lib/overpass.js';
import { loadStreetlights } from '../lib/streetlights.js';

const EMPTY_ENV = { police: [], hospital: [], clinic: [], ngo: [], activity: [], road: [] };

export function useScoringData(routes) {
  const [reports, setReports] = useState([]);
  const [ratings, setRatings] = useState([]);
  const [env, setEnv] = useState(EMPTY_ENV);
  const [lights, setLights] = useState([]);
  const [envStatus, setEnvStatus] = useState({ state: 'idle', loaded: 0, total: 0 });
  const [error, setError] = useState('');

  useEffect(() => {
    if (!routes.length) return;
    const controller = new AbortController();
    const box = routesBBox(routes, 0.0025); // ~275 m around: data confidence looks 250 m to each side
    setError('');

    // 1. Community data from Supabase (RLS: approved reports only for other users' rows).
    Promise.all([
      supabase
        .from('reports')
        .select('id, lat, lng, category, severity, confirm_count, created_at, status, is_sample')
        .eq('status', 'approved')
        .is('fixed_at', null)
        .gte('lat', box.minLat).lte('lat', box.maxLat)
        .gte('lng', box.minLng).lte('lng', box.maxLng)
        .limit(2000),
      supabase.rpc('route_ratings_in_bbox', {
        p_min_lat: box.minLat, p_min_lng: box.minLng, p_max_lat: box.maxLat, p_max_lng: box.maxLng,
      }),
    ]).then(([rep, rat]) => {
      if (controller.signal.aborted) return;
      if (rep.error || rat.error) setError(`Could not load community data: ${(rep.error || rat.error).message}`);
      setReports(rep.data ?? []);
      setRatings(rat.data ?? []);
    });

    // 2. OpenStreetMap environment data (police, open places, main roads, lighting).
    const keys = tilesForRoutes(routes);
    loadStreetlights(keys)
      .then((l) => !controller.signal.aborted && setLights(l))
      .catch((err) => console.warn('[streetlights]', err.message)); // the score then uses its estimate
    setEnvStatus({ state: 'loading', loaded: 0, total: keys.length });
    loadOsmTiles(keys, {
      signal: controller.signal,
      onUpdate: ({ data, loaded, total, done, failed }) => {
        setEnv(data);
        setEnvStatus({ state: done ? (failed ? 'partial' : 'ok') : 'loading', loaded, total });
      },
    }).catch((err) => {
      if (err.name !== 'AbortError') setEnvStatus((s) => ({ ...s, state: 'partial' }));
    });

    return () => controller.abort();
  }, [routes]);

  return { reports, ratings, env, lights, envStatus, error };
}
