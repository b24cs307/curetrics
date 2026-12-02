import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.VERCEL !== '1') {
  process.exit(0);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const prismaCli = resolve(root, 'node_modules', 'prisma', 'build', 'index.js');
const serverDir = resolve(root, 'server');

const rawDbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const pickedDbUrl = rawDbUrl.startsWith('prisma+')
  ? process.env.DATABASE_URL_POOLED || process.env.POSTGRES_URL || rawDbUrl
  : rawDbUrl;
const resolvedDbUrl = pickedDbUrl.replace(/([?&])sslmode=require(?=&|$)/i, '$1sslmode=verify-full');

if (!resolvedDbUrl) {
  console.log('Skipping Vercel postbuild migration/seed: DATABASE_URL is not set.');
  process.exit(0);
}

const buildEnv = { ...process.env, DATABASE_URL: resolvedDbUrl };

if (existsSync(prismaCli)) {
  console.log('Running Prisma migrations on Vercel...');
  const mig = spawnSync(process.execPath, [prismaCli, 'migrate', 'deploy'], {
    cwd: serverDir,
    env: buildEnv,
    stdio: 'inherit',
  });
  if (mig.status !== 0) {
    process.exit(mig.status ?? 1);
  }
}

const seedScript = resolve(serverDir, 'dist', 'prisma', 'seed.js');
if (existsSync(seedScript) && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  console.log('Running idempotent database seed on Vercel...');
  const seed = spawnSync(process.execPath, [seedScript], {
    cwd: serverDir,
    env: buildEnv,
    stdio: 'inherit',
  });
  if (seed.status !== 0) {
    process.exit(seed.status ?? 1);
  }
}
