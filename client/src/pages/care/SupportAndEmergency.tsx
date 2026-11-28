import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, MessageCircle, PhoneCall, Send, ShieldCheck, Siren, Stethoscope } from 'lucide-react';
import { useCare } from '../../context/CareContext';
import { careApi, getCareSocket } from '../../lib/careApi';
import { CareEmpty } from '../../components/CareLayout';

export function DoctorChatPage() {
  const { user, notify } = useCare();
  const [conversations, setConversations] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [activeConv, setActiveConv] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      careApi<any[]>('/api/healthcare/chat/conversations'),
      careApi<any[]>('/api/healthcare/appointments'),
    ]).then(([convs, appts]) => {
      setConversations(convs);
      setAppointments(appts);
      if (convs[0]) setActiveConv(convs[0]);
    });
  }, [user]);

  useEffect(() => {
    if (!activeConv) return;
    careApi<any[]>(`/api/healthcare/chat/conversations/${activeConv.id}/messages`).then(setMessages);
    const sock = getCareSocket();
    sock.emit('join:conversation', activeConv.id);
    const handler = (msg: any) => {
      if (msg.conversationId === activeConv.id) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      }
    };
    sock.on('chat:message', handler);
    return () => {
      sock.off('chat:message', handler);
    };
  }, [activeConv?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!user) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><Link to="/care/login" className="care-btn-primary">Sign in to access private doctor chat</Link></div>;

  async function startDoctorChat(doctorId: string, appointmentId: string) {
    try {
      const conv = await careApi('/api/healthcare/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ type: 'DOCTOR_PATIENT', doctorId, appointmentId }),
      });
      setConversations((prev) => (prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]));
      setActiveConv(conv);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function sendMessage(e: FormEvent) {
    e.preventDefault();
    if (!activeConv || !text.trim()) return;
    const msg = await careApi(`/api/healthcare/chat/conversations/${activeConv.id}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: text.trim() }),
    });
    setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    setText('');
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Private Consultation Messaging</span>
        <h1 className="text-2xl font-extrabold text-slate-900">Doctor &amp; Care Chat</h1>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 care-card p-4 space-y-4">
          <h2 className="font-bold text-sm">Active Conversations</h2>
          <div className="space-y-2">
            {conversations.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveConv(c)}
                className={`w-full text-left p-3 rounded-xl border text-xs ${
                  activeConv?.id === c.id ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <p className="font-bold text-slate-900">{c.doctor?.fullName || c.subject}</p>
                <p className="text-slate-500 mt-0.5">{c.type === 'DOCTOR_PATIENT' ? 'Doctor Consultation' : 'Customer Care'}</p>
              </button>
            ))}
          </div>

          {appointments.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-bold text-slate-600">Start Chat from Appointment</p>
              {appointments.slice(0, 4).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => startDoctorChat(a.doctorId, a.id)}
                  className="w-full text-left p-2.5 rounded-lg border border-slate-200 hover:bg-sky-50 text-xs flex items-center gap-2"
                >
                  <Stethoscope className="w-4 h-4 text-sky-600" />
                  <span>{a.doctor?.fullName} ({a.bookingCode})</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 care-card flex flex-col h-[540px]">
          {activeConv ? (
            <>
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm">{activeConv.doctor?.fullName || activeConv.subject}</h3>
                  <p className="text-[11px] text-slate-500">Private end-to-end authorized participants only</p>
                </div>
                <span className="text-[11px] font-bold bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full">Socket.IO Live</span>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[78%] p-3 rounded-2xl text-xs ${
                      m.senderRole === 'CUSTOMER' ? 'ml-auto bg-sky-600 text-white' : 'bg-slate-100 text-slate-900'
                    }`}
                  >
                    <p className="font-bold opacity-80 mb-0.5">{m.senderName}</p>
                    <p>{m.message}</p>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              <form onSubmit={sendMessage} className="p-3 border-t border-slate-100 flex gap-2">
                <input className="care-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message..." />
                <button type="submit" className="care-btn-primary px-4"><Send className="w-4 h-4" /></button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-6">
              <CareEmpty icon={MessageCircle} title="Select a conversation" description="Choose an existing chat or start a consultation with a doctor you have booked." />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CustomerSupportPage() {
  const { user, config, notify } = useCare();
  const [tickets, setTickets] = useState<any[]>([]);
  const [category, setCategory] = useState('GENERAL');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  async function load() {
    if (!user) return;
    careApi<any[]>('/api/healthcare/tickets').then(setTickets).catch(() => {});
  }

  useEffect(() => {
    load();
  }, [user]);

  async function createTicket(e: FormEvent) {
    e.preventDefault();
    if (!user) {
      notify('Sign in to create a tracked support ticket.', 'info');
      return;
    }
    try {
      await careApi('/api/healthcare/tickets', {
        method: 'POST',
        body: JSON.stringify({ category, subject, message }),
      });
      setSubject('');
      setMessage('');
      notify('Support ticket submitted.', 'success');
      load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="care-card p-5 space-y-1">
          <span className="text-xs font-bold text-sky-600 uppercase">Customer Care Phone</span>
          <p className="text-base font-extrabold text-slate-900">
            {config?.supportPhone ? (
              <a href={`tel:${config.supportPhone}`} className="inline-flex items-center gap-1.5 text-sky-700"><PhoneCall className="w-4 h-4" /> {config.supportPhone}</a>
            ) : (
              'Not configured by admin yet'
            )}
          </p>
        </div>
        <div className="care-card p-5 space-y-1">
          <span className="text-xs font-bold text-emerald-700 uppercase">WhatsApp Support</span>
          <p className="text-base font-extrabold text-slate-900">
            {config?.whatsappNumber ? (
              <a href={`https://wa.me/${config.whatsappNumber.replace(/\D/g, '')}`} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline">
                Chat on WhatsApp ({config.whatsappNumber})
              </a>
            ) : (
              'Not configured by admin yet'
            )}
          </p>
        </div>
        <div className="care-card p-5 space-y-1">
          <span className="text-xs font-bold text-indigo-700 uppercase">Live Support Chat</span>
          <Link to="/care/chat" className="text-sm font-bold text-indigo-700 hover:underline inline-flex items-center gap-1">
            Open Live Chat <MessageCircle className="w-4 h-4" />
          </Link>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={createTicket} className="lg:col-span-5 care-card p-6 space-y-4">
          <h1 className="text-xl font-extrabold text-slate-900">Create Support Ticket</h1>
          <label className="block text-xs font-semibold text-slate-700">
            Complaint / Request Category
            <select className="care-input mt-1" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="BOOKING">Booking Complaint</option>
              <option value="PAYMENT">Payment Issue</option>
              <option value="REFUND">Refund Request</option>
              <option value="HOSPITAL">Hospital Complaint</option>
              <option value="LAB">Laboratory Complaint</option>
              <option value="RIDE">Ride Complaint</option>
              <option value="PHARMACY">Pharmacy / Medicine Issue</option>
              <option value="GENERAL">General Support</option>
            </select>
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Subject
            <input required minLength={3} className="care-input mt-1" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Details
            <textarea required minLength={10} rows={4} className="care-input mt-1" value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>
          <button type="submit" className="care-btn-primary w-full">Submit Ticket</button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          <h2 className="font-bold text-lg">My Support Tickets</h2>
          {user ? (
            tickets.length ? (
              tickets.map((t) => (
                <div key={t.id} className="care-card p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-sky-700">{t.ticketCode || t.id.slice(0, 8)} · {t.category}</span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100">{t.status}</span>
                  </div>
                  <h3 className="font-bold text-sm">{t.subject}</h3>
                  <p className="text-xs text-slate-600">{t.message}</p>
                  {t.adminReply && (
                    <div className="p-3 rounded-xl bg-sky-50 border border-sky-100 text-xs text-sky-900">
                      <strong>Admin Reply:</strong> {t.adminReply}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <CareEmpty icon={ShieldCheck} title="No support tickets yet" description="Submit a ticket if you need help with bookings, payments, or refunds." />
            )
          ) : (
            <CareEmpty title="Sign in to track support tickets" description="You can view ticket status and admin replies after signing in." action={<Link to="/care/login" className="care-btn-primary text-xs">Sign in</Link>} />
          )}
        </div>
      </div>
    </div>
  );
}

export function EmergencyPage() {
  const { setSosOpen } = useCare();
  useEffect(() => {
    setSosOpen(true);
  }, [setSosOpen]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
      <div className="w-16 h-16 rounded-2xl bg-red-100 text-red-600 mx-auto flex items-center justify-center">
        <Siren className="w-8 h-8" />
      </div>
      <h1 className="text-3xl font-extrabold text-slate-900">CureTrics Emergency SOS</h1>
      <p className="text-sm text-slate-600">Immediate access without appointment or payment. Call 112 for urgent medical emergencies in India.</p>
      <button type="button" onClick={() => setSosOpen(true)} className="care-btn-sos px-6 py-3">
        <Siren className="w-5 h-5" /> Open Emergency SOS Panel
      </button>
    </div>
  );
}

export function NotificationsPage() {
  const { user, refreshNotifications } = useCare();
  const [items, setItems] = useState<any[]>([]);

  async function load() {
    if (!user) return;
    setItems(await careApi<any[]>('/api/healthcare/notifications'));
    refreshNotifications();
  }

  useEffect(() => {
    load();
  }, [user]);

  if (!user) return <div className="max-w-xl mx-auto px-4 py-16 text-center"><Link to="/care/login" className="care-btn-primary">Sign in to view notifications</Link></div>;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-slate-900">Notifications</h1>
        <button
          type="button"
          onClick={async () => {
            await careApi('/api/healthcare/notifications/read-all', { method: 'PATCH' });
            load();
          }}
          className="care-btn-secondary text-xs"
        >
          <CheckCheck className="w-4 h-4" /> Mark all read
        </button>
      </div>
      {items.length ? (
        <div className="space-y-2.5">
          {items.map((n) => (
            <div key={n.id} className={`care-card p-4 flex items-start justify-between gap-4 ${n.isRead ? 'opacity-75' : 'border-sky-300 bg-sky-50/40'}`}>
              <div>
                <h2 className="font-bold text-sm">{n.title}</h2>
                <p className="text-xs text-slate-600 mt-0.5">{n.body}</p>
                <span className="text-[10px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</span>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={async () => {
                    await careApi(`/api/healthcare/notifications/${n.id}/read`, { method: 'PATCH' });
                    load();
                  }}
                  className="text-xs font-semibold text-sky-700"
                >
                  Mark read
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <CareEmpty icon={Bell} title="No notifications yet" description="Booking confirmations, lab reports, and medicine reminders appear here." />
      )}
    </div>
  );
}

export function AboutCarePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <span className="text-xs font-bold uppercase tracking-widest text-sky-600">About CureTrics Healthcare</span>
      <h1 className="text-3xl font-extrabold text-slate-900">Your Health. Our Priority.</h1>
      <p className="text-sm text-slate-600 leading-relaxed">
        CureTrics Healthcare connects patients with verified hospitals, credentialed doctors, diagnostic laboratories, medical transport drivers, and licensed pharmacy partners on one secure PostgreSQL-backed platform.
      </p>
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="care-card p-5"><h3 className="font-bold text-sm">Verified Network</h3><p className="text-xs text-slate-600 mt-1">Only hospitals, doctors, labs, and pharmacies approved by CureTrics administrators appear to patients.</p></div>
        <div className="care-card p-5"><h3 className="font-bold text-sm">Transparent Priority</h3><p className="text-xs text-slate-600 mt-1">LOW, MEDIUM, and HIGH tiers reflect booking assistance only—never medical urgency.</p></div>
        <div className="care-card p-5"><h3 className="font-bold text-sm">Safety First</h3><p className="text-xs text-slate-600 mt-1">Emergency SOS provides free immediate access to nearby emergency hospitals and India's 112 helpline.</p></div>
      </div>
    </div>
  );
}
