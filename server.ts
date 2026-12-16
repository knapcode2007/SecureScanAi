import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import analyzeEmailHandler from './api/analyze-email.js';
import deleteHistoryHandler from './api/delete-history.js';
import historyHandler from './api/history.js';
import scanUrlHandler from './api/scan-url.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

  // Delegate /api/* directly to the Vercel Serverless Function handlers
  app.all('/api/scan-url', (req, res) => scanUrlHandler(req, res));
  app.all('/api/analyze-email', (req, res) => analyzeEmailHandler(req, res));
  app.all('/api/history', (req, res) => historyHandler(req, res));
  app.all('/api/delete-history', (req, res) => deleteHistoryHandler(req, res));

  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProduction) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SecureScan AI preview server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SecureScan AI server:', err);
  process.exit(1);
});
