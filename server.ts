import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './src/server/app';

// Cloud Run injects PORT. Keep 3000 as the local development fallback.
const PORT = Number.parseInt(process.env.PORT || '', 10) || 3000;

async function startServer() {
  const app = createApiApp();

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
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

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pressmark server listening on 0.0.0.0:${PORT}`);
  });

  server.on('error', (error) => {
    console.error('Pressmark server failed to start:', error);
    process.exitCode = 1;
  });
}

void startServer();
