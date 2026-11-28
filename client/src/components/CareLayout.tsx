import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  ChevronRight,
  Compass,
  FlaskConical,
  HeartPulse,
  Hospital,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  PhoneCall,
  Pill,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react';
import { useCare } from '../context/CareContext';
import { careApi } from '../lib/careApi';

export function CareSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="grid gap-4 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="care-card p-5 space-y-3">
          <div className="h-4 bg-slate-200 rounded w-1/3" />
          <div className="h-3 bg-slate-100 rounded w-2/3" />
          <div className="h-3 bg-slate-100 rounded w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function CareEmpty({
  icon: Icon = ShieldCheck,
  title,
  description,
  action,
}: {
  icon?: any;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="care-card p-10 text-center flex flex-col items-center justify-center border-dashed border-2 border-slate-200 bg-slate-50/50">
      <div className="w-12 h-12 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="text-base font-bold text-slate-900 mb-1">{title}</h3>
      <p className="text-sm text-slate-500 max-w-md mb-4">{description}</p>
      {action}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'primary',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'primary' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onCancel}>
      <div className="care-card max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600">{message}</p>
        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onCancel} className="care-btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={tone === 'danger' ? 'care-btn-sos px-4 py-2' : 'care-btn-primary'}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function GoogleMapPreview({
  title,
  latitude,
  longitude,
  address,
  pickupLat,
  pickupLng,
}: {
  title: string;
  latitude?: number | null;
  longitude?: number | null;
  address?: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
}) {
  const { config } = useCare();
  const hasCoords = latitude != null && longitude != null;
  const query = hasCoords ? `${latitude},${longitude}` : encodeURIComponent(address || title);
  const directionsUrl =
    pickupLat != null && pickupLng != null && hasCoords
      ? `https://www.google.com/maps/dir/?api=1&origin=${pickupLat},${pickupLng}&destination=${latitude},${longitude}`
      : hasCoords
        ? `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address || title)}`;

  const embedUrl = config?.googleMapsClientKey
    ? pickupLat != null && pickupLng != null && hasCoords
      ? `https://www.google.com/maps/embed/v1/directions?key=${config.googleMapsClientKey}&origin=${pickupLat},${pickupLng}&destination=${latitude},${longitude}`
      : `https://www.google.com/maps/embed/v1/place?key=${config.googleMapsClientKey}&q=${query}`
    : `https://maps.google.com/maps?q=${query}&z=14&output=embed`;

  return (
    <div className="care-card overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2 bg-sky-50/40">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <MapPin className="w-4 h-4 text-sky-600" />
          <span className="truncate">{title}</span>
        </div>
        <a
          href={directionsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:text-sky-900"
        >
          <Navigation className="w-3.5 h-3.5" />
          Open Directions
        </a>
      </div>
      <div className="h-56 w-full bg-slate-100 relative">
        <iframe
          title={`Map for ${title}`}
          src={embedUrl}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
      {!config?.integrations.googleMaps && (
        <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500">
          Using standard map preview &amp; Haversine distance. Configure <code>GOOGLE_MAPS_API_KEY</code> for live Google Distance Matrix &amp; Places.
        </div>
      )}
    </div>
  );
}

export function EmergencySosModal() {
  const { sosOpen, setSosOpen, user, location, detectLocation, config, notify } = useCare();
  const [busy, setBusy] = useState(false);
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [addressText, setAddressText] = useState(location.label || '');
  const [ambulanceRequested, setAmbulanceRequested] = useState(true);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (sosOpen) {
      setAddressText(location.label || '');
      if (user?.phone) setContactPhone(user.phone);
    }
  }, [sosOpen, location.label, user?.phone]);

  if (!sosOpen) return null;

  async function triggerSos() {
    setBusy(true);
    try {
      let lat = location.latitude;
      let lng = location.longitude;
      if (lat == null || lng == null) {
        const detected = await detectLocation();
        if (detected) {
          lat = detected.latitude;
          lng = detected.longitude;
        }
      }
      const res = await careApi('/api/healthcare/emergency', {
        method: 'POST',
        body: JSON.stringify({
          latitude: lat ?? null,
          longitude: lng ?? null,
          addressText: addressText || undefined,
          contactPhone: contactPhone || undefined,
          customerName: user?.fullName || undefined,
          ambulanceRequested,
          sharedWithContact: Boolean(user?.profile?.emergencyContactPhone),
        }),
      });
      setResult(res);
      notify('Emergency request recorded. Call 112 immediately for life-threatening emergencies.', 'error');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const emergencyNumber = config?.emergencyNumber || '112';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setSosOpen(false)}>
      <div className="care-card max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 border-2 border-red-200" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-red-100">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center">
              <Siren className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-extrabold tracking-widest text-red-600 uppercase">Emergency SOS · Free Immediate Access</span>
              <h2 className="text-xl font-bold text-slate-900">Urgent Medical Assistance</h2>
            </div>
          </div>
          <button type="button" onClick={() => setSosOpen(false)} className="p-2 rounded-full bg-slate-100 hover:bg-slate-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-red-50 border border-red-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-red-900">India National Emergency Helpline: {emergencyNumber}</p>
            <p className="text-xs text-red-700">Emergency access never requires an appointment or VIP booking payment.</p>
          </div>
          <a href={`tel:${emergencyNumber}`} className="care-btn-sos shrink-0">
            <PhoneCall className="w-4 h-4" /> Call {emergencyNumber} Now
          </a>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-slate-700">
              Your Location / Landmark
              <div className="flex gap-2 mt-1">
                <input
                  className="care-input"
                  value={addressText}
                  onChange={(e) => setAddressText(e.target.value)}
                  placeholder="City, area, or GPS coordinates"
                />
                <button type="button" onClick={detectLocation} className="care-btn-secondary shrink-0 px-3" title="Detect GPS">
                  <Compass className="w-4 h-4" />
                </button>
              </div>
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Callback Phone Number
              <input
                className="care-input mt-1"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 ..."
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={ambulanceRequested} onChange={(e) => setAmbulanceRequested(e.target.checked)} />
            Request ambulance / emergency transport callback (subject to provider confirmation)
          </label>
          <button type="button" disabled={busy} onClick={triggerSos} className="care-btn-sos w-full py-3 text-base">
            <Siren className="w-5 h-5" />
            {busy ? 'Recording SOS & locating emergency hospitals...' : 'Record SOS & Find Nearby Emergency Hospitals'}
          </button>
        </div>

        {result && (
          <div className="mt-5 space-y-4 border-t border-slate-200 pt-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              <strong>Status: {result.status}.</strong> {result.message}
            </div>
            {result.shareLocationUrl && user?.profile?.emergencyContactPhone && (
              <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 flex items-center justify-between gap-3">
                <span className="text-xs text-sky-900">
                  Share location with emergency contact ({user.profile.emergencyContactName || 'Contact'}: {user.profile.emergencyContactPhone})
                </span>
                <a
                  href={`https://wa.me/${user.profile.emergencyContactPhone.replace(/\D/g, '')}?text=${encodeURIComponent(`SOS Emergency! My location: ${result.shareLocationUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="care-btn-primary text-xs py-1.5 px-3"
                >
                  Share Location
                </a>
              </div>
            )}
            <div>
              <h3 className="text-sm font-bold text-slate-900 mb-2">Nearby Emergency-Capable Hospitals</h3>
              {result.nearbyHospitals?.length ? (
                <div className="space-y-2">
                  {result.nearbyHospitals.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-bold text-sm text-slate-900">{h.name}</p>
                        <p className="text-xs text-slate-500">
                          {h.address}, {h.city} {h.distanceKm != null ? `· ${h.distanceKm} km away` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {h.phone && (
                          <a href={`tel:${h.phone}`} className="care-btn-secondary text-xs py-1.5 px-3">
                            <PhoneCall className="w-3.5 h-3.5" /> {h.phone}
                          </a>
                        )}
                        <a href={h.directionsUrl} target="_blank" rel="noopener noreferrer" className="care-btn-primary text-xs py-1.5 px-3">
                          <Navigation className="w-3.5 h-3.5" /> Directions
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No emergency-capable hospitals are currently registered in this area. Please dial <strong>{emergencyNumber}</strong> immediately.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function CareLayout({ children }: { children: ReactNode }) {
  const { user, logout, location, detectLocation, unreadNotifications, setSosOpen, config } = useCare();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const navItems = [
    { label: 'Home', to: '/care', icon: HeartPulse, end: true },
    { label: 'Hospitals', to: '/care/hospitals', icon: Hospital },
    { label: 'Doctors', to: '/care/doctors', icon: Stethoscope },
    { label: 'Labs', to: '/care/labs', icon: FlaskConical },
    { label: 'Rides', to: '/care/rides', icon: Navigation },
    { label: 'Pharmacy', to: '/care/pharmacy', icon: Pill },
    { label: 'Reminders', to: '/care/reminders', icon: CalendarDays },
    { label: 'Chat & Care', to: '/care/support', icon: MessageCircle },
  ];

  return (
    <div className="care-shell flex flex-col">
      {/* Top Healthcare Header (Admin is intentionally NEVER linked here) */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link to="/care" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
                <HeartPulse className="w-5 h-5" />
              </div>
              <div className="leading-tight">
                <span className="font-extrabold text-base tracking-tight text-slate-900 block">CureTrics</span>
                <span className="text-[10px] font-bold tracking-widest text-sky-600 uppercase block">Healthcare</span>
              </div>
            </Link>
            <button
              type="button"
              onClick={detectLocation}
              className="hidden lg:inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 bg-sky-50 hover:bg-sky-100 border border-sky-200/70 rounded-full px-3 py-1.5"
              title="Update your current location"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-600" />
              <span className="max-w-[140px] truncate">{location.label || 'Set location'}</span>
            </button>
          </div>

          <nav className="hidden xl:flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    isActive ? 'bg-sky-50 text-sky-700' : 'text-slate-600 hover:text-sky-700 hover:bg-slate-50'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSosOpen(true)}
              className="care-btn-sos text-xs px-3 py-2"
              aria-label="Emergency SOS"
            >
              <Siren className="w-4 h-4" />
              <span className="hidden sm:inline">SOS {config?.emergencyNumber || '112'}</span>
            </button>

            {user ? (
              <>
                <Link
                  to="/care/notifications"
                  className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadNotifications}
                    </span>
                  )}
                </Link>
                <Link
                  to="/care/dashboard"
                  className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-800 hover:bg-sky-100"
                >
                  <UserRound className="w-4 h-4" />
                  <span>{user.fullName.split(' ')[0]}</span>
                </Link>
              </>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link to="/care/login" className="care-btn-secondary text-xs py-2 px-3">
                  Sign in
                </Link>
                <Link to="/care/register" className="care-btn-primary text-xs py-2 px-3">
                  Register
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="xl:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              aria-label="Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="xl:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-sky-50"
                  >
                    <Icon className="w-4 h-4 text-sky-600" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
              {user ? (
                <>
                  <Link to="/care/dashboard" onClick={() => setMobileOpen(false)} className="care-btn-primary text-xs flex-1">
                    My Dashboard
                  </Link>
                  <Link to="/care/appointments" onClick={() => setMobileOpen(false)} className="care-btn-secondary text-xs flex-1">
                    Appointments
                  </Link>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      setMobileOpen(false);
                      navigate('/care');
                    }}
                    className="care-btn-secondary text-xs"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/care/login" onClick={() => setMobileOpen(false)} className="care-btn-secondary text-xs flex-1">
                    Sign in
                  </Link>
                  <Link to="/care/register" onClick={() => setMobileOpen(false)} className="care-btn-primary text-xs flex-1">
                    Create Account
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="bg-slate-900 text-slate-300 mt-16 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid md:grid-cols-4 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-white font-bold text-lg">
              <HeartPulse className="w-5 h-5 text-sky-400" />
              <span>CureTrics Healthcare</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {config?.tagline || 'Your Health. Our Priority.'} Verified hospital discovery, appointment scheduling, diagnostics, pharmacy care, and emergency access.
            </p>
            <p className="text-[11px] text-amber-300/90">
              Emergency helpline (India): <strong>{config?.emergencyNumber || '112'}</strong>. Booking priority levels never indicate medical urgency.
            </p>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Patient Services</h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><Link to="/care/hospitals" className="hover:text-white">Find Hospitals</Link></li>
              <li><Link to="/care/specialties" className="hover:text-white">Diseases &amp; Specialties</Link></li>
              <li><Link to="/care/doctors" className="hover:text-white">Verified Doctors</Link></li>
              <li><Link to="/care/labs" className="hover:text-white">Lab Tests &amp; Home Collection</Link></li>
              <li><Link to="/care/rides" className="hover:text-white">Hospital Ride Booking</Link></li>
              <li><Link to="/care/pharmacy" className="hover:text-white">Pharmacy &amp; Reminders</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Account &amp; Care</h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><Link to="/care/appointments" className="hover:text-white">My Appointments</Link></li>
              <li><Link to="/care/reports" className="hover:text-white">Medical Reports</Link></li>
              <li><Link to="/care/chat" className="hover:text-white">Doctor Consultation Chat</Link></li>
              <li><Link to="/care/support" className="hover:text-white">Customer Support</Link></li>
              <li><Link to="/care/about" className="hover:text-white">About CureTrics</Link></li>
              <li><Link to="/care/privacy" className="hover:text-white">Privacy Policy</Link></li>
              <li><Link to="/care/terms" className="hover:text-white">Terms &amp; Conditions</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-white mb-3">Partner Portals</h4>
            <ul className="space-y-2 text-xs text-slate-400">
              <li><Link to="/hospital/register" className="hover:text-white inline-flex items-center gap-1">Register Hospital <ChevronRight className="w-3 h-3" /></Link></li>
              <li><Link to="/hospital/login" className="hover:text-white">Hospital Dashboard</Link></li>
              <li><Link to="/doctor/login" className="hover:text-white">Doctor Dashboard</Link></li>
              <li><Link to="/lab/login" className="hover:text-white">Laboratory Dashboard</Link></li>
              <li><Link to="/pharmacy/login" className="hover:text-white">Pharmacy Dashboard</Link></li>
              <li><Link to="/" className="hover:text-white">CureTrics Corporate Site</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-800 py-4 px-4 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} CureTrics Healthcare. All rights reserved.
        </div>
      </footer>

      <EmergencySosModal />
    </div>
  );
}
