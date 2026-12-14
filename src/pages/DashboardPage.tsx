import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  BookOpen,
  Calendar,
  ClipboardCheck,
  GraduationCap,
  Layers,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../services/api.ts';
import { ActionButtons } from '../components/ui/ActionButtons.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { DAY_NAMES, formatDateId, formatRupiah } from '../utils/format.ts';

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
        <div className="rounded-lg bg-[#E3F2FD] p-2 text-[#0D47A1] dark:bg-slate-800 dark:text-[#F4C542]">
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-2.5 text-2xl font-bold text-[#0A2647] dark:text-white font-mono-num">
        {value}
      </div>
      {sub && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
    </div>
  );
}

export function DashboardPage() {
  const { user, activeStudentId, activeChild } = useAuth();
  const [viewSetoran, setViewSetoran] = useState<{
    id: string;
    setoran_date: string;
    juz: number;
    surah_name: string;
    ayat_start: number;
    ayat_end: number;
    quality_score: number;
    fluency_level: string;
    points_earned: number;
    teacher_name: string;
    notes?: string | null;
  } | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-summary', user?.id, activeStudentId],
    queryFn: () =>
      apiFetch<{
        mode: string;
        student?: Record<string, unknown>;
        stats: Record<string, number | string>;
        setoranTrend?: { date: string; setoran: number; points: number }[];
        halaqahStats?: { id: string; name: string; student_count: number; setoran_count: number; total_points: number }[];
        classStats?: { id: string; name: string; grade_level: string; student_count: number }[];
        topStudents?: { student_id: string; id_santri: string; nama_santri: string; kelas_nama: string; halaqah_nama: string; total_points: number; badge_name: string }[];
        recentActivities?: { id: string; setoran_date: string; setoran_time: string; juz: number; surah_name: string; quality_score: number; points_earned: number; id_santri: string; nama_santri: string; halaqah_nama: string }[];
        recentSetoran?: { id: string; setoran_date: string; juz: number; surah_name: string; ayat_start: number; ayat_end: number; quality_score: number; fluency_level: string; points_earned: number; teacher_name: string; notes?: string | null }[];
        academicSchedules?: { id: string; day_of_week: number; start_time: string; end_time: string; subject_name: string; teacher_name: string; room: string }[];
        diniyahSchedules?: { id: string; day_of_week: number; start_time: string; end_time: string; activity_name: string; teacher_name: string; location: string }[];
        chartSetoran?: { date: string; count: number; points: number; avg_score: number }[];
      }>(`/dashboard/summary${activeStudentId ? `?studentId=${activeStudentId}` : ''}`),
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-xl bg-slate-200/70 animate-pulse dark:bg-slate-800" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200/70 animate-pulse dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  const isParentOrStudent = user?.roleCode === 'orang_tua' || user?.roleCode === 'santri';

  if (isParentOrStudent && data?.student) {
    const st = data.student;
    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[#BBDEFB] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#0D47A1] dark:text-[#F4C542]">
                Selamat Datang, {user?.fullName}
              </div>
              <h1 className="mt-1 text-xl font-bold text-[#0A2647] dark:text-white">
                {String(st.nama_santri)}
              </h1>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-2">
                <span className="font-mono-num">ID: {String(st.id_santri)}</span>
                <span>·</span>
                <span>Kelas Akademik: {String(st.kelas_nama || '-')}</span>
                <span>·</span>
                <span>Halaqah Diniyah: {String(st.halaqah_nama || '-')}</span>
                {activeChild && (
                  <>
                    <span>·</span>
                    <span>Hubungan: {activeChild.relationship}</span>
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/tahfizh/progress"
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Progress Hafalan
              </Link>
              <Link
                to="/perizinan"
                className="rounded-lg bg-[#0A2647] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1] whitespace-nowrap"
              >
                Ajukan Izin
              </Link>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Total Setoran Tahfizh"
            value={data.stats.totalSetoran ?? 0}
            sub={`${data.stats.juzCount ?? 0} Juz disetorkan · Rata-rata ${data.stats.avgScore ?? 0}`}
            icon={BookOpen}
          />
          <StatCard
            label="Total Poin & Capaian"
            value={data.stats.totalPoints ?? 0}
            sub={`Tingkatan: ${data.stats.badge ?? 'Pemula'}`}
            icon={Award}
          />
          <StatCard
            label="Saldo Tabungan Santri"
            value={formatRupiah(Number(data.stats.savingsBalance ?? 0))}
            sub="Saldo tercatat di bendahara"
            icon={Wallet}
          />
          <StatCard
            label="Tagihan Belum Lunas"
            value={formatRupiah(Number(data.stats.unpaidBillsAmount ?? 0))}
            sub={`${data.stats.unpaidBillsCount ?? 0} tagihan aktif · ${data.stats.pendingPermissions ?? 0} izin pending`}
            icon={ClipboardCheck}
          />
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white">
              Grafik Perkembangan Setoran Tahfizh
            </h2>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.chartSetoran ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="points" name="Poin" stroke="#0D47A1" fill="#E3F2FD" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 space-y-5">
            <div>
              <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#0D47A1]" />
                <span>Jadwal Akademik (Kelas {String(st.kelas_nama || '-')})</span>
              </h2>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(data.academicSchedules ?? []).length === 0 ? (
                  <p className="py-3 text-slate-500">Belum ada jadwal pelajaran kelas ini.</p>
                ) : (
                  data.academicSchedules!.map((sc) => (
                    <div key={sc.id} className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{sc.subject_name}</div>
                        <div className="text-slate-500">{sc.teacher_name} · {sc.room || '-'}</div>
                      </div>
                      <div className="text-right font-mono-num text-slate-700 dark:text-slate-300 shrink-0">
                        <div>{DAY_NAMES[sc.day_of_week]}</div>
                        <div>{sc.start_time} - {sc.end_time}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-[#C69214]" />
                <span>Jadwal Diniyah ({String(st.halaqah_nama || '-')})</span>
              </h2>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {(data.diniyahSchedules ?? []).length === 0 ? (
                  <p className="py-3 text-slate-500">Belum ada jadwal diniyah halaqah ini.</p>
                ) : (
                  data.diniyahSchedules!.map((ds) => (
                    <div key={ds.id} className="py-2 flex items-center justify-between gap-3">
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{ds.activity_name}</div>
                        <div className="text-slate-500">{ds.teacher_name || '-'} · {ds.location || '-'}</div>
                      </div>
                      <div className="text-right font-mono-num text-slate-700 dark:text-slate-300 shrink-0">
                        <div>{DAY_NAMES[ds.day_of_week]}</div>
                        <div>{ds.start_time} - {ds.end_time}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white mb-3">Riwayat Setoran Terbaru</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-4">Tanggal</th>
                  <th className="py-2 pr-4">Juz &amp; Surah</th>
                  <th className="py-2 pr-4">Kelancaran</th>
                  <th className="py-2 pr-4 text-right">Nilai</th>
                  <th className="py-2 pr-4 text-right">Poin</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(data.recentSetoran ?? []).map((sr) => (
                  <tr key={sr.id}>
                    <td className="py-2.5 pr-4 font-mono-num">{formatDateId(sr.setoran_date)}</td>
                    <td className="py-2.5 pr-4 font-medium">
                      Juz {sr.juz} · {sr.surah_name} ({sr.ayat_start}–{sr.ayat_end})
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600 dark:text-slate-400">{sr.fluency_level}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num">{sr.quality_score}</td>
                    <td className="py-2.5 pr-4 text-right font-mono-num font-semibold text-[#0D47A1] dark:text-[#F4C542]">
                      +{sr.points_earned}
                    </td>
                    <td className="py-2.5 text-right">
                      <ActionButtons onView={() => setViewSetoran(sr)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <Modal open={Boolean(viewSetoran)} onClose={() => setViewSetoran(null)} title="Detail Setoran Tahfizh" maxWidth="sm">
          {viewSetoran && (
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Tanggal Setoran</span>
                <span className="font-mono-num font-medium">{formatDateId(viewSetoran.setoran_date)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Hafalan</span>
                <span className="font-semibold">Juz {viewSetoran.juz} · {viewSetoran.surah_name} (Ayat {viewSetoran.ayat_start}–{viewSetoran.ayat_end})</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Kelancaran</span>
                <span>{viewSetoran.fluency_level}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Nilai &amp; Poin</span>
                <span className="font-mono-num font-semibold">{viewSetoran.quality_score} (+{viewSetoran.points_earned} poin)</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Musyrif / Pengampu</span>
                <span>{viewSetoran.teacher_name || '-'}</span>
              </div>
              <div className="pt-1">
                <div className="text-slate-500 mb-1">Catatan</div>
                <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  {viewSetoran.notes || '-'}
                </div>
              </div>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  // Staff / Admin / Teacher / Musyrif Dashboard
  const s = data?.stats ?? {};
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">
            Dashboard {user?.roleName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Ringkasan operasional pendidikan, pembinaan Al-Qur&apos;an, akademik, dan layanan pesantren.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/tahfizh/input"
            className="rounded-lg bg-[#0A2647] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1] whitespace-nowrap"
          >
            + Input Setoran Tahfizh
          </Link>
          <Link
            to="/sistem/santri"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
          >
            Data Santri
          </Link>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Santri Aktif"
          value={s.activeStudents ?? 0}
          sub={`Total terdaftar: ${s.totalStudents ?? 0} · Guru: ${s.totalTeachers ?? 0}`}
          icon={Users}
        />
        <StatCard
          label="Kelas & Halaqah"
          value={`${s.totalClasses ?? 0} / ${s.totalHalaqahs ?? 0}`}
          sub="Kelas Akademik / Halaqah Diniyah"
          icon={Layers}
        />
        <StatCard
          label="Setoran Tahfizh"
          value={s.totalSetoran ?? 0}
          sub={`Hari ini: ${s.todaySetoran ?? 0} · Rata-rata nilai: ${s.avgScore ?? 0}`}
          icon={TrendingUp}
        />
        <StatCard
          label="Keuangan & Perizinan"
          value={formatRupiah(Number(s.totalSavingsBalance ?? 0))}
          sub={`Tunggakan: ${s.unpaidBillsCount ?? 0} · Izin pending: ${s.pendingPermissions ?? 0}`}
          icon={Wallet}
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white">
            Tren Setoran Tahfizh Harian
          </h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.setoranTrend ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="setoran" name="Jumlah Setoran" stroke="#0D47A1" fill="#E3F2FD" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white">
            Poin Capaian per Halaqah Diniyah
          </h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.halaqahStats ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="total_points" name="Total Poin" fill="#0A2647" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white">
              Santri dengan Progres Terbaik
            </h2>
            <Link to="/tahfizh/leaderboard" className="text-xs font-medium text-[#0D47A1] hover:underline dark:text-blue-400">
              Lihat Leaderboard
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(data?.topStudents ?? []).length === 0 ? (
              <p className="py-6 text-center text-slate-500">Belum ada data setoran tahfizh.</p>
            ) : (
              data!.topStudents!.map((st, idx) => (
                <div key={st.student_id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono-num font-bold text-[#C69214] w-5">#{idx + 1}</span>
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {st.nama_santri}
                      </div>
                      <div className="text-slate-500 truncate">
                        {st.id_santri} · {st.halaqah_nama || '-'} · Kelas {st.kelas_nama || '-'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-num font-bold text-[#0A2647] dark:text-white">
                      {st.total_points} poin
                    </div>
                    <div className="text-[11px] text-slate-500">{st.badge_name}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white">
              Aktivitas Setoran Terbaru
            </h2>
            <Link to="/tahfizh/history" className="text-xs font-medium text-[#0D47A1] hover:underline dark:text-blue-400">
              Semua Riwayat
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(data?.recentActivities ?? []).length === 0 ? (
              <p className="py-6 text-center text-slate-500">Belum ada aktivitas setoran terbaru.</p>
            ) : (
              data!.recentActivities!.map((act) => (
                <div key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {act.nama_santri} <span className="font-mono-num text-slate-400">({act.id_santri})</span>
                    </div>
                    <div className="text-slate-500 truncate">
                      Juz {act.juz} · {act.surah_name} · {act.halaqah_nama || '-'}
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono-num">
                    <div className="font-semibold text-[#0D47A1] dark:text-[#F4C542]">+{act.points_earned} poin</div>
                    <div className="text-[11px] text-slate-500">Nilai {act.quality_score}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Distribusi Santri per Kelas Akademik */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 mb-3">
          <GraduationCap className="h-4 w-4 text-[#0D47A1]" />
          <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white">
            Distribusi Santri per Kelas Akademik
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {(data?.classStats ?? []).map((cls) => (
            <div key={cls.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs text-slate-500">Jenjang {cls.grade_level}</div>
              <div className="text-sm font-bold text-[#0A2647] dark:text-white mt-0.5">Kelas {cls.name}</div>
              <div className="text-xs font-mono-num text-[#0D47A1] dark:text-[#F4C542] mt-1">
                {cls.student_count} santri
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
