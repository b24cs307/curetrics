import crypto from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { env, getIntegrationStatus } from '../lib/env.js';
import { optionalCustomer, requireCustomer, wrap } from '../lib/auth.js';
import { buildDirectionsUrl, haversineKm } from '../lib/geo.js';
import { createNotification, getSocketServer } from '../lib/notify.js';

export const supportRouter = Router();

const emergencyLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: env.isProd ? 25 : 200,
  standardHeaders: true,
  legacyHeaders: false,
});

supportRouter.get('/healthcare/config', wrap(async (_req, res) => {
  const settings = await db.platformSettings.findUnique({ where: { id: 'default' } });
  res.json({
    brandName: settings?.brandName || 'CureTrics Healthcare',
    tagline: settings?.tagline || 'Your Health. Our Priority.',
    supportPhone: settings?.supportPhone || '',
    whatsappNumber: settings?.whatsappNumber || '',
    supportEmail: settings?.supportEmail || '',
    emergencyNumber: settings?.emergencyNumber || '112',
    cashOnRideEnabled: settings?.cashOnRideEnabled ?? true,
    cashOnMedicineEnabled: settings?.cashOnMedicineEnabled ?? false,
    integrations: getIntegrationStatus(),
    googleMapsClientKey: process.env.VITE_GOOGLE_MAPS_API_KEY || '',
  });
}));

// Emergency SOS (accessible without appointment or payment)
supportRouter.post('/healthcare/emergency', emergencyLimiter, optionalCustomer, wrap(async (req, res) => {
  const s = z.object({
    latitude: z.number().optional().nullable(),
    longitude: z.number().optional().nullable(),
    addressText: z.string().max(300).optional().nullable(),
    contactPhone: z.string().max(30).optional().nullable(),
    customerName: z.string().max(120).optional().nullable(),
    ambulanceRequested: z.boolean().optional().default(false),
    sharedWithContact: z.boolean().optional().default(false),
    notes: z.string().max(500).optional().nullable(),
  }).safeParse(req.body || {});
  if (!s.success) return res.status(400).json({ error: 'Invalid emergency details.' });

  const emergencyHospitals = await db.hospital.findMany({
    where: { isApproved: true, isActive: true, emergencyCapable: true },
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      state: true,
      postalCode: true,
      phone: true,
      latitude: true,
      longitude: true,
      ambulanceAvailable: true,
    },
    take: 25,
  });

  const { latitude, longitude } = s.data;
  const rankedHospitals = emergencyHospitals
    .map((h) => ({
      ...h,
      distanceKm:
        latitude != null && longitude != null && h.latitude != null && h.longitude != null
          ? haversineKm(latitude, longitude, h.latitude, h.longitude)
          : null,
      directionsUrl: buildDirectionsUrl(h.latitude, h.longitude, `${h.name}, ${h.address}, ${h.city}`),
    }))
    .sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));

  const nearest = rankedHospitals[0] ?? null;

  const record = await db.emergencyRequest.create({
    data: {
      customerId: req.customerId ?? null,
      customerName: s.data.customerName ?? null,
      latitude: latitude ?? null,
      longitude: longitude ?? null,
      addressText: s.data.addressText ?? null,
      contactPhone: s.data.contactPhone ?? null,
      nearestHospitalId: nearest?.id ?? null,
      ambulanceRequested: Boolean(s.data.ambulanceRequested),
      sharedWithContact: Boolean(s.data.sharedWithContact),
      notes: s.data.notes ?? null,
      status: 'RECEIVED',
    },
  });

  const io = getSocketServer();
  if (io) {
    io.to('ADMIN:ALL').emit('emergency:new', { id: record.id, createdAt: record.createdAt, nearestHospital: nearest?.name });
  }

  const settings = await db.platformSettings.findUnique({ where: { id: 'default' } });
  const emergencyNumber = settings?.emergencyNumber || '112';

  res.status(201).json({
    id: record.id,
    status: record.status,
    ambulanceDispatched: false,
    emergencyNumber,
    nearbyHospitals: rankedHospitals.slice(0, 8),
    shareLocationUrl:
      latitude != null && longitude != null ? `https://www.google.com/maps?q=${latitude},${longitude}` : null,
    message: `Emergency request recorded. No ambulance has been dispatched until confirmed by a provider. Call ${emergencyNumber} immediately for urgent medical help.`,
  });
}));

supportRouter.get('/healthcare/emergency/nearby', wrap(async (req, res) => {
  const lat = req.query.lat ? Number(req.query.lat) : null;
  const lng = req.query.lng ? Number(req.query.lng) : null;
  const hospitals = await db.hospital.findMany({
    where: { isApproved: true, isActive: true, emergencyCapable: true },
    select: {
      id: true,
      name: true,
      address: true,
      city: true,
      phone: true,
      latitude: true,
      longitude: true,
      ambulanceAvailable: true,
    },
    take: 25,
  });

  const ranked = hospitals
    .map((h) => ({
      ...h,
      distanceKm:
        lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng) && h.latitude != null && h.longitude != null
          ? haversineKm(lat, lng, h.latitude, h.longitude)
          : null,
      directionsUrl: buildDirectionsUrl(h.latitude, h.longitude, `${h.name}, ${h.address}, ${h.city}`),
    }))
    .sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));

  res.json(ranked);
}));

// Customer Care Tickets
supportRouter.post('/healthcare/tickets', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    category: z.enum(['BOOKING', 'PAYMENT', 'REFUND', 'HOSPITAL', 'LAB', 'RIDE', 'PHARMACY', 'GENERAL']).default('GENERAL'),
    subject: z.string().min(3).max(160),
    message: z.string().min(10).max(4000),
    relatedEntityId: z.string().optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete subject and message (at least 10 characters).' });

  const customer = await db.customer.findUnique({ where: { id: req.customerId! }, select: { email: true, fullName: true } });
  const ticketCode = `TKT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  const ticket = await db.$transaction(async (tx) => {
    const t = await tx.supportTicket.create({
      data: {
        ticketCode,
        customerId: req.customerId!,
        email: customer!.email,
        category: s.data.category,
        relatedEntityId: s.data.relatedEntityId ?? null,
        subject: s.data.subject,
        message: s.data.message,
        status: 'New',
      },
    });
    const conv = await tx.chatConversation.create({
      data: {
        type: 'CUSTOMER_CARE',
        customerId: req.customerId!,
        supportTicketId: t.id,
        subject: `[${ticketCode}] ${s.data.subject}`,
      },
    });
    await tx.chatMessage.create({
      data: {
        conversationId: conv.id,
        senderRole: 'CUSTOMER',
        senderId: req.customerId!,
        senderName: customer!.fullName,
        message: s.data.message,
      },
    });
    return t;
  });

  res.status(201).json(ticket);
}));

supportRouter.get('/healthcare/tickets', requireCustomer, wrap(async (req, res) => {
  const rows = await db.supportTicket.findMany({
    where: { customerId: req.customerId },
    orderBy: { createdAt: 'desc' },
  });
  res.json(rows);
}));

// Doctor-Patient & Customer Care Chat
supportRouter.get('/healthcare/chat/conversations', requireCustomer, wrap(async (req, res) => {
  const rows = await db.chatConversation.findMany({
    where: { customerId: req.customerId },
    include: {
      doctor: { select: { id: true, fullName: true, specialty: true } },
      hospital: { select: { id: true, name: true } },
      supportTicket: { select: { id: true, ticketCode: true, status: true, category: true } },
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: { lastMessageAt: 'desc' },
  });
  res.json(rows);
}));

supportRouter.post('/healthcare/chat/conversations', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    type: z.enum(['DOCTOR_PATIENT', 'CUSTOMER_CARE']),
    doctorId: z.string().optional(),
    appointmentId: z.string().optional(),
    subject: z.string().min(2).max(160).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid chat conversation request.' });

  if (s.data.type === 'DOCTOR_PATIENT') {
    if (!s.data.doctorId) return res.status(400).json({ error: 'Select a doctor for consultation chat.' });
    const hasAppt = await db.appointment.findFirst({
      where: {
        customerId: req.customerId!,
        doctorId: s.data.doctorId,
        status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
      },
    });
    if (!hasAppt) {
      return res.status(403).json({ error: 'Book an appointment with this doctor to unlock private consultation chat.' });
    }
    const existing = await db.chatConversation.findFirst({
      where: { customerId: req.customerId!, doctorId: s.data.doctorId, type: 'DOCTOR_PATIENT' },
      include: { doctor: { select: { id: true, fullName: true, specialty: true } }, hospital: { select: { id: true, name: true } } },
    });
    if (existing) return res.json(existing);

    const doc = await db.doctor.findUnique({ where: { id: s.data.doctorId } });
    const created = await db.chatConversation.create({
      data: {
        type: 'DOCTOR_PATIENT',
        customerId: req.customerId!,
        doctorId: s.data.doctorId,
        hospitalId: doc?.hospitalId ?? null,
        appointmentId: s.data.appointmentId ?? hasAppt.id,
        subject: s.data.subject || `Consultation with ${doc?.fullName || 'Doctor'}`,
      },
      include: { doctor: { select: { id: true, fullName: true, specialty: true } }, hospital: { select: { id: true, name: true } } },
    });
    return res.status(201).json(created);
  }

  const existingSupport = await db.chatConversation.findFirst({
    where: { customerId: req.customerId!, type: 'CUSTOMER_CARE', status: 'OPEN' },
    orderBy: { lastMessageAt: 'desc' },
  });
  if (existingSupport) return res.json(existingSupport);

  const created = await db.chatConversation.create({
    data: {
      type: 'CUSTOMER_CARE',
      customerId: req.customerId!,
      subject: s.data.subject || 'CureTrics Customer Care',
    },
  });
  res.status(201).json(created);
}));

supportRouter.get('/healthcare/chat/conversations/:id/messages', requireCustomer, wrap(async (req, res) => {
  const conv = await db.chatConversation.findFirst({
    where: { id: String(req.params.id), customerId: req.customerId },
  });
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const messages = await db.chatMessage.findMany({
    where: { conversationId: conv.id },
    orderBy: { createdAt: 'asc' },
  });
  res.json(messages);
}));

supportRouter.post('/healthcare/chat/conversations/:id/messages', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    message: z.string().min(1).max(2000),
    attachmentUrl: z.string().max(500).optional(),
    attachmentName: z.string().max(200).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter a message.' });

  const conv = await db.chatConversation.findFirst({
    where: { id: String(req.params.id), customerId: req.customerId },
  });
  if (!conv) return res.status(404).json({ error: 'Conversation not found.' });

  const customer = await db.customer.findUnique({ where: { id: req.customerId! }, select: { fullName: true } });

  const msg = await db.$transaction(async (tx) => {
    const created = await tx.chatMessage.create({
      data: {
        conversationId: conv.id,
        senderRole: 'CUSTOMER',
        senderId: req.customerId!,
        senderName: customer?.fullName || 'Patient',
        message: s.data.message,
        attachmentUrl: s.data.attachmentUrl ?? null,
        attachmentName: s.data.attachmentName ?? null,
      },
    });
    await tx.chatConversation.update({ where: { id: conv.id }, data: { lastMessageAt: new Date() } });
    return created;
  });

  const io = getSocketServer();
  if (io) {
    io.to(`conv:${conv.id}`).emit('chat:message', msg);
  }

  if (conv.doctorId) {
    await createNotification({
      recipientRole: 'DOCTOR',
      recipientId: conv.doctorId,
      type: 'CHAT_MESSAGE',
      title: `New message from ${customer?.fullName || 'Patient'}`,
      body: s.data.message.slice(0, 120),
      link: '/doctor/dashboard',
    });
  }

  res.status(201).json(msg);
}));

// Customer Notifications
supportRouter.get('/healthcare/notifications', requireCustomer, wrap(async (req, res) => {
  const rows = await db.notification.findMany({
    where: { recipientRole: 'CUSTOMER', recipientId: req.customerId },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(rows);
}));

supportRouter.patch('/healthcare/notifications/:id/read', requireCustomer, wrap(async (req, res) => {
  const row = await db.notification.updateMany({
    where: { id: String(req.params.id), recipientRole: 'CUSTOMER', recipientId: req.customerId },
    data: { isRead: true },
  });
  res.json({ updated: row.count });
}));

supportRouter.patch('/healthcare/notifications/read-all', requireCustomer, wrap(async (req, res) => {
  const row = await db.notification.updateMany({
    where: { recipientRole: 'CUSTOMER', recipientId: req.customerId, isRead: false },
    data: { isRead: true },
  });
  res.json({ updated: row.count });
}));
