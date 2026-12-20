// Big "show the driver" screen: the chosen safe route on a large map, the destination in large text,
// and a button to open the same route (with waypoints) in Google Maps.
import { Navigation, X } from 'lucide-react';
import RideMap from './RideMap.jsx';
import { Button, ButtonLink } from './ui.jsx';

export default function DriverScreen({ trip, me, mapsUrl, onClose }) {
  return (
    <div className="fixed inset-0 z-[1500] flex flex-col bg-white" role="dialog" aria-modal="true" aria-labelledby="driver-dest">
      <div className="shrink-0 bg-brand-800 px-5 pb-5 text-white" style={{ paddingTop: 'calc(1.25rem + env(safe-area-inset-top, 0px))' }}>
        <p className="text-base font-semibold text-brand-200">Please follow this route</p>
        <p id="driver-dest" className="mt-1 text-3xl font-bold leading-tight">To {trip.dest_name}</p>
        <p className="mt-2 text-sm text-brand-100">This ride is being tracked live by my family.</p>
      </div>
      <div className="min-h-0 flex-1">
        <RideMap route={trip.route_geometry} me={me} dest={{ lat: trip.dest_lat, lng: trip.dest_lng }} thick />
      </div>
      <div className="grid shrink-0 grid-cols-[1fr_auto] gap-2 p-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
        <ButtonLink href={mapsUrl} external size="lg" icon={Navigation} className="h-16">
          Open in Google Maps
        </ButtonLink>
        <Button variant="secondary" size="lg" onClick={onClose} icon={X} className="h-16">
          Close
        </Button>
      </div>
    </div>
  );
}
