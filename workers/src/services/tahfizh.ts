import type { D1LikeDatabase } from '../db/types.ts';

export interface TahfizhScoringConfig {
  weight_quality: number;
  weight_fluency: number;
  fluency_points: Record<string, number>;
  quality_categories: { minScore: number; label: string; bonusPoints: number }[];
  badges: { name: string; minPoints: number; color: string }[];
}

export async function getTahfizhScoringConfig(db: D1LikeDatabase): Promise<TahfizhScoringConfig> {
  const row = await db
    .prepare('SELECT * FROM tahfizh_settings WHERE id = ?')
    .bind('default')
    .first<{
      weight_quality: number;
      weight_fluency: number;
      fluency_points_json: string;
      quality_categories_json: string;
      badges_json: string;
    }>();

  if (!row) {
    return {
      weight_quality: 0.6,
      weight_fluency: 0.4,
      fluency_points: {
        'Mutqin (Sangat Lancar)': 25,
        'Jayyid Jiddan (Lancar)': 20,
        'Jayyid (Cukup Lancar)': 15,
        'Maqbul (Kurang Lancar)': 10,
        'Perlu Murojaah': 5,
      },
      quality_categories: [
        { minScore: 90, label: 'Mumtaz', bonusPoints: 25 },
        { minScore: 80, label: 'Jayyid Jiddan', bonusPoints: 20 },
        { minScore: 70, label: 'Jayyid', bonusPoints: 15 },
        { minScore: 60, label: 'Maqbul', bonusPoints: 10 },
        { minScore: 0, label: 'Perlu Pembinaan', bonusPoints: 5 },
      ],
      badges: [
        { name: 'Pemula', minPoints: 0, color: '#64748B' },
        { name: "Mujahid Qur'an", minPoints: 150, color: '#1976D2' },
        { name: 'Penjaga Ayat', minPoints: 400, color: '#0D47A1' },
        { name: 'Hafizh Muda', minPoints: 800, color: '#C69214' },
        { name: 'Mutqin Utama', minPoints: 1500, color: '#0A2647' },
      ],
    };
  }

  return {
    weight_quality: Number(row.weight_quality),
    weight_fluency: Number(row.weight_fluency),
    fluency_points: JSON.parse(row.fluency_points_json),
    quality_categories: JSON.parse(row.quality_categories_json),
    badges: JSON.parse(row.badges_json),
  };
}

export function calculateSetoranPoints(
  qualityScore: number,
  fluencyLevel: string,
  config: TahfizhScoringConfig
): number {
  const fluencyBase = config.fluency_points[fluencyLevel] ?? 10;
  const sortedQual = [...config.quality_categories].sort((a, b) => b.minScore - a.minScore);
  const matchedQual = sortedQual.find((q) => qualityScore >= q.minScore) ?? { bonusPoints: 5 };
  const raw = qualityScore * config.weight_quality * 0.4 + fluencyBase * (1 + config.weight_fluency) + matchedQual.bonusPoints * 0.5;
  return Math.max(1, Math.round(raw));
}

export function resolveBadgeForPoints(
  totalPoints: number,
  badges: { name: string; minPoints: number; color: string }[]
): { name: string; color: string } {
  const sorted = [...badges].sort((a, b) => b.minPoints - a.minPoints);
  const found = sorted.find((b) => totalPoints >= b.minPoints);
  return found ?? { name: 'Pemula', color: '#64748B' };
}

export async function recalculateStudentLeaderboard(db: D1LikeDatabase, studentId: string): Promise<void> {
  const config = await getTahfizhScoringConfig(db);
  const student = await db
    .prepare('SELECT student_id, halaqah_id, kelas_id FROM students WHERE student_id = ?')
    .bind(studentId)
    .first<{ student_id: string; halaqah_id: string | null; kelas_id: string | null }>();
  if (!student) return;

  const agg = await db
    .prepare(
      `SELECT COUNT(*) as total_setoran, COALESCE(SUM(points_earned), 0) as total_points, COALESCE(AVG(quality_score), 0) as avg_score
       FROM tahfizh_setoran WHERE student_id = ? AND deleted_at IS NULL`
    )
    .bind(studentId)
    .first<{ total_setoran: number; total_points: number; avg_score: number }>();

  const totalSetoran = Number(agg?.total_setoran ?? 0);
  const totalPoints = Number(agg?.total_points ?? 0);
  const avgScore = Math.round(Number(agg?.avg_score ?? 0) * 10) / 10;
  const badge = resolveBadgeForPoints(totalPoints, config.badges);
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT OR REPLACE INTO leaderboard_cache (student_id, halaqah_id, kelas_id, total_setoran, total_points, avg_score, badge_name, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(studentId, student.halaqah_id, student.kelas_id, totalSetoran, totalPoints, avgScore, badge.name, now)
    .run();
}
