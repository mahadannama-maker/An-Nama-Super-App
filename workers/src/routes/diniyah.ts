import { Hono } from 'hono';
import {
  type AppEnv,
  requireAuth,
  requirePermission,
  resolveStudentScope,
} from '../middleware/auth.ts';
import { generateId } from '../utils/crypto.ts';

export const diniyahRoutes = new Hono<AppEnv>();

diniyahRoutes.use('*', requireAuth);

// Helper to get student's current halaqah_id
async function getStudentHalaqah(db: AppEnv['Bindings']['DB'], studentId: string) {
  return db
    .prepare('SELECT student_id, halaqah_id FROM students WHERE student_id = ? AND deleted_at IS NULL')
    .bind(studentId)
    .first<{ student_id: string; halaqah_id: string | null }>();
}

// 1. TAHSIN
diniyahRoutes.get('/tahsin', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const halaqahId = c.req.query('halaqahId') || '';
  const conds = ['1=1'];
  const params: unknown[] = [];

  if (scope.restricted && scope.activeStudentId) {
    conds.push('tp.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('tp.student_id = ?');
    params.push(reqSid);
  }
  if (halaqahId) {
    conds.push('tp.halaqah_id = ?');
    params.push(halaqahId);
  }

  const rows = await db
    .prepare(
      `SELECT tp.*, s.id_santri, s.nama_santri, h.name as halaqah_nama, t.full_name as teacher_name
       FROM tahsin_progress tp
       JOIN students s ON s.student_id = tp.student_id
       LEFT JOIN halaqahs h ON h.id = tp.halaqah_id
       LEFT JOIN teachers t ON t.id = tp.teacher_id
       WHERE ${conds.join(' AND ')}
       ORDER BY tp.assessment_date DESC, tp.created_at DESC`
    )
    .bind(...params)
    .all();

  return c.json({ records: rows.results });
});

diniyahRoutes.post('/tahsin', requirePermission('tahsin', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const st = await getStudentHalaqah(db, body.student_id);
  if (!st || !st.halaqah_id) return c.json({ error: 'Santri atau Halaqah santri tidak valid.' }, 400);

  const id = generateId();
  await db
    .prepare(
      `INSERT INTO tahsin_progress (id, student_id, halaqah_id, teacher_id, assessment_date, level, page_or_section, achievement, score, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      st.student_id,
      st.halaqah_id,
      body.teacher_id || null,
      body.assessment_date,
      body.level,
      body.page_or_section,
      body.achievement,
      Number(body.score || 0),
      body.notes || null,
      new Date().toISOString(),
      user.id
    )
    .run();
  return c.json({ ok: true, id });
});

// 2. IQRO
diniyahRoutes.get('/iqro', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('ip.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('ip.student_id = ?');
    params.push(reqSid);
  }
  if (c.req.query('halaqahId')) {
    conds.push('ip.halaqah_id = ?');
    params.push(c.req.query('halaqahId'));
  }

  const rows = await db
    .prepare(
      `SELECT ip.*, s.id_santri, s.nama_santri, h.name as halaqah_nama, t.full_name as teacher_name
       FROM iqro_progress ip
       JOIN students s ON s.student_id = ip.student_id
       LEFT JOIN halaqahs h ON h.id = ip.halaqah_id
       LEFT JOIN teachers t ON t.id = ip.teacher_id
       WHERE ${conds.join(' AND ')}
       ORDER BY ip.assessment_date DESC, ip.created_at DESC`
    )
    .bind(...params)
    .all();
  return c.json({ records: rows.results });
});

diniyahRoutes.post('/iqro', requirePermission('iqro', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const st = await getStudentHalaqah(db, body.student_id);
  if (!st || !st.halaqah_id) return c.json({ error: 'Santri atau Halaqah santri tidak valid.' }, 400);

  const id = generateId();
  await db
    .prepare(
      `INSERT INTO iqro_progress (id, student_id, halaqah_id, teacher_id, assessment_date, jilid, page, achievement, score, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      st.student_id,
      st.halaqah_id,
      body.teacher_id || null,
      body.assessment_date,
      Number(body.jilid),
      Number(body.page),
      body.achievement,
      Number(body.score || 0),
      body.notes || null,
      new Date().toISOString(),
      user.id
    )
    .run();
  return c.json({ ok: true, id });
});

// 3. TILAWAH AL-QUR'AN
diniyahRoutes.get('/tilawah', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('tp.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('tp.student_id = ?');
    params.push(reqSid);
  }
  if (c.req.query('halaqahId')) {
    conds.push('tp.halaqah_id = ?');
    params.push(c.req.query('halaqahId'));
  }

  const rows = await db
    .prepare(
      `SELECT tp.*, s.id_santri, s.nama_santri, h.name as halaqah_nama, t.full_name as teacher_name
       FROM tilawah_progress tp
       JOIN students s ON s.student_id = tp.student_id
       LEFT JOIN halaqahs h ON h.id = tp.halaqah_id
       LEFT JOIN teachers t ON t.id = tp.teacher_id
       WHERE ${conds.join(' AND ')}
       ORDER BY tp.assessment_date DESC, tp.created_at DESC`
    )
    .bind(...params)
    .all();
  return c.json({ records: rows.results });
});

diniyahRoutes.post('/tilawah', requirePermission('tilawah', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const st = await getStudentHalaqah(db, body.student_id);
  if (!st || !st.halaqah_id) return c.json({ error: 'Santri atau Halaqah santri tidak valid.' }, 400);

  const id = generateId();
  await db
    .prepare(
      `INSERT INTO tilawah_progress (id, student_id, halaqah_id, teacher_id, assessment_date, juz, surah_name, page_or_ayat, achievement, score, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      st.student_id,
      st.halaqah_id,
      body.teacher_id || null,
      body.assessment_date,
      Number(body.juz),
      body.surah_name,
      body.page_or_ayat,
      body.achievement,
      Number(body.score || 0),
      body.notes || null,
      new Date().toISOString(),
      user.id
    )
    .run();
  return c.json({ ok: true, id });
});

// 4. HADITS ARBA'IN
diniyahRoutes.get('/arbain', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('ap.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('ap.student_id = ?');
    params.push(reqSid);
  }
  if (c.req.query('halaqahId')) {
    conds.push('ap.halaqah_id = ?');
    params.push(c.req.query('halaqahId'));
  }

  const rows = await db
    .prepare(
      `SELECT ap.*, s.id_santri, s.nama_santri, h.name as halaqah_nama, t.full_name as teacher_name
       FROM arbain_progress ap
       JOIN students s ON s.student_id = ap.student_id
       LEFT JOIN halaqahs h ON h.id = ap.halaqah_id
       LEFT JOIN teachers t ON t.id = ap.teacher_id
       WHERE ${conds.join(' AND ')}
       ORDER BY ap.assessment_date DESC, ap.hadith_number ASC`
    )
    .bind(...params)
    .all();
  return c.json({ records: rows.results });
});

diniyahRoutes.post('/arbain', requirePermission('arbain', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const st = await getStudentHalaqah(db, body.student_id);
  if (!st || !st.halaqah_id) return c.json({ error: 'Santri atau Halaqah santri tidak valid.' }, 400);

  const id = generateId();
  await db
    .prepare(
      `INSERT INTO arbain_progress (id, student_id, halaqah_id, teacher_id, hadith_number, hadith_title, memorization_status, fluency, lafaz_accuracy, assessment_date, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      st.student_id,
      st.halaqah_id,
      body.teacher_id || null,
      Number(body.hadith_number),
      body.hadith_title || null,
      body.memorization_status || 'Lulus',
      body.fluency,
      Number(body.lafaz_accuracy || 0),
      body.assessment_date,
      body.notes || null,
      new Date().toISOString(),
      user.id
    )
    .run();
  return c.json({ ok: true, id });
});

// 5. TUHFATUL ATHFAL
diniyahRoutes.get('/tuhfatul', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('tp.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('tp.student_id = ?');
    params.push(reqSid);
  }
  if (c.req.query('halaqahId')) {
    conds.push('tp.halaqah_id = ?');
    params.push(c.req.query('halaqahId'));
  }

  const rows = await db
    .prepare(
      `SELECT tp.*, s.id_santri, s.nama_santri, h.name as halaqah_nama, t.full_name as teacher_name
       FROM tuhfatul_progress tp
       JOIN students s ON s.student_id = tp.student_id
       LEFT JOIN halaqahs h ON h.id = tp.halaqah_id
       LEFT JOIN teachers t ON t.id = tp.teacher_id
       WHERE ${conds.join(' AND ')}
       ORDER BY tp.assessment_date DESC, tp.created_at DESC`
    )
    .bind(...params)
    .all();
  return c.json({ records: rows.results });
});

diniyahRoutes.post('/tuhfatul', requirePermission('tuhfatul', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const st = await getStudentHalaqah(db, body.student_id);
  if (!st || !st.halaqah_id) return c.json({ error: 'Santri atau Halaqah santri tidak valid.' }, 400);

  const id = generateId();
  await db
    .prepare(
      `INSERT INTO tuhfatul_progress (id, student_id, halaqah_id, teacher_id, chapter_name, bait_range, lafaz_accuracy, fluency, harakat_accuracy, assessment_date, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      id,
      st.student_id,
      st.halaqah_id,
      body.teacher_id || null,
      body.chapter_name,
      body.bait_range,
      Number(body.lafaz_accuracy || 0),
      Number(body.fluency || 0),
      Number(body.harakat_accuracy || 0),
      body.assessment_date,
      body.notes || null,
      new Date().toISOString(),
      user.id
    )
    .run();
  return c.json({ ok: true, id });
});
