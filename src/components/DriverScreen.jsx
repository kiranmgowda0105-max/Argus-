// Big "show the driver" screen: the chosen safe route on a large map, the destination in large text,
// and a button to open the same route (with waypoints) in Google Maps.
import RideMap from './RideMap.jsx';

export default function DriverScreen({ trip, me, mapsUrl, onClose }) {
  return (
    <div className="fixed inset-0 z-[1500] flex flex-col bg-white">
      <div className="shrink-0 bg-indigo-800 p-4 text-white">
        <p className="text-sm uppercase tracking-wide text-indigo-200">Please follow this route</p>
        <p className="text-2xl font-bold leading-tight">To: {trip.dest_name}</p>
        <p className="mt-1 text-sm text-indigo-100">This ride is being tracked live by my family.</p>
      </div>
      <div className="min-h-0 flex-1">
        <RideMap route={trip.route_geometry} me={me} dest={{ lat: trip.dest_lat, lng: trip.dest_lng }} thick />
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-2 p-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}>
        <a href={mapsUrl} target="_blank" rel="noreferrer" className="flex h-16 items-center justify-center rounded-xl bg-green-700 text-center text-lg font-bold text-white">
          Open in Google Maps
        </a>
        <button type="button" onClick={onClose} className="h-16 rounded-xl border-2 border-slate-300 text-lg font-semibold">
          Close
        </button>
      </div>
    </div>
  );
}
