import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { env } from '../lib/env.js';
import { requireCustomer, wrap } from '../lib/auth.js';
import { getRazorpayClient, verifyRazorpaySignature, verifyRazorpayWebhookSignature } from '../lib/razorpay.js';
import { createNotification } from '../lib/notify.js';
import { recordAuditLog } from '../lib/audit.js';

export const paymentsRouter = Router();

async function resolvePayableEntity(entityType: 'APPOINTMENT' | 'LAB_BOOKING' | 'RIDE' | 'MEDICINE_ORDER', entityId: string, customerId: string) {
  if (entityType === 'APPOINTMENT') {
    const row = await db.appointment.findFirst({ where: { id: entityId, customerId } });
    if (!row) return null;
    return { amount: row.totalAmount || row.consultationFee + row.priorityFee, alreadyPaid: row.paymentStatus === 'CAPTURED', label: `Appointment ${row.bookingCode}` };
  }
  if (entityType === 'LAB_BOOKING') {
    const row = await db.labBooking.findFirst({ where: { id: entityId, customerId } });
    if (!row) return null;
    return { amount: row.amount, alreadyPaid: row.paymentStatus === 'CAPTURED', label: `Lab booking ${row.bookingCode}` };
  }
  if (entityType === 'RIDE') {
    const row = await db.ride.findFirst({ where: { id: entityId, customerId } });
    if (!row) return null;
    return { amount: row.estimatedAmount || 0, alreadyPaid: row.paymentStatus === 'CAPTURED', label: `Hospital ride ${row.bookingCode}` };
  }
  const row = await db.medicineOrder.findFirst({ where: { id: entityId, customerId } });
  if (!row) return null;
  return { amount: row.totalAmount, alreadyPaid: row.paymentStatus === 'CAPTURED', label: `Medicine order ${row.orderCode}` };
}

async function markEntityPaid(
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  entityType: 'APPOINTMENT' | 'LAB_BOOKING' | 'RIDE' | 'MEDICINE_ORDER',
  entityId: string,
  paymentId: string,
) {
  if (entityType === 'APPOINTMENT') {
    await tx.appointment.update({ where: { id: entityId }, data: { paymentStatus: 'CAPTURED', paymentId } });
  } else if (entityType === 'LAB_BOOKING') {
    await tx.labBooking.update({ where: { id: entityId }, data: { paymentStatus: 'CAPTURED', paymentId } });
  } else if (entityType === 'RIDE') {
    await tx.ride.update({ where: { id: entityId }, data: { paymentStatus: 'CAPTURED', paymentId } });
  } else if (entityType === 'MEDICINE_ORDER') {
    await tx.medicineOrder.update({ where: { id: entityId }, data: { paymentStatus: 'CAPTURED', paymentId } });
  }
}

paymentsRouter.post('/payments/create-order', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    entityType: z.enum(['APPOINTMENT', 'LAB_BOOKING', 'RIDE', 'MEDICINE_ORDER']),
    entityId: z.string(),
    method: z.enum(['RAZORPAY', 'UPI', 'CARD', 'NETBANKING', 'CASH']).default('RAZORPAY'),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid payment order request.' });

  const target = await resolvePayableEntity(s.data.entityType, s.data.entityId, req.customerId!);
  if (!target) return res.status(404).json({ error: 'Payable record not found.' });
  if (target.alreadyPaid) return res.status(409).json({ error: 'Payment has already been completed for this booking.' });

  if (s.data.method === 'CASH') {
    const settings = await db.platformSettings.findUnique({ where: { id: 'default' } });
    const cashAllowed =
      (s.data.entityType === 'RIDE' && (settings?.cashOnRideEnabled ?? true)) ||
      (s.data.entityType === 'MEDICINE_ORDER' && (settings?.cashOnMedicineEnabled ?? false));
    if (!cashAllowed) {
      return res.status(400).json({ error: 'Cash payment is not enabled for this service.' });
    }
    const payment = await db.payment.create({
      data: {
        receiptNumber: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        customerId: req.customerId!,
        entityType: s.data.entityType,
        entityId: s.data.entityId,
        amount: target.amount,
        method: 'CASH',
        gateway: 'CASH',
        status: 'AUTHORIZED',
        metadata: { label: target.label },
      },
    });
    return res.status(201).json({ mode: 'CASH', payment });
  }

  const rzp = getRazorpayClient();
  if (!rzp) {
    if (env.isProd) {
      return res.status(503).json({ error: 'Razorpay payment gateway is not configured on the server.' });
    }
    // Development test order (requires explicit /payments/verify-dev in non-production)
    const devOrderId = `order_dev_${crypto.randomBytes(6).toString('hex')}`;
    const payment = await db.payment.create({
      data: {
        receiptNumber: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        customerId: req.customerId!,
        entityType: s.data.entityType,
        entityId: s.data.entityId,
        amount: target.amount,
        method: s.data.method,
        gateway: 'DEV_TEST',
        gatewayOrderId: devOrderId,
        status: 'CREATED',
        metadata: { label: target.label, note: 'Development sandbox order; Razorpay keys not configured.' },
      },
    });
    return res.status(201).json({
      mode: 'DEV_TEST',
      paymentId: payment.id,
      orderId: devOrderId,
      amountPaise: target.amount * 100,
      currency: 'INR',
      label: target.label,
    });
  }

  const order = await rzp.orders.create({
    amount: Math.max(100, target.amount * 100),
    currency: 'INR',
    receipt: `ct_${s.data.entityId.slice(0, 20)}`,
    notes: { entityType: s.data.entityType, entityId: s.data.entityId, customerId: req.customerId! },
  });

  const payment = await db.payment.create({
    data: {
      receiptNumber: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      customerId: req.customerId!,
      entityType: s.data.entityType,
      entityId: s.data.entityId,
      amount: target.amount,
      method: s.data.method,
      gateway: 'RAZORPAY',
      gatewayOrderId: order.id,
      status: 'CREATED',
      metadata: { label: target.label },
    },
  });

  res.status(201).json({
    mode: 'RAZORPAY',
    keyId: env.razorpayKeyId,
    paymentId: payment.id,
    orderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    label: target.label,
  });
}));

paymentsRouter.post('/payments/verify', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    paymentId: z.string(),
    razorpayOrderId: z.string(),
    razorpayPaymentId: z.string().optional(),
    razorpaySignature: z.string().optional(),
    simulateResult: z.enum(['SUCCESS', 'FAILED']).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid payment verification payload.' });

  const payment = await db.payment.findFirst({
    where: { id: s.data.paymentId, customerId: req.customerId, gatewayOrderId: s.data.razorpayOrderId },
  });
  if (!payment) return res.status(404).json({ error: 'Payment order not found.' });
  if (payment.status === 'CAPTURED') return res.json({ verified: true, payment });

  if (payment.gateway === 'DEV_TEST') {
    if (env.isProd) return res.status(403).json({ error: 'Test payment mode is disabled in production.' });
    if (s.data.simulateResult === 'FAILED') {
      const failed = await db.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
      return res.status(400).json({ error: 'Payment declined in sandbox simulation.', payment: failed });
    }
    const devPayId = s.data.razorpayPaymentId || `pay_dev_${crypto.randomBytes(6).toString('hex')}`;
    const updated = await db.$transaction(async (tx) => {
      const p = await tx.payment.update({
        where: { id: payment.id },
        data: { gatewayPaymentId: devPayId, status: 'CAPTURED', verifiedAt: new Date() },
      });
      await markEntityPaid(tx, payment.entityType, payment.entityId, p.id);
      return p;
    });
    await createNotification({
      recipientRole: 'CUSTOMER',
      recipientId: req.customerId!,
      type: 'PAYMENT_CONFIRMED',
      title: `Payment ${updated.receiptNumber} confirmed`,
      body: `INR ${updated.amount} received via sandbox test mode.`,
      link: '/care/appointments',
    });
    return res.json({ verified: true, payment: updated });
  }

  if (!s.data.razorpayPaymentId || !s.data.razorpaySignature) {
    return res.status(400).json({ error: 'Missing Razorpay payment ID or signature.' });
  }

  const valid = verifyRazorpaySignature({
    orderId: s.data.razorpayOrderId,
    paymentId: s.data.razorpayPaymentId,
    signature: s.data.razorpaySignature,
  });
  if (!valid) {
    await db.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
    return res.status(400).json({ error: 'Payment signature verification failed.' });
  }

  const updated = await db.$transaction(async (tx) => {
    const p = await tx.payment.update({
      where: { id: payment.id },
      data: {
        gatewayPaymentId: s.data.razorpayPaymentId!,
        gatewaySignature: s.data.razorpaySignature!,
        status: 'CAPTURED',
        verifiedAt: new Date(),
      },
    });
    await markEntityPaid(tx, payment.entityType, payment.entityId, p.id);
    return p;
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: req.customerId!,
    type: 'PAYMENT_CONFIRMED',
    title: `Payment ${updated.receiptNumber} confirmed`,
    body: `INR ${updated.amount} payment verified successfully.`,
    link: '/care/appointments',
  });

  res.json({ verified: true, payment: updated });
}));

paymentsRouter.post('/payments/webhook', wrap(async (req, res) => {
  const sig = String(req.headers['x-razorpay-signature'] || '');
  const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody || JSON.stringify(req.body);
  if (!sig || !verifyRazorpayWebhookSignature(rawBody, sig)) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }

  const event = req.body?.event as string | undefined;
  const entity = req.body?.payload?.payment?.entity as { id?: string; order_id?: string; status?: string } | undefined;

  if (entity?.order_id) {
    const payment = await db.payment.findUnique({ where: { gatewayOrderId: entity.order_id } });
    if (payment) {
      if (event === 'payment.captured' && payment.status !== 'CAPTURED') {
        await db.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: payment.id },
            data: { gatewayPaymentId: entity.id ?? payment.gatewayPaymentId, status: 'CAPTURED', verifiedAt: new Date() },
          });
          await markEntityPaid(tx, payment.entityType, payment.entityId, payment.id);
        });
      } else if (event === 'payment.failed' && payment.status === 'CREATED') {
        await db.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
      }
      await recordAuditLog({
        actorRole: 'WEBHOOK',
        actorId: 'razorpay',
        action: `WEBHOOK_${event || 'EVENT'}`,
        entityType: 'Payment',
        entityId: payment.id,
      });
    }
  }

  res.json({ ok: true });
}));

paymentsRouter.get('/payments/my', requireCustomer, wrap(async (req, res) => {
  const rows = await db.payment.findMany({
    where: { customerId: req.customerId },
    include: { refunds: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(rows);
}));

paymentsRouter.post('/payments/:id/refund', requireCustomer, wrap(async (req, res) => {
  const s = z.object({ reason: z.string().min(5).max(500) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Provide a reason for the refund request.' });

  const payment = await db.payment.findFirst({
    where: { id: String(req.params.id), customerId: req.customerId, status: 'CAPTURED' },
  });
  if (!payment) return res.status(404).json({ error: 'Eligible captured payment not found.' });

  const existing = await db.refund.findFirst({ where: { paymentId: payment.id, status: { in: ['PENDING', 'APPROVED', 'PROCESSED'] } } });
  if (existing) return res.status(409).json({ error: 'A refund request already exists for this payment.' });

  const refund = await db.$transaction(async (tx) => {
    await tx.payment.update({ where: { id: payment.id }, data: { status: 'REFUND_PENDING' } });
    return tx.refund.create({
      data: {
        paymentId: payment.id,
        customerId: req.customerId!,
        amount: payment.amount,
        reason: s.data.reason,
        status: 'PENDING',
      },
    });
  });

  res.status(201).json(refund);
}));
