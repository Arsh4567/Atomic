import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import assistantHandler from './api/assistant.js';
import onboardingHandler from './api/onboarding.js';
import type { ApiReq, ApiRes } from './api/_lib/core.js';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const rawPort = Number(process.env.PORT);
const PORT = Number.isInteger(rawPort) && rawPort > 0 && rawPort <= 65535 ? rawPort : 3000;
if (process.argv.includes('--production')) process.env.NODE_ENV = 'production';
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
  app.use(express.json({ limit: '256kb' }));

  // The same handlers Vercel runs
  for (const [route, handler] of [
    ['/api/assistant', assistantHandler],
    ['/api/onboarding', onboardingHandler],
  ] as const) {
    app.all(route, (req, res, next) => {
      handler(req as unknown as ApiReq, res as unknown as ApiRes).catch(next);
    });
  }
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(rootDir, 'dist');
    if (!fs.existsSync(distDir)) throw new Error('dist/ is missing. Run "npm run build" first.');
    app.use(
      express.static(distDir, {
        setHeaders: (res, file) => {
          // Files in /assets have a content hash in their name, everything else can change
          res.setHeader(
            'Cache-Control',
            file.startsWith(path.join(distDir, 'assets'))
              ? 'public, max-age=31536000, immutable'
              : 'no-cache'
          );
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EloHabit server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
