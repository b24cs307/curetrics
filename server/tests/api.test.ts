import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index.js';
import { db } from '../src/lib/db.js';

const app = createApp();
const runTag = `test_${Date.now()}`;

let adminAgent: ReturnType<typeof request.agent>;
let customerAgent: ReturnType<typeof request.agent>;
let hospitalAgent: ReturnType<typeof request.agent>;
let labAgent: ReturnType<typeof request.agent>;
let pharmacyAgent: ReturnType<typeof request.agent>;

let createdHospitalId = '';
let createdDoctorId = '';
let createdAppointmentId = '';
let createdLabId = '';
let createdLabTestId = '';
let createdLabBookingId = '';
let createdPharmacyId = '';
let createdMedicineId = '';
let createdDriverId = '';
let createdCustomerId = '';

beforeAll(async () => {
  adminAgent = request.agent(app);
  customerAgent = request.agent(app);
  hospitalAgent = request.agent(app);
  labAgent = request.agent(app);
  pharmacyAgent = request.agent(app);
});

afterAll(async () => {
  // Clean up test entities in dependency order
  if (createdCustomerId) {
    await db.refund.deleteMany({ where: { customerId: createdCustomerId } });
    await db.payment.deleteMany({ where: { customerId: createdCustomerId } });
    await db.medicineOrder.deleteMany({ where: { customerId: createdCustomerId } });
    await db.prescription.deleteMany({ where: { customerId: createdCustomerId } });
    await db.medicineReminderLog.deleteMany({ where: { customerId: createdCustomerId } });
    await db.medicineReminder.deleteMany({ where: { customerId: createdCustomerId } });
    await db.labReport.deleteMany({ where: { customerId: createdCustomerId } });
    await db.labBooking.deleteMany({ where: { customerId: createdCustomerId } });
    await db.ride.deleteMany({ where: { customerId: createdCustomerId } });
    await db.chatConversation.deleteMany({ where: { customerId: createdCustomerId } });
    await db.supportTicket.deleteMany({ where: { customerId: createdCustomerId } });
    await db.emergencyRequest.deleteMany({ where: { customerId: createdCustomerId } });
    await db.appointment.deleteMany({ where: { customerId: createdCustomerId } });
    await db.notification.deleteMany({ where: { recipientId: createdCustomerId } });
    await db.customer.deleteMany({ where: { id: createdCustomerId } });
  }
  if (createdDoctorId) await db.doctor.deleteMany({ where: { id: createdDoctorId } });
  if (createdHospitalId) {
    await db.hospitalApplication.deleteMany({ where: { hospitalId: createdHospitalId } });
    await db.hospital.deleteMany({ where: { id: createdHospitalId } });
  }
  if (createdLabId) await db.laboratory.deleteMany({ where: { id: createdLabId } });
  if (createdPharmacyId) await db.pharmacy.deleteMany({ where: { id: createdPharmacyId } });
  if (createdDriverId) await db.driver.deleteMany({ where: { id: createdDriverId } });
  await db.otpVerification.deleteMany({ where: { target: { contains: runTag } } });
  await db.user.deleteMany({ where: { email: { contains: runTag } } });
  await db.$disconnect();
});

describe('CureTrics Healthcare Full-Stack API Integration', () => {
  it('1. Rejects unauthorized access to private admin & customer routes', async () => {
    const adminRes = await request(app).get('/api/admin/healthcare/dashboard');
    expect(adminRes.status).toBe(401);

    const custRes = await request(app).get('/api/healthcare/appointments');
    expect(custRes.status).toBe(401);
  });

  it('2. Authenticates seeded Super Admin and configures priority pricing', async () => {
    const login = await adminAgent.post('/api/admin/login').send({
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });
    expect(login.status).toBe(200);
    expect(login.body.email).toBe(process.env.ADMIN_EMAIL);

    const pricing = await adminAgent.put('/api/admin/healthcare/pricing/HIGH').send({ fee: 300, enabled: true });
    expect(pricing.status).toBe(200);
    expect(pricing.body.fee).toBe(300);
  });

  it('3. Registers a hospital application, approves it, adds & verifies a doctor', async () => {
    const hospEmail = `hosp_${runTag}@curetrics.test`;
    const apply = await request(app).post('/api/hospitals/apply').send({
      hospitalName: `Apollo Test ${runTag}`,
      email: hospEmail,
      phone: '9988776655',
      address: '100 Jubilee Hills Road',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500033',
      registrationNumber: `REG-${runTag}`,
      specialties: ['Cardiology', 'General Medicine'],
      facilities: ['ICU', '24/7 Pharmacy'],
      emergencyCapable: true,
    });
    expect(apply.status).toBe(201);

    const approve = await adminAgent.patch(`/api/admin/healthcare/hospital-applications/${apply.body.id}`).send({
      status: 'APPROVED',
      partnerPassword: 'PartnerPass123!',
    });
    expect(approve.status).toBe(200);
    createdHospitalId = approve.body.hospitalId;

    // Hospital partner login
    const hLogin = await hospitalAgent.post('/api/partner/login').send({
      email: hospEmail,
      password: 'PartnerPass123!',
      role: 'HOSPITAL',
    });
    expect(hLogin.status).toBe(200);

    // Add & verify doctor
    const docRes = await adminAgent.post('/api/admin/healthcare/doctors').send({
      hospitalId: createdHospitalId,
      fullName: `Dr. Test ${runTag}`,
      qualification: 'MBBS, MD (Cardiology)',
      specialty: 'Cardiology',
      experienceYears: 12,
      consultationFee: 700,
      availableDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      verifyNow: true,
    });
    expect(docRes.status).toBe(201);
    createdDoctorId = docRes.body.id;

    // Customer public search sees approved hospital & verified doctor
    const search = await request(app).get('/api/healthcare/hospitals?city=Hyderabad&specialty=Cardiology');
    expect(search.status).toBe(200);
    expect(search.body.some((h: any) => h.id === createdHospitalId)).toBe(true);
  });

  it('4. Registers customer, verifies OTP, books slot, prevents double booking, pays, and cancels with refund', async () => {
    const custEmail = `cust_${runTag}@curetrics.test`;
    const custPhone = `+9198${Date.now().toString().slice(-8)}`;
    const reg = await customerAgent.post('/api/auth/register').send({
      fullName: 'Test Patient',
      email: custEmail,
      phone: custPhone,
      password: 'StrongPassword123!',
      consentMedicalHistory: true,
    });
    expect(reg.status).toBe(201);
    createdCustomerId = reg.body.id;

    // Request & verify OTP
    const otpReq = await customerAgent.post('/api/auth/otp/request').send({
      target: custPhone,
      channel: 'PHONE',
      purpose: 'VERIFY_PHONE',
    });
    expect(otpReq.status).toBe(200);
    expect(otpReq.body.devOtp).toHaveLength(6);

    const otpVerify = await customerAgent.post('/api/auth/otp/verify').send({
      target: custPhone,
      purpose: 'VERIFY_PHONE',
      code: otpReq.body.devOtp,
    });
    expect(otpVerify.status).toBe(200);
    expect(otpVerify.body.verified).toBe(true);

    // Book HIGH priority slot
    const futureDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const slotTime = `${futureDate}T10:30:00.000Z`;
    const book1 = await customerAgent.post('/api/healthcare/appointments').send({
      hospitalId: createdHospitalId,
      doctorId: createdDoctorId,
      scheduledAt: slotTime,
      priority: 'HIGH',
      diseaseCategory: 'Heart problems',
    });
    expect(book1.status).toBe(201);
    expect(book1.body.totalAmount).toBe(1000); // 700 + 300 HIGH fee
    createdAppointmentId = book1.body.id;

    // Duplicate slot prevention
    const bookDup = await customerAgent.post('/api/healthcare/appointments').send({
      hospitalId: createdHospitalId,
      doctorId: createdDoctorId,
      scheduledAt: slotTime,
      priority: 'LOW',
    });
    expect(bookDup.status).toBe(409);

    // Sandbox Payment order & server verification
    const order = await customerAgent.post('/api/payments/create-order').send({
      entityType: 'APPOINTMENT',
      entityId: createdAppointmentId,
      method: 'UPI',
    });
    expect(order.status).toBe(201);
    const verifyPay = await customerAgent.post('/api/payments/verify').send({
      paymentId: order.body.paymentId,
      razorpayOrderId: order.body.orderId,
      simulateResult: 'SUCCESS',
    });
    expect(verifyPay.status).toBe(200);
    expect(verifyPay.body.verified).toBe(true);

    // Hospital confirms appointment
    const hospConfirm = await hospitalAgent
      .patch(`/api/partner/hospital/appointments/${createdAppointmentId}/status`)
      .send({ status: 'CONFIRMED' });
    expect(hospConfirm.status).toBe(200);

    // Customer cancels paid appointment -> Refund Pending -> Admin marks Refund Processed
    const cancel = await customerAgent
      .patch(`/api/healthcare/appointments/${createdAppointmentId}/cancel`)
      .send({ reason: 'Schedule conflict' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.status).toBe('REFUND_PENDING');

    const refunds = await adminAgent.get('/api/admin/healthcare/refunds');
    const pendingRefund = refunds.body.find((r: any) => r.customerId === createdCustomerId);
    expect(pendingRefund).toBeTruthy();

    const processRefund = await adminAgent
      .patch(`/api/admin/healthcare/refunds/${pendingRefund.id}`)
      .send({ status: 'PROCESSED' });
    expect(processRefund.status).toBe(200);
    expect(processRefund.body.status).toBe('PROCESSED');
  });

  it('5. Supports Labs, Home Blood Collection, PDF Reports, Rides, Pharmacy & Medicine Reminders', async () => {
    const labEmail = `lab_${runTag}@curetrics.test`;
    const labRes = await adminAgent.post('/api/admin/healthcare/labs').send({
      name: `Diagnostics ${runTag}`,
      email: labEmail,
      partnerPassword: 'LabPassword123!',
      address: '12 Main Rd',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500033',
      homeCollectionFee: 150,
      approveNow: true,
    });
    expect(labRes.status).toBe(201);
    createdLabId = labRes.body.id;

    await labAgent.post('/api/partner/login').send({ email: labEmail, password: 'LabPassword123!', role: 'LABORATORY' });
    const testRes = await labAgent.post('/api/partner/lab/tests').send({
      name: 'Complete Blood Count (CBC)',
      price: 450,
    });
    expect(testRes.status).toBe(201);
    createdLabTestId = testRes.body.id;

    const labBook = await customerAgent.post('/api/healthcare/lab-bookings').send({
      laboratoryId: createdLabId,
      testIds: [createdLabTestId],
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      timeSlot: '08:00 AM - 09:00 AM',
      homeCollection: true,
      address: 'Flat 4B, Banjara Hills, Hyderabad',
    });
    expect(labBook.status).toBe(201);
    expect(labBook.body.amount).toBe(600);
    createdLabBookingId = labBook.body.id;

    // Upload fake PDF signature report from lab partner
    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');
    const upReport = await labAgent
      .post(`/api/partner/lab/bookings/${createdLabBookingId}/report`)
      .attach('report', pdfBuf, 'cbc-report.pdf');
    expect(upReport.status).toBe(201);

    const dlReport = await customerAgent.get(`/api/healthcare/lab-reports/${upReport.body.id}/download`);
    expect(dlReport.status).toBe(200);

    // Driver & Ride
    const drv = await adminAgent.post('/api/admin/healthcare/drivers').send({
      fullName: `Driver ${runTag}`,
      phone: `97${Date.now().toString().slice(-8)}`,
      licenseNumber: `DL-${runTag}`,
      vehicleCategory: 'Standard Cab',
      makeModel: 'Swift Dzire',
      plateNumber: `TS09-${Date.now().toString().slice(-4)}`,
      approveNow: true,
    });
    expect(drv.status).toBe(201);
    createdDriverId = drv.body.id;

    const rideRes = await customerAgent.post('/api/healthcare/rides').send({
      pickup: 'Banjara Hills',
      destination: `Apollo Test ${runTag}`,
      hospitalId: createdHospitalId,
      vehicleCategory: 'Standard Cab',
      paymentMethod: 'CASH',
    });
    expect(rideRes.status).toBe(201);
    expect(rideRes.body.status).toBe('CONFIRMED');

    // Pharmacy & Medicine Order
    const phEmail = `pharm_${runTag}@curetrics.test`;
    const phRes = await adminAgent.post('/api/admin/healthcare/pharmacies').send({
      name: `CarePharm ${runTag}`,
      email: phEmail,
      partnerPassword: 'PharmPassword123!',
      address: '55 Care Street',
      city: 'Hyderabad',
      state: 'Telangana',
      postalCode: '500033',
      approveNow: true,
    });
    expect(phRes.status).toBe(201);
    createdPharmacyId = phRes.body.id;

    await pharmacyAgent.post('/api/partner/login').send({ email: phEmail, password: 'PharmPassword123!', role: 'PHARMACY' });
    const medRes = await pharmacyAgent.post('/api/partner/pharmacy/medicines').send({
      name: 'Paracetamol 650mg',
      price: 35,
      stockQty: 100,
      requiresPrescription: false,
    });
    expect(medRes.status).toBe(201);
    createdMedicineId = medRes.body.id;

    const medOrder = await customerAgent.post('/api/healthcare/medicine-orders').send({
      pharmacyId: createdPharmacyId,
      deliveryAddress: 'Flat 4B, Banjara Hills',
      items: [{ medicineId: createdMedicineId, qty: 2 }],
    });
    expect(medOrder.status).toBe(201);
    expect(medOrder.body.subtotal).toBe(70);

    // Medicine Reminder & Log
    const rem = await customerAgent.post('/api/healthcare/reminders').send({
      medicineName: 'Paracetamol 650mg',
      prescribedDose: '1 tablet after meal',
      reminderTimes: ['08:00', '21:00'],
      morningEnabled: true,
      nightEnabled: true,
      startDate: new Date().toISOString(),
    });
    expect(rem.status).toBe(201);
    const remLog = await customerAgent.post(`/api/healthcare/reminders/${rem.body.id}/log`).send({
      slotLabel: 'Morning',
      status: 'TAKEN',
    });
    expect(remLog.status).toBe(201);
  });

  it('6. Records Emergency SOS safely, Support Ticket, and Doctor Chat', async () => {
    const sos = await customerAgent.post('/api/healthcare/emergency').send({
      latitude: 17.42,
      longitude: 78.41,
      contactPhone: '9876543210',
      ambulanceRequested: true,
    });
    expect(sos.status).toBe(201);
    expect(sos.body.ambulanceDispatched).toBe(false);
    expect(sos.body.emergencyNumber).toBe('112');

    const tkt = await customerAgent.post('/api/healthcare/tickets').send({
      category: 'BOOKING',
      subject: 'Need receipt copy',
      message: 'Please confirm my booking receipt details for insurance claim.',
    });
    expect(tkt.status).toBe(201);

    // Book an active appointment for consultation chat (refunded appointment should be rejected with 403)
    const deniedConv = await customerAgent.post('/api/healthcare/chat/conversations').send({
      type: 'DOCTOR_PATIENT',
      doctorId: createdDoctorId,
      appointmentId: createdAppointmentId,
    });
    expect(deniedConv.status).toBe(403);

    const activeSlot = `${new Date(Date.now() + 4 * 86400000).toISOString().slice(0, 10)}T11:30:00.000Z`;
    const activeAppt = await customerAgent.post('/api/healthcare/appointments').send({
      hospitalId: createdHospitalId,
      doctorId: createdDoctorId,
      scheduledAt: activeSlot,
      priority: 'LOW',
    });
    expect(activeAppt.status).toBe(201);

    const conv = await customerAgent.post('/api/healthcare/chat/conversations').send({
      type: 'DOCTOR_PATIENT',
      doctorId: createdDoctorId,
      appointmentId: activeAppt.body.id,
    });
    expect(conv.status).toBe(201);
    const msg = await customerAgent.post(`/api/healthcare/chat/conversations/${conv.body.id}/messages`).send({
      message: 'Hello Doctor, sharing my pre-visit questions.',
    });
    expect(msg.status).toBe(201);
  });
});
