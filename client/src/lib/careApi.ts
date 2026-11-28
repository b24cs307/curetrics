import { io, type Socket } from 'socket.io-client';

export async function careApi<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Request failed. Please try again.');
  }
  return data as T;
}

export async function careUpload<T = any>(url: string, formData: FormData): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Upload failed.');
  }
  return data as T;
}

let socket: Socket | null = null;
export function getCareSocket(): Socket {
  if (!socket) {
    socket = io({ withCredentials: true, transports: ['websocket', 'polling'] });
  }
  return socket;
}

export function loadRazorpayCheckout(): Promise<boolean> {
  return new Promise((resolve) => {
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface PlatformConfig {
  brandName: string;
  tagline: string;
  supportPhone: string;
  whatsappNumber: string;
  supportEmail: string;
  emergencyNumber: string;
  cashOnRideEnabled: boolean;
  cashOnMedicineEnabled: boolean;
  googleMapsClientKey: string;
  integrations: {
    googleMaps: boolean;
    razorpay: boolean;
    razorpayWebhook: boolean;
    smtp: boolean;
    smsOtp: boolean;
    firebasePush: boolean;
    cloudStorage: boolean;
  };
}
