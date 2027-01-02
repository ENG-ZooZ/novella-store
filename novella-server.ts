import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { initializeDatabase } from './server/db.js';
import { adminRouter } from './server/routes/admin.js';
import { authRouter } from './server/routes/auth.js';
import { paymentsRouter } from './server/routes/payments.js';
import { publicRouter } from './server/routes/public.js';
import { webhooksRouter } from './server/routes/webhooks.js';
import { securityHeadersMiddleware } from './server/security.js';

// Express 4 does not forward rejected promises from async handlers to error middleware.
function catchAsyncHandlers(router: express.Router): void {
  for (const layer of (router as unknown as { stack: any[] }).stack) {
    const handlers = layer.route ? layer.route.stack : [layer];
    for (const entry of handlers) {
      const handler = entry.handle;
      if (!handler || handler.length === 4) continue;
      entry.handle = (req: Request, res: Response, next: NextFunction) => {
        try {
          Promise.resolve(handler(req, res, next)).catch(next);
        } catch (error) {
          next(error);
        }
      };
    }
  }
}

export async function createNovellaApp(options?: { skipFrontend?: boolean }): Promise<express.Express> {
  await initializeDatabase();

  for (const router of [adminRouter, authRouter, paymentsRouter, publicRouter, webhooksRouter]) {
    catchAsyncHandlers(router);
  }

  const app = express();
  app.set('trust proxy', 1);
  app.use(securityHeadersMiddleware);

  app.use(
    express.json({
      limit: '10mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  const uploadsDir = path.resolve(process.cwd(), 'public', 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir));

  app.use('/api/auth', authRouter);
  app.use('/api/payments', paymentsRouter);
  app.use('/api/webhooks', webhooksRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', publicRouter);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!options?.skipFrontend) {
    if (process.env.NODE_ENV === 'production') {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      const { createServer: createViteServer } = await import('vite');

      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });

      app.use(vite.middlewares);
    }
  }

  // Global error handler — never expose internal stack traces to clients
  app.use((err: Error & { status?: number; statusCode?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (process.env.NODE_ENV !== 'test') {
      console.error('Unhandled server error:', err.message);
    }

    if (!res.headersSent) {
      const statusCode = Number(err.statusCode ?? err.status ?? 500);
      const safeStatus = statusCode >= 400 && statusCode < 600 ? statusCode : 500;
      const message = err.type === 'entity.too.large' || safeStatus === 413
        ? 'Request is too large. Please use a smaller image.'
        : safeStatus === 400
          ? 'Invalid request data.'
          : 'An unexpected server error occurred.';

      res.status(safeStatus).json({ error: message });
    }
  });

  return app;
}

if (
  process.env.NOVELLA_NO_LISTEN !== 'true' &&
  !process.env.VERCEL
) {
  const port = Number(process.env.PORT) || 3000;
  createNovellaApp()
    .then((app) => {
      app.listen(port, '0.0.0.0', () => {
        console.log(`NOVELLA server listening on http://localhost:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start NOVELLA server:', err);
      process.exit(1);
    });
}
