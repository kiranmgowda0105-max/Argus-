// Shared parts of the two 3D maps (Route3D, RideMap3D). Only imported by files that are loaded on demand.
import { setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(new URL(workerUrl, window.location.href).href);

export const STYLE = 'https://tiles.openfreemap.org/styles/liberty'; // free OpenStreetMap map, no key

export function dot(color, size) {
  const el = document.createElement('div');
  el.style.cssText = `width:${size}px;height:${size}px;border-radius:50%;border:3px solid #fff;background:${color};box-shadow:0 1px 5px rgb(0 0 0 / .45)`;
  return el;
}

// Draws a road line under the street names.
export function addLine(map, id, coordinates, paint) {
  const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  map.addSource(id, { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } } });
  map.addLayer({ id, type: 'line', source: id, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint }, firstLabel);
}
