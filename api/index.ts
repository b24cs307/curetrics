import type { IncomingMessage, ServerResponse } from 'node:http';

type RequestHandler = (req: IncomingMessage, res: ServerResponse) => unknown;

let cachedHandler: Promise<RequestHandler> | null = null;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  if (req.url && (req.url === '/api' || req.url.startsWith('/api?'))) {
    const parsed = new URL(req.url, 'http://localhost');
    const subpath = parsed.searchParams.get('__ct_path');
    if (subpath !== null) {
      parsed.searchParams.delete('__ct_path');
      const qs = parsed.searchParams.toString();
      req.url = `/api/${subpath}${qs ? `?${qs}` : ''}`;
    }
  }
  if (!cachedHandler) {
    // @ts-ignore Compiled server output generated during npm run build
    cachedHandler = import('../server/dist/src/index.js').then((mod) => mod.default as RequestHandler);
  }
  const app = await cachedHandler;
  return app(req, res);
}
