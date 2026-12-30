let appPromise: Promise<any> | undefined;

export default async function handler(req: any, res: any) {
  process.env.NOVELLA_NO_LISTEN = 'true';
  const { createNovellaApp } = await import('../server');
  appPromise ??= createNovellaApp();
  const app = await appPromise;
  return app(req, res);
}
