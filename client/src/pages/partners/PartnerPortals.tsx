import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, FlaskConical, HeartPulse, LogOut, Pill, Plus, ShieldCheck, Stethoscope, Upload } from 'lucide-react';
import { careApi, careUpload } from '../../lib/careApi';

type PartnerRole = 'HOSPITAL' | 'DOCTOR' | 'LABORATORY' | 'PHARMACY';

export function HospitalRegistrationPage() {
  const [form, setForm] = useState({
    hospitalName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    registrationNumber: '',
    specialties: '',
    facilities: '',
    emergencyCapable: false,
  });
  const [submitted, setSubmitted] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await careApi<{ message: string }>('/api/hospitals/apply', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          specialties: form.specialties.split(',').map((s) => s.trim()).filter(Boolean),
          facilities: form.facilities.split(',').map((s) => s.trim()).filter(Boolean),
        }),
      });
      setSubmitted(res.message);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="care-shell min-h-screen py-12 px-4">
      <div className="max-w-2xl mx-auto care-card p-8 space-y-5">
        <Link to="/care" className="text-xs font-bold text-sky-700 hover:underline">← Back to CureTrics Healthcare</Link>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center"><Building2 className="w-6 h-6" /></div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-sky-600">Partner Onboarding</span>
            <h1 className="text-2xl font-extrabold text-slate-900">Hospital Registration Application</h1>
          </div>
        </div>
        {submitted ? (
          <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 space-y-2">
            <p className="font-bold">{submitted}</p>
            <p className="text-xs">Once an administrator verifies your registration and sets your partner credentials, you can sign into the Hospital Dashboard.</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="grid sm:grid-cols-2 gap-4">
            <label className="text-xs font-semibold sm:col-span-2">Hospital Name<input required className="care-input mt-1" value={form.hospitalName} onChange={(e) => setForm({ ...form, hospitalName: e.target.value })} /></label>
            <label className="text-xs font-semibold">Official Email<input type="email" required className="care-input mt-1" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
            <label className="text-xs font-semibold">Phone<input required className="care-input mt-1" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
            <label className="text-xs font-semibold sm:col-span-2">Address<input required className="care-input mt-1" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
            <label className="text-xs font-semibold">City<input required className="care-input mt-1" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
            <label className="text-xs font-semibold">State<input required className="care-input mt-1" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></label>
            <label className="text-xs font-semibold">PIN Code<input required className="care-input mt-1" value={form.postalCode} onChange={(e) => setForm({ ...form, postalCode: e.target.value })} /></label>
            <label className="text-xs font-semibold">Registration / License No.<input required className="care-input mt-1" value={form.registrationNumber} onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} /></label>
            <label className="text-xs font-semibold sm:col-span-2">Specialties (comma-separated)<input className="care-input mt-1" value={form.specialties} onChange={(e) => setForm({ ...form, specialties: e.target.value })} placeholder="Cardiology, Orthopedics, Pediatrics" /></label>
            <label className="text-xs font-semibold sm:col-span-2">Facilities (comma-separated)<input className="care-input mt-1" value={form.facilities} onChange={(e) => setForm({ ...form, facilities: e.target.value })} placeholder="ICU, 24/7 Pharmacy, MRI" /></label>
            <label className="flex items-center gap-2 text-xs font-semibold sm:col-span-2">
              <input type="checkbox" checked={form.emergencyCapable} onChange={(e) => setForm({ ...form, emergencyCapable: e.target.checked })} />
              24/7 Emergency Capable Hospital
            </label>
            {error && <p className="text-xs text-red-600 sm:col-span-2">{error}</p>}
            <button type="submit" className="care-btn-primary sm:col-span-2">Submit for Admin Approval</button>
          </form>
        )}
      </div>
    </div>
  );
}

export function PartnerLoginPage({ role }: { role: PartnerRole }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const meta: Record<PartnerRole, { title: string; dash: string }> = {
    HOSPITAL: { title: 'Hospital Partner Portal', dash: '/hospital/dashboard' },
    DOCTOR: { title: 'Doctor Consultation Portal', dash: '/doctor/dashboard' },
    LABORATORY: { title: 'Laboratory Partner Portal', dash: '/lab/dashboard' },
    PHARMACY: { title: 'Pharmacy Partner Portal', dash: '/pharmacy/dashboard' },
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await careApi('/api/partner/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, role }),
      });
      navigate(meta[role].dash);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="care-shell min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-sky-50 to-white">
      <div className="care-card max-w-md w-full p-7 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center"><HeartPulse className="w-5 h-5" /></div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-sky-600">Authorized Partner Login</span>
            <h1 className="text-xl font-extrabold text-slate-900">{meta[role].title}</h1>
          </div>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block text-xs font-semibold">Partner Email<input type="email" required className="care-input mt-1" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="block text-xs font-semibold">Password<input type="password" required className="care-input mt-1" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <button type="submit" className="care-btn-primary w-full">Sign In to Dashboard</button>
        </form>
        <div className="flex justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <Link to="/care" className="text-sky-700 font-semibold">Healthcare Portal</Link>
          {role === 'HOSPITAL' && <Link to="/hospital/register" className="text-sky-700 font-semibold">Apply as Hospital</Link>}
        </div>
      </div>
    </div>
  );
}

function PartnerShell({ title, role, children }: { title: string; role: PartnerRole; children: any }) {
  const navigate = useNavigate();
  const loginPath = `/${role.toLowerCase().replace('laboratory', 'lab')}/login`;
  return (
    <div className="care-shell min-h-screen flex flex-col">
      <header className="bg-slate-900 text-white px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-5 h-5 text-sky-400" />
          <span className="font-bold text-sm">{title}</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/care" className="text-xs text-slate-300 hover:text-white">Patient Site</Link>
          <button
            type="button"
            onClick={async () => {
              await careApi('/api/partner/logout', { method: 'POST' });
              navigate(loginPath);
            }}
            className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>
      </header>
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">{children}</main>
    </div>
  );
}

export function HospitalDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [docForm, setDocForm] = useState({ fullName: '', qualification: '', specialty: '', experienceYears: 5, consultationFee: 500 });
  const [msg, setMsg] = useState('');
  const navigate = useNavigate();

  async function load() {
    try {
      setData(await careApi('/api/partner/hospital/overview'));
    } catch {
      navigate('/hospital/login');
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (!data) return <div className="p-8 text-center text-sm">Loading Hospital Dashboard...</div>;

  return (
    <PartnerShell title={`Hospital Dashboard · ${data.hospital?.name}`} role="HOSPITAL">
      {msg && <p className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">{msg}</p>}
      <div className="grid sm:grid-cols-4 gap-4">
        <div className="care-card p-4"><span className="text-xs text-slate-500">Doctors</span><p className="text-2xl font-extrabold">{data.doctors?.length || 0}</p></div>
        <div className="care-card p-4"><span className="text-xs text-slate-500">Appointments</span><p className="text-2xl font-extrabold">{data.appointments?.length || 0}</p></div>
        <div className="care-card p-4"><span className="text-xs text-slate-500">Paid Visits</span><p className="text-2xl font-extrabold">{data.revenue?.paidCount || 0}</p></div>
        <div className="care-card p-4"><span className="text-xs text-slate-500">Gross Revenue</span><p className="text-2xl font-extrabold">₹{data.revenue?.grossRevenue || 0}</p></div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 care-card p-5 space-y-3">
          <h2 className="font-bold text-base">Appointment Requests</h2>
          {data.appointments?.map((a: any) => (
            <div key={a.id} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-bold">{a.bookingCode} · {a.customer?.fullName} → {a.doctor?.fullName}</p>
                <p className="text-slate-500">{new Date(a.scheduledAt).toLocaleString()} · {a.status} · {a.priority} priority</p>
              </div>
              {a.status === 'PENDING' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await careApi(`/api/partner/hospital/appointments/${a.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'CONFIRMED' }) });
                      setMsg(`Confirmed ${a.bookingCode}`);
                      load();
                    }}
                    className="care-btn-primary text-xs py-1 px-2.5"
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const reason = window.prompt('Rejection reason:') || 'Slot unavailable';
                      await careApi(`/api/partner/hospital/appointments/${a.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'REJECTED', rejectionReason: reason }) });
                      setMsg(`Rejected ${a.bookingCode}`);
                      load();
                    }}
                    className="care-btn-secondary text-xs py-1 px-2.5 text-red-700"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await careApi('/api/partner/hospital/doctors', { method: 'POST', body: JSON.stringify(docForm) });
            setMsg('Doctor added for admin credential verification.');
            setDocForm({ fullName: '', qualification: '', specialty: '', experienceYears: 5, consultationFee: 500 });
            load();
          }}
          className="lg:col-span-5 care-card p-5 space-y-3"
        >
          <h2 className="font-bold text-base flex items-center gap-1.5"><Plus className="w-4 h-4 text-sky-600" /> Request Doctor Addition</h2>
          <input required className="care-input" placeholder="Doctor Full Name" value={docForm.fullName} onChange={(e) => setDocForm({ ...docForm, fullName: e.target.value })} />
          <input required className="care-input" placeholder="Qualification (e.g. MBBS, MD)" value={docForm.qualification} onChange={(e) => setDocForm({ ...docForm, qualification: e.target.value })} />
          <input required className="care-input" placeholder="Specialty" value={docForm.specialty} onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" required min={0} className="care-input" placeholder="Experience (yrs)" value={docForm.experienceYears} onChange={(e) => setDocForm({ ...docForm, experienceYears: Number(e.target.value) })} />
            <input type="number" required min={0} className="care-input" placeholder="Fee ₹" value={docForm.consultationFee} onChange={(e) => setDocForm({ ...docForm, consultationFee: Number(e.target.value) })} />
          </div>
          <button type="submit" className="care-btn-primary w-full text-xs">Submit Doctor for Verification</button>
        </form>
      </div>
    </PartnerShell>
  );
}

export function DoctorDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [rxApptId, setRxApptId] = useState('');
  const [medName, setMedName] = useState('');
  const [dosage, setDosage] = useState('');
  const [msg, setMsg] = useState('');
  const navigate = useNavigate();

  async function load() {
    try {
      setData(await careApi('/api/partner/doctor/overview'));
    } catch {
      navigate('/doctor/login');
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (!data) return <div className="p-8 text-center text-sm">Loading Doctor Dashboard...</div>;

  return (
    <PartnerShell title={`Doctor Dashboard · ${data.doctor?.fullName}`} role="DOCTOR">
      {msg && <p className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">{msg}</p>}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 care-card p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2"><Stethoscope className="w-4 h-4 text-sky-600" /> Appointments</h2>
          {data.appointments?.map((a: any) => (
            <div key={a.id} className="p-3 rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="flex justify-between font-bold">
                <span>{a.bookingCode} · {a.customer?.fullName}</span>
                <span className="text-sky-700">{a.status}</span>
              </div>
              <p className="text-slate-500">{new Date(a.scheduledAt).toLocaleString()} · {a.diseaseCategory || 'Consultation'}</p>
              {a.customer?.profile && (
                <p className="text-emerald-800 bg-emerald-50 p-2 rounded">
                  Consented Medical Summary: {a.customer.profile.bloodGroup || ''} · Allergies: {a.customer.profile.allergies || 'None'} · {a.customer.profile.medicalHistorySummary || ''}
                </p>
              )}
              <button type="button" onClick={() => setRxApptId(a.id)} className="text-sky-700 font-semibold hover:underline">Write Digital Prescription →</button>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await careApi('/api/partner/doctor/prescriptions', {
              method: 'POST',
              body: JSON.stringify({
                appointmentId: rxApptId,
                medications: [{ name: medName, dosage, frequency: 'As directed', duration: '5 days' }],
              }),
            });
            setMsg('Digital prescription issued to patient.');
            setMedName('');
            setDosage('');
          }}
          className="lg:col-span-5 care-card p-5 space-y-3"
        >
          <h2 className="font-bold text-base">Issue Prescription</h2>
          <select required className="care-input" value={rxApptId} onChange={(e) => setRxApptId(e.target.value)}>
            <option value="">Select Appointment</option>
            {data.appointments?.map((a: any) => (
              <option key={a.id} value={a.id}>{a.bookingCode} · {a.customer?.fullName}</option>
            ))}
          </select>
          <input required className="care-input" placeholder="Medicine Name" value={medName} onChange={(e) => setMedName(e.target.value)} />
          <input required className="care-input" placeholder="Dosage instructions" value={dosage} onChange={(e) => setDosage(e.target.value)} />
          <button type="submit" className="care-btn-primary w-full text-xs">Send Digital Prescription</button>
        </form>
      </div>
    </PartnerShell>
  );
}

export function LabDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [testForm, setTestForm] = useState({ name: '', price: 450, category: 'Pathology' });
  const [msg, setMsg] = useState('');
  const navigate = useNavigate();

  async function load() {
    try {
      setData(await careApi('/api/partner/lab/overview'));
    } catch {
      navigate('/lab/login');
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (!data) return <div className="p-8 text-center text-sm">Loading Laboratory Dashboard...</div>;

  return (
    <PartnerShell title={`Laboratory Dashboard · ${data.lab?.name}`} role="LABORATORY">
      {msg && <p className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">{msg}</p>}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 care-card p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2"><FlaskConical className="w-4 h-4 text-indigo-600" /> Lab &amp; Home Sample Bookings</h2>
          {data.bookings?.map((b: any) => (
            <div key={b.id} className="p-3 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between font-bold">
                <span>{b.bookingCode} · {b.customer?.fullName}</span>
                <span>{b.sampleStatus}</span>
              </div>
              <p className="text-slate-500">{b.tests?.join(', ')} · {b.homeCollection ? `Home: ${b.address}` : 'Lab Visit'}</p>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  onClick={async () => {
                    await careApi(`/api/partner/lab/bookings/${b.id}/sample`, {
                      method: 'PATCH',
                      body: JSON.stringify({ sampleStatus: 'SAMPLE_COLLECTED', status: 'IN_PROGRESS', collectorName: 'Lab Phlebotomist', collectorPhone: '9876543210' }),
                    });
                    setMsg(`Updated ${b.bookingCode} sample status.`);
                    load();
                  }}
                  className="care-btn-secondary text-xs py-1 px-2.5"
                >
                  Mark Sample Collected
                </button>
                <label className="care-btn-primary text-xs py-1 px-2.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload PDF Report
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const fd = new FormData();
                      fd.append('report', file);
                      fd.append('title', `${b.tests?.[0] || 'Lab'} Report (${b.bookingCode})`);
                      await careUpload(`/api/partner/lab/bookings/${b.id}/report`, fd);
                      setMsg(`Uploaded digital report for ${b.bookingCode}`);
                      load();
                    }}
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await careApi('/api/partner/lab/tests', { method: 'POST', body: JSON.stringify(testForm) });
            setMsg('Lab test published.');
            setTestForm({ name: '', price: 450, category: 'Pathology' });
            load();
          }}
          className="lg:col-span-5 care-card p-5 space-y-3"
        >
          <h2 className="font-bold text-base">Add Diagnostic Test</h2>
          <input required className="care-input" placeholder="Test Name (e.g. Complete Blood Count)" value={testForm.name} onChange={(e) => setTestForm({ ...testForm, name: e.target.value })} />
          <input type="number" required min={1} className="care-input" placeholder="Price ₹" value={testForm.price} onChange={(e) => setTestForm({ ...testForm, price: Number(e.target.value) })} />
          <input className="care-input" placeholder="Category" value={testForm.category} onChange={(e) => setTestForm({ ...testForm, category: e.target.value })} />
          <button type="submit" className="care-btn-primary w-full text-xs">Add Test</button>
        </form>
      </div>
    </PartnerShell>
  );
}

export function PharmacyDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [medForm, setMedForm] = useState({ name: '', price: 120, stockQty: 50, requiresPrescription: false });
  const [msg, setMsg] = useState('');
  const navigate = useNavigate();

  async function load() {
    try {
      setData(await careApi('/api/partner/pharmacy/overview'));
    } catch {
      navigate('/pharmacy/login');
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (!data) return <div className="p-8 text-center text-sm">Loading Pharmacy Dashboard...</div>;

  return (
    <PartnerShell title={`Pharmacy Dashboard · ${data.pharmacy?.name}`} role="PHARMACY">
      {msg && <p className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">{msg}</p>}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 care-card p-5 space-y-3">
          <h2 className="font-bold text-base flex items-center gap-2"><Pill className="w-4 h-4 text-amber-600" /> Medicine Orders</h2>
          {data.orders?.map((o: any) => (
            <div key={o.id} className="p-3 rounded-xl border border-slate-200 text-xs space-y-2">
              <div className="flex justify-between font-bold">
                <span>{o.orderCode} · {o.customer?.fullName}</span>
                <span>{o.status} · ₹{o.totalAmount}</span>
              </div>
              <p className="text-slate-500">Address: {o.deliveryAddress}</p>
              <div className="flex flex-wrap gap-1.5">
                {(['VERIFIED', 'PACKING', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={async () => {
                      await careApi(`/api/partner/pharmacy/orders/${o.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: st }) });
                      setMsg(`Order ${o.orderCode} → ${st}`);
                      load();
                    }}
                    className="care-btn-secondary text-[11px] py-1 px-2"
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await careApi('/api/partner/pharmacy/medicines', { method: 'POST', body: JSON.stringify(medForm) });
            setMsg('Medicine added to inventory.');
            setMedForm({ name: '', price: 120, stockQty: 50, requiresPrescription: false });
            load();
          }}
          className="lg:col-span-5 care-card p-5 space-y-3"
        >
          <h2 className="font-bold text-base">Add Medicine Inventory</h2>
          <input required className="care-input" placeholder="Medicine Name" value={medForm.name} onChange={(e) => setMedForm({ ...medForm, name: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" required min={1} className="care-input" placeholder="Price ₹" value={medForm.price} onChange={(e) => setMedForm({ ...medForm, price: Number(e.target.value) })} />
            <input type="number" required min={0} className="care-input" placeholder="Stock Qty" value={medForm.stockQty} onChange={(e) => setMedForm({ ...medForm, stockQty: Number(e.target.value) })} />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={medForm.requiresPrescription} onChange={(e) => setMedForm({ ...medForm, requiresPrescription: e.target.checked })} />
            Requires Prescription
          </label>
          <button type="submit" className="care-btn-primary w-full text-xs">Add Medicine</button>
        </form>
      </div>
    </PartnerShell>
  );
}
