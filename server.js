import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  DATA_DIR,
  ensureCatalogueEmbeddings,
  getAiConfig,
  getEmbeddingsCache,
  IS_PROD,
  isCompatibleEmbeddingsCache,
  PORT,
} from './server/app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const aiConfig = getAiConfig();
  if (!aiConfig.configured) {
    console.warn(
      '[ArtMind] GEMINI_API_KEY is not configured or still set to placeholder. AI endpoints will return 503 and search will use local matching until GEMINI_API_KEY is set.',
    );
  }

  app.use(express.static(path.join(__dirname, 'public'), { maxAge: IS_PROD ? '7d' : 0 }));

  if (!IS_PROD) {
    app.use('/artworks', (_req, res) => {
      res.status(404).end();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    const indexFile = path.join(distDir, 'index.html');
    if (!fs.existsSync(indexFile)) {
      throw new Error('Production build missing (dist/index.html). Run "npm run build" before starting in production.');
    }
    app.use(express.static(distDir, { maxAge: '1d' }));
    app.use('/artworks', (_req, res) => {
      res.status(404).end();
    });
    app.get('*', (_req, res) => {
      res.sendFile(indexFile);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `ArtMind AI Portal server listening on http://localhost:${PORT} (${IS_PROD ? 'production' : 'development'} | Gemini configured: ${aiConfig.configured} | dataDir: ${DATA_DIR})`,
    );
    if (aiConfig.configured && !isCompatibleEmbeddingsCache(getEmbeddingsCache())) {
      ensureCatalogueEmbeddings().catch(() => {});
    }
  });

  const shutdown = (signal) => {
    console.log(`\nReceived ${signal}, shutting down ArtMind server cleanly...`);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err?.message || err);
  process.exit(1);
});
