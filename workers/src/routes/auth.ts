import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import {
  type AppEnv,
  SESSION_COOKIE_NAME,
  getClientIp,
  isHttpsRequest,
  requireAuth,
} from '../middleware/auth.ts';
import { ensureSystemDefaults, seedSampleInstitutionData } from '../db/bootstrap.ts';
import { importLegacyMahadHistory } from '../services/legacy-import.ts';
import { generateId, generateRandomToken, hashPassword, sha256Hex, verifyPassword } from '../utils/crypto.ts';
import { writeAuditLog } from '../utils/audit.ts';

export const authRoutes = new Hono<AppEnv>();

const loginRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkIpRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = loginRateBuckets.get(ip);
  if (!bucket || bucket.resetAt < now) {
    loginRateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 25) return false;
  bucket.count += 1;
  return true;
}

authRoutes.get('/setup-status', async (c) => {
  const db = c.env.DB;
  await ensureSystemDefaults(db);
  const adminCount = await db
    .prepare(
      `SELECT COUNT(*) as cnt FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE r.code = 'super_admin' AND u.deleted_at IS NULL`
    )
    .first<{ cnt: number }>();

  const identityRow = await db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'identity'")
    .first<{ value_json: string }>();
  const identity = identityRow ? JSON.parse(identityRow.value_json) : null;

  return c.json({
    needsSetup: !adminCount || adminCount.cnt === 0,
    identity,
  });
});

const setupSchema = z.object({
  institutionName: z.string().min(2).max(120),
  appName: z.string().min(2).max(80),
  fullName: z.string().min(2).max(100),
  username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().email().optional().or(z.literal('')),
  password: z.string().min(8).max(128),
  includeSampleData: z.boolean().optional(),
  includeLegacyHistory: z.boolean().optional(),
});

authRoutes.post('/setup', async (c) => {
  const db = c.env.DB;
  await ensureSystemDefaults(db);

  const existing = await db
    .prepare(
      `SELECT COUNT(*) as cnt FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE r.code = 'super_admin' AND u.deleted_at IS NULL`
    )
    .first<{ cnt: number }>();

  if (existing && existing.cnt > 0) {
    return c.json({ error: 'Inisialisasi pertama sudah selesai dan terkunci.' }, 403);
  }

  const body = await c.req.json<Record<string, any>>();
  const parsed = setupSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Data setup tidak valid', details: parsed.error.flatten() }, 400);
  }

  const { institutionName, appName, fullName, username, email, password, includeSampleData, includeLegacyHistory } = parsed.data;
  const now = new Date().toISOString();

  const superRole = await db
    .prepare("SELECT id FROM roles WHERE code = 'super_admin'")
    .first<{ id: string }>();
  if (!superRole) {
    return c.json({ error: 'Role Super Admin tidak ditemukan.' }, 500);
  }

  const adminId = generateId();
  const pwHash = await hashPassword(password);

  await db
    .prepare(
      `INSERT INTO users (id, username, password_hash, full_name, email, role_id, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .bind(adminId, username.trim(), pwHash, fullName.trim(), email || null, superRole.id, now, now)
    .run();

  // Update app identity
  const existingIdentityRow = await db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'identity'")
    .first<{ value_json: string }>();
  const currentIdentity = existingIdentityRow ? JSON.parse(existingIdentityRow.value_json) : {};
  await db
    .prepare(
      `INSERT OR REPLACE INTO app_settings (key, value_json, category, updated_at, updated_by)
       VALUES ('identity', ?, 'identity', ?, ?)`
    )
    .bind(
      JSON.stringify({
        ...currentIdentity,
        appName: appName.trim(),
        institutionName: institutionName.trim(),
      }),
      now,
      adminId
    )
    .run();

  let sampleSummary = null;
  if (includeSampleData) {
    sampleSummary = await seedSampleInstitutionData(db, adminId);
  }

  let legacySummary = null;
  if (includeLegacyHistory) {
    legacySummary = await importLegacyMahadHistory(db, adminId);
  }

  await writeAuditLog(db, {
    userId: adminId,
    username: username.trim(),
    action: 'FIRST_TIME_SETUP',
    module: 'system',
    entityType: 'user',
    entityId: adminId,
    details: { includeSampleData: Boolean(includeSampleData), includeLegacyHistory: Boolean(includeLegacyHistory) },
    ipAddress: getClientIp(c),
  });

  return c.json({
    ok: true,
    message: 'Super Admin pertama berhasil dibuat.',
    sampleSummary,
    legacySummary,
  });
});

const loginSchema = z.object({
  username: z.string().min(1).max(80),
  password: z.string().min(1).max(128),
});

authRoutes.post('/login', async (c) => {
  const db = c.env.DB;
  const ip = getClientIp(c);
  if (!checkIpRateLimit(ip)) {
    return c.json({ error: 'Terlalu banyak percobaan login. Silakan tunggu 1 menit.' }, 429);
  }

  const body = await c.req.json<Record<string, any>>();
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Username dan password wajib diisi.' }, 400);
  }

  const username = parsed.data.username.trim();
  const password = parsed.data.password;
  const now = new Date();
  const nowIso = now.toISOString();
  const ua = c.req.header('user-agent') || 'unknown';

  const secRow = await db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'security'")
    .first<{ value_json: string }>();
  const secCfg = secRow
    ? JSON.parse(secRow.value_json)
    : { sessionDurationHours: 24, maxLoginAttempts: 5, lockoutMinutes: 15 };

  const user = await db
    .prepare(
      `SELECT u.*, r.code as role_code, r.name as role_name
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.username = ? AND u.deleted_at IS NULL`
    )
    .bind(username)
    .first<{
      id: string;
      username: string;
      password_hash: string;
      full_name: string;
      is_active: number;
      failed_login_attempts: number;
      locked_until: string | null;
      role_id: string;
      role_code: string;
      role_name: string;
    }>();

  if (!user) {
    await db
      .prepare(
        'INSERT INTO login_logs (id, user_id, username, success, reason, ip_address, user_agent, created_at) VALUES (?, NULL, ?, 0, ?, ?, ?, ?)'
      )
      .bind(generateId(), username, 'Username tidak ditemukan', ip, ua, nowIso)
      .run();
    return c.json({ error: 'Username atau password salah.' }, 401);
  }

  if (user.is_active !== 1) {
    await db
      .prepare(
        'INSERT INTO login_logs (id, user_id, username, success, reason, ip_address, user_agent, created_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?)'
      )
      .bind(generateId(), user.id, username, 'Akun nonaktif', ip, ua, nowIso)
      .run();
    return c.json({ error: 'Akun Anda sedang dinonaktifkan. Hubungi administrator.' }, 403);
  }

  if (user.locked_until && user.locked_until > nowIso) {
    return c.json(
      { error: `Akun terkunci sementara karena percobaan login gagal berulang. Coba lagi setelah ${new Date(user.locked_until).toLocaleTimeString('id-ID')}.` },
      429
    );
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    const newFails = user.failed_login_attempts + 1;
    const maxAttempts = Number(secCfg.maxLoginAttempts ?? 5);
    const lockMins = Number(secCfg.lockoutMinutes ?? 15);
    const lockedUntil =
      newFails >= maxAttempts ? new Date(now.getTime() + lockMins * 60_000).toISOString() : null;

    await db
      .prepare('UPDATE users SET failed_login_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?')
      .bind(newFails, lockedUntil, nowIso, user.id)
      .run();

    await db
      .prepare(
        'INSERT INTO login_logs (id, user_id, username, success, reason, ip_address, user_agent, created_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?)'
      )
      .bind(generateId(), user.id, username, 'Password salah', ip, ua, nowIso)
      .run();

    return c.json({ error: 'Username atau password salah.' }, 401);
  }

  // Successful login -> reset fail counter and create session
  const rawToken = generateRandomToken(32);
  const tokenHash = await sha256Hex(rawToken);
  const durationHours = Number(secCfg.sessionDurationHours ?? 24);
  const expiresAt = new Date(now.getTime() + durationHours * 3600_000).toISOString();

  await db
    .prepare(
      'UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?'
    )
    .bind(nowIso, nowIso, user.id)
    .run();

  await db
    .prepare(
      'INSERT INTO sessions (id, user_id, token_hash, expires_at, ip_address, user_agent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(generateId(), user.id, tokenHash, expiresAt, ip, ua, nowIso)
    .run();

  await db
    .prepare(
      'INSERT INTO login_logs (id, user_id, username, success, reason, ip_address, user_agent, created_at) VALUES (?, ?, ?, 1, ?, ?, ?, ?)'
    )
    .bind(generateId(), user.id, username, 'Login berhasil', ip, ua, nowIso)
    .run();

  const secure = isHttpsRequest(c);
  setCookie(c, SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'None' : 'Lax',
    partitioned: secure,
    path: '/',
    maxAge: durationHours * 3600,
  });

  return c.json({ ok: true, message: 'Login berhasil' });
});

authRoutes.post('/logout', requireAuth, async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  await db
    .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), user.sessionId)
    .run();

  const secure = isHttpsRequest(c);
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: '/',
    secure,
    sameSite: secure ? 'None' : 'Lax',
  });
  return c.json({ ok: true });
});

authRoutes.get('/me', requireAuth, async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const settingsRows = (await db.prepare('SELECT key, value_json FROM app_settings').all<{ key: string; value_json: string }>()).results;
  const settings: Record<string, unknown> = {};
  for (const r of settingsRows) {
    settings[r.key] = JSON.parse(r.value_json);
  }
  return c.json({ user, settings });
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

authRoutes.post('/change-password', requireAuth, async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Password baru minimal 8 karakter.' }, 400);
  }

  const row = await db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ password_hash: string }>();
  if (!row || !(await verifyPassword(parsed.data.currentPassword, row.password_hash))) {
    return c.json({ error: 'Password saat ini tidak sesuai.' }, 400);
  }

  const newHash = await hashPassword(parsed.data.newPassword);
  await db
    .prepare('UPDATE users SET password_hash = ?, updated_at = ?, updated_by = ? WHERE id = ?')
    .bind(newHash, new Date().toISOString(), user.id, user.id)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'CHANGE_PASSWORD',
    module: 'auth',
    entityType: 'user',
    entityId: user.id,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, message: 'Password berhasil diperbarui.' });
});

// Forgot password flow: request reset token (admin can also inspect/issue recovery code)
authRoutes.post('/forgot-password/request', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>().catch(() => ({} as Record<string, any>));
  const username = String(body.username ?? '').trim();
  if (!username) return c.json({ error: 'Username wajib diisi.' }, 400);

  const user = await db
    .prepare('SELECT id, username, email, phone FROM users WHERE username = ? AND is_active = 1 AND deleted_at IS NULL')
    .bind(username)
    .first<{ id: string; username: string; email: string | null; phone: string | null }>();

  // Always return neutral response so account enumeration is prevented, while recording notification if user exists
  if (user) {
    const rawCode = generateRandomToken(4).toUpperCase();
    const tokenHash = await sha256Hex(rawCode);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 30 * 60_000).toISOString();
    await db
      .prepare(
        'INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .bind(generateId(), user.id, tokenHash, expiresAt, now.toISOString())
      .run();

    // Notify Super Admin in-app so admin can assist recovery securely
    await db
      .prepare(
        `INSERT INTO notifications (id, user_id, channel, title, message, is_read, delivery_status, created_at)
         SELECT ?, u.id, 'in_app', 'Permintaan Reset Password', ?, 0, 'sent', ?
         FROM users u JOIN roles r ON r.id = u.role_id WHERE r.code = 'super_admin' AND u.deleted_at IS NULL`
      )
      .bind(
        generateId(),
        `Akun "${user.username}" mengajukan permintaan pemulihan password (Kode verifikasi admin: ${rawCode}, berlaku 30 menit).`,
        now.toISOString()
      )
      .run();
  }

  return c.json({
    ok: true,
    message:
      'Jika username terdaftar dan aktif, permintaan pemulihan password telah dikirim ke Administrator Pesantren untuk verifikasi kode pemulihan.',
  });
});

authRoutes.post('/forgot-password/confirm', async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>().catch(() => ({} as Record<string, any>));
  const username = String(body.username ?? '').trim();
  const code = String(body.code ?? '').trim().toUpperCase();
  const newPassword = String(body.newPassword ?? '');

  if (!username || !code || newPassword.length < 8) {
    return c.json({ error: 'Username, kode pemulihan, dan password baru (min. 8 karakter) wajib diisi.' }, 400);
  }

  const user = await db
    .prepare('SELECT id FROM users WHERE username = ? AND is_active = 1 AND deleted_at IS NULL')
    .bind(username)
    .first<{ id: string }>();
  if (!user) return c.json({ error: 'Kode pemulihan tidak valid atau kedaluwarsa.' }, 400);

  const tokenHash = await sha256Hex(code);
  const nowIso = new Date().toISOString();
  const tokenRow = await db
    .prepare(
      `SELECT id FROM password_reset_tokens
       WHERE user_id = ? AND token_hash = ? AND used_at IS NULL AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`
    )
    .bind(user.id, tokenHash, nowIso)
    .first<{ id: string }>();

  if (!tokenRow) {
    return c.json({ error: 'Kode pemulihan tidak valid atau sudah kedaluwarsa.' }, 400);
  }

  const newHash = await hashPassword(newPassword);
  await db
    .prepare('UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?')
    .bind(newHash, nowIso, user.id)
    .run();
  await db
    .prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?')
    .bind(nowIso, tokenRow.id)
    .run();

  return c.json({ ok: true, message: 'Password berhasil diatur ulang. Silakan login.' });
});

authRoutes.get('/sessions', requireAuth, async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const rows = await db
    .prepare(
      `SELECT id, ip_address, user_agent, created_at, expires_at, revoked_at
       FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20`
    )
    .bind(user.id)
    .all();
  return c.json({ sessions: rows.results, currentSessionId: user.sessionId });
});

authRoutes.delete('/sessions/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  await db
    .prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ?')
    .bind(new Date().toISOString(), id, user.id)
    .run();
  return c.json({ ok: true });
});
