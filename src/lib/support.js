// Support directory (Phase 6): police, hospitals, clinics and NGOs from the cached OpenStreetMap data.
import { haversineKm } from './geo.js';

export const SUPPORT_TYPES = {
  police: { label: 'Police', icon: '🚓', color: '#1d4ed8' },
  hospital: { label: 'Hospitals', icon: '🏥', color: '#be123c' },
  clinic: { label: 'Clinics', icon: '🩺', color: '#0f766e' },
  ngo: { label: 'NGOs & support', icon: '🤝', color: '#7c3aed' },
};

// Places of the chosen types within radiusKm of `centre`, nearest first.
export function nearbyServices(data, centre, { types = Object.keys(SUPPORT_TYPES), radiusKm = 3, limit = 80 } = {}) {
  const out = [];
  for (const type of types) {
    for (const item of data?.[type] ?? []) {
      const km = haversineKm(centre, item);
      if (km <= radiusKm) out.push({ ...item, type, km });
    }
  }
  return out.sort((a, b) => a.km - b.km).slice(0, limit);
}

// Directions in the user's map app (opened only when the user taps).
export const directionsUrl = ({ lat, lng }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

// "080 2294 3225" → "08022943225" for tel: links.
export const telHref = (phone) => `tel:${String(phone).replace(/[^+0-9]/g, '')}`;
