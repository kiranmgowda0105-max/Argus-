import { useEffect } from 'react';
import { useMap } from 'react-leaflet';
import { HeatLayer as LeafletHeatLayer } from 'leaflet.heat';

// Heatmap of unsafe areas. points: [[lat, lng, intensity 0–1], ...] from APPROVED reports only.
const OPTIONS = {
  radius: 28,
  blur: 22,
  maxZoom: 16,
  max: 1,
  minOpacity: 0.3,
  gradient: { 0.25: '#fde047', 0.55: '#f97316', 1: '#b91c1c' },
};

export default function HeatLayer({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return undefined;
    const layer = new LeafletHeatLayer(points, OPTIONS).addTo(map);
    return () => {
      map.removeLayer(layer);
    };
  }, [map, points]);
  return null;
}
