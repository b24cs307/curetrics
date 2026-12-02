import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

function normalizePgUrl(raw: string): string {
  if (!raw) return raw;
  const resolved = raw.startsWith('prisma+')
    ? process.env.DATABASE_URL_POOLED || process.env.POSTGRES_URL || raw
    : raw;
  return resolved.replace(/([?&])sslmode=require(?=&|$)/i, '$1sslmode=verify-full');
}

const databaseUrl = normalizePgUrl(process.env.DATABASE_URL || process.env.POSTGRES_URL || '');

if (!databaseUrl) {
  throw new Error('DATABASE_URL (or POSTGRES_URL) is required to start the CureTrics API.');
}

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
