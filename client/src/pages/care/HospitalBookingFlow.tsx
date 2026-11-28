import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  CreditCard,
  Download,
  Hospital,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import { useCare } from '../../context/CareContext';
import { careApi, loadRazorpayCheckout } from '../../lib/careApi';
import { CareEmpty, CareSkeleton, ConfirmDialog, GoogleMapPreview } from '../../components/CareLayout';

export function DiseaseAndSpecialtyPage() {
  const [specialties, setSpecialties] = useState<any[]>([]);
  const [diseases, setDiseases] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      careApi<{ catalog: any[] }>('/api/healthcare/specialties'),
      careApi<any[]>('/api/healthcare/diseases'),
    ])
      .then(([s, d]) => {
        setSpecialties(s.catalog || []);
        setDiseases(d);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredDiseases = diseases.filter(
    (d) =>
      !q ||
      d.name.toLowerCase().includes(q.toLowerCase()) ||
      (d.symptoms || []).some((s: string) => s.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Step 2 · Health Concern</span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Select Disease, Symptom or Specialty</h1>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
          <input
            className="care-input pl-9"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search fever, chest pain, skin..."
          />
        </div>
      </div>

      {loading ? (
        <CareSkeleton rows={3} />
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-lg font-bold">Diseases &amp; Symptoms</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredDiseases.map((d) => (
                <Link
                  key={d.id}
                  to={`/care/hospitals?specialty=${encodeURIComponent(d.specialty?.name || d.name)}&disease=${encodeURIComponent(d.name)}`}
                  className="care-card p-5 hover:border-sky-300 transition flex flex-col justify-between"
                >
                  <div>
                    <span className="text-[11px] font-bold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full">
                      {d.specialty?.name || 'General Care'}
                    </span>
                    <h3 className="font-bold text-base text-slate-900 mt-2">{d.name}</h3>
                    <p className="text-xs text-slate-500 mt-1">{d.description}</p>
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {(d.symptoms || []).map((sym: string) => (
                        <span key={sym} className="text-[10px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded">{sym}</span>
                      ))}
                    </div>
                  </div>
                  <span className="mt-4 text-xs font-bold text-sky-700 inline-flex items-center gap-1">
                    Find Matching Hospitals <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-bold">Medical Specialties</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {specialties.map((s) => (
                <Link
                  key={s.id}
                  to={`/care/hospitals?specialty=${encodeURIComponent(s.name)}`}
                  className="care-card p-4 hover:border-sky-300 transition"
                >
                  <h3 className="font-bold text-sm text-slate-900">{s.name}</h3>
                  <p className="text-xs text-slate-500 mt-1">{s.description}</p>
                </Link>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export function HospitalSearchPage() {
  const { location, detectLocation } = useCare();
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [specialty, setSpecialty] = useState(searchParams.get('specialty') || '');
  const [emergencyOnly, setEmergencyOnly] = useState(searchParams.get('emergency') === 'true');
  const [diseases, setDiseases] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    careApi<any[]>('/api/healthcare/diseases').then(setDiseases).catch(() => {});
  }, []);

  async function fetchHospitals() {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (q.trim()) p.set('q', q.trim());
      if (city.trim()) p.set('city', city.trim());
      if (specialty.trim()) p.set('specialty', specialty.trim());
      if (emergencyOnly) p.set('emergency', 'true');
      if (location.latitude != null && location.longitude != null) {
        p.set('lat', String(location.latitude));
        p.set('lng', String(location.longitude));
      }
      const list = await careApi<any[]>(`/api/healthcare/hospitals?${p.toString()}`);
      setHospitals(list);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchHospitals();
  }, [specialty, emergencyOnly, location.latitude, location.longitude]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    setSearchParams({ ...(q ? { q } : {}), ...(city ? { city } : {}), ...(specialty ? { specialty } : {}) });
    fetchHospitals();
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Step 1–3 · Discover Approved Care</span>
        <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Search Verified Hospitals</h1>
      </div>

      <form onSubmit={onSearch} className="care-card p-5 grid md:grid-cols-12 gap-3 items-end">
        <label className="md:col-span-3 text-xs font-semibold text-slate-700">
          City, Area or PIN Code
          <div className="flex gap-1.5 mt-1">
            <input className="care-input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Hyderabad, 500001" />
            <button type="button" onClick={detectLocation} className="care-btn-secondary px-3" title="Use current GPS">
              <Compass className="w-4 h-4" />
            </button>
          </div>
        </label>
        <label className="md:col-span-3 text-xs font-semibold text-slate-700">
          Disease / Specialty
          <select className="care-input mt-1" value={specialty} onChange={(e) => setSpecialty(e.target.value)}>
            <option value="">All Specialties</option>
            <option value="General Medicine">General Medicine (Fever / General)</option>
            <option value="Cardiology">Cardiology (Heart)</option>
            <option value="Dermatology">Dermatology (Skin)</option>
            <option value="Dentistry">Dentistry (Dental)</option>
            <option value="Ophthalmology">Ophthalmology (Eye)</option>
            <option value="Orthopedics">Orthopedics (Bones &amp; Joints)</option>
            <option value="Neurology">Neurology (Brain &amp; Nerves)</option>
            <option value="Pediatrics">Pediatrics (Children)</option>
          </select>
        </label>
        <label className="md:col-span-4 text-xs font-semibold text-slate-700">
          Hospital or Doctor Name
          <input className="care-input mt-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search hospital or doctor..." />
        </label>
        <div className="md:col-span-2 flex gap-2">
          <button type="submit" className="care-btn-primary w-full py-2.5">
            <Search className="w-4 h-4" /> Search
          </button>
        </div>
        <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap gap-1.5">
            {diseases.slice(0, 6).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSpecialty(d.specialty?.name || d.name)}
                className={`px-2.5 py-1 rounded-full border ${
                  specialty === (d.specialty?.name || d.name)
                    ? 'bg-sky-600 text-white border-sky-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-sky-50'
                }`}
              >
                {d.name}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 font-semibold text-red-700">
            <input type="checkbox" checked={emergencyOnly} onChange={(e) => setEmergencyOnly(e.target.checked)} />
            Emergency-capable hospitals only
          </label>
        </div>
      </form>

      {loading ? (
        <CareSkeleton rows={3} />
      ) : hospitals.length ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {hospitals.map((h) => (
            <div key={h.id} className="care-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                    <Hospital className="w-5 h-5" />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {h.emergencyCapable && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-50 text-red-700">Emergency</span>
                    )}
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Approved</span>
                  </div>
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-3">{h.name}</h2>
                <p className="text-xs text-slate-500 mt-1 flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-sky-600" />
                  <span>{h.address}, {h.city}, {h.state} {h.postalCode}</span>
                </p>
                <div className="flex items-center gap-3 mt-2 text-xs text-slate-600">
                  {h.distanceKm != null && <span className="font-semibold text-sky-700">{h.distanceKm} km away</span>}
                  {h.minConsultationFee != null && <span>From ₹{h.minConsultationFee}</span>}
                  {h.ratingAvg > 0 && (
                    <span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 text-amber-500" /> {h.ratingAvg.toFixed(1)}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {(h.specialties || []).slice(0, 4).map((s: string) => (
                    <span key={s} className="text-[11px] bg-sky-50 text-sky-800 px-2 py-0.5 rounded-md">{s}</span>
                  ))}
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">{h.doctors?.length || 0} verified doctors</span>
                <div className="flex gap-2">
                  <a href={h.directionsUrl} target="_blank" rel="noopener noreferrer" className="care-btn-secondary text-xs py-1.5 px-2.5">
                    Map
                  </a>
                  <Link to={`/care/hospitals/${h.id}`} className="care-btn-primary text-xs py-1.5 px-3">
                    Select Hospital <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty
          icon={Hospital}
          title="No matching approved hospitals found"
          description="Try clearing filters, entering a different city or PIN code, or check back as new partner hospitals are approved."
          action={
            <button
              type="button"
              onClick={() => {
                setQ('');
                setCity('');
                setSpecialty('');
                setEmergencyOnly(false);
                setSearchParams({});
              }}
              className="care-btn-secondary text-xs"
            >
              Reset Search Filters
            </button>
          }
        />
      )}
    </div>
  );
}

export function HospitalDetailsPage() {
  const { id } = useParams();
  const [hospital, setHospital] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    careApi(`/api/healthcare/hospitals/${id}`)
      .then(setHospital)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="max-w-6xl mx-auto px-4 py-8"><CareSkeleton rows={3} /></div>;
  if (error || !hospital) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <CareEmpty title="Hospital Unavailable" description={error || 'This hospital could not be found.'} action={<Link to="/care/hospitals" className="care-btn-primary text-xs">Back to Hospitals</Link>} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <Link to="/care/hospitals" className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Hospital Search
      </Link>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 care-card p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">Approved Partner</span>
                {hospital.emergencyCapable && <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700">Emergency Capable</span>}
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-2">{hospital.name}</h1>
              <p className="text-sm text-slate-600 mt-1 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-sky-600" />
                {hospital.address}, {hospital.city}, {hospital.state} {hospital.postalCode}
              </p>
              {hospital.phone && (
                <p className="text-sm text-slate-700 mt-1 flex items-center gap-1.5">
                  <Phone className="w-4 h-4 text-sky-600" />
                  <a href={`tel:${hospital.phone}`} className="font-semibold hover:underline">{hospital.phone}</a>
                </p>
              )}
            </div>
            <Link to={`/care/rides?hospitalId=${hospital.id}`} className="care-btn-secondary text-xs">
              Book Ride Here
            </Link>
          </div>

          {hospital.description && <p className="text-sm text-slate-600 leading-relaxed">{hospital.description}</p>}

          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Specialties</h3>
              <div className="flex flex-wrap gap-1.5">
                {(hospital.specialties || []).map((s: string) => (
                  <span key={s} className="text-xs bg-sky-50 text-sky-800 px-2.5 py-1 rounded-lg font-medium">{s}</span>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Facilities &amp; Hours</h3>
              <p className="text-xs text-slate-600 mb-2">{hospital.operatingHours}</p>
              <div className="flex flex-wrap gap-1.5">
                {(hospital.facilities || []).map((f: string) => (
                  <span key={f} className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg">{f}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <GoogleMapPreview
            title={hospital.name}
            latitude={hospital.latitude}
            longitude={hospital.longitude}
            address={`${hospital.address}, ${hospital.city}, ${hospital.state} ${hospital.postalCode}`}
          />
        </div>
      </div>

      {/* Step 5: Verified Doctors in Selected Hospital */}
      <section className="space-y-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Step 5–6 · Select Doctor</span>
          <h2 className="text-2xl font-extrabold text-slate-900 mt-1">Verified Doctors at {hospital.name}</h2>
        </div>
        {hospital.doctors?.length ? (
          <div className="grid md:grid-cols-2 gap-4">
            {hospital.doctors.map((doc: any) => (
              <div key={doc.id} className="care-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                    <Stethoscope className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900">{doc.fullName}</h3>
                    <p className="text-xs font-semibold text-sky-700">{doc.specialty} · {doc.qualification}</p>
                    <p className="text-xs text-slate-500 mt-1">{doc.experienceYears} years experience</p>
                    <p className="text-xs text-slate-500 mt-0.5">Available: {(doc.availableDays || []).join(', ') || 'Mon–Sat'}</p>
                  </div>
                </div>
                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-right">
                    <span className="text-lg font-extrabold text-slate-900">₹{doc.consultationFee}</span>
                    <span className="block text-[11px] text-slate-500">Consultation</span>
                  </div>
                  <Link to={`/care/book/${hospital.id}/${doc.id}`} className="care-btn-primary text-xs">
                    Select &amp; Book <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <CareEmpty icon={Stethoscope} title="No verified doctors listed yet" description="Doctors for this hospital are currently undergoing credential verification." />
        )}
      </section>
    </div>
  );
}

export function DoctorListPage() {
  const [doctors, setDoctors] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (specialty) p.set('specialty', specialty);
    careApi<any[]>(`/api/healthcare/doctors?${p.toString()}`)
      .then(setDoctors)
      .finally(() => setLoading(false));
  }, [q, specialty]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Verified Specialists</span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Find a Doctor</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <input className="care-input w-56" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search doctor name..." />
          <input className="care-input w-48" value={specialty} onChange={(e) => setSpecialty(e.target.value)} placeholder="Filter specialty..." />
        </div>
      </div>

      {loading ? (
        <CareSkeleton rows={3} />
      ) : doctors.length ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {doctors.map((d) => (
            <div key={d.id} className="care-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-bold text-base">{d.fullName}</h2>
                    <p className="text-xs font-semibold text-sky-700">{d.specialty}</p>
                  </div>
                </div>
                <p className="text-xs text-slate-600 mt-3">{d.qualification} · {d.experienceYears} years experience</p>
                <p className="text-xs text-slate-500 mt-1">{d.hospital?.name}, {d.hospital?.city}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="font-extrabold text-slate-900">₹{d.consultationFee}</span>
                <div className="flex gap-2">
                  <Link to={`/care/doctors/${d.id}`} className="care-btn-secondary text-xs py-1.5 px-3">Details</Link>
                  <Link to={`/care/book/${d.hospital?.id}/${d.id}`} className="care-btn-primary text-xs py-1.5 px-3">Book</Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty icon={Stethoscope} title="No verified doctors found" description="Verified doctors appear once approved by CureTrics administrators." />
      )}
    </div>
  );
}

export function DoctorDetailsPage() {
  const { id } = useParams();
  const [doctor, setDoctor] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    careApi(`/api/healthcare/doctors/${id}`)
      .then(setDoctor)
      .catch(() => setDoctor(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="max-w-5xl mx-auto px-4 py-8"><CareSkeleton rows={2} /></div>;
  if (!doctor) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <CareEmpty title="Doctor Not Found" description="This doctor profile is currently unavailable." action={<Link to="/care/doctors" className="care-btn-primary text-xs">All Doctors</Link>} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <Link to="/care/doctors" className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Doctors
      </Link>
      <div className="care-card p-6 grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-3">
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">Verified Specialist</span>
          <h1 className="text-2xl font-extrabold text-slate-900">{doctor.fullName}</h1>
          <p className="text-sm font-semibold text-sky-700">{doctor.qualification} · {doctor.specialty}</p>
          <p className="text-sm text-slate-600">{doctor.bio || `${doctor.experienceYears} years of clinical experience.`}</p>
          <div className="pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
            <p><strong>Hospital:</strong> <Link to={`/care/hospitals/${doctor.hospital?.id}`} className="text-sky-700 hover:underline">{doctor.hospital?.name}</Link> ({doctor.hospital?.address}, {doctor.hospital?.city})</p>
            <p><strong>Available Days:</strong> {(doctor.availableDays || []).join(', ') || 'Monday to Saturday'}</p>
          </div>
        </div>
        <div className="care-card p-5 bg-sky-50/50 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Consultation Fee</p>
            <p className="text-3xl font-extrabold text-slate-900 mt-1">₹{doctor.consultationFee}</p>
          </div>
          <Link to={`/care/book/${doctor.hospital?.id}/${doctor.id}`} className="care-btn-primary w-full mt-6">
            Choose Date &amp; Time <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AppointmentBookingPage() {
  const { hospitalId, doctorId } = useParams();
  const { user, notify } = useCare();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState<any>(null);
  const [pricing, setPricing] = useState<any[]>([]);
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [slots, setSlots] = useState<any[]>([]);
  const [selectedTime, setSelectedTime] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('LOW');
  const [diseaseCategory, setDiseaseCategory] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  const minDate = useMemo(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10), []);

  useEffect(() => {
    if (!doctorId) return;
    Promise.all([
      careApi(`/api/healthcare/doctors/${doctorId}`),
      careApi<any[]>('/api/healthcare/pricing'),
    ]).then(([doc, pr]) => {
      setDoctor(doc);
      setPricing(pr);
    });
  }, [doctorId]);

  useEffect(() => {
    if (!doctorId || !date) return;
    careApi<{ slots: any[] }>(`/api/healthcare/doctors/${doctorId}/slots?date=${date}`)
      .then((res) => {
        setSlots(res.slots || []);
        setSelectedTime('');
      })
      .catch(() => setSlots([]));
  }, [doctorId, date]);

  const activePriority = pricing.find((p) => p.priority === priority) || { fee: 0, enabled: true };
  const totalFee = (doctor?.consultationFee || 0) + (activePriority.fee || 0);

  async function submitBooking(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      notify('Please sign in to complete your booking.', 'info');
      navigate('/care/login');
      return;
    }
    if (!selectedTime) {
      notify('Select an available time slot.', 'error');
      return;
    }
    setBusy(true);
    try {
      const appt = await careApi('/api/healthcare/appointments', {
        method: 'POST',
        body: JSON.stringify({
          hospitalId: hospitalId || doctor.hospitalId,
          doctorId: doctor.id,
          scheduledAt: new Date(`${date}T${selectedTime}:00.000Z`).toISOString(),
          priority,
          diseaseCategory: diseaseCategory || undefined,
          symptoms: symptoms || undefined,
          notes: notes || undefined,
        }),
      });
      notify(`Appointment ${appt.bookingCode} reserved! Complete payment to finalize.`, 'success');
      navigate(`/care/payment/APPOINTMENT/${appt.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!doctor) return <div className="max-w-4xl mx-auto px-4 py-8"><CareSkeleton rows={2} /></div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Step 7–8 · Slot &amp; Booking Priority</span>
        <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Schedule Appointment</h1>
      </div>

      <form onSubmit={submitBooking} className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5">
          <div className="care-card p-5 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-lg">{doctor.fullName}</h2>
              <p className="text-xs text-sky-700 font-semibold">{doctor.qualification} · {doctor.specialty}</p>
              <p className="text-xs text-slate-500 mt-1">{doctor.hospital?.name}, {doctor.hospital?.city}</p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Consultation</span>
              <p className="text-xl font-extrabold text-slate-900">₹{doctor.consultationFee}</p>
            </div>
          </div>

          <div className="care-card p-5 space-y-4">
            <label className="block text-xs font-bold text-slate-700">
              Select Appointment Date
              <input type="date" min={minDate} value={date} onChange={(e) => setDate(e.target.value)} className="care-input mt-1 max-w-xs" />
            </label>

            <div>
              <p className="text-xs font-bold text-slate-700 mb-2">Available Time Slots (Double-booking prevented by PostgreSQL)</p>
              {slots.length ? (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {slots.map((s) => (
                    <button
                      key={s.time}
                      type="button"
                      disabled={s.booked}
                      onClick={() => setSelectedTime(s.time)}
                      className={`py-2.5 px-2 rounded-xl border text-xs font-semibold transition ${
                        s.booked
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through'
                          : selectedTime === s.time
                            ? 'bg-sky-600 text-white border-sky-600 shadow'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-sky-400'
                      }`}
                    >
                      {s.time}
                      {s.tier !== 'LOW' && <span className="block text-[9px] opacity-80">{s.tier}</span>}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl">Doctor is not scheduled on this day. Pick another date.</p>
              )}
            </div>
          </div>

          {/* Three Booking Priority Levels */}
          <div className="care-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Select Booking Assistance Level</h3>
            <div className="grid sm:grid-cols-3 gap-3">
              {(['LOW', 'MEDIUM', 'HIGH'] as const).map((tier) => {
                const row = pricing.find((p) => p.priority === tier);
                const disabled = row && !row.enabled;
                const labels = {
                  LOW: { name: 'LOW · Regular', desc: 'Standard appointment & normal slots' },
                  MEDIUM: { name: 'MEDIUM · Priority', desc: 'Priority slot selection & faster assistance' },
                  HIGH: { name: 'HIGH · VIP', desc: 'Premium booking assistance & dedicated support' },
                }[tier];
                return (
                  <button
                    key={tier}
                    type="button"
                    disabled={disabled}
                    onClick={() => setPriority(tier)}
                    className={`p-3.5 rounded-xl border text-left transition ${
                      priority === tier
                        ? 'border-sky-600 bg-sky-50 ring-2 ring-sky-200'
                        : 'border-slate-200 hover:border-sky-300'
                    } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-900">{labels.name}</span>
                      <span className="text-xs font-bold text-sky-700">+₹{row?.fee ?? 0}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">{labels.desc}</p>
                  </button>
                );
              })}
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2 text-xs text-amber-900">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Important:</strong> Booking priority is for scheduling assistance only and is never a measure of medical urgency. Emergency patients are never delayed due to priority levels.
              </span>
            </div>
          </div>

          <div className="care-card p-5 grid sm:grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-slate-700">
              Primary Concern / Disease
              <input className="care-input mt-1" value={diseaseCategory} onChange={(e) => setDiseaseCategory(e.target.value)} placeholder="e.g. Fever, Routine checkup" />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Symptoms
              <input className="care-input mt-1" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder="Duration, mild/moderate..." />
            </label>
            <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
              Additional Notes for Doctor
              <textarea rows={2} className="care-input mt-1" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </div>
        </div>

        {/* Summary Card */}
        <div className="lg:col-span-4">
          <div className="care-card p-5 sticky top-24 space-y-4">
            <h3 className="font-bold text-base border-b border-slate-100 pb-3">Booking Summary</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Doctor</span><span className="font-semibold">{doctor.fullName}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Date &amp; Time</span><span className="font-semibold">{date} {selectedTime || '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Priority Level</span><span className="font-semibold">{priority}</span></div>
              <div className="flex justify-between pt-2 border-t border-slate-100"><span className="text-slate-500">Consultation Fee</span><span>₹{doctor.consultationFee}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Assistance Fee ({priority})</span><span>₹{activePriority.fee || 0}</span></div>
              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total Payable</span>
                <span>₹{totalFee}</span>
              </div>
            </div>
            <button type="submit" disabled={busy || !selectedTime} className="care-btn-primary w-full py-3">
              {busy ? 'Reserving slot...' : user ? 'Proceed to Payment' : 'Sign in to Book'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function PaymentPage() {
  const { entityType, entityId } = useParams();
  const { user, notify, config } = useCare();
  const navigate = useNavigate();
  const [order, setOrder] = useState<any>(null);
  const [method, setMethod] = useState<'RAZORPAY' | 'UPI' | 'CARD' | 'NETBANKING' | 'CASH'>('RAZORPAY');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function initiateOrder(selectedMethod = method) {
    setBusy(true);
    setError('');
    try {
      const res = await careApi('/api/payments/create-order', {
        method: 'POST',
        body: JSON.stringify({ entityType, entityId, method: selectedMethod }),
      });
      setOrder(res);
      if (res.mode === 'CASH') {
        notify('Cash payment mode recorded for this booking.', 'success');
        navigate(entityType === 'APPOINTMENT' ? `/care/appointments/confirmation/${entityId}` : '/care/dashboard');
      } else if (res.mode === 'RAZORPAY') {
        const loaded = await loadRazorpayCheckout();
        if (!loaded) throw new Error('Could not load Razorpay checkout script.');
        const Rzp = (window as unknown as { Razorpay: any }).Razorpay;
        const instance = new Rzp({
          key: res.keyId,
          amount: res.amountPaise,
          currency: res.currency,
          name: 'CureTrics Healthcare',
          description: res.label,
          order_id: res.orderId,
          prefill: { name: user?.fullName, email: user?.email, contact: user?.phone || undefined },
          handler: async (response: any) => {
            await careApi('/api/payments/verify', {
              method: 'POST',
              body: JSON.stringify({
                paymentId: res.paymentId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            notify('Payment verified and confirmed!', 'success');
            navigate(entityType === 'APPOINTMENT' ? `/care/appointments/confirmation/${entityId}` : '/care/dashboard');
          },
        });
        instance.open();
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verifySandbox(result: 'SUCCESS' | 'FAILED') {
    if (!order) return;
    setBusy(true);
    setError('');
    try {
      await careApi('/api/payments/verify', {
        method: 'POST',
        body: JSON.stringify({ paymentId: order.paymentId, razorpayOrderId: order.orderId, simulateResult: result }),
      });
      notify('Sandbox payment verified on backend!', 'success');
      navigate(entityType === 'APPOINTMENT' ? `/care/appointments/confirmation/${entityId}` : '/care/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const cashAllowed =
    (entityType === 'RIDE' && config?.cashOnRideEnabled) ||
    (entityType === 'MEDICINE_ORDER' && config?.cashOnMedicineEnabled);

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="care-card p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-sky-600">Secure Checkout</span>
            <h1 className="text-xl font-extrabold text-slate-900">Complete Booking Payment</h1>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-700">Payment Method (Razorpay Gateway)</p>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {(['RAZORPAY', 'UPI', 'CARD', 'NETBANKING'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={`p-3 rounded-xl border font-semibold ${method === m ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200'}`}
              >
                {m === 'RAZORPAY' ? 'All Razorpay Options' : m}
              </button>
            ))}
            {cashAllowed && (
              <button
                type="button"
                onClick={() => setMethod('CASH')}
                className={`p-3 rounded-xl border font-semibold col-span-2 ${method === 'CASH' ? 'border-sky-600 bg-sky-50 text-sky-800' : 'border-slate-200'}`}
              >
                Pay Cash on Delivery / Ride
              </button>
            )}
          </div>
        </div>

        {error && <p className="text-xs font-semibold text-red-600 bg-red-50 p-3 rounded-xl">{error}</p>}

        {!order || order.mode !== 'DEV_TEST' ? (
          <button type="button" disabled={busy} onClick={() => initiateOrder(method)} className="care-btn-primary w-full py-3">
            {busy ? 'Creating payment order...' : 'Pay Securely Now'}
          </button>
        ) : (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
            <p className="text-xs font-bold text-amber-900">Development Payment Sandbox (Razorpay keys not configured)</p>
            <p className="text-xs text-amber-800">
              Order: <strong>{order.orderId}</strong> · Amount: <strong>₹{(order.amountPaise || 0) / 100}</strong>
            </p>
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => verifySandbox('SUCCESS')} className="care-btn-primary text-xs flex-1">
                Simulate Verified Success
              </button>
              <button type="button" disabled={busy} onClick={() => verifySandbox('FAILED')} className="care-btn-sos text-xs">
                Simulate Failure
              </button>
            </div>
          </div>
        )}

        <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          All payment signatures are verified server-side before confirming your booking.
        </p>
      </div>
    </div>
  );
}

export function AppointmentConfirmationPage() {
  const { id } = useParams();
  const [receipt, setReceipt] = useState<any>(null);

  useEffect(() => {
    careApi(`/api/healthcare/appointments/${id}/receipt`).then(setReceipt).catch(() => setReceipt(null));
  }, [id]);

  if (!receipt) return <div className="max-w-3xl mx-auto px-4 py-8"><CareSkeleton rows={2} /></div>;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="care-card p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-700">Appointment Receipt</span>
              <h1 className="text-2xl font-extrabold text-slate-900">{receipt.bookingCode}</h1>
            </div>
          </div>
          <button type="button" onClick={() => window.print()} className="care-btn-secondary text-xs no-print">
            <Printer className="w-4 h-4" /> Print / Save PDF Receipt
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Patient</p>
            <p className="font-bold">{receipt.customer?.fullName}</p>
            <p className="text-xs text-slate-600">{receipt.customer?.email}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Receipt &amp; Status</p>
            <p className="font-bold">{receipt.receiptNumber}</p>
            <p className="text-xs text-sky-700 font-semibold">Status: {receipt.status} · Priority: {receipt.priority}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Hospital</p>
            <p className="font-bold">{receipt.hospital?.name}</p>
            <p className="text-xs text-slate-600">{receipt.hospital?.address}, {receipt.hospital?.city}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Doctor &amp; Time</p>
            <p className="font-bold">{receipt.doctor?.fullName} ({receipt.doctor?.specialty})</p>
            <p className="text-xs text-slate-600">{new Date(receipt.scheduledAt).toLocaleString()}</p>
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 p-4 space-y-2 text-xs">
          <div className="flex justify-between"><span>Consultation Fee</span><span>₹{receipt.charges?.consultationFee}</span></div>
          <div className="flex justify-between"><span>Priority Assistance Fee</span><span>₹{receipt.charges?.priorityFee}</span></div>
          <div className="flex justify-between font-extrabold text-sm text-slate-900 pt-2 border-t border-slate-200">
            <span>Total ({receipt.payment?.status})</span>
            <span>₹{receipt.charges?.totalAmount}</span>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">{receipt.note}</p>

        <div className="flex flex-wrap gap-3 no-print">
          <Link to="/care/appointments" className="care-btn-primary text-xs">View My Appointments</Link>
          <Link to="/care/rides" className="care-btn-secondary text-xs">Book Hospital Ride</Link>
        </div>
      </div>
    </div>
  );
}

export function MyAppointmentsPage() {
  const { user, notify } = useCare();
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<any>(null);
  const [newDateTime, setNewDateTime] = useState('');

  async function load() {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setAppointments(await careApi<any[]>('/api/healthcare/appointments'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [user]);

  async function confirmCancel() {
    if (!cancelTarget) return;
    try {
      await careApi(`/api/healthcare/appointments/${cancelTarget.id}/cancel`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: 'Cancelled by customer from portal' }),
      });
      notify('Appointment cancelled.', 'info');
      setCancelTarget(null);
      load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function submitReschedule(e: FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget || !newDateTime) return;
    try {
      await careApi(`/api/healthcare/appointments/${rescheduleTarget.id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduledAt: new Date(newDateTime).toISOString() }),
      });
      notify('Appointment rescheduled.', 'success');
      setRescheduleTarget(null);
      setNewDateTime('');
      load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Link to="/care/login" className="care-btn-primary">Sign in to view appointments</Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Booking Management</span>
          <h1 className="text-2xl font-extrabold text-slate-900">My Appointments</h1>
        </div>
        <Link to="/care/hospitals" className="care-btn-primary text-xs">Book New Appointment</Link>
      </div>

      {loading ? (
        <CareSkeleton rows={3} />
      ) : appointments.length ? (
        <div className="space-y-3">
          {appointments.map((a) => (
            <div key={a.id} className="care-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded">{a.bookingCode}</span>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800">{a.status}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">{a.priority} priority</span>
                  <span className="text-xs font-semibold text-emerald-700">Payment: {a.paymentStatus}</span>
                </div>
                <h2 className="font-bold text-base text-slate-900">{a.doctor?.fullName} · {a.doctor?.specialty}</h2>
                <p className="text-xs text-slate-600">{a.hospital?.name} · {new Date(a.scheduledAt).toLocaleString()}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {a.paymentStatus !== 'CAPTURED' && ['PENDING', 'CONFIRMED'].includes(a.status) && (
                  <Link to={`/care/payment/APPOINTMENT/${a.id}`} className="care-btn-primary text-xs py-1.5 px-3">
                    Pay ₹{a.totalAmount || a.consultationFee + a.priorityFee}
                  </Link>
                )}
                <Link to={`/care/appointments/confirmation/${a.id}`} className="care-btn-secondary text-xs py-1.5 px-3">
                  <Download className="w-3.5 h-3.5" /> Receipt
                </Link>
                {['PENDING', 'CONFIRMED'].includes(a.status) && (
                  <>
                    <button type="button" onClick={() => setRescheduleTarget(a)} className="care-btn-secondary text-xs py-1.5 px-3">
                      <RefreshCw className="w-3.5 h-3.5" /> Reschedule
                    </button>
                    <button type="button" onClick={() => setCancelTarget(a)} className="care-btn-secondary text-xs py-1.5 px-3 text-red-700 border-red-200">
                      <XCircle className="w-3.5 h-3.5" /> Cancel
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty
          icon={CalendarDays}
          title="No appointments booked yet"
          description="Find a verified hospital and doctor to schedule your visit."
          action={<Link to="/care/hospitals" className="care-btn-primary text-xs">Find Hospitals</Link>}
        />
      )}

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Appointment?"
        message={`Cancel appointment ${cancelTarget?.bookingCode}? If already paid, a refund request will be automatically queued.`}
        confirmLabel="Cancel Appointment"
        tone="danger"
        onConfirm={confirmCancel}
        onCancel={() => setCancelTarget(null)}
      />

      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4" onClick={() => setRescheduleTarget(null)}>
          <form onSubmit={submitReschedule} className="care-card max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg">Reschedule {rescheduleTarget.bookingCode}</h3>
            <label className="block text-xs font-semibold text-slate-700">
              New Date &amp; Time
              <input type="datetime-local" required className="care-input mt-1" value={newDateTime} onChange={(e) => setNewDateTime(e.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRescheduleTarget(null)} className="care-btn-secondary text-xs">Close</button>
              <button type="submit" className="care-btn-primary text-xs">Confirm Reschedule</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
