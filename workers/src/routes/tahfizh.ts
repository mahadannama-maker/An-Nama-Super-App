import { Hono } from 'hono';
import { z } from 'zod';
import {
  type AppEnv,
  requireAuth,
  requirePermission,
  resolveStudentScope,
} from '../middleware/auth.ts';
import { generateId } from '../utils/crypto.ts';
import { writeAuditLog } from '../utils/audit.ts';
import {
  calculateSetoranPoints,
  getTahfizhScoringConfig,
  recalculateStudentLeaderboard,
} from '../services/tahfizh.ts';
import { importSetoranRowsFromUpload } from '../services/legacy-import.ts';

export const tahfizhRoutes = new Hono<AppEnv>();

tahfizhRoutes.use('*', requireAuth);

tahfizhRoutes.get('/settings', async (c) => {
  const config = await getTahfizhScoringConfig(c.env.DB);
  return c.json({ settings: config });
});

tahfizhRoutes.put('/settings', requirePermission('tahfizh', 'manage_config'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();

  await db
    .prepare(
      `INSERT OR REPLACE INTO tahfizh_settings (id, weight_quality, weight_fluency, fluency_points_json, quality_categories_json, badges_json, updated_at, updated_by)
       VALUES ('default', ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      Number(body.weight_quality ?? 0.6),
      Number(body.weight_fluency ?? 0.4),
      JSON.stringify(body.fluency_points ?? {}),
      JSON.stringify(body.quality_categories ?? []),
      JSON.stringify(body.badges ?? []),
      new Date().toISOString(),
      user.id
    )
    .run();

  // Recalculate all student leaderboard entries using new scoring config
  const students = (await db.prepare('SELECT student_id FROM students WHERE deleted_at IS NULL').all<{ student_id: string }>()).results;
  for (const s of students) {
    await recalculateStudentLeaderboard(db, s.student_id);
  }

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'UPDATE_TAHFIZH_SETTINGS',
    module: 'tahfizh',
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

tahfizhRoutes.get('/setoran', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const halaqahId = c.req.query('halaqahId') || '';
  const kelasId = c.req.query('kelasId') || '';
  const teacherId = c.req.query('teacherId') || '';
  const dateFrom = c.req.query('dateFrom') || '';
  const dateTo = c.req.query('dateTo') || '';
  const requestedStudentId = c.req.query('studentId') || c.req.header('x-active-student-id');

  const scope = resolveStudentScope(user, requestedStudentId);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['ts.deleted_at IS NULL'];
  const params: unknown[] = [];

  if (scope.restricted && scope.activeStudentId) {
    conds.push('ts.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (requestedStudentId) {
    conds.push('ts.student_id = ?');
    params.push(requestedStudentId);
  }
  if (halaqahId) {
    conds.push('ts.halaqah_id = ?');
    params.push(halaqahId);
  }
  if (kelasId) {
    conds.push('s.kelas_id = ?');
    params.push(kelasId);
  }
  if (teacherId) {
    conds.push('ts.teacher_id = ?');
    params.push(teacherId);
  }
  if (dateFrom) {
    conds.push('ts.setoran_date >= ?');
    params.push(dateFrom);
  }
  if (dateTo) {
    conds.push('ts.setoran_date <= ?');
    params.push(dateTo);
  }

  const rows = await db
    .prepare(
      `SELECT ts.*, s.id_santri, s.nama_santri, ac.name as kelas_nama,
              h.name as halaqah_nama, t.full_name as teacher_name
       FROM tahfizh_setoran ts
       JOIN students s ON s.student_id = ts.student_id
       LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
       LEFT JOIN halaqahs h ON h.id = ts.halaqah_id
       LEFT JOIN teachers t ON t.id = ts.teacher_id
       WHERE ${conds.join(' AND ')}
       ORDER BY ts.setoran_date DESC, ts.created_at DESC`
    )
    .bind(...params)
    .all();

  return c.json({ setoran: rows.results });
});

const setoranSchema = z.object({
  student_id: z.string().min(1),
  teacher_id: z.string().min(1),
  setoran_date: z.string().min(8),
  setoran_time: z.string().min(4),
  juz: z.coerce.number().int().min(1).max(30),
  surah_name: z.string().min(1).max(80),
  ayat_start: z.coerce.number().int().min(1),
  ayat_end: z.coerce.number().int().min(1),
  quality_score: z.coerce.number().min(0).max(100),
  fluency_level: z.string().min(1),
  notes: z.string().max(400).optional().nullable(),
});

tahfizhRoutes.post('/setoran', requirePermission('tahfizh', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const parsed = setoranSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Data setoran tidak valid', details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;

  // Always resolve student's current halaqah_id from master student record!
  const student = await db
    .prepare('SELECT student_id, halaqah_id FROM students WHERE student_id = ? AND deleted_at IS NULL')
    .bind(d.student_id)
    .first<{ student_id: string; halaqah_id: string | null }>();
  if (!student) return c.json({ error: 'Santri tidak ditemukan.' }, 404);
  if (!student.halaqah_id) {
    return c.json({ error: 'Santri belum ditempatkan di Halaqah Diniyah. Silakan atur halaqah santri terlebih dahulu.' }, 400);
  }

  const config = await getTahfizhScoringConfig(db);
  const points = calculateSetoranPoints(d.quality_score, d.fluency_level, config);
  const id = generateId();
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO tahfizh_setoran (
         id, student_id, halaqah_id, teacher_id, setoran_date, setoran_time, juz, surah_name,
         ayat_start, ayat_end, quality_score, fluency_level, points_earned, notes, created_at, updated_at, created_by
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      student.student_id,
      student.halaqah_id,
      d.teacher_id,
      d.setoran_date,
      d.setoran_time,
      d.juz,
      d.surah_name.trim(),
      d.ayat_start,
      d.ayat_end,
      d.quality_score,
      d.fluency_level,
      points,
      d.notes || null,
      now,
      now,
      user.id
    )
    .run();

  await recalculateStudentLeaderboard(db, student.student_id);

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'CREATE_SETORAN',
    module: 'tahfizh',
    entityType: 'tahfizh_setoran',
    entityId: id,
    details: { student_id: student.student_id, juz: d.juz, surah: d.surah_name, points },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, id, points_earned: points });
});

tahfizhRoutes.post('/setoran/import', requirePermission('tahfizh', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) {
    return c.json({ error: 'Tidak ada baris data setoran untuk diimpor.' }, 400);
  }
  if (rows.length > 3000) {
    return c.json({ error: 'Maksimal 3.000 baris per unggahan.' }, 400);
  }

  const summary = await importSetoranRowsFromUpload(db, user.id, rows);
  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'IMPORT_SETORAN_CSV',
    module: 'tahfizh',
    details: summary,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, ...summary });
});

tahfizhRoutes.put('/setoran/:id', requirePermission('tahfizh', 'edit'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();
  const parsed = setoranSchema.omit({ student_id: true }).safeParse(body);
  if (!parsed.success) return c.json({ error: 'Data setoran tidak valid' }, 400);

  const existing = await db
    .prepare('SELECT student_id FROM tahfizh_setoran WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<{ student_id: string }>();
  if (!existing) return c.json({ error: 'Setoran tidak ditemukan.' }, 404);

  const config = await getTahfizhScoringConfig(db);
  const d = parsed.data;
  const points = calculateSetoranPoints(d.quality_score, d.fluency_level, config);

  await db
    .prepare(
      `UPDATE tahfizh_setoran SET
         teacher_id = ?, setoran_date = ?, setoran_time = ?, juz = ?, surah_name = ?,
         ayat_start = ?, ayat_end = ?, quality_score = ?, fluency_level = ?, points_earned = ?,
         notes = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      d.teacher_id,
      d.setoran_date,
      d.setoran_time,
      d.juz,
      d.surah_name,
      d.ayat_start,
      d.ayat_end,
      d.quality_score,
      d.fluency_level,
      points,
      d.notes || null,
      new Date().toISOString(),
      id
    )
    .run();

  await recalculateStudentLeaderboard(db, existing.student_id);
  return c.json({ ok: true, points_earned: points });
});

tahfizhRoutes.delete('/setoran/:id', requirePermission('tahfizh', 'delete'), async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const existing = await db
    .prepare('SELECT student_id FROM tahfizh_setoran WHERE id = ? AND deleted_at IS NULL')
    .bind(id)
    .first<{ student_id: string }>();
  if (!existing) return c.json({ error: 'Setoran tidak ditemukan.' }, 404);

  await db.prepare('UPDATE tahfizh_setoran SET deleted_at = ? WHERE id = ?').bind(new Date().toISOString(), id).run();
  await recalculateStudentLeaderboard(db, existing.student_id);
  return c.json({ ok: true });
});

tahfizhRoutes.get('/progress/:studentId', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const studentId = c.req.param('studentId');
  const scope = resolveStudentScope(user, studentId);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const student = await db
    .prepare(
      `SELECT s.*, ac.name as kelas_nama, h.name as halaqah_nama, t.full_name as pembimbing_nama
       FROM students s
       LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
       LEFT JOIN halaqahs h ON h.id = s.halaqah_id
       LEFT JOIN teachers t ON t.id = h.teacher_id
       WHERE s.student_id = ? AND s.deleted_at IS NULL`
    )
    .bind(studentId)
    .first();
  if (!student) return c.json({ error: 'Santri tidak ditemukan.' }, 404);

  const summary = await db
    .prepare('SELECT * FROM leaderboard_cache WHERE student_id = ?')
    .bind(studentId)
    .first();

  const history = (
    await db
      .prepare(
        `SELECT ts.*, h.name as halaqah_nama, t.full_name as teacher_name
         FROM tahfizh_setoran ts
         LEFT JOIN halaqahs h ON h.id = ts.halaqah_id
         LEFT JOIN teachers t ON t.id = ts.teacher_id
         WHERE ts.student_id = ? AND ts.deleted_at IS NULL
         ORDER BY ts.setoran_date DESC, ts.created_at DESC`
      )
      .bind(studentId)
      .all()
  ).results;

  const juzProgress = (
    await db
      .prepare(
        `SELECT juz, COUNT(*) as setoran_count, ROUND(AVG(quality_score), 1) as avg_score, SUM(points_earned) as points
         FROM tahfizh_setoran WHERE student_id = ? AND deleted_at IS NULL
         GROUP BY juz ORDER BY juz ASC`
      )
      .bind(studentId)
      .all()
  ).results;

  return c.json({ student, summary, history, juzProgress });
});

tahfizhRoutes.get('/leaderboard', async (c) => {
  const db = c.env.DB;
  const halaqahId = c.req.query('halaqahId') || '';
  const kelasId = c.req.query('kelasId') || '';

  const conds = ['s.deleted_at IS NULL', "s.status = 'aktif'"];
  const params: unknown[] = [];
  if (halaqahId) {
    conds.push('lc.halaqah_id = ?');
    params.push(halaqahId);
  }
  if (kelasId) {
    conds.push('lc.kelas_id = ?');
    params.push(kelasId);
  }

  const rows = (
    await db
      .prepare(
        `SELECT lc.*, s.id_santri, s.nama_santri, ac.name as kelas_nama, h.name as halaqah_nama
         FROM leaderboard_cache lc
         JOIN students s ON s.student_id = lc.student_id
         LEFT JOIN academic_classes ac ON ac.id = lc.kelas_id
         LEFT JOIN halaqahs h ON h.id = lc.halaqah_id
         WHERE ${conds.join(' AND ')}
         ORDER BY lc.total_points DESC, lc.avg_score DESC`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ leaderboard: rows });
});
