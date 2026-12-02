import 'dotenv/config';
import http from 'node:http';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import * as helmet from 'helmet';
import multer from 'multer';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './lib/env.js';
import { setSocketServer } from './lib/notify.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { healthcareRouter } from './routes/healthcare.js';
import { labsRouter } from './routes/labs.js';
import { legacyRouter } from './routes/legacy.js';
import { partnersRouter } from './routes/partners.js';
import { paymentsRouter } from './routes/payments.js';
import { pharmacyRouter } from './routes/pharmacy.js';
import { ridesRouter } from './routes/rides.js';
import { supportRouter } from './routes/support.js';

export function createApp() {
  const app = express();
  if (env.isVercel || env.isProd) {
    app.set('trust proxy', 1);
  }

  app.use(helmet.default());
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as unknown as { rawBody?: Buffer }).rawBody = buf;
      },
    }),
  );
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'curetrics-api' }));

  app.use('/api', authRouter);
  app.use('/api', healthcareRouter);
  app.use('/api', paymentsRouter);
  app.use('/api', labsRouter);
  app.use('/api', ridesRouter);
  app.use('/api', pharmacyRouter);
  app.use('/api', supportRouter);
  app.use('/api', partnersRouter);
  app.use('/api', adminRouter);
  app.use('/api', legacyRouter);

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    if (err instanceof multer.MulterError) {
      return res.status(400).json({
        error: err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds the size limit.' : 'Invalid file upload.',
      });
    }
    if (err instanceof Error && /(Resume|Prescription|Report|Profile photo) must be/i.test(err.message)) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: 'Unexpected server error.' });
  });

  return app;
}

const app = createApp();

if (env.isVercel === false && process.env.VITEST !== 'true') {
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: env.clientUrl, credentials: true },
  });
  setSocketServer(io);

  io.on('connection', (socket) => {
    socket.on('join:conversation', (conversationId: string) => {
      if (typeof conversationId === 'string' && conversationId.length < 64) {
        socket.join(`conv:${conversationId}`);
      }
    });
    socket.on('join:user', (payload: { role?: string; id?: string }) => {
      if (payload?.role && payload?.id) {
        socket.join(`${payload.role}:${payload.id}`);
      }
    });
  });

  httpServer.listen(env.port, () => {
    console.log(`CureTrics API & Socket.IO listening on ${env.port}`);
  });
}

export default app;
