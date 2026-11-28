import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Car, Compass, Navigation, Phone } from 'lucide-react';
import { useCare } from '../../context/CareContext';
import { careApi } from '../../lib/careApi';
import { CareEmpty, GoogleMapPreview } from '../../components/CareLayout';

export function RideBookingPage() {
  const { user, location, detectLocation, notify, config } = useCare();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [hospitals, setHospitals] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [pickup, setPickup] = useState(location.label || '');
  const [hospitalId, setHospitalId] = useState(searchParams.get('hospitalId') || '');
  const [destination, setDestination] = useState('');
  const [vehicleCategory, setVehicleCategory] = useState('Standard Cab');
  const [scheduleLater, setScheduleLater] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'CASH'>('ONLINE');
  const [estimate, setEstimate] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([
      careApi<any[]>('/api/healthcare/hospitals').catch(() => []),
      careApi<any[]>('/api/healthcare/ride-vehicles').catch(() => []),
    ]).then(([h, v]) => {
      setHospitals(h);
      setVehicles(v);
      if (hospitalId) {
        const match = h.find((x) => x.id === hospitalId);
        if (match) setDestination(`${match.name}, ${match.address}, ${match.city}`);
      }
    });
  }, []);

  const selectedHospital = hospitals.find((h) => h.id === hospitalId);

  async function calculateEstimate() {
    try {
      const est = await careApi('/api/healthcare/rides/estimate', {
        method: 'POST',
        body: JSON.stringify({
          pickupLat: location.latitude,
          pickupLng: location.longitude,
          hospitalId: hospitalId || undefined,
          vehicleCategory,
        }),
      });
      setEstimate(est);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function bookRide(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      notify('Sign in to book a hospital ride.', 'info');
      navigate('/care/login');
      return;
    }
    setBusy(true);
    try {
      const ride = await careApi('/api/healthcare/rides', {
        method: 'POST',
        body: JSON.stringify({
          pickup,
          destination,
          hospitalId: hospitalId || undefined,
          pickupLat: location.latitude,
          pickupLng: location.longitude,
          scheduledAt: scheduleLater && scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
          vehicleCategory,
          paymentMethod,
        }),
      });
      notify(`Ride ${ride.bookingCode} booked!`, 'success');
      if (paymentMethod === 'ONLINE') {
        navigate(`/care/payment/RIDE/${ride.id}`);
      } else {
        navigate('/care/rides/history');
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-700">Hospital Transport</span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Book a Hospital Ride</h1>
        </div>
        <Link to="/care/rides/history" className="care-btn-secondary text-xs">Ride History &amp; Tracking</Link>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={bookRide} className="lg:col-span-6 care-card p-6 space-y-4">
          <label className="block text-xs font-semibold text-slate-700">
            Pickup Location
            <div className="flex gap-2 mt-1">
              <input required className="care-input" value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder="Enter pickup address or use GPS" />
              <button
                type="button"
                onClick={async () => {
                  const res = await detectLocation();
                  if (res) setPickup(res.label);
                }}
                className="care-btn-secondary px-3"
              >
                <Compass className="w-4 h-4" />
              </button>
            </div>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Destination Hospital
            <select
              className="care-input mt-1"
              value={hospitalId}
              onChange={(e) => {
                setHospitalId(e.target.value);
                const h = hospitals.find((x) => x.id === e.target.value);
                if (h) setDestination(`${h.name}, ${h.address}, ${h.city}`);
              }}
            >
              <option value="">Select approved hospital or type manually below</option>
              {hospitals.map((h) => (
                <option key={h.id} value={h.id}>{h.name} · {h.city}</option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Destination Address
            <input required className="care-input mt-1" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Hospital name & address" />
          </label>

          <label className="block text-xs font-semibold text-slate-700">
            Vehicle Category
            <select className="care-input mt-1" value={vehicleCategory} onChange={(e) => setVehicleCategory(e.target.value)}>
              {['Standard Cab', 'Wheelchair Van', 'Patient Assist', 'Medical Transport'].map((cat) => {
                const match = vehicles.find((v) => v.category === cat);
                return (
                  <option key={cat} value={cat}>
                    {cat} {match ? `(${match.availableCount} active · ₹${match.baseFare} base)` : ''}
                  </option>
                );
              })}
            </select>
          </label>

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={scheduleLater} onChange={(e) => setScheduleLater(e.target.checked)} />
              Schedule for future time
            </label>
            {config?.cashOnRideEnabled && (
              <label className="flex items-center gap-2 font-semibold">
                <input type="radio" name="pm" checked={paymentMethod === 'CASH'} onChange={() => setPaymentMethod('CASH')} />
                Pay Cash
              </label>
            )}
            <label className="flex items-center gap-2 font-semibold">
              <input type="radio" name="pm" checked={paymentMethod === 'ONLINE'} onChange={() => setPaymentMethod('ONLINE')} />
              Pay Online
            </label>
          </div>

          {scheduleLater && (
            <label className="block text-xs font-semibold text-slate-700">
              Pickup Date &amp; Time
              <input type="datetime-local" required className="care-input mt-1" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            </label>
          )}

          <div className="flex gap-2">
            <button type="button" onClick={calculateEstimate} className="care-btn-secondary text-xs flex-1">
              Estimate Fare &amp; Distance
            </button>
            <button type="submit" disabled={busy} className="care-btn-primary text-xs flex-1">
              {busy ? 'Booking...' : 'Book Ride'}
            </button>
          </div>

          {estimate && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
              <p><strong>Estimated Distance:</strong> {estimate.distanceKm} km (~{estimate.estimatedMinutes} min)</p>
              <p><strong>Estimated Price:</strong> ₹{estimate.estimatedAmount}</p>
            </div>
          )}
        </form>

        <div className="lg:col-span-6 space-y-4">
          <GoogleMapPreview
            title={selectedHospital?.name || destination || 'Hospital Route Preview'}
            latitude={selectedHospital?.latitude}
            longitude={selectedHospital?.longitude}
            address={destination || 'Hospital'}
            pickupLat={location.latitude}
            pickupLng={location.longitude}
          />
          {!vehicles.length && (
            <div className="care-card p-4 text-xs text-amber-800 bg-amber-50 border-amber-200">
              Note: No approved drivers are currently online. Your ride request will be saved as PENDING until an admin/driver accepts it.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function RideHistoryPage() {
  const { user, notify } = useCare();
  const [rides, setRides] = useState<any[]>([]);

  async function load() {
    if (!user) return;
    careApi<any[]>('/api/healthcare/rides').then(setRides).catch(() => {});
  }

  useEffect(() => {
    load();
  }, [user]);

  if (!user) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><Link to="/care/login" className="care-btn-primary">Sign in to track rides</Link></div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-slate-900">Ride Tracking &amp; History</h1>
        <Link to="/care/rides" className="care-btn-primary text-xs"><Navigation className="w-3.5 h-3.5" /> Book Ride</Link>
      </div>
      {rides.length ? (
        <div className="space-y-3">
          {rides.map((r) => (
            <div key={r.id} className="care-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded">{r.bookingCode}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100">{r.status}</span>
                  <span className="text-xs text-slate-500">{r.vehicleCategory}</span>
                </div>
                <p className="text-sm font-bold text-slate-900">{r.pickup} → {r.destination}</p>
                <p className="text-xs text-slate-500">
                  {r.distanceKm ? `${r.distanceKm} km · ` : ''}Est. ₹{r.estimatedAmount} · {r.paymentMethod} ({r.paymentStatus})
                </p>
                {r.driver && (
                  <p className="text-xs font-semibold text-sky-700 flex items-center gap-2">
                    Driver: {r.driver.fullName} · {r.vehicle?.makeModel} ({r.vehicle?.plateNumber}) ·
                    <a href={`tel:${r.driver.phone}`} className="inline-flex items-center gap-1 underline"><Phone className="w-3 h-3" /> {r.driver.phone}</a>
                  </p>
                )}
              </div>
              {r.status !== 'COMPLETED' && r.status !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={async () => {
                    await careApi(`/api/healthcare/rides/${r.id}/cancel`, { method: 'PATCH' });
                    notify('Ride cancelled.', 'info');
                    load();
                  }}
                  className="care-btn-secondary text-xs text-red-700"
                >
                  Cancel Ride
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty icon={Car} title="No hospital rides booked yet" description="Book an immediate or scheduled hospital ride anytime." />
      )}
    </div>
  );
}
