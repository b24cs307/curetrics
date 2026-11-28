import multer from 'multer';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { requirePartner, wrap } from '../lib/auth.js';
import { createNotification, getSocketServer } from '../lib/notify.js';
import { recordAuditLog } from '../lib/audit.js';
import { hasValidDocumentSignature, storePrivateFile } from '../lib/storage.js';

export const partnersRouter = Router();

const uploadReport = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.pdf', '.png', '.jpg', '.jpeg'].includes(ext)) cb(null, true);
    else cb(new Error('Report must be a PDF or image (PNG/JPG).'));
  },
});

// ===========================================================================
// 1. HOSPITAL DASHBOARD (/api/partner/hospital/*)
// ===========================================================================

partnersRouter.get('/partner/hospital/overview', requirePartner('HOSPITAL'), wrap(async (req, res) => {
  const hospitalId = req.partnerUser!.entityId;
  const [hospital, doctors, appointments, revenueAgg] = await Promise.all([
    db.hospital.findUnique({ where: { id: hospitalId } }),
    db.doctor.findMany({ where: { hospitalId }, orderBy: { createdAt: 'desc' } }),
    db.appointment.findMany({
      where: { hospitalId },
      include: {
        doctor: { select: { fullName: true, specialty: true } },
        customer: { select: { id: true, fullName: true, phone: true, consentMedicalHistory: true } },
      },
      orderBy: { scheduledAt: 'desc' },
      take: 100,
    }),
    db.appointment.aggregate({
      where: { hospitalId, paymentStatus: 'CAPTURED' },
      _sum: { consultationFee: true, totalAmount: true, commissionAmount: true },
      _count: true,
    }),
  ]);
  res.json({
    hospital,
    doctors,
    appointments,
    revenue: {
      paidCount: revenueAgg._count,
      grossRevenue: revenueAgg._sum.totalAmount || 0,
      consultationRevenue: revenueAgg._sum.consultationFee || 0,
      platformCommission: revenueAgg._sum.commissionAmount || 0,
    },
  });
}));

partnersRouter.put('/partner/hospital/profile', requirePartner('HOSPITAL'), wrap(async (req, res) => {
  const s = z.object({
    description: z.string().max(2000).optional(),
    phone: z.string().max(30).optional(),
    operatingHours: z.string().max(120).optional(),
    facilities: z.array(z.string()).optional(),
    departments: z.array(z.string()).optional(),
    specialties: z.array(z.string()).optional(),
    emergencyCapable: z.boolean().optional(),
    ambulanceAvailable: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid hospital profile update.' });

  const current = await db.hospital.findUnique({ where: { id: req.partnerUser!.entityId } });
  if (!current) return res.status(404).json({ error: 'Hospital not found.' });

  const updated = await db.hospital.update({
    where: { id: current.id },
    data: {
      ...s.data,
      isActive: s.data.isActive !== undefined ? current.isApproved && s.data.isActive : undefined,
    },
  });
  res.json(updated);
}));

partnersRouter.post('/partner/hospital/doctors', requirePartner('HOSPITAL'), wrap(async (req, res) => {
  const s = z.object({
    fullName: z.string().min(2).max(150),
    email: z.string().email().optional(),
    qualification: z.string().min(2).max(150),
    specialty: z.string().min(2).max(100),
    experienceYears: z.number().int().min(0).max(80),
    consultationFee: z.number().int().min(0),
    availableDays: z.array(z.string()).default(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete all doctor details.' });

  const doctor = await db.doctor.create({
    data: {
      hospitalId: req.partnerUser!.entityId,
      fullName: s.data.fullName,
      email: s.data.email?.toLowerCase() ?? null,
      qualification: s.data.qualification,
      specialty: s.data.specialty,
      experienceYears: s.data.experienceYears,
      consultationFee: s.data.consultationFee,
      availableDays: s.data.availableDays,
      isVerified: false,
      isActive: false,
    },
  });
  res.status(201).json(doctor);
}));

partnersRouter.patch('/partner/hospital/appointments/:id/status', requirePartner('HOSPITAL'), wrap(async (req, res) => {
  const s = z.object({
    status: z.enum(['CONFIRMED', 'REJECTED', 'COMPLETED']),
    rejectionReason: z.string().max(500).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid appointment status update.' });

  const appt = await db.appointment.findFirst({
    where: { id: String(req.params.id), hospitalId: req.partnerUser!.entityId },
    include: { doctor: true, hospital: true, customer: true },
  });
  if (!appt) return res.status(404).json({ error: 'Appointment not found for your hospital.' });
  if (s.data.status === 'REJECTED' && (!s.data.rejectionReason || s.data.rejectionReason.trim().length < 3)) {
    return res.status(400).json({ error: 'Provide a reason when rejecting an appointment.' });
  }

  const updated = await db.$transaction(async (tx) => {
    const releaseSlot = s.data.status === 'REJECTED';
    const nextStatus = releaseSlot && appt.paymentStatus === 'CAPTURED' ? 'REFUND_PENDING' : s.data.status;
    const row = await tx.appointment.update({
      where: { id: appt.id },
      data: {
        status: nextStatus,
        ...(releaseSlot ? { activeSlotKey: null, rejectionReason: s.data.rejectionReason } : {}),
        ...(s.data.status === 'CONFIRMED' ? { confirmedAt: new Date() } : {}),
        ...(s.data.status === 'COMPLETED' ? { completedAt: new Date() } : {}),
      },
    });
    if (releaseSlot && appt.paymentStatus === 'CAPTURED' && appt.paymentId) {
      await tx.refund.create({
        data: {
          paymentId: appt.paymentId,
          customerId: appt.customerId,
          amount: appt.totalAmount,
          reason: `Hospital rejected: ${s.data.rejectionReason}`,
          status: 'PENDING',
        },
      });
    }
    return row;
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: appt.customerId,
    type: `APPOINTMENT_${s.data.status}`,
    title: `Appointment ${appt.bookingCode} ${s.data.status.toLowerCase()}`,
    body:
      s.data.status === 'REJECTED'
        ? `${appt.hospital.name} could not confirm this slot: ${s.data.rejectionReason}`
        : `${appt.hospital.name} updated your appointment with ${appt.doctor.fullName} to ${s.data.status}.`,
    link: '/care/appointments',
    email: appt.customer.email,
  });

  await recordAuditLog({
    actorRole: 'HOSPITAL',
    actorId: req.partnerUser!.entityId,
    actorEmail: req.partnerUser!.email,
    action: `APPOINTMENT_${s.data.status}`,
    entityType: 'Appointment',
    entityId: appt.id,
    req,
  });

  res.json(updated);
}));

partnersRouter.post('/partner/hospital/slots', requirePartner('HOSPITAL'), wrap(async (req, res) => {
  const s = z.object({
    doctorId: z.string(),
    slotDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    tier: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('LOW'),
    isBlocked: z.boolean().default(false),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid slot definition.' });

  const doctor = await db.doctor.findFirst({ where: { id: s.data.doctorId, hospitalId: req.partnerUser!.entityId } });
  if (!doctor) return res.status(404).json({ error: 'Doctor not associated with your hospital.' });

  const slot = await db.appointmentSlot.upsert({
    where: {
      doctorId_hospitalId_slotDate_startTime: {
        doctorId: doctor.id,
        hospitalId: req.partnerUser!.entityId,
        slotDate: new Date(`${s.data.slotDate.slice(0, 10)}T00:00:00.000Z`),
        startTime: s.data.startTime,
      },
    },
    create: {
      doctorId: doctor.id,
      hospitalId: req.partnerUser!.entityId,
      slotDate: new Date(`${s.data.slotDate.slice(0, 10)}T00:00:00.000Z`),
      startTime: s.data.startTime,
      endTime: s.data.endTime,
      tier: s.data.tier,
      isBlocked: s.data.isBlocked,
    },
    update: { endTime: s.data.endTime, tier: s.data.tier, isBlocked: s.data.isBlocked },
  });
  res.status(201).json(slot);
}));

// ===========================================================================
// 2. DOCTOR DASHBOARD (/api/partner/doctor/*)
// ===========================================================================

partnersRouter.get('/partner/doctor/overview', requirePartner('DOCTOR'), wrap(async (req, res) => {
  const doctorId = req.partnerUser!.entityId;
  const [doctor, appointments, availabilities, conversations] = await Promise.all([
    db.doctor.findUnique({
      where: { id: doctorId },
      include: { hospital: { select: { id: true, name: true, city: true } }, assignments: { include: { hospital: true } } },
    }),
    db.appointment.findMany({
      where: { doctorId },
      include: {
        hospital: { select: { name: true } },
        customer: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            consentMedicalHistory: true,
            profile: { select: { bloodGroup: true, gender: true, allergies: true, chronicConditions: true, medicalHistorySummary: true } },
          },
        },
      },
      orderBy: { scheduledAt: 'asc' },
    }),
    db.doctorAvailability.findMany({ where: { doctorId } }),
    db.chatConversation.findMany({
      where: { doctorId, type: 'DOCTOR_PATIENT' },
      include: { customer: { select: { id: true, fullName: true } }, messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
      orderBy: { lastMessageAt: 'desc' },
    }),
  ]);

  // Respect patient medical history consent before returning sensitive profile notes
  const safeAppointments = appointments.map((a) => ({
    ...a,
    customer: {
      id: a.customer.id,
      fullName: a.customer.fullName,
      phone: a.customer.phone,
      consentMedicalHistory: a.customer.consentMedicalHistory,
      profile: a.customer.consentMedicalHistory ? a.customer.profile : null,
    },
  }));

  res.json({ doctor, appointments: safeAppointments, availabilities, conversations });
}));

partnersRouter.put('/partner/doctor/availability', requirePartner('DOCTOR'), wrap(async (req, res) => {
  const s = z.object({
    dayOfWeek: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    slotDurationMin: z.number().int().min(10).max(120).default(30),
    isActive: z.boolean().default(true),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid schedule window.' });

  const doctor = await db.doctor.findUnique({ where: { id: req.partnerUser!.entityId } });
  if (!doctor) return res.status(404).json({ error: 'Doctor profile not found.' });

  const row = await db.doctorAvailability.upsert({
    where: {
      doctorId_hospitalId_dayOfWeek: {
        doctorId: doctor.id,
        hospitalId: doctor.hospitalId,
        dayOfWeek: s.data.dayOfWeek,
      },
    },
    create: { ...s.data, doctorId: doctor.id, hospitalId: doctor.hospitalId, isApproved: true },
    update: s.data,
  });
  res.json(row);
}));

partnersRouter.post('/partner/doctor/prescriptions', requirePartner('DOCTOR'), wrap(async (req, res) => {
  const s = z.object({
    appointmentId: z.string(),
    notes: z.string().max(2000).optional(),
    medications: z.array(z.object({
      name: z.string().min(1),
      dosage: z.string().min(1),
      frequency: z.string().min(1),
      duration: z.string().min(1),
    })).min(1),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Add at least one prescribed medication.' });

  const appt = await db.appointment.findFirst({ where: { id: s.data.appointmentId, doctorId: req.partnerUser!.entityId } });
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const rx = await db.prescription.create({
    data: {
      customerId: appt.customerId,
      doctorId: req.partnerUser!.entityId,
      appointmentId: appt.id,
      notes: s.data.notes ?? null,
      medications: s.data.medications,
      status: 'VERIFIED',
      verifiedBy: req.partnerUser!.email,
      verifiedAt: new Date(),
    },
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: appt.customerId,
    type: 'PRESCRIPTION_ISSUED',
    title: 'New digital prescription received',
    body: `Your doctor shared a prescription for appointment ${appt.bookingCode}.`,
    link: '/care/pharmacy',
  });

  res.status(201).json(rx);
}));

partnersRouter.get('/partner/doctor/chat/:convId/messages', requirePartner('DOCTOR'), wrap(async (req, res) => {
  const conv = await db.chatConversation.findFirst({ where: { id: String(req.params.convId), doctorId: req.partnerUser!.entityId } });
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
  res.json(await db.chatMessage.findMany({ where: { conversationId: conv.id }, orderBy: { createdAt: 'asc' } }));
}));

partnersRouter.post('/partner/doctor/chat/:convId/messages', requirePartner('DOCTOR'), wrap(async (req, res) => {
  const s = z.object({ message: z.string().min(1).max(2000) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter a message.' });
  const conv = await db.chatConversation.findFirst({ where: { id: String(req.params.convId), doctorId: req.partnerUser!.entityId } });
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const doc = await db.doctor.findUnique({ where: { id: req.partnerUser!.entityId }, select: { fullName: true } });
  const msg = await db.$transaction(async (tx) => {
    const created = await tx.chatMessage.create({
      data: {
        conversationId: conv.id,
        senderRole: 'DOCTOR',
        senderId: req.partnerUser!.entityId,
        senderName: doc?.fullName || 'Doctor',
        message: s.data.message,
      },
    });
    await tx.chatConversation.update({ where: { id: conv.id }, data: { lastMessageAt: new Date() } });
    return created;
  });

  const io = getSocketServer();
  if (io) io.to(`conv:${conv.id}`).emit('chat:message', msg);

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: conv.customerId,
    type: 'DOCTOR_MESSAGE',
    title: `Reply from ${doc?.fullName || 'your doctor'}`,
    body: s.data.message.slice(0, 120),
    link: '/care/chat',
  });

  res.status(201).json(msg);
}));

// ===========================================================================
// 3. LABORATORY DASHBOARD (/api/partner/lab/*)
// ===========================================================================

partnersRouter.get('/partner/lab/overview', requirePartner('LABORATORY'), wrap(async (req, res) => {
  const laboratoryId = req.partnerUser!.entityId;
  const [lab, tests, bookings, reports] = await Promise.all([
    db.laboratory.findUnique({ where: { id: laboratoryId } }),
    db.labTest.findMany({ where: { laboratoryId }, orderBy: { createdAt: 'desc' } }),
    db.labBooking.findMany({
      where: { laboratoryId },
      include: { customer: { select: { fullName: true, phone: true, email: true } }, sampleCollection: true, reports: true },
      orderBy: { createdAt: 'desc' },
    }),
    db.labReport.findMany({ where: { laboratoryId }, orderBy: { createdAt: 'desc' }, take: 50 }),
  ]);
  res.json({ lab, tests, bookings, reports });
}));

partnersRouter.post('/partner/lab/tests', requirePartner('LABORATORY'), wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(160),
    category: z.string().default('Pathology'),
    description: z.string().max(1000).default(''),
    preparation: z.string().max(500).default(''),
    price: z.number().int().min(1),
    discountedPrice: z.number().int().min(1).optional().nullable(),
    isPackage: z.boolean().default(false),
    includedTests: z.array(z.string()).default([]),
    homeCollectionAvailable: z.boolean().default(true),
    turnaroundHours: z.number().int().min(1).max(240).default(24),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete all test details.' });

  const created = await db.labTest.create({
    data: { ...s.data, laboratoryId: req.partnerUser!.entityId },
  });
  res.status(201).json(created);
}));

partnersRouter.patch('/partner/lab/bookings/:id/sample', requirePartner('LABORATORY'), wrap(async (req, res) => {
  const s = z.object({
    status: z.enum(['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
    sampleStatus: z.enum(['SCHEDULED', 'STAFF_ASSIGNED', 'SAMPLE_COLLECTED', 'IN_LAB', 'REPORT_READY']),
    collectorName: z.string().max(120).optional(),
    collectorPhone: z.string().max(30).optional(),
    notes: z.string().max(500).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid sample status update.' });

  const booking = await db.labBooking.findFirst({
    where: { id: String(req.params.id), laboratoryId: req.partnerUser!.entityId },
    include: { customer: true },
  });
  if (!booking) return res.status(404).json({ error: 'Lab booking not found.' });

  const updated = await db.$transaction(async (tx) => {
    const b = await tx.labBooking.update({
      where: { id: booking.id },
      data: {
        sampleStatus: s.data.sampleStatus,
        ...(s.data.status ? { status: s.data.status } : {}),
      },
    });
    if (s.data.collectorName && s.data.collectorPhone) {
      await tx.sampleCollection.upsert({
        where: { labBookingId: booking.id },
        create: {
          labBookingId: booking.id,
          collectorName: s.data.collectorName,
          collectorPhone: s.data.collectorPhone,
          scheduledSlot: booking.timeSlot || 'Scheduled',
          status: s.data.sampleStatus,
          collectedAt: s.data.sampleStatus === 'SAMPLE_COLLECTED' ? new Date() : null,
          notes: s.data.notes ?? null,
        },
        update: {
          collectorName: s.data.collectorName,
          collectorPhone: s.data.collectorPhone,
          status: s.data.sampleStatus,
          collectedAt: s.data.sampleStatus === 'SAMPLE_COLLECTED' ? new Date() : undefined,
          notes: s.data.notes ?? undefined,
        },
      });
    }
    return b;
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: booking.customerId,
    type: 'LAB_SAMPLE_UPDATE',
    title: `Lab booking ${booking.bookingCode}: ${s.data.sampleStatus.replace(/_/g, ' ')}`,
    body: s.data.collectorName
      ? `Collector ${s.data.collectorName} (${s.data.collectorPhone}) assigned.`
      : `Sample status updated to ${s.data.sampleStatus}.`,
    link: '/care/labs',
    email: booking.customer.email,
  });

  res.json(updated);
}));

partnersRouter.post('/partner/lab/bookings/:id/report', requirePartner('LABORATORY'), uploadReport.single('report'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Upload a PDF or image lab report.' });
  if (!hasValidDocumentSignature(req.file)) return res.status(400).json({ error: 'Invalid report file signature.' });

  const booking = await db.labBooking.findFirst({
    where: { id: String(req.params.id), laboratoryId: req.partnerUser!.entityId },
    include: { customer: true },
  });
  if (!booking) return res.status(404).json({ error: 'Lab booking not found.' });

  const filePath = await storePrivateFile('lab-reports', req.file);
  const title = String(req.body?.title || `Lab Report - ${booking.bookingCode}`);
  const summary = req.body?.summary ? String(req.body.summary) : null;

  const report = await db.$transaction(async (tx) => {
    const r = await tx.labReport.create({
      data: {
        labBookingId: booking.id,
        customerId: booking.customerId,
        laboratoryId: req.partnerUser!.entityId,
        title,
        filePath,
        fileName: req.file!.originalname,
        mimeType: req.file!.mimetype,
        summary,
        uploadedBy: req.partnerUser!.email,
      },
    });
    await tx.labBooking.update({
      where: { id: booking.id },
      data: {
        status: 'COMPLETED',
        sampleStatus: 'REPORT_READY',
        reportUrl: `/api/healthcare/lab-reports/${r.id}/download`,
      },
    });
    return r;
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: booking.customerId,
    type: 'LAB_REPORT_READY',
    title: `Lab report ready for ${booking.bookingCode}`,
    body: `${title} is now available for secure download in your Medical Reports.`,
    link: '/care/reports',
    email: booking.customer.email,
  });

  res.status(201).json(report);
}));

// ===========================================================================
// 4. PHARMACY DASHBOARD (/api/partner/pharmacy/*)
// ===========================================================================

partnersRouter.get('/partner/pharmacy/overview', requirePartner('PHARMACY'), wrap(async (req, res) => {
  const pharmacyId = req.partnerUser!.entityId;
  const [pharmacy, medicines, prescriptions, orders] = await Promise.all([
    db.pharmacy.findUnique({ where: { id: pharmacyId } }),
    db.medicine.findMany({ where: { pharmacyId }, orderBy: { name: 'asc' } }),
    db.prescription.findMany({
      where: { OR: [{ pharmacyId }, { pharmacyId: null, status: 'UPLOADED' }] },
      include: { customer: { select: { fullName: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    db.medicineOrder.findMany({
      where: { pharmacyId },
      include: { customer: { select: { fullName: true, phone: true, email: true } }, prescription: true },
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  res.json({ pharmacy, medicines, prescriptions, orders });
}));

partnersRouter.post('/partner/pharmacy/medicines', requirePartner('PHARMACY'), wrap(async (req, res) => {
  const s = z.object({
    name: z.string().min(2).max(160),
    genericName: z.string().max(160).optional(),
    manufacturer: z.string().max(120).optional(),
    category: z.string().default('General'),
    dosageForm: z.string().default('Tablet'),
    strength: z.string().max(60).optional(),
    price: z.number().int().min(1),
    stockQty: z.number().int().min(0),
    requiresPrescription: z.boolean().default(false),
    description: z.string().max(600).default(''),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete medicine inventory details.' });

  const med = await db.medicine.create({
    data: { ...s.data, pharmacyId: req.partnerUser!.entityId },
  });
  res.status(201).json(med);
}));

partnersRouter.patch('/partner/pharmacy/medicines/:id', requirePartner('PHARMACY'), wrap(async (req, res) => {
  const existing = await db.medicine.findFirst({ where: { id: String(req.params.id), pharmacyId: req.partnerUser!.entityId } });
  if (!existing) return res.status(404).json({ error: 'Medicine not found.' });
  const updated = await db.medicine.update({
    where: { id: existing.id },
    data: {
      ...(typeof req.body?.stockQty === 'number' ? { stockQty: Math.max(0, req.body.stockQty) } : {}),
      ...(typeof req.body?.price === 'number' ? { price: Math.max(1, req.body.price) } : {}),
      ...(typeof req.body?.isActive === 'boolean' ? { isActive: req.body.isActive } : {}),
    },
  });
  res.json(updated);
}));

partnersRouter.patch('/partner/pharmacy/prescriptions/:id', requirePartner('PHARMACY'), wrap(async (req, res) => {
  const s = z.object({ status: z.enum(['VERIFIED', 'REJECTED', 'DISPENSED']) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid prescription status.' });

  const rx = await db.prescription.update({
    where: { id: String(req.params.id) },
    data: {
      pharmacyId: req.partnerUser!.entityId,
      status: s.data.status,
      verifiedBy: req.partnerUser!.email,
      verifiedAt: new Date(),
    },
  });
  res.json(rx);
}));

partnersRouter.patch('/partner/pharmacy/orders/:id/status', requirePartner('PHARMACY'), wrap(async (req, res) => {
  const s = z.object({
    status: z.enum(['VERIFIED', 'PACKING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED']),
    trackingNotes: z.string().max(400).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid order status.' });

  const order = await db.medicineOrder.findFirst({
    where: { id: String(req.params.id), pharmacyId: req.partnerUser!.entityId },
    include: { customer: true },
  });
  if (!order) return res.status(404).json({ error: 'Order not found.' });

  const updated = await db.medicineOrder.update({
    where: { id: order.id },
    data: { status: s.data.status, trackingNotes: s.data.trackingNotes ?? order.trackingNotes },
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: order.customerId,
    type: 'MEDICINE_ORDER_UPDATE',
    title: `Order ${order.orderCode}: ${s.data.status.replace(/_/g, ' ')}`,
    body: s.data.trackingNotes || `Your medicine order status is now ${s.data.status}.`,
    link: '/care/pharmacy',
    email: order.customer.email,
  });

  res.json(updated);
}));
