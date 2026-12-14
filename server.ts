import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createServer as createViteServer } from 'vite';
import { createApiApp } from './workers/src/app.ts';
import { createLocalR2Bucket, createNodeD1Database } from './workers/src/db/node-d1.ts';
import { ensureSystemDefaults } from './workers/src/db/bootstrap.ts';

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

async function startServer() {
  const dbPath = path.resolve(process.cwd(), 'data/annama.db');
  const uploadsPath = path.resolve(process.cwd(), 'data/uploads');
  const db = createNodeD1Database(dbPath);
  const bucket = createLocalR2Bucket(uploadsPath);

  // Apply SQLite migration 0001_init.sql
  const migrationSqlPath = path.resolve(process.cwd(), 'database/migrations/0001_init.sql');
  const migrationSql = fs.readFileSync(migrationSqlPath, 'utf8');
  await db.exec(migrationSql);
  await db
    .prepare(
      'INSERT OR IGNORE INTO database_migrations (version, name, applied_at) VALUES (?, ?, ?)'
    )
    .bind('0001', 'init_schema', new Date().toISOString())
    .run();

  await ensureSystemDefaults(db);

  const honoApp = createApiApp();
  const app = express();
  app.set('trust proxy', true);

  // Forward /api/* requests to Hono using standard Web Request/Response
  app.use('/api', async (req, res) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
      const url = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (Array.isArray(v)) {
          v.forEach((item) => headers.append(k, item));
        } else if (v !== undefined) {
          headers.set(k, v);
        }
      }

      let bodyBuffer: Buffer | undefined;
      if (!['GET', 'HEAD'].includes(req.method.toUpperCase())) {
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        if (chunks.length > 0) {
          bodyBuffer = Buffer.concat(chunks);
        }
      }

      const webReq = new Request(url, {
        method: req.method,
        headers,
        body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
      });

      const webRes = await honoApp.fetch(webReq, {
        DB: db,
        BUCKET: bucket,
        SESSION_SECRET,
        APP_URL: process.env.APP_URL,
        WHATSAPP_API_URL: process.env.WHATSAPP_API_URL,
        WHATSAPP_API_TOKEN: process.env.WHATSAPP_API_TOKEN,
      });

      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        if (key.toLowerCase() === 'set-cookie') {
          const existing = res.getHeader('Set-Cookie');
          if (existing) {
            const arr = Array.isArray(existing) ? existing.map(String) : [String(existing)];
            res.setHeader('Set-Cookie', [...arr, value]);
          } else {
            res.setHeader('Set-Cookie', value);
          }
        } else {
          res.setHeader(key, value);
        }
      });

      const arrayBuf = await webRes.arrayBuffer();
      res.send(Buffer.from(arrayBuf));
    } catch (err) {
      console.error('Bridge error:', err);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  });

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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AN-NAMA' SUPER APP running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
