import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required to start the CureTrics API.');
}

export const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});
