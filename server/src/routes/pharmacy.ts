import crypto from 'node:crypto';
import multer from 'multer';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { requireCustomer, wrap } from '../lib/auth.js';
import { createNotification } from '../lib/notify.js';
import { hasValidDocumentSignature, storePrivateFile, streamPrivateFile } from '../lib/storage.js';

export const pharmacyRouter = Router();

const uploadPrescription = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (['.pdf', '.png', '.jpg', '.jpeg', '.webp'].includes(ext)) cb(null, true);
    else cb(new Error('Prescription must be a PDF or image (PNG/JPG/WEBP).'));
  },
});

pharmacyRouter.get('/healthcare/pharmacies', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const pharmacies = await db.pharmacy.findMany({
    where: {
      isApproved: true,
      isActive: true,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { city: { contains: q, mode: 'insensitive' } },
              { postalCode: { contains: q } },
            ],
          }
        : {}),
    },
    include: {
      medicines: { where: { isActive: true, stockQty: { gt: 0 } }, orderBy: { name: 'asc' }, take: 30 },
    },
    orderBy: { name: 'asc' },
    take: 50,
  });
  res.json(pharmacies);
}));

pharmacyRouter.get('/healthcare/medicines', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const pharmacyId = String(req.query.pharmacyId || '').trim();

  const medicines = await db.medicine.findMany({
    where: {
      isActive: true,
      pharmacy: { isApproved: true, isActive: true },
      ...(pharmacyId ? { pharmacyId } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { genericName: { contains: q, mode: 'insensitive' } },
              { category: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: {
      pharmacy: { select: { id: true, name: true, city: true, deliveryFee: true, freeDeliveryAbove: true } },
    },
    orderBy: { name: 'asc' },
    take: 80,
  });
  res.json(medicines);
}));

pharmacyRouter.post('/healthcare/prescriptions', requireCustomer, uploadPrescription.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Upload a prescription PDF or image.' });
  if (!hasValidDocumentSignature(req.file)) return res.status(400).json({ error: 'File content does not match extension.' });

  const pharmacyId = req.body?.pharmacyId ? String(req.body.pharmacyId) : null;
  const notes = req.body?.notes ? String(req.body.notes).slice(0, 1000) : null;
  const filePath = await storePrivateFile('prescriptions', req.file);

  const row = await db.prescription.create({
    data: {
      customerId: req.customerId!,
      pharmacyId,
      filePath,
      fileName: req.file.originalname,
      notes,
      status: 'UPLOADED',
    },
  });
  res.status(201).json(row);
}));

pharmacyRouter.get('/healthcare/prescriptions', requireCustomer, wrap(async (req, res) => {
  const rows = await db.prescription.findMany({
    where: { customerId: req.customerId },
    include: {
      doctor: { select: { fullName: true, specialty: true } },
      pharmacy: { select: { name: true, city: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(rows);
}));

pharmacyRouter.get('/healthcare/prescriptions/:id/download', requireCustomer, wrap(async (req, res) => {
  const row = await db.prescription.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!row || !row.filePath) return res.status(404).json({ error: 'Prescription file not found.' });
  return streamPrivateFile(row.filePath, row.fileName || `prescription-${row.id}`, req, res);
}));

pharmacyRouter.post('/healthcare/medicine-orders', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    pharmacyId: z.string(),
    deliveryAddress: z.string().min(5).max(300),
    prescriptionId: z.string().optional().nullable(),
    paymentMethod: z.enum(['ONLINE', 'CASH']).default('ONLINE'),
    items: z.array(z.object({ medicineId: z.string(), qty: z.number().int().min(1).max(50) })).min(1),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Select medicines and a valid delivery address.' });

  const pharmacy = await db.pharmacy.findFirst({ where: { id: s.data.pharmacyId, isApproved: true, isActive: true } });
  if (!pharmacy) return res.status(404).json({ error: 'Selected pharmacy is unavailable.' });

  const medIds = s.data.items.map((i) => i.medicineId);
  const dbMeds = await db.medicine.findMany({
    where: { id: { in: medIds }, pharmacyId: pharmacy.id, isActive: true },
  });
  if (dbMeds.length !== medIds.length) {
    return res.status(400).json({ error: 'One or more medicines are unavailable from this pharmacy.' });
  }

  let needsRx = false;
  let subtotal = 0;
  const orderItems: Array<{ medicineId: string; name: string; qty: number; price: number }> = [];

  for (const reqItem of s.data.items) {
    const med = dbMeds.find((m) => m.id === reqItem.medicineId)!;
    if (med.stockQty < reqItem.qty) {
      return res.status(400).json({ error: `Insufficient stock for ${med.name}.` });
    }
    if (med.requiresPrescription) needsRx = true;
    subtotal += med.price * reqItem.qty;
    orderItems.push({ medicineId: med.id, name: med.name, qty: reqItem.qty, price: med.price });
  }

  if (needsRx && !s.data.prescriptionId) {
    return res.status(400).json({ error: 'A valid prescription upload is required for prescription medicines.' });
  }

  const deliveryFee = subtotal >= pharmacy.freeDeliveryAbove ? 0 : pharmacy.deliveryFee;
  const totalAmount = subtotal + deliveryFee;
  const orderCode = `MED-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const order = await db.$transaction(async (tx) => {
    for (const item of orderItems) {
      await tx.medicine.update({
        where: { id: item.medicineId },
        data: { stockQty: { decrement: item.qty } },
      });
    }
    return tx.medicineOrder.create({
      data: {
        orderCode,
        customerId: req.customerId!,
        pharmacyId: pharmacy.id,
        prescriptionId: s.data.prescriptionId ?? null,
        deliveryAddress: s.data.deliveryAddress,
        items: orderItems,
        subtotal,
        deliveryFee,
        totalAmount,
        paymentMethod: s.data.paymentMethod,
        status: 'PENDING',
      },
      include: { pharmacy: { select: { name: true, phone: true, city: true } } },
    });
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: req.customerId!,
    type: 'MEDICINE_ORDER_PLACED',
    title: `Medicine order ${order.orderCode} placed`,
    body: `${pharmacy.name} received your order (₹${totalAmount}).`,
    link: '/care/pharmacy',
  });

  res.status(201).json(order);
}));

pharmacyRouter.get('/healthcare/medicine-orders', requireCustomer, wrap(async (req, res) => {
  const orders = await db.medicineOrder.findMany({
    where: { customerId: req.customerId },
    include: { pharmacy: { select: { name: true, city: true, phone: true } }, prescription: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(orders);
}));

pharmacyRouter.patch('/healthcare/medicine-orders/:id/cancel', requireCustomer, wrap(async (req, res) => {
  const order = await db.medicineOrder.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (!['PENDING', 'VERIFIED'].includes(order.status)) {
    return res.status(400).json({ error: 'Order can no longer be cancelled.' });
  }
  const updated = await db.medicineOrder.update({ where: { id: order.id }, data: { status: 'CANCELLED' } });
  res.json(updated);
}));

// Medicine Reminders & Taken Logs
pharmacyRouter.get('/healthcare/reminders', requireCustomer, wrap(async (req, res) => {
  const rows = await db.medicineReminder.findMany({
    where: { customerId: req.customerId },
    include: { logs: { orderBy: { createdAt: 'desc' }, take: 15 } },
    orderBy: { createdAt: 'desc' },
  });
  res.json(rows);
}));

pharmacyRouter.post('/healthcare/reminders', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    medicineName: z.string().min(1).max(120),
    prescribedDose: z.string().min(1).max(120),
    reminderTimes: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1).max(6),
    morningEnabled: z.boolean().optional().default(false),
    afternoonEnabled: z.boolean().optional().default(false),
    nightEnabled: z.boolean().optional().default(false),
    notes: z.string().max(400).optional().nullable(),
    startDate: z.string().datetime(),
    endDate: z.string().datetime().optional().nullable(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Complete the medicine name, prescribed dose, and reminder times.' });

  const row = await db.medicineReminder.create({
    data: {
      customerId: req.customerId!,
      medicineName: s.data.medicineName,
      prescribedDose: s.data.prescribedDose,
      reminderTimes: s.data.reminderTimes,
      morningEnabled: s.data.morningEnabled,
      afternoonEnabled: s.data.afternoonEnabled,
      nightEnabled: s.data.nightEnabled,
      notes: s.data.notes ?? null,
      startDate: new Date(s.data.startDate),
      endDate: s.data.endDate ? new Date(s.data.endDate) : null,
    },
  });
  res.status(201).json(row);
}));

pharmacyRouter.patch('/healthcare/reminders/:id', requireCustomer, wrap(async (req, res) => {
  const existing = await db.medicineReminder.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!existing) return res.status(404).json({ error: 'Reminder not found.' });
  const updated = await db.medicineReminder.update({
    where: { id: existing.id },
    data: {
      ...(typeof req.body?.active === 'boolean' ? { active: req.body.active } : {}),
      ...(req.body?.prescribedDose ? { prescribedDose: String(req.body.prescribedDose) } : {}),
    },
  });
  res.json(updated);
}));

pharmacyRouter.delete('/healthcare/reminders/:id', requireCustomer, wrap(async (req, res) => {
  const existing = await db.medicineReminder.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!existing) return res.status(404).json({ error: 'Reminder not found.' });
  await db.medicineReminder.delete({ where: { id: existing.id } });
  res.status(204).end();
}));

pharmacyRouter.post('/healthcare/reminders/:id/log', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    slotLabel: z.enum(['Morning', 'Afternoon', 'Night', 'Custom']).default('Custom'),
    status: z.enum(['TAKEN', 'SKIPPED']).default('TAKEN'),
  }).safeParse(req.body || {});
  if (!s.success) return res.status(400).json({ error: 'Invalid reminder log payload.' });

  const reminder = await db.medicineReminder.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!reminder) return res.status(404).json({ error: 'Reminder not found.' });

  const log = await db.medicineReminderLog.create({
    data: {
      reminderId: reminder.id,
      customerId: req.customerId!,
      slotLabel: s.data.slotLabel,
      scheduledFor: new Date(),
      takenAt: s.data.status === 'TAKEN' ? new Date() : null,
      status: s.data.status,
    },
  });
  res.status(201).json(log);
}));

pharmacyRouter.get('/healthcare/reminders/logs', requireCustomer, wrap(async (req, res) => {
  const logs = await db.medicineReminderLog.findMany({
    where: { customerId: req.customerId },
    include: { reminder: { select: { medicineName: true, prescribedDose: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.json(logs);
}));
