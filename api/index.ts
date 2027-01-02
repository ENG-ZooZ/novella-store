
import type { Express, Request, Response } from 'express';
import { createNovellaApp } from '../novella-server.js';

let appPromise: Promise<Express> | undefined;

export default async function handler(
  req: Request,
  res: Response
) {
  try {
    appPromise ??= createNovellaApp({ skipFrontend: true });

    const app = await appPromise;
    return app(req, res);
  } catch (error) {
    console.error('NOVELLA API initialization failed:', error);

    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        error: 'NOVELLA API initialization failed.'
      }));
    }
  }
}
