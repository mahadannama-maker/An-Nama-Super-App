import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, FileSpreadsheet, Plus, Save, TrendingUp, Upload } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { ActionButtons } from '../../components/ui/ActionButtons.tsx';
import { formatDateId } from '../../utils/format.ts';
import { exportToExcel, parseExcelFile } from '../../utils/excel.ts';
import type { StudentRecord } from '../../types/index.ts';

interface SetoranRow {
  id: string;
  student_id: string;
  id_santri: string;
  nama_santri: string;
  kelas_nama: string | null;
  halaqah_id: string;
  halaqah_nama: string | null;
  teacher_id: string;
  teacher_name: string | null;
  setoran_date: string;
  setoran_time: string;
  juz: number;
  surah_name: string;
  ayat_start: number;
  ayat_end: number;
  quality_score: number;
  fluency_level: string;
  points_earned: number;
  notes: string | null;
}

interface TahfizhConfig {
  weight_quality: number;
  weight_fluency: number;
  fluency_points: Record<string, number>;
  quality_categories: { minScore: number; label: string; bonusPoints: number }[];
  badges: { name: string; minPoints: number; color: string }[];
}

function useMasterFilters() {
  const halaqahsQ = useQuery({
    queryKey: ['master-halaqahs'],
    queryFn: () => apiFetch<{ halaqahs: { id: string; name: string }[] }>('/master/halaqahs'),
  });
  const classesQ = useQuery({
    queryKey: ['master-classes'],
    queryFn: () => apiFetch<{ classes: { id: string; name: string }[] }>('/master/classes'),
  });
  const teachersQ = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });
  return {
    halaqahs: halaqahsQ.data?.halaqahs ?? [],
    classes: classesQ.data?.classes ?? [],
    teachers: teachersQ.data?.teachers ?? [],
  };
}

function SetoranDetailModal({ item, onClose }: { item: SetoranRow | null; onClose: () => void }) {
  return (
    <Modal open={Boolean(item)} onClose={onClose} title="Detail Setoran Tahfizh">
      {item && (
        <div className="space-y-4 text-sm">
          <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
            <div className="font-semibold text-[#0A2647] dark:text-white">{item.nama_santri}</div>
            <div className="text-xs text-slate-500 font-mono-num">
              {item.id_santri} · Halaqah {item.halaqah_nama || '-'} {item.kelas_nama ? `· Kelas ${item.kelas_nama}` : ''}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-slate-500">Tanggal &amp; Waktu</div>
              <div className="font-mono-num font-semibold text-sm">{formatDateId(item.setoran_date)} · {item.setoran_time}</div>
            </div>
            <div>
              <div className="text-slate-500">Guru Pengoreksi</div>
              <div className="font-medium text-sm">{item.teacher_name || '-'}</div>
            </div>
            <div>
              <div className="text-slate-500">Hafalan</div>
              <div className="font-semibold text-sm">Juz {item.juz} · {item.surah_name} (Ayat {item.ayat_start}–{item.ayat_end})</div>
            </div>
            <div>
              <div className="text-slate-500">Kelancaran</div>
              <div className="font-medium text-sm">{item.fluency_level}</div>
            </div>
            <div>
              <div className="text-slate-500">Nilai Kualitas</div>
              <div className="font-mono-num font-bold text-base">{item.quality_score}</div>
            </div>
            <div>
              <div className="text-slate-500">Poin Diperoleh</div>
              <div className="font-mono-num font-bold text-base text-[#0D47A1] dark:text-[#F4C542]">+{item.points_earned}</div>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Catatan Pembimbing</div>
            <div className="mt-1 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
              {item.notes || '-'}
            </div>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
          </div>
        </div>
      )}
    </Modal>
  );
}

function SetoranEditModal({
  item,
  teachers,
  onClose,
}: {
  item: SetoranRow | null;
  teachers: { id: string; full_name: string }[];
  onClose: () => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: settingsData } = useQuery({
    queryKey: ['tahfizh-settings'],
    queryFn: () => apiFetch<{ settings: TahfizhConfig }>('/tahfizh/settings'),
  });

  const fluencyLevels = Object.keys(settingsData?.settings?.fluency_points ?? {
    'Mutqin (Sangat Lancar)': 25,
    'Jayyid Jiddan (Lancar)': 20,
    'Jayyid (Cukup Lancar)': 15,
    'Maqbul (Kurang Lancar)': 10,
    'Perlu Murojaah': 5,
  });

  const [form, setForm] = useState({
    teacher_id: '',
    setoran_date: '',
    setoran_time: '08:00',
    juz: 30,
    surah_name: '',
    ayat_start: 1,
    ayat_end: 10,
    quality_score: 90,
    fluency_level: fluencyLevels[0],
    notes: '',
  });

  React.useEffect(() => {
    if (item) {
      setForm({
        teacher_id: item.teacher_id || teachers[0]?.id || '',
        setoran_date: item.setoran_date,
        setoran_time: item.setoran_time || '08:00',
        juz: Number(item.juz),
        surah_name: item.surah_name,
        ayat_start: Number(item.ayat_start),
        ayat_end: Number(item.ayat_end),
        quality_score: Number(item.quality_score),
        fluency_level: item.fluency_level,
        notes: item.notes || '',
      });
    }
  }, [item, teachers]);

  const updateMut = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean; points_earned: number }>(`/tahfizh/setoran/${item!.id}`, {
        method: 'PUT',
        body: JSON.stringify(form),
      }),
    onSuccess: (res) => {
      toast(`Setoran diperbarui (+${res.points_earned} poin).`, 'success');
      onClose();
      queryClient.invalidateQueries({ queryKey: ['tahfizh-setoran'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-progress'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-leaderboard'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui setoran', 'error'),
  });

  const allFluencyOptions = Array.from(new Set([...fluencyLevels, form.fluency_level].filter(Boolean)));

  return (
    <Modal open={Boolean(item)} onClose={onClose} title="Edit Setoran Tahfizh">
      {item && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
            <div className="font-semibold text-sm text-[#0A2647] dark:text-white">{item.nama_santri}</div>
            <div className="text-slate-500 font-mono-num">{item.id_santri} · {item.halaqah_nama || '-'}</div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal</label>
              <input type="date" required value={form.setoran_date} onChange={(e) => setForm((f) => ({ ...f, setoran_date: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Waktu</label>
              <input type="time" required value={form.setoran_time} onChange={(e) => setForm((f) => ({ ...f, setoran_time: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Guru Pengoreksi</label>
              <select required value={form.teacher_id} onChange={(e) => setForm((f) => ({ ...f, teacher_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.full_name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Juz</label>
              <input type="number" min={1} max={30} required value={form.juz} onChange={(e) => setForm((f) => ({ ...f, juz: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium mb-1">Nama Surah</label>
              <input required value={form.surah_name} onChange={(e) => setForm((f) => ({ ...f, surah_name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Ayat Awal</label>
              <input type="number" min={1} required value={form.ayat_start} onChange={(e) => setForm((f) => ({ ...f, ayat_start: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ayat Akhir</label>
              <input type="number" min={1} required value={form.ayat_end} onChange={(e) => setForm((f) => ({ ...f, ayat_end: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nilai</label>
              <input type="number" min={0} max={100} required value={form.quality_score} onChange={(e) => setForm((f) => ({ ...f, quality_score: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Kelancaran</label>
              <select value={form.fluency_level} onChange={(e) => setForm((f) => ({ ...f, fluency_level: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {allFluencyOptions.map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Catatan Pembimbing</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={updateMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              {updateMut.isPending ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// 1. DASHBOARD TAHFIZH
export function TahfizhDashboardPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { halaqahs, classes, teachers } = useMasterFilters();
  const [halaqahId, setHalaqahId] = useState('');
  const [kelasId, setKelasId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [viewTarget, setViewTarget] = useState<SetoranRow | null>(null);
  const [editTarget, setEditTarget] = useState<SetoranRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SetoranRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['tahfizh-setoran', halaqahId, kelasId, teacherId, activeStudentId],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (halaqahId) sp.set('halaqahId', halaqahId);
      if (kelasId) sp.set('kelasId', kelasId);
      if (teacherId) sp.set('teacherId', teacherId);
      if (activeStudentId) sp.set('studentId', activeStudentId);
      return apiFetch<{ setoran: SetoranRow[] }>(`/tahfizh/setoran?${sp.toString()}`);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/tahfizh/setoran/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Catatan setoran dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['tahfizh-setoran'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-progress'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-leaderboard'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus setoran', 'error'),
  });

  const canEdit = hasPermission('tahfizh', 'edit');
  const canDelete = hasPermission('tahfizh', 'delete');

  const rows = data?.setoran ?? [];
  const today = new Date().toISOString().slice(0, 10);
  const stats = useMemo(() => {
    const total = rows.length;
    const todayCount = rows.filter((r) => r.setoran_date === today).length;
    const totalPts = rows.reduce((a, b) => a + Number(b.points_earned || 0), 0);
    const avg = total > 0 ? Math.round((rows.reduce((a, b) => a + Number(b.quality_score || 0), 0) / total) * 10) / 10 : 0;
    return { total, todayCount, totalPts, avg };
  }, [rows, today]);

  const byHalaqah = useMemo(() => {
    const map = new Map<string, { name: string; setoran: number; poin: number }>();
    for (const r of rows) {
      const k = r.halaqah_nama || 'Lainnya';
      const cur = map.get(k) ?? { name: k, setoran: 0, poin: 0 };
      cur.setoran += 1;
      cur.poin += Number(r.points_earned || 0);
      map.set(k, cur);
    }
    return Array.from(map.values());
  }, [rows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Dashboard Tahfizh Al-Qur&apos;an</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pengelompokan utama menggunakan Halaqah Diniyah.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={halaqahId}
            onChange={(e) => setHalaqahId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Semua Halaqah</option>
            {halaqahs.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>
          <select
            value={kelasId}
            onChange={(e) => setKelasId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Semua Kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
          <select
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Semua Guru</option>
            {teachers.map((t) => (
              <option key={t.id} value={t.id}>{t.full_name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Total Setoran</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[#0A2647] dark:text-white">{stats.total}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Setoran Hari Ini</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[#0D47A1] dark:text-[#F4C542]">{stats.todayCount}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Total Poin Terkumpul</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[#0A2647] dark:text-white">{stats.totalPts}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Rata-rata Kualitas</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[#0A2647] dark:text-white">{stats.avg}</div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white mb-4">
          Statistik Setoran &amp; Poin per Halaqah
        </h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={byHalaqah}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="poin" name="Total Poin" fill="#0D47A1" radius={[6, 6, 0, 0]} />
              <Bar dataKey="setoran" name="Jumlah Setoran" fill="#C69214" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={rows.slice(0, 15)}
        searchPlaceholder="Cari santri atau surah..."
        searchFields={(r) => `${r.nama_santri} ${r.id_santri} ${r.surah_name}`}
        columns={[
          { key: 'date', header: 'Tanggal', render: (r) => <span className="font-mono-num text-xs">{formatDateId(r.setoran_date)}</span> },
          {
            key: 'student',
            header: 'Santri',
            render: (r) => (
              <div>
                <div className="font-medium text-slate-900 dark:text-white">{r.nama_santri}</div>
                <div className="text-xs text-slate-500 font-mono-num">{r.id_santri} · {r.halaqah_nama || '-'}</div>
              </div>
            ),
          },
          { key: 'surah', header: 'Hafalan', render: (r) => `Juz ${r.juz} · ${r.surah_name} (${r.ayat_start}-${r.ayat_end})` },
          { key: 'score', header: 'Nilai', align: 'right', render: (r) => r.quality_score },
          { key: 'points', header: 'Poin', align: 'right', render: (r) => <span className="font-semibold text-[#0D47A1] dark:text-[#F4C542]">+{r.points_earned}</span> },
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewTarget(r)}
                onEdit={canEdit ? () => setEditTarget(r) : undefined}
                onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
              />
            ),
          },
        ]}
      />

      <SetoranDetailModal item={viewTarget} onClose={() => setViewTarget(null)} />
      <SetoranEditModal item={editTarget} teachers={teachers} onClose={() => setEditTarget(null)} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Catatan Setoran"
        description={`Yakin ingin menghapus setoran ${deleteTarget?.surah_name} milik ${deleteTarget?.nama_santri}?`}
      />
    </div>
  );
}

// 2. INPUT SETORAN
export function TahfizhInputPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { teachers } = useMasterFilters();
  const { data: settingsData } = useQuery({
    queryKey: ['tahfizh-settings'],
    queryFn: () => apiFetch<{ settings: TahfizhConfig }>('/tahfizh/settings'),
  });

  const fluencyLevels = Object.keys(settingsData?.settings?.fluency_points ?? {
    'Mutqin (Sangat Lancar)': 25,
    'Jayyid Jiddan (Lancar)': 20,
    'Jayyid (Cukup Lancar)': 15,
    'Maqbul (Kurang Lancar)': 10,
    'Perlu Murojaah': 5,
  });

  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [studentId, setStudentId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(new Date().toTimeString().slice(0, 5));
  const [juz, setJuz] = useState(30);
  const [surah, setSurah] = useState('');
  const [ayatStart, setAyatStart] = useState(1);
  const [ayatEnd, setAyatEnd] = useState(10);
  const [qualityScore, setQualityScore] = useState(90);
  const [fluency, setFluency] = useState(fluencyLevels[0]);
  const [notes, setNotes] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean; points_earned: number }>('/tahfizh/setoran', {
        method: 'POST',
        body: JSON.stringify({
          student_id: studentId,
          teacher_id: teacherId || teachers[0]?.id,
          setoran_date: date,
          setoran_time: time,
          juz,
          surah_name: surah,
          ayat_start: ayatStart,
          ayat_end: ayatEnd,
          quality_score: qualityScore,
          fluency_level: fluency,
          notes,
        }),
      }),
    onSuccess: (res) => {
      toast(`Setoran berhasil dicatat (+${res.points_earned} poin).`, 'success');
      setSurah('');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['tahfizh-setoran'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-leaderboard'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan setoran', 'error'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) {
      toast('Pilih santri dari master data terlebih dahulu.', 'error');
      return;
    }
    mutation.mutate();
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Input Setoran Tahfizh</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Identitas santri dan Halaqah diambil otomatis dari Master Santri. Poin dihitung oleh server berdasarkan konfigurasi penilaian resmi.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Pilih Santri (Cari Nama atau ID Santri)
          </label>
          <StudentAutocomplete
            value={studentId}
            onChange={(sid, st) => {
              setStudentId(sid);
              setSelectedStudent(st ?? null);
            }}
          />
          {selectedStudent && (
            <div className="mt-2 rounded-lg bg-[#E3F2FD]/60 px-3 py-2 text-xs text-[#0A2647] dark:bg-slate-800 dark:text-blue-200">
              ID Santri: <strong className="font-mono-num">{selectedStudent.id_santri}</strong> · Halaqah:{' '}
              <strong>{selectedStudent.halaqah_nama || 'Belum ditempatkan'}</strong> · Kelas:{' '}
              <strong>{selectedStudent.kelas_nama || '-'}</strong>
            </div>
          )}
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Tanggal</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Waktu</label>
            <input
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Guru Pengoreksi</label>
            <select
              required
              value={teacherId || teachers[0]?.id || ''}
              onChange={(e) => setTeacherId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.full_name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Juz (1–30)</label>
            <input
              type="number"
              min={1}
              max={30}
              required
              value={juz}
              onChange={(e) => setJuz(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium mb-1">Nama Surah</label>
            <input
              required
              value={surah}
              onChange={(e) => setSurah(e.target.value)}
              placeholder="Contoh: An-Naba / Al-Baqarah"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="grid sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Ayat Awal</label>
            <input
              type="number"
              min={1}
              required
              value={ayatStart}
              onChange={(e) => setAyatStart(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Ayat Akhir</label>
            <input
              type="number"
              min={1}
              required
              value={ayatEnd}
              onChange={(e) => setAyatEnd(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nilai Kualitas (0–100)</label>
            <input
              type="number"
              min={0}
              max={100}
              required
              value={qualityScore}
              onChange={(e) => setQualityScore(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Kelancaran</label>
            <select
              value={fluency}
              onChange={(e) => setFluency(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {fluencyLevels.map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Catatan Pembimbing</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan tajwid, makhraj, atau murojaah..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={mutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A2647] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D47A1] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{mutation.isPending ? 'Menyimpan...' : 'Simpan Setoran'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

// 3. PROGRESS SANTRI
export function TahfizhProgressPage() {
  const { user, activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { teachers } = useMasterFilters();
  const isRestricted = user?.roleCode === 'orang_tua' || user?.roleCode === 'santri';
  const [selectedSid, setSelectedSid] = useState<string>('');
  const effectiveSid = isRestricted ? activeStudentId || '' : selectedSid;
  const [viewTarget, setViewTarget] = useState<SetoranRow | null>(null);
  const [editTarget, setEditTarget] = useState<SetoranRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SetoranRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['tahfizh-progress', effectiveSid],
    queryFn: () =>
      apiFetch<{
        student: StudentRecord & { pembimbing_nama?: string };
        summary: { total_setoran: number; total_points: number; avg_score: number; badge_name: string } | null;
        history: SetoranRow[];
        juzProgress: { juz: number; setoran_count: number; avg_score: number; points: number }[];
      }>(`/tahfizh/progress/${effectiveSid}`),
    enabled: Boolean(effectiveSid),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/tahfizh/setoran/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Catatan setoran dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['tahfizh-progress'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-setoran'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-leaderboard'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus setoran', 'error'),
  });

  const canEdit = hasPermission('tahfizh', 'edit');
  const canDelete = hasPermission('tahfizh', 'delete');

  const enrichRow = (r: SetoranRow): SetoranRow => ({
    ...r,
    id_santri: r.id_santri || data?.student?.id_santri || '',
    nama_santri: r.nama_santri || data?.student?.nama_santri || '',
    kelas_nama: r.kelas_nama ?? data?.student?.kelas_nama ?? null,
    halaqah_nama: r.halaqah_nama ?? data?.student?.halaqah_nama ?? null,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Progress Hafalan Santri</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Target hafalan, realisasi juz, poin, badge, dan riwayat setoran lengkap.
          </p>
        </div>
        {!isRestricted && (
          <div className="w-full sm:w-80">
            <StudentAutocomplete value={selectedSid} onChange={(sid) => setSelectedSid(sid)} />
          </div>
        )}
      </div>

      {!effectiveSid ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Silakan pilih santri terlebih dahulu untuk melihat laporan progress hafalan.
        </div>
      ) : isLoading ? (
        <div className="h-40 rounded-xl bg-slate-200 animate-pulse dark:bg-slate-800" />
      ) : data?.student ? (
        <>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Santri &amp; Halaqah</div>
              <div className="mt-1 font-bold text-[#0A2647] dark:text-white">{data.student.nama_santri}</div>
              <div className="text-xs text-slate-500 font-mono-num mt-0.5">
                {data.student.id_santri} · {data.student.halaqah_nama || '-'}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Target vs Realisasi Juz</div>
              <div className="mt-1 text-2xl font-bold font-mono-num text-[#0D47A1] dark:text-[#F4C542]">
                {data.juzProgress.length} / {data.student.target_juz} Juz
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Total {data.summary?.total_setoran ?? 0} setoran</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Total Poin &amp; Rata-rata</div>
              <div className="mt-1 text-2xl font-bold font-mono-num text-[#0A2647] dark:text-white">
                {data.summary?.total_points ?? 0} poin
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Rata-rata nilai: {data.summary?.avg_score ?? 0}</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="text-xs text-slate-500">Tingkatan Badge</div>
              <div className="mt-1 text-lg font-bold text-[#C69214] flex items-center gap-1.5">
                <Award className="h-5 w-5" />
                <span>{data.summary?.badge_name ?? 'Pemula'}</span>
              </div>
              <div className="text-xs text-slate-500 mt-0.5">Pembimbing: {data.student.pembimbing_nama || '-'}</div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white mb-4 flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#0D47A1]" />
              <span>Capaian per Juz</span>
            </h2>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.juzProgress}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="juz" tickFormatter={(v) => `Juz ${v}`} tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="points" name="Poin" fill="#0D47A1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <DataTable
            data={data.history}
            searchPlaceholder="Cari surah atau catatan..."
            searchFields={(r) => `${r.surah_name} ${r.notes || ''}`}
            columns={[
              { key: 'date', header: 'Tanggal', render: (r) => <span className="font-mono-num text-xs">{formatDateId(r.setoran_date)}</span> },
              { key: 'juz', header: 'Juz', render: (r) => <span className="font-mono-num">Juz {r.juz}</span> },
              { key: 'surah', header: 'Surah & Ayat', render: (r) => `${r.surah_name} (${r.ayat_start}–${r.ayat_end})` },
              { key: 'fluency', header: 'Kelancaran', render: (r) => r.fluency_level },
              { key: 'score', header: 'Nilai', align: 'right', render: (r) => r.quality_score },
              { key: 'points', header: 'Poin', align: 'right', render: (r) => `+${r.points_earned}` },
              { key: 'notes', header: 'Catatan', render: (r) => <span className="text-xs text-slate-500">{r.notes || '-'}</span> },
              {
                key: 'actions',
                header: 'Aksi',
                align: 'right',
                render: (r) => {
                  const row = enrichRow(r);
                  return (
                    <ActionButtons
                      onView={() => setViewTarget(row)}
                      onEdit={canEdit ? () => setEditTarget(row) : undefined}
                      onDelete={canDelete ? () => setDeleteTarget(row) : undefined}
                    />
                  );
                },
              },
            ]}
          />
        </>
      ) : null}

      <SetoranDetailModal item={viewTarget} onClose={() => setViewTarget(null)} />
      <SetoranEditModal item={editTarget} teachers={teachers} onClose={() => setEditTarget(null)} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Catatan Setoran"
        description={`Yakin ingin menghapus setoran ${deleteTarget?.surah_name} milik ${deleteTarget?.nama_santri}?`}
      />
    </div>
  );
}

// 4. KELOLA PENILAIAN TAHFIZH (Centralized Settings)
export function TahfizhSettingsPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['tahfizh-settings'],
    queryFn: () => apiFetch<{ settings: TahfizhConfig }>('/tahfizh/settings'),
  });

  const [weightQuality, setWeightQuality] = useState<number>(0.6);
  const [weightFluency, setWeightFluency] = useState<number>(0.4);
  const [fluencyJson, setFluencyJson] = useState('');
  const [badgesJson, setBadgesJson] = useState('');

  React.useEffect(() => {
    if (data?.settings) {
      setWeightQuality(data.settings.weight_quality);
      setWeightFluency(data.settings.weight_fluency);
      setFluencyJson(JSON.stringify(data.settings.fluency_points, null, 2));
      setBadgesJson(JSON.stringify(data.settings.badges, null, 2));
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch('/tahfizh/settings', {
        method: 'PUT',
        body: JSON.stringify({
          weight_quality: weightQuality,
          weight_fluency: weightFluency,
          fluency_points: JSON.parse(fluencyJson),
          quality_categories: data?.settings.quality_categories ?? [],
          badges: JSON.parse(badgesJson),
        }),
      }),
    onSuccess: () => {
      toast('Konfigurasi penilaian Tahfizh disimpan & leaderboard diperbarui.', 'success');
      queryClient.invalidateQueries({ queryKey: ['tahfizh-settings'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-leaderboard'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Format JSON atau data tidak valid', 'error'),
  });

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Kelola Penilaian &amp; Badge Tahfizh</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Satu konfigurasi sumber kebenaran untuk bobot nilai, poin kelancaran, dan tingkatan badge.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Bobot Nilai Kualitas (0.0 – 1.0)</label>
            <input
              type="number"
              step="0.05"
              value={weightQuality}
              onChange={(e) => setWeightQuality(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Bobot Kelancaran (0.0 – 1.0)</label>
            <input
              type="number"
              step="0.05"
              value={weightFluency}
              onChange={(e) => setWeightFluency(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Poin Berdasarkan Kelancaran (JSON)</label>
          <textarea
            rows={6}
            value={fluencyJson}
            onChange={(e) => setFluencyJson(e.target.value)}
            className="w-full rounded-lg border border-slate-200 p-3 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">Ambang Batas Poin &amp; Badge (JSON)</label>
          <textarea
            rows={7}
            value={badgesJson}
            onChange={(e) => setBadgesJson(e.target.value)}
            className="w-full rounded-lg border border-slate-200 p-3 text-xs font-mono-num dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        <button
          type="button"
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0A2647] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0D47A1]"
        >
          <Save className="h-4 w-4" />
          <span>{mutation.isPending ? 'Menyimpan...' : 'Simpan & Hitung Ulang Leaderboard'}</span>
        </button>
      </div>
    </div>
  );
}

// 5. RIWAYAT SETORAN
export function TahfizhHistoryPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { halaqahs, teachers } = useMasterFilters();
  const [halaqahId, setHalaqahId] = useState('');
  const [viewTarget, setViewTarget] = useState<SetoranRow | null>(null);
  const [editTarget, setEditTarget] = useState<SetoranRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SetoranRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['tahfizh-setoran', halaqahId, activeStudentId],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (halaqahId) sp.set('halaqahId', halaqahId);
      if (activeStudentId) sp.set('studentId', activeStudentId);
      return apiFetch<{ setoran: SetoranRow[] }>(`/tahfizh/setoran?${sp.toString()}`);
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/tahfizh/setoran/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Riwayat setoran dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['tahfizh-setoran'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-progress'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-leaderboard'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus', 'error'),
  });

  const [importing, setImporting] = useState(false);
  const canCreate = hasPermission('tahfizh', 'create');
  const canEdit = hasPermission('tahfizh', 'edit');
  const canDelete = hasPermission('tahfizh', 'delete');

  const handleImportSetoran = async (file: File) => {
    setImporting(true);
    try {
      const rows = await parseExcelFile(file);
      if (rows.length === 0) {
        toast('File kosong atau format tidak terbaca.', 'error');
        return;
      }
      const res = await apiFetch<{ inserted: number; skipped: number; studentsCreated: number }>('/tahfizh/setoran/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      toast(
        `Impor setoran selesai: ${res.inserted} masuk, ${res.skipped} dilewati${res.studentsCreated ? `, ${res.studentsCreated} santri baru` : ''}.`,
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['tahfizh-setoran'] });
      queryClient.invalidateQueries({ queryKey: ['tahfizh-leaderboard'] });
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengimpor file setoran', 'error');
    } finally {
      setImporting(false);
    }
  };

  const cols: ColumnDef<SetoranRow>[] = [
    { key: 'date', header: 'Tanggal', sortValue: (r) => r.setoran_date, render: (r) => <span className="font-mono-num text-xs">{formatDateId(r.setoran_date)}</span> },
    {
      key: 'student',
      header: 'Santri',
      sortValue: (r) => r.nama_santri,
      render: (r) => (
        <div>
          <div className="font-medium">{r.nama_santri}</div>
          <div className="text-xs text-slate-500 font-mono-num">{r.id_santri} · {r.halaqah_nama || '-'}</div>
        </div>
      ),
    },
    { key: 'surah', header: 'Juz & Surah', render: (r) => `Juz ${r.juz} · ${r.surah_name} (${r.ayat_start}–${r.ayat_end})` },
    { key: 'teacher', header: 'Pengoreksi', render: (r) => r.teacher_name || '-' },
    { key: 'score', header: 'Nilai', align: 'right', sortValue: (r) => r.quality_score, render: (r) => r.quality_score },
    { key: 'points', header: 'Poin', align: 'right', sortValue: (r) => r.points_earned, render: (r) => `+${r.points_earned}` },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <ActionButtons
          onView={() => setViewTarget(r)}
          onEdit={canEdit ? () => setEditTarget(r) : undefined}
          onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Riwayat Setoran Tahfizh</h1>
        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
              <Upload className="h-3.5 w-3.5" />
              <span>{importing ? 'Mengimpor...' : 'Import CSV / Excel'}</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                disabled={importing}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) handleImportSetoran(f);
                }}
              />
            </label>
          )}
          <select
            value={halaqahId}
            onChange={(e) => setHalaqahId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Semua Halaqah</option>
            {halaqahs.map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={data?.setoran ?? []}
        searchPlaceholder="Cari santri, ID Santri, atau surah..."
        searchFields={(r) => `${r.nama_santri} ${r.id_santri} ${r.surah_name}`}
        columns={cols}
      />

      <SetoranDetailModal item={viewTarget} onClose={() => setViewTarget(null)} />
      <SetoranEditModal item={editTarget} teachers={teachers} onClose={() => setEditTarget(null)} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Catatan Setoran"
        description={`Yakin ingin menghapus setoran ${deleteTarget?.surah_name} milik ${deleteTarget?.nama_santri}? Poin dan leaderboard akan otomatis dihitung ulang.`}
      />
    </div>
  );
}

// 6. LEADERBOARD TAHFIZH
export function TahfizhLeaderboardPage() {
  const { halaqahs, classes } = useMasterFilters();
  const [mode, setMode] = useState<'halaqah' | 'global' | 'kelas'>('halaqah');
  const [halaqahId, setHalaqahId] = useState('');
  const [kelasId, setKelasId] = useState('');
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['tahfizh-leaderboard', mode, halaqahId, kelasId],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (mode === 'halaqah' && halaqahId) sp.set('halaqahId', halaqahId);
      if (mode === 'kelas' && kelasId) sp.set('kelasId', kelasId);
      return apiFetch<{
        leaderboard: {
          student_id: string;
          id_santri: string;
          nama_santri: string;
          kelas_nama: string | null;
          halaqah_nama: string | null;
          total_setoran: number;
          total_points: number;
          avg_score: number;
          badge_name: string;
        }[];
      }>(`/tahfizh/leaderboard?${sp.toString()}`);
    },
  });

  const detailQ = useQuery({
    queryKey: ['tahfizh-progress', detailStudentId],
    queryFn: () =>
      apiFetch<{
        student: StudentRecord & { pembimbing_nama?: string };
        summary: { total_setoran: number; total_points: number; avg_score: number; badge_name: string } | null;
        history: SetoranRow[];
        juzProgress: { juz: number; setoran_count: number; avg_score: number; points: number }[];
      }>(`/tahfizh/progress/${detailStudentId}`),
    enabled: Boolean(detailStudentId),
  });

  const rows = data?.leaderboard ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Leaderboard Tahfizh</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Peringkat dihitung otomatis dari transaksi setoran terverifikasi di server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode('halaqah')}
              className={`rounded-md px-3 py-1 text-xs font-medium ${mode === 'halaqah' ? 'bg-white text-[#0A2647] shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Per Halaqah
            </button>
            <button
              type="button"
              onClick={() => setMode('global')}
              className={`rounded-md px-3 py-1 text-xs font-medium ${mode === 'global' ? 'bg-white text-[#0A2647] shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Global
            </button>
            <button
              type="button"
              onClick={() => setMode('kelas')}
              className={`rounded-md px-3 py-1 text-xs font-medium ${mode === 'kelas' ? 'bg-white text-[#0A2647] shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}
            >
              Per Kelas
            </button>
          </div>

          {mode === 'halaqah' && (
            <select
              value={halaqahId}
              onChange={(e) => setHalaqahId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Semua Halaqah</option>
              {halaqahs.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          )}
          {mode === 'kelas' && (
            <select
              value={kelasId}
              onChange={(e) => setKelasId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Semua Kelas</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={rows.map((r, i) => ({ ...r, rank: i + 1 }))}
        searchPlaceholder="Cari nama atau ID Santri..."
        searchFields={(r) => `${r.nama_santri} ${r.id_santri}`}
        columns={[
          { key: 'rank', header: 'Peringkat', render: (r) => <span className="font-mono-num font-bold text-[#C69214]">#{r.rank}</span> },
          {
            key: 'student',
            header: 'Santri',
            render: (r) => (
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{r.nama_santri}</div>
                <div className="text-xs text-slate-500 font-mono-num">{r.id_santri}</div>
              </div>
            ),
          },
          { key: 'halaqah', header: 'Halaqah', render: (r) => r.halaqah_nama || '-' },
          { key: 'kelas', header: 'Kelas', render: (r) => r.kelas_nama || '-' },
          { key: 'setoran', header: 'Setoran', align: 'right', render: (r) => r.total_setoran },
          { key: 'avg', header: 'Rata-rata', align: 'right', render: (r) => r.avg_score },
          { key: 'badge', header: 'Badge', render: (r) => <span className="font-medium text-[#0D47A1] dark:text-[#F4C542]">{r.badge_name}</span> },
          { key: 'points', header: 'Total Poin', align: 'right', render: (r) => <span className="font-bold">{r.total_points}</span> },
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => <ActionButtons onView={() => setDetailStudentId(r.student_id)} viewTitle="Lihat Progress Santri" />,
          },
        ]}
      />

      <Modal open={Boolean(detailStudentId)} onClose={() => setDetailStudentId(null)} title="Detail Capaian Tahfizh Santri">
        {detailQ.isLoading ? (
          <div className="h-32 rounded-lg bg-slate-100 animate-pulse dark:bg-slate-800" />
        ) : detailQ.data?.student ? (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="font-semibold text-[#0A2647] dark:text-white">{detailQ.data.student.nama_santri}</div>
              <div className="text-xs text-slate-500 font-mono-num">
                {detailQ.data.student.id_santri} · Halaqah {detailQ.data.student.halaqah_nama || '-'} · Kelas {detailQ.data.student.kelas_nama || '-'}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center text-xs">
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                <div className="text-slate-500">Total Setoran</div>
                <div className="font-mono-num font-bold text-base">{detailQ.data.summary?.total_setoran ?? 0}</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                <div className="text-slate-500">Total Poin</div>
                <div className="font-mono-num font-bold text-base text-[#0D47A1] dark:text-[#F4C542]">{detailQ.data.summary?.total_points ?? 0}</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                <div className="text-slate-500">Badge</div>
                <div className="font-semibold text-sm text-[#C69214]">{detailQ.data.summary?.badge_name ?? 'Pemula'}</div>
              </div>
            </div>
            <div>
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">Setoran Terbaru</div>
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs border rounded-lg border-slate-200 dark:border-slate-700 px-3">
                {detailQ.data.history.slice(0, 10).map((h) => (
                  <div key={h.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium">Juz {h.juz} · {h.surah_name} ({h.ayat_start}–{h.ayat_end})</div>
                      <div className="text-slate-500 font-mono-num">{formatDateId(h.setoran_date)} · Nilai {h.quality_score}</div>
                    </div>
                    <span className="font-mono-num font-semibold text-[#0D47A1] dark:text-[#F4C542]">+{h.points_earned}</span>
                  </div>
                ))}
                {detailQ.data.history.length === 0 && (
                  <div className="py-4 text-center text-slate-500">Belum ada setoran tercatat.</div>
                )}
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setDetailStudentId(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

// 7. LAPORAN EXCEL TAHFIZH
export function TahfizhReportsPage() {
  const { toast } = useToast();
  const { halaqahs, teachers } = useMasterFilters();
  const [halaqahId, setHalaqahId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data } = useQuery({
    queryKey: ['tahfizh-report', halaqahId, teacherId, dateFrom, dateTo],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (halaqahId) sp.set('halaqahId', halaqahId);
      if (teacherId) sp.set('teacherId', teacherId);
      if (dateFrom) sp.set('dateFrom', dateFrom);
      if (dateTo) sp.set('dateTo', dateTo);
      return apiFetch<{ setoran: SetoranRow[] }>(`/tahfizh/setoran?${sp.toString()}`);
    },
  });

  const rows = data?.setoran ?? [];

  const exportSetoran = () => {
    exportToExcel(
      rows.map((r) => ({
        'ID Santri': r.id_santri,
        'Nama Santri': r.nama_santri,
        'Kelas': r.kelas_nama || '-',
        'Halaqah': r.halaqah_nama || '-',
        'Tanggal': r.setoran_date,
        'Juz': r.juz,
        'Surah': r.surah_name,
        'Ayat': `${r.ayat_start}-${r.ayat_end}`,
        'Nilai Kualitas': r.quality_score,
        'Kelancaran': r.fluency_level,
        'Poin': r.points_earned,
        'Guru Pengoreksi': r.teacher_name || '-',
        'Catatan': r.notes || '',
      })),
      `Laporan_Tahfizh_${new Date().toISOString().slice(0, 10)}.xlsx`,
      'Setoran Tahfizh'
    );
    toast('File Excel berhasil diunduh.', 'success');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Laporan Excel Tahfizh</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Filter data berdasarkan Halaqah, Guru, atau rentang tanggal sebelum mengekspor ke Excel (.xlsx).
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1">Halaqah</label>
            <select
              value={halaqahId}
              onChange={(e) => setHalaqahId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Semua Halaqah</option>
              {halaqahs.map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Guru Pengoreksi</label>
            <select
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Semua Guru</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>{t.full_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="text-xs text-slate-600 dark:text-slate-400">
            Ditemukan <strong className="font-mono-num">{rows.length}</strong> data setoran sesuai filter.
          </div>
          <button
            type="button"
            onClick={exportSetoran}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1] disabled:opacity-40"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Ekspor ke Excel (.xlsx)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
