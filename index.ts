import express from 'express';

process.env.NOVELLA_NO_LISTEN = 'true';

const { createNovellaApp } = await import('./server.ts');

const app: express.Express = await createNovellaApp({
  skipFrontend: true,
});

export default app;