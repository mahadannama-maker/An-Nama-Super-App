import { Hono } from 'hono';
import { z } from 'zod';
import {
  type AppEnv,
  requireAuth,
  requirePermission,
  resolveStudentScope,
} from '../middleware/auth.ts';
import { generateId, hashPassword } from '../utils/crypto.ts';
import { writeAuditLog } from '../utils/audit.ts';

export const studentRoutes = new Hono<AppEnv>();

studentRoutes.use('*', requireAuth);

studentRoutes.get('/', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const search = (c.req.query('q') || '').trim();
  const kelasId = c.req.query('kelasId') || '';
  const halaqahId = c.req.query('halaqahId') || '';
  const status = c.req.query('status') || '';
  const requestedStudentId = c.req.query('studentId') || c.req.header('x-active-student-id');

  const scope = resolveStudentScope(user, requestedStudentId);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conditions: string[] = ['s.deleted_at IS NULL'];
  const params: unknown[] = [];

  if (scope.restricted) {
    const placeholders = scope.allowedIds.map(() => '?').join(',');
    conditions.push(`s.student_id IN (${placeholders})`);
    params.push(...scope.allowedIds);
  }
  if (search) {
    conditions.push('(s.nama_santri LIKE ? OR s.id_santri LIKE ? OR COALESCE(u.username, \'\') LIKE ?)');
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (kelasId) {
    conditions.push('s.kelas_id = ?');
    params.push(kelasId);
  }
  if (halaqahId) {
    conditions.push('s.halaqah_id = ?');
    params.push(halaqahId);
  }
  if (status) {
    conditions.push('s.status = ?');
    params.push(status);
  }

  const rows = await db
    .prepare(
      `SELECT s.*, u.username, u.is_active as account_active,
              ac.name as kelas_nama, ac.grade_level,
              h.name as halaqah_nama,
              COALESCE(sa.balance, 0) as savings_balance,
              COALESCE(lc.total_points, 0) as total_points,
              COALESCE(lc.badge_name, 'Pemula') as badge_name
       FROM students s
       LEFT JOIN users u ON u.id = s.user_id
       LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
       LEFT JOIN halaqahs h ON h.id = s.halaqah_id
       LEFT JOIN savings_accounts sa ON sa.student_id = s.student_id
       LEFT JOIN leaderboard_cache lc ON lc.student_id = s.student_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY s.id_santri ASC`
    )
    .bind(...params)
    .all();

  return c.json({ students: rows.results });
});

studentRoutes.get('/:studentId/detail', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const studentId = c.req.param('studentId');

  const scope = resolveStudentScope(user, studentId);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const student = await db
    .prepare(
      `SELECT s.*, u.username, u.is_active as account_active,
              ac.name as kelas_nama, ac.grade_level,
              h.name as halaqah_nama, t.full_name as halaqah_teacher_name
       FROM students s
       LEFT JOIN users u ON u.id = s.user_id
       LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
       LEFT JOIN halaqahs h ON h.id = s.halaqah_id
       LEFT JOIN teachers t ON t.id = h.teacher_id
       WHERE s.student_id = ? AND s.deleted_at IS NULL`
    )
    .bind(studentId)
    .first();

  if (!student) return c.json({ error: 'Santri tidak ditemukan.' }, 404);

  const [classHistory, halaqahHistory, parents, savings, bills, recentSetoran] = await Promise.all([
    db
      .prepare(
        `SELECT sch.*, ac.name as kelas_nama, ac.grade_level, ay.name as academic_year_name
         FROM student_class_history sch
         JOIN academic_classes ac ON ac.id = sch.academic_class_id
         LEFT JOIN academic_years ay ON ay.id = sch.academic_year_id
         WHERE sch.student_id = ? ORDER BY sch.start_date DESC, sch.created_at DESC`
      )
      .bind(studentId)
      .all(),
    db
      .prepare(
        `SELECT shh.*, h.name as halaqah_name
         FROM student_halaqah_history shh
         JOIN halaqahs h ON h.id = shh.halaqah_id
         WHERE shh.student_id = ? ORDER BY shh.start_date DESC, shh.created_at DESC`
      )
      .bind(studentId)
      .all(),
    db
      .prepare(
        `SELECT ps.id, ps.relationship, ps.is_primary, u.id as parent_user_id, u.full_name, u.username, u.phone
         FROM parent_students ps
         JOIN users u ON u.id = ps.parent_user_id
         WHERE ps.student_id = ?`
      )
      .bind(studentId)
      .all(),
    db.prepare('SELECT balance FROM savings_accounts WHERE student_id = ?').bind(studentId).first<{ balance: number }>(),
    db.prepare('SELECT * FROM bills WHERE student_id = ? ORDER BY due_date DESC').bind(studentId).all(),
    db
      .prepare(
        `SELECT ts.*, h.name as halaqah_nama, t.full_name as teacher_name
         FROM tahfizh_setoran ts
         LEFT JOIN halaqahs h ON h.id = ts.halaqah_id
         LEFT JOIN teachers t ON t.id = ts.teacher_id
         WHERE ts.student_id = ? AND ts.deleted_at IS NULL
         ORDER BY ts.setoran_date DESC LIMIT 10`
      )
      .bind(studentId)
      .all(),
  ]);

  return c.json({
    student,
    classHistory: classHistory.results,
    halaqahHistory: halaqahHistory.results,
    parents: parents.results,
    savingsBalance: savings?.balance ?? 0,
    bills: bills.results,
    recentSetoran: recentSetoran.results,
  });
});

const createStudentSchema = z.object({
  id_santri: z.string().min(4).max(40),
  username: z.string().min(3).max(50).regex(/^[a-zA-Z0-9._-]+$/).optional(),
  password: z.string().min(8).max(128).optional(),
  nama_santri: z.string().min(2).max(120),
  nisn: z.string().max(30).optional().nullable(),
  jenis_kelamin: z.enum(['L', 'P']),
  tempat_lahir: z.string().max(80).optional().nullable(),
  tanggal_lahir: z.string().max(30).optional().nullable(),
  alamat: z.string().max(250).optional().nullable(),
  no_hp: z.string().max(30).optional().nullable(),
  nama_ayah: z.string().max(100).optional().nullable(),
  nama_ibu: z.string().max(100).optional().nullable(),
  kontak_wali: z.string().max(30).optional().nullable(),
  tahun_masuk: z.coerce.number().int().min(2000).max(2100),
  status: z.enum(['aktif', 'alumni', 'nonaktif', 'keluar']).default('aktif'),
  kelas_id: z.string().optional().nullable(),
  halaqah_id: z.string().optional().nullable(),
  target_juz: z.coerce.number().int().min(1).max(30).default(30),
});

studentRoutes.post('/', requirePermission('santri', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const parsed = createStudentSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Data santri tidak valid', details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  // Check duplicate id_santri
  const dupId = await db
    .prepare('SELECT student_id FROM students WHERE id_santri = ?')
    .bind(d.id_santri.trim())
    .first();
  if (dupId) {
    return c.json({ error: `ID Santri ${d.id_santri} sudah terdaftar.` }, 409);
  }

  let linkedUserId: string | null = null;
  if (d.username) {
    const dupUser = await db
      .prepare('SELECT id FROM users WHERE username = ?')
      .bind(d.username.trim())
      .first();
    if (dupUser) {
      return c.json({ error: `Username ${d.username} sudah digunakan oleh akun lain.` }, 409);
    }
    if (!d.password) {
      return c.json({ error: 'Password wajib diisi jika membuat akun login santri sekaligus.' }, 400);
    }
    const santriRole = await db.prepare("SELECT id FROM roles WHERE code = 'santri'").first<{ id: string }>();
    if (!santriRole) return c.json({ error: 'Role santri tidak ditemukan' }, 500);

    linkedUserId = generateId();
    const pwHash = await hashPassword(d.password);
    await db
      .prepare(
        `INSERT INTO users (id, username, password_hash, full_name, phone, role_id, is_active, created_at, updated_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .bind(linkedUserId, d.username.trim(), pwHash, d.nama_santri.trim(), d.no_hp || null, santriRole.id, now, now, user.id)
      .run();
  }

  const studentId = generateId();
  await db
    .prepare(
      `INSERT INTO students (
         student_id, id_santri, user_id, nisn, nama_santri, jenis_kelamin, tempat_lahir, tanggal_lahir,
         alamat, no_hp, nama_ayah, nama_ibu, kontak_wali, tahun_masuk, status, kelas_id, halaqah_id,
         target_juz, created_at, updated_at, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      studentId,
      d.id_santri.trim(),
      linkedUserId,
      d.nisn || null,
      d.nama_santri.trim(),
      d.jenis_kelamin,
      d.tempat_lahir || null,
      d.tanggal_lahir || null,
      d.alamat || null,
      d.no_hp || null,
      d.nama_ayah || null,
      d.nama_ibu || null,
      d.kontak_wali || null,
      d.tahun_masuk,
      d.status,
      d.kelas_id || null,
      d.halaqah_id || null,
      d.target_juz,
      now,
      now,
      user.id
    )
    .run();

  if (d.kelas_id) {
    const ay = await db.prepare('SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1').first<{ id: string }>();
    await db
      .prepare(
        `INSERT INTO student_class_history (id, student_id, academic_class_id, academic_year_id, start_date, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, 'Penempatan awal', ?, ?)`
      )
      .bind(generateId(), studentId, d.kelas_id, ay?.id ?? null, today, user.id, now)
      .run();
  }

  if (d.halaqah_id) {
    const hal = await db.prepare('SELECT period FROM halaqahs WHERE id = ?').bind(d.halaqah_id).first<{ period: string }>();
    await db
      .prepare(
        `INSERT INTO student_halaqah_history (id, student_id, halaqah_id, period, start_date, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, 'Penempatan awal halaqah', ?, ?)`
      )
      .bind(generateId(), studentId, d.halaqah_id, hal?.period ?? '2026/2027', today, user.id, now)
      .run();
  }

  // Create initial savings account with 0 balance
  await db
    .prepare('INSERT OR IGNORE INTO savings_accounts (student_id, balance, updated_at) VALUES (?, 0, ?)')
    .bind(studentId, now)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'CREATE_STUDENT',
    module: 'santri',
    entityType: 'student',
    entityId: studentId,
    details: { id_santri: d.id_santri, nama_santri: d.nama_santri },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, student_id: studentId });
});

const updateStudentSchema = z.object({
  nama_santri: z.string().min(2).max(120),
  nisn: z.string().max(30).optional().nullable(),
  jenis_kelamin: z.enum(['L', 'P']),
  tempat_lahir: z.string().max(80).optional().nullable(),
  tanggal_lahir: z.string().max(30).optional().nullable(),
  alamat: z.string().max(250).optional().nullable(),
  no_hp: z.string().max(30).optional().nullable(),
  nama_ayah: z.string().max(100).optional().nullable(),
  nama_ibu: z.string().max(100).optional().nullable(),
  kontak_wali: z.string().max(30).optional().nullable(),
  tahun_masuk: z.coerce.number().int().min(2000).max(2100),
  status: z.enum(['aktif', 'alumni', 'nonaktif', 'keluar']),
  target_juz: z.coerce.number().int().min(1).max(30),
});

studentRoutes.put('/:studentId', requirePermission('santri', 'edit'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const studentId = c.req.param('studentId');
  const body = await c.req.json<Record<string, any>>();
  const parsed = updateStudentSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Data santri tidak valid', details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE students SET
         nama_santri = ?, nisn = ?, jenis_kelamin = ?, tempat_lahir = ?, tanggal_lahir = ?,
         alamat = ?, no_hp = ?, nama_ayah = ?, nama_ibu = ?, kontak_wali = ?,
         tahun_masuk = ?, status = ?, target_juz = ?, updated_at = ?, updated_by = ?
       WHERE student_id = ? AND deleted_at IS NULL`
    )
    .bind(
      d.nama_santri.trim(),
      d.nisn || null,
      d.jenis_kelamin,
      d.tempat_lahir || null,
      d.tanggal_lahir || null,
      d.alamat || null,
      d.no_hp || null,
      d.nama_ayah || null,
      d.nama_ibu || null,
      d.kontak_wali || null,
      d.tahun_masuk,
      d.status,
      d.target_juz,
      now,
      user.id,
      studentId
    )
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'UPDATE_STUDENT',
    module: 'santri',
    entityType: 'student',
    entityId: studentId,
    details: { nama_santri: d.nama_santri, status: d.status },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

// Move Academic Class ONLY (preserves history and never touches halaqah_id or id_santri)
studentRoutes.post('/:studentId/move-class', requirePermission('kelas', 'edit'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const studentId = c.req.param('studentId');
  const body = await c.req.json<Record<string, any>>();
  const newKelasId = String(body.kelas_id || '').trim();
  const notes = String(body.notes || 'Perpindahan kelas akademik').trim();
  if (!newKelasId) return c.json({ error: 'Kelas tujuan wajib dipilih.' }, 400);

  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const ay = await db.prepare('SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1').first<{ id: string }>();

  await db
    .prepare('UPDATE student_class_history SET end_date = ? WHERE student_id = ? AND end_date IS NULL')
    .bind(today, studentId)
    .run();

  await db
    .prepare(
      `INSERT INTO student_class_history (id, student_id, academic_class_id, academic_year_id, start_date, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(generateId(), studentId, newKelasId, ay?.id ?? null, today, notes, user.id, now)
    .run();

  await db
    .prepare('UPDATE students SET kelas_id = ?, updated_at = ?, updated_by = ? WHERE student_id = ?')
    .bind(newKelasId, now, user.id, studentId)
    .run();

  await db
    .prepare('UPDATE leaderboard_cache SET kelas_id = ? WHERE student_id = ?')
    .bind(newKelasId, studentId)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'MOVE_ACADEMIC_CLASS',
    module: 'kelas',
    entityType: 'student',
    entityId: studentId,
    details: { newKelasId, notes },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

// Move Halaqah Diniyah ONLY (preserves history and never touches kelas_id or id_santri)
studentRoutes.post('/:studentId/move-halaqah', requirePermission('halaqah', 'edit'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const studentId = c.req.param('studentId');
  const body = await c.req.json<Record<string, any>>();
  const newHalaqahId = String(body.halaqah_id || '').trim();
  const notes = String(body.notes || 'Perpindahan halaqah diniyah').trim();
  if (!newHalaqahId) return c.json({ error: 'Halaqah tujuan wajib dipilih.' }, 400);

  const hal = await db.prepare('SELECT period FROM halaqahs WHERE id = ?').bind(newHalaqahId).first<{ period: string }>();
  if (!hal) return c.json({ error: 'Halaqah tidak ditemukan.' }, 404);

  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  await db
    .prepare('UPDATE student_halaqah_history SET end_date = ? WHERE student_id = ? AND end_date IS NULL')
    .bind(today, studentId)
    .run();

  await db
    .prepare(
      `INSERT INTO student_halaqah_history (id, student_id, halaqah_id, period, start_date, notes, created_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(generateId(), studentId, newHalaqahId, hal.period, today, notes, user.id, now)
    .run();

  await db
    .prepare('UPDATE students SET halaqah_id = ?, updated_at = ?, updated_by = ? WHERE student_id = ?')
    .bind(newHalaqahId, now, user.id, studentId)
    .run();

  await db
    .prepare('UPDATE leaderboard_cache SET halaqah_id = ? WHERE student_id = ?')
    .bind(newHalaqahId, studentId)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'MOVE_HALAQAH',
    module: 'halaqah',
    entityType: 'student',
    entityId: studentId,
    details: { newHalaqahId, notes },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

// Deactivate / soft delete guard (cannot hard delete if transactions exist)
studentRoutes.delete('/:studentId', requirePermission('santri', 'delete'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const studentId = c.req.param('studentId');
  const now = new Date().toISOString();

  const txCheck = await db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM tahfizh_setoran WHERE student_id = ?) +
        (SELECT COUNT(*) FROM savings_transactions WHERE student_id = ?) +
        (SELECT COUNT(*) FROM bills WHERE student_id = ?) +
        (SELECT COUNT(*) FROM academic_grades WHERE student_id = ?) as total_tx`
    )
    .bind(studentId, studentId, studentId, studentId)
    .first<{ total_tx: number }>();

  if (txCheck && txCheck.total_tx > 0) {
    // Soft deactivate instead of deleting historical records
    await db
      .prepare("UPDATE students SET status = 'nonaktif', updated_at = ?, updated_by = ? WHERE student_id = ?")
      .bind(now, user.id, studentId)
      .run();
    return c.json({
      ok: true,
      mode: 'deactivated',
      message: 'Santri memiliki riwayat transaksi/hafalan sehingga status diubah menjadi Nonaktif (tidak dihapus permanen).',
    });
  }

  await db
    .prepare("UPDATE students SET deleted_at = ?, status = 'nonaktif', updated_at = ?, updated_by = ? WHERE student_id = ?")
    .bind(now, now, user.id, studentId)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'DELETE_STUDENT',
    module: 'santri',
    entityType: 'student',
    entityId: studentId,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, mode: 'soft_deleted' });
});

// Bulk import students from parsed JSON array (coming from Excel import in UI)
studentRoutes.post('/import', requirePermission('santri', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) return c.json({ error: 'Tidak ada baris data untuk diimpor.' }, 400);

  const now = new Date().toISOString();
  const classes = (await db.prepare('SELECT id, name FROM academic_classes').all<{ id: string; name: string }>()).results;
  const halaqahs = (await db.prepare('SELECT id, name FROM halaqahs').all<{ id: string; name: string }>()).results;
  const classMap = new Map(classes.map((x) => [x.name.toLowerCase(), x.id]));
  const halMap = new Map(halaqahs.map((x) => [x.name.toLowerCase(), x.id]));

  let inserted = 0;
  let skipped = 0;
  for (const r of rows) {
    const idSantri = String(r.id_santri || '').trim();
    const nama = String(r.nama_santri || '').trim();
    if (!idSantri || !nama) {
      skipped++;
      continue;
    }
    const exists = await db.prepare('SELECT student_id FROM students WHERE id_santri = ?').bind(idSantri).first();
    if (exists) {
      skipped++;
      continue;
    }
    const sid = generateId();
    const kId = r.kelas ? classMap.get(String(r.kelas).trim().toLowerCase()) ?? null : null;
    const hId = r.halaqah ? halMap.get(String(r.halaqah).trim().toLowerCase()) ?? null : null;
    await db
      .prepare(
        `INSERT INTO students (student_id, id_santri, nisn, nama_santri, jenis_kelamin, nama_ayah, nama_ibu, kontak_wali, tahun_masuk, status, kelas_id, halaqah_id, created_at, updated_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'aktif', ?, ?, ?, ?, ?)`
      )
      .bind(
        sid,
        idSantri,
        r.nisn ? String(r.nisn) : null,
        nama,
        String(r.jenis_kelamin || 'L').toUpperCase() === 'P' ? 'P' : 'L',
        r.nama_ayah ? String(r.nama_ayah) : null,
        r.nama_ibu ? String(r.nama_ibu) : null,
        r.kontak_wali ? String(r.kontak_wali) : null,
        Number(r.tahun_masuk) || new Date().getFullYear(),
        kId,
        hId,
        now,
        now,
        user.id
      )
      .run();
    await db
      .prepare('INSERT OR IGNORE INTO savings_accounts (student_id, balance, updated_at) VALUES (?, 0, ?)')
      .bind(sid, now)
      .run();
    inserted++;
  }

  return c.json({ ok: true, inserted, skipped });
});
