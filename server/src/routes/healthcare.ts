import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { env } from '../lib/env.js';
import { requireCustomer, wrap } from '../lib/auth.js';
import { buildDirectionsUrl, haversineKm } from '../lib/geo.js';
import { createNotification } from '../lib/notify.js';
import { recordAuditLog } from '../lib/audit.js';

export const healthcareRouter = Router();

const bookingLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: env.isProd ? 30 : 200,
  standardHeaders: true,
  legacyHeaders: false,
});

const DEFAULT_TIME_SLOTS = [
  '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '12:00', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00',
];

healthcareRouter.get('/healthcare/specialties', wrap(async (_req, res) => {
  const [catalog, hospitals] = await Promise.all([
    db.specialty.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' }, include: { diseases: { where: { isActive: true } } } }),
    db.hospital.findMany({ where: { isApproved: true, isActive: true }, select: { specialties: true } }),
  ]);
  const hospitalSpecialties = [...new Set(hospitals.flatMap((h) => h.specialties))].sort();
  res.json({ catalog, activeHospitalSpecialties: hospitalSpecialties });
}));

healthcareRouter.get('/healthcare/diseases', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = await db.diseaseCategory.findMany({
    where: {
      isActive: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
              { symptoms: { has: q } },
            ],
          }
        : {}),
    },
    include: { specialty: true },
    orderBy: { name: 'asc' },
  });
  res.json(rows);
}));

healthcareRouter.get('/healthcare/pricing', wrap(async (_req, res) => {
  const rows = await db.priorityPricing.findMany({ orderBy: { priority: 'asc' } });
  res.json(rows);
}));

healthcareRouter.get('/healthcare/hospitals', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const city = String(req.query.city || '').trim();
  const specialty = String(req.query.specialty || '').trim();
  const emergencyOnly = req.query.emergency === 'true';
  const lat = req.query.lat ? Number(req.query.lat) : null;
  const lng = req.query.lng ? Number(req.query.lng) : null;

  const hospitals = await db.hospital.findMany({
    where: {
      isApproved: true,
      isActive: true,
      ...(emergencyOnly ? { emergencyCapable: true } : {}),
      ...(city ? { OR: [{ city: { contains: city, mode: 'insensitive' } }, { postalCode: { contains: city } }, { address: { contains: city, mode: 'insensitive' } }] } : {}),
      ...(specialty ? { OR: [{ specialties: { has: specialty } }, { doctors: { some: { isVerified: true, isActive: true, specialty: { contains: specialty, mode: 'insensitive' } } } }] } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { city: { contains: q, mode: 'insensitive' } },
              { address: { contains: q, mode: 'insensitive' } },
              { postalCode: { contains: q } },
              { specialties: { has: q } },
              { doctors: { some: { isVerified: true, isActive: true, OR: [{ fullName: { contains: q, mode: 'insensitive' } }, { specialty: { contains: q, mode: 'insensitive' } }] } } },
            ],
          }
        : {}),
    },
    include: {
      doctors: {
        where: { isVerified: true, isActive: true },
        select: {
          id: true,
          fullName: true,
          qualification: true,
          specialty: true,
          experienceYears: true,
          consultationFee: true,
          photoUrl: true,
          availableDays: true,
          ratingAvg: true,
          languages: true,
        },
      },
    },
    orderBy: { name: 'asc' },
    take: 60,
  });

  const enriched = hospitals.map((h) => {
    const distanceKm =
      lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng) && h.latitude != null && h.longitude != null
        ? haversineKm(lat, lng, h.latitude, h.longitude)
        : null;
    const minFee = h.doctors.length ? Math.min(...h.doctors.map((d) => d.consultationFee)) : null;
    return {
      ...h,
      distanceKm,
      minConsultationFee: minFee,
      directionsUrl: buildDirectionsUrl(h.latitude, h.longitude, `${h.name}, ${h.address}, ${h.city}`),
    };
  });

  if (lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng)) {
    enriched.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
  }

  res.json(enriched);
}));

healthcareRouter.get('/healthcare/hospitals/:id', wrap(async (req, res) => {
  const hospital = await db.hospital.findFirst({
    where: { id: String(req.params.id), isApproved: true, isActive: true },
    include: {
      doctors: {
        where: { isVerified: true, isActive: true },
        include: { availabilities: { where: { isActive: true, isApproved: true } } },
      },
    },
  });
  if (!hospital) return res.status(404).json({ error: 'Hospital not found or unavailable.' });
  res.json({
    ...hospital,
    directionsUrl: buildDirectionsUrl(hospital.latitude, hospital.longitude, `${hospital.name}, ${hospital.address}, ${hospital.city}`),
  });
}));

healthcareRouter.get('/healthcare/doctors', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const specialty = String(req.query.specialty || '').trim();
  const hospitalId = String(req.query.hospitalId || '').trim();

  const doctors = await db.doctor.findMany({
    where: {
      isVerified: true,
      isActive: true,
      hospital: { isApproved: true, isActive: true },
      ...(hospitalId ? { hospitalId } : {}),
      ...(specialty ? { specialty: { contains: specialty, mode: 'insensitive' } } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' } },
              { specialty: { contains: q, mode: 'insensitive' } },
              { qualification: { contains: q, mode: 'insensitive' } },
              { hospital: { name: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
    include: {
      hospital: {
        select: { id: true, name: true, address: true, city: true, state: true, postalCode: true, latitude: true, longitude: true },
      },
      availabilities: { where: { isActive: true, isApproved: true } },
    },
    orderBy: { fullName: 'asc' },
    take: 60,
  });
  res.json(doctors);
}));

healthcareRouter.get('/healthcare/doctors/:id', wrap(async (req, res) => {
  const doctor = await db.doctor.findFirst({
    where: { id: String(req.params.id), isVerified: true, isActive: true, hospital: { isApproved: true, isActive: true } },
    include: {
      hospital: { select: { id: true, name: true, address: true, city: true, state: true, postalCode: true, phone: true, latitude: true, longitude: true } },
      availabilities: { where: { isActive: true, isApproved: true } },
    },
  });
  if (!doctor) return res.status(404).json({ error: 'Doctor not found or unavailable.' });
  res.json(doctor);
}));

healthcareRouter.get('/healthcare/doctors/:id/slots', wrap(async (req, res) => {
  const doctorId = String(req.params.id);
  const dateStr = String(req.query.date || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return res.status(400).json({ error: 'Provide a valid date (YYYY-MM-DD).' });
  }

  const doctor = await db.doctor.findFirst({
    where: { id: doctorId, isVerified: true, isActive: true, hospital: { isApproved: true, isActive: true } },
    include: { availabilities: { where: { isActive: true, isApproved: true } } },
  });
  if (!doctor) return res.status(404).json({ error: 'Doctor not found.' });

  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);
  const dayName = dayStart.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });

  const [bookedAppointments, adminSlots] = await Promise.all([
    db.appointment.findMany({
      where: {
        doctorId,
        activeSlotKey: { not: null },
        scheduledAt: { gte: dayStart, lte: dayEnd },
      },
      select: { scheduledAt: true },
    }),
    db.appointmentSlot.findMany({
      where: { doctorId, slotDate: { gte: dayStart, lte: dayEnd } },
      orderBy: { startTime: 'asc' },
    }),
  ]);

  const bookedTimes = new Set(
    bookedAppointments.map((a) => a.scheduledAt.toISOString().slice(11, 16)),
  );

  const availForDay = doctor.availabilities.find((a) => a.dayOfWeek.toLowerCase() === dayName.toLowerCase());
  const dayAllowed =
    doctor.availableDays.length === 0 ||
    doctor.availableDays.some((d) => d.toLowerCase() === dayName.toLowerCase()) ||
    Boolean(availForDay);

  if (!dayAllowed && adminSlots.length === 0) {
    return res.json({ date: dateStr, dayName, available: false, slots: [] });
  }

  const baseTimes = adminSlots.length
    ? adminSlots.map((s) => ({ time: s.startTime, tier: s.tier, blocked: s.isBlocked || s.isBooked }))
    : DEFAULT_TIME_SLOTS.map((time) => ({
        time,
        tier: availForDay?.vipSlots.includes(time)
          ? ('HIGH' as const)
          : availForDay?.prioritySlots.includes(time)
            ? ('MEDIUM' as const)
            : ('LOW' as const),
        blocked: false,
      }));

  const slots = baseTimes.map((item) => ({
    time: item.time,
    tier: item.tier,
    booked: item.blocked || bookedTimes.has(item.time),
    isoDateTime: `${dateStr}T${item.time}:00.000Z`,
  }));

  res.json({ date: dateStr, dayName, available: true, slots });
}));

healthcareRouter.post('/healthcare/appointments', requireCustomer, bookingLimiter, wrap(async (req, res) => {
  const s = z.object({
    hospitalId: z.string(),
    doctorId: z.string(),
    scheduledAt: z.string().datetime(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
    diseaseCategory: z.string().max(120).optional(),
    symptoms: z.string().max(1000).optional(),
    notes: z.string().max(1000).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Check the doctor, appointment time, and priority.' });

  const date = new Date(s.data.scheduledAt);
  if (Number.isNaN(date.getTime()) || date <= new Date()) {
    return res.status(400).json({ error: 'Choose a future appointment date and time.' });
  }

  const doctor = await db.doctor.findFirst({
    where: {
      id: s.data.doctorId,
      hospitalId: s.data.hospitalId,
      isVerified: true,
      isActive: true,
      hospital: { isApproved: true, isActive: true },
    },
    include: { hospital: true },
  });
  if (!doctor) return res.status(404).json({ error: 'This doctor is not currently available for booking.' });

  const pricing = await db.priorityPricing.findUnique({ where: { priority: s.data.priority } });
  if (pricing && !pricing.enabled) {
    return res.status(400).json({ error: 'This booking priority level is currently disabled.' });
  }

  const priorityFee = pricing?.fee ?? 0;
  const totalAmount = doctor.consultationFee + priorityFee;
  const commissionAmount = Math.round((totalAmount * (doctor.hospital.commissionPercent || 10)) / 100);
  const activeSlotKey = `${doctor.id}:${date.toISOString()}`;
  const bookingCode = `CT-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const receiptNumber = `RCT-${Date.now().toString().slice(-6)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  try {
    const appointment = await db.$transaction(async (tx) => {
      const created = await tx.appointment.create({
        data: {
          bookingCode,
          receiptNumber,
          customerId: req.customerId!,
          hospitalId: s.data.hospitalId,
          doctorId: doctor.id,
          scheduledAt: date,
          activeSlotKey,
          priority: s.data.priority,
          priorityFee,
          consultationFee: doctor.consultationFee,
          totalAmount,
          commissionAmount,
          diseaseCategory: s.data.diseaseCategory ?? null,
          symptoms: s.data.symptoms ?? null,
          notes: s.data.notes ?? null,
          status: 'PENDING',
          paymentStatus: totalAmount === 0 ? 'CAPTURED' : 'CREATED',
        },
        include: {
          hospital: { select: { id: true, name: true, address: true, city: true, phone: true } },
          doctor: { select: { id: true, fullName: true, specialty: true, qualification: true } },
        },
      });
      return created;
    });

    const customer = await db.customer.findUnique({ where: { id: req.customerId! }, select: { email: true, fullName: true } });
    await createNotification({
      recipientRole: 'CUSTOMER',
      recipientId: req.customerId!,
      type: 'APPOINTMENT_CREATED',
      title: `Appointment ${appointment.bookingCode} requested`,
      body: `Your appointment request with ${doctor.fullName} at ${doctor.hospital.name} on ${date.toLocaleString()} is pending hospital confirmation.`,
      link: '/care/appointments',
      email: customer?.email,
    });

    await recordAuditLog({
      actorRole: 'CUSTOMER',
      actorId: req.customerId!,
      actorEmail: customer?.email,
      action: 'APPOINTMENT_CREATED',
      entityType: 'Appointment',
      entityId: appointment.id,
      details: { bookingCode, priority: s.data.priority, totalAmount },
      req,
    });

    res.status(201).json(appointment);
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') {
      return res.status(409).json({ error: 'That time slot was just booked. Please select another slot.' });
    }
    throw e;
  }
}));

healthcareRouter.get('/healthcare/appointments', requireCustomer, wrap(async (req, res) => {
  const rows = await db.appointment.findMany({
    where: { customerId: req.customerId },
    include: {
      hospital: { select: { id: true, name: true, address: true, city: true, phone: true, latitude: true, longitude: true } },
      doctor: { select: { id: true, fullName: true, specialty: true, qualification: true, consultationFee: true } },
    },
    orderBy: { scheduledAt: 'desc' },
  });
  res.json(rows);
}));

healthcareRouter.patch('/healthcare/appointments/:id/reschedule', requireCustomer, wrap(async (req, res) => {
  const s = z.object({ scheduledAt: z.string().datetime() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Provide a valid new appointment date and time.' });
  const newDate = new Date(s.data.scheduledAt);
  if (Number.isNaN(newDate.getTime()) || newDate <= new Date()) {
    return res.status(400).json({ error: 'Choose a future appointment slot.' });
  }

  const appt = await db.appointment.findFirst({
    where: { id: String(req.params.id), customerId: req.customerId },
    include: { doctor: true, hospital: true },
  });
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });
  if (!['PENDING', 'CONFIRMED'].includes(appt.status)) {
    return res.status(400).json({ error: 'Only pending or confirmed appointments can be rescheduled.' });
  }

  const newSlotKey = `${appt.doctorId}:${newDate.toISOString()}`;
  try {
    const updated = await db.appointment.update({
      where: { id: appt.id },
      data: { scheduledAt: newDate, activeSlotKey: newSlotKey, status: 'PENDING' },
      include: { hospital: true, doctor: true },
    });

    await createNotification({
      recipientRole: 'CUSTOMER',
      recipientId: req.customerId!,
      type: 'APPOINTMENT_RESCHEDULED',
      title: `Appointment ${appt.bookingCode} rescheduled`,
      body: `Rescheduled to ${newDate.toLocaleString()}. Awaiting hospital re-confirmation.`,
      link: '/care/appointments',
    });

    res.json(updated);
  } catch (e) {
    if ((e as { code?: string }).code === 'P2002') {
      return res.status(409).json({ error: 'Selected new slot is already booked.' });
    }
    throw e;
  }
}));

healthcareRouter.patch('/healthcare/appointments/:id/cancel', requireCustomer, wrap(async (req, res) => {
  const s = z.object({ reason: z.string().max(500).optional() }).safeParse(req.body || {});
  const reason = s.success ? s.data.reason : undefined;

  const appt = await db.appointment.findFirst({
    where: { id: String(req.params.id), customerId: req.customerId },
  });
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });
  if (['CANCELLED', 'COMPLETED', 'REFUNDED'].includes(appt.status)) {
    return res.status(400).json({ error: `Appointment is already ${appt.status.toLowerCase()}.` });
  }

  const result = await db.$transaction(async (tx) => {
    const paid = appt.paymentStatus === 'CAPTURED';
    const nextStatus = paid ? 'REFUND_PENDING' : 'CANCELLED';

    const updated = await tx.appointment.update({
      where: { id: appt.id },
      data: {
        status: nextStatus,
        activeSlotKey: null,
        cancelledAt: new Date(),
        cancellationNotes: reason ?? 'Cancelled by customer',
      },
    });

    if (paid && appt.paymentId) {
      await tx.refund.create({
        data: {
          paymentId: appt.paymentId,
          customerId: req.customerId!,
          amount: appt.totalAmount,
          reason: reason || 'Appointment cancelled by customer',
          status: 'PENDING',
        },
      });
      await tx.payment.update({
        where: { id: appt.paymentId },
        data: { status: 'REFUND_PENDING' },
      });
    }

    return updated;
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: req.customerId!,
    type: 'APPOINTMENT_CANCELLED',
    title: `Appointment ${appt.bookingCode} cancelled`,
    body: result.status === 'REFUND_PENDING' ? 'Your refund request has been queued for processing.' : 'Your appointment slot has been released.',
    link: '/care/appointments',
  });

  res.json(result);
}));

healthcareRouter.get('/healthcare/appointments/:id/receipt', requireCustomer, wrap(async (req, res) => {
  const appt = await db.appointment.findFirst({
    where: { id: String(req.params.id), customerId: req.customerId },
    include: {
      customer: { select: { fullName: true, email: true, phone: true } },
      hospital: { select: { name: true, address: true, city: true, state: true, postalCode: true, phone: true } },
      doctor: { select: { fullName: true, qualification: true, specialty: true } },
    },
  });
  if (!appt) return res.status(404).json({ error: 'Appointment not found.' });

  const payment = appt.paymentId ? await db.payment.findUnique({ where: { id: appt.paymentId } }) : null;
  res.json({
    receiptNumber: appt.receiptNumber || appt.bookingCode,
    bookingCode: appt.bookingCode,
    issuedAt: appt.createdAt,
    scheduledAt: appt.scheduledAt,
    status: appt.status,
    priority: appt.priority,
    customer: appt.customer,
    hospital: appt.hospital,
    doctor: appt.doctor,
    charges: {
      consultationFee: appt.consultationFee,
      priorityFee: appt.priorityFee,
      totalAmount: appt.totalAmount,
      currency: 'INR',
    },
    payment: payment
      ? {
          id: payment.id,
          gateway: payment.gateway,
          method: payment.method,
          status: payment.status,
          gatewayPaymentId: payment.gatewayPaymentId,
          verifiedAt: payment.verifiedAt,
        }
      : { status: appt.paymentStatus },
    note: 'Booking priority reflects scheduling assistance only and never medical urgency.',
  });
}));
