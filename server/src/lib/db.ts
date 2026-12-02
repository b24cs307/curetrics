import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const rawDbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const databaseUrl = rawDbUrl.startsWith('prisma+')
  ? process.env.DATABASE_URL_POOLED || process.env.POSTGRES_URL || rawDbUrl
  : rawDbUrl;

if (!databaseUrl) {
  throw new Error('DATABASE_URL (or POSTGRES_URL) is required to start the CureTrics API.');
}

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
