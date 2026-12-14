import { Hono } from 'hono';
import { type AppEnv, requireAuth, requirePermission } from '../middleware/auth.ts';
import { generateId } from '../utils/crypto.ts';
import { writeAuditLog } from '../utils/audit.ts';
import { seedSampleInstitutionData } from '../db/bootstrap.ts';
import { importLegacyMahadHistory } from '../services/legacy-import.ts';

export const systemRoutes = new Hono<AppEnv>();

systemRoutes.use('*', requireAuth);

// App settings
systemRoutes.get('/settings', async (c) => {
  const rows = (await c.env.DB.prepare('SELECT key, value_json, category, updated_at FROM app_settings').all()).results;
  const settings: Record<string, unknown> = {};
  for (const r of rows as { key: string; value_json: string }[]) {
    settings[r.key] = JSON.parse(r.value_json);
  }
  return c.json({ settings });
});

systemRoutes.put('/settings/:key', requirePermission('settings', 'manage_config'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const key = c.req.param('key');
  const body = await c.req.json<Record<string, any>>();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT OR REPLACE INTO app_settings (key, value_json, category, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(key, JSON.stringify(body.value ?? body), key, now, user.id)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'UPDATE_APP_SETTING',
    module: 'settings',
    entityType: 'app_settings',
    entityId: key,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

// Notifications for current user
systemRoutes.get('/notifications', async (c) => {
  const user = c.get('user');
  const rows = (
    await c.env.DB.prepare(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30'
    )
      .bind(user.id)
      .all()
  ).results;
  return c.json({ notifications: rows });
});

systemRoutes.post('/notifications/read-all', async (c) => {
  const user = c.get('user');
  await c.env.DB.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').bind(user.id).run();
  return c.json({ ok: true });
});

// Audit Logs
systemRoutes.get('/audit-logs', requirePermission('audit', 'view'), async (c) => {
  const rows = (
    await c.env.DB.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 150').all()
  ).results;
  return c.json({ logs: rows });
});

// Database stats & backup (Super Admin / Database Manager)
systemRoutes.get('/database/info', requirePermission('database', 'view'), async (c) => {
  const db = c.env.DB;
  const tableNames = [
    'users',
    'roles',
    'students',
    'teachers',
    'parents',
    'parent_students',
    'academic_classes',
    'halaqahs',
    'subjects',
    'schedules',
    'academic_grades',
    'tahfizh_setoran',
    'tahsin_progress',
    'iqro_progress',
    'tilawah_progress',
    'arbain_progress',
    'tuhfatul_progress',
    'permission_requests',
    'savings_accounts',
    'savings_transactions',
    'bills',
    'bill_payments',
    'audit_logs',
    'login_logs',
    'files',
  ];

  const tables: { name: string; count: number }[] = [];
  for (const t of tableNames) {
    const res = await db.prepare(`SELECT COUNT(*) as cnt FROM ${t}`).first<{ cnt: number }>();
    tables.push({ name: t, count: res?.cnt ?? 0 });
  }

  const migrations = (
    await db.prepare('SELECT * FROM database_migrations ORDER BY applied_at DESC').all()
  ).results;

  return c.json({
    status: 'connected',
    engine: db.isLocalNode ? 'SQLite (Local D1 Compatible)' : 'Cloudflare D1',
    tables,
    migrations,
  });
});

systemRoutes.get('/database/backup', requirePermission('database', 'export'), async (c) => {
  const db = c.env.DB;
  const tables = [
    'app_settings',
    'academic_years',
    'semesters',
    'academic_classes',
    'halaqahs',
    'subjects',
    'students',
    'teachers',
    'tahfizh_settings',
    'tahfizh_setoran',
    'tahsin_progress',
    'iqro_progress',
    'tilawah_progress',
    'arbain_progress',
    'tuhfatul_progress',
    'academic_grades',
    'permission_requests',
    'savings_accounts',
    'savings_transactions',
    'bills',
    'bill_payments',
  ];
  const dump: Record<string, unknown[]> = {};
  for (const t of tables) {
    dump[t] = (await db.prepare(`SELECT * FROM ${t}`).all()).results;
  }
  return c.json({
    exportedAt: new Date().toISOString(),
    version: '1.0',
    data: dump,
  });
});

systemRoutes.post('/database/seed-sample', requirePermission('database', 'manage_config'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const existingStudents = await db.prepare('SELECT COUNT(*) as cnt FROM students').first<{ cnt: number }>();
  if (existingStudents && existingStudents.cnt > 0) {
    return c.json({ error: 'Database sudah berisi data santri. Reset/kosongkan terlebih dahulu jika ingin mengisi ulang data contoh.' }, 400);
  }
  const summary = await seedSampleInstitutionData(db, user.id);
  return c.json({ ok: true, summary });
});

systemRoutes.post('/database/import-legacy-csv', requirePermission('database', 'manage_config'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const summary = await importLegacyMahadHistory(db, user.id);

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'IMPORT_LEGACY_CSV_HISTORY',
    module: 'database',
    details: summary,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, summary });
});

// File upload to R2 / Local Bucket, with D1 fallback for free-tier Workers without R2
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_D1_FALLBACK_BYTES = 700 * 1024;

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

systemRoutes.post('/files/upload', async (c) => {
  const user = c.get('user');
  const formData = await c.req.formData();
  const file = formData.get('file');
  if (!file || typeof file === 'string') {
    return c.json({ error: 'File tidak ditemukan.' }, 400);
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return c.json({ error: 'Format file harus JPG, PNG, WebP, atau PDF.' }, 400);
  }
  const hasBucket = Boolean(c.env.BUCKET);
  const limit = hasBucket ? MAX_UPLOAD_BYTES : MAX_D1_FALLBACK_BYTES;
  if (file.size > limit) {
    return c.json(
      {
        error: hasBucket
          ? 'Ukuran file maksimal 5 MB.'
          : 'Ukuran lampiran maksimal 700 KB pada mode penyimpanan D1 (tanpa R2).',
      },
      400
    );
  }

  const fileId = generateId();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const r2Key = `uploads/${new Date().toISOString().slice(0, 7)}/${fileId}_${safeName}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  await c.env.DB
    .prepare(
      'INSERT INTO files (id, r2_key, original_name, mime_type, size_bytes, uploaded_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(fileId, r2Key, safeName, file.type, file.size, user.id, new Date().toISOString())
    .run();

  if (c.env.BUCKET) {
    await c.env.BUCKET.put(r2Key, bytes, file.type);
  } else {
    await c.env.DB.exec(
      'CREATE TABLE IF NOT EXISTS file_blobs (file_id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE, content_base64 TEXT NOT NULL)'
    );
    await c.env.DB
      .prepare('INSERT INTO file_blobs (file_id, content_base64) VALUES (?, ?)')
      .bind(fileId, uint8ToBase64(bytes))
      .run();
  }

  return c.json({ ok: true, id: fileId, url: `/api/system/files/${fileId}`, name: safeName });
});

systemRoutes.get('/files/:id', async (c) => {
  const fileId = c.req.param('id');
  const row = await c.env.DB
    .prepare('SELECT r2_key, mime_type, original_name FROM files WHERE id = ?')
    .bind(fileId)
    .first<{ r2_key: string; mime_type: string; original_name: string }>();
  if (!row) return c.json({ error: 'File tidak ditemukan.' }, 404);

  if (c.env.BUCKET) {
    const obj = await c.env.BUCKET.get(row.r2_key);
    if (obj) {
      return new Response(obj.data as unknown as BodyInit, {
        headers: {
          'Content-Type': obj.contentType || row.mime_type,
          'Content-Disposition': `inline; filename="${row.original_name}"`,
        },
      });
    }
  }

  const blobRow = await c.env.DB
    .prepare('SELECT content_base64 FROM file_blobs WHERE file_id = ?')
    .bind(fileId)
    .first<{ content_base64: string }>()
    .catch(() => null);

  if (!blobRow) return c.json({ error: 'Objek file tidak tersedia di storage.' }, 404);

  return new Response(base64ToUint8(blobRow.content_base64) as unknown as BodyInit, {
    headers: {
      'Content-Type': row.mime_type,
      'Content-Disposition': `inline; filename="${row.original_name}"`,
    },
  });
});
