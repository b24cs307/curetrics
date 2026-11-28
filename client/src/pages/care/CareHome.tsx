import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarDays,
  Car,
  CheckCircle2,
  Compass,
  FileText,
  FlaskConical,
  HeartPulse,
  Hospital,
  MapPin,
  MessageCircle,
  Pill,
  Search,
  ShieldCheck,
  Siren,
  Stethoscope,
} from 'lucide-react';
import { useCare } from '../../context/CareContext';
import { careApi } from '../../lib/careApi';
import { CareEmpty, CareSkeleton } from '../../components/CareLayout';

export function CareHome() {
  const { user, location, detectLocation, setSosOpen } = useCare();
  const [searchText, setSearchText] = useState('');
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [diseases, setDiseases] = useState<any[]>([]);
  const [specialties, setSpecialties] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (location.latitude != null && location.longitude != null) {
      params.set('lat', String(location.latitude));
      params.set('lng', String(location.longitude));
    }
    Promise.all([
      careApi<any[]>(`/api/healthcare/hospitals?${params.toString()}`).catch(() => []),
      careApi<any[]>('/api/healthcare/doctors').catch(() => []),
      careApi<any[]>('/api/healthcare/diseases').catch(() => []),
      careApi<{ catalog: any[] }>('/api/healthcare/specialties').catch(() => ({ catalog: [] })),
    ])
      .then(([h, d, dis, spec]) => {
        setHospitals(h);
        setDoctors(d);
        setDiseases(dis);
        setSpecialties(spec.catalog || []);
      })
      .finally(() => setLoading(false));
  }, [location.latitude, location.longitude]);

  function handleSearch(e: FormEvent) {
    e.preventDefault();
    navigate(`/care/hospitals?q=${encodeURIComponent(searchText.trim())}`);
  }

  const services = [
    {
      title: 'Hospital Appointments',
      desc: 'Search verified hospitals, compare doctors, and reserve your slot with priority options.',
      to: '/care/hospitals',
      icon: Stethoscope,
      accent: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
      title: 'Laboratory Tests',
      desc: 'Compare diagnostic lab prices, health packages, and download digital PDF reports.',
      to: '/care/labs',
      icon: FlaskConical,
      accent: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
    {
      title: 'Home Blood Collection',
      desc: 'Book sample collection from home at your preferred date and time slot.',
      to: '/care/home-collection',
      icon: Activity,
      accent: 'bg-teal-50 text-teal-700 border-teal-200',
    },
    {
      title: 'Hospital Ride Booking',
      desc: 'Calculate route distance, view estimated fare, and arrange hospital transport.',
      to: '/care/rides',
      icon: Car,
      accent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
      title: 'Pharmacy & Medicines',
      desc: 'Upload prescriptions, verify availability, and order medicines from approved pharmacies.',
      to: '/care/pharmacy',
      icon: Pill,
      accent: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    {
      title: 'Medicine Reminders',
      desc: 'Set morning, afternoon, and night reminders for prescribed doses and track intake.',
      to: '/care/reminders',
      icon: CalendarDays,
      accent: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    },
    {
      title: 'Doctor Consultation Chat',
      desc: 'Secure private chat with your consulted doctors and share medical reports.',
      to: '/care/chat',
      icon: MessageCircle,
      accent: 'bg-violet-50 text-violet-700 border-violet-200',
    },
    {
      title: 'Customer Care 24/7',
      desc: 'Raise booking, payment, refund, or partner support tickets and live chat with care staff.',
      to: '/care/support',
      icon: ShieldCheck,
      accent: 'bg-blue-50 text-blue-700 border-blue-200',
    },
  ];

  return (
    <div className="space-y-14 pb-8">
      {/* Hero Banner */}
      <section className="bg-gradient-to-br from-sky-900 via-sky-800 to-cyan-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/20 px-3.5 py-1.5 text-xs font-semibold text-sky-100">
              <HeartPulse className="w-4 h-4 text-sky-300" />
              <span>{user ? `Welcome back, ${user.fullName}` : 'CureTrics Healthcare · Your Health. Our Priority.'}</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight !text-white leading-[1.12]">
              Complete care connected around your location.
            </h1>
            <p className="text-sky-100/90 text-base max-w-xl leading-relaxed">
              Find approved hospitals and verified doctors, book appointments with transparent scheduling priority, schedule lab tests, arrange rides, and access emergency SOS anytime.
            </p>

            {/* Unified Search Bar */}
            <form onSubmit={handleSearch} className="bg-white rounded-2xl p-2 shadow-2xl flex flex-col sm:flex-row gap-2 max-w-2xl">
              <div className="flex items-center gap-2 flex-1 px-3">
                <Search className="w-5 h-5 text-sky-600 shrink-0" />
                <input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search hospitals, doctors, symptoms, city or PIN code..."
                  className="w-full py-2.5 text-sm text-slate-900 outline-none"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={detectLocation}
                  className="px-3 py-2.5 rounded-xl bg-sky-50 text-sky-700 hover:bg-sky-100 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Compass className="w-4 h-4" />
                  <span className="hidden sm:inline">Near Me</span>
                </button>
                <button type="submit" className="care-btn-primary px-5 py-2.5 text-sm">
                  Find Care <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>

            <div className="flex flex-wrap items-center gap-4 text-xs text-sky-100/90">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4 text-emerald-300" /> Admin-approved hospitals only</span>
              <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-sky-300" /> Verified Razorpay payments &amp; receipts</span>
              <span className="inline-flex items-center gap-1.5"><MapPin className="w-4 h-4 text-amber-300" /> {location.label || 'Manual or GPS location'}</span>
            </div>
          </div>

          {/* Right Quick Actions & Emergency Box */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-red-600/95 border border-red-400/50 p-5 shadow-xl flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-100">
                  <Siren className="w-4 h-4" /> Immediate Help · India 112
                </div>
                <p className="text-sm font-bold text-white">Medical Emergency SOS</p>
                <p className="text-xs text-red-100">Find nearest emergency hospitals &amp; share GPS location. No appointment required.</p>
              </div>
              <button
                type="button"
                onClick={() => setSosOpen(true)}
                className="shrink-0 bg-white text-red-700 hover:bg-red-50 font-extrabold text-xs px-4 py-3 rounded-xl shadow"
              >
                Open SOS
              </button>
            </div>

            <div className="rounded-2xl bg-white/10 backdrop-blur border border-white/20 p-5 grid grid-cols-2 gap-3">
              <Link to="/care/specialties" className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition">
                <Stethoscope className="w-5 h-5 text-sky-300 mb-1.5" />
                <p className="text-xs font-bold text-white">By Symptom / Disease</p>
                <p className="text-[11px] text-sky-100/80">Fever, Heart, Skin, Eye...</p>
              </Link>
              <Link to="/care/appointments" className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition">
                <CalendarDays className="w-5 h-5 text-emerald-300 mb-1.5" />
                <p className="text-xs font-bold text-white">My Appointments</p>
                <p className="text-[11px] text-sky-100/80">Track, reschedule, receipts</p>
              </Link>
              <Link to="/care/reports" className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition">
                <FileText className="w-5 h-5 text-amber-300 mb-1.5" />
                <p className="text-xs font-bold text-white">Medical Reports</p>
                <p className="text-[11px] text-sky-100/80">Secure lab PDF downloads</p>
              </Link>
              <Link to="/care/dashboard" className="p-3 rounded-xl bg-white/10 hover:bg-white/20 transition">
                <Bell className="w-5 h-5 text-cyan-300 mb-1.5" />
                <p className="text-xs font-bold text-white">Customer Dashboard</p>
                <p className="text-[11px] text-sky-100/80">Profile, addresses &amp; care</p>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Diseases & Symptoms */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Step 1 · Symptom &amp; Specialty</span>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-1">Common Health Concerns</h2>
          </div>
          <Link to="/care/specialties" className="text-sm font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1">
            View all specialties <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {diseases.slice(0, 10).map((d) => (
            <Link
              key={d.id}
              to={`/care/hospitals?specialty=${encodeURIComponent(d.specialty?.name || d.name)}&disease=${encodeURIComponent(d.name)}`}
              className="care-card p-4 hover:border-sky-300 hover:shadow-md transition flex flex-col justify-between"
            >
              <div>
                <span className="inline-block text-[11px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-md mb-2">
                  {d.specialty?.name || 'Care'}
                </span>
                <h3 className="font-bold text-sm text-slate-900">{d.name}</h3>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">{d.description}</p>
              </div>
              <span className="mt-3 text-xs font-semibold text-sky-600 inline-flex items-center gap-1">
                Find hospitals <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* All Healthcare Services Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Integrated Healthcare Platform</span>
          <h2 className="text-2xl font-extrabold text-slate-900 mt-1">Everything You Need in One Portal</h2>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {services.map((svc) => {
            const Icon = svc.icon;
            return (
              <Link key={svc.to} to={svc.to} className="care-card p-5 hover:border-sky-300 hover:-translate-y-0.5 transition flex flex-col">
                <div className={`w-11 h-11 rounded-xl border flex items-center justify-center mb-4 ${svc.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-slate-900">{svc.title}</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed flex-1">{svc.desc}</p>
                <span className="mt-4 text-xs font-bold text-sky-700 inline-flex items-center gap-1">
                  Open service <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured Approved Hospitals */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Verified Hospital Network</span>
            <h2 className="text-2xl font-extrabold text-slate-900 mt-1">Approved Hospitals Near You</h2>
          </div>
          <Link to="/care/hospitals" className="care-btn-secondary text-xs">
            Explore All Hospitals <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {loading ? (
          <CareSkeleton rows={2} />
        ) : hospitals.length ? (
          <div className="grid md:grid-cols-3 gap-4">
            {hospitals.slice(0, 6).map((h) => (
              <div key={h.id} className="care-card p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                      <Hospital className="w-5 h-5" />
                    </div>
                    <div className="flex gap-1.5">
                      {h.emergencyCapable && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                          24/7 Emergency
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Approved
                      </span>
                    </div>
                  </div>
                  <h3 className="font-bold text-base text-slate-900">{h.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sky-600" />
                    <span>{h.address}, {h.city} {h.postalCode}</span>
                  </p>
                  {h.distanceKm != null && (
                    <p className="text-xs font-semibold text-sky-700 mt-1">{h.distanceKm} km from your location</p>
                  )}
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {(h.specialties || []).slice(0, 3).map((s: string) => (
                      <span key={s} className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md">{s}</span>
                    ))}
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">{h.doctors?.length || 0} verified doctors</span>
                  <Link to={`/care/hospitals/${h.id}`} className="font-bold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1">
                    View &amp; Book <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <CareEmpty
            icon={Hospital}
            title="No approved hospitals listed yet"
            description="Only hospitals verified and approved by the CureTrics team appear here. Administrators or hospital partners can register hospitals to begin taking bookings."
            action={
              <Link to="/hospital/register" className="care-btn-secondary text-xs">
                Register a Hospital Partner
              </Link>
            }
          />
        )}
      </section>

      {/* Available Verified Doctors */}
      {doctors.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Medical Specialists</span>
              <h2 className="text-2xl font-extrabold text-slate-900 mt-1">Available Verified Doctors</h2>
            </div>
            <Link to="/care/doctors" className="text-sm font-semibold text-sky-700 inline-flex items-center gap-1">
              All Doctors <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {doctors.slice(0, 4).map((doc) => (
              <Link key={doc.id} to={`/care/doctors/${doc.id}`} className="care-card p-4 hover:border-sky-300 transition flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-full bg-sky-100 text-sky-700 flex items-center justify-center font-bold">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">{doc.fullName}</h3>
                      <p className="text-xs text-sky-700 font-medium">{doc.specialty}</p>
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">{doc.qualification} · {doc.experienceYears} yrs exp</p>
                  <p className="text-xs text-slate-600 mt-1 font-medium">{doc.hospital?.name}</p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-900">₹{doc.consultationFee}</span>
                  <span className="text-sky-700 font-semibold">Book Visit →</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Specialties Strip */}
      {specialties.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="care-card p-6 bg-gradient-to-r from-sky-50 to-white">
            <h3 className="text-sm font-bold text-slate-900 mb-3">Browse by Medical Specialty</h3>
            <div className="flex flex-wrap gap-2">
              {specialties.map((s) => (
                <Link
                  key={s.id}
                  to={`/care/hospitals?specialty=${encodeURIComponent(s.name)}`}
                  className="px-3.5 py-2 rounded-xl bg-white border border-sky-200/80 text-xs font-semibold text-slate-700 hover:bg-sky-600 hover:text-white transition"
                >
                  {s.name}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

export function CustomerDashboardPage() {
  const { user, logout } = useCare();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [labBookings, setLabBookings] = useState<any[]>([]);
  const [rides, setRides] = useState<any[]>([]);
  const [reminders, setReminders] = useState<any[]>([]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      careApi<any[]>('/api/healthcare/appointments').catch(() => []),
      careApi<any[]>('/api/healthcare/lab-bookings').catch(() => []),
      careApi<any[]>('/api/healthcare/rides').catch(() => []),
      careApi<any[]>('/api/healthcare/reminders').catch(() => []),
    ]).then(([a, l, r, rem]) => {
      setAppointments(a);
      setLabBookings(l);
      setRides(r);
      setReminders(rem);
    });
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-extrabold">Sign in to open your CureTrics Dashboard</h1>
        <p className="text-sm text-slate-600">Manage appointments, lab reports, medicine reminders, rides, and addresses in one place.</p>
        <div className="flex justify-center gap-3">
          <Link to="/care/login" className="care-btn-primary">Sign in</Link>
          <Link to="/care/register" className="care-btn-secondary">Create Account</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="care-card p-6 flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-sky-50 to-white">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Customer Dashboard</span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Welcome, {user.fullName}</h1>
          <p className="text-xs text-slate-500 mt-1">{user.email} {user.phone ? `· ${user.phone}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/care/profile" className="care-btn-secondary text-xs">My Profile</Link>
          <Link to="/care/addresses" className="care-btn-secondary text-xs">My Addresses</Link>
          <Link to="/care/hospitals" className="care-btn-primary text-xs">Book Appointment</Link>
          <button type="button" onClick={logout} className="care-btn-secondary text-xs">Sign out</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Link to="/care/appointments" className="care-card p-5 hover:border-sky-300">
          <p className="text-xs font-semibold text-slate-500">Appointments</p>
          <p className="text-3xl font-extrabold text-sky-700 mt-2">{appointments.length}</p>
          <span className="text-xs text-sky-600 font-semibold mt-2 inline-block">Manage visits →</span>
        </Link>
        <Link to="/care/lab-bookings" className="care-card p-5 hover:border-sky-300">
          <p className="text-xs font-semibold text-slate-500">Lab Bookings</p>
          <p className="text-3xl font-extrabold text-indigo-700 mt-2">{labBookings.length}</p>
          <span className="text-xs text-indigo-600 font-semibold mt-2 inline-block">Tests &amp; reports →</span>
        </Link>
        <Link to="/care/rides/history" className="care-card p-5 hover:border-sky-300">
          <p className="text-xs font-semibold text-slate-500">Hospital Rides</p>
          <p className="text-3xl font-extrabold text-emerald-700 mt-2">{rides.length}</p>
          <span className="text-xs text-emerald-600 font-semibold mt-2 inline-block">Track rides →</span>
        </Link>
        <Link to="/care/reminders" className="care-card p-5 hover:border-sky-300">
          <p className="text-xs font-semibold text-slate-500">Active Reminders</p>
          <p className="text-3xl font-extrabold text-amber-600 mt-2">{reminders.filter((r) => r.active).length}</p>
          <span className="text-xs text-amber-600 font-semibold mt-2 inline-block">Medicine schedule →</span>
        </Link>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="care-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">Recent Appointments</h2>
            <Link to="/care/appointments" className="text-xs font-semibold text-sky-700">View all</Link>
          </div>
          {appointments.length ? (
            appointments.slice(0, 4).map((a) => (
              <div key={a.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">{a.doctor?.fullName}</p>
                  <p className="text-xs text-slate-500">{a.hospital?.name} · {new Date(a.scheduledAt).toLocaleString()}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-100 text-sky-800">{a.status}</span>
              </div>
            ))
          ) : (
            <p className="text-xs text-slate-500 py-4">No appointments booked yet.</p>
          )}
        </div>

        <div className="care-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base">Quick Care Shortcuts</h2>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <Link to="/care/reports" className="p-3 rounded-xl border border-slate-200 hover:bg-sky-50 font-semibold">Download Lab Reports</Link>
            <Link to="/care/orders" className="p-3 rounded-xl border border-slate-200 hover:bg-sky-50 font-semibold">Medicine Orders</Link>
            <Link to="/care/chat" className="p-3 rounded-xl border border-slate-200 hover:bg-sky-50 font-semibold">Doctor Consultation Chat</Link>
            <Link to="/care/support" className="p-3 rounded-xl border border-slate-200 hover:bg-sky-50 font-semibold">Customer Support Tickets</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
