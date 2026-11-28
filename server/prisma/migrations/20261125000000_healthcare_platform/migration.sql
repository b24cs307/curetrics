CREATE TYPE "AccountRole" AS ENUM ('CUSTOMER', 'HOSPITAL', 'DOCTOR', 'LABORATORY', 'PHARMACY', 'ADMIN');
CREATE TYPE "BookingPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
CREATE TYPE "AppointmentStatus" AS ENUM ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'REFUND_PENDING', 'REFUNDED');
CREATE TYPE "RequestStatus" AS ENUM ('PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

CREATE TABLE "Customer" (
  "id" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "passwordHash" TEXT NOT NULL,
  "emailVerifiedAt" TIMESTAMP(3),
  "consentMedicalHistory" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Customer_email_key" ON "Customer"("email");
CREATE UNIQUE INDEX "Customer_phone_key" ON "Customer"("phone");

CREATE TABLE "Address" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT 'Home',
  "line1" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "postalCode" TEXT NOT NULL,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Address_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Address_customerId_idx" ON "Address"("customerId");
ALTER TABLE "Address" ADD CONSTRAINT "Address_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Hospital" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "address" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "postalCode" TEXT NOT NULL,
  "phone" TEXT,
  "logoUrl" TEXT,
  "photoUrls" TEXT[] NOT NULL,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "facilities" TEXT[] NOT NULL,
  "specialties" TEXT[] NOT NULL,
  "isApproved" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Hospital_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Hospital_isApproved_isActive_city_idx" ON "Hospital"("isApproved", "isActive", "city");

CREATE TABLE "Doctor" (
  "id" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "qualification" TEXT NOT NULL,
  "specialty" TEXT NOT NULL,
  "experienceYears" INTEGER NOT NULL DEFAULT 0,
  "consultationFee" INTEGER NOT NULL,
  "photoUrl" TEXT,
  "availableDays" TEXT[] NOT NULL,
  "isVerified" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Doctor_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Doctor_hospitalId_specialty_isVerified_isActive_idx" ON "Doctor"("hospitalId", "specialty", "isVerified", "isActive");
ALTER TABLE "Doctor" ADD CONSTRAINT "Doctor_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Appointment" (
  "id" TEXT NOT NULL,
  "bookingCode" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "hospitalId" TEXT NOT NULL,
  "doctorId" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "priority" "BookingPriority" NOT NULL DEFAULT 'LOW',
  "priorityFee" INTEGER NOT NULL DEFAULT 0,
  "consultationFee" INTEGER NOT NULL,
  "status" "AppointmentStatus" NOT NULL DEFAULT 'PENDING',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Appointment_bookingCode_key" ON "Appointment"("bookingCode");
CREATE UNIQUE INDEX "Appointment_doctorId_scheduledAt_key" ON "Appointment"("doctorId", "scheduledAt");
CREATE INDEX "Appointment_customerId_scheduledAt_idx" ON "Appointment"("customerId", "scheduledAt");
CREATE INDEX "Appointment_hospitalId_status_idx" ON "Appointment"("hospitalId", "status");
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_hospitalId_fkey" FOREIGN KEY ("hospitalId") REFERENCES "Hospital"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "LabBooking" (
  "id" TEXT NOT NULL,
  "bookingCode" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "laboratoryName" TEXT NOT NULL,
  "tests" TEXT[] NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "homeCollection" BOOLEAN NOT NULL DEFAULT false,
  "address" TEXT,
  "amount" INTEGER NOT NULL,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "reportUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LabBooking_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LabBooking_bookingCode_key" ON "LabBooking"("bookingCode");
CREATE INDEX "LabBooking_customerId_scheduledAt_idx" ON "LabBooking"("customerId", "scheduledAt");
ALTER TABLE "LabBooking" ADD CONSTRAINT "LabBooking_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "Ride" (
  "id" TEXT NOT NULL,
  "bookingCode" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "pickup" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "scheduledAt" TIMESTAMP(3) NOT NULL,
  "vehicleCategory" TEXT NOT NULL DEFAULT 'Standard',
  "estimatedAmount" INTEGER,
  "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Ride_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Ride_bookingCode_key" ON "Ride"("bookingCode");
CREATE INDEX "Ride_customerId_scheduledAt_idx" ON "Ride"("customerId", "scheduledAt");
ALTER TABLE "Ride" ADD CONSTRAINT "Ride_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "MedicineReminder" (
  "id" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "medicineName" TEXT NOT NULL,
  "prescribedDose" TEXT NOT NULL,
  "reminderTimes" TEXT[] NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MedicineReminder_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MedicineReminder_customerId_active_idx" ON "MedicineReminder"("customerId", "active");
ALTER TABLE "MedicineReminder" ADD CONSTRAINT "MedicineReminder_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "SupportTicket" (
  "id" TEXT NOT NULL,
  "customerId" TEXT,
  "email" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'New',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "SupportTicket_status_createdAt_idx" ON "SupportTicket"("status", "createdAt");
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "EmergencyRequest" (
  "id" TEXT NOT NULL,
  "customerId" TEXT,
  "latitude" DOUBLE PRECISION,
  "longitude" DOUBLE PRECISION,
  "contactPhone" TEXT,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmergencyRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EmergencyRequest_status_createdAt_idx" ON "EmergencyRequest"("status", "createdAt");
ALTER TABLE "EmergencyRequest" ADD CONSTRAINT "EmergencyRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "PriorityPricing" (
  "priority" "BookingPriority" NOT NULL,
  "fee" INTEGER NOT NULL DEFAULT 0,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PriorityPricing_pkey" PRIMARY KEY ("priority")
);
