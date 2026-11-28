import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, HeartPulse, KeyRound, Mail, MapPin, Phone, Plus, ShieldCheck, Trash2, Upload, UserRound } from 'lucide-react';
import { useCare } from '../../context/CareContext';
import { careApi, careUpload } from '../../lib/careApi';

export function CustomerLoginPage() {
  const { refreshUser, notify } = useCare();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await careApi('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      await refreshUser();
      notify('Signed in to CureTrics Healthcare.', 'success');
      navigate('/care/dashboard');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="care-card p-7 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
            <HeartPulse className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-bold tracking-widest text-sky-600 uppercase">Customer Sign In</span>
            <h1 className="text-xl font-extrabold text-slate-900">Welcome back</h1>
          </div>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block text-xs font-semibold text-slate-700">
            Email Address
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="care-input mt-1" placeholder="you@example.com" />
          </label>
          <label className="block text-xs font-semibold text-slate-700">
            Password
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="care-input mt-1" />
          </label>
          {error && <p className="text-xs font-medium text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="care-btn-primary w-full py-2.5">
            {busy ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
          <Link to="/care/forgot-password" className="text-sky-700 font-semibold hover:underline">Forgot password?</Link>
          <Link to="/care/register" className="text-sky-700 font-semibold hover:underline">Create account →</Link>
        </div>
      </div>
    </div>
  );
}

export function CustomerRegisterPage() {
  const { refreshUser, notify } = useCare();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await careApi('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, phone: phone || undefined, password, consentMedicalHistory: consent }),
      });
      await refreshUser();
      notify('Account created! Verify your email or phone in your profile.', 'success');
      navigate('/care/profile');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-12">
      <div className="care-card p-7 space-y-5">
        <div>
          <span className="text-[10px] font-bold tracking-widest text-sky-600 uppercase">Create Customer Account</span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">Join CureTrics Healthcare</h1>
          <p className="text-xs text-slate-500 mt-1">Book verified hospitals, lab tests, hospital rides, and manage medical records securely.</p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block text-xs font-semibold text-slate-700">
            Full Name
            <input required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} className="care-input mt-1" />
          </label>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-slate-700">
              Email Address
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="care-input mt-1" />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Mobile Number (for OTP)
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="care-input mt-1" placeholder="+91 9876543210" />
            </label>
          </div>
          <label className="block text-xs font-semibold text-slate-700">
            Password (minimum 10 characters)
            <input type="password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} className="care-input mt-1" />
          </label>
          <label className="flex items-start gap-2 text-xs text-slate-600 bg-sky-50/70 p-3 rounded-xl border border-sky-100">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />
            <span>I consent to storing my optional medical history &amp; allergies to share with authorized doctors during appointments.</span>
          </label>
          {error && <p className="text-xs font-medium text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="care-btn-primary w-full py-2.5">
            {busy ? 'Creating account...' : 'Create CureTrics Account'}
          </button>
        </form>

        <p className="text-xs text-center text-slate-500 pt-2 border-t border-slate-100">
          Already registered? <Link to="/care/login" className="text-sky-700 font-semibold hover:underline">Sign in</Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { notify } = useCare();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function requestReset(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await careApi<{ message: string; devOtp?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      if (res.devOtp) setDevOtp(res.devOtp);
      notify(res.message, 'info');
      setStep('reset');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await careApi('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code, newPassword }),
      });
      notify('Password reset successful. Please sign in.', 'success');
      navigate('/care/login');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="care-card p-7 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-sky-600" />
          <h1 className="text-xl font-extrabold">{step === 'request' ? 'Forgot Password' : 'Reset Password'}</h1>
        </div>
        {step === 'request' ? (
          <form onSubmit={requestReset} className="space-y-4">
            <label className="block text-xs font-semibold text-slate-700">
              Registered Email
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="care-input mt-1" />
            </label>
            <button type="submit" disabled={busy} className="care-btn-primary w-full">
              {busy ? 'Sending...' : 'Send Reset Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={resetPassword} className="space-y-4">
            {devOtp && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Development OTP (no SMTP server configured): <strong>{devOtp}</strong>
              </div>
            )}
            <label className="block text-xs font-semibold text-slate-700">
              6-Digit Reset Code
              <input required minLength={6} maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} className="care-input mt-1" />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              New Password (10+ characters)
              <input type="password" required minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="care-input mt-1" />
            </label>
            <button type="submit" disabled={busy} className="care-btn-primary w-full">
              {busy ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { user, refreshUser, notify } = useCare();
  const [form, setForm] = useState<any>({});
  const [otpTarget, setOtpTarget] = useState<{ channel: 'EMAIL' | 'PHONE'; purpose: 'VERIFY_EMAIL' | 'VERIFY_PHONE'; target: string } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    careApi<any>('/api/customer/profile').then((p) => {
      setForm({
        fullName: p.fullName || '',
        phone: p.phone || '',
        dateOfBirth: p.profile?.dateOfBirth ? p.profile.dateOfBirth.slice(0, 10) : '',
        gender: p.profile?.gender || '',
        bloodGroup: p.profile?.bloodGroup || '',
        emergencyContactName: p.profile?.emergencyContactName || '',
        emergencyContactPhone: p.profile?.emergencyContactPhone || '',
        emergencyContactRelation: p.profile?.emergencyContactRelation || '',
        medicalHistorySummary: p.profile?.medicalHistorySummary || '',
        allergies: p.profile?.allergies || '',
        chronicConditions: p.profile?.chronicConditions || '',
        consentMedicalHistory: Boolean(p.consentMedicalHistory),
      });
    });
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Link to="/care/login" className="care-btn-primary">Sign in to view your profile</Link>
      </div>
    );
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await careApi('/api/customer/profile', { method: 'PUT', body: JSON.stringify(form) });
      await refreshUser();
      notify('Profile updated.', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handlePhoto(file?: File) {
    if (!file) return;
    const fd = new FormData();
    fd.append('photo', file);
    try {
      await careUpload('/api/customer/profile/photo', fd);
      await refreshUser();
      notify('Profile photo uploaded.', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function sendOtp(channel: 'EMAIL' | 'PHONE') {
    const target = channel === 'EMAIL' ? user!.email : form.phone;
    if (!target) {
      notify('Enter a phone number first and save your profile.', 'error');
      return;
    }
    const purpose = channel === 'EMAIL' ? 'VERIFY_EMAIL' : 'VERIFY_PHONE';
    try {
      const res = await careApi<{ message: string; devOtp?: string }>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ target, channel, purpose }),
      });
      setOtpTarget({ channel, purpose, target });
      setDevOtp(res.devOtp || '');
      notify(res.message, 'info');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function verifyOtp() {
    if (!otpTarget) return;
    try {
      await careApi('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ target: otpTarget.target, purpose: otpTarget.purpose, code: otpCode }),
      });
      await refreshUser();
      setOtpTarget(null);
      setOtpCode('');
      setDevOtp('');
      notify('Verification succeeded!', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="care-card p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-sky-100 text-sky-700 overflow-hidden flex items-center justify-center">
            {user.profile?.profilePhotoUrl ? (
              <img src={user.profile.profilePhotoUrl} alt={user.fullName} className="w-full h-full object-cover" />
            ) : (
              <UserRound className="w-8 h-8" />
            )}
          </div>
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">{user.fullName}</h1>
            <div className="flex flex-wrap gap-2 mt-1 text-xs">
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${user.emailVerifiedAt ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                <Mail className="w-3 h-3" /> {user.emailVerifiedAt ? 'Email Verified' : 'Email Unverified'}
              </span>
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${user.phoneVerifiedAt ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>
                <Phone className="w-3 h-3" /> {user.phoneVerifiedAt ? 'Phone Verified' : 'Phone Unverified'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="care-btn-secondary text-xs cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Photo
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhoto(e.target.files?.[0])} />
          </label>
          {!user.emailVerifiedAt && (
            <button type="button" onClick={() => sendOtp('EMAIL')} className="care-btn-secondary text-xs">Verify Email</button>
          )}
          {!user.phoneVerifiedAt && (
            <button type="button" onClick={() => sendOtp('PHONE')} className="care-btn-secondary text-xs">Verify Mobile OTP</button>
          )}
        </div>
      </div>

      {otpTarget && (
        <div className="care-card p-5 border-sky-300 bg-sky-50/60 space-y-3">
          <p className="text-sm font-bold text-slate-900">Enter 6-digit OTP sent to {otpTarget.target}</p>
          {devOtp && <p className="text-xs text-amber-800">Development OTP: <strong>{devOtp}</strong></p>}
          <div className="flex gap-2 max-w-sm">
            <input className="care-input" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} placeholder="123456" maxLength={6} />
            <button type="button" onClick={verifyOtp} className="care-btn-primary">Verify</button>
          </div>
        </div>
      )}

      <form onSubmit={saveProfile} className="care-card p-6 space-y-6">
        <div>
          <h2 className="text-base font-bold mb-3">Personal Details</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="text-xs font-semibold text-slate-700">
              Full Name
              <input className="care-input mt-1" value={form.fullName || ''} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Mobile Phone
              <input className="care-input mt-1" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Date of Birth
              <input type="date" className="care-input mt-1" value={form.dateOfBirth || ''} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Gender
              <select className="care-input mt-1" value={form.gender || ''} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="">Select</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Blood Group
              <select className="care-input mt-1" value={form.bloodGroup || ''} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
                <option value="">Select</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5">
          <h2 className="text-base font-bold mb-3">Emergency Contact Details</h2>
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="text-xs font-semibold text-slate-700">
              Contact Name
              <input className="care-input mt-1" value={form.emergencyContactName || ''} onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Contact Phone
              <input className="care-input mt-1" value={form.emergencyContactPhone || ''} onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })} />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Relationship
              <input className="care-input mt-1" value={form.emergencyContactRelation || ''} onChange={(e) => setForm({ ...form, emergencyContactRelation: e.target.value })} placeholder="Spouse, Parent..." />
            </label>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Medical History (Consent Required)</h2>
            <label className="flex items-center gap-2 text-xs font-semibold text-sky-800">
              <input
                type="checkbox"
                checked={Boolean(form.consentMedicalHistory)}
                onChange={(e) => setForm({ ...form, consentMedicalHistory: e.target.checked })}
              />
              Consent given
            </label>
          </div>
          {form.consentMedicalHistory ? (
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="text-xs font-semibold text-slate-700">
                Allergies
                <input className="care-input mt-1" value={form.allergies || ''} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="Penicillin, peanuts..." />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Chronic Conditions
                <input className="care-input mt-1" value={form.chronicConditions || ''} onChange={(e) => setForm({ ...form, chronicConditions: e.target.value })} placeholder="Hypertension, asthma..." />
              </label>
              <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
                Medical History Summary
                <textarea rows={3} className="care-input mt-1" value={form.medicalHistorySummary || ''} onChange={(e) => setForm({ ...form, medicalHistorySummary: e.target.value })} />
              </label>
            </div>
          ) : (
            <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl">
              Enable consent above to store allergies, chronic conditions, and medical summary for your authorized doctors.
            </p>
          )}
        </div>

        <button type="submit" disabled={busy} className="care-btn-primary">
          <CheckCircle2 className="w-4 h-4" />
          {busy ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}

export function AddressesPage() {
  const { user, notify, setLocation } = useCare();
  const [addresses, setAddresses] = useState<any[]>([]);
  const [label, setLabel] = useState('Home');
  const [line1, setLine1] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [isDefault, setIsDefault] = useState(true);

  async function load() {
    if (!user) return;
    setAddresses(await careApi<any[]>('/api/customer/addresses'));
  }

  useEffect(() => {
    load().catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Link to="/care/login" className="care-btn-primary">Sign in to manage addresses</Link>
      </div>
    );
  }

  async function addAddress(e: FormEvent) {
    e.preventDefault();
    try {
      await careApi('/api/customer/addresses', {
        method: 'POST',
        body: JSON.stringify({ label, line1, area, city, state, postalCode, isDefault }),
      });
      setLine1('');
      setArea('');
      setCity('');
      setState('');
      setPostalCode('');
      notify('Address saved.', 'success');
      load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  }

  async function remove(id: string) {
    await careApi(`/api/customer/addresses/${id}`, { method: 'DELETE' });
    notify('Address removed.', 'info');
    load();
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-widest text-sky-600">Saved Locations</span>
          <h1 className="text-2xl font-extrabold text-slate-900">My Addresses</h1>
        </div>
        <ShieldCheck className="w-6 h-6 text-sky-600" />
      </div>

      <form onSubmit={addAddress} className="care-card p-6 grid sm:grid-cols-3 gap-4">
        <label className="text-xs font-semibold text-slate-700">
          Label
          <select className="care-input mt-1" value={label} onChange={(e) => setLabel(e.target.value)}>
            <option value="Home">Home</option>
            <option value="Work">Work</option>
            <option value="Family">Family</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
          Street Address
          <input required className="care-input mt-1" value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="House no., street, apartment" />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          Area / Landmark
          <input className="care-input mt-1" value={area} onChange={(e) => setArea(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          City
          <input required className="care-input mt-1" value={city} onChange={(e) => setCity(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          State
          <input required className="care-input mt-1" value={state} onChange={(e) => setState(e.target.value)} />
        </label>
        <label className="text-xs font-semibold text-slate-700">
          PIN Code
          <input required className="care-input mt-1" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 self-end pb-2">
          <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
          Set as default location
        </label>
        <div className="sm:col-span-3">
          <button type="submit" className="care-btn-primary text-xs">
            <Plus className="w-4 h-4" /> Save Address
          </button>
        </div>
      </form>

      <div className="grid sm:grid-cols-2 gap-4">
        {addresses.map((a) => (
          <div key={a.id} className="care-card p-4 flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-600" />
                <span className="font-bold text-sm">{a.label}</span>
                {a.isDefault && <span className="text-[10px] bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-bold">Default</span>}
              </div>
              <p className="text-xs text-slate-600 mt-1">{a.line1}{a.area ? `, ${a.area}` : ''}</p>
              <p className="text-xs text-slate-500">{a.city}, {a.state} - {a.postalCode}</p>
              <button
                type="button"
                onClick={() => {
                  setLocation({ label: `${a.city} (${a.postalCode})`, latitude: a.latitude ?? undefined, longitude: a.longitude ?? undefined });
                  notify(`Active search location set to ${a.city}`, 'success');
                }}
                className="text-xs font-semibold text-sky-700 mt-2 hover:underline"
              >
                Use for hospital search
              </button>
            </div>
            <button type="button" onClick={() => remove(a.id)} className="p-2 text-slate-400 hover:text-red-600">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
