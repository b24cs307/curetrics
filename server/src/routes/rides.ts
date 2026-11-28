import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { requireCustomer, wrap } from '../lib/auth.js';
import { estimateRouteDistance } from '../lib/geo.js';
import { createNotification } from '../lib/notify.js';

export const ridesRouter = Router();

ridesRouter.get('/healthcare/ride-vehicles', wrap(async (_req, res) => {
  const vehicles = await db.vehicle.findMany({
    where: { isActive: true, driver: { isApproved: true, isActive: true } },
    include: { driver: { select: { id: true, fullName: true, isAvailable: true } } },
  });

  const categoriesMap = new Map<string, { category: string; baseFare: number; perKmRate: number; availableCount: number }>();
  for (const v of vehicles) {
    const existing = categoriesMap.get(v.category);
    if (!existing) {
      categoriesMap.set(v.category, {
        category: v.category,
        baseFare: v.baseFare,
        perKmRate: v.perKmRate,
        availableCount: v.driver.isAvailable ? 1 : 0,
      });
    } else {
      existing.availableCount += v.driver.isAvailable ? 1 : 0;
    }
  }
  res.json([...categoriesMap.values()]);
}));

ridesRouter.post('/healthcare/rides/estimate', wrap(async (req, res) => {
  const s = z.object({
    pickupLat: z.number().optional(),
    pickupLng: z.number().optional(),
    destLat: z.number().optional(),
    destLng: z.number().optional(),
    hospitalId: z.string().optional(),
    vehicleCategory: z.string().default('Standard Cab'),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid route parameters.' });

  let destLat = s.data.destLat;
  let destLng = s.data.destLng;
  if (s.data.hospitalId && (destLat == null || destLng == null)) {
    const hosp = await db.hospital.findUnique({ where: { id: s.data.hospitalId }, select: { latitude: true, longitude: true } });
    if (hosp?.latitude != null && hosp.longitude != null) {
      destLat = hosp.latitude;
      destLng = hosp.longitude;
    }
  }

  const route = await estimateRouteDistance({
    originLat: s.data.pickupLat,
    originLng: s.data.pickupLng,
    destLat,
    destLng,
  });

  const sampleVehicle = await db.vehicle.findFirst({
    where: { category: s.data.vehicleCategory, isActive: true, driver: { isApproved: true, isActive: true } },
  });

  const baseFare = sampleVehicle?.baseFare ?? 80;
  const perKmRate = sampleVehicle?.perKmRate ?? 18;
  const estimatedAmount = Math.round(baseFare + route.distanceKm * perKmRate);

  res.json({
    ...route,
    vehicleCategory: s.data.vehicleCategory,
    baseFare,
    perKmRate,
    estimatedAmount,
    vehicleAvailable: Boolean(sampleVehicle),
  });
}));

ridesRouter.post('/healthcare/rides', requireCustomer, wrap(async (req, res) => {
  const s = z.object({
    pickup: z.string().min(3).max(300),
    destination: z.string().min(3).max(300),
    hospitalId: z.string().optional(),
    pickupLat: z.number().optional(),
    pickupLng: z.number().optional(),
    destLat: z.number().optional(),
    destLng: z.number().optional(),
    scheduledAt: z.string().datetime().optional(),
    vehicleCategory: z.string().default('Standard Cab'),
    paymentMethod: z.enum(['ONLINE', 'CASH']).default('ONLINE'),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Enter pickup, destination, and vehicle category.' });

  if (s.data.paymentMethod === 'CASH') {
    const settings = await db.platformSettings.findUnique({ where: { id: 'default' } });
    if (settings && !settings.cashOnRideEnabled) {
      return res.status(400).json({ error: 'Cash payment on rides is currently disabled.' });
    }
  }

  let destLat = s.data.destLat;
  let destLng = s.data.destLng;
  if (s.data.hospitalId) {
    const h = await db.hospital.findFirst({ where: { id: s.data.hospitalId, isApproved: true, isActive: true } });
    if (!h) return res.status(404).json({ error: 'Selected destination hospital is unavailable.' });
    destLat ??= h.latitude ?? undefined;
    destLng ??= h.longitude ?? undefined;
  }

  const availableVehicle = await db.vehicle.findFirst({
    where: {
      category: s.data.vehicleCategory,
      isActive: true,
      driver: { isApproved: true, isActive: true, isAvailable: true },
    },
    include: { driver: true },
  });

  const route = await estimateRouteDistance({
    originLat: s.data.pickupLat,
    originLng: s.data.pickupLng,
    destLat,
    destLng,
  });

  const baseFare = availableVehicle?.baseFare ?? 80;
  const perKmRate = availableVehicle?.perKmRate ?? 18;
  const estimatedAmount = Math.round(baseFare + route.distanceKm * perKmRate);
  const scheduledAt = s.data.scheduledAt ? new Date(s.data.scheduledAt) : new Date();
  const isScheduled = Boolean(s.data.scheduledAt && scheduledAt.getTime() > Date.now() + 15 * 60 * 1000);
  const bookingCode = `RIDE-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const ride = await db.ride.create({
    data: {
      bookingCode,
      customerId: req.customerId!,
      hospitalId: s.data.hospitalId ?? null,
      driverId: availableVehicle?.driverId ?? null,
      vehicleId: availableVehicle?.id ?? null,
      pickup: s.data.pickup,
      destination: s.data.destination,
      pickupLat: s.data.pickupLat ?? null,
      pickupLng: s.data.pickupLng ?? null,
      destLat: destLat ?? null,
      destLng: destLng ?? null,
      distanceKm: route.distanceKm,
      estimatedMinutes: route.estimatedMinutes,
      scheduledAt,
      isScheduled,
      vehicleCategory: s.data.vehicleCategory,
      estimatedAmount,
      paymentMethod: s.data.paymentMethod,
      driverPayout: Math.round(estimatedAmount * 0.8),
      status: availableVehicle ? 'CONFIRMED' : 'PENDING',
    },
    include: {
      driver: { select: { id: true, fullName: true, phone: true, currentLat: true, currentLng: true } },
      vehicle: { select: { id: true, category: true, makeModel: true, plateNumber: true } },
      hospital: { select: { id: true, name: true, address: true, city: true } },
    },
  });

  await createNotification({
    recipientRole: 'CUSTOMER',
    recipientId: req.customerId!,
    type: 'RIDE_BOOKED',
    title: `Ride ${ride.bookingCode} ${ride.status === 'CONFIRMED' ? 'driver assigned' : 'requested'}`,
    body: ride.driver
      ? `${ride.driver.fullName} (${ride.vehicle?.plateNumber}) · Est. ₹${estimatedAmount}`
      : `Searching for an approved ${s.data.vehicleCategory} driver · Est. ₹${estimatedAmount}`,
    link: '/care/rides',
  });

  res.status(201).json(ride);
}));

ridesRouter.get('/healthcare/rides', requireCustomer, wrap(async (req, res) => {
  const rides = await db.ride.findMany({
    where: { customerId: req.customerId },
    include: {
      driver: { select: { id: true, fullName: true, phone: true, currentLat: true, currentLng: true } },
      vehicle: { select: { id: true, category: true, makeModel: true, plateNumber: true } },
      hospital: { select: { id: true, name: true, address: true, city: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(rides);
}));

ridesRouter.patch('/healthcare/rides/:id/cancel', requireCustomer, wrap(async (req, res) => {
  const ride = await db.ride.findFirst({ where: { id: String(req.params.id), customerId: req.customerId } });
  if (!ride) return res.status(404).json({ error: 'Ride not found.' });
  if (ride.status === 'COMPLETED' || ride.status === 'CANCELLED') {
    return res.status(400).json({ error: `Ride is already ${ride.status.toLowerCase()}.` });
  }
  const updated = await db.ride.update({
    where: { id: ride.id },
    data: { status: 'CANCELLED', cancelledReason: String(req.body?.reason || 'Cancelled by customer') },
  });
  res.json(updated);
}));
