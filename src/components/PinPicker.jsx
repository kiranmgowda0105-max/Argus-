import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, useMap, useMapEvents } from 'react-leaflet';
import { BENGALURU_CENTER } from '../lib/geo.js';

function ClickToPick({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FlyTo({ pin }) {
  const map = useMap();
  useEffect(() => {
    if (pin) map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), 16));
  }, [map, pin]);
  return null;
}

// Map where the user taps to drop a pin. Location is only used when the user taps (or asks for it).
export default function PinPicker({ pin, onPick, flyOnChange = false }) {
  return (
    <MapContainer center={pin ? [pin.lat, pin.lng] : BENGALURU_CENTER} zoom={pin ? 16 : 12} className="h-full w-full">
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {onPick && <ClickToPick onPick={onPick} />}
      {flyOnChange && <FlyTo pin={pin} />}
      {pin && (
        <CircleMarker center={[pin.lat, pin.lng]} radius={11} pathOptions={{ color: '#fff', weight: 3, fillColor: '#be123c', fillOpacity: 1 }} />
      )}
    </MapContainer>
  );
}
