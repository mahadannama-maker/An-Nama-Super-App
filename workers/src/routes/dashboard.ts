import { Hono } from 'hono';
import { type AppEnv, requireAuth, resolveStudentScope } from '../middleware/auth.ts';

export const dashboardRoutes = new Hono<AppEnv>();

dashboardRoutes.use('*', requireAuth);

dashboardRoutes.get('/summary', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const requestedStudentId = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, requestedStudentId);

  if (!scope.ok) {
    return c.json({ error: scope.error }, 403);
  }

  // Student or Parent scoped dashboard
  if (scope.restricted && scope.activeStudentId) {
    const sid = scope.activeStudentId;
    const student = await db
      .prepare(
        `SELECT s.*, ac.name as kelas_nama, ac.grade_level, h.name as halaqah_nama, t.full_name as pembimbing_nama
         FROM students s
         LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
         LEFT JOIN halaqahs h ON h.id = s.halaqah_id
         LEFT JOIN teachers t ON t.id = h.teacher_id
         WHERE s.student_id = ? AND s.deleted_at IS NULL`
      )
      .bind(sid)
      .first<Record<string, unknown>>();

    const tahfizhAgg = await db
      .prepare(
        `SELECT COUNT(*) as total_setoran, COALESCE(SUM(points_earned), 0) as total_points,
                COALESCE(AVG(quality_score), 0) as avg_score, COUNT(DISTINCT juz) as juz_count
         FROM tahfizh_setoran WHERE student_id = ? AND deleted_at IS NULL`
      )
      .bind(sid)
      .first<Record<string, number>>();

    const lbRow = await db
      .prepare('SELECT badge_name FROM leaderboard_cache WHERE student_id = ?')
      .bind(sid)
      .first<{ badge_name: string }>();

    const recentSetoran = (
      await db
        .prepare(
          `SELECT ts.*, h.name as halaqah_nama, t.full_name as teacher_name
           FROM tahfizh_setoran ts
           LEFT JOIN halaqahs h ON h.id = ts.halaqah_id
           LEFT JOIN teachers t ON t.id = ts.teacher_id
           WHERE ts.student_id = ? AND ts.deleted_at IS NULL
           ORDER BY ts.setoran_date DESC, ts.created_at DESC LIMIT 8`
        )
        .bind(sid)
        .all()
    ).results;

    const savings = await db
      .prepare('SELECT balance FROM savings_accounts WHERE student_id = ?')
      .bind(sid)
      .first<{ balance: number }>();

    const unpaidBills = await db
      .prepare(
        `SELECT COUNT(*) as cnt, COALESCE(SUM(amount - paid_amount), 0) as total_due
         FROM bills WHERE student_id = ? AND status != 'Lunas'`
      )
      .bind(sid)
      .first<{ cnt: number; total_due: number }>();

    const pendingPermissions = await db
      .prepare("SELECT COUNT(*) as cnt FROM permission_requests WHERE student_id = ? AND status = 'Pending'")
      .bind(sid)
      .first<{ cnt: number }>();

    const academicSchedules = student?.kelas_id
      ? (
          await db
            .prepare(
              `SELECT sc.*, sub.name as subject_name, t.full_name as teacher_name
               FROM schedules sc
               JOIN subjects sub ON sub.id = sc.subject_id
               JOIN teachers t ON t.id = sc.teacher_id
               WHERE sc.academic_class_id = ?
               ORDER BY sc.day_of_week ASC, sc.start_time ASC LIMIT 10`
            )
            .bind(student.kelas_id)
            .all()
        ).results
      : [];

    const diniyahSchedules = student?.halaqah_id
      ? (
          await db
            .prepare(
              `SELECT ds.*, t.full_name as teacher_name
               FROM diniyah_schedules ds
               LEFT JOIN teachers t ON t.id = ds.teacher_id
               WHERE ds.halaqah_id = ?
               ORDER BY ds.day_of_week ASC, ds.start_time ASC LIMIT 10`
            )
            .bind(student.halaqah_id)
            .all()
        ).results
      : [];

    const chartSetoran = (
      await db
        .prepare(
          `SELECT setoran_date as date, COUNT(*) as count, SUM(points_earned) as points, ROUND(AVG(quality_score), 1) as avg_score
           FROM tahfizh_setoran WHERE student_id = ? AND deleted_at IS NULL
           GROUP BY setoran_date ORDER BY setoran_date ASC LIMIT 14`
        )
        .bind(sid)
        .all()
    ).results;

    return c.json({
      mode: user.roleCode,
      student,
      stats: {
        totalSetoran: tahfizhAgg?.total_setoran ?? 0,
        totalPoints: tahfizhAgg?.total_points ?? 0,
        avgScore: Math.round((tahfizhAgg?.avg_score ?? 0) * 10) / 10,
        juzCount: tahfizhAgg?.juz_count ?? 0,
        badge: lbRow?.badge_name ?? 'Pemula',
        savingsBalance: savings?.balance ?? 0,
        unpaidBillsCount: unpaidBills?.cnt ?? 0,
        unpaidBillsAmount: unpaidBills?.total_due ?? 0,
        pendingPermissions: pendingPermissions?.cnt ?? 0,
      },
      recentSetoran,
      academicSchedules,
      diniyahSchedules,
      chartSetoran,
    });
  }

  // Staff / Admin / Teacher / Musyrif Dashboard
  const today = new Date().toISOString().slice(0, 10);

  const [
    totalStudents,
    activeStudents,
    totalTeachers,
    totalClasses,
    totalHalaqahs,
    totalSetoran,
    todaySetoran,
    pendingPerms,
    totalSavings,
    unpaidBills,
  ] = await Promise.all([
    db.prepare('SELECT COUNT(*) as cnt FROM students WHERE deleted_at IS NULL').first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) as cnt FROM students WHERE status = 'aktif' AND deleted_at IS NULL").first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) as cnt FROM teachers WHERE status = 'aktif' AND deleted_at IS NULL").first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) as cnt FROM academic_classes WHERE is_active = 1').first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) as cnt FROM halaqahs WHERE is_archived = 0').first<{ cnt: number }>(),
    db.prepare('SELECT COUNT(*) as cnt, COALESCE(SUM(points_earned),0) as pts, COALESCE(AVG(quality_score),0) as avg_q FROM tahfizh_setoran WHERE deleted_at IS NULL').first<{ cnt: number; pts: number; avg_q: number }>(),
    db.prepare('SELECT COUNT(*) as cnt FROM tahfizh_setoran WHERE setoran_date = ? AND deleted_at IS NULL').bind(today).first<{ cnt: number }>(),
    db.prepare("SELECT COUNT(*) as cnt FROM permission_requests WHERE status = 'Pending'").first<{ cnt: number }>(),
    db.prepare('SELECT COALESCE(SUM(balance), 0) as total FROM savings_accounts').first<{ total: number }>(),
    db.prepare("SELECT COUNT(*) as cnt, COALESCE(SUM(amount - paid_amount), 0) as due FROM bills WHERE status != 'Lunas'").first<{ cnt: number; due: number }>(),
  ]);

  const setoranTrend = (
    await db
      .prepare(
        `SELECT setoran_date as date, COUNT(*) as setoran, SUM(points_earned) as points
         FROM tahfizh_setoran WHERE deleted_at IS NULL
         GROUP BY setoran_date ORDER BY setoran_date DESC LIMIT 14`
      )
      .all()
  ).results.reverse();

  const halaqahStats = (
    await db
      .prepare(
        `SELECT h.id, h.name, COUNT(DISTINCT s.student_id) as student_count,
                COUNT(ts.id) as setoran_count, COALESCE(SUM(ts.points_earned), 0) as total_points
         FROM halaqahs h
         LEFT JOIN students s ON s.halaqah_id = h.id AND s.deleted_at IS NULL AND s.status = 'aktif'
         LEFT JOIN tahfizh_setoran ts ON ts.halaqah_id = h.id AND ts.deleted_at IS NULL
         WHERE h.is_archived = 0
         GROUP BY h.id, h.name
         ORDER BY total_points DESC`
      )
      .all()
  ).results;

  const classStats = (
    await db
      .prepare(
        `SELECT ac.id, ac.name, ac.grade_level, COUNT(DISTINCT s.student_id) as student_count
         FROM academic_classes ac
         LEFT JOIN students s ON s.kelas_id = ac.id AND s.deleted_at IS NULL AND s.status = 'aktif'
         WHERE ac.is_active = 1
         GROUP BY ac.id, ac.name, ac.grade_level
         ORDER BY ac.grade_level, ac.name`
      )
      .all()
  ).results;

  const topStudents = (
    await db
      .prepare(
        `SELECT lc.*, s.id_santri, s.nama_santri, ac.name as kelas_nama, h.name as halaqah_nama
         FROM leaderboard_cache lc
         JOIN students s ON s.student_id = lc.student_id
         LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
         LEFT JOIN halaqahs h ON h.id = s.halaqah_id
         WHERE s.deleted_at IS NULL
         ORDER BY lc.total_points DESC LIMIT 6`
      )
      .all()
  ).results;

  const recentActivities = (
    await db
      .prepare(
        `SELECT ts.id, ts.setoran_date, ts.setoran_time, ts.juz, ts.surah_name, ts.quality_score, ts.points_earned,
                s.id_santri, s.nama_santri, h.name as halaqah_nama, t.full_name as teacher_name
         FROM tahfizh_setoran ts
         JOIN students s ON s.student_id = ts.student_id
         LEFT JOIN halaqahs h ON h.id = ts.halaqah_id
         LEFT JOIN teachers t ON t.id = ts.teacher_id
         WHERE ts.deleted_at IS NULL
         ORDER BY ts.created_at DESC LIMIT 8`
      )
      .all()
  ).results;

  return c.json({
    mode: user.roleCode,
    stats: {
      totalStudents: totalStudents?.cnt ?? 0,
      activeStudents: activeStudents?.cnt ?? 0,
      totalTeachers: totalTeachers?.cnt ?? 0,
      totalClasses: totalClasses?.cnt ?? 0,
      totalHalaqahs: totalHalaqahs?.cnt ?? 0,
      totalSetoran: totalSetoran?.cnt ?? 0,
      todaySetoran: todaySetoran?.cnt ?? 0,
      totalPoints: totalSetoran?.pts ?? 0,
      avgScore: Math.round((totalSetoran?.avg_q ?? 0) * 10) / 10,
      pendingPermissions: pendingPerms?.cnt ?? 0,
      totalSavingsBalance: totalSavings?.total ?? 0,
      unpaidBillsCount: unpaidBills?.cnt ?? 0,
      unpaidBillsAmount: unpaidBills?.due ?? 0,
    },
    setoranTrend,
    halaqahStats,
    classStats,
    topStudents,
    recentActivities,
  });
});
