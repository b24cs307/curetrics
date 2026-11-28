import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { careApi, getCareSocket, type PlatformConfig } from '../lib/careApi';

export interface CustomerUser {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  emailVerifiedAt?: string | null;
  phoneVerifiedAt?: string | null;
  consentMedicalHistory?: boolean;
  profile?: {
    profilePhotoUrl?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    bloodGroup?: string | null;
    emergencyContactName?: string | null;
    emergencyContactPhone?: string | null;
    emergencyContactRelation?: string | null;
    medicalHistorySummary?: string | null;
    allergies?: string | null;
    chronicConditions?: string | null;
  } | null;
}

export interface GeoLocationState {
  label: string;
  latitude?: number;
  longitude?: number;
}

interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface CareContextValue {
  user: CustomerUser | null;
  authLoading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  config: PlatformConfig | null;
  location: GeoLocationState;
  setLocation: (loc: GeoLocationState) => void;
  detectLocation: () => Promise<GeoLocationState | null>;
  unreadNotifications: number;
  refreshNotifications: () => Promise<void>;
  notify: (message: string, tone?: 'info' | 'success' | 'error') => void;
  sosOpen: boolean;
  setSosOpen: (open: boolean) => void;
}

const CareContext = createContext<CareContextValue | null>(null);

export function CareProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CustomerUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [config, setConfig] = useState<PlatformConfig | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [sosOpen, setSosOpen] = useState(false);
  const [location, setLocation] = useState<GeoLocationState>(() => {
    try {
      const saved = localStorage.getItem('curetrics_location');
      return saved ? JSON.parse(saved) : { label: '' };
    } catch {
      return { label: '' };
    }
  });

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const list = await careApi<Array<{ isRead: boolean }>>('/api/healthcare/notifications');
      setUnreadNotifications(list.filter((n) => !n.isRead).length);
    } catch {
      setUnreadNotifications(0);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const me = await careApi<CustomerUser>('/api/auth/me');
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
    careApi<PlatformConfig>('/api/healthcare/config').then(setConfig).catch(() => {});
  }, [refreshUser]);

  useEffect(() => {
    if (!user) {
      setUnreadNotifications(0);
      return;
    }
    refreshNotifications();
    const sock = getCareSocket();
    sock.emit('join:user', { role: 'CUSTOMER', id: user.id });
    const handler = (item: { title?: string }) => {
      setUnreadNotifications((c) => c + 1);
      if (item?.title) notify(item.title, 'info');
    };
    sock.on('notification', handler);
    return () => {
      sock.off('notification', handler);
    };
  }, [user, refreshNotifications, notify]);

  const logout = useCallback(async () => {
    await careApi('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setUnreadNotifications(0);
    notify('Signed out safely.', 'info');
  }, [notify]);

  const updateLocation = useCallback((loc: GeoLocationState) => {
    setLocation(loc);
    try {
      localStorage.setItem('curetrics_location', JSON.stringify(loc));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const detectLocation = useCallback(async (): Promise<GeoLocationState | null> => {
    if (!('geolocation' in navigator)) {
      notify('Browser geolocation is unavailable. Enter your city or PIN code manually.', 'error');
      return null;
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next: GeoLocationState = {
            label: `Current GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          };
          updateLocation(next);
          notify('Current GPS location detected.', 'success');
          resolve(next);
        },
        () => {
          notify('Location permission denied. You can enter your city, area, or PIN code manually.', 'info');
          resolve(null);
        },
        { timeout: 6000 },
      );
    });
  }, [notify, updateLocation]);

  return (
    <CareContext.Provider
      value={{
        user,
        authLoading,
        refreshUser,
        logout,
        config,
        location,
        setLocation: updateLocation,
        detectLocation,
        unreadNotifications,
        refreshNotifications,
        notify,
        sosOpen,
        setSosOpen,
      }}
    >
      {children}
      {/* Toast Stack */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full px-4 pointer-events-none no-print">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto rounded-xl px-4 py-3 text-sm font-medium shadow-xl border flex items-center justify-between gap-3 ${
              t.tone === 'error'
                ? 'bg-red-950 text-red-50 border-red-800'
                : t.tone === 'success'
                  ? 'bg-emerald-950 text-emerald-50 border-emerald-800'
                  : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-xs opacity-75 hover:opacity-100"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </CareContext.Provider>
  );
}

export function useCare() {
  const ctx = useContext(CareContext);
  if (!ctx) throw new Error('useCare must be used inside CareProvider');
  return ctx;
}
