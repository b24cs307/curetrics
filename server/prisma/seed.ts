import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import bcrypt from 'bcryptjs';

const rawDbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const resolvedDb = rawDbUrl.startsWith('prisma+')
  ? process.env.DATABASE_URL_POOLED || process.env.POSTGRES_URL || rawDbUrl
  : rawDbUrl;
const databaseUrl = resolvedDb.replace(/([?&])sslmode=require(?=&|$)/i, '$1sslmode=verify-full');
if (!databaseUrl) throw new Error('DATABASE_URL is required before seeding.');
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password || password.length < 12) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) before seeding.');
  }

  // 1. Seed RBAC Roles & Permissions
  const permissionDefs = [
    ['hospitals.manage', 'Approve, suspend, add, and edit hospitals', 'hospitals'],
    ['doctors.manage', 'Verify, suspend, add, and edit doctors', 'doctors'],
    ['appointments.manage', 'View and manage appointments and slots', 'appointments'],
    ['pricing.manage', 'Configure LOW/MEDIUM/HIGH booking priority fees', 'pricing'],
    ['labs.manage', 'Manage laboratories, tests, collections, and reports', 'labs'],
    ['rides.manage', 'Manage drivers, vehicles, and ride bookings', 'rides'],
    ['pharmacy.manage', 'Manage pharmacies, medicines, and prescriptions', 'pharmacy'],
    ['finance.manage', 'Manage payments, refunds, and commissions', 'finance'],
    ['support.manage', 'Manage support tickets, emergencies, and chat', 'support'],
    ['settings.manage', 'Manage website settings, roles, and audit logs', 'settings'],
  ] as const;

  const permissions = [];
  for (const [code, description, module] of permissionDefs) {
    const p = await db.permission.upsert({
      where: { code },
      update: { description, module },
      create: { code, description, module },
    });
    permissions.push(p);
  }

  const superAdminRole = await db.role.upsert({
    where: { name: 'SUPER_ADMIN' },
    update: { description: 'Full CureTrics Healthcare platform administrator', isSystem: true },
    create: { name: 'SUPER_ADMIN', description: 'Full CureTrics Healthcare platform administrator', isSystem: true },
  });

  for (const perm of permissions) {
    await db.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: superAdminRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: superAdminRole.id, permissionId: perm.id },
    });
  }

  for (const [name, description] of [
    ['OPERATIONS_ADMIN', 'Manages hospitals, doctors, appointments, and support'],
    ['FINANCE_ADMIN', 'Manages payments, refunds, and commission payouts'],
    ['SUPPORT_AGENT', 'Manages customer care tickets, chat, and emergency monitoring'],
  ]) {
    await db.role.upsert({
      where: { name },
      update: { description, isSystem: true },
      create: { name, description, isSystem: true },
    });
  }

  // 2. Seed Super Admin (preserving existing Admin record + linking User)
  const passwordHash = await bcrypt.hash(password, 12);
  const adminUser = await db.user.upsert({
    where: { email: email.toLowerCase() },
    update: { role: 'ADMIN', roleId: superAdminRole.id, isActive: true },
    create: {
      fullName: process.env.ADMIN_NAME || 'CureTrics Admin',
      email: email.toLowerCase(),
      passwordHash,
      role: 'ADMIN',
      roleId: superAdminRole.id,
      emailVerifiedAt: new Date(),
    },
  });

  await db.admin.upsert({
    where: { email: email.toLowerCase() },
    update: { roleId: superAdminRole.id, userId: adminUser.id },
    create: {
      name: process.env.ADMIN_NAME || 'CureTrics Admin',
      email: email.toLowerCase(),
      passwordHash,
      roleId: superAdminRole.id,
      userId: adminUser.id,
    },
  });

  // 3. Seed Priority Pricing defaults (LOW / MEDIUM / HIGH)
  const priorityDefaults = [
    {
      priority: 'LOW' as const,
      fee: 0,
      enabled: true,
      label: 'Regular Booking',
      description: 'Standard appointment scheduling on normal available slots.',
    },
    {
      priority: 'MEDIUM' as const,
      fee: 99,
      enabled: true,
      label: 'Priority Booking',
      description: 'Priority slot selection where offered with faster booking assistance.',
    },
    {
      priority: 'HIGH' as const,
      fee: 249,
      enabled: true,
      label: 'VIP Booking',
      description: 'Premium appointment assistance, VIP slots where available, and dedicated support.',
    },
  ];
  for (const row of priorityDefaults) {
    await db.priorityPricing.upsert({
      where: { priority: row.priority },
      update: { label: row.label, description: row.description },
      create: row,
    });
  }

  // 4. Seed Platform Settings
  await db.platformSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      brandName: 'CureTrics Healthcare',
      tagline: 'Your Health. Our Priority.',
      emergencyNumber: '112',
      defaultCommissionPct: 10,
      cashOnRideEnabled: true,
      cashOnMedicineEnabled: false,
    },
  });

  // 5. Seed Medical Specialties & Disease Categories (reference catalog, no fake hospitals/doctors)
  const specialtyCatalog = [
    { name: 'General Medicine', slug: 'general-medicine', description: 'Primary care, fever, infections, and routine health checkups', icon: 'Stethoscope', displayOrder: 1 },
    { name: 'Cardiology', slug: 'cardiology', description: 'Heart care, chest pain, blood pressure, and ECG diagnostics', icon: 'HeartPulse', displayOrder: 2 },
    { name: 'Dermatology', slug: 'dermatology', description: 'Skin, hair, nail conditions, and allergies', icon: 'Sparkles', displayOrder: 3 },
    { name: 'Dentistry', slug: 'dentistry', description: 'Dental care, toothache, root canal, and oral hygiene', icon: 'Smile', displayOrder: 4 },
    { name: 'Ophthalmology', slug: 'ophthalmology', description: 'Eye care, vision exams, cataracts, and eye infections', icon: 'Eye', displayOrder: 5 },
    { name: 'Orthopedics', slug: 'orthopedics', description: 'Bone, joint, spine, sports injury, and fracture care', icon: 'Bone', displayOrder: 6 },
    { name: 'Neurology', slug: 'neurology', description: 'Brain, spine, migraine, nerve, and stroke care', icon: 'Brain', displayOrder: 7 },
    { name: 'Pediatrics', slug: 'pediatrics', description: 'Child health, vaccinations, growth, and pediatric care', icon: 'Baby', displayOrder: 8 },
  ];

  const specialtyMap = new Map<string, string>();
  for (const spec of specialtyCatalog) {
    const row = await db.specialty.upsert({
      where: { slug: spec.slug },
      update: { name: spec.name, description: spec.description, icon: spec.icon, displayOrder: spec.displayOrder },
      create: spec,
    });
    specialtyMap.set(spec.slug, row.id);
  }

  const diseaseCatalog = [
    { name: 'Fever', slug: 'fever', description: 'High temperature, viral fever, chills, and fatigue', symptoms: ['Fever', 'Chills', 'Body ache', 'Fatigue'], specialtySlug: 'general-medicine' },
    { name: 'Heart problems', slug: 'heart-problems', description: 'Chest discomfort, palpitations, hypertension, and cardiac screening', symptoms: ['Chest pain', 'Shortness of breath', 'Palpitations', 'High BP'], specialtySlug: 'cardiology' },
    { name: 'Skin problems', slug: 'skin-problems', description: 'Rashes, acne, eczema, itching, and skin infections', symptoms: ['Rash', 'Itching', 'Acne', 'Hair fall'], specialtySlug: 'dermatology' },
    { name: 'Dental problems', slug: 'dental-problems', description: 'Toothache, bleeding gums, cavities, and dental checkups', symptoms: ['Toothache', 'Gum swelling', 'Sensitivity'], specialtySlug: 'dentistry' },
    { name: 'Eye problems', slug: 'eye-problems', description: 'Blurry vision, eye redness, irritation, and vision testing', symptoms: ['Blurry vision', 'Red eye', 'Eye strain'], specialtySlug: 'ophthalmology' },
    { name: 'Orthopedic problems', slug: 'orthopedic-problems', description: 'Joint pain, back pain, sprains, and fractures', symptoms: ['Joint pain', 'Back pain', 'Swelling', 'Fracture'], specialtySlug: 'orthopedics' },
    { name: 'Neurological problems', slug: 'neurological-problems', description: 'Migraine, dizziness, numbness, and nerve disorders', symptoms: ['Migraine', 'Dizziness', 'Numbness', 'Seizures'], specialtySlug: 'neurology' },
    { name: 'General health problems', slug: 'general-health-problems', description: 'Cough, cold, weakness, diabetes/thyroid follow-ups', symptoms: ['Cough', 'Cold', 'Weakness', 'Headache'], specialtySlug: 'general-medicine' },
    { name: "Children's health", slug: 'childrens-health', description: 'Pediatric fever, nutrition, immunizations, and child wellness', symptoms: ['Child fever', 'Vaccination', 'Growth check'], specialtySlug: 'pediatrics' },
  ];

  for (const d of diseaseCatalog) {
    await db.diseaseCategory.upsert({
      where: { slug: d.slug },
      update: {
        name: d.name,
        description: d.description,
        symptoms: d.symptoms,
        specialtyId: specialtyMap.get(d.specialtySlug) ?? null,
      },
      create: {
        name: d.name,
        slug: d.slug,
        description: d.description,
        symptoms: d.symptoms,
        specialtyId: specialtyMap.get(d.specialtySlug) ?? null,
      },
    });
  }

  // 6. Existing Company Website Seed (Preserved)
  const socialDefaults: [string, string][] = [
    ['Company Website', '#'],
    ['WhatsApp', 'https://whatsapp.com/channel/0029Vb9Lvor4o7qMMhCl6d2e'],
    ['Instagram', 'https://www.instagram.com/itz__aslam__944/'],
    ['YouTube', 'https://www.youtube.com/@mdtechs307'],
    ['LinkedIn', 'https://www.linkedin.com/in/md-aslam-021a71379/'],
    ['Company LinkedIn', 'https://www.linkedin.com/company/curetrics/'],
  ];
  for (const [displayOrder, [platform, url]] of socialDefaults.entries()) {
    const existing = await db.socialLink.findUnique({ where: { platform } });
    if (!existing) {
      await db.socialLink.create({ data: { platform, url, isActive: true, displayOrder } });
    } else if (existing.url === '#' && url !== '#') {
      await db.socialLink.update({ where: { platform }, data: { url, displayOrder } });
    }
  }

  await db.partnership.upsert({
    where: { companyName: 'Rilora' },
    update: {},
    create: {
      companyName: 'Rilora',
      description: 'CureTrics is focused on its Health Assistant. Rilora is the application development company working with CureTrics to build the Health Assistant application.',
      isPublished: true,
    },
  });

  if ((await db.service.count()) === 0) {
    await db.service.create({
      data: {
        title: 'Service placeholder',
        description: 'Replace this unpublished entry with an approved CureTrics service.',
        isPublished: false,
      },
    });
  }
}

main().finally(() => db.$disconnect());
