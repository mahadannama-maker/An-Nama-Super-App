import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Plus, Printer } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';
import { DAY_NAMES } from '../../utils/format.ts';
import { exportToExcel } from '../../utils/excel.ts';

export function AcademicDashboardPage() {
  const { data: classesData } = useQuery({
    queryKey: ['master-classes'],
    queryFn: () => apiFetch<{ classes: { id: string; name: string; grade_level: string; student_count: number; homeroom_teacher_name: string }[] }>('/master/classes'),
  });
  const { data: subjectsData } = useQuery({
    queryKey: ['academic-subjects'],
    queryFn: () => apiFetch<{ subjects: { id: string; code: string; name: string; category: string; kkm: number }[] }>('/academic/subjects'),
  });
  const { data: schedulesData } = useQuery({
    queryKey: ['academic-schedules'],
    queryFn: () => apiFetch<{ schedules: Record<string, unknown>[] }>('/academic/schedules'),
  });

  const classes = classesData?.classes ?? [];
  const subjects = subjectsData?.subjects ?? [];
  const schedules = schedulesData?.schedules ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Dashboard Akademik (Kelas VII–XII)</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Seluruh jadwal, pengelompokan siswa, dan nilai akademik menggunakan Kelas Akademik, terpisah dari Halaqah Diniyah.
        </p>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Total Kelas Akademik</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[#0A2647] dark:text-white">{classes.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Mata Pelajaran Aktif</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[#0D47A1] dark:text-[#F4C542]">{subjects.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs text-slate-500">Sesi Jadwal Terdaftar</div>
          <div className="mt-2 text-2xl font-bold font-mono-num text-[#0A2647] dark:text-white">{schedules.length}</div>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {classes.map((c) => (
          <div key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#0D47A1] dark:text-[#F4C542]">Jenjang {c.grade_level}</span>
              <span className="text-xs font-mono-num text-slate-500">{c.student_count} santri</span>
            </div>
            <div className="mt-1 text-base font-bold text-[#0A2647] dark:text-white">Kelas {c.name}</div>
            <div className="mt-1 text-xs text-slate-500">Wali Kelas: {c.homeroom_teacher_name || 'Belum diatur'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SubjectsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Umum');
  const [kkm, setKkm] = useState(75);

  const { data, isLoading } = useQuery({
    queryKey: ['academic-subjects'],
    queryFn: () => apiFetch<{ subjects: { id: string; code: string; name: string; category: string; kkm: number }[] }>('/academic/subjects'),
  });

  const mut = useMutation({
    mutationFn: () =>
      apiFetch('/academic/subjects', {
        method: 'POST',
        body: JSON.stringify({ code, name, category, kkm }),
      }),
    onSuccess: () => {
      toast('Mata pelajaran ditambahkan.', 'success');
      setOpen(false);
      setCode('');
      setName('');
      queryClient.invalidateQueries({ queryKey: ['academic-subjects'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menambah mapel', 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Data Mata Pelajaran</h1>
        {hasPermission('akademik', 'create') && (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Mapel</span>
          </button>
        )}
      </div>

      <DataTable
        loading={isLoading}
        data={data?.subjects ?? []}
        searchPlaceholder="Cari kode atau nama mata pelajaran..."
        searchFields={(r) => `${r.code} ${r.name} ${r.category}`}
        columns={[
          { key: 'code', header: 'Kode', render: (r) => <span className="font-mono-num font-semibold">{r.code}</span> },
          { key: 'name', header: 'Mata Pelajaran', render: (r) => r.name },
          { key: 'cat', header: 'Kategori', render: (r) => r.category },
          { key: 'kkm', header: 'KKM', align: 'right', render: (r) => r.kkm },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Mata Pelajaran" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Kode Mapel</label>
            <input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="MTK-01" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Mata Pelajaran</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Kategori</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="Umum">Umum</option>
                <option value="Diniyah">Diniyah</option>
                <option value="Muatan Lokal">Muatan Lokal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">KKM</label>
              <input type="number" min={0} max={100} value={kkm} onChange={(e) => setKkm(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={mut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function SchedulesPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [kelasId, setKelasId] = useState('');
  const [open, setOpen] = useState(false);

  const { data: classesData } = useQuery({
    queryKey: ['master-classes'],
    queryFn: () => apiFetch<{ classes: { id: string; name: string }[] }>('/master/classes'),
  });
  const { data: subjectsData } = useQuery({
    queryKey: ['academic-subjects'],
    queryFn: () => apiFetch<{ subjects: { id: string; name: string }[] }>('/academic/subjects'),
  });
  const { data: teachersData } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['academic-schedules', kelasId, activeStudentId],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (kelasId) sp.set('kelasId', kelasId);
      if (activeStudentId) sp.set('studentId', activeStudentId);
      return apiFetch<{
        schedules: {
          id: string;
          kelas_nama: string;
          subject_name: string;
          subject_code: string;
          teacher_name: string;
          day_of_week: number;
          start_time: string;
          end_time: string;
          room: string | null;
        }[];
      }>(`/academic/schedules?${sp.toString()}`);
    },
  });

  const [form, setForm] = useState({
    academic_class_id: '',
    subject_id: '',
    teacher_id: '',
    day_of_week: 1,
    start_time: '07:30',
    end_time: '09:00',
    room: 'R. 101',
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/academic/schedules', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          academic_class_id: form.academic_class_id || classesData?.classes?.[0]?.id,
          subject_id: form.subject_id || subjectsData?.subjects?.[0]?.id,
          teacher_id: form.teacher_id || teachersData?.teachers?.[0]?.id,
        }),
      }),
    onSuccess: () => {
      toast('Jadwal pelajaran ditambahkan.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['academic-schedules'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan jadwal', 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Jadwal Pelajaran Akademik</h1>
          <p className="text-xs text-slate-500">Jadwal terikat pada Kelas Akademik (VII–XII), bukan Halaqah.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={kelasId}
            onChange={(e) => setKelasId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Semua Kelas</option>
            {(classesData?.classes ?? []).map((c) => (
              <option key={c.id} value={c.id}>Kelas {c.name}</option>
            ))}
          </select>
          {hasPermission('akademik', 'create') && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Jadwal</span>
            </button>
          )}
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={data?.schedules ?? []}
        searchPlaceholder="Cari mapel, guru, atau kelas..."
        searchFields={(r) => `${r.subject_name} ${r.teacher_name} ${r.kelas_nama}`}
        columns={[
          { key: 'day', header: 'Hari', render: (r) => DAY_NAMES[r.day_of_week] || '-' },
          { key: 'time', header: 'Jam', render: (r) => <span className="font-mono-num text-xs">{r.start_time} – {r.end_time}</span> },
          { key: 'kelas', header: 'Kelas Akademik', render: (r) => <span className="font-semibold">Kelas {r.kelas_nama}</span> },
          { key: 'subject', header: 'Mata Pelajaran', render: (r) => `${r.subject_name} (${r.subject_code})` },
          { key: 'teacher', header: 'Guru Pengajar', render: (r) => r.teacher_name },
          { key: 'room', header: 'Ruang', render: (r) => r.room || '-' },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Jadwal Pelajaran">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Kelas Akademik</label>
              <select value={form.academic_class_id || classesData?.classes?.[0]?.id || ''} onChange={(e) => setForm((f) => ({ ...f, academic_class_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {(classesData?.classes ?? []).map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Mata Pelajaran</label>
              <select value={form.subject_id || subjectsData?.subjects?.[0]?.id || ''} onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {(subjectsData?.subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Guru Pengajar</label>
              <select value={form.teacher_id || teachersData?.teachers?.[0]?.id || ''} onChange={(e) => setForm((f) => ({ ...f, teacher_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {(teachersData?.teachers ?? []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Hari</label>
              <select value={form.day_of_week} onChange={(e) => setForm((f) => ({ ...f, day_of_week: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {[1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{DAY_NAMES[d]}</option>)}
              </select>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Mulai</label>
              <input type="time" value={form.start_time} onChange={(e) => setForm((f) => ({ ...f, start_time: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Selesai</label>
              <input type="time" value={form.end_time} onChange={(e) => setForm((f) => ({ ...f, end_time: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Ruangan</label>
              <input value={form.room} onChange={(e) => setForm((f) => ({ ...f, room: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function GradesPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: subjectsData } = useQuery({
    queryKey: ['academic-subjects'],
    queryFn: () => apiFetch<{ subjects: { id: string; name: string }[] }>('/academic/subjects'),
  });
  const { data: teachersData } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['academic-grades', activeStudentId],
    queryFn: () => apiFetch<{
      grades: {
        id: string;
        id_santri: string;
        nama_santri: string;
        kelas_nama: string;
        subject_name: string;
        kkm: number;
        tugas_score: number;
        uts_score: number;
        uas_score: number;
        final_score: number;
        predicate: string;
        semester_name: string;
      }[];
    }>(`/academic/grades${activeStudentId ? `?studentId=${activeStudentId}` : ''}`),
  });

  const [form, setForm] = useState({
    student_id: '',
    subject_id: '',
    teacher_id: '',
    tugas_score: 85,
    uts_score: 85,
    uas_score: 88,
    notes: '',
  });

  const saveMut = useMutation({
    mutationFn: () =>
      apiFetch('/academic/grades', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          subject_id: form.subject_id || subjectsData?.subjects?.[0]?.id,
          teacher_id: form.teacher_id || teachersData?.teachers?.[0]?.id,
        }),
      }),
    onSuccess: () => {
      toast('Nilai akademik berhasil disimpan.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['academic-grades'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan nilai', 'error'),
  });

  const grades = data?.grades ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Input &amp; Rekap Nilai Akademik</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportToExcel(grades, 'Rekap_Nilai_Akademik.xlsx');
              toast('Excel rekap nilai diunduh.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Ekspor Excel</span>
          </button>
          {hasPermission('akademik', 'create') && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Input Nilai</span>
            </button>
          )}
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={grades}
        searchPlaceholder="Cari santri atau mata pelajaran..."
        searchFields={(r) => `${r.nama_santri} ${r.id_santri} ${r.subject_name}`}
        columns={[
          {
            key: 'student',
            header: 'Santri & Kelas',
            render: (r) => (
              <div>
                <div className="font-medium">{r.nama_santri}</div>
                <div className="text-xs text-slate-500 font-mono-num">{r.id_santri} · Kelas {r.kelas_nama}</div>
              </div>
            ),
          },
          { key: 'subject', header: 'Mata Pelajaran', render: (r) => r.subject_name },
          { key: 'tugas', header: 'Tugas', align: 'right', render: (r) => r.tugas_score },
          { key: 'uts', header: 'UTS', align: 'right', render: (r) => r.uts_score },
          { key: 'uas', header: 'UAS', align: 'right', render: (r) => r.uas_score },
          { key: 'final', header: 'Nilai Akhir', align: 'right', render: (r) => <span className="font-bold text-[#0D47A1] dark:text-[#F4C542]">{r.final_score} ({r.predicate})</span> },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Input Nilai Akademik">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.student_id) {
              toast('Pilih santri terlebih dahulu.', 'error');
              return;
            }
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Santri</label>
            <StudentAutocomplete value={form.student_id} onChange={(sid) => setForm((f) => ({ ...f, student_id: sid }))} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Mata Pelajaran</label>
              <select value={form.subject_id || subjectsData?.subjects?.[0]?.id || ''} onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {(subjectsData?.subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Guru Pengampu</label>
              <select value={form.teacher_id || teachersData?.teachers?.[0]?.id || ''} onChange={(e) => setForm((f) => ({ ...f, teacher_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {(teachersData?.teachers ?? []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Nilai Tugas (30%)</label>
              <input type="number" min={0} max={100} value={form.tugas_score} onChange={(e) => setForm((f) => ({ ...f, tugas_score: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nilai UTS (30%)</label>
              <input type="number" min={0} max={100} value={form.uts_score} onChange={(e) => setForm((f) => ({ ...f, uts_score: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nilai UAS (40%)</label>
              <input type="number" min={0} max={100} value={form.uas_score} onChange={(e) => setForm((f) => ({ ...f, uas_score: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Nilai</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function RaporPage() {
  const { user, activeStudentId, identity } = useAuth();
  const isRestricted = user?.roleCode === 'orang_tua' || user?.roleCode === 'santri';
  const [selectedSid, setSelectedSid] = useState('');
  const sid = isRestricted ? activeStudentId || '' : selectedSid;

  const { data, isLoading } = useQuery({
    queryKey: ['academic-rapor', sid],
    queryFn: () =>
      apiFetch<{
        student: { id_santri: string; nama_santri: string; kelas_nama: string; grade_level: string; homeroom_teacher_name: string };
        semester: { name: string } | null;
        grades: { id: string; subject_code: string; subject_name: string; category: string; kkm: number; final_score: number; predicate: string; notes: string | null }[];
      }>(`/academic/rapor/${sid}`),
    enabled: Boolean(sid),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Rapor Akademik Santri</h1>
        <div className="flex items-center gap-2">
          {!isRestricted && (
            <div className="w-72">
              <StudentAutocomplete value={selectedSid} onChange={(v) => setSelectedSid(v)} />
            </div>
          )}
          {sid && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak Rapor</span>
            </button>
          )}
        </div>
      </div>

      {!sid ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Pilih santri untuk menampilkan rapor akademik resmi.
        </div>
      ) : isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse dark:bg-slate-800" />
      ) : data?.student ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <img
                src={identity.logoUrl || '/src/assets/images/annama_crest_logo_1797221512478.jpg'}
                alt="Logo"
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-lg object-cover"
              />
              <div>
                <h2 className="text-base font-bold text-[#0A2647] dark:text-white">{identity.institutionName}</h2>
                <div className="text-xs text-slate-500">Laporan Hasil Belajar Akademik · {data.semester?.name || '-'}</div>
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="font-mono-num font-semibold">{data.student.id_santri}</div>
              <div>Kelas {data.student.kelas_nama || '-'}</div>
            </div>
          </div>

          <div className="mt-4 grid sm:grid-cols-2 gap-2 text-xs">
            <div>Nama Santri: <strong>{data.student.nama_santri}</strong></div>
            <div>Wali Kelas: <strong>{data.student.homeroom_teacher_name || '-'}</strong></div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-700">
              <thead className="bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="p-2.5 border-b border-slate-200 dark:border-slate-700">Kode</th>
                  <th className="p-2.5 border-b border-slate-200 dark:border-slate-700">Mata Pelajaran</th>
                  <th className="p-2.5 border-b border-slate-200 dark:border-slate-700 text-right">KKM</th>
                  <th className="p-2.5 border-b border-slate-200 dark:border-slate-700 text-right">Nilai Akhir</th>
                  <th className="p-2.5 border-b border-slate-200 dark:border-slate-700 text-center">Predikat</th>
                  <th className="p-2.5 border-b border-slate-200 dark:border-slate-700">Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.grades.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">Belum ada nilai yang diinput pada semester ini.</td>
                  </tr>
                ) : (
                  data.grades.map((g) => (
                    <tr key={g.id}>
                      <td className="p-2.5 font-mono-num">{g.subject_code}</td>
                      <td className="p-2.5 font-medium">{g.subject_name}</td>
                      <td className="p-2.5 text-right font-mono-num">{g.kkm}</td>
                      <td className="p-2.5 text-right font-mono-num font-bold">{g.final_score}</td>
                      <td className="p-2.5 text-center font-semibold">{g.predicate}</td>
                      <td className="p-2.5 text-slate-500">{g.notes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
