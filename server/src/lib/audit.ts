import type { Request } from 'express';
import { db } from './db.js';
import type { Prisma } from '../generated/prisma/client.js';

export async function recordAuditLog(params: {
  actorRole: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  details?: Record<string, unknown>;
  req?: Request;
}) {
  try {
    await db.auditLog.create({
      data: {
        actorRole: params.actorRole,
        actorId: params.actorId,
        actorEmail: params.actorEmail ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        details: (params.details ?? undefined) as Prisma.InputJsonValue | undefined,
        ipAddress: params.req?.ip ?? null,
      },
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
