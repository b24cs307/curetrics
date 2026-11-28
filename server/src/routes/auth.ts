import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import multer from 'multer';
import path from 'node:path';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { env } from '../lib/env.js';
import {
  cookieOptions,
  requireCustomer,
  requirePartner,
  signCustomerToken,
  signPartnerToken,
  wrap,
} from '../lib/auth.js';
import { recordAuditLog } from '../lib/audit.js';
import { sendEmailIfConfigured } from '../lib/notify.js';
import { hasValidDocumentSignature, storePrivateFile, streamPrivateFile } from '../lib/storage.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProd ? 15 : 100,
  standardHeaders: true,
  legacyHeaders: false,
});

const uploadPhoto = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const ok = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext);
    if (ok) cb(null, true);
    else cb(new Error('Profile photo must be PNG, JPG, or WEBP.'));
  },
});

function hashOtp(code: string) {
  return crypto.createHash('sha256').update(code).digest('hex');
}

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  phone: z.string().trim().min(7).max(30).optional().or(z.literal('')),
  password: z.string().min(10).max(128),
  consentMedicalHistory: z.boolean().optional().default(false),
});

authRouter.post('/auth/register', authLimiter, wrap(async (req, res) => {
  const s = registerSchema.safeParse(req.body);
  if (!s.success) {
    return res.status(400).json({ error: 'Enter a name, valid email, and password of at least 10 characters.' });
  }
  const email = s.data.email.toLowerCase();
  const phone = s.data.phone ? s.data.phone.trim() : null;

  const existing = await db.customer.findFirst({
    where: { OR: [{ email }, ...(phone ? [{ phone }] : [])] },
  });
  if (existing) {
    return res.status(409).json({ error: 'An account with this email or phone number already exists.' });
  }

  const passwordHash = await bcrypt.hash(s.data.password, 12);
  const customer = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        fullName: s.data.fullName,
        email,
        phone,
        passwordHash,
        role: 'CUSTOMER',
      },
    });
    const cust = await tx.customer.create({
      data: {
        userId: user.id,
        fullName: s.data.fullName,
        email,
        phone,
        passwordHash,
        consentMedicalHistory: Boolean(s.data.consentMedicalHistory),
      },
    });
    await tx.customerProfile.create({
      data: {
        customerId: cust.id,
        consentMedicalHistory: Boolean(s.data.consentMedicalHistory),
        consentUpdatedAt: s.data.consentMedicalHistory ? new Date() : null,
      },
    });
    return cust;
  });

  const token = signCustomerToken(customer.id);
  res.cookie('ct_patient', token, cookieOptions(7 * 24 * 60 * 60 * 1000, 'lax'));
  res.status(201).json({
    id: customer.id,
    fullName: customer.fullName,
    email: customer.email,
    phone: customer.phone,
    emailVerifiedAt: customer.emailVerifiedAt,
    phoneVerifiedAt: customer.phoneVerifiedAt,
  });
}));

authRouter.post('/auth/login', authLimiter, wrap(async (req, res) => {
  const s = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter a valid email and password.' });

  const email = s.data.email.toLowerCase();
  const customer = await db.customer.findUnique({ where: { email } });
  if (!customer || !(await bcrypt.compare(s.data.password, customer.passwordHash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }

  const token = signCustomerToken(customer.id);
  res.cookie('ct_patient', token, cookieOptions(7 * 24 * 60 * 60 * 1000, 'lax'));
  res.json({
    id: customer.id,
    fullName: customer.fullName,
    email: customer.email,
    phone: customer.phone,
    emailVerifiedAt: customer.emailVerifiedAt,
    phoneVerifiedAt: customer.phoneVerifiedAt,
  });
}));

authRouter.post('/auth/logout', (_req, res) => {
  res.clearCookie('ct_patient', cookieOptions(0, 'lax'));
  res.json({ ok: true });
});

authRouter.get('/auth/me', requireCustomer, wrap(async (req, res) => {
  const customer = await db.customer.findUnique({
    where: { id: req.customerId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      emailVerifiedAt: true,
      phoneVerifiedAt: true,
      consentMedicalHistory: true,
      profile: true,
    },
  });
  if (!customer) return res.status(404).json({ error: 'Account not found.' });
  res.json(customer);
}));

// OTP Request & Verification (Mobile OTP, Email Verification, Password Reset)
authRouter.post('/auth/otp/request', authLimiter, wrap(async (req, res) => {
  const s = z.object({
    target: z.string().trim().min(5).max(254),
    channel: z.enum(['PHONE', 'EMAIL']),
    purpose: z.enum(['VERIFY_PHONE', 'VERIFY_EMAIL', 'PASSWORD_RESET']),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Provide a valid phone/email and verification purpose.' });

  const target = s.data.channel === 'EMAIL' ? s.data.target.toLowerCase() : s.data.target;
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

  await db.otpVerification.create({
    data: {
      target,
      channel: s.data.channel,
      purpose: s.data.purpose,
      codeHash: hashOtp(code),
      expiresAt,
    },
  });

  let deliveredVia = 'NONE';
  if (s.data.channel === 'EMAIL') {
    const mailRes = await sendEmailIfConfigured({
      to: target,
      subject: 'Your CureTrics verification code',
      text: `Your CureTrics verification code is ${code}. It expires in 10 minutes.`,
    });
    if (mailRes.delivered) deliveredVia = 'SMTP';
  } else if (env.smsProvider && env.smsApiKey) {
    // External SMS provider hook when configured
    deliveredVia = env.smsProvider;
  }

  if (env.isProd && deliveredVia === 'NONE') {
    return res.status(503).json({
      error: `${s.data.channel === 'EMAIL' ? 'Email' : 'SMS'} verification provider is not configured.`,
    });
  }

  res.json({
    message:
      deliveredVia !== 'NONE'
        ? 'Verification code sent.'
        : 'Development mode: no external SMS/SMTP provider configured. Use the development OTP shown below.',
    deliveredVia,
    ...(env.isProd ? {} : { devOtp: code }),
  });
}));

authRouter.post('/auth/otp/verify', authLimiter, wrap(async (req, res) => {
  const s = z.object({
    target: z.string().trim().min(5).max(254),
    purpose: z.enum(['VERIFY_PHONE', 'VERIFY_EMAIL']),
    code: z.string().trim().length(6),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter the 6-digit verification code.' });

  const target = s.data.purpose === 'VERIFY_EMAIL' ? s.data.target.toLowerCase() : s.data.target;
  const record = await db.otpVerification.findFirst({
    where: { target, purpose: s.data.purpose, verifiedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  if (!record || record.attempts >= 5) {
    return res.status(400).json({ error: 'Verification code is invalid or expired.' });
  }

  if (record.codeHash !== hashOtp(s.data.code)) {
    await db.otpVerification.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    return res.status(400).json({ error: 'Incorrect verification code.' });
  }

  await db.otpVerification.update({ where: { id: record.id }, data: { verifiedAt: new Date() } });

  if (s.data.purpose === 'VERIFY_EMAIL') {
    await db.customer.updateMany({ where: { email: target }, data: { emailVerifiedAt: new Date() } });
    await db.user.updateMany({ where: { email: target }, data: { emailVerifiedAt: new Date() } });
  } else {
    await db.customer.updateMany({ where: { phone: target }, data: { phoneVerifiedAt: new Date() } });
    await db.user.updateMany({ where: { phone: target }, data: { phoneVerifiedAt: new Date() } });
  }

  res.json({ verified: true, message: 'Verification complete.' });
}));

authRouter.post('/auth/forgot-password', authLimiter, wrap(async (req, res) => {
  const s = z.object({ email: z.string().trim().email() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter a valid email address.' });
  const email = s.data.email.toLowerCase();
  const customer = await db.customer.findUnique({ where: { email } });

  if (!customer) {
    return res.json({ message: 'If an account matches this email, a reset code has been generated.' });
  }

  const code = String(crypto.randomInt(100000, 999999));
  await db.otpVerification.create({
    data: {
      target: email,
      channel: 'EMAIL',
      purpose: 'PASSWORD_RESET',
      codeHash: hashOtp(code),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });

  const mailRes = await sendEmailIfConfigured({
    to: email,
    subject: 'CureTrics password reset code',
    text: `Your password reset code is ${code}. It expires in 15 minutes.`,
  });

  res.json({
    message: mailRes.delivered
      ? 'Password reset code sent to your email.'
      : 'Development mode: use the reset code shown below.',
    ...(env.isProd ? {} : { devOtp: code }),
  });
}));

authRouter.post('/auth/reset-password', authLimiter, wrap(async (req, res) => {
  const s = z.object({
    email: z.string().trim().email(),
    code: z.string().trim().length(6),
    newPassword: z.string().min(10).max(128),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter email, 6-digit code, and a password of at least 10 characters.' });

  const email = s.data.email.toLowerCase();
  const record = await db.otpVerification.findFirst({
    where: { target: email, purpose: 'PASSWORD_RESET', verifiedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
  });

  if (!record || record.attempts >= 5 || record.codeHash !== hashOtp(s.data.code)) {
    if (record) await db.otpVerification.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    return res.status(400).json({ error: 'Invalid or expired reset code.' });
  }

  const passwordHash = await bcrypt.hash(s.data.newPassword, 12);
  await db.$transaction([
    db.otpVerification.update({ where: { id: record.id }, data: { verifiedAt: new Date() } }),
    db.customer.updateMany({ where: { email }, data: { passwordHash } }),
    db.user.updateMany({ where: { email }, data: { passwordHash } }),
  ]);

  res.json({ message: 'Password updated. You can now sign in.' });
}));

// Customer Profile & Saved Addresses
authRouter.get('/customer/profile', requireCustomer, wrap(async (req, res) => {
  const customer = await db.customer.findUnique({
    where: { id: req.customerId },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      emailVerifiedAt: true,
      phoneVerifiedAt: true,
      consentMedicalHistory: true,
      profile: true,
      addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] },
    },
  });
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });
  res.json(customer);
}));

authRouter.put('/customer/profile', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().min(7).max(30).optional().nullable(),
    dateOfBirth: z.string().optional().nullable(),
    gender: z.string().max(40).optional().nullable(),
    bloodGroup: z.string().max(10).optional().nullable(),
    emergencyContactName: z.string().max(120).optional().nullable(),
    emergencyContactPhone: z.string().max(30).optional().nullable(),
    emergencyContactRelation: z.string().max(60).optional().nullable(),
    medicalHistorySummary: z.string().max(2000).optional().nullable(),
    allergies: z.string().max(500).optional().nullable(),
    chronicConditions: z.string().max(500).optional().nullable(),
    consentMedicalHistory: z.boolean().optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Please check your profile fields.' });

  const customerId = req.customerId!;
  const updated = await db.$transaction(async (tx) => {
    if (s.data.fullName || s.data.phone !== undefined || s.data.consentMedicalHistory !== undefined) {
      await tx.customer.update({
        where: { id: customerId },
        data: {
          ...(s.data.fullName ? { fullName: s.data.fullName } : {}),
          ...(s.data.phone !== undefined ? { phone: s.data.phone || null } : {}),
          ...(s.data.consentMedicalHistory !== undefined ? { consentMedicalHistory: s.data.consentMedicalHistory } : {}),
        },
      });
    }

    const profileData = {
      dateOfBirth: s.data.dateOfBirth ? new Date(s.data.dateOfBirth) : undefined,
      gender: s.data.gender ?? undefined,
      bloodGroup: s.data.bloodGroup ?? undefined,
      emergencyContactName: s.data.emergencyContactName ?? undefined,
      emergencyContactPhone: s.data.emergencyContactPhone ?? undefined,
      emergencyContactRelation: s.data.emergencyContactRelation ?? undefined,
      medicalHistorySummary: s.data.consentMedicalHistory === false ? null : s.data.medicalHistorySummary ?? undefined,
      allergies: s.data.consentMedicalHistory === false ? null : s.data.allergies ?? undefined,
      chronicConditions: s.data.consentMedicalHistory === false ? null : s.data.chronicConditions ?? undefined,
      ...(s.data.consentMedicalHistory !== undefined
        ? { consentMedicalHistory: s.data.consentMedicalHistory, consentUpdatedAt: new Date() }
        : {}),
    };

    await tx.customerProfile.upsert({
      where: { customerId },
      create: { customerId, ...profileData },
      update: profileData,
    });

    return tx.customer.findUnique({
      where: { id: customerId },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        consentMedicalHistory: true,
        profile: true,
      },
    });
  });

  res.json(updated);
}));

authRouter.post('/customer/profile/photo', requireCustomer, uploadPhoto.single('photo'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Upload a PNG, JPG, or WEBP photo.' });
  if (!hasValidDocumentSignature(req.file)) return res.status(400).json({ error: 'Invalid image signature.' });

  const photoPath = await storePrivateFile('avatars', req.file);
  await db.customerProfile.upsert({
    where: { customerId: req.customerId! },
    create: { customerId: req.customerId!, profilePhotoUrl: `/api/customer/profile/photo/${req.customerId}` },
    update: { profilePhotoUrl: `/api/customer/profile/photo/${req.customerId}` },
  });
  await db.websiteSetting.upsert({
    where: { key: `avatar:${req.customerId}` },
    create: { key: `avatar:${req.customerId}`, value: photoPath },
    update: { value: photoPath },
  });
  res.json({ profilePhotoUrl: `/api/customer/profile/photo/${req.customerId}` });
}));

authRouter.get('/customer/profile/photo/:customerId', requireCustomer, wrap(async (req, res) => {
  if (req.params.customerId !== req.customerId) return res.status(403).json({ error: 'Forbidden' });
  const row = await db.websiteSetting.findUnique({ where: { key: `avatar:${req.customerId}` } });
  if (!row) return res.status(404).json({ error: 'No photo uploaded' });
  return streamPrivateFile(row.value, `profile-${req.customerId}${path.extname(row.value)}`, req, res);
}));

authRouter.get('/customer/addresses', requireCustomer, wrap(async (req, res) => {
  res.json(await db.address.findMany({ where: { customerId: req.customerId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] }));
}));

const addressSchema = z.object({
  label: z.string().trim().min(1).max(60).default('Home'),
  line1: z.string().trim().min(3).max(250),
  area: z.string().trim().max(120).optional().nullable(),
  landmark: z.string().trim().max(120).optional().nullable(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().min(3).max(20),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  isDefault: z.boolean().optional().default(false),
});

authRouter.post('/customer/addresses', requireCustomer, wrap(async (req, res) => {
  const s = addressSchema.safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete all required address fields.' });

  const created = await db.$transaction(async (tx) => {
    if (s.data.isDefault) {
      await tx.address.updateMany({ where: { customerId: req.customerId! }, data: { isDefault: false } });
    }
    return tx.address.create({
      data: {
        ...s.data,
        area: s.data.area ?? null,
        landmark: s.data.landmark ?? null,
        latitude: s.data.latitude ?? null,
        longitude: s.data.longitude ?? null,
        customerId: req.customerId!,
      },
    });
  });
  res.status(201).json(created);
}));

authRouter.put('/customer/addresses/:id', requireCustomer, wrap(async (req, res) => {
  const s = addressSchema.safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid address.' });
  const existing = await db.address.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!existing) return res.status(404).json({ error: 'Address not found.' });

  const updated = await db.$transaction(async (tx) => {
    if (s.data.isDefault) {
      await tx.address.updateMany({ where: { customerId: req.customerId! }, data: { isDefault: false } });
    }
    return tx.address.update({ where: { id: existing.id }, data: s.data });
  });
  res.json(updated);
}));

authRouter.delete('/customer/addresses/:id', requireCustomer, wrap(async (req, res) => {
  const existing = await db.address.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!existing) return res.status(404).json({ error: 'Address not found.' });
  await db.address.delete({ where: { id: existing.id } });
  res.status(204).end();
}));

// Public Hospital Application Submission
authRouter.post('/hospitals/apply', authLimiter, wrap(async (req, res) => {
  const s = z.object({
    hospitalName: z.string().trim().min(2).max(180),
    email: z.string().trim().email(),
    phone: z.string().trim().min(7).max(30),
    address: z.string().trim().min(4).max(300),
    city: z.string().trim().min(2).max(120),
    state: z.string().trim().min(2).max(120),
    postalCode: z.string().trim().min(3).max(20),
    registrationNumber: z.string().trim().min(3).max(100),
    specialties: z.array(z.string()).default([]),
    facilities: z.array(z.string()).default([]),
    emergencyCapable: z.boolean().default(false),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete all hospital registration details.' });

  const appRow = await db.hospitalApplication.create({ data: s.data });
  await recordAuditLog({
    actorRole: 'PUBLIC',
    actorId: s.data.email,
    action: 'HOSPITAL_APPLICATION_SUBMITTED',
    entityType: 'HospitalApplication',
    entityId: appRow.id,
    req,
  });
  res.status(201).json({
    id: appRow.id,
    status: appRow.status,
    message: 'Hospital registration application submitted for CureTrics administrator review.',
  });
}));

// Unified Partner Authentication (Hospital, Doctor, Laboratory, Pharmacy, Driver)
authRouter.post('/partner/login', authLimiter, wrap(async (req, res) => {
  const s = z.object({
    email: z.string().trim().email(),
    password: z.string().min(1),
    role: z.enum(['HOSPITAL', 'DOCTOR', 'LABORATORY', 'PHARMACY', 'DRIVER']).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter a valid email and password.' });

  const email = s.data.email.toLowerCase();
  const user = await db.user.findUnique({
    where: { email },
    include: { hospital: true, doctor: true, laboratory: true, pharmacy: true, driver: true },
  });

  if (!user || !user.isActive || !(await bcrypt.compare(s.data.password, user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid credentials.' });
  }
  if (s.data.role && user.role !== s.data.role) {
    return res.status(403).json({ error: `This account is registered under ${user.role}, not ${s.data.role}.` });
  }

  let entityId = '';
  let entityName = user.fullName;
  if (user.role === 'HOSPITAL' && user.hospital) {
    entityId = user.hospital.id;
    entityName = user.hospital.name;
  } else if (user.role === 'DOCTOR' && user.doctor) {
    entityId = user.doctor.id;
    entityName = user.doctor.fullName;
  } else if (user.role === 'LABORATORY' && user.laboratory) {
    entityId = user.laboratory.id;
    entityName = user.laboratory.name;
  } else if (user.role === 'PHARMACY' && user.pharmacy) {
    entityId = user.pharmacy.id;
    entityName = user.pharmacy.name;
  } else if (user.role === 'DRIVER' && user.driver) {
    entityId = user.driver.id;
    entityName = user.driver.fullName;
  } else {
    return res.status(403).json({ error: 'No active partner profile linked to this account.' });
  }

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const token = signPartnerToken({
    userId: user.id,
    role: user.role as 'HOSPITAL' | 'DOCTOR' | 'LABORATORY' | 'PHARMACY' | 'DRIVER',
    entityId,
    email: user.email,
  });
  res.cookie('ct_partner', token, cookieOptions(12 * 60 * 60 * 1000, 'lax'));
  res.json({ userId: user.id, role: user.role, entityId, entityName, email: user.email });
}));

authRouter.post('/partner/logout', (_req, res) => {
  res.clearCookie('ct_partner', cookieOptions(0, 'lax'));
  res.json({ ok: true });
});

authRouter.get('/partner/me', requirePartner('HOSPITAL', 'DOCTOR', 'LABORATORY', 'PHARMACY', 'DRIVER'), wrap(async (req, res) => {
  res.json(req.partnerUser);
}));
