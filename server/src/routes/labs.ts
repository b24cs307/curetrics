import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { requireCustomer, wrap } from '../lib/auth.js';
import { buildDirectionsUrl, haversineKm } from '../lib/geo.js';
import { createNotification } from '../lib/notify.js';
import { streamPrivateFile } from '../lib/storage.js';

export const labsRouter = Router();

labsRouter.get('/healthcare/labs', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const city = String(req.query.city || '').trim();
  const lat = req.query.lat ? Number(req.query.lat) : null;
  const lng = req.query.lng ? Number(req.query.lng) : null;

  const labs = await db.laboratory.findMany({
    where: {
      isApproved: true,
      isActive: true,
      ...(city ? { OR: [{ city: { contains: city, mode: 'insensitive' } }, { postalCode: { contains: city } }] } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { city: { contains: q, mode: 'insensitive' } },
              { tests: { some: { isActive: true, name: { contains: q, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    },
    include: { tests: { where: { isActive: true }, orderBy: { price: 'asc' } } },
    orderBy: { name: 'asc' },
    take: 50,
  });

  res.json(
    labs.map((lab) => ({
      ...lab,
      distanceKm:
        lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng) && lab.latitude != null && lab.longitude != null
          ? haversineKm(lat, lng, lab.latitude, lab.longitude)
          : null,
      directionsUrl: buildDirectionsUrl(lab.latitude, lab.longitude, `${lab.name}, ${lab.address}, ${lab.city}`),
    })),
  );
}));

labsRouter.get('/healthcare/labs/:id', wrap(async (req, res) => {
  const lab = await db.laboratory.findFirst({
    where: { id: String(req.params.id), isApproved: true, isActive: true },
    include: { tests: { where: { isActive: true }, orderBy: [{ isPackage: 'desc' }, { name: 'asc' }] } },
  });
  if (!lab) return res.status(404).json({ error: 'Laboratory not found or unavailable.' });
  res.json({
    ...lab,
    directionsUrl: buildDirectionsUrl(lab.latitude, lab.longitude, `${lab.name}, ${lab.address}, ${lab.city}`),
  });
}));

labsRouter.get('/healthcare/lab-tests', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const packagesOnly = req.query.packages === 'true';

  const tests = await db.labTest.findMany({
    where: {
      isActive: true,
      laboratory: { isApproved: true, isActive: true },
      ...(packagesOnly ? { isPackage: true } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { category: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      laboratory: {
        select: { id: true, name: true, city: true, address: true, homeCollectionSupported: true, homeCollectionFee: true, serviceAreas: true },
      },
    },
    orderBy: [{ price: 'asc' }, { name: 'asc' }],
    take: 80,
  });
  res.json(tests);
}));

labsRouter.post('/healthcare/lab-bookings', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    laboratoryId: z.string(),
    testIds: z.array(z.string()).min(1),
    scheduledAt: z.string().datetime(),
    timeSlot: z.string().min(3).max(40),
    homeCollection: z.boolean().default(false),
    address: z.string().max(300).optional(),
    notes: z.string().max(500).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Select a laboratory, tests, date, and time slot.' });

  const lab = await db.laboratory.findFirst({
    where: { id: s.data.laboratoryId, isApproved: true, isActive: true },
    include: { tests: { where: { id: { in: s.data.testIds }, isActive: true } } },
  });
  if (!lab || lab.tests.length === 0) {
    return res.status(404).json({ error: 'Selected laboratory or tests are unavailable.' });
  }
  if (s.data.homeCollection) {
    if (!lab.homeCollectionSupported) {
      return res.status(400).json({ error: 'This laboratory does not support home sample collection.' });
    }
    if (!s.data.address || s.data.address.trim().length < 5) {
      return res.status(400).json({ error: 'Enter a complete home collection address.' });
    }
  }

  const testsFee = lab.tests.reduce((sum, t) => sum + (t.discountedPrice ?? t.price), 0);
  const collectionFee = s.data.homeCollection ? lab.homeCollectionFee : 0;
  const amount = testsFee + collectionFee;
  const bookingCode = `LAB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const booking = await db.labBooking.create({
    data: {
      bookingCode,
      customerId: req.customerId!,
      laboratoryId: lab.id,
      laboratoryName: lab.name,
      tests: lab.tests.map((t) => t.name),
      scheduledAt: new Date(s.data.scheduledAt),
      timeSlot: s.data.timeSlot,
      homeCollection: s.data.homeCollection,
      address: s.data.homeCollection ? s.data.address!.trim() : `${lab.address}, ${lab.city}`,
      testsFee,
      collectionFee,
      amount,
      notes: s.data.notes ?? null,
      status: 'PENDING',
      sampleStatus: 'SCHEDULED',
    },
    include: { laboratory: { select: { id: true, name: true, city: true, phone: true } } },
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: req.customerId!,
    type: 'LAB_BOOKED',
    title: `Lab booking ${booking.bookingCode} created`,
    body: `${lab.name} · ${lab.tests.length} test(s) scheduled for ${s.data.timeSlot}.`,
    link: '/care/labs',
  });

  res.status(201).json(booking);
}));

labsRouter.get('/healthcare/lab-bookings', requireCustomer, wrap(async (req, res) => {
  const rows = await db.labBooking.findMany({
    where: { customerId: req.customerId },
    include: {
      laboratory: { select: { id: true, name: true, address: true, city: true, phone: true } },
      sampleCollection: true,
      reports: true,
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(rows);
}));

labsRouter.patch('/healthcare/lab-bookings/:id/cancel', requireCustomer, wrap(async (req, res) => {
  const booking = await db.labBooking.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!booking) return res.status(404).json({ error: 'Lab booking not found.' });
  if (booking.status === 'COMPLETED' || booking.status === 'CANCELLED') {
    return res.status(400).json({ error: `Cannot cancel a ${booking.status.toLowerCase()} booking.` });
  }
  const updated = await db.labBooking.update({
    where: { id: booking.id },
    data: { status: 'CANCELLED' },
  });
  res.json(updated);
}));

labsRouter.get('/healthcare/lab-reports', requireCustomer, wrap(async (req, res) => {
  const reports = await db.labReport.findMany({
    where: { customerId: req.customerId },
    include: {
      laboratory: { select: { name: true, city: true } },
      labBooking: { select: { bookingCode: true, tests: true, scheduledAt: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(reports);
}));

labsRouter.get('/healthcare/lab-reports/:id/download', requireCustomer, wrap(async (req, res) => {
  const report = await db.labReport.findFirst({
    where: { id: String(req.params.id), customerId: req.customerId },
  });
  if (!report) return res.status(404).json({ error: 'Report not found.' });
  return streamPrivateFile(report.filePath, report.fileName, req, res);
}));
