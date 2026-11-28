import nodemailer from 'nodemailer';
import type { Server as SocketIOServer } from 'socket.io';
import { db } from './db.js';
import { env } from './env.js';
import type { AccountRole } from '../generated/prisma/client.js';

let ioInstance: SocketIOServer | null = null;

export function setSocketServer(io: SocketIOServer) {
  ioInstance = io;
}

export function getSocketServer(): SocketIOServer | null {
  return ioInstance;
}

export function getSmtpTransport() {
  if (!env.smtpHost || !env.smtpUser || !env.smtpPassword || !env.smtpFrom) return null;
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: { user: env.smtpUser, pass: env.smtpPassword },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
}

export async function sendEmailIfConfigured(params: { to: string; subject: string; text: string }) {
  const transport = getSmtpTransport();
  if (!transport) return { delivered: false, reason: 'SMTP not configured' };
  try {
    await transport.sendMail({
      from: env.smtpFrom,
      to: params.to,
      subject: params.subject,
      text: params.text,
    });
    return { delivered: true };
  } catch (err) {
    console.error('Email notification failed:', err);
    return { delivered: false, reason: 'SMTP delivery error' };
  }
}

export async function createNotification(params: {
  recipientRole: AccountRole;
  recipientId: string;
  type: string;
  title: string;
  body: string;
  link?: string;
  email?: string;
}) {
  const channels = ['IN_APP'];
  if (params.email && env.smtpHost && env.smtpFrom) {
    const res = await sendEmailIfConfigured({
      to: params.email,
      subject: `[CureTrics] ${params.title}`,
      text: params.body,
    });
    if (res.delivered) channels.push('EMAIL');
  }

  const row = await db.notification.create({
    data: {
      recipientRole: params.recipientRole,
      recipientId: params.recipientId,
      type: params.type,
      title: params.title,
      body: params.body,
      link: params.link ?? null,
      channels,
    },
  });

  if (ioInstance) {
    ioInstance.to(`${params.recipientRole}:${params.recipientId}`).emit('notification', row);
  }

  return row;
}
