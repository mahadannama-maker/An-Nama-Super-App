import { Hono } from 'hono';
import {
  type AppEnv,
  requireAuth,
  requirePermission,
  resolveStudentScope,
} from '../middleware/auth.ts';
import { generateId } from '../utils/crypto.ts';

export const academicRoutes = new Hono<AppEnv>();

academicRoutes.use('*', requireAuth);

// Subjects
academicRoutes.get('/subjects', async (c) => {
  const rows = (await c.env.DB.prepare('SELECT * FROM subjects ORDER BY category ASC, name ASC').all()).results;
  return c.json({ subjects: rows });
});

academicRoutes.post('/subjects', requirePermission('akademik', 'create'), async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const now = new Date().toISOString();
  const id = generateId();
  await db
    .prepare(
      'INSERT INTO subjects (id, code, name, category, kkm, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
    )
    .bind(id, body.code, body.name, body.category || 'Umum', Number(body.kkm || 75), now, now)
    .run();
  return c.json({ ok: true, id });
});

// Academic Schedules (MUST use academic_class_id)
academicRoutes.get('/schedules', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  let kelasId = c.req.query('kelasId') || '';
  const teacherId = c.req.query('teacherId') || '';

  if (scope.restricted && scope.activeStudentId) {
    const st = await db
      .prepare('SELECT kelas_id FROM students WHERE student_id = ?')
      .bind(scope.activeStudentId)
      .first<{ kelas_id: string | null }>();
    kelasId = st?.kelas_id || '__NONE__';
  }

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (kelasId) {
    conds.push('sc.academic_class_id = ?');
    params.push(kelasId);
  }
  if (teacherId) {
    conds.push('sc.teacher_id = ?');
    params.push(teacherId);
  }

  const rows = (
    await db
      .prepare(
        `SELECT sc.*, ac.name as kelas_nama, sub.name as subject_name, sub.code as subject_code, t.full_name as teacher_name
         FROM schedules sc
         JOIN academic_classes ac ON ac.id = sc.academic_class_id
         JOIN subjects sub ON sub.id = sc.subject_id
         JOIN teachers t ON t.id = sc.teacher_id
         WHERE ${conds.join(' AND ')}
         ORDER BY sc.day_of_week ASC, sc.start_time ASC`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ schedules: rows });
});

academicRoutes.post('/schedules', requirePermission('akademik', 'create'), async (c) => {
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const sem = await db.prepare('SELECT id FROM semesters WHERE is_active = 1 LIMIT 1').first<{ id: string }>();
  const now = new Date().toISOString();
  const id = generateId();

  await db
    .prepare(
      `INSERT INTO schedules (id, academic_class_id, subject_id, teacher_id, semester_id, day_of_week, start_time, end_time, room, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      body.academic_class_id,
      body.subject_id,
      body.teacher_id,
      body.semester_id || sem?.id || null,
      Number(body.day_of_week),
      body.start_time,
      body.end_time,
      body.room || null,
      now,
      now
    )
    .run();

  return c.json({ ok: true, id });
});

// Academic Grades (uses academic_class_id + student_id)
academicRoutes.get('/grades', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];

  if (scope.restricted && scope.activeStudentId) {
    conds.push('ag.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('ag.student_id = ?');
    params.push(reqSid);
  }
  if (c.req.query('kelasId')) {
    conds.push('ag.academic_class_id = ?');
    params.push(c.req.query('kelasId'));
  }
  if (c.req.query('subjectId')) {
    conds.push('ag.subject_id = ?');
    params.push(c.req.query('subjectId'));
  }
  if (c.req.query('semesterId')) {
    conds.push('ag.semester_id = ?');
    params.push(c.req.query('semesterId'));
  }

  const rows = (
    await db
      .prepare(
        `SELECT ag.*, s.id_santri, s.nama_santri, ac.name as kelas_nama,
                sub.name as subject_name, sub.kkm, sem.name as semester_name, t.full_name as teacher_name
         FROM academic_grades ag
         JOIN students s ON s.student_id = ag.student_id
         JOIN academic_classes ac ON ac.id = ag.academic_class_id
         JOIN subjects sub ON sub.id = ag.subject_id
         JOIN semesters sem ON sem.id = ag.semester_id
         LEFT JOIN teachers t ON t.id = ag.teacher_id
         WHERE ${conds.join(' AND ')}
         ORDER BY s.nama_santri ASC, sub.name ASC`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ grades: rows });
});

academicRoutes.post('/grades', requirePermission('akademik', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const student = await db
    .prepare('SELECT student_id, kelas_id FROM students WHERE student_id = ? AND deleted_at IS NULL')
    .bind(body.student_id)
    .first<{ student_id: string; kelas_id: string | null }>();
  if (!student || !student.kelas_id) {
    return c.json({ error: 'Santri belum memiliki Kelas Akademik aktif.' }, 400);
  }

  const sem = await db.prepare('SELECT id FROM semesters WHERE is_active = 1 LIMIT 1').first<{ id: string }>();
  const semesterId = body.semester_id || sem?.id;
  if (!semesterId) return c.json({ error: 'Semester aktif tidak ditemukan.' }, 400);

  const tugas = Number(body.tugas_score || 0);
  const uts = Number(body.uts_score || 0);
  const uas = Number(body.uas_score || 0);
  const finalScore = Math.round((tugas * 0.3 + uts * 0.3 + uas * 0.4) * 10) / 10;
  const predicate = finalScore >= 90 ? 'A' : finalScore >= 80 ? 'B' : finalScore >= 70 ? 'C' : 'D';
  const now = new Date().toISOString();
  const id = generateId();

  await db
    .prepare(
      `INSERT INTO academic_grades (id, student_id, academic_class_id, subject_id, semester_id, teacher_id, tugas_score, uts_score, uas_score, final_score, predicate, notes, created_at, updated_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(student_id, academic_class_id, subject_id, semester_id)
       DO UPDATE SET tugas_score = excluded.tugas_score, uts_score = excluded.uts_score, uas_score = excluded.uas_score,
                     final_score = excluded.final_score, predicate = excluded.predicate, notes = excluded.notes,
                     updated_at = excluded.updated_at, updated_by = excluded.created_by`
    )
    .bind(
      id,
      student.student_id,
      body.academic_class_id || student.kelas_id,
      body.subject_id,
      semesterId,
      body.teacher_id || null,
      tugas,
      uts,
      uas,
      finalScore,
      predicate,
      body.notes || null,
      now,
      now,
      user.id
    )
    .run();

  return c.json({ ok: true, final_score: finalScore, predicate });
});

academicRoutes.get('/rapor/:studentId', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const studentId = c.req.param('studentId');
  const scope = resolveStudentScope(user, studentId);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const semesterId = c.req.query('semesterId');
  const student = await db
    .prepare(
      `SELECT s.*, ac.name as kelas_nama, ac.grade_level, t.full_name as homeroom_teacher_name
       FROM students s
       LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
       LEFT JOIN teachers t ON t.id = ac.homeroom_teacher_id
       WHERE s.student_id = ? AND s.deleted_at IS NULL`
    )
    .bind(studentId)
    .first();

  const sem = semesterId
    ? await db.prepare('SELECT * FROM semesters WHERE id = ?').bind(semesterId).first()
    : await db.prepare('SELECT * FROM semesters WHERE is_active = 1 LIMIT 1').first();

  const grades = sem
    ? (
        await db
          .prepare(
            `SELECT ag.*, sub.code as subject_code, sub.name as subject_name, sub.category, sub.kkm, ac.name as kelas_nama
             FROM academic_grades ag
             JOIN subjects sub ON sub.id = ag.subject_id
             JOIN academic_classes ac ON ac.id = ag.academic_class_id
             WHERE ag.student_id = ? AND ag.semester_id = ?
             ORDER BY sub.category ASC, sub.name ASC`
          )
          .bind(studentId, (sem as { id: string }).id)
          .all()
      ).results
    : [];

  return c.json({ student, semester: sem, grades });
});
