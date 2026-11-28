import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { del, get, put } from '@vercel/blob';
import { Readable } from 'node:stream';
import { env } from './env.js';

export const uploadRoot = path.resolve(env.uploadDir);

export function hasValidDocumentSignature(file: Express.Multer.File): boolean {
  const ext = path.extname(file.originalname).toLowerCase();
  const buf = file.buffer;
  if (ext === '.pdf') return buf.subarray(0, 5).toString() === '%PDF-';
  if (ext === '.png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (ext === '.jpg' || ext === '.jpeg') return buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (ext === '.webp') return buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP';
  if (ext === '.doc') return buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  if (ext === '.docx') return buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  return false;
}

export async function storePrivateFile(folder: string, file: Express.Multer.File): Promise<string> {
  const ext = path.extname(file.originalname).toLowerCase();
  const key = `${folder}/${crypto.randomUUID()}${ext}`;

  if (env.blobToken) {
    const blob = await put(key, file.buffer, {
      access: 'private',
      addRandomSuffix: true,
      contentType: file.mimetype,
    });
    return blob.pathname;
  }

  if (!env.isProd || !env.isVercel) {
    const dir = path.join(uploadRoot, folder);
    fs.mkdirSync(dir, { recursive: true });
    const fileName = `${crypto.randomUUID()}${ext}`;
    fs.writeFileSync(path.join(dir, fileName), file.buffer);
    return `${folder}/${fileName}`;
  }

  throw new Error('Private file storage is not configured (set BLOB_READ_WRITE_TOKEN).');
}

export async function removeStoredFile(storedPath: string) {
  try {
    if (env.blobToken) {
      await del(storedPath);
    } else {
      const target = path.resolve(uploadRoot, storedPath);
      if (target.startsWith(uploadRoot) && fs.existsSync(target)) {
        fs.rmSync(target, { force: true });
      }
    }
  } catch (err) {
    console.error('Failed to clean up file:', err);
  }
}

export async function streamPrivateFile(
  storedPath: string,
  downloadName: string,
  _req: Request,
  res: Response,
) {
  if (env.blobToken) {
    const file = await get(storedPath, { access: 'private' });
    if (!file || file.statusCode !== 200 || !file.stream) {
      return res.status(404).json({ error: 'File not found.' });
    }
    res.setHeader('Content-Type', file.blob.contentType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    Readable.fromWeb(file.stream as unknown as import('node:stream/web').ReadableStream<Uint8Array>).pipe(res);
    return;
  }

  const localFile = path.resolve(uploadRoot, storedPath);
  if (!localFile.startsWith(uploadRoot) || !fs.existsSync(localFile)) {
    return res.status(404).json({ error: 'File not found.' });
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.download(localFile, downloadName);
}
