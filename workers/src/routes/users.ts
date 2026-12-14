import { Hono } from 'hono';
import { z } from 'zod';
import { type AppEnv, requireAuth, requirePermission } from '../middleware/auth.ts';
import { generateId, hashPassword } from '../utils/crypto.ts';
import { writeAuditLog } from '../utils/audit.ts';

export const userRoutes = new Hono<AppEnv>();

userRoutes.use('*', requireAuth);

userRoutes.get('/', requirePermission('users', 'view'), async (c) => {
  const db = c.env.DB;
  const search = (c.req.query('q') || '').trim();
  const roleFilter = c.req.query('roleId') || '';

  const conds = ['u.deleted_at IS NULL'];
  const params: unknown[] = [];
  if (search) {
    conds.push('(u.username LIKE ? OR u.full_name LIKE ? OR COALESCE(s.id_santri, \'\') LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (roleFilter) {
    conds.push('u.role_id = ?');
    params.push(roleFilter);
  }

  const users = await db
    .prepare(
      `SELECT u.id, u.username, u.full_name, u.email, u.phone, u.role_id, u.is_active,
              u.failed_login_attempts, u.locked_until, u.last_login_at, u.created_at,
              r.code as role_code, r.name as role_name,
              s.student_id, s.id_santri, s.nama_santri
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN students s ON s.user_id = u.id AND s.deleted_at IS NULL
       WHERE ${conds.join(' AND ')}
       ORDER BY u.created_at DESC`
    )
    .bind(...params)
    .all();

  return c.json({ users: users.results });
});

const createUserSchema = z.object({
  username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9._-]+$/),
  password: z.string().min(8).max(128),
  full_name: z.string().min(2).max(120),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(30).optional().nullable(),
  role_id: z.string().min(1),
  student_id: z.string().optional().nullable(),
});

userRoutes.post('/', requirePermission('users', 'create'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Data user tidak valid', details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;

  const dup = await db.prepare('SELECT id FROM users WHERE username = ?').bind(d.username.trim()).first();
  if (dup) return c.json({ error: `Username "${d.username}" sudah digunakan.` }, 409);

  const now = new Date().toISOString();
  const userId = generateId();
  const pwHash = await hashPassword(d.password);

  await db
    .prepare(
      `INSERT INTO users (id, username, password_hash, full_name, email, phone, role_id, is_active, created_at, updated_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
    )
    .bind(userId, d.username.trim(), pwHash, d.full_name.trim(), d.email || null, d.phone || null, d.role_id, now, now, actor.id)
    .run();

  if (d.student_id) {
    await db
      .prepare('UPDATE students SET user_id = ?, updated_at = ? WHERE student_id = ?')
      .bind(userId, now, d.student_id)
      .run();
  }

  const roleRow = await db.prepare('SELECT code FROM roles WHERE id = ?').bind(d.role_id).first<{ code: string }>();
  if (roleRow?.code === 'orang_tua') {
    await db
      .prepare('INSERT OR IGNORE INTO parents (id, user_id, full_name, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(generateId(), userId, d.full_name.trim(), d.phone || null, now, now)
      .run();
  }

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'CREATE_USER',
    module: 'users',
    entityType: 'user',
    entityId: userId,
    details: { username: d.username, role_id: d.role_id },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, id: userId });
});

// Edit user (including changing username WITHOUT touching student.id_santri!)
userRoutes.put('/:id', requirePermission('users', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const targetId = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();

  const username = String(body.username || '').trim();
  const fullName = String(body.full_name || '').trim();
  const roleId = String(body.role_id || '').trim();
  const isActive = body.is_active === undefined ? 1 : body.is_active ? 1 : 0;

  if (!username || !/^[a-zA-Z0-9._-]+$/.test(username) || !fullName || !roleId) {
    return c.json({ error: 'Username, nama lengkap, dan role wajib valid.' }, 400);
  }

  const dup = await db
    .prepare('SELECT id FROM users WHERE username = ? AND id != ?')
    .bind(username, targetId)
    .first();
  if (dup) return c.json({ error: `Username "${username}" sudah digunakan akun lain.` }, 409);

  const now = new Date().toISOString();
  await db
    .prepare(
      `UPDATE users SET username = ?, full_name = ?, email = ?, phone = ?, role_id = ?, is_active = ?, updated_at = ?, updated_by = ?
       WHERE id = ?`
    )
    .bind(username, fullName, body.email || null, body.phone || null, roleId, isActive, now, actor.id, targetId)
    .run();

  if (body.student_id !== undefined) {
    await db.prepare('UPDATE students SET user_id = NULL WHERE user_id = ?').bind(targetId).run();
    if (body.student_id) {
      await db.prepare('UPDATE students SET user_id = ? WHERE student_id = ?').bind(targetId, body.student_id).run();
    }
  }

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UPDATE_USER',
    module: 'users',
    entityType: 'user',
    entityId: targetId,
    details: { username, isActive },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

userRoutes.delete('/:id', requirePermission('users', 'delete'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const targetId = c.req.param('id');

  if (targetId === actor.id) {
    return c.json({ error: 'Anda tidak dapat menghapus akun yang sedang digunakan.' }, 400);
  }

  const target = await db
    .prepare(
      `SELECT u.id, u.username, r.code as role_code
       FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.deleted_at IS NULL`
    )
    .bind(targetId)
    .first<{ id: string; username: string; role_code: string }>();
  if (!target) return c.json({ error: 'Akun pengguna tidak ditemukan.' }, 404);

  if (target.role_code === 'super_admin') {
    const cnt = await db
      .prepare(
        `SELECT COUNT(*) as c FROM users u JOIN roles r ON r.id = u.role_id
         WHERE r.code = 'super_admin' AND u.deleted_at IS NULL AND u.is_active = 1`
      )
      .first<{ c: number }>();
    if ((cnt?.c ?? 0) <= 1) {
      return c.json({ error: 'Minimal harus ada 1 akun Super Admin aktif di sistem.' }, 400);
    }
  }

  const now = new Date().toISOString();
  await db.prepare('UPDATE students SET user_id = NULL, updated_at = ? WHERE user_id = ?').bind(now, targetId).run();
  await db.prepare('UPDATE teachers SET user_id = NULL, updated_at = ? WHERE user_id = ?').bind(now, targetId).run();
  await db.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(now, targetId).run();
  await db
    .prepare('UPDATE users SET deleted_at = ?, is_active = 0, updated_at = ?, updated_by = ? WHERE id = ?')
    .bind(now, now, actor.id, targetId)
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'DELETE_USER',
    module: 'users',
    entityType: 'user',
    entityId: targetId,
    details: { username: target.username },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

userRoutes.post('/:id/reset-password', requirePermission('users', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const targetId = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();
  const newPassword = String(body.newPassword || '');
  if (newPassword.length < 8) {
    return c.json({ error: 'Password baru minimal 8 karakter.' }, 400);
  }
  const pwHash = await hashPassword(newPassword);
  await db
    .prepare('UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, updated_at = ?, updated_by = ? WHERE id = ?')
    .bind(pwHash, new Date().toISOString(), actor.id, targetId)
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'ADMIN_RESET_PASSWORD',
    module: 'users',
    entityType: 'user',
    entityId: targetId,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

// Bulk create student user accounts (for students without accounts yet)
userRoutes.post('/bulk-student-accounts', requirePermission('users', 'create'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const defaultPassword = String(body.defaultPassword || '');
  const prefix = String(body.usernamePrefix || '').trim();
  if (defaultPassword.length < 8) {
    return c.json({ error: 'Password awal minimal 8 karakter.' }, 400);
  }

  const santriRole = await db.prepare("SELECT id FROM roles WHERE code = 'santri'").first<{ id: string }>();
  if (!santriRole) return c.json({ error: 'Role santri tidak ditemukan' }, 500);

  const students = (
    await db
      .prepare('SELECT student_id, id_santri, nisn, nama_santri, no_hp FROM students WHERE user_id IS NULL AND deleted_at IS NULL')
      .all<{ student_id: string; id_santri: string; nisn: string | null; nama_santri: string; no_hp: string | null }>()
  ).results;

  const pwHash = await hashPassword(defaultPassword);
  const now = new Date().toISOString();
  let created = 0;

  for (const s of students) {
    // Separate username from id_santri (prefer NISN or prefixed sequence, fallback cleanly)
    let candidate = (s.nisn && s.nisn.trim()) || `${prefix || 'u'}${s.id_santri.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`;
    const dup = await db.prepare('SELECT id FROM users WHERE username = ?').bind(candidate).first();
    if (dup) {
      candidate = `${candidate}_${Math.floor(100 + Math.random() * 899)}`;
    }
    const uid = generateId();
    await db
      .prepare(
        `INSERT INTO users (id, username, password_hash, full_name, phone, role_id, is_active, created_at, updated_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .bind(uid, candidate, pwHash, s.nama_santri, s.no_hp, santriRole.id, now, now, actor.id)
      .run();
    await db.prepare('UPDATE students SET user_id = ?, updated_at = ? WHERE student_id = ?').bind(uid, now, s.student_id).run();
    created++;
  }

  return c.json({ ok: true, created });
});

// Parent <-> Multiple Students management
userRoutes.get('/parents', requirePermission('orang_tua', 'view'), async (c) => {
  const db = c.env.DB;
  const parents = (
    await db
      .prepare(
        `SELECT u.id as user_id, u.username, u.full_name, u.phone, u.email, u.is_active,
                p.address, p.occupation
         FROM users u
         JOIN roles r ON r.id = u.role_id
         LEFT JOIN parents p ON p.user_id = u.id
         WHERE r.code = 'orang_tua' AND u.deleted_at IS NULL
         ORDER BY u.full_name ASC`
      )
      .all()
  ).results as Record<string, unknown>[];

  const links = (
    await db
      .prepare(
        `SELECT ps.id, ps.parent_user_id, ps.student_id, ps.relationship, ps.is_primary, ps.verified,
                s.id_santri, s.nama_santri, ac.name as kelas_nama, h.name as halaqah_nama
         FROM parent_students ps
         JOIN students s ON s.student_id = ps.student_id
         LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
         LEFT JOIN halaqahs h ON h.id = s.halaqah_id
         WHERE s.deleted_at IS NULL`
      )
      .all()
  ).results as Record<string, unknown>[];

  return c.json({ parents, links });
});

userRoutes.post('/parents/link', requirePermission('orang_tua', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const parentUserId = String(body.parent_user_id || '').trim();
  const studentId = String(body.student_id || '').trim();
  const relationship = String(body.relationship || 'Wali').trim();
  const isPrimary = body.is_primary ? 1 : 0;

  if (!parentUserId || !studentId) {
    return c.json({ error: 'Akun orang tua dan santri wajib dipilih.' }, 400);
  }

  const dup = await db
    .prepare('SELECT id FROM parent_students WHERE parent_user_id = ? AND student_id = ?')
    .bind(parentUserId, studentId)
    .first();
  if (dup) {
    return c.json({ error: 'Relasi orang tua dan santri ini sudah ada.' }, 409);
  }

  const linkId = generateId();
  await db
    .prepare(
      `INSERT INTO parent_students (id, parent_user_id, student_id, relationship, is_primary, verified, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    )
    .bind(linkId, parentUserId, studentId, relationship, isPrimary, new Date().toISOString())
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'LINK_PARENT_STUDENT',
    module: 'orang_tua',
    entityType: 'parent_students',
    entityId: linkId,
    details: { parentUserId, studentId, relationship },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, id: linkId });
});

userRoutes.put('/parents/:userId', requirePermission('orang_tua', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const userId = c.req.param('userId');
  const body = await c.req.json<Record<string, any>>();
  const fullName = String(body.full_name || '').trim();
  if (!fullName) return c.json({ error: 'Nama orang tua wajib diisi.' }, 400);

  const existing = await db
    .prepare(
      `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND r.code = 'orang_tua' AND u.deleted_at IS NULL`
    )
    .bind(userId)
    .first();
  if (!existing) return c.json({ error: 'Akun orang tua tidak ditemukan.' }, 404);

  const now = new Date().toISOString();
  await db
    .prepare('UPDATE users SET full_name = ?, phone = ?, email = ?, is_active = ?, updated_at = ?, updated_by = ? WHERE id = ?')
    .bind(
      fullName,
      body.phone || null,
      body.email || null,
      body.is_active === false || body.is_active === 0 ? 0 : 1,
      now,
      actor.id,
      userId
    )
    .run();

  await db
    .prepare(
      `INSERT INTO parents (id, user_id, full_name, phone, address, occupation, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         full_name = excluded.full_name,
         phone = excluded.phone,
         address = excluded.address,
         occupation = excluded.occupation,
         updated_at = excluded.updated_at`
    )
    .bind(generateId(), userId, fullName, body.phone || null, body.address || null, body.occupation || null, now, now)
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UPDATE_PARENT',
    module: 'orang_tua',
    entityType: 'parent',
    entityId: userId,
    details: { fullName },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

userRoutes.put('/parents/link/:linkId', requirePermission('orang_tua', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const linkId = c.req.param('linkId');
  const body = await c.req.json<Record<string, any>>();
  const relationship = String(body.relationship || 'Wali').trim();
  const isPrimary = body.is_primary ? 1 : 0;

  const existing = await db.prepare('SELECT id FROM parent_students WHERE id = ?').bind(linkId).first();
  if (!existing) return c.json({ error: 'Relasi tidak ditemukan.' }, 404);

  await db
    .prepare('UPDATE parent_students SET relationship = ?, is_primary = ? WHERE id = ?')
    .bind(relationship, isPrimary, linkId)
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UPDATE_PARENT_LINK',
    module: 'orang_tua',
    entityType: 'parent_students',
    entityId: linkId,
    details: { relationship, isPrimary },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

userRoutes.delete('/parents/link/:linkId', requirePermission('orang_tua', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const linkId = c.req.param('linkId');
  await db.prepare('DELETE FROM parent_students WHERE id = ?').bind(linkId).run();
  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UNLINK_PARENT_STUDENT',
    module: 'orang_tua',
    entityType: 'parent_students',
    entityId: linkId,
    ipAddress: c.get('ipAddress'),
  });
  return c.json({ ok: true });
});

// Roles & Granular Permissions management
userRoutes.get('/roles/all', async (c) => {
  const db = c.env.DB;
  const roles = (await db.prepare('SELECT * FROM roles ORDER BY is_system DESC, name ASC').all()).results;
  const permissions = (await db.prepare('SELECT * FROM permissions ORDER BY module ASC, action ASC').all()).results;
  const rolePermissions = (await db.prepare('SELECT role_id, permission_id FROM role_permissions').all()).results;
  return c.json({ roles, permissions, rolePermissions });
});

userRoutes.post('/roles', requirePermission('roles', 'create'), async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const code = String(body.code || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const name = String(body.name || '').trim();
  const description = String(body.description || '').trim();
  if (!code || !name) return c.json({ error: 'Kode dan nama role wajib diisi.' }, 400);

  const now = new Date().toISOString();
  const id = generateId();
  await db
    .prepare('INSERT INTO roles (id, code, name, description, is_system, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)')
    .bind(id, code, name, description, now, now)
    .run();
  return c.json({ ok: true, id });
});

userRoutes.put('/roles/:roleId/permissions', requirePermission('roles', 'manage_config'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const roleId = c.req.param('roleId');
  const body = await c.req.json<Record<string, any>>();
  const permissionIds: string[] = Array.isArray(body.permissionIds) ? body.permissionIds : [];

  await db.prepare('DELETE FROM role_permissions WHERE role_id = ?').bind(roleId).run();
  for (const pid of permissionIds) {
    await db
      .prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)')
      .bind(roleId, pid)
      .run();
  }

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UPDATE_ROLE_PERMISSIONS',
    module: 'roles',
    entityType: 'role',
    entityId: roleId,
    details: { count: permissionIds.length },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

userRoutes.get('/login-logs', requirePermission('audit', 'view'), async (c) => {
  const db = c.env.DB;
  const rows = (
    await db.prepare('SELECT * FROM login_logs ORDER BY created_at DESC LIMIT 100').all()
  ).results;
  return c.json({ logs: rows });
});
