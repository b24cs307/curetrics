import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { env } from '../lib/env.js';
import { cookieOptions, requireAdmin, signAdminToken, wrap } from '../lib/auth.js';
import { recordAuditLog } from '../lib/audit.js';
import { createNotification, getSocketServer } from '../lib/notify.js';

export const adminRouter = Router();

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.isProd ? 10 : 100,
  standardHeaders: true,
  legacyHeaders: false,
});

// Admin Authentication (Private /admin/login only)
adminRouter.post('/admin/login', adminLoginLimiter, wrap(async (req, res) => {
  const s = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter a valid email and password.' });

  const admin = await db.admin.findUnique({
    where: { email: s.data.email.toLowerCase() },
    include: { role: { include: { permissions: { include: { permission: true } } } } },
  });
  if (!admin || !(await bcrypt.compare(s.data.password, admin.passwordHash))) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }

  const token = signAdminToken(admin.id, admin.email);
  res.cookie('ct_session', token, cookieOptions(8 * 60 * 60 * 1000, 'strict'));
  await recordAuditLog({
    actorRole: 'ADMIN',
    actorId: admin.id,
    actorEmail: admin.email,
    action: 'ADMIN_LOGIN',
    entityType: 'Admin',
    entityId: admin.id,
    req,
  });
  res.json({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role?.name || 'SUPER_ADMIN',
    permissions: admin.role?.permissions.map((rp) => rp.permission.code) || [],
  });
}));

adminRouter.post('/admin/logout', (_req, res) => {
  res.clearCookie('ct_session', cookieOptions(0, 'strict'));
  res.json({ ok: true });
});

adminRouter.get('/admin/me', requireAdmin, wrap(async (req, res) => {
  const admin = await db.admin.findUnique({
    where: { id: req.adminId },
    select: {
      id: true,
      name: true,
      email: true,
      role: { select: { name: true, permissions: { include: { permission: true } } } },
    },
  });
  if (!admin) return res.status(401).json({ error: 'Invalid admin session.' });
  res.json({
    id: admin.id,
    name: admin.name,
    email: admin.email,
    role: admin.role?.name || 'SUPER_ADMIN',
    permissions: admin.role?.permissions.map((rp) => rp.permission.code) || [],
  });
}));

// 1. Dashboard Analytics & Revenue Reports
adminRouter.get('/admin/healthcare/dashboard', requireAdmin, wrap(async (_req, res) => {
  const [
    customers,
    hospitals,
    pendingHospitals,
    pendingApplications,
    doctors,
    pendingDoctors,
    appointments,
    pendingAppointments,
    emergencies,
    labs,
    labBookings,
    rides,
    drivers,
    pharmacies,
    medicineOrders,
    openTickets,
    pendingRefunds,
    revenueAgg,
    commissionAgg,
  ] = await Promise.all([
    db.customer.count(),
    db.hospital.count({ where: { isApproved: true } }),
    db.hospital.count({ where: { isApproved: false } }),
    db.hospitalApplication.count({ where: { status: 'PENDING' } }),
    db.doctor.count({ where: { isVerified: true } }),
    db.doctor.count({ where: { isVerified: false } }),
    db.appointment.count(),
    db.appointment.count({ where: { status: 'PENDING' } }),
    db.emergencyRequest.count({ where: { status: 'RECEIVED' } }),
    db.laboratory.count({ where: { isApproved: true } }),
    db.labBooking.count(),
    db.ride.count(),
    db.driver.count({ where: { isApproved: true } }),
    db.pharmacy.count({ where: { isApproved: true } }),
    db.medicineOrder.count(),
    db.supportTicket.count({ where: { status: { not: 'Resolved' } } }),
    db.refund.count({ where: { status: 'PENDING' } }),
    db.payment.aggregate({ where: { status: 'CAPTURED' }, _sum: { amount: true }, _count: true }),
    db.appointment.aggregate({ where: { paymentStatus: 'CAPTURED' }, _sum: { commissionAmount: true } }),
  ]);

  res.json({
    customers,
    hospitals,
    pendingHospitals,
    pendingApplications,
    doctors,
    pendingDoctors,
    appointments,
    pendingAppointments,
    emergencies,
    labs,
    labBookings,
    rides,
    drivers,
    pharmacies,
    medicineOrders,
    openTickets,
    pendingRefunds,
    totalRevenue: revenueAgg._sum.amount || 0,
    capturedPaymentsCount: revenueAgg._count,
    totalCommission: commissionAgg._sum.commissionAmount || 0,
  });
}));

// 2. Customer Management
adminRouter.get('/admin/healthcare/customers', requireAdmin, wrap(async (_req, res) => {
  res.json(
    await db.customer.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        emailVerifiedAt: true,
        phoneVerifiedAt: true,
        consentMedicalHistory: true,
        createdAt: true,
        _count: { select: { appointments: true, labBookings: true, rides: true, medicineOrders: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  );
}));

// 3 & 4. Hospital Applications & Hospital Management
adminRouter.get('/admin/healthcare/hospital-applications', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.hospitalApplication.findMany({ orderBy: { createdAt: 'desc' } }));
}));

adminRouter.patch('/admin/healthcare/hospital-applications/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    status: z.enum(['APPROVED', 'REJECTED']),
    reviewNotes: z.string().max(500).optional(),
    partnerPassword: z.string().min(10).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid review decision.' });

  const appRow = await db.hospitalApplication.findUnique({ where: { id: String(req.params.id) } });
  if (!appRow) return res.status(404).json({ error: 'Application not found.' });

  const result = await db.$transaction(async (tx) => {
    let hospitalId = appRow.hospitalId;
    if (s.data.status === 'APPROVED' && !hospitalId) {
      let userId: string | null = null;
      if (s.data.partnerPassword) {
        const hash = await bcrypt.hash(s.data.partnerPassword, 12);
        const user = await tx.user.upsert({
          where: { email: appRow.email.toLowerCase() },
          create: { fullName: appRow.hospitalName, email: appRow.email.toLowerCase(), phone: appRow.phone, passwordHash: hash, role: 'HOSPITAL' },
          update: { role: 'HOSPITAL', isActive: true },
        });
        userId = user.id;
      }
      const hospital = await tx.hospital.create({
        data: {
          userId,
          name: appRow.hospitalName,
          email: appRow.email.toLowerCase(),
          phone: appRow.phone,
          address: appRow.address,
          city: appRow.city,
          state: appRow.state,
          postalCode: appRow.postalCode,
          specialties: appRow.specialties,
          facilities: appRow.facilities,
          emergencyCapable: appRow.emergencyCapable,
          isApproved: true,
          isActive: true,
          status: 'APPROVED',
          photoUrls: [],
        },
      });
      hospitalId = hospital.id;
    }

    return tx.hospitalApplication.update({
      where: { id: appRow.id },
      data: {
        status: s.data.status,
        reviewNotes: s.data.reviewNotes ?? null,
        reviewedById: req.adminId!,
        reviewedAt: new Date(),
        hospitalId,
      },
    });
  });

  await recordAuditLog({
    actorRole: 'ADMIN',
    actorId: req.adminId!,
    actorEmail: req.adminEmail,
    action: `HOSPITAL_APP_${s.data.status}`,
    entityType: 'HospitalApplication',
    entityId: appRow.id,
    req,
  });

  res.json(result);
}));

adminRouter.get('/admin/healthcare/hospitals', requireAdmin, wrap(async (_req, res) => {
  res.json(
    await db.hospital.findMany({
      include: { _count: { select: { doctors: true, appointments: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  );
}));

adminRouter.post('/admin/healthcare/hospitals', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(180),
    email: z.string().email().optional(),
    partnerPassword: z.string().min(10).optional(),
    description: z.string().max(2000).default(''),
    address: z.string().min(3).max(300),
    city: z.string().min(2).max(120),
    state: z.string().min(2).max(120),
    postalCode: z.string().min(3).max(20),
    phone: z.string().max(30).optional(),
    specialties: z.array(z.string().min(2).max(80)).default([]),
    facilities: z.array(z.string().max(100)).default([]),
    departments: z.array(z.string()).default([]),
    latitude: z.number().optional().nullable(),
    longitude: z.number().optional().nullable(),
    emergencyCapable: z.boolean().default(false),
    ambulanceAvailable: z.boolean().default(false),
    commissionPercent: z.number().min(0).max(50).default(10),
    photoUrls: z.array(z.string()).default([]),
    approveNow: z.boolean().default(false),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: s.error.flatten() });

  const created = await db.$transaction(async (tx) => {
    let userId: string | null = null;
    if (s.data.email && s.data.partnerPassword) {
      const hash = await bcrypt.hash(s.data.partnerPassword, 12);
      const user = await tx.user.upsert({
        where: { email: s.data.email.toLowerCase() },
        create: { fullName: s.data.name, email: s.data.email.toLowerCase(), phone: s.data.phone ?? null, passwordHash: hash, role: 'HOSPITAL' },
        update: { role: 'HOSPITAL', passwordHash: hash, isActive: true },
      });
      userId = user.id;
    }

    return tx.hospital.create({
      data: {
        userId,
        name: s.data.name,
        email: s.data.email?.toLowerCase() ?? null,
        description: s.data.description,
        address: s.data.address,
        city: s.data.city,
        state: s.data.state,
        postalCode: s.data.postalCode,
        phone: s.data.phone ?? null,
        specialties: s.data.specialties,
        facilities: s.data.facilities,
        departments: s.data.departments,
        latitude: s.data.latitude ?? null,
        longitude: s.data.longitude ?? null,
        emergencyCapable: s.data.emergencyCapable,
        ambulanceAvailable: s.data.ambulanceAvailable,
        commissionPercent: s.data.commissionPercent,
        photoUrls: s.data.photoUrls,
        isApproved: s.data.approveNow,
        isActive: s.data.approveNow,
        status: s.data.approveNow ? 'APPROVED' : 'PENDING',
      },
    });
  });

  await recordAuditLog({
    actorRole: 'ADMIN',
    actorId: req.adminId!,
    actorEmail: req.adminEmail,
    action: 'HOSPITAL_CREATED',
    entityType: 'Hospital',
    entityId: created.id,
    req,
  });

  res.status(201).json(created);
}));

adminRouter.put('/admin/healthcare/hospitals/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(180).optional(),
    description: z.string().max(2000).optional(),
    address: z.string().min(3).max(300).optional(),
    city: z.string().min(2).max(120).optional(),
    state: z.string().min(2).max(120).optional(),
    postalCode: z.string().min(3).max(20).optional(),
    phone: z.string().max(30).optional().nullable(),
    specialties: z.array(z.string()).optional(),
    facilities: z.array(z.string()).optional(),
    latitude: z.number().optional().nullable(),
    longitude: z.number().optional().nullable(),
    emergencyCapable: z.boolean().optional(),
    ambulanceAvailable: z.boolean().optional(),
    commissionPercent: z.number().min(0).max(50).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid hospital fields.' });

  const updated = await db.hospital.update({
    where: { id: String(req.params.id) },
    data: s.data,
  });
  await recordAuditLog({ actorRole: 'ADMIN', actorId: req.adminId!, action: 'HOSPITAL_UPDATED', entityType: 'Hospital', entityId: updated.id, req });
  res.json(updated);
}));

adminRouter.patch('/admin/healthcare/hospitals/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ isApproved: z.boolean(), isActive: z.boolean() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid hospital status.' });
  const active = s.data.isApproved && s.data.isActive;
  const updated = await db.hospital.update({
    where: { id: String(req.params.id) },
    data: { isApproved: s.data.isApproved, isActive: active, status: active ? 'APPROVED' : s.data.isApproved ? 'SUSPENDED' : 'PENDING' },
  });
  await recordAuditLog({
    actorRole: 'ADMIN',
    actorId: req.adminId!,
    action: active ? 'HOSPITAL_APPROVED' : 'HOSPITAL_SUSPENDED',
    entityType: 'Hospital',
    entityId: updated.id,
    req,
  });
  res.json(updated);
}));

// 5 & 6. Doctor Management & Verification
adminRouter.get('/admin/healthcare/doctors', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.doctor.findMany({ include: { hospital: { select: { id: true, name: true, city: true } } }, orderBy: { createdAt: 'desc' } }));
}));

adminRouter.post('/admin/healthcare/doctors', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    hospitalId: z.string(),
    fullName: z.string().min(2).max(150),
    email: z.string().email().optional(),
    partnerPassword: z.string().min(10).optional(),
    qualification: z.string().min(2).max(150),
    specialty: z.string().min(2).max(100),
    licenseNumber: z.string().max(80).optional(),
    experienceYears: z.number().int().min(0).max(80),
    consultationFee: z.number().int().min(0),
    availableDays: z.array(z.string()).default([]),
    verifyNow: z.boolean().default(false),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: s.error.flatten() });

  const hospital = await db.hospital.findFirst({ where: { id: s.data.hospitalId, isApproved: true, isActive: true } });
  if (!hospital) return res.status(400).json({ error: 'Choose an approved, active hospital.' });

  const doctor = await db.$transaction(async (tx) => {
    let userId: string | null = null;
    if (s.data.email && s.data.partnerPassword) {
      const hash = await bcrypt.hash(s.data.partnerPassword, 12);
      const user = await tx.user.upsert({
        where: { email: s.data.email.toLowerCase() },
        create: { fullName: s.data.fullName, email: s.data.email.toLowerCase(), passwordHash: hash, role: 'DOCTOR' },
        update: { role: 'DOCTOR', passwordHash: hash, isActive: true },
      });
      userId = user.id;
    }

    const doc = await tx.doctor.create({
      data: {
        userId,
        hospitalId: s.data.hospitalId,
        fullName: s.data.fullName,
        email: s.data.email?.toLowerCase() ?? null,
        qualification: s.data.qualification,
        specialty: s.data.specialty,
        licenseNumber: s.data.licenseNumber ?? null,
        experienceYears: s.data.experienceYears,
        consultationFee: s.data.consultationFee,
        availableDays: s.data.availableDays,
        isVerified: s.data.verifyNow,
        isActive: s.data.verifyNow,
      },
    });
    await tx.doctorHospital.create({
      data: { doctorId: doc.id, hospitalId: hospital.id, department: s.data.specialty, consultationFee: s.data.consultationFee, isPrimary: true },
    });
    return doc;
  });

  await recordAuditLog({ actorRole: 'ADMIN', actorId: req.adminId!, action: 'DOCTOR_CREATED', entityType: 'Doctor', entityId: doctor.id, req });
  res.status(201).json(doctor);
}));

adminRouter.put('/admin/healthcare/doctors/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    fullName: z.string().min(2).max(150).optional(),
    qualification: z.string().min(2).max(150).optional(),
    specialty: z.string().min(2).max(100).optional(),
    consultationFee: z.number().int().min(0).optional(),
    experienceYears: z.number().int().min(0).max(80).optional(),
    availableDays: z.array(z.string()).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid doctor fields.' });

  const updated = await db.doctor.update({ where: { id: String(req.params.id) }, data: s.data });
  res.json(updated);
}));

adminRouter.patch('/admin/healthcare/doctors/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ isVerified: z.boolean(), isActive: z.boolean() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid doctor status.' });
  const updated = await db.doctor.update({
    where: { id: String(req.params.id) },
    data: { ...s.data, isActive: s.data.isVerified && s.data.isActive },
  });
  await recordAuditLog({
    actorRole: 'ADMIN',
    actorId: req.adminId!,
    action: updated.isVerified ? 'DOCTOR_VERIFIED' : 'DOCTOR_SUSPENDED',
    entityType: 'Doctor',
    entityId: updated.id,
    req,
  });
  res.json(updated);
}));

// 7 & 8. Specialties & Disease Categories
adminRouter.get('/admin/healthcare/specialties', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.specialty.findMany({ orderBy: { displayOrder: 'asc' }, include: { _count: { select: { diseases: true } } } }));
}));

adminRouter.post('/admin/healthcare/specialties', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(100),
    description: z.string().max(400).default(''),
    icon: z.string().default('Stethoscope'),
    displayOrder: z.number().int().default(0),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid specialty.' });
  const slug = s.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  res.status(201).json(await db.specialty.create({ data: { ...s.data, slug } }));
}));

adminRouter.delete('/admin/healthcare/specialties/:id', requireAdmin, wrap(async (req, res) => {
  await db.specialty.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
}));

adminRouter.get('/admin/healthcare/diseases', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.diseaseCategory.findMany({ include: { specialty: true }, orderBy: { name: 'asc' } }));
}));

adminRouter.post('/admin/healthcare/diseases', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(120),
    description: z.string().max(400).default(''),
    symptoms: z.array(z.string()).default([]),
    specialtyId: z.string().optional().nullable(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid disease category.' });
  const slug = s.data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  res.status(201).json(await db.diseaseCategory.create({ data: { ...s.data, slug, specialtyId: s.data.specialtyId || null } }));
}));

adminRouter.delete('/admin/healthcare/diseases/:id', requireAdmin, wrap(async (req, res) => {
  await db.diseaseCategory.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
}));

// 9, 10 & 11. Appointments, Slots & Priority Pricing
adminRouter.get('/admin/healthcare/appointments', requireAdmin, wrap(async (_req, res) => {
  res.json(
    await db.appointment.findMany({
      include: {
        customer: { select: { fullName: true, email: true, phone: true } },
        hospital: { select: { name: true, city: true } },
        doctor: { select: { fullName: true, specialty: true } },
      },
      orderBy: { scheduledAt: 'desc' },
      take: 200,
    }),
  );
}));

adminRouter.patch('/admin/healthcare/appointments/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    status: z.enum(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'REFUND_PENDING', 'REFUNDED']),
    rejectionReason: z.string().optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid appointment status.' });

  const release = ['CANCELLED', 'REJECTED', 'REFUNDED'].includes(s.data.status);
  const updated = await db.appointment.update({
    where: { id: String(req.params.id) },
    data: {
      status: s.data.status,
      ...(release ? { activeSlotKey: null } : {}),
      ...(s.data.rejectionReason ? { rejectionReason: s.data.rejectionReason } : {}),
    },
  });
  await recordAuditLog({ actorRole: 'ADMIN', actorId: req.adminId!, action: `APPT_STATUS_${s.data.status}`, entityType: 'Appointment', entityId: updated.id, req });
  res.json(updated);
}));

adminRouter.get('/admin/healthcare/pricing', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.priorityPricing.findMany({ orderBy: { priority: 'asc' } }));
}));

adminRouter.put('/admin/healthcare/pricing/:priority', requireAdmin, wrap(async (req, res) => {
  const priority = z.enum(['LOW', 'MEDIUM', 'HIGH']).safeParse(String(req.params.priority).toUpperCase());
  const s = z.object({ fee: z.number().int().min(0).max(100000), enabled: z.boolean() }).safeParse(req.body);
  if (!priority.success || !s.success) return res.status(400).json({ error: 'Invalid booking priority settings.' });

  const row = await db.priorityPricing.upsert({
    where: { priority: priority.data },
    create: { priority: priority.data, ...s.data },
    update: s.data,
  });
  await recordAuditLog({ actorRole: 'ADMIN', actorId: req.adminId!, action: 'PRIORITY_PRICING_UPDATED', entityType: 'PriorityPricing', entityId: priority.data, details: s.data, req });
  res.json(row);
}));

// 12, 13, 14 & 15. Laboratories, Tests, Collections & Reports
adminRouter.get('/admin/healthcare/labs', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.laboratory.findMany({ include: { _count: { select: { tests: true, bookings: true } } }, orderBy: { createdAt: 'desc' } }));
}));

adminRouter.post('/admin/healthcare/labs', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(180),
    email: z.string().email().optional(),
    partnerPassword: z.string().min(10).optional(),
    phone: z.string().max(30).optional(),
    address: z.string().min(3),
    city: z.string().min(2),
    state: z.string().min(2),
    postalCode: z.string().min(3),
    homeCollectionSupported: z.boolean().default(true),
    homeCollectionFee: z.number().int().min(0).default(150),
    serviceAreas: z.array(z.string()).default([]),
    approveNow: z.boolean().default(true),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete laboratory details.' });

  const lab = await db.$transaction(async (tx) => {
    let userId: string | null = null;
    if (s.data.email && s.data.partnerPassword) {
      const hash = await bcrypt.hash(s.data.partnerPassword, 12);
      const user = await tx.user.upsert({
        where: { email: s.data.email.toLowerCase() },
        create: { fullName: s.data.name, email: s.data.email.toLowerCase(), phone: s.data.phone ?? null, passwordHash: hash, role: 'LABORATORY' },
        update: { role: 'LABORATORY', passwordHash: hash, isActive: true },
      });
      userId = user.id;
    }
    return tx.laboratory.create({
      data: {
        userId,
        name: s.data.name,
        email: s.data.email?.toLowerCase() ?? null,
        phone: s.data.phone ?? null,
        address: s.data.address,
        city: s.data.city,
        state: s.data.state,
        postalCode: s.data.postalCode,
        homeCollectionSupported: s.data.homeCollectionSupported,
        homeCollectionFee: s.data.homeCollectionFee,
        serviceAreas: s.data.serviceAreas,
        isApproved: s.data.approveNow,
        isActive: s.data.approveNow,
      },
    });
  });
  res.status(201).json(lab);
}));

adminRouter.patch('/admin/healthcare/labs/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ isApproved: z.boolean(), isActive: z.boolean() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid status.' });
  res.json(await db.laboratory.update({ where: { id: String(req.params.id) }, data: { ...s.data, isActive: s.data.isApproved && s.data.isActive } }));
}));

adminRouter.get('/admin/healthcare/lab-bookings', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.labBooking.findMany({ include: { customer: { select: { fullName: true, email: true } }, laboratory: { select: { name: true } }, sampleCollection: true, reports: true }, orderBy: { createdAt: 'desc' } }));
}));

// 16 & 17. Drivers, Vehicles & Rides
adminRouter.get('/admin/healthcare/drivers', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.driver.findMany({ include: { vehicles: true, _count: { select: { rides: true } } }, orderBy: { createdAt: 'desc' } }));
}));

adminRouter.post('/admin/healthcare/drivers', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    fullName: z.string().min(2).max(120),
    phone: z.string().min(7).max(30),
    email: z.string().email().optional(),
    licenseNumber: z.string().min(4).max(60),
    vehicleCategory: z.string().default('Standard Cab'),
    makeModel: z.string().min(2).max(100),
    plateNumber: z.string().min(4).max(30),
    baseFare: z.number().int().min(0).default(80),
    perKmRate: z.number().int().min(1).default(18),
    approveNow: z.boolean().default(true),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete driver and vehicle details.' });

  const driver = await db.driver.create({
    data: {
      fullName: s.data.fullName,
      phone: s.data.phone,
      email: s.data.email?.toLowerCase() ?? null,
      licenseNumber: s.data.licenseNumber,
      isApproved: s.data.approveNow,
      isActive: s.data.approveNow,
      isAvailable: true,
      vehicles: {
        create: {
          category: s.data.vehicleCategory,
          makeModel: s.data.makeModel,
          plateNumber: s.data.plateNumber,
          baseFare: s.data.baseFare,
          perKmRate: s.data.perKmRate,
        },
      },
    },
    include: { vehicles: true },
  });
  res.status(201).json(driver);
}));

adminRouter.patch('/admin/healthcare/drivers/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ isApproved: z.boolean(), isActive: z.boolean() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid status.' });
  res.json(await db.driver.update({ where: { id: String(req.params.id) }, data: { ...s.data, isActive: s.data.isApproved && s.data.isActive } }));
}));

adminRouter.get('/admin/healthcare/rides', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.ride.findMany({ include: { customer: { select: { fullName: true, phone: true } }, driver: true, vehicle: true }, orderBy: { createdAt: 'desc' } }));
}));

adminRouter.patch('/admin/healthcare/rides/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ status: z.enum(['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']), driverId: z.string().optional() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid ride update.' });
  const ride = await db.ride.update({
    where: { id: String(req.params.id) },
    data: {
      status: s.data.status,
      ...(s.data.driverId ? { driverId: s.data.driverId } : {}),
      ...(s.data.status === 'COMPLETED' ? { completedAt: new Date() } : {}),
    },
  });
  res.json(ride);
}));

// 18, 19 & 20. Pharmacies, Medicines & Prescriptions
adminRouter.get('/admin/healthcare/pharmacies', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.pharmacy.findMany({ include: { _count: { select: { medicines: true, orders: true } } }, orderBy: { createdAt: 'desc' } }));
}));

adminRouter.post('/admin/healthcare/pharmacies', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(180),
    email: z.string().email().optional(),
    partnerPassword: z.string().min(10).optional(),
    phone: z.string().max(30).optional(),
    licenseNumber: z.string().max(100).optional(),
    address: z.string().min(3),
    city: z.string().min(2),
    state: z.string().min(2),
    postalCode: z.string().min(3),
    deliveryFee: z.number().int().min(0).default(40),
    approveNow: z.boolean().default(true),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete pharmacy details.' });

  const pharmacy = await db.$transaction(async (tx) => {
    let userId: string | null = null;
    if (s.data.email && s.data.partnerPassword) {
      const hash = await bcrypt.hash(s.data.partnerPassword, 12);
      const user = await tx.user.upsert({
        where: { email: s.data.email.toLowerCase() },
        create: { fullName: s.data.name, email: s.data.email.toLowerCase(), phone: s.data.phone ?? null, passwordHash: hash, role: 'PHARMACY' },
        update: { role: 'PHARMACY', passwordHash: hash, isActive: true },
      });
      userId = user.id;
    }
    return tx.pharmacy.create({
      data: {
        userId,
        name: s.data.name,
        email: s.data.email?.toLowerCase() ?? null,
        phone: s.data.phone ?? null,
        licenseNumber: s.data.licenseNumber ?? null,
        address: s.data.address,
        city: s.data.city,
        state: s.data.state,
        postalCode: s.data.postalCode,
        deliveryFee: s.data.deliveryFee,
        isApproved: s.data.approveNow,
        isActive: s.data.approveNow,
      },
    });
  });
  res.status(201).json(pharmacy);
}));

adminRouter.patch('/admin/healthcare/pharmacies/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ isApproved: z.boolean(), isActive: z.boolean() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid status.' });
  res.json(await db.pharmacy.update({ where: { id: String(req.params.id) }, data: { ...s.data, isActive: s.data.isApproved && s.data.isActive } }));
}));

adminRouter.get('/admin/healthcare/medicines', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.medicine.findMany({ include: { pharmacy: { select: { name: true, city: true } } }, orderBy: { createdAt: 'desc' }, take: 200 }));
}));

adminRouter.get('/admin/healthcare/medicine-orders', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.medicineOrder.findMany({ include: { customer: { select: { fullName: true } }, pharmacy: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 200 }));
}));

// 21. Emergency Request Monitoring
adminRouter.get('/admin/healthcare/emergencies', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.emergencyRequest.findMany({ include: { customer: { select: { fullName: true, email: true, phone: true } } }, orderBy: { createdAt: 'desc' }, take: 100 }));
}));

adminRouter.patch('/admin/healthcare/emergencies/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ status: z.enum(['RECEIVED', 'ACKNOWLEDGED', 'RESOLVED']) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid status.' });
  res.json(await db.emergencyRequest.update({ where: { id: String(req.params.id) }, data: { status: s.data.status, ...(s.data.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}) } }));
}));

// 22 & 23. Payments & Refunds
adminRouter.get('/admin/healthcare/payments', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.payment.findMany({ include: { customer: { select: { fullName: true, email: true } }, refunds: true }, orderBy: { createdAt: 'desc' }, take: 200 }));
}));

adminRouter.get('/admin/healthcare/refunds', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.refund.findMany({ include: { customer: { select: { fullName: true, email: true } }, payment: true }, orderBy: { createdAt: 'desc' } }));
}));

adminRouter.patch('/admin/healthcare/refunds/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ status: z.enum(['APPROVED', 'PROCESSED', 'REJECTED']), notes: z.string().max(500).optional() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid refund status.' });

  const refund = await db.refund.findUnique({ where: { id: String(req.params.id) }, include: { payment: true } });
  if (!refund) return res.status(404).json({ error: 'Refund not found.' });

  const updated = await db.$transaction(async (tx) => {
    const r = await tx.refund.update({
      where: { id: refund.id },
      data: {
        status: s.data.status,
        notes: s.data.notes ?? refund.notes,
        processedById: req.adminId!,
        processedAt: s.data.status === 'PROCESSED' ? new Date() : null,
      },
    });
    if (s.data.status === 'PROCESSED') {
      await tx.payment.update({ where: { id: refund.paymentId }, data: { status: 'REFUNDED' } });
      if (refund.payment.entityType === 'APPOINTMENT') {
        await tx.appointment.updateMany({ where: { id: refund.payment.entityId }, data: { status: 'REFUNDED', paymentStatus: 'REFUNDED' } });
      }
    }
    return r;
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: refund.customerId,
    type: 'REFUND_UPDATE',
    title: `Refund ${s.data.status.toLowerCase()}`,
    body: `Your refund of ₹${refund.amount} is now ${s.data.status.toLowerCase()}.`,
    link: '/care/appointments',
  });
  await recordAuditLog({ actorRole: 'ADMIN', actorId: req.adminId!, action: `REFUND_${s.data.status}`, entityType: 'Refund', entityId: refund.id, req });

  res.json(updated);
}));

// 24 & 25. Customer Care Tickets & Chat Management
adminRouter.get('/admin/healthcare/tickets', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.supportTicket.findMany({ include: { customer: { select: { fullName: true } } }, orderBy: { createdAt: 'desc' }, take: 200 }));
}));

adminRouter.patch('/admin/healthcare/tickets/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ status: z.enum(['New', 'In Progress', 'Resolved', 'Closed']), adminReply: z.string().max(4000).optional() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid ticket update.' });

  const ticket = await db.supportTicket.update({
    where: { id: String(req.params.id) },
    data: {
      status: s.data.status,
      ...(s.data.adminReply ? { adminReply: s.data.adminReply, repliedAt: new Date() } : {}),
    },
  });

  if (s.data.adminReply && ticket.customerId) {
    const conv = await db.chatConversation.findFirst({ where: { supportTicketId: ticket.id } });
    if (conv) {
      const msg = await db.chatMessage.create({
        data: {
          conversationId: conv.id,
          senderRole: 'ADMIN',
          senderId: req.adminId!,
          senderName: 'CureTrics Support',
          message: s.data.adminReply,
        },
      });
      const io = getSocketServer();
      if (io) io.to(`conv:${conv.id}`).emit('chat:message', msg);
    }
    await createNotification({
      recipientRole: 'CUSTOMER',
      recipientId: ticket.customerId,
      type: 'SUPPORT_REPLY',
      title: `Support reply on ${ticket.ticketCode || ticket.subject}`,
      body: s.data.adminReply.slice(0, 120),
      link: '/care/support',
      email: ticket.email,
    });
  }
  res.json(ticket);
}));

adminRouter.get('/admin/healthcare/chats', requireAdmin, wrap(async (_req, res) => {
  res.json(
    await db.chatConversation.findMany({
      include: {
        customer: { select: { fullName: true, email: true } },
        doctor: { select: { fullName: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 100,
    }),
  );
}));

// 26. Notifications Broadcast
adminRouter.post('/admin/healthcare/notifications/broadcast', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ title: z.string().min(2).max(150), body: z.string().min(5).max(1000) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter notification title and body.' });

  const customers = await db.customer.findMany({ select: { id: true } });
  if (customers.length) {
    await db.notification.createMany({
      data: customers.map((c) => ({
        recipientRole: 'CUSTOMER',
        recipientId: c.id,
        type: 'ANNOUNCEMENT',
        title: s.data.title,
        body: s.data.body,
        channels: ['IN_APP'],
      })),
    });
  }
  res.json({ sentCount: customers.length });
}));

// 29. Website & Platform Settings
adminRouter.get('/admin/healthcare/settings', requireAdmin, wrap(async (_req, res) => {
  const settings = await db.platformSettings.upsert({ where: { id: 'default' }, create: { id: 'default' }, update: {} });
  res.json(settings);
}));

adminRouter.put('/admin/healthcare/settings', requireAdmin, wrap(async (req, res) => {
  const s = z.object({
    brandName: z.string().min(2).max(120).optional(),
    tagline: z.string().min(2).max(180).optional(),
    supportPhone: z.string().max(40).optional(),
    whatsappNumber: z.string().max(40).optional(),
    supportEmail: z.string().max(120).optional(),
    emergencyNumber: z.string().min(2).max(20).optional(),
    defaultCommissionPct: z.number().min(0).max(50).optional(),
    cashOnRideEnabled: z.boolean().optional(),
    cashOnMedicineEnabled: z.boolean().optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid settings values.' });

  const updated = await db.platformSettings.upsert({
    where: { id: 'default' },
    create: { id: 'default', ...s.data },
    update: s.data,
  });
  await recordAuditLog({ actorRole: 'ADMIN', actorId: req.adminId!, action: 'SETTINGS_UPDATED', entityType: 'PlatformSettings', entityId: 'default', req });
  res.json(updated);
}));

// 30 & 31. Admin Roles, Permissions & Audit Logs
adminRouter.get('/admin/healthcare/roles', requireAdmin, wrap(async (_req, res) => {
  const [roles, permissions] = await Promise.all([
    db.role.findMany({ include: { permissions: { include: { permission: true } } }, orderBy: { name: 'asc' } }),
    db.permission.findMany({ orderBy: { module: 'asc' } }),
  ]);
  res.json({ roles, permissions });
}));

adminRouter.get('/admin/healthcare/audit-logs', requireAdmin, wrap(async (_req, res) => {
  res.json(await db.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 200 }));
}));
