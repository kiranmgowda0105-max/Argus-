// Icons for data-driven lists (ride types, place types, support types). Kept out of src/lib so the
// plain-JS config stays free of React. Falls back to a pin for anything unknown.
import {
  Bike, Car, CarFront, CarTaxiFront, Footprints, Bus,
  House, BedDouble, Coffee, Signpost, Landmark, MapPin,
  Siren, Hospital, Stethoscope, HandHeart,
} from 'lucide-react';

export const RIDE_ICONS = { rapido: Bike, uber: Car, ola: CarTaxiFront, auto: CarFront, taxi: CarTaxiFront, walk: Footprints, other: Bus };
export const PLACE_ICONS = { pg: House, hostel: BedDouble, cafe: Coffee, busstop: Signpost, atm: Landmark, other: MapPin };
export const SUPPORT_ICONS = { police: Siren, hospital: Hospital, clinic: Stethoscope, ngo: HandHeart };

export const iconFor = (map, id) => map[id] ?? MapPin;
