import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Download, FileText, FlaskConical, Home, MapPin, Search, ShieldCheck } from 'lucide-react';
import { useCare } from '../../context/CareContext';
import { careApi } from '../../lib/careApi';
import { CareEmpty, CareSkeleton } from '../../components/CareLayout';

export function LabSearchPage() {
  const [labs, setLabs] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      setLabs(await careApi<any[]>(`/api/healthcare/labs${q ? `?q=${encodeURIComponent(q)}` : ''}`));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Diagnostic Network</span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Laboratories &amp; Blood Tests</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/care/lab-tests" className="care-btn-secondary text-xs">Compare Test Prices</Link>
          <Link to="/care/home-collection" className="care-btn-primary text-xs">Home Blood Collection</Link>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="care-card p-3 flex gap-2 max-w-xl"
      >
        <input className="care-input border-0" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search laboratory, test name, or city..." />
        <button type="submit" className="care-btn-primary text-xs"><Search className="w-4 h-4" /> Search</button>
      </form>

      {loading ? (
        <CareSkeleton rows={3} />
      ) : labs.length ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {labs.map((lab) => (
            <div key={lab.id} className="care-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                    <FlaskConical className="w-5 h-5" />
                  </div>
                  {lab.homeCollectionSupported && (
                    <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full">Home Collection</span>
                  )}
                </div>
                <h2 className="font-bold text-base text-slate-900">{lab.name}</h2>
                <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-sky-600" /> {lab.address}, {lab.city}
                </p>
                <p className="text-xs text-slate-600 mt-2">{lab.tests?.length || 0} available tests &amp; packages</p>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Home fee: ₹{lab.homeCollectionFee}</span>
                <Link to={`/care/labs/${lab.id}`} className="care-btn-primary text-xs py-1.5 px-3">
                  Select Tests <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty icon={FlaskConical} title="No approved laboratories available yet" description="Verified laboratory partners will appear here once approved by CureTrics admins." />
      )}
    </div>
  );
}

export function LabDetailsPage() {
  const { id } = useParams();
  const { user, notify } = useCare();
  const navigate = useNavigate();
  const [lab, setLab] = useState<any>(null);
  const [selectedTestIds, setSelectedTestIds] = useState<string[]>([]);
  const [homeCollection, setHomeCollection] = useState(false);
  const [address, setAddress] = useState('');
  const [date, setDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [timeSlot, setTimeSlot] = useState('08:00 AM - 09:00 AM');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    careApi(`/api/healthcare/labs/${id}`).then(setLab).catch(() => setLab(null));
  }, [id]);

  if (!lab) return <div className="max-w-5xl mx-auto px-4 py-8"><CareSkeleton rows={2} /></div>;

  const selectedTests = (lab.tests || []).filter((t: any) => selectedTestIds.includes(t.id));
  const testsFee = selectedTests.reduce((sum: number, t: any) => sum + (t.discountedPrice ?? t.price), 0);
  const total = testsFee + (homeCollection ? lab.homeCollectionFee : 0);

  function toggleTest(testId: string) {
    setSelectedTestIds((prev) => (prev.includes(testId) ? prev.filter((x) => x !== testId) : [...prev, testId]));
  }

  async function bookTests(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      notify('Sign in to book laboratory tests.', 'info');
      navigate('/care/login');
      return;
    }
    if (!selectedTestIds.length) {
      notify('Select at least one test or health package.', 'error');
      return;
    }
    setBusy(true);
    try {
      const booking = await careApi('/api/healthcare/lab-bookings', {
        method: 'POST',
        body: JSON.stringify({
          laboratoryId: lab.id,
          testIds: selectedTestIds,
          scheduledAt: new Date(`${date}T08:00:00.000Z`).toISOString(),
          timeSlot,
          homeCollection,
          address: homeCollection ? address : undefined,
        }),
      });
      notify(`Lab booking ${booking.bookingCode} created!`, 'success');
      navigate(`/care/payment/LAB_BOOKING/${booking.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="care-card p-6">
        <span className="text-xs font-bold uppercase tracking-widest text-indigo-600">Approved Laboratory</span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-1">{lab.name}</h1>
        <p className="text-xs text-slate-500 mt-1">{lab.address}, {lab.city}, {lab.state} {lab.postalCode} · {lab.operatingHours}</p>
      </div>

      <form onSubmit={bookTests} className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-3">
          <h2 className="font-bold text-lg">Select Blood Tests &amp; Health Packages</h2>
          {(lab.tests || []).map((t: any) => {
            const checked = selectedTestIds.includes(t.id);
            return (
              <label key={t.id} className={`care-card p-4 flex items-center justify-between gap-4 cursor-pointer ${checked ? 'border-sky-500 bg-sky-50/40' : ''}`}>
                <div className="flex items-start gap-3">
                  <input type="checkbox" checked={checked} onChange={() => toggleTest(t.id)} className="mt-1" />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm">{t.name}</span>
                      {t.isPackage && <span className="text-[10px] bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full font-bold">Package</span>}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{t.description || t.category} · Report in {t.turnaroundHours}h</p>
                  </div>
                </div>
                <span className="font-extrabold text-slate-900">₹{t.discountedPrice ?? t.price}</span>
              </label>
            );
          })}
        </div>

        <div className="lg:col-span-4">
          <div className="care-card p-5 sticky top-24 space-y-4">
            <h3 className="font-bold text-base">Schedule Collection</h3>
            <label className="block text-xs font-semibold text-slate-700">
              Collection Date
              <input type="date" className="care-input mt-1" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Time Slot
              <select className="care-input mt-1" value={timeSlot} onChange={(e) => setTimeSlot(e.target.value)}>
                <option>07:00 AM - 08:00 AM</option>
                <option>08:00 AM - 09:00 AM</option>
                <option>09:00 AM - 10:00 AM</option>
                <option>11:00 AM - 12:00 PM</option>
                <option>04:00 PM - 05:00 PM</option>
              </select>
            </label>
            {lab.homeCollectionSupported && (
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input type="checkbox" checked={homeCollection} onChange={(e) => setHomeCollection(e.target.checked)} />
                Home Blood Collection (+₹{lab.homeCollectionFee})
              </label>
            )}
            {homeCollection && (
              <label className="block text-xs font-semibold text-slate-700">
                Home Address
                <textarea required rows={2} className="care-input mt-1" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House no., street, area, PIN code" />
              </label>
            )}
            <div className="border-t border-slate-100 pt-3 space-y-1 text-xs">
              <div className="flex justify-between"><span>Selected Tests ({selectedTests.length})</span><span>₹{testsFee}</span></div>
              {homeCollection && <div className="flex justify-between"><span>Home Collection Fee</span><span>₹{lab.homeCollectionFee}</span></div>}
              <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-slate-200"><span>Total</span><span>₹{total}</span></div>
            </div>
            <button type="submit" disabled={busy || !selectedTests.length} className="care-btn-primary w-full">
              {busy ? 'Booking...' : 'Book Lab Test & Pay'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

export function LabTestsComparePage() {
  const [tests, setTests] = useState<any[]>([]);
  const [q, setQ] = useState('');

  useEffect(() => {
    careApi<any[]>(`/api/healthcare/lab-tests${q ? `?q=${encodeURIComponent(q)}` : ''}`).then(setTests).catch(() => {});
  }, [q]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-indigo-600">Price Comparison</span>
          <h1 className="text-2xl font-extrabold text-slate-900">Compare Lab Test Prices</h1>
        </div>
        <input className="care-input w-72" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search CBC, Thyroid, Lipid..." />
      </div>

      {tests.length ? (
        <div className="care-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3.5">Test / Package</th>
                <th className="p-3.5">Laboratory</th>
                <th className="p-3.5">Home Collection</th>
                <th className="p-3.5">Price</th>
                <th className="p-3.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tests.map((t) => (
                <tr key={t.id}>
                  <td className="p-3.5 font-bold">{t.name}</td>
                  <td className="p-3.5 text-slate-600">{t.laboratory?.name} ({t.laboratory?.city})</td>
                  <td className="p-3.5">{t.homeCollectionAvailable ? `Yes (₹${t.laboratory?.homeCollectionFee})` : 'Lab Visit'}</td>
                  <td className="p-3.5 font-extrabold text-sky-700">₹{t.discountedPrice ?? t.price}</td>
                  <td className="p-3.5">
                    <Link to={`/care/labs/${t.laboratory?.id}`} className="care-btn-primary text-xs py-1 px-3">Select</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <CareEmpty icon={FlaskConical} title="No lab tests listed yet" description="Tests appear as approved laboratories publish their diagnostic catalogs." />
      )}
    </div>
  );
}

export function HomeBloodCollectionPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="care-card p-6 bg-gradient-to-r from-teal-50 to-white flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-xs font-bold uppercase tracking-widest text-teal-700">Home Sample Collection</span>
          <h1 className="text-2xl font-extrabold text-slate-900">Home Blood Sample Collection</h1>
          <p className="text-xs text-slate-600 max-w-xl">
            Choose an approved laboratory offering home collection, enter your home address and preferred time slot, track collector assignment, and download digital reports.
          </p>
        </div>
        <Home className="w-10 h-10 text-teal-600" />
      </div>
      <LabSearchPage />
    </div>
  );
}

export function LabBookingHistoryPage() {
  const { user, notify } = useCare();
  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    careApi<any[]>('/api/healthcare/lab-bookings').then(setBookings).finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [user]);

  if (!user) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><Link to="/care/login" className="care-btn-primary">Sign in to view lab bookings</Link></div>;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-slate-900">My Lab Bookings</h1>
        <Link to="/care/labs" className="care-btn-primary text-xs">Book Lab Test</Link>
      </div>
      {loading ? (
        <CareSkeleton rows={2} />
      ) : bookings.length ? (
        <div className="space-y-3">
          {bookings.map((b) => (
            <div key={b.id} className="care-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">{b.bookingCode}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100">{b.status}</span>
                  <span className="text-xs font-semibold text-teal-700">Sample: {b.sampleStatus}</span>
                </div>
                <h2 className="font-bold text-base">{b.laboratoryName} · {b.tests?.join(', ')}</h2>
                <p className="text-xs text-slate-500">{new Date(b.scheduledAt).toLocaleDateString()} {b.timeSlot} · ₹{b.amount}</p>
                {b.sampleCollection && (
                  <p className="text-xs text-sky-700 font-semibold">
                    Collector: {b.sampleCollection.collectorName} ({b.sampleCollection.collectorPhone})
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                {b.paymentStatus !== 'CAPTURED' && b.status !== 'CANCELLED' && (
                  <Link to={`/care/payment/LAB_BOOKING/${b.id}`} className="care-btn-primary text-xs py-1.5 px-3">Pay ₹{b.amount}</Link>
                )}
                {b.reports?.[0] && (
                  <a href={`/api/healthcare/lab-reports/${b.reports[0].id}/download`} className="care-btn-secondary text-xs py-1.5 px-3">
                    <Download className="w-3.5 h-3.5" /> Report
                  </a>
                )}
                {b.status === 'PENDING' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await careApi(`/api/healthcare/lab-bookings/${b.id}/cancel`, { method: 'PATCH' });
                      notify('Lab booking cancelled.', 'info');
                      load();
                    }}
                    className="care-btn-secondary text-xs py-1.5 px-3 text-red-700"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty icon={FlaskConical} title="No lab bookings yet" description="Book diagnostic tests or home blood collection from our approved laboratories." />
      )}
    </div>
  );
}

export function MedicalReportsPage() {
  const { user } = useCare();
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    careApi<any[]>('/api/healthcare/lab-reports').then(setReports).finally(() => setLoading(false));
  }, [user]);

  if (!user) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><Link to="/care/login" className="care-btn-primary">Sign in to view medical reports</Link></div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Private Medical Storage</span>
          <h1 className="text-2xl font-extrabold text-slate-900">Medical Reports</h1>
        </div>
        <ShieldCheck className="w-6 h-6 text-emerald-600" />
      </div>
      {loading ? (
        <CareSkeleton rows={2} />
      ) : reports.length ? (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.id} className="care-card p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-sm">{r.title}</h2>
                  <p className="text-xs text-slate-500">{r.laboratory?.name} · {new Date(r.createdAt).toLocaleString()}</p>
                  {r.summary && <p className="text-xs text-slate-600 mt-1">{r.summary}</p>}
                </div>
              </div>
              <a href={`/api/healthcare/lab-reports/${r.id}/download`} className="care-btn-primary text-xs">
                <Download className="w-3.5 h-3.5" /> Download PDF
              </a>
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty icon={FileText} title="No digital reports uploaded yet" description="Uploaded diagnostic PDF reports from laboratories appear here." />
      )}
    </div>
  );
}
