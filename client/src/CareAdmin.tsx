import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  CalendarDays,
  Car,
  CreditCard,
  FileText,
  FlaskConical,
  HeartPulse,
  Hospital,
  LogOut,
  MessageCircle,
  Pill,
  Plus,
  Settings,
  ShieldCheck,
  Siren,
  Stethoscope,
  Users,
} from 'lucide-react';
import './healthcare.css';
import { careApi } from './lib/careApi';

type Tab =
  | 'Overview'
  | 'Customers'
  | 'Hospital Approvals'
  | 'Hospitals'
  | 'Doctors'
  | 'Specialties & Diseases'
  | 'Appointments'
  | 'Booking Priorities'
  | 'Labs & Reports'
  | 'Rides & Drivers'
  | 'Pharmacy & Medicines'
  | 'Payments & Refunds'
  | 'Emergencies'
  | 'Support & Chat'
  | 'Notifications'
  | 'Settings & Audit';

export default function CareAdmin() {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('Overview');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  // Data slices
  const [dash, setDash] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [specialties, setSpecialties] = useState<any[]>([]);
  const [diseases, setDiseases] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [pricing, setPricing] = useState<any[]>([]);
  const [labs, setLabs] = useState<any[]>([]);
  const [labBookings, setLabBookings] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [rides, setRides] = useState<any[]>([]);
  const [pharmacies, setPharmacies] = useState<any[]>([]);
  const [medOrders, setMedOrders] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [refunds, setRefunds] = useState<any[]>([]);
  const [emergencies, setEmergencies] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [chats, setChats] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [rolesData, setRolesData] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  async function loadAll() {
    try {
      const me = await careApi('/api/admin/me');
      setAdmin(me);
      navigate('/admin/dashboard', { replace: true });
      const d = await careApi('/api/admin/healthcare/dashboard');
      setDash(d);
    } catch {
      setAdmin(null);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!admin) return;
    setError('');
    if (tab === 'Overview') careApi('/api/admin/healthcare/dashboard').then(setDash);
    if (tab === 'Customers') careApi('/api/admin/healthcare/customers').then(setCustomers);
    if (tab === 'Hospital Approvals') careApi('/api/admin/healthcare/hospital-applications').then(setApps);
    if (tab === 'Hospitals') careApi('/api/admin/healthcare/hospitals').then(setHospitals);
    if (tab === 'Doctors') {
      careApi('/api/admin/healthcare/doctors').then(setDoctors);
      careApi('/api/admin/healthcare/hospitals').then(setHospitals);
    }
    if (tab === 'Specialties & Diseases') {
      careApi('/api/admin/healthcare/specialties').then(setSpecialties);
      careApi('/api/admin/healthcare/diseases').then(setDiseases);
    }
    if (tab === 'Appointments') careApi('/api/admin/healthcare/appointments').then(setAppointments);
    if (tab === 'Booking Priorities') careApi('/api/admin/healthcare/pricing').then(setPricing);
    if (tab === 'Labs & Reports') {
      careApi('/api/admin/healthcare/labs').then(setLabs);
      careApi('/api/admin/healthcare/lab-bookings').then(setLabBookings);
    }
    if (tab === 'Rides & Drivers') {
      careApi('/api/admin/healthcare/drivers').then(setDrivers);
      careApi('/api/admin/healthcare/rides').then(setRides);
    }
    if (tab === 'Pharmacy & Medicines') {
      careApi('/api/admin/healthcare/pharmacies').then(setPharmacies);
      careApi('/api/admin/healthcare/medicine-orders').then(setMedOrders);
    }
    if (tab === 'Payments & Refunds') {
      careApi('/api/admin/healthcare/payments').then(setPayments);
      careApi('/api/admin/healthcare/refunds').then(setRefunds);
    }
    if (tab === 'Emergencies') careApi('/api/admin/healthcare/emergencies').then(setEmergencies);
    if (tab === 'Support & Chat') {
      careApi('/api/admin/healthcare/tickets').then(setTickets);
      careApi('/api/admin/healthcare/chats').then(setChats);
    }
    if (tab === 'Settings & Audit') {
      careApi('/api/admin/healthcare/settings').then(setSettings);
      careApi('/api/admin/healthcare/roles').then(setRolesData);
      careApi('/api/admin/healthcare/audit-logs').then(setAuditLogs);
    }
  }, [tab, admin]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await careApi('/api/admin/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await loadAll();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!admin) {
    return (
      <div className="care-shell min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-slate-900 via-sky-950 to-slate-900">
        <form onSubmit={handleLogin} className="care-card max-w-md w-full p-8 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-sky-600 text-white flex items-center justify-center"><HeartPulse className="w-6 h-6" /></div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-sky-600">Private Super Admin</span>
              <h1 className="text-xl font-extrabold text-slate-900">CureTrics Operations Console</h1>
            </div>
          </div>
          <label className="block text-xs font-semibold">Admin Email<input type="email" required className="care-input mt-1" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label className="block text-xs font-semibold">Password<input type="password" required className="care-input mt-1" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {error && <p className="text-xs font-semibold text-red-600">{error}</p>}
          <button type="submit" className="care-btn-primary w-full py-2.5">Sign In Securely</button>
        </form>
      </div>
    );
  }

  const nav: Array<{ id: Tab; icon: any }> = [
    { id: 'Overview', icon: Activity },
    { id: 'Customers', icon: Users },
    { id: 'Hospital Approvals', icon: ShieldCheck },
    { id: 'Hospitals', icon: Hospital },
    { id: 'Doctors', icon: Stethoscope },
    { id: 'Specialties & Diseases', icon: FileText },
    { id: 'Appointments', icon: CalendarDays },
    { id: 'Booking Priorities', icon: ShieldCheck },
    { id: 'Labs & Reports', icon: FlaskConical },
    { id: 'Rides & Drivers', icon: Car },
    { id: 'Pharmacy & Medicines', icon: Pill },
    { id: 'Payments & Refunds', icon: CreditCard },
    { id: 'Emergencies', icon: Siren },
    { id: 'Support & Chat', icon: MessageCircle },
    { id: 'Notifications', icon: Bell },
    { id: 'Settings & Audit', icon: Settings },
  ];

  return (
    <div className="care-shell min-h-screen flex flex-col lg:flex-row bg-slate-100">
      <aside className="lg:w-64 bg-slate-900 text-slate-200 p-4 flex flex-col shrink-0">
        <div className="flex items-center gap-2.5 px-2 pb-5 border-b border-slate-800">
          <HeartPulse className="w-6 h-6 text-sky-400" />
          <div>
            <p className="font-extrabold text-sm text-white">CureTrics Admin</p>
            <p className="text-[10px] text-slate-400 uppercase tracking-wider">{admin.role}</p>
          </div>
        </div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto py-3 flex-1">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  setMsg('');
                }}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap text-left transition ${
                  tab === item.id ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.id}</span>
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={async () => {
            await careApi('/api/admin/logout', { method: 'POST' });
            setAdmin(null);
            navigate('/admin/login');
          }}
          className="mt-2 flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-300 hover:bg-slate-800 border-t border-slate-800 pt-3"
        >
          <LogOut className="w-4 h-4" /> Sign out ({admin.name})
        </button>
      </aside>

      <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full space-y-6 overflow-x-hidden">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-sky-700">CureTrics Private Operations</span>
            <h1 className="text-2xl font-extrabold text-slate-900">{tab}</h1>
          </div>
          {msg && <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 text-xs font-semibold">{msg}</span>}
        </header>

        {tab === 'Overview' && dash && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                ['Customers', dash.customers],
                ['Approved Hospitals', dash.hospitals],
                ['Verified Doctors', dash.doctors],
                ['Total Appointments', dash.appointments],
                ['Pending Hospital Apps', dash.pendingApplications],
                ['Active SOS Requests', dash.emergencies],
                ['Captured Revenue', `₹${dash.totalRevenue}`],
                ['Platform Commission', `₹${dash.totalCommission}`],
              ].map(([label, val]) => (
                <div key={String(label)} className="care-card p-4">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="text-2xl font-extrabold text-slate-900 mt-1">{val}</p>
                </div>
              ))}
            </div>
            <div className="care-card p-5 grid sm:grid-cols-3 gap-4 text-xs">
              <div><p className="text-slate-500">Approved Labs</p><p className="text-lg font-bold">{dash.labs} ({dash.labBookings} bookings)</p></div>
              <div><p className="text-slate-500">Approved Drivers &amp; Rides</p><p className="text-lg font-bold">{dash.drivers} drivers · {dash.rides} rides</p></div>
              <div><p className="text-slate-500">Open Tickets / Pending Refunds</p><p className="text-lg font-bold">{dash.openTickets} tickets · {dash.pendingRefunds} refunds</p></div>
            </div>
          </div>
        )}

        {tab === 'Customers' && (
          <div className="care-card overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b"><tr><th className="p-3">Name</th><th className="p-3">Email / Phone</th><th className="p-3">Activity</th><th className="p-3">Joined</th></tr></thead>
              <tbody className="divide-y">
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 font-bold">{c.fullName}</td>
                    <td className="p-3">{c.email} {c.phone ? `· ${c.phone}` : ''}</td>
                    <td className="p-3">{c._count?.appointments} appts · {c._count?.labBookings} labs · {c._count?.rides} rides</td>
                    <td className="p-3">{new Date(c.createdAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'Hospital Approvals' && (
          <div className="space-y-3">
            {apps.map((a) => (
              <div key={a.id} className="care-card p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-bold text-sm">{a.hospitalName} ({a.status})</p>
                  <p className="text-slate-600">{a.address}, {a.city}, {a.state} {a.postalCode} · Reg: {a.registrationNumber}</p>
                  <p className="text-slate-500">{a.email} · {a.phone}</p>
                </div>
                {a.status === 'PENDING' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const pw = window.prompt('Set initial Hospital Partner password (min 10 chars, optional):') || undefined;
                        await careApi(`/api/admin/healthcare/hospital-applications/${a.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'APPROVED', partnerPassword: pw }),
                        });
                        setMsg(`Approved ${a.hospitalName}`);
                        careApi('/api/admin/healthcare/hospital-applications').then(setApps);
                      }}
                      className="care-btn-primary text-xs py-1.5 px-3"
                    >
                      Approve &amp; Activate
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await careApi(`/api/admin/healthcare/hospital-applications/${a.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'REJECTED' }),
                        });
                        setMsg(`Rejected ${a.hospitalName}`);
                        careApi('/api/admin/healthcare/hospital-applications').then(setApps);
                      }}
                      className="care-btn-secondary text-xs py-1.5 px-3 text-red-700"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))}
            {!apps.length && <div className="care-card p-6 text-xs text-slate-500">No pending hospital applications.</div>}
          </div>
        )}

        {tab === 'Hospitals' && (
          <AdminHospitalsSection
            hospitals={hospitals}
            onChanged={() => {
              setMsg('Hospital saved.');
              careApi('/api/admin/healthcare/hospitals').then(setHospitals);
            }}
          />
        )}

        {tab === 'Doctors' && (
          <AdminDoctorsSection
            doctors={doctors}
            hospitals={hospitals}
            onChanged={() => {
              setMsg('Doctor saved.');
              careApi('/api/admin/healthcare/doctors').then(setDoctors);
            }}
          />
        )}

        {tab === 'Specialties & Diseases' && (
          <AdminCatalogSection
            specialties={specialties}
            diseases={diseases}
            onChanged={() => {
              setMsg('Catalog updated.');
              careApi('/api/admin/healthcare/specialties').then(setSpecialties);
              careApi('/api/admin/healthcare/diseases').then(setDiseases);
            }}
          />
        )}

        {tab === 'Appointments' && (
          <div className="space-y-3">
            {appointments.map((a) => (
              <div key={a.id} className="care-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold">{a.bookingCode} · {a.customer?.fullName} → {a.doctor?.fullName} ({a.hospital?.name})</p>
                  <p className="text-slate-500">{new Date(a.scheduledAt).toLocaleString()} · {a.priority} · ₹{a.totalAmount} · {a.status}</p>
                </div>
                <select
                  className="care-input w-auto text-xs"
                  value={a.status}
                  onChange={async (e) => {
                    await careApi(`/api/admin/healthcare/appointments/${a.id}/status`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: e.target.value }),
                    });
                    setMsg(`Updated ${a.bookingCode}`);
                    careApi('/api/admin/healthcare/appointments').then(setAppointments);
                  }}
                >
                  {['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'REFUND_PENDING', 'REFUNDED'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {tab === 'Booking Priorities' && (
          <div className="care-card p-5 space-y-3">
            <p className="text-xs text-slate-600">Configure LOW (Regular), MEDIUM (Priority), and HIGH (VIP) scheduling fees. Emergency access never requires priority fees.</p>
            {(['LOW', 'MEDIUM', 'HIGH'] as const).map((tier) => {
              const row = pricing.find((p) => p.priority === tier) || { priority: tier, fee: 0, enabled: true };
              return (
                <PriorityEditor
                  key={tier}
                  row={row}
                  onSave={async (fee, enabled) => {
                    await careApi(`/api/admin/healthcare/pricing/${tier}`, { method: 'PUT', body: JSON.stringify({ fee, enabled }) });
                    setMsg(`${tier} pricing updated.`);
                    careApi('/api/admin/healthcare/pricing').then(setPricing);
                  }}
                />
              );
            })}
          </div>
        )}

        {tab === 'Labs & Reports' && (
          <AdminLabsSection
            labs={labs}
            bookings={labBookings}
            onChanged={() => {
              setMsg('Lab updated.');
              careApi('/api/admin/healthcare/labs').then(setLabs);
            }}
          />
        )}

        {tab === 'Rides & Drivers' && (
          <AdminRidesSection
            drivers={drivers}
            rides={rides}
            onChanged={() => {
              setMsg('Drivers & rides updated.');
              careApi('/api/admin/healthcare/drivers').then(setDrivers);
              careApi('/api/admin/healthcare/rides').then(setRides);
            }}
          />
        )}

        {tab === 'Pharmacy & Medicines' && (
          <AdminPharmacySection
            pharmacies={pharmacies}
            orders={medOrders}
            onChanged={() => {
              setMsg('Pharmacy updated.');
              careApi('/api/admin/healthcare/pharmacies').then(setPharmacies);
            }}
          />
        )}

        {tab === 'Payments & Refunds' && (
          <div className="space-y-6">
            <div className="care-card p-5 space-y-3">
              <h2 className="font-bold text-base">Refund Requests</h2>
              {refunds.map((r) => (
                <div key={r.id} className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <p className="font-bold">{r.customer?.fullName} · ₹{r.amount} ({r.status})</p>
                    <p className="text-slate-500">Reason: {r.reason}</p>
                  </div>
                  {r.status === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await careApi(`/api/admin/healthcare/refunds/${r.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'PROCESSED' }) });
                          setMsg('Refund processed.');
                          careApi('/api/admin/healthcare/refunds').then(setRefunds);
                        }}
                        className="care-btn-primary text-xs py-1 px-3"
                      >
                        Mark Processed
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await careApi(`/api/admin/healthcare/refunds/${r.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'REJECTED' }) });
                          setMsg('Refund rejected.');
                          careApi('/api/admin/healthcare/refunds').then(setRefunds);
                        }}
                        className="care-btn-secondary text-xs py-1 px-3 text-red-700"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {!refunds.length && <p className="text-xs text-slate-500">No refund requests.</p>}
            </div>

            <div className="care-card p-5 space-y-2">
              <h2 className="font-bold text-base">Payment Transactions</h2>
              {payments.map((p) => (
                <div key={p.id} className="py-2 border-b text-xs flex justify-between">
                  <span><strong>{p.receiptNumber}</strong> · {p.entityType} · {p.customer?.fullName} ({p.gateway})</span>
                  <span className="font-bold">₹{p.amount} · {p.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'Emergencies' && (
          <div className="space-y-3">
            {emergencies.map((e) => (
              <div key={e.id} className="care-card p-4 border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-red-700">{e.status} · {e.customerName || e.customer?.fullName || 'Anonymous SOS'}</p>
                  <p className="text-slate-600">Phone: {e.contactPhone || '—'} · Location: {e.addressText || `${e.latitude ?? ''}, ${e.longitude ?? ''}`}</p>
                </div>
                <div className="flex gap-2">
                  {(['ACKNOWLEDGED', 'RESOLVED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={async () => {
                        await careApi(`/api/admin/healthcare/emergencies/${e.id}`, { method: 'PATCH', body: JSON.stringify({ status: st }) });
                        setMsg(`Emergency ${st}`);
                        careApi('/api/admin/healthcare/emergencies').then(setEmergencies);
                      }}
                      className="care-btn-secondary text-xs py-1 px-2.5"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'Support & Chat' && (
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="care-card p-5 space-y-3">
              <h2 className="font-bold text-base">Support Tickets</h2>
              {tickets.map((t) => (
                <div key={t.id} className="p-3 rounded-xl border text-xs space-y-2">
                  <div className="flex justify-between font-bold"><span>{t.ticketCode} · {t.subject}</span><span>{t.status}</span></div>
                  <p className="text-slate-600">{t.message}</p>
                  <button
                    type="button"
                    onClick={async () => {
                      const reply = window.prompt('Reply to customer:');
                      if (!reply) return;
                      await careApi(`/api/admin/healthcare/tickets/${t.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Resolved', adminReply: reply }) });
                      setMsg('Reply sent.');
                      careApi('/api/admin/healthcare/tickets').then(setTickets);
                    }}
                    className="care-btn-primary text-xs py-1 px-2.5"
                  >
                    Reply &amp; Resolve
                  </button>
                </div>
              ))}
            </div>
            <div className="care-card p-5 space-y-3">
              <h2 className="font-bold text-base">Active Chat Conversations</h2>
              {chats.map((c) => (
                <div key={c.id} className="p-3 rounded-xl border text-xs">
                  <p className="font-bold">{c.subject} ({c.type})</p>
                  <p className="text-slate-500">Customer: {c.customer?.fullName} {c.doctor ? `· Doctor: ${c.doctor.fullName}` : ''}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'Notifications' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const res = await careApi<{ sentCount: number }>('/api/admin/healthcare/notifications/broadcast', {
                method: 'POST',
                body: JSON.stringify({ title: fd.get('title'), body: fd.get('body') }),
              });
              setMsg(`Notification broadcast to ${res.sentCount} customer(s).`);
              e.currentTarget.reset();
            }}
            className="care-card p-6 max-w-xl space-y-3"
          >
            <h2 className="font-bold text-base">Broadcast Platform Notification</h2>
            <input name="title" required className="care-input" placeholder="Notification Title" />
            <textarea name="body" required rows={3} className="care-input" placeholder="Message body..." />
            <button type="submit" className="care-btn-primary text-xs">Send Notification</button>
          </form>
        )}

        {tab === 'Settings & Audit' && (
          <div className="space-y-6">
            {settings && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await careApi('/api/admin/healthcare/settings', { method: 'PUT', body: JSON.stringify(settings) });
                  setMsg('Website & platform settings saved.');
                }}
                className="care-card p-6 grid sm:grid-cols-2 gap-4 text-xs"
              >
                <h2 className="font-bold text-base sm:col-span-2">Website &amp; Customer Care Settings</h2>
                <label className="font-semibold">Support Phone<input className="care-input mt-1" value={settings.supportPhone || ''} onChange={(e) => setSettings({ ...settings, supportPhone: e.target.value })} /></label>
                <label className="font-semibold">WhatsApp Number<input className="care-input mt-1" value={settings.whatsappNumber || ''} onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })} /></label>
                <label className="font-semibold">Emergency Helpline<input className="care-input mt-1" value={settings.emergencyNumber || '112'} onChange={(e) => setSettings({ ...settings, emergencyNumber: e.target.value })} /></label>
                <label className="font-semibold">Default Commission (%)<input type="number" className="care-input mt-1" value={settings.defaultCommissionPct} onChange={(e) => setSettings({ ...settings, defaultCommissionPct: Number(e.target.value) })} /></label>
                <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={settings.cashOnRideEnabled} onChange={(e) => setSettings({ ...settings, cashOnRideEnabled: e.target.checked })} /> Allow Cash on Rides</label>
                <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={settings.cashOnMedicineEnabled} onChange={(e) => setSettings({ ...settings, cashOnMedicineEnabled: e.target.checked })} /> Allow Cash on Medicine</label>
                <div className="sm:col-span-2"><button type="submit" className="care-btn-primary text-xs">Save Platform Settings</button></div>
              </form>
            )}

            {rolesData && (
              <div className="care-card p-5 space-y-2 text-xs">
                <h2 className="font-bold text-base">Admin Roles &amp; Permissions</h2>
                {rolesData.roles?.map((r: any) => (
                  <div key={r.id} className="p-2.5 border rounded-lg">
                    <span className="font-bold">{r.name}</span> — {r.description} ({r.permissions?.length || 0} permissions)
                  </div>
                ))}
              </div>
            )}

            <div className="care-card p-5 space-y-2 text-xs">
              <h2 className="font-bold text-base">Recent Audit Logs</h2>
              {auditLogs.slice(0, 20).map((l) => (
                <div key={l.id} className="py-1.5 border-b flex justify-between">
                  <span><strong>{l.action}</strong> ({l.entityType}) by {l.actorRole}</span>
                  <span className="text-slate-400">{new Date(l.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function PriorityEditor({ row, onSave }: { row: any; onSave: (fee: number, enabled: boolean) => void }) {
  const [fee, setFee] = useState(row.fee || 0);
  const [enabled, setEnabled] = useState(row.enabled ?? true);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(Number(fee), enabled);
      }}
      className="flex flex-wrap items-center justify-between gap-3 p-3 border rounded-xl text-xs"
    >
      <span className="font-bold">{row.priority} Priority</span>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-1.5">Fee ₹ <input type="number" min={0} className="care-input w-24 py-1" value={fee} onChange={(e) => setFee(Number(e.target.value))} /></label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Enabled</label>
        <button type="submit" className="care-btn-primary text-xs py-1.5 px-3">Save</button>
      </div>
    </form>
  );
}

function AdminHospitalsSection({ hospitals, onChanged }: { hospitals: any[]; onChanged: () => void }) {
  const [f, setF] = useState({ name: '', email: '', partnerPassword: '', address: '', city: '', state: '', postalCode: '', phone: '', specialties: '', facilities: '', emergencyCapable: true, approveNow: true });
  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-2.5">
        {hospitals.map((h) => (
          <div key={h.id} className="care-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-bold text-sm">{h.name}</p>
              <p className="text-slate-500">{h.address}, {h.city}, {h.state} · {h._count?.doctors || 0} doctors</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await careApi(`/api/admin/healthcare/hospitals/${h.id}/status`, { method: 'PATCH', body: JSON.stringify({ isApproved: !h.isApproved, isActive: !h.isApproved }) });
                onChanged();
              }}
              className="care-btn-secondary text-xs py-1 px-3"
            >
              {h.isApproved && h.isActive ? 'Suspend' : 'Approve & Activate'}
            </button>
          </div>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await careApi('/api/admin/healthcare/hospitals', {
            method: 'POST',
            body: JSON.stringify({
              ...f,
              email: f.email || undefined,
              partnerPassword: f.partnerPassword || undefined,
              specialties: f.specialties.split(',').map((s) => s.trim()).filter(Boolean),
              facilities: f.facilities.split(',').map((s) => s.trim()).filter(Boolean),
            }),
          });
          setF({ name: '', email: '', partnerPassword: '', address: '', city: '', state: '', postalCode: '', phone: '', specialties: '', facilities: '', emergencyCapable: true, approveNow: true });
          onChanged();
        }}
        className="lg:col-span-5 care-card p-5 space-y-2.5 text-xs"
      >
        <h2 className="font-bold text-base flex items-center gap-1.5"><Plus className="w-4 h-4" /> Add Hospital</h2>
        <input required className="care-input" placeholder="Hospital Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="care-input" placeholder="Partner Login Email (optional)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input type="password" className="care-input" placeholder="Partner Password (min 10 chars)" value={f.partnerPassword} onChange={(e) => setF({ ...f, partnerPassword: e.target.value })} />
        <input required className="care-input" placeholder="Address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <div className="grid grid-cols-3 gap-2">
          <input required className="care-input" placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
          <input required className="care-input" placeholder="State" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} />
          <input required className="care-input" placeholder="PIN" value={f.postalCode} onChange={(e) => setF({ ...f, postalCode: e.target.value })} />
        </div>
        <input className="care-input" placeholder="Specialties (Cardiology, Pediatrics...)" value={f.specialties} onChange={(e) => setF({ ...f, specialties: e.target.value })} />
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.emergencyCapable} onChange={(e) => setF({ ...f, emergencyCapable: e.target.checked })} /> Emergency Capable</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.approveNow} onChange={(e) => setF({ ...f, approveNow: e.target.checked })} /> Approve &amp; Activate Immediately</label>
        <button type="submit" className="care-btn-primary w-full text-xs">Save Hospital</button>
      </form>
    </div>
  );
}

function AdminDoctorsSection({ doctors, hospitals, onChanged }: { doctors: any[]; hospitals: any[]; onChanged: () => void }) {
  const [f, setF] = useState({ hospitalId: '', fullName: '', email: '', partnerPassword: '', qualification: '', specialty: '', experienceYears: 5, consultationFee: 500, verifyNow: true });
  const activeHospitals = hospitals.filter((h) => h.isApproved && h.isActive);
  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-2.5">
        {doctors.map((d) => (
          <div key={d.id} className="care-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-bold text-sm">{d.fullName} · {d.specialty}</p>
              <p className="text-slate-500">{d.qualification} · {d.hospital?.name} · ₹{d.consultationFee}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await careApi(`/api/admin/healthcare/doctors/${d.id}/status`, { method: 'PATCH', body: JSON.stringify({ isVerified: !d.isVerified, isActive: !d.isVerified }) });
                onChanged();
              }}
              className="care-btn-secondary text-xs py-1 px-3"
            >
              {d.isVerified && d.isActive ? 'Suspend' : 'Verify & Activate'}
            </button>
          </div>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await careApi('/api/admin/healthcare/doctors', {
            method: 'POST',
            body: JSON.stringify({
              ...f,
              email: f.email || undefined,
              partnerPassword: f.partnerPassword || undefined,
              availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
            }),
          });
          setF({ hospitalId: '', fullName: '', email: '', partnerPassword: '', qualification: '', specialty: '', experienceYears: 5, consultationFee: 500, verifyNow: true });
          onChanged();
        }}
        className="lg:col-span-5 care-card p-5 space-y-2.5 text-xs"
      >
        <h2 className="font-bold text-base flex items-center gap-1.5"><Plus className="w-4 h-4" /> Add &amp; Verify Doctor</h2>
        <select required className="care-input" value={f.hospitalId} onChange={(e) => setF({ ...f, hospitalId: e.target.value })}>
          <option value="">Select Approved Hospital</option>
          {activeHospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
        <input required className="care-input" placeholder="Doctor Name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
        <input className="care-input" placeholder="Doctor Portal Email (optional)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input type="password" className="care-input" placeholder="Doctor Password (min 10 chars)" value={f.partnerPassword} onChange={(e) => setF({ ...f, partnerPassword: e.target.value })} />
        <input required className="care-input" placeholder="Qualification" value={f.qualification} onChange={(e) => setF({ ...f, qualification: e.target.value })} />
        <input required className="care-input" placeholder="Specialty (e.g. Cardiology)" value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <input type="number" required min={0} className="care-input" placeholder="Years Exp" value={f.experienceYears} onChange={(e) => setF({ ...f, experienceYears: Number(e.target.value) })} />
          <input type="number" required min={0} className="care-input" placeholder="Fee ₹" value={f.consultationFee} onChange={(e) => setF({ ...f, consultationFee: Number(e.target.value) })} />
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.verifyNow} onChange={(e) => setF({ ...f, verifyNow: e.target.checked })} /> Verify &amp; Activate Immediately</label>
        <button type="submit" className="care-btn-primary w-full text-xs">Save Doctor</button>
      </form>
    </div>
  );
}

function AdminCatalogSection({ specialties, diseases, onChanged }: { specialties: any[]; diseases: any[]; onChanged: () => void }) {
  const [specName, setSpecName] = useState('');
  const [disName, setDisName] = useState('');
  const [specId, setSpecId] = useState('');
  return (
    <div className="grid lg:grid-cols-2 gap-6 text-xs">
      <div className="care-card p-5 space-y-3">
        <h2 className="font-bold text-base">Specialties</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await careApi('/api/admin/healthcare/specialties', { method: 'POST', body: JSON.stringify({ name: specName }) });
            setSpecName('');
            onChanged();
          }}
          className="flex gap-2"
        >
          <input required className="care-input" placeholder="New Specialty Name" value={specName} onChange={(e) => setSpecName(e.target.value)} />
          <button type="submit" className="care-btn-primary text-xs">Add</button>
        </form>
        {specialties.map((s) => (
          <div key={s.id} className="flex justify-between py-1.5 border-b"><span>{s.name}</span><span className="text-slate-400">{s._count?.diseases || 0} diseases</span></div>
        ))}
      </div>
      <div className="care-card p-5 space-y-3">
        <h2 className="font-bold text-base">Disease Categories</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await careApi('/api/admin/healthcare/diseases', { method: 'POST', body: JSON.stringify({ name: disName, specialtyId: specId || null }) });
            setDisName('');
            onChanged();
          }}
          className="flex gap-2"
        >
          <input required className="care-input" placeholder="Disease / Symptom" value={disName} onChange={(e) => setDisName(e.target.value)} />
          <select className="care-input w-40" value={specId} onChange={(e) => setSpecId(e.target.value)}>
            <option value="">Specialty</option>
            {specialties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <button type="submit" className="care-btn-primary text-xs">Add</button>
        </form>
        {diseases.map((d) => (
          <div key={d.id} className="flex justify-between py-1.5 border-b"><span>{d.name}</span><span className="text-slate-500">{d.specialty?.name || 'General'}</span></div>
        ))}
      </div>
    </div>
  );
}

function AdminLabsSection({ labs, bookings, onChanged }: { labs: any[]; bookings: any[]; onChanged: () => void }) {
  const [f, setF] = useState({ name: '', email: '', partnerPassword: '', address: '', city: '', state: '', postalCode: '', homeCollectionFee: 150 });
  return (
    <div className="grid lg:grid-cols-12 gap-6 text-xs">
      <div className="lg:col-span-7 space-y-3">
        {labs.map((l) => (
          <div key={l.id} className="care-card p-4 flex justify-between items-center">
            <div><p className="font-bold text-sm">{l.name}</p><p className="text-slate-500">{l.city} · {l._count?.tests || 0} tests · {l._count?.bookings || 0} bookings</p></div>
            <button type="button" onClick={async () => { await careApi(`/api/admin/healthcare/labs/${l.id}/status`, { method: 'PATCH', body: JSON.stringify({ isApproved: !l.isApproved, isActive: !l.isApproved }) }); onChanged(); }} className="care-btn-secondary text-xs py-1 px-3">
              {l.isApproved ? 'Suspend' : 'Approve'}
            </button>
          </div>
        ))}
        <div className="care-card p-4 space-y-2">
          <h3 className="font-bold text-sm">Recent Lab Bookings</h3>
          {bookings.map((b) => <div key={b.id} className="py-1.5 border-b">{b.bookingCode} · {b.customer?.fullName} · {b.sampleStatus}</div>)}
        </div>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await careApi('/api/admin/healthcare/labs', { method: 'POST', body: JSON.stringify({ ...f, email: f.email || undefined, partnerPassword: f.partnerPassword || undefined }) });
          setF({ name: '', email: '', partnerPassword: '', address: '', city: '', state: '', postalCode: '', homeCollectionFee: 150 });
          onChanged();
        }}
        className="lg:col-span-5 care-card p-5 space-y-2.5"
      >
        <h2 className="font-bold text-base">Add Laboratory Partner</h2>
        <input required className="care-input" placeholder="Lab Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="care-input" placeholder="Lab Portal Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input type="password" className="care-input" placeholder="Password (min 10 chars)" value={f.partnerPassword} onChange={(e) => setF({ ...f, partnerPassword: e.target.value })} />
        <input required className="care-input" placeholder="Address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <div className="grid grid-cols-3 gap-2">
          <input required className="care-input" placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
          <input required className="care-input" placeholder="State" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} />
          <input required className="care-input" placeholder="PIN" value={f.postalCode} onChange={(e) => setF({ ...f, postalCode: e.target.value })} />
        </div>
        <button type="submit" className="care-btn-primary w-full text-xs">Save Laboratory</button>
      </form>
    </div>
  );
}

function AdminRidesSection({ drivers, rides, onChanged }: { drivers: any[]; rides: any[]; onChanged: () => void }) {
  const [f, setF] = useState({ fullName: '', phone: '', licenseNumber: '', vehicleCategory: 'Standard Cab', makeModel: '', plateNumber: '', baseFare: 80, perKmRate: 18 });
  return (
    <div className="grid lg:grid-cols-12 gap-6 text-xs">
      <div className="lg:col-span-7 space-y-3">
        {drivers.map((d) => (
          <div key={d.id} className="care-card p-4 flex justify-between items-center">
            <div><p className="font-bold text-sm">{d.fullName} ({d.phone})</p><p className="text-slate-500">{d.vehicles?.[0]?.category} · {d.vehicles?.[0]?.plateNumber}</p></div>
            <button type="button" onClick={async () => { await careApi(`/api/admin/healthcare/drivers/${d.id}/status`, { method: 'PATCH', body: JSON.stringify({ isApproved: !d.isApproved, isActive: !d.isApproved }) }); onChanged(); }} className="care-btn-secondary text-xs py-1 px-3">
              {d.isApproved ? 'Suspend' : 'Approve'}
            </button>
          </div>
        ))}
        <div className="care-card p-4 space-y-2">
          <h3 className="font-bold text-sm">Ride Bookings</h3>
          {rides.map((r) => <div key={r.id} className="py-1.5 border-b">{r.bookingCode} · {r.pickup} → {r.destination} ({r.status})</div>)}
        </div>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await careApi('/api/admin/healthcare/drivers', { method: 'POST', body: JSON.stringify(f) });
          setF({ fullName: '', phone: '', licenseNumber: '', vehicleCategory: 'Standard Cab', makeModel: '', plateNumber: '', baseFare: 80, perKmRate: 18 });
          onChanged();
        }}
        className="lg:col-span-5 care-card p-5 space-y-2.5"
      >
        <h2 className="font-bold text-base">Add Driver &amp; Vehicle</h2>
        <input required className="care-input" placeholder="Driver Name" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
        <input required className="care-input" placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        <input required className="care-input" placeholder="License Number" value={f.licenseNumber} onChange={(e) => setF({ ...f, licenseNumber: e.target.value })} />
        <input required className="care-input" placeholder="Vehicle Make & Model" value={f.makeModel} onChange={(e) => setF({ ...f, makeModel: e.target.value })} />
        <input required className="care-input" placeholder="Plate Number" value={f.plateNumber} onChange={(e) => setF({ ...f, plateNumber: e.target.value })} />
        <button type="submit" className="care-btn-primary w-full text-xs">Save Driver</button>
      </form>
    </div>
  );
}

function AdminPharmacySection({ pharmacies, orders, onChanged }: { pharmacies: any[]; orders: any[]; onChanged: () => void }) {
  const [f, setF] = useState({ name: '', email: '', partnerPassword: '', address: '', city: '', state: '', postalCode: '' });
  return (
    <div className="grid lg:grid-cols-12 gap-6 text-xs">
      <div className="lg:col-span-7 space-y-3">
        {pharmacies.map((p) => (
          <div key={p.id} className="care-card p-4 flex justify-between items-center">
            <div><p className="font-bold text-sm">{p.name}</p><p className="text-slate-500">{p.city} · {p._count?.medicines || 0} medicines · {p._count?.orders || 0} orders</p></div>
            <button type="button" onClick={async () => { await careApi(`/api/admin/healthcare/pharmacies/${p.id}/status`, { method: 'PATCH', body: JSON.stringify({ isApproved: !p.isApproved, isActive: !p.isApproved }) }); onChanged(); }} className="care-btn-secondary text-xs py-1 px-3">
              {p.isApproved ? 'Suspend' : 'Approve'}
            </button>
          </div>
        ))}
        <div className="care-card p-4 space-y-2">
          <h3 className="font-bold text-sm">Medicine Orders</h3>
          {orders.map((o) => <div key={o.id} className="py-1.5 border-b">{o.orderCode} · {o.customer?.fullName} · ₹{o.totalAmount} ({o.status})</div>)}
        </div>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await careApi('/api/admin/healthcare/pharmacies', { method: 'POST', body: JSON.stringify({ ...f, email: f.email || undefined, partnerPassword: f.partnerPassword || undefined }) });
          setF({ name: '', email: '', partnerPassword: '', address: '', city: '', state: '', postalCode: '' });
          onChanged();
        }}
        className="lg:col-span-5 care-card p-5 space-y-2.5"
      >
        <h2 className="font-bold text-base">Add Pharmacy Partner</h2>
        <input required className="care-input" placeholder="Pharmacy Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="care-input" placeholder="Portal Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <input type="password" className="care-input" placeholder="Password (min 10 chars)" value={f.partnerPassword} onChange={(e) => setF({ ...f, partnerPassword: e.target.value })} />
        <input required className="care-input" placeholder="Address" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <div className="grid grid-cols-3 gap-2">
          <input required className="care-input" placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} />
          <input required className="care-input" placeholder="State" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} />
          <input required className="care-input" placeholder="PIN" value={f.postalCode} onChange={(e) => setF({ ...f, postalCode: e.target.value })} />
        </div>
        <button type="submit" className="care-btn-primary w-full text-xs">Save Pharmacy</button>
      </form>
    </div>
  );
}
