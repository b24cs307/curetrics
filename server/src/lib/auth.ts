import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { effectiveJwtSecret, env } from './env.js';

export type AuthReq = Request & {
  adminId?: string;
  adminEmail?: string;
  customerId?: string;
  partnerUser?: {
    userId: string;
    role: 'HOSPITAL' | 'DOCTOR' | 'LABORATORY' | 'PHARMACY' | 'DRIVER';
    entityId: string;
    email: string;
  };
};

export function cookieOptions(maxAgeMs: number, sameSite: 'lax' | 'strict' = 'lax') {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite,
    maxAge: maxAgeMs,
  };
}

export function signAdminToken(adminId: string, email?: string) {
  return jwt.sign({ id: adminId, email, scope: 'ADMIN' }, effectiveJwtSecret, { expiresIn: '8h' });
}

export function signCustomerToken(customerId: string) {
  return jwt.sign({ id: customerId, role: 'CUSTOMER' }, effectiveJwtSecret, { expiresIn: '7d' });
}

export function signPartnerToken(payload: {
  userId: string;
  role: 'HOSPITAL' | 'DOCTOR' | 'LABORATORY' | 'PHARMACY' | 'DRIVER';
  entityId: string;
  email: string;
}) {
  return jwt.sign(payload, effectiveJwtSecret, { expiresIn: '12h' });
}

export function requireAdmin(req: AuthReq, res: Response, next: NextFunction) {
  const token = req.cookies?.ct_session;
  try {
    if (!token) throw new Error('missing');
    const payload = jwt.verify(token, effectiveJwtSecret) as { id: string; email?: string };
    req.adminId = payload.id;
    req.adminEmail = payload.email;
    next();
  } catch {
    res.status(401).json({ error: 'Administrator authentication required.' });
  }
}

export function requireCustomer(req: AuthReq, res: Response, next: NextFunction) {
  const token = req.cookies?.ct_patient;
  try {
    if (!token) throw new Error('missing');
    const payload = jwt.verify(token, effectiveJwtSecret) as { id: string; role: string };
    if (payload.role !== 'CUSTOMER') throw new Error('invalid_role');
    req.customerId = payload.id;
    next();
  } catch {
    res.status(401).json({ error: 'Sign in to continue.' });
  }
}

export function optionalCustomer(req: AuthReq, _res: Response, next: NextFunction) {
  const token = req.cookies?.ct_patient;
  if (token) {
    try {
      const payload = jwt.verify(token, effectiveJwtSecret) as { id: string; role: string };
      if (payload.role === 'CUSTOMER') req.customerId = payload.id;
    } catch {
      // Ignore expired/invalid optional cookie
    }
  }
  next();
}

export function requirePartner(...allowed: Array<'HOSPITAL' | 'DOCTOR' | 'LABORATORY' | 'PHARMACY' | 'DRIVER'>) {
  return (req: AuthReq, res: Response, next: NextFunction) => {
    const token = req.cookies?.ct_partner;
    try {
      if (!token) throw new Error('missing');
      const payload = jwt.verify(token, effectiveJwtSecret) as AuthReq['partnerUser'];
      if (!payload || !allowed.includes(payload.role) || !payload.entityId) {
        return res.status(403).json({ error: 'Insufficient partner permissions.' });
      }
      req.partnerUser = payload;
      next();
    } catch {
      res.status(401).json({ error: 'Partner sign in required.' });
    }
  };
}

export const wrap =
  (fn: (req: AuthReq, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req as AuthReq, res)).catch(next);
