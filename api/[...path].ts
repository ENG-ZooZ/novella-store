import express from 'express';

process.env.NOVELLA_NO_LISTEN = 'true';

let appPromise: Promise<express.Express> | undefined;

export default async function handler(
  req: express.Request,
  res: express.Response
) {
  const { createNovellaApp } = await import('../server.ts');

  appPromise ??= createNovellaApp({ skipFrontend: true });

  const app = await appPromise;
  return app(req, res);
}
