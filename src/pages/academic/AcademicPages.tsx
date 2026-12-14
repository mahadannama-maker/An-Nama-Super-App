import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Plus, Printer } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { ActionButtons } from '../../components/ui/ActionButtons.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';
import { DAY_NAMES } from '../../utils/format.ts';
import { exportToExcel } from '../../utils/excel.ts';

interface SubjectRow {
  id: string;
  code: string;
  name: string;
  category: string;
  kkm: number;
  is_active?: number;
}

interface ScheduleRow {
  id: string;
  academic_class_id: string;
  subject_id: string;
  teacher_id: string;
  semester_id?: string | null;
  kelas_nama: string;
  subject_name: string;
  subject_code: string;
  teacher_name: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room: string | null;
}

interface GradeRow {
  id: string;
  student_id: string;
  academic_class_id: string;
  subject_id: string;
  teacher_id?: string | null;
  teacher_name?: string | null;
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
  notes?: string | null;
}

export function AcademicDashboardPage() {
  const { data: classesData } = useQuery({
    queryKey: ['master-classes'],
    queryFn: () => apiFetch<{ classes: { id: string; name: string; grade_level: string; student_count: number; homeroom_teacher_name: string }[] }>('/master/classes'),
  });
  const { data: subjectsData } = useQuery({
    queryKey: ['academic-subjects'],
    queryFn: () => apiFetch<{ subjects: SubjectRow[] }>('/academic/subjects'),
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
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<SubjectRow | null>(null);
  const [viewTarget, setViewTarget] = useState<SubjectRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SubjectRow | null>(null);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Umum');
  const [kkm, setKkm] = useState(75);
  const [isActive, setIsActive] = useState(true);

  const { data, isLoading } = useQuery({
    queryKey: ['academic-subjects'],
    queryFn: () => apiFetch<{ subjects: SubjectRow[] }>('/academic/subjects'),
  });

  const openCreate = () => {
    setEditTarget(null);
    setCode('');
    setName('');
    setCategory('Umum');
    setKkm(75);
    setIsActive(true);
    setFormOpen(true);
  };

  const openEdit = (row: SubjectRow) => {
    setEditTarget(row);
    setCode(row.code);
    setName(row.name);
    setCategory(row.category || 'Umum');
    setKkm(Number(row.kkm ?? 75));
    setIsActive(row.is_active !== 0);
    setFormOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () =>
      editTarget
        ? apiFetch(`/academic/subjects/${editTarget.id}`, {
            method: 'PUT',
            body: JSON.stringify({ code, name, category, kkm, is_active: isActive }),
          })
        : apiFetch('/academic/subjects', {
            method: 'POST',
            body: JSON.stringify({ code, name, category, kkm }),
          }),
    onSuccess: () => {
      toast(editTarget ? 'Mata pelajaran diperbarui.' : 'Mata pelajaran ditambahkan.', 'success');
      setFormOpen(false);
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['academic-subjects'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan mapel', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch<{ message?: string }>(`/academic/subjects/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Mata pelajaran berhasil dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['academic-subjects'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus mapel', 'error'),
  });

  const canEdit = hasPermission('akademik', 'edit');
  const canDelete = hasPermission('akademik', 'delete');

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Data Mata Pelajaran</h1>
        {hasPermission('akademik', 'create') && (
          <button
            type="button"
            onClick={openCreate}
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
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <span className={`text-xs font-semibold ${r.is_active === 0 ? 'text-slate-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                {r.is_active === 0 ? 'Nonaktif' : 'Aktif'}
              </span>
            ),
          },
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewTarget(r)}
                onEdit={canEdit ? () => openEdit(r) : undefined}
                onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} title="Detail Mata Pelajaran" maxWidth="sm">
        {viewTarget && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-slate-500">Kode Mapel</div>
                <div className="font-mono-num font-semibold">{viewTarget.code}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Status</div>
                <div className="font-medium">{viewTarget.is_active === 0 ? 'Nonaktif' : 'Aktif'}</div>
              </div>
              <div className="col-span-2">
                <div className="text-xs text-slate-500">Nama Mata Pelajaran</div>
                <div className="font-semibold text-[#0A2647] dark:text-white">{viewTarget.name}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Kategori</div>
                <div className="font-medium">{viewTarget.category}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">KKM</div>
                <div className="font-mono-num font-semibold">{viewTarget.kkm}</div>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button type="button" onClick={() => setViewTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editTarget ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'} maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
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
          {editTarget && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="rounded border-slate-300" />
              <span>Mata pelajaran aktif digunakan</span>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Mata Pelajaran"
        description={`Yakin ingin menghapus mata pelajaran "${deleteTarget?.name}" (${deleteTarget?.code})? Jika masih terhubung dengan jadwal atau nilai, statusnya akan dinonaktifkan.`}
        confirmLabel="Ya, Hapus"
      />
    </div>
  );
}

export function SchedulesPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [kelasId, setKelasId] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ScheduleRow | null>(null);
  const [viewTarget, setViewTarget] = useState<ScheduleRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScheduleRow | null>(null);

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
      return apiFetch<{ schedules: ScheduleRow[] }>(`/academic/schedules?${sp.toString()}`);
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

  const openCreate = () => {
    setEditTarget(null);
    setForm({
      academic_class_id: classesData?.classes?.[0]?.id || '',
      subject_id: subjectsData?.subjects?.[0]?.id || '',
      teacher_id: teachersData?.teachers?.[0]?.id || '',
      day_of_week: 1,
      start_time: '07:30',
      end_time: '09:00',
      room: 'R. 101',
    });
    setFormOpen(true);
  };

  const openEdit = (row: ScheduleRow) => {
    setEditTarget(row);
    setForm({
      academic_class_id: row.academic_class_id,
      subject_id: row.subject_id,
      teacher_id: row.teacher_id,
      day_of_week: row.day_of_week,
      start_time: row.start_time,
      end_time: row.end_time,
      room: row.room || '',
    });
    setFormOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = {
        ...form,
        academic_class_id: form.academic_class_id || classesData?.classes?.[0]?.id,
        subject_id: form.subject_id || subjectsData?.subjects?.[0]?.id,
        teacher_id: form.teacher_id || teachersData?.teachers?.[0]?.id,
      };
      return editTarget
        ? apiFetch(`/academic/schedules/${editTarget.id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : apiFetch('/academic/schedules', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      toast(editTarget ? 'Jadwal pelajaran diperbarui.' : 'Jadwal pelajaran ditambahkan.', 'success');
      setFormOpen(false);
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['academic-schedules'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan jadwal', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/academic/schedules/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Jadwal pelajaran dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['academic-schedules'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus jadwal', 'error'),
  });

  const canEdit = hasPermission('akademik', 'edit');
  const canDelete = hasPermission('akademik', 'delete');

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
              onClick={openCreate}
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
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewTarget(r)}
                onEdit={canEdit ? () => openEdit(r) : undefined}
                onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} title="Detail Jadwal Pelajaran" maxWidth="sm">
        {viewTarget && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-slate-500">Hari &amp; Jam</div>
                <div className="font-semibold">{DAY_NAMES[viewTarget.day_of_week]} · {viewTarget.start_time} – {viewTarget.end_time}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Kelas Akademik</div>
                <div className="font-semibold">Kelas {viewTarget.kelas_nama}</div>
              </div>
              <div className="col-span-2">
                <div className="text-xs text-slate-500">Mata Pelajaran</div>
                <div className="font-semibold text-[#0A2647] dark:text-white">{viewTarget.subject_name} ({viewTarget.subject_code})</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Guru Pengajar</div>
                <div className="font-medium">{viewTarget.teacher_name}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Ruang</div>
                <div className="font-medium">{viewTarget.room || '-'}</div>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button type="button" onClick={() => setViewTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editTarget ? 'Edit Jadwal Pelajaran' : 'Tambah Jadwal Pelajaran'}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMut.mutate();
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
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Jadwal Pelajaran"
        description={`Yakin ingin menghapus jadwal ${deleteTarget?.subject_name} untuk Kelas ${deleteTarget?.kelas_nama} (${DAY_NAMES[deleteTarget?.day_of_week ?? 1]} ${deleteTarget?.start_time})?`}
        confirmLabel="Ya, Hapus"
      />
    </div>
  );
}

export function GradesPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<GradeRow | null>(null);
  const [viewTarget, setViewTarget] = useState<GradeRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GradeRow | null>(null);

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
    queryFn: () => apiFetch<{ grades: GradeRow[] }>(`/academic/grades${activeStudentId ? `?studentId=${activeStudentId}` : ''}`),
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

  const openCreate = () => {
    setEditTarget(null);
    setForm({
      student_id: '',
      subject_id: subjectsData?.subjects?.[0]?.id || '',
      teacher_id: teachersData?.teachers?.[0]?.id || '',
      tugas_score: 85,
      uts_score: 85,
      uas_score: 88,
      notes: '',
    });
    setFormOpen(true);
  };

  const openEdit = (row: GradeRow) => {
    setEditTarget(row);
    setForm({
      student_id: row.student_id,
      subject_id: row.subject_id,
      teacher_id: row.teacher_id || '',
      tugas_score: Number(row.tugas_score ?? 0),
      uts_score: Number(row.uts_score ?? 0),
      uas_score: Number(row.uas_score ?? 0),
      notes: row.notes || '',
    });
    setFormOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () =>
      editTarget
        ? apiFetch(`/academic/grades/${editTarget.id}`, {
            method: 'PUT',
            body: JSON.stringify({
              teacher_id: form.teacher_id || null,
              tugas_score: form.tugas_score,
              uts_score: form.uts_score,
              uas_score: form.uas_score,
              notes: form.notes,
            }),
          })
        : apiFetch('/academic/grades', {
            method: 'POST',
            body: JSON.stringify({
              ...form,
              subject_id: form.subject_id || subjectsData?.subjects?.[0]?.id,
              teacher_id: form.teacher_id || teachersData?.teachers?.[0]?.id,
            }),
          }),
    onSuccess: () => {
      toast(editTarget ? 'Nilai akademik berhasil diperbarui.' : 'Nilai akademik berhasil disimpan.', 'success');
      setFormOpen(false);
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['academic-grades'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan nilai', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/academic/grades/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Data nilai akademik dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['academic-grades'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus nilai', 'error'),
  });

  const grades = data?.grades ?? [];
  const canEdit = hasPermission('akademik', 'edit');
  const canDelete = hasPermission('akademik', 'delete');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Input &amp; Rekap Nilai Akademik</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportToExcel(grades as unknown as Record<string, unknown>[], 'Rekap_Nilai_Akademik.xlsx');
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
              onClick={openCreate}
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
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewTarget(r)}
                onEdit={canEdit ? () => openEdit(r) : undefined}
                onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} title="Detail Nilai Akademik">
        {viewTarget && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="font-semibold text-[#0A2647] dark:text-white">{viewTarget.nama_santri}</div>
              <div className="text-xs text-slate-500 font-mono-num">
                {viewTarget.id_santri} · Kelas {viewTarget.kelas_nama} · {viewTarget.semester_name}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Mata Pelajaran (KKM {viewTarget.kkm})</div>
                <div className="font-semibold text-sm">{viewTarget.subject_name}</div>
              </div>
              <div>
                <div className="text-slate-500">Guru Pengampu</div>
                <div className="font-medium text-sm">{viewTarget.teacher_name || '-'}</div>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">Tugas</div>
                <div className="font-mono-num font-bold text-base">{viewTarget.tugas_score}</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">UTS</div>
                <div className="font-mono-num font-bold text-base">{viewTarget.uts_score}</div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                <div className="text-[11px] text-slate-500">UAS</div>
                <div className="font-mono-num font-bold text-base">{viewTarget.uas_score}</div>
              </div>
              <div className="rounded-lg border border-[#BBDEFB] bg-[#E3F2FD]/60 p-2.5 dark:border-slate-700 dark:bg-slate-800">
                <div className="text-[11px] text-slate-500">Akhir</div>
                <div className="font-mono-num font-bold text-base text-[#0D47A1] dark:text-[#F4C542]">
                  {viewTarget.final_score} ({viewTarget.predicate})
                </div>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Catatan Guru</div>
              <div className="mt-1 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
                {viewTarget.notes || '-'}
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editTarget ? 'Edit Nilai Akademik' : 'Input Nilai Akademik'}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editTarget && !form.student_id) {
              toast('Pilih santri terlebih dahulu.', 'error');
              return;
            }
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {editTarget ? (
            <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
              <div className="font-semibold text-sm text-[#0A2647] dark:text-white">{editTarget.nama_santri}</div>
              <div className="text-slate-500">
                {editTarget.id_santri} · Kelas {editTarget.kelas_nama} · Mapel: <strong>{editTarget.subject_name}</strong>
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium mb-1">Santri</label>
              <StudentAutocomplete value={form.student_id} onChange={(sid) => setForm((f) => ({ ...f, student_id: sid }))} />
            </div>
          )}
          <div className={editTarget ? '' : 'grid sm:grid-cols-2 gap-3'}>
            {!editTarget && (
              <div>
                <label className="block text-xs font-medium mb-1">Mata Pelajaran</label>
                <select value={form.subject_id || subjectsData?.subjects?.[0]?.id || ''} onChange={(e) => setForm((f) => ({ ...f, subject_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                  {(subjectsData?.subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs font-medium mb-1">Guru Pengampu</label>
              <select value={form.teacher_id} onChange={(e) => setForm((f) => ({ ...f, teacher_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="">-- Pilih Guru --</option>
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
          <div>
            <label className="block text-xs font-medium mb-1">Catatan Guru</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Catatan perkembangan belajar..." className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan Nilai'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Data Nilai"
        description={`Yakin ingin menghapus nilai ${deleteTarget?.subject_name} milik ${deleteTarget?.nama_santri}?`}
        confirmLabel="Ya, Hapus"
      />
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
                src={identity.logoUrl || '/assets/aistudio/Untitled_Design_2ce8126b.png'}
                alt="Logo"
                referrerPolicy="no-referrer"
                className="h-12 w-12 rounded-lg bg-white p-0.5 object-contain"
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
