import { Hono } from 'hono';
import { type AppEnv, requireAuth, requirePermission } from '../middleware/auth.ts';
import { generateId, hashPassword } from '../utils/crypto.ts';
import { writeAuditLog } from '../utils/audit.ts';

export const masterRoutes = new Hono<AppEnv>();

masterRoutes.use('*', requireAuth);

// Academic Classes (VII - XII)
masterRoutes.get('/classes', async (c) => {
  const db = c.env.DB;
  const rows = (
    await db
      .prepare(
        `SELECT ac.*, ay.name as academic_year_name, t.full_name as homeroom_teacher_name,
                (SELECT COUNT(*) FROM students s WHERE s.kelas_id = ac.id AND s.deleted_at IS NULL AND s.status = 'aktif') as student_count
         FROM academic_classes ac
         LEFT JOIN academic_years ay ON ay.id = ac.academic_year_id
         LEFT JOIN teachers t ON t.id = ac.homeroom_teacher_id
         ORDER BY ac.grade_level ASC, ac.name ASC`
      )
      .all()
  ).results;
  return c.json({ classes: rows });
});

masterRoutes.post('/classes', requirePermission('kelas', 'create'), async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const gradeLevel = String(body.grade_level || '').trim();
  const name = String(body.name || '').trim();
  if (!['VII', 'VIII', 'IX', 'X', 'XI', 'XII'].includes(gradeLevel) || !name) {
    return c.json({ error: 'Jenjang (VII-XII) dan nama kelas wajib valid.' }, 400);
  }
  const now = new Date().toISOString();
  const ay = await db.prepare('SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1').first<{ id: string }>();
  const id = generateId();
  await db
    .prepare(
      `INSERT INTO academic_classes (id, grade_level, name, academic_year_id, homeroom_teacher_id, capacity, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .bind(id, gradeLevel, name, body.academic_year_id || ay?.id || null, body.homeroom_teacher_id || null, Number(body.capacity) || 32, now, now)
    .run();
  return c.json({ ok: true, id });
});

masterRoutes.put('/classes/:id', requirePermission('kelas', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();
  const gradeLevel = String(body.grade_level || '').trim();
  const name = String(body.name || '').trim();
  if (!['VII', 'VIII', 'IX', 'X', 'XI', 'XII'].includes(gradeLevel) || !name) {
    return c.json({ error: 'Jenjang (VII-XII) dan nama kelas wajib valid.' }, 400);
  }
  const existing = await db.prepare('SELECT id FROM academic_classes WHERE id = ?').bind(id).first();
  if (!existing) return c.json({ error: 'Kelas akademik tidak ditemukan.' }, 404);

  await db
    .prepare(
      `UPDATE academic_classes SET grade_level = ?, name = ?, homeroom_teacher_id = ?, capacity = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      gradeLevel,
      name,
      body.homeroom_teacher_id || null,
      Number(body.capacity) || 32,
      body.is_active === false || body.is_active === 0 ? 0 : 1,
      new Date().toISOString(),
      id
    )
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UPDATE_ACADEMIC_CLASS',
    module: 'kelas',
    entityType: 'academic_class',
    entityId: id,
    details: { gradeLevel, name },
    ipAddress: c.get('ipAddress'),
  });
  return c.json({ ok: true });
});

masterRoutes.delete('/classes/:id', requirePermission('kelas', 'delete'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db.prepare('SELECT id, name FROM academic_classes WHERE id = ?').bind(id).first<{ id: string; name: string }>();
  if (!existing) return c.json({ error: 'Kelas akademik tidak ditemukan.' }, 404);

  const refCount = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM students WHERE kelas_id = ?) +
        (SELECT COUNT(*) FROM schedules WHERE academic_class_id = ?) +
        (SELECT COUNT(*) FROM academic_grades WHERE academic_class_id = ?) +
        (SELECT COUNT(*) FROM student_class_history WHERE academic_class_id = ?) as total`
    )
    .bind(id, id, id, id)
    .first<{ total: number }>();

  const now = new Date().toISOString();
  if (refCount && refCount.total > 0) {
    await db
      .prepare('UPDATE academic_classes SET is_active = 0, updated_at = ? WHERE id = ?')
      .bind(now, id)
      .run();
    await writeAuditLog(db, {
      userId: actor.id,
      username: actor.username,
      action: 'DEACTIVATE_ACADEMIC_CLASS',
      module: 'kelas',
      entityType: 'academic_class',
      entityId: id,
      details: { name: existing.name },
      ipAddress: c.get('ipAddress'),
    });
    return c.json({
      ok: true,
      mode: 'deactivated',
      message: `Kelas ${existing.name} masih memiliki riwayat santri/jadwal/nilai sehingga dinonaktifkan.`,
    });
  }

  await db.prepare('DELETE FROM academic_classes WHERE id = ?').bind(id).run();
  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'DELETE_ACADEMIC_CLASS',
    module: 'kelas',
    entityType: 'academic_class',
    entityId: id,
    details: { name: existing.name },
    ipAddress: c.get('ipAddress'),
  });
  return c.json({ ok: true, mode: 'deleted', message: `Kelas ${existing.name} berhasil dihapus.` });
});

// Halaqahs (Diniyah groups — strictly separate from academic classes)
masterRoutes.get('/halaqahs', async (c) => {
  const db = c.env.DB;
  const rows = (
    await db
      .prepare(
        `SELECT h.*, t1.full_name as teacher_name, t2.full_name as musyrif_name,
                (SELECT COUNT(*) FROM students s WHERE s.halaqah_id = h.id AND s.deleted_at IS NULL AND s.status = 'aktif') as student_count
         FROM halaqahs h
         LEFT JOIN teachers t1 ON t1.id = h.teacher_id
         LEFT JOIN teachers t2 ON t2.id = h.musyrif_id
         ORDER BY h.is_archived ASC, h.name ASC`
      )
      .all()
  ).results;
  return c.json({ halaqahs: rows });
});

masterRoutes.post('/halaqahs', requirePermission('halaqah', 'create'), async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const name = String(body.name || '').trim();
  if (!name) return c.json({ error: 'Nama halaqah wajib diisi.' }, 400);
  const now = new Date().toISOString();
  const id = generateId();
  await db
    .prepare(
      `INSERT INTO halaqahs (id, name, period, teacher_id, musyrif_id, description, is_archived, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .bind(id, name, body.period || '2026/2027', body.teacher_id || null, body.musyrif_id || null, body.description || null, now, now)
    .run();
  return c.json({ ok: true, id });
});

masterRoutes.put('/halaqahs/:id', requirePermission('halaqah', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();
  const name = String(body.name || '').trim();
  if (!name) return c.json({ error: 'Nama halaqah wajib diisi.' }, 400);

  const existing = await db.prepare('SELECT id FROM halaqahs WHERE id = ?').bind(id).first();
  if (!existing) return c.json({ error: 'Halaqah tidak ditemukan.' }, 404);

  await db
    .prepare(
      `UPDATE halaqahs SET name = ?, period = ?, teacher_id = ?, musyrif_id = ?, description = ?, is_archived = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      name,
      body.period || '2026/2027',
      body.teacher_id || null,
      body.musyrif_id || null,
      body.description || null,
      body.is_archived ? 1 : 0,
      new Date().toISOString(),
      id
    )
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UPDATE_HALAQAH',
    module: 'halaqah',
    entityType: 'halaqah',
    entityId: id,
    details: { name },
    ipAddress: c.get('ipAddress'),
  });
  return c.json({ ok: true });
});

masterRoutes.delete('/halaqahs/:id', requirePermission('halaqah', 'delete'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db.prepare('SELECT id, name FROM halaqahs WHERE id = ?').bind(id).first<{ id: string; name: string }>();
  if (!existing) return c.json({ error: 'Halaqah tidak ditemukan.' }, 404);

  const refCount = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM students WHERE halaqah_id = ?) +
        (SELECT COUNT(*) FROM tahfizh_setoran WHERE halaqah_id = ?) +
        (SELECT COUNT(*) FROM student_halaqah_history WHERE halaqah_id = ?) +
        (SELECT COUNT(*) FROM tahsin_progress WHERE halaqah_id = ?) +
        (SELECT COUNT(*) FROM iqro_progress WHERE halaqah_id = ?) +
        (SELECT COUNT(*) FROM tilawah_progress WHERE halaqah_id = ?) +
        (SELECT COUNT(*) FROM arbain_progress WHERE halaqah_id = ?) +
        (SELECT COUNT(*) FROM tuhfatul_progress WHERE halaqah_id = ?) as total`
    )
    .bind(id, id, id, id, id, id, id, id)
    .first<{ total: number }>();

  const now = new Date().toISOString();
  if (refCount && refCount.total > 0) {
    await db.prepare('UPDATE halaqahs SET is_archived = 1, updated_at = ? WHERE id = ?').bind(now, id).run();
    await writeAuditLog(db, {
      userId: actor.id,
      username: actor.username,
      action: 'ARCHIVE_HALAQAH',
      module: 'halaqah',
      entityType: 'halaqah',
      entityId: id,
      details: { name: existing.name },
      ipAddress: c.get('ipAddress'),
    });
    return c.json({
      ok: true,
      mode: 'archived',
      message: `${existing.name} memiliki riwayat santri/hafalan sehingga diarsipkan.`,
    });
  }

  await db.prepare('DELETE FROM halaqahs WHERE id = ?').bind(id).run();
  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'DELETE_HALAQAH',
    module: 'halaqah',
    entityType: 'halaqah',
    entityId: id,
    details: { name: existing.name },
    ipAddress: c.get('ipAddress'),
  });
  return c.json({ ok: true, mode: 'deleted', message: `${existing.name} berhasil dihapus.` });
});

// Teachers & Staff
masterRoutes.get('/teachers', async (c) => {
  const db = c.env.DB;
  const rows = (
    await db
      .prepare(
        `SELECT t.*, u.username, r.name as role_name, r.code as role_code
         FROM teachers t
         LEFT JOIN users u ON u.id = t.user_id
         LEFT JOIN roles r ON r.id = u.role_id
         WHERE t.deleted_at IS NULL
         ORDER BY t.full_name ASC`
      )
      .all()
  ).results;
  return c.json({ teachers: rows });
});

masterRoutes.post('/teachers', requirePermission('guru', 'create'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const fullName = String(body.full_name || '').trim();
  if (!fullName) return c.json({ error: 'Nama guru wajib diisi.' }, 400);

  const now = new Date().toISOString();
  let userId: string | null = null;
  if (body.username && body.password && body.role_id) {
    const dup = await db.prepare('SELECT id FROM users WHERE username = ?').bind(body.username.trim()).first();
    if (dup) return c.json({ error: 'Username sudah digunakan.' }, 409);
    userId = generateId();
    const pwHash = await hashPassword(body.password);
    await db
      .prepare(
        `INSERT INTO users (id, username, password_hash, full_name, email, phone, role_id, is_active, created_at, updated_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .bind(userId, body.username.trim(), pwHash, fullName, body.email || null, body.phone || null, body.role_id, now, now, actor.id)
      .run();
  }

  const id = generateId();
  await db
    .prepare(
      `INSERT INTO teachers (id, user_id, employee_code, full_name, gender, specialization, phone, email, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?, ?)`
    )
    .bind(
      id,
      userId,
      body.employee_code || null,
      fullName,
      body.gender === 'P' ? 'P' : 'L',
      body.specialization || null,
      body.phone || null,
      body.email || null,
      now,
      now
    )
    .run();
  return c.json({ ok: true, id });
});

masterRoutes.put('/teachers/:id', requirePermission('guru', 'edit'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();
  const fullName = String(body.full_name || '').trim();
  if (!fullName) return c.json({ error: 'Nama guru wajib diisi.' }, 400);

  const existing = await db.prepare('SELECT id FROM teachers WHERE id = ? AND deleted_at IS NULL').bind(id).first();
  if (!existing) return c.json({ error: 'Data guru tidak ditemukan.' }, 404);

  await db
    .prepare(
      `UPDATE teachers SET employee_code = ?, full_name = ?, gender = ?, specialization = ?, phone = ?, email = ?, status = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      body.employee_code || null,
      fullName,
      body.gender === 'P' ? 'P' : 'L',
      body.specialization || null,
      body.phone || null,
      body.email || null,
      body.status === 'nonaktif' ? 'nonaktif' : 'aktif',
      new Date().toISOString(),
      id
    )
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'UPDATE_TEACHER',
    module: 'guru',
    entityType: 'teacher',
    entityId: id,
    details: { full_name: fullName, status: body.status },
    ipAddress: c.get('ipAddress'),
  });
  return c.json({ ok: true });
});

masterRoutes.delete('/teachers/:id', requirePermission('guru', 'delete'), async (c) => {
  const actor = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT id, full_name FROM teachers WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<{ id: string; full_name: string }>();
  if (!existing) return c.json({ error: 'Data guru tidak ditemukan.' }, 404);

  const now = new Date().toISOString();
  await db
    .prepare("UPDATE teachers SET deleted_at = ?, status = 'nonaktif', updated_at = ? WHERE id = ?")
    .bind(now, now, id)
    .run();

  await writeAuditLog(db, {
    userId: actor.id,
    username: actor.username,
    action: 'DELETE_TEACHER',
    module: 'guru',
    entityType: 'teacher',
    entityId: id,
    details: { full_name: existing.full_name },
    ipAddress: c.get('ipAddress'),
  });
  return c.json({ ok: true, message: `Data ${existing.full_name} berhasil dihapus.` });
});

// Academic Years & Semesters
masterRoutes.get('/academic-periods', async (c) => {
  const db = c.env.DB;
  const years = (await db.prepare('SELECT * FROM academic_years ORDER BY start_date DESC').all()).results;
  const semesters = (await db.prepare('SELECT * FROM semesters ORDER BY semester_number ASC').all()).results;
  return c.json({ years, semesters });
});

masterRoutes.post('/academic-years', requirePermission('akademik', 'manage_config'), async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const now = new Date().toISOString();
  const id = generateId();
  if (body.is_active) {
    await db.prepare('UPDATE academic_years SET is_active = 0').run();
  }
  await db
    .prepare(
      'INSERT INTO academic_years (id, name, start_date, end_date, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(id, body.name, body.start_date, body.end_date, body.is_active ? 1 : 0, now, now)
    .run();
  await db
    .prepare(
      'INSERT INTO semesters (id, academic_year_id, name, semester_number, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?, ?)'
    )
    .bind(generateId(), id, `Ganjil ${body.name}`, body.is_active ? 1 : 0, now, now)
    .run();
  await db
    .prepare(
      'INSERT INTO semesters (id, academic_year_id, name, semester_number, is_active, created_at, updated_at) VALUES (?, ?, ?, 2, 0, ?, ?)'
    )
    .bind(generateId(), id, `Genap ${body.name}`, now, now)
    .run();
  return c.json({ ok: true, id });
});
