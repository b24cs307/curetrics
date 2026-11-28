import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import { z } from 'zod';
import { db } from '../lib/db.js';
import { env } from '../lib/env.js';
import { requireAdmin, wrap } from '../lib/auth.js';
import { getSmtpTransport } from '../lib/notify.js';
import { hasValidDocumentSignature, removeStoredFile, storePrivateFile, streamPrivateFile } from '../lib/storage.js';
import { rateLimit } from 'express-rate-limit';

export const legacyRouter = Router();

const formLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 25, standardHeaders: true, legacyHeaders: false });
const maxResumeBytes = 4 * 1024 * 1024;
const uploadResume = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxResumeBytes },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed =
      (ext === '.pdf' && file.mimetype === 'application/pdf') ||
      (ext === '.doc' && file.mimetype === 'application/msword') ||
      (ext === '.docx' && file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    if (allowed) cb(null, true);
    else cb(new Error('Resume must be a PDF, DOC, or DOCX file.'));
  },
});

const jobSchema = z.object({
  title: z.string().min(2).max(120),
  department: z.string().min(2),
  location: z.string().min(2),
  employmentType: z.string().min(2),
  experienceLevel: z.string().min(2),
  description: z.string().min(10),
  responsibilities: z.array(z.string()).default([]),
  qualifications: z.array(z.string()).default([]),
  requiredSkills: z.array(z.string()).default([]),
  applicationDeadline: z.string().optional().nullable(),
  isPublished: z.boolean().default(false),
});

legacyRouter.get('/services', wrap(async (_req, res) => {
  res.json(await db.service.findMany({ where: { isPublished: true }, orderBy: { createdAt: 'desc' } }));
}));

legacyRouter.get('/jobs', wrap(async (req, res) => {
  const q = String(req.query.q || '');
  const where = {
    isPublished: true,
    AND: [{ OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: new Date() } }] }],
    ...(q ? { OR: [{ title: { contains: q, mode: 'insensitive' as const } }, { department: { contains: q, mode: 'insensitive' as const } }] } : {}),
  };
  res.json(await db.job.findMany({ where, orderBy: { createdAt: 'desc' } }));
}));

legacyRouter.get('/jobs/:id', wrap(async (req, res) => {
  const row = await db.job.findFirst({ where: { id: String(req.params.id), isPublished: true } });
  if (!row) return res.status(404).json({ error: 'Job not found' });
  res.json(row);
}));

legacyRouter.get('/partnerships', wrap(async (_req, res) => {
  res.json(await db.partnership.findMany({ where: { isPublished: true }, orderBy: { createdAt: 'asc' } }));
}));

legacyRouter.get('/social-links', wrap(async (_req, res) => {
  res.json(await db.socialLink.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }));
}));

legacyRouter.post('/support', formLimiter, wrap(async (req, res) => {
  const s = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email(),
    subject: z.string().min(3).max(160),
    message: z.string().min(10).max(5000),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: s.error.flatten() });
  await db.supportRequest.create({ data: s.data });
  res.status(201).json({ message: 'Your message has been received.' });
}));

legacyRouter.post('/career-interest', formLimiter, wrap(async (req, res) => {
  const s = z.object({
    fullName: z.string().min(2).max(120),
    email: z.string().email(),
    role: z.string().min(2).max(120),
    introduction: z.string().min(10).max(5000),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: s.error.flatten() });

  const transport = getSmtpTransport();
  if (!transport || !env.careersEmailTo) {
    return res.status(503).json({ error: 'Career email delivery is not configured. Please contact the site administrator.' });
  }

  const message = `Role of interest: ${s.data.role}\n\n${s.data.introduction}`;
  await db.supportRequest.create({
    data: { fullName: s.data.fullName, email: s.data.email, subject: 'Career interest', message },
  });

  try {
    await transport.sendMail({
      from: env.smtpFrom,
      to: env.careersEmailTo,
      replyTo: s.data.email,
      subject: 'CureTrics career interest',
      text: `Name: ${s.data.fullName}\nEmail: ${s.data.email}\nRole of interest: ${s.data.role}\n\n${s.data.introduction}`,
    });
  } catch (err) {
    console.error('Career interest email delivery failed:', err);
    return res.status(502).json({
      error: 'Your interest was saved, but company email delivery failed. Please contact the site administrator rather than resubmitting.',
    });
  }
  res.status(201).json({ message: 'Your interest was sent to CureTrics.' });
}));

legacyRouter.post('/applications', formLimiter, uploadResume.single('resume'), wrap(async (req, res) => {
  const s = z.object({
    jobId: z.string(),
    fullName: z.string().min(2).max(120),
    email: z.string().email(),
    phone: z.string().min(7).max(30),
    linkedinUrl: z.string().url().optional().or(z.literal('')),
    coverLetter: z.string().max(5000).optional(),
  }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: s.error.flatten() });

  const file = req.file;
  if (!file) return res.status(400).json({ error: 'A PDF, DOC or DOCX resume is required.' });
  if (!hasValidDocumentSignature(file)) return res.status(400).json({ error: 'The uploaded file does not match its file type.' });

  const job = await db.job.findFirst({
    where: { id: s.data.jobId, isPublished: true, OR: [{ applicationDeadline: null }, { applicationDeadline: { gte: new Date() } }] },
  });
  if (!job) return res.status(404).json({ error: 'This opening is no longer accepting applications.' });

  let resumePath: string;
  try {
    resumePath = await storePrivateFile('resumes', file);
  } catch {
    return res.status(503).json({ error: 'Resume storage is not configured.' });
  }

  try {
    await db.jobApplication.create({
      data: {
        ...s.data,
        linkedinUrl: s.data.linkedinUrl || null,
        coverLetter: s.data.coverLetter || '',
        resumePath,
      },
    });
  } catch (err) {
    await removeStoredFile(resumePath);
    throw err;
  }

  res.status(201).json({ message: 'Application submitted successfully.' });
}));

legacyRouter.get('/admin/dashboard', requireAdmin, wrap(async (_req, res) => {
  const [jobs, publishedJobs, applications, pendingApplications, supportRequests, activePartnerships] = await Promise.all([
    db.job.count(),
    db.job.count({ where: { isPublished: true } }),
    db.jobApplication.count(),
    db.jobApplication.count({ where: { status: 'Submitted' } }),
    db.supportRequest.count(),
    db.partnership.count({ where: { isPublished: true } }),
  ]);
  res.json({ jobs, publishedJobs, applications, pendingApplications, supportRequests, activePartnerships });
}));

legacyRouter.patch('/admin/applications/:id/status', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ status: z.enum(['Submitted', 'Under Review', 'Shortlisted', 'Rejected', 'Selected']) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid status' });
  res.json(await db.jobApplication.update({ where: { id: String(req.params.id) }, data: s.data }));
}));

legacyRouter.get('/admin/applications/:id/resume', requireAdmin, wrap(async (req, res) => {
  const row = await db.jobApplication.findUnique({ where: { id: String(req.params.id) } });
  if (!row) return res.status(404).json({ error: 'Application not found' });
  const stored = row.resumePath.includes('/') ? row.resumePath : `/${row.resumePath}`;
  return streamPrivateFile(stored.replace(/^\//, ''), `resume-${row.id}${path.extname(row.resumePath)}`, req, res);
}));

legacyRouter.patch('/admin/support/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ status: z.enum(['New', 'In Progress', 'Resolved']) }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: 'Invalid status' });
  res.json(await db.supportRequest.update({ where: { id: String(req.params.id) }, data: s.data }));
}));

legacyRouter.put('/admin/social-links/:id', requireAdmin, wrap(async (req, res) => {
  const s = z.object({ url: z.string().max(500), isActive: z.boolean().optional() }).safeParse(req.body);
  if (!s.success) return res.status(400).json({ error: s.error.flatten() });
  res.json(await db.socialLink.update({ where: { id: String(req.params.id) }, data: s.data }));
}));

const resourceMap: Record<string, any> = {
  jobs: db.job,
  services: db.service,
  partnerships: db.partnership,
  applications: db.jobApplication,
  support: db.supportRequest,
  'social-links': db.socialLink,
};

legacyRouter.get('/admin/legacy/:resource', requireAdmin, wrap(async (req, res) => {
  const key = String(req.params.resource);
  const model = resourceMap[key];
  if (!model) return res.status(404).json({ error: 'Unknown resource' });
  res.json(
    await model.findMany({
      orderBy: key === 'social-links' ? { displayOrder: 'asc' } : { createdAt: 'desc' },
      ...(key === 'applications' ? { include: { job: { select: { title: true } } } } : {}),
    }),
  );
}));

legacyRouter.post('/admin/legacy/:resource', requireAdmin, wrap(async (req, res) => {
  const key = String(req.params.resource);
  const models: Record<string, any> = { jobs: db.job, services: db.service, partnerships: db.partnership };
  const model = models[key];
  if (!model) return res.status(404).json({ error: 'Unknown resource' });
  const data = key === 'jobs' ? jobSchema.safeParse(req.body) : z.record(z.string(), z.unknown()).safeParse(req.body);
  if (!data.success) return res.status(400).json({ error: data.error.flatten() });
  const cleaned: Record<string, unknown> = { ...data.data };
  if (cleaned.applicationDeadline) cleaned.applicationDeadline = new Date(String(cleaned.applicationDeadline));
  res.status(201).json(await model.create({ data: cleaned }));
}));

legacyRouter.put('/admin/legacy/:resource/:id', requireAdmin, wrap(async (req, res) => {
  const key = String(req.params.resource);
  const models: Record<string, any> = { jobs: db.job, services: db.service, partnerships: db.partnership, 'social-links': db.socialLink };
  const model = models[key];
  if (!model) return res.status(404).json({ error: 'Unknown resource' });
  const data = { ...req.body };
  if (key === 'jobs') data.applicationDeadline = data.applicationDeadline ? new Date(data.applicationDeadline) : null;
  delete data.id;
  delete data.createdAt;
  delete data.updatedAt;
  res.json(await model.update({ where: { id: String(req.params.id) }, data }));
}));

legacyRouter.delete('/admin/legacy/:resource/:id', requireAdmin, wrap(async (req, res) => {
  const key = String(req.params.resource);
  const models: Record<string, any> = { jobs: db.job, services: db.service, partnerships: db.partnership };
  const model = models[key];
  if (!model) return res.status(404).json({ error: 'Unknown resource' });
  await model.delete({ where: { id: String(req.params.id) } });
  res.status(204).end();
}));
