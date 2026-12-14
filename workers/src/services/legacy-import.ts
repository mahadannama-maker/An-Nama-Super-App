import type { D1LikeDatabase, D1LikePreparedStatement } from '../db/types.ts';
import {
  LEGACY_SAVINGS_ROWS,
  LEGACY_SETORAN_ROWS,
  LEGACY_STUDENTS,
  LEGACY_TEACHERS,
} from '../db/legacy-csv-data.ts';
import {
  calculateSetoranPoints,
  getTahfizhScoringConfig,
  resolveBadgeForPoints,
} from './tahfizh.ts';
import { generateId } from '../utils/crypto.ts';

const DUMMY_STUDENT_IDS = new Set(['SNT-999', '232323', '343434']);

async function executeInBatches(db: D1LikeDatabase, stmts: D1LikePreparedStatement[], chunkSize = 80): Promise<void> {
  for (let i = 0; i < stmts.length; i += chunkSize) {
    const chunk = stmts.slice(i, i + chunkSize);
    await db.batch(chunk);
  }
}

export function normalizeHalaqahName(raw: string): string {
  const s = raw.trim();
  if (/rido/i.test(s)) return 'Halaqah Ust Rido';
  if (/umar/i.test(s)) return 'Halaqah Ust Umar';
  if (/abdullah/i.test(s)) return 'Halaqah Ust Abdullah';
  if (/safara/i.test(s)) return 'Halaqah Ust Safara';
  return s;
}

export function parseFlexibleDateTime(dateRaw: string, timeRaw?: string): { date: string; time: string; iso: string } {
  const cleaned = String(dateRaw || '').trim();
  // Match ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}/.test(cleaned)) {
    const date = cleaned.slice(0, 10);
    const time = (timeRaw && /^\d{1,2}:\d{2}/.test(timeRaw.trim()))
      ? timeRaw.trim().padStart(5, '0').slice(0, 5)
      : cleaned.length >= 16
      ? cleaned.slice(11, 16)
      : '07:00';
    return { date, time, iso: `${date}T${time}:00.000Z` };
  }

  // Match DD/MM/YYYY [HH:mm[:ss]]
  const [datePart, timePart = timeRaw || '07:00:00'] = cleaned.split(/\s+/);
  const parts = datePart.split('/').map(Number);
  if (parts.length === 3 && parts[2] > 1900) {
    const [d, m, y] = parts;
    const tParts = (timeRaw && timeRaw.includes(':') ? timeRaw : timePart).split(':').map(Number);
    const hh = Number.isFinite(tParts[0]) ? tParts[0] : 7;
    const mm = Number.isFinite(tParts[1]) ? tParts[1] : 0;
    const ss = Number.isFinite(tParts[2]) ? tParts[2] : 0;
    const pad = (n: number) => String(n).padStart(2, '0');
    const date = `${y}-${pad(m)}-${pad(d)}`;
    const time = `${pad(hh)}:${pad(mm)}`;
    return { date, time, iso: `${date}T${pad(hh)}:${pad(mm)}:${pad(ss)}.000Z` };
  }

  const today = new Date().toISOString().slice(0, 10);
  return { date: today, time: '07:00', iso: new Date().toISOString() };
}

export function mapNilaiToScore(rawNilai: unknown): number {
  const s = String(rawNilai ?? '').trim().toUpperCase();
  const table: Record<string, number> = {
    'A+': 98,
    A: 95,
    'A-': 90,
    'B+': 85,
    B: 80,
    'B-': 75,
    'C+': 70,
    C: 65,
    D: 55,
  };
  if (table[s] !== undefined) return table[s];
  const n = Number(s);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 80;
}

export function mapFluencyStatus(rawStatus: unknown): string {
  const s = String(rawStatus ?? '').trim();
  if (/sangat lancar|mutqin/i.test(s)) return 'Mutqin (Sangat Lancar)';
  if (/^lancar$|jayyid jiddan/i.test(s)) return 'Jayyid Jiddan (Lancar)';
  if (/cukup lancar|^jayyid$/i.test(s)) return 'Jayyid (Cukup Lancar)';
  if (/belum lancar|kurang lancar|maqbul/i.test(s)) return 'Maqbul (Kurang Lancar)';
  return s || 'Jayyid (Cukup Lancar)';
}

interface ResolvedMasterContext {
  teacherByCode: Map<string, string>;
  halaqahByName: Map<string, string>;
  studentByCode: Map<string, { student_id: string; id_santri: string; halaqah_id: string | null; kelas_id: string | null }>;
  studentByName: Map<string, { student_id: string; id_santri: string; halaqah_id: string | null; kelas_id: string | null }>;
}

async function loadMasterContext(db: D1LikeDatabase): Promise<ResolvedMasterContext> {
  const [teachersRes, usersRes, halaqahsRes, studentsRes] = await Promise.all([
    db.prepare('SELECT id, user_id, employee_code, full_name FROM teachers WHERE deleted_at IS NULL').all<{
      id: string;
      user_id: string | null;
      employee_code: string | null;
      full_name: string;
    }>(),
    db.prepare('SELECT id, username FROM users WHERE deleted_at IS NULL').all<{ id: string; username: string }>(),
    db.prepare('SELECT id, name, teacher_id FROM halaqahs').all<{ id: string; name: string; teacher_id: string | null }>(),
    db
      .prepare('SELECT student_id, id_santri, nisn, nama_santri, halaqah_id, kelas_id FROM students WHERE deleted_at IS NULL')
      .all<{
        student_id: string;
        id_santri: string;
        nisn: string | null;
        nama_santri: string;
        halaqah_id: string | null;
        kelas_id: string | null;
      }>(),
  ]);

  const usernameByUserId = new Map(usersRes.results.map((u) => [u.id, u.username.toLowerCase()]));
  const teacherByCode = new Map<string, string>();
  for (const t of teachersRes.results) {
    if (t.employee_code) teacherByCode.set(t.employee_code.toLowerCase(), t.id);
    if (t.user_id) {
      const uname = usernameByUserId.get(t.user_id);
      if (uname) teacherByCode.set(uname, t.id);
    }
    teacherByCode.set(t.full_name.trim().toLowerCase(), t.id);
    const short = t.full_name.toLowerCase().replace(/^ust\.?\s+/i, 'u.');
    teacherByCode.set(short, t.id);
  }

  const halaqahByName = new Map<string, string>();
  for (const h of halaqahsRes.results) {
    halaqahByName.set(h.name.trim().toLowerCase(), h.id);
    halaqahByName.set(normalizeHalaqahName(h.name).toLowerCase(), h.id);
  }

  const studentByCode = new Map<
    string,
    { student_id: string; id_santri: string; halaqah_id: string | null; kelas_id: string | null }
  >();
  const studentByName = new Map<
    string,
    { student_id: string; id_santri: string; halaqah_id: string | null; kelas_id: string | null }
  >();
  for (const s of studentsRes.results) {
    const entry = {
      student_id: s.student_id,
      id_santri: s.id_santri,
      halaqah_id: s.halaqah_id,
      kelas_id: s.kelas_id,
    };
    studentByCode.set(s.id_santri.trim().toUpperCase(), entry);
    if (s.nisn) studentByCode.set(s.nisn.trim().toUpperCase(), entry);
    studentByName.set(s.nama_santri.trim().toLowerCase(), entry);
  }

  return { teacherByCode, halaqahByName, studentByCode, studentByName };
}

async function recalculateLeaderboardsBatch(db: D1LikeDatabase, studentIds: string[]): Promise<void> {
  if (studentIds.length === 0) return;
  const config = await getTahfizhScoringConfig(db);
  const now = new Date().toISOString();
  const uniqueIds = Array.from(new Set(studentIds));

  const studentsRows = (
    await db
      .prepare('SELECT student_id, halaqah_id, kelas_id FROM students WHERE deleted_at IS NULL')
      .all<{ student_id: string; halaqah_id: string | null; kelas_id: string | null }>()
  ).results;
  const studentMap = new Map(studentsRows.map((s) => [s.student_id, s]));

  const aggRows = (
    await db
      .prepare(
        `SELECT student_id, COUNT(*) as total_setoran, COALESCE(SUM(points_earned), 0) as total_points, COALESCE(AVG(quality_score), 0) as avg_score
         FROM tahfizh_setoran WHERE deleted_at IS NULL GROUP BY student_id`
      )
      .all<{ student_id: string; total_setoran: number; total_points: number; avg_score: number }>()
  ).results;
  const aggMap = new Map(aggRows.map((a) => [a.student_id, a]));

  const stmts: D1LikePreparedStatement[] = [];
  for (const sid of uniqueIds) {
    const st = studentMap.get(sid);
    if (!st) continue;
    const agg = aggMap.get(sid);
    const totalSetoran = Number(agg?.total_setoran ?? 0);
    const totalPoints = Number(agg?.total_points ?? 0);
    const avgScore = Math.round(Number(agg?.avg_score ?? 0) * 10) / 10;
    const badge = resolveBadgeForPoints(totalPoints, config.badges);
    stmts.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO leaderboard_cache (student_id, halaqah_id, kelas_id, total_setoran, total_points, avg_score, badge_name, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(sid, st.halaqah_id, st.kelas_id, totalSetoran, totalPoints, avgScore, badge.name, now)
    );
  }
  await executeInBatches(db, stmts);
}

export async function importLegacyMahadHistory(db: D1LikeDatabase, actorUserId: string) {
  const now = new Date().toISOString();
  const ctx = await loadMasterContext(db);

  let teachersCreated = 0;
  let halaqahsCreated = 0;
  let studentsCreated = 0;
  let studentsMatched = 0;

  const setupStmts: D1LikePreparedStatement[] = [];

  // 1. Ensure 4 teachers & 4 halaqahs
  for (const [code, fullName, empCode, halaqahName] of LEGACY_TEACHERS) {
    let teacherId =
      ctx.teacherByCode.get(code.toLowerCase()) ||
      ctx.teacherByCode.get(empCode.toLowerCase()) ||
      ctx.teacherByCode.get(fullName.toLowerCase());

    if (!teacherId) {
      teacherId = generateId();
      setupStmts.push(
        db
          .prepare(
            `INSERT INTO teachers (id, user_id, employee_code, full_name, gender, specialization, status, created_at, updated_at)
             VALUES (?, NULL, ?, ?, 'L', 'Tahfizh Al-Qur''an', 'aktif', ?, ?)`
          )
          .bind(teacherId, empCode, fullName, now, now)
      );
      ctx.teacherByCode.set(code.toLowerCase(), teacherId);
      ctx.teacherByCode.set(empCode.toLowerCase(), teacherId);
      ctx.teacherByCode.set(fullName.toLowerCase(), teacherId);
      teachersCreated++;
    }

    const halKey = halaqahName.toLowerCase();
    if (!ctx.halaqahByName.has(halKey)) {
      const halId = generateId();
      setupStmts.push(
        db
          .prepare(
            `INSERT INTO halaqahs (id, name, period, teacher_id, musyrif_id, description, is_archived, created_at, updated_at)
             VALUES (?, ?, '2026/2027', ?, ?, 'Halaqah Tahfizh Ma''had An-Nama''', 0, ?, ?)`
          )
          .bind(halId, halaqahName, teacherId, teacherId, now, now)
      );
      ctx.halaqahByName.set(halKey, halId);
      halaqahsCreated++;
    }
  }

  // 2. Ensure 30 students
  for (const [idSantri, namaSantri, halaqahName] of LEGACY_STUDENTS) {
    const halId = ctx.halaqahByName.get(halaqahName.toLowerCase()) ?? null;
    const existing =
      ctx.studentByCode.get(idSantri.toUpperCase()) ||
      ctx.studentByName.get(namaSantri.toLowerCase());

    if (existing) {
      studentsMatched++;
      if (!existing.halaqah_id && halId) {
        setupStmts.push(
          db.prepare('UPDATE students SET halaqah_id = ?, updated_at = ? WHERE student_id = ?').bind(halId, now, existing.student_id)
        );
        existing.halaqah_id = halId;
      }
      setupStmts.push(
        db.prepare('INSERT OR IGNORE INTO savings_accounts (student_id, balance, updated_at) VALUES (?, 0, ?)').bind(existing.student_id, now)
      );
      ctx.studentByCode.set(idSantri.toUpperCase(), existing);
      continue;
    }

    const studentId = generateId();
    setupStmts.push(
      db
        .prepare(
          `INSERT INTO students (
             student_id, id_santri, user_id, nisn, nama_santri, jenis_kelamin, tahun_masuk, status,
             halaqah_id, target_juz, created_at, updated_at, created_by
           ) VALUES (?, ?, NULL, ?, ?, 'L', 2026, 'aktif', ?, 30, ?, ?, ?)`
        )
        .bind(studentId, idSantri, idSantri, namaSantri, halId, now, now, actorUserId)
    );
    if (halId) {
      setupStmts.push(
        db
          .prepare(
            `INSERT INTO student_halaqah_history (id, student_id, halaqah_id, period, start_date, notes, created_by, created_at)
             VALUES (?, ?, ?, '2026/2027', '2026-07-15', 'Penempatan awal halaqah (Impor CSV)', ?, ?)`
          )
          .bind(generateId(), studentId, halId, actorUserId, now)
      );
    }
    setupStmts.push(
      db.prepare('INSERT OR IGNORE INTO savings_accounts (student_id, balance, updated_at) VALUES (?, 0, ?)').bind(studentId, now)
    );

    const entry = { student_id: studentId, id_santri: idSantri, halaqah_id: halId, kelas_id: null };
    ctx.studentByCode.set(idSantri.toUpperCase(), entry);
    ctx.studentByName.set(namaSantri.toLowerCase(), entry);
    studentsCreated++;
  }

  await executeInBatches(db, setupStmts);

  // 3. Insert Tahfizh Setoran idempotently
  const existingSetoranIds = new Set(
    (await db.prepare('SELECT id FROM tahfizh_setoran').all<{ id: string }>()).results.map((r) => r.id)
  );
  const fallbackTeacherId = Array.from(ctx.teacherByCode.values())[0];
  const fallbackHalId = Array.from(ctx.halaqahByName.values())[0];

  const setoranStmts: D1LikePreparedStatement[] = [];
  const affectedStudents: string[] = [];
  let setoranInserted = 0;
  let setoranSkipped = 0;

  for (const row of LEGACY_SETORAN_ROWS) {
    const [id, setDate, setTime, idSantri, halName, tCode, juz, surah, aStart, aEnd, qScore, fluency, pts, notes, createdAt] = row;
    if (existingSetoranIds.has(id)) {
      setoranSkipped++;
      continue;
    }
    const student = ctx.studentByCode.get(idSantri.toUpperCase());
    if (!student) {
      setoranSkipped++;
      continue;
    }
    const halId = ctx.halaqahByName.get(halName.toLowerCase()) ?? student.halaqah_id ?? fallbackHalId;
    const teacherId = ctx.teacherByCode.get(tCode.toLowerCase()) ?? fallbackTeacherId;

    setoranStmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO tahfizh_setoran (
             id, student_id, halaqah_id, teacher_id, setoran_date, setoran_time, juz, surah_name,
             ayat_start, ayat_end, quality_score, fluency_level, points_earned, notes, created_at, updated_at, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          id,
          student.student_id,
          halId,
          teacherId,
          setDate,
          setTime,
          juz,
          surah,
          aStart,
          aEnd,
          qScore,
          fluency,
          pts,
          notes,
          createdAt,
          now,
          actorUserId
        )
    );
    existingSetoranIds.add(id);
    affectedStudents.push(student.student_id);
    setoranInserted++;
  }

  await executeInBatches(db, setoranStmts);
  await recalculateLeaderboardsBatch(db, affectedStudents);

  // 4. Insert Savings Transactions idempotently
  const existingTxCodes = new Set(
    (await db.prepare('SELECT transaction_code FROM savings_transactions').all<{ transaction_code: string }>()).results.map(
      (r) => r.transaction_code
    )
  );
  const currentBalances = new Map(
    (await db.prepare('SELECT student_id, balance FROM savings_accounts').all<{ student_id: string; balance: number }>()).results.map(
      (a) => [a.student_id, Number(a.balance || 0)]
    )
  );

  const savingsStmts: D1LikePreparedStatement[] = [];
  const updatedBalanceStudents = new Set<string>();
  let savingsInserted = 0;
  let savingsSkipped = 0;

  for (const row of LEGACY_SAVINGS_ROWS) {
    const [txCode, txDate, idSantri, type, amount, desc, createdAt] = row;
    if (existingTxCodes.has(txCode)) {
      savingsSkipped++;
      continue;
    }
    const student = ctx.studentByCode.get(idSantri.toUpperCase());
    if (!student) {
      savingsSkipped++;
      continue;
    }

    const curBal = currentBalances.get(student.student_id) ?? 0;
    const nextBal = type === 'SETOR' ? curBal + amount : curBal - amount;
    if (nextBal < 0) {
      savingsSkipped++;
      continue;
    }
    currentBalances.set(student.student_id, nextBal);
    updatedBalanceStudents.add(student.student_id);
    existingTxCodes.add(txCode);

    savingsStmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO savings_transactions (
             id, transaction_code, student_id, transaction_date, type, amount, balance_after,
             description, officer_user_id, status, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?)`
        )
        .bind(generateId(), txCode, student.student_id, txDate, type, amount, nextBal, desc, actorUserId, createdAt)
    );
    savingsInserted++;
  }

  for (const sid of updatedBalanceStudents) {
    const finalBal = currentBalances.get(sid) ?? 0;
    savingsStmts.push(
      db.prepare('UPDATE savings_accounts SET balance = ?, updated_at = ? WHERE student_id = ?').bind(finalBal, now, sid)
    );
  }

  await executeInBatches(db, savingsStmts);

  return {
    teachersCreated,
    halaqahsCreated,
    studentsCreated,
    studentsMatched,
    setoranInserted,
    setoranSkipped,
    savingsInserted,
    savingsSkipped,
  };
}

export async function importSetoranRowsFromUpload(
  db: D1LikeDatabase,
  actorUserId: string,
  rows: Record<string, unknown>[]
) {
  const now = new Date().toISOString();
  const ctx = await loadMasterContext(db);
  const config = await getTahfizhScoringConfig(db);

  const existingSetoranIds = new Set(
    (await db.prepare('SELECT id FROM tahfizh_setoran').all<{ id: string }>()).results.map((r) => r.id)
  );

  const setupStmts: D1LikePreparedStatement[] = [];
  const dataStmts: D1LikePreparedStatement[] = [];
  const affectedStudents: string[] = [];

  let inserted = 0;
  let skipped = 0;
  let studentsCreated = 0;

  for (const raw of rows) {
    const idSantri = String(raw.nisn || raw.id_santri || '').trim();
    const nama = String(raw.nama || raw.nama_santri || '').trim();
    const kelasRaw = String(raw.kelas || raw.halaqah || '').trim();

    if (!idSantri || DUMMY_STUDENT_IDS.has(idSantri.toUpperCase()) || /dummy/i.test(kelasRaw) || /dummy/i.test(nama)) {
      skipped++;
      continue;
    }

    const juz = Math.trunc(Number(raw.juz));
    const surah = String(raw.surat || raw.surah_name || '').trim();
    const a1 = Math.trunc(Number(raw.ayat_dari ?? raw.ayat_start));
    const a2 = Math.trunc(Number(raw.ayat_sampai ?? raw.ayat_end));

    if (!surah || !(juz >= 1 && juz <= 30) || !(a1 >= 1) || !(a2 >= 1)) {
      skipped++;
      continue;
    }

    const rawId = String(raw.id_setoran || raw.id || '').trim() || generateId();
    if (existingSetoranIds.has(rawId)) {
      skipped++;
      continue;
    }

    const halName = normalizeHalaqahName(kelasRaw || 'Halaqah Ust Rido');
    let halId = ctx.halaqahByName.get(halName.toLowerCase());
    const teacherCode = String(raw.guru_pengoreksi || raw.teacher_code || '').trim().toLowerCase();
    let teacherId = ctx.teacherByCode.get(teacherCode);

    if (!teacherId) {
      // Match from halaqah or create teacher if looks like username (e.g. u.name)
      const fallbackByHal = /rido/i.test(halName)
        ? 'u.rido'
        : /umar/i.test(halName)
        ? 'u.umar'
        : /abdullah/i.test(halName)
        ? 'u.abdullah'
        : /safara/i.test(halName)
        ? 'u.safara'
        : '';
      teacherId =
        (fallbackByHal ? ctx.teacherByCode.get(fallbackByHal) : undefined) ||
        Array.from(ctx.teacherByCode.values())[0];

      if (!teacherId) {
        teacherId = generateId();
        const tLabel = teacherCode ? teacherCode.replace(/^u\./i, 'Ust. ') : 'Ust. Pengampu';
        setupStmts.push(
          db
            .prepare(
              `INSERT INTO teachers (id, user_id, employee_code, full_name, gender, specialization, status, created_at, updated_at)
               VALUES (?, NULL, ?, ?, 'L', 'Tahfizh Al-Qur''an', 'aktif', ?, ?)`
            )
            .bind(teacherId, teacherCode || `GR-${Date.now().toString().slice(-4)}`, tLabel, now, now)
        );
        if (teacherCode) ctx.teacherByCode.set(teacherCode, teacherId);
        ctx.teacherByCode.set(tLabel.toLowerCase(), teacherId);
      }
    }

    if (!halId) {
      halId = generateId();
      setupStmts.push(
        db
          .prepare(
            `INSERT INTO halaqahs (id, name, period, teacher_id, musyrif_id, description, is_archived, created_at, updated_at)
             VALUES (?, ?, '2026/2027', ?, ?, 'Halaqah Tahfizh (Impor CSV)', 0, ?, ?)`
          )
          .bind(halId, halName, teacherId, teacherId, now, now)
      );
      ctx.halaqahByName.set(halName.toLowerCase(), halId);
    }

    let student =
      ctx.studentByCode.get(idSantri.toUpperCase()) ||
      (nama ? ctx.studentByName.get(nama.toLowerCase()) : undefined);

    if (!student) {
      if (!nama) {
        skipped++;
        continue;
      }
      const studentId = generateId();
      setupStmts.push(
        db
          .prepare(
            `INSERT INTO students (
               student_id, id_santri, user_id, nisn, nama_santri, jenis_kelamin, tahun_masuk, status,
               halaqah_id, target_juz, created_at, updated_at, created_by
             ) VALUES (?, ?, NULL, ?, ?, 'L', 2026, 'aktif', ?, 30, ?, ?, ?)`
          )
          .bind(studentId, idSantri, idSantri, nama, halId, now, now, actorUserId)
      );
      setupStmts.push(
        db.prepare('INSERT OR IGNORE INTO savings_accounts (student_id, balance, updated_at) VALUES (?, 0, ?)').bind(studentId, now)
      );
      student = { student_id: studentId, id_santri: idSantri, halaqah_id: halId, kelas_id: null };
      ctx.studentByCode.set(idSantri.toUpperCase(), student);
      ctx.studentByName.set(nama.toLowerCase(), student);
      studentsCreated++;
    }

    const dt = parseFlexibleDateTime(String(raw.tanggal || raw.setoran_date || ''), String(raw.waktu || raw.setoran_time || ''));
    const qualityScore = mapNilaiToScore(raw.nilai ?? raw.quality_score);
    const fluency = mapFluencyStatus(raw.status ?? raw.fluency_level);
    const parsedPts = Number(raw.poin ?? raw.points_earned);
    const points = Number.isFinite(parsedPts) && parsedPts > 0
      ? Math.round(parsedPts)
      : calculateSetoranPoints(qualityScore, fluency, config);
    const notes = String(raw.catatan || raw.notes || '').trim().replace(/\s+/g, ' ') || null;

    dataStmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO tahfizh_setoran (
             id, student_id, halaqah_id, teacher_id, setoran_date, setoran_time, juz, surah_name,
             ayat_start, ayat_end, quality_score, fluency_level, points_earned, notes, created_at, updated_at, created_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          rawId,
          student.student_id,
          halId,
          teacherId,
          dt.date,
          dt.time,
          juz,
          surah,
          Math.min(a1, a2),
          Math.max(a1, a2),
          qualityScore,
          fluency,
          points,
          notes,
          dt.iso,
          now,
          actorUserId
        )
    );
    existingSetoranIds.add(rawId);
    affectedStudents.push(student.student_id);
    inserted++;
  }

  await executeInBatches(db, setupStmts);
  await executeInBatches(db, dataStmts);
  await recalculateLeaderboardsBatch(db, affectedStudents);

  return { inserted, skipped, studentsCreated };
}

export async function importSavingsRowsFromUpload(
  db: D1LikeDatabase,
  actorUserId: string,
  rows: Record<string, unknown>[]
) {
  const now = new Date().toISOString();
  const ctx = await loadMasterContext(db);

  const normalized = rows
    .map((raw, idx) => {
      const idSantri = String(raw.nisn || raw.id_santri || '').trim();
      const nama = String(raw.nama_siswa || raw.nama_santri || '').trim();
      const jenisRaw = String(raw.jenis || raw.type || '').trim().toUpperCase();
      const type: 'SETOR' | 'TARIK' = jenisRaw === 'TARIK' ? 'TARIK' : 'SETOR';
      const amount = Math.round(Number(raw.nominal ?? raw.amount) || 0);
      const idTrx = String(raw.id_trx || raw.transaction_code || '').trim();
      const dt = parseFlexibleDateTime(String(raw.tanggal || raw.transaction_date || ''));
      const descRaw = String(raw.keterangan || raw.description || '').trim();
      const desc = descRaw === '-' || !descRaw
        ? (type === 'SETOR' ? 'Setoran tabungan santri' : 'Penarikan uang saku santri')
        : descRaw;
      return { idx, idSantri, nama, type, amount, idTrx, dt, desc };
    })
    .filter((r) => r.idSantri && !DUMMY_STUDENT_IDS.has(r.idSantri.toUpperCase()) && r.amount > 0);

  normalized.sort((a, b) => {
    if (a.dt.iso !== b.dt.iso) return a.dt.iso.localeCompare(b.dt.iso);
    if (a.type !== b.type) return a.type === 'SETOR' ? -1 : 1;
    return a.idx - b.idx;
  });

  const setupStmts: D1LikePreparedStatement[] = [];
  let studentsCreated = 0;

  for (const r of normalized) {
    let student =
      ctx.studentByCode.get(r.idSantri.toUpperCase()) ||
      (r.nama ? ctx.studentByName.get(r.nama.toLowerCase()) : undefined);
    if (!student && r.nama) {
      const studentId = generateId();
      setupStmts.push(
        db
          .prepare(
            `INSERT INTO students (
               student_id, id_santri, user_id, nisn, nama_santri, jenis_kelamin, tahun_masuk, status,
               target_juz, created_at, updated_at, created_by
             ) VALUES (?, ?, NULL, ?, ?, 'L', 2026, 'aktif', 30, ?, ?, ?)`
          )
          .bind(studentId, r.idSantri, r.idSantri, r.nama, now, now, actorUserId)
      );
      setupStmts.push(
        db.prepare('INSERT OR IGNORE INTO savings_accounts (student_id, balance, updated_at) VALUES (?, 0, ?)').bind(studentId, now)
      );
      student = { student_id: studentId, id_santri: r.idSantri, halaqah_id: null, kelas_id: null };
      ctx.studentByCode.set(r.idSantri.toUpperCase(), student);
      ctx.studentByName.set(r.nama.toLowerCase(), student);
      studentsCreated++;
    }
  }

  await executeInBatches(db, setupStmts);

  const existingTxCodes = new Set(
    (await db.prepare('SELECT transaction_code FROM savings_transactions').all<{ transaction_code: string }>()).results.map(
      (r) => r.transaction_code
    )
  );
  const currentBalances = new Map(
    (await db.prepare('SELECT student_id, balance FROM savings_accounts').all<{ student_id: string; balance: number }>()).results.map(
      (a) => [a.student_id, Number(a.balance || 0)]
    )
  );

  const codeCounts = new Map<string, number>();
  const txStmts: D1LikePreparedStatement[] = [];
  const updatedBalanceStudents = new Set<string>();
  let inserted = 0;
  let skipped = rows.length - normalized.length;

  for (const r of normalized) {
    const student =
      ctx.studentByCode.get(r.idSantri.toUpperCase()) ||
      (r.nama ? ctx.studentByName.get(r.nama.toLowerCase()) : undefined);
    if (!student) {
      skipped++;
      continue;
    }

    const base = !r.idTrx || r.idTrx === '0' ? `SLD-${r.idSantri}` : `${r.idTrx}-${r.idSantri}`;
    const cnt = (codeCounts.get(base) || 0) + 1;
    codeCounts.set(base, cnt);
    const txCode = cnt > 1 ? `${base}-${cnt}` : base;

    if (existingTxCodes.has(txCode)) {
      skipped++;
      continue;
    }

    const curBal = currentBalances.get(student.student_id) ?? 0;
    const nextBal = r.type === 'SETOR' ? curBal + r.amount : curBal - r.amount;
    if (nextBal < 0) {
      skipped++;
      continue;
    }

    currentBalances.set(student.student_id, nextBal);
    updatedBalanceStudents.add(student.student_id);
    existingTxCodes.add(txCode);

    txStmts.push(
      db
        .prepare(
          `INSERT OR IGNORE INTO savings_transactions (
             id, transaction_code, student_id, transaction_date, type, amount, balance_after,
             description, officer_user_id, status, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?)`
        )
        .bind(generateId(), txCode, student.student_id, r.dt.date, r.type, r.amount, nextBal, r.desc, actorUserId, r.dt.iso)
    );
    inserted++;
  }

  for (const sid of updatedBalanceStudents) {
    txStmts.push(
      db
        .prepare('UPDATE savings_accounts SET balance = ?, updated_at = ? WHERE student_id = ?')
        .bind(currentBalances.get(sid) ?? 0, now, sid)
    );
  }

  await executeInBatches(db, txStmts);
  return { inserted, skipped, studentsCreated };
}
