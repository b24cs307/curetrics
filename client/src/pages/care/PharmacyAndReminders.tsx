import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, CalendarDays, Check, Clock3, Pill, Plus, Search, ShoppingCart, Trash2, Upload } from 'lucide-react';
import { useCare } from '../../context/CareContext';
import { careApi, careUpload } from '../../lib/careApi';
import { CareEmpty } from '../../components/CareLayout';

export function PharmacyPage() {
  const { user, notify } = useCare();
  const navigate = useNavigate();
  const [pharmacies, setPharmacies] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<Array<{ medicine: any; qty: number }>>([]);
  const [address, setAddress] = useState('');
  const [selectedRxId, setSelectedRxId] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [ph, meds] = await Promise.all([
      careApi<any[]>('/api/healthcare/pharmacies').catch(() => []),
      careApi<any[]>(`/api/healthcare/medicines${q ? `?q=${encodeURIComponent(q)}` : ''}`).catch(() => []),
    ]);
    setPharmacies(ph);
    setMedicines(meds);
    if (user) {
      careApi<any[]>('/api/healthcare/prescriptions').then(setPrescriptions).catch(() => {});
    }
  }

  useEffect(() => {
    load();
  }, [user, q]);

  function addToCart(med: any) {
    setCart((prev) => {
      if (prev.length && prev[0].medicine.pharmacyId !== med.pharmacyId) {
        notify('Cart cleared to match medicines from one pharmacy partner.', 'info');
        return [{ medicine: med, qty: 1 }];
      }
      const existing = prev.find((i) => i.medicine.id === med.id);
      if (existing) {
        return prev.map((i) => (i.medicine.id === med.id ? { ...i, qty: i.qty + 1 } : i));
      }
      return [...prev, { medicine: med, qty: 1 }];
    });
  }

  async function uploadRx(file?: File) {
    if (!file || !user) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const rx = await careUpload('/api/healthcare/prescriptions', fd);
      setPrescriptions((prev) => [rx, ...prev]);
      setSelectedRxId(rx.id);
      notify('Prescription uploaded for pharmacist verification.', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function placeOrder(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      notify('Sign in to order medicines.', 'info');
      navigate('/care/login');
      return;
    }
    if (!cart.length) return;
    setBusy(true);
    try {
      const order = await careApi('/api/healthcare/medicine-orders', {
        method: 'POST',
        body: JSON.stringify({
          pharmacyId: cart[0].medicine.pharmacyId,
          deliveryAddress: address,
          prescriptionId: selectedRxId || undefined,
          items: cart.map((i) => ({ medicineId: i.medicine.id, qty: i.qty })),
        }),
      });
      setCart([]);
      notify(`Medicine order ${order.orderCode} created!`, 'success');
      navigate(`/care/payment/MEDICINE_ORDER/${order.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  const subtotal = cart.reduce((s, i) => s + i.medicine.price * i.qty, 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-amber-700">Authorized Pharmacy Partners</span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">Medicines &amp; Pharmacy Care</h1>
        </div>
        <div className="flex gap-2">
          <Link to="/care/orders" className="care-btn-secondary text-xs">Order History &amp; Tracking</Link>
          <Link to="/care/reminders" className="care-btn-primary text-xs">Medicine Reminders</Link>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-5">
          <div className="care-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3.5" />
              <input className="care-input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search medicine name or composition..." />
            </div>
            {user && (
              <label className="care-btn-secondary text-xs cursor-pointer">
                <Upload className="w-4 h-4" /> Upload Prescription
                <input type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => uploadRx(e.target.files?.[0])} />
              </label>
            )}
          </div>

          <p className="text-xs text-slate-500 bg-sky-50 border border-sky-100 rounded-xl p-3">
            Prescription medicines require a verified prescription. CureTrics never recommends prescription medicines or alters dosages automatically.
          </p>

          {medicines.length ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {medicines.map((m) => (
                <div key={m.id} className="care-card p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-bold text-sm text-slate-900">{m.name} {m.strength}</h2>
                      {m.requiresPrescription && (
                        <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">Rx Required</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">{m.genericName || m.category} · {m.dosageForm}</p>
                    <p className="text-xs text-slate-600 mt-1">Pharmacy: {m.pharmacy?.name} ({m.pharmacy?.city})</p>
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="font-extrabold text-slate-900">₹{m.price}</span>
                      <span className="text-[11px] text-slate-500 ml-2">{m.stockQty > 0 ? `${m.stockQty} in stock` : 'Out of stock'}</span>
                    </div>
                    <button type="button" disabled={m.stockQty <= 0} onClick={() => addToCart(m)} className="care-btn-primary text-xs py-1.5 px-3">
                      Add to Cart
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <CareEmpty
              icon={Pill}
              title={pharmacies.length ? 'No matching medicines found' : 'No approved pharmacies available yet'}
              description="Only authorized pharmacy partners manage inventory and fulfill orders."
            />
          )}
        </div>

        {/* Cart & Checkout */}
        <div className="lg:col-span-4">
          <form onSubmit={placeOrder} className="care-card p-5 sticky top-24 space-y-4">
            <div className="flex items-center gap-2 font-bold text-base border-b border-slate-100 pb-3">
              <ShoppingCart className="w-4 h-4 text-sky-600" />
              <span>Medicine Cart ({cart.length})</span>
            </div>
            {cart.length ? (
              <>
                <div className="space-y-2">
                  {cart.map((i) => (
                    <div key={i.medicine.id} className="flex items-center justify-between text-xs bg-slate-50 p-2.5 rounded-lg">
                      <div>
                        <p className="font-bold">{i.medicine.name}</p>
                        <p className="text-slate-500">₹{i.medicine.price} × {i.qty}</p>
                      </div>
                      <button type="button" onClick={() => setCart((p) => p.filter((x) => x.medicine.id !== i.medicine.id))} className="text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                {prescriptions.length > 0 && (
                  <label className="block text-xs font-semibold text-slate-700">
                    Attach Prescription
                    <select className="care-input mt-1" value={selectedRxId} onChange={(e) => setSelectedRxId(e.target.value)}>
                      <option value="">None</option>
                      {prescriptions.map((rx) => (
                        <option key={rx.id} value={rx.id}>{rx.fileName || 'Doctor Rx'} ({rx.status})</option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="block text-xs font-semibold text-slate-700">
                  Delivery Address
                  <textarea required rows={2} className="care-input mt-1" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Full delivery address & PIN code" />
                </label>
                <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-slate-200">
                  <span>Subtotal</span>
                  <span>₹{subtotal}</span>
                </div>
                <button type="submit" disabled={busy} className="care-btn-primary w-full">
                  {busy ? 'Creating Order...' : 'Place Medicine Order'}
                </button>
              </>
            ) : (
              <p className="text-xs text-slate-500">Add medicines from approved pharmacies to order.</p>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}

export function MedicineOrdersPage() {
  const { user, notify } = useCare();
  const [orders, setOrders] = useState<any[]>([]);

  async function load() {
    if (!user) return;
    careApi<any[]>('/api/healthcare/medicine-orders').then(setOrders).catch(() => {});
  }

  useEffect(() => {
    load();
  }, [user]);

  if (!user) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><Link to="/care/login" className="care-btn-primary">Sign in to view orders</Link></div>;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-slate-900">My Medicine Orders</h1>
        <Link to="/care/pharmacy" className="care-btn-primary text-xs">Order Medicines</Link>
      </div>
      {orders.length ? (
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o.id} className="care-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded">{o.orderCode}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100">{o.status}</span>
                  <span className="text-xs text-emerald-700 font-semibold">Payment: {o.paymentStatus}</span>
                </div>
                <p className="font-bold text-sm mt-1">{o.pharmacy?.name} · ₹{o.totalAmount}</p>
                <p className="text-xs text-slate-500">Delivery: {o.deliveryAddress}</p>
                {o.trackingNotes && <p className="text-xs text-sky-700 mt-1">{o.trackingNotes}</p>}
              </div>
              <div className="flex gap-2">
                {o.paymentStatus !== 'CAPTURED' && o.status !== 'CANCELLED' && (
                  <Link to={`/care/payment/MEDICINE_ORDER/${o.id}`} className="care-btn-primary text-xs py-1.5 px-3">Pay ₹{o.totalAmount}</Link>
                )}
                {['PENDING', 'VERIFIED'].includes(o.status) && (
                  <button
                    type="button"
                    onClick={async () => {
                      await careApi(`/api/healthcare/medicine-orders/${o.id}/cancel`, { method: 'PATCH' });
                      notify('Order cancelled.', 'info');
                      load();
                    }}
                    className="care-btn-secondary text-xs text-red-700"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty icon={Pill} title="No medicine orders yet" description="Orders placed through authorized pharmacies appear here." />
      )}
    </div>
  );
}

export function MedicineRemindersPage() {
  const { user, notify } = useCare();
  const [reminders, setReminders] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [medicineName, setMedicineName] = useState('');
  const [prescribedDose, setPrescribedDose] = useState('');
  const [morning, setMorning] = useState(true);
  const [afternoon, setAfternoon] = useState(false);
  const [night, setNight] = useState(true);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState('');

  async function load() {
    if (!user) return;
    const [r, l] = await Promise.all([
      careApi<any[]>('/api/healthcare/reminders'),
      careApi<any[]>('/api/healthcare/reminders/logs'),
    ]);
    setReminders(r);
    setLogs(l);
  }

  useEffect(() => {
    load().catch(() => {});
  }, [user]);

  if (!user) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><Link to="/care/login" className="care-btn-primary">Sign in to manage medicine reminders</Link></div>;

  async function addReminder(e: FormEvent) {
    e.preventDefault();
    const times: string[] = [];
    if (morning) times.push('08:00');
    if (afternoon) times.push('13:00');
    if (night) times.push('21:00');
    if (!times.length) {
      notify('Select at least one reminder time (Morning, Afternoon, or Night).', 'error');
      return;
    }
    try {
      await careApi('/api/healthcare/reminders', {
        method: 'POST',
        body: JSON.stringify({
          medicineName,
          prescribedDose,
          reminderTimes: times,
          morningEnabled: morning,
          afternoonEnabled: afternoon,
          nightEnabled: night,
          startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString(),
          endDate: endDate ? new Date(`${endDate}T23:59:59.000Z`).toISOString() : null,
        }),
      });
      setMedicineName('');
      setPrescribedDose('');
      notify('Medicine reminder created.', 'success');
      load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function markTaken(id: string, slotLabel: 'Morning' | 'Afternoon' | 'Night') {
    await careApi(`/api/healthcare/reminders/${id}/log`, {
      method: 'POST',
      body: JSON.stringify({ slotLabel, status: 'TAKEN' }),
    });
    notify(`Marked ${slotLabel} dose as taken.`, 'success');
    load();
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Medication Schedule</span>
          <h1 className="text-2xl font-extrabold text-slate-900">Medicine Reminders</h1>
        </div>
        <Link to="/care/chat" className="care-btn-secondary text-xs">Have a medication question? Consult Doctor</Link>
      </div>

      <form onSubmit={addReminder} className="care-card p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <label className="text-xs font-semibold text-slate-700">
          Prescribed Medicine Name
          <input required className="care-input mt-1" value={medicineName} onChange={(e) => setMedicineName(e.target.value)} placeholder="As prescribed by doctor" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Prescribed Dosage
          <input required className="care-input mt-1" value={prescribedDose} onChange={(e) => setPrescribedDose(e.target.value)} placeholder="e.g. 1 tablet after food" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Start Date
          <input type="date" required className="care-input mt-1" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          End Date (Optional)
          <input type="date" className="care-input mt-1" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>
        <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap gap-5 text-xs font-semibold">
          <label className="flex items-center gap-2"><input type="checkbox" checked={morning} onChange={(e) => setMorning(e.target.checked)} /> Morning (08:00)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={afternoon} onChange={(e) => setAfternoon(e.target.checked)} /> Afternoon (13:00)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={night} onChange={(e) => setNight(e.target.checked)} /> Night (21:00)</label>
        </div>
        <button type="submit" className="care-btn-primary text-xs"><Plus className="w-4 h-4" /> Add Reminder</button>
      </form>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="space-y-3">
          <h2 className="font-bold text-base">Active Medication Schedule</h2>
          {reminders.length ? (
            reminders.map((r) => (
              <div key={r.id} className="care-card p-4 space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">{r.medicineName}</h3>
                    <p className="text-xs text-slate-600">{r.prescribedDose}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      <Clock3 className="w-3 h-3 inline mr-1" />
                      {r.reminderTimes?.join(', ')} · Starts {new Date(r.startDate).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await careApi(`/api/healthcare/reminders/${r.id}`, { method: 'DELETE' });
                      load();
                    }}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.morningEnabled && (
                    <button type="button" onClick={() => markTaken(r.id, 'Morning')} className="care-btn-secondary text-xs py-1 px-2.5">
                      <Check className="w-3 h-3" /> Mark Morning Taken
                    </button>
                  )}
                  {r.afternoonEnabled && (
                    <button type="button" onClick={() => markTaken(r.id, 'Afternoon')} className="care-btn-secondary text-xs py-1 px-2.5">
                      <Check className="w-3 h-3" /> Mark Afternoon Taken
                    </button>
                  )}
                  {r.nightEnabled && (
                    <button type="button" onClick={() => markTaken(r.id, 'Night')} className="care-btn-secondary text-xs py-1 px-2.5">
                      <Check className="w-3 h-3" /> Mark Night Taken
                    </button>
                  )}
                </div>
              </div>
            ))
          ) : (
            <CareEmpty icon={Bell} title="No reminders added" description="Add prescribed medicines above to track your daily schedule." />
          )}
        </div>

        <div className="space-y-3">
          <h2 className="font-bold text-base">Medicine Intake History</h2>
          <div className="care-card p-4 space-y-2">
            {logs.length ? (
              logs.map((l) => (
                <div key={l.id} className="flex items-center justify-between text-xs py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <span className="font-bold">{l.reminder?.medicineName}</span>
                    <span className="text-slate-500 ml-2">({l.slotLabel})</span>
                  </div>
                  <span className="text-emerald-700 font-semibold">{l.status} · {new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-500 py-4 text-center">No doses logged yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
