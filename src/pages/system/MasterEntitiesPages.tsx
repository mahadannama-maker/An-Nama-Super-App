import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { ActionButtons } from '../../components/ui/ActionButtons.tsx';

interface ClassRow {
  id: string;
  grade_level: string;
  name: string;
  academic_year_name: string | null;
  homeroom_teacher_id: string | null;
  homeroom_teacher_name: string | null;
  student_count: number;
  capacity: number;
  is_active: number;
}

export function ClassesPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ClassRow | null>(null);
  const [viewTarget, setViewTarget] = useState<ClassRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClassRow | null>(null);
  const [form, setForm] = useState({ grade_level: 'VII', name: '', homeroom_teacher_id: '', capacity: 32, is_active: true });

  const { data, isLoading } = useQuery({
    queryKey: ['master-classes'],
    queryFn: () => apiFetch<{ classes: ClassRow[] }>('/master/classes'),
  });
  const { data: teachersData } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });

  const createMut = useMutation({
    mutationFn: () => apiFetch('/master/classes', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Kelas Akademik berhasil dibuat.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['master-classes'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat kelas', 'error'),
  });

  const editMut = useMutation({
    mutationFn: () => apiFetch(`/master/classes/${editTarget!.id}`, { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Kelas Akademik berhasil diperbarui.', 'success');
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['master-classes'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui kelas', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch<{ message?: string }>(`/master/classes/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Kelas Akademik dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['master-classes'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus kelas', 'error'),
  });

  const canCreate = hasPermission('kelas', 'create');
  const canEdit = hasPermission('kelas', 'edit');
  const canDelete = hasPermission('kelas', 'delete');

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Kelas Akademik (VII–XII)</h1>
          <p className="text-xs text-slate-500">Pengelompokan pembelajaran formal, terpisah dari Halaqah Diniyah.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setForm({ grade_level: 'VII', name: '', homeroom_teacher_id: '', capacity: 32, is_active: true });
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Kelas</span>
          </button>
        )}
      </div>

      <DataTable
        loading={isLoading}
        data={data?.classes ?? []}
        searchPlaceholder="Cari kelas atau wali kelas..."
        searchFields={(r) => `${r.name} ${r.grade_level} ${r.homeroom_teacher_name || ''}`}
        columns={[
          { key: 'level', header: 'Jenjang', render: (r) => r.grade_level },
          { key: 'name', header: 'Nama Kelas', render: (r) => <span className="font-semibold">Kelas {r.name}</span> },
          { key: 'year', header: 'Tahun Ajaran', render: (r) => r.academic_year_name || '-' },
          { key: 'teacher', header: 'Wali Kelas', render: (r) => r.homeroom_teacher_name || '-' },
          { key: 'count', header: 'Santri / Kapasitas', align: 'right', render: (r) => `${r.student_count} / ${r.capacity}` },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <span className={`text-xs font-semibold ${r.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                {r.is_active ? 'Aktif' : 'Nonaktif'}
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
                onEdit={
                  canEdit
                    ? () => {
                        setEditTarget(r);
                        setForm({
                          grade_level: r.grade_level,
                          name: r.name,
                          homeroom_teacher_id: r.homeroom_teacher_id || '',
                          capacity: r.capacity || 32,
                          is_active: Boolean(r.is_active),
                        });
                      }
                    : undefined
                }
                onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} title={`Detail Kelas ${viewTarget?.name || ''}`} maxWidth="sm">
        {viewTarget && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div><span className="text-slate-500 block">Jenjang</span><strong className="text-sm">{viewTarget.grade_level}</strong></div>
              <div><span className="text-slate-500 block">Nama Kelas</span><strong className="text-sm">Kelas {viewTarget.name}</strong></div>
              <div><span className="text-slate-500 block">Tahun Ajaran</span><strong>{viewTarget.academic_year_name || '-'}</strong></div>
              <div><span className="text-slate-500 block">Wali Kelas</span><strong>{viewTarget.homeroom_teacher_name || '-'}</strong></div>
              <div><span className="text-slate-500 block">Jumlah Santri</span><strong className="font-mono-num">{viewTarget.student_count} / {viewTarget.capacity}</strong></div>
              <div><span className="text-slate-500 block">Status</span><strong>{viewTarget.is_active ? 'Aktif' : 'Nonaktif'}</strong></div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={open || Boolean(editTarget)}
        onClose={() => {
          setOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? `Edit Kelas ${editTarget.name}` : 'Tambah Kelas Akademik'}
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editTarget) editMut.mutate();
            else createMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Jenjang</label>
              <select value={form.grade_level} onChange={(e) => setForm((f) => ({ ...f, grade_level: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {['VII', 'VIII', 'IX', 'X', 'XI', 'XII'].map((lv) => <option key={lv} value={lv}>{lv}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Kapasitas</label>
              <input type="number" min={1} value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Subkelas (cth: VII C)</label>
            <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Wali Kelas</label>
            <select value={form.homeroom_teacher_id} onChange={(e) => setForm((f) => ({ ...f, homeroom_teacher_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="">-- Pilih Wali Kelas --</option>
              {(teachersData?.teachers ?? []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
          {editTarget && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} />
              <span>Kelas Aktif</span>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setOpen(false); setEditTarget(null); }} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending || editMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Kelas Akademik"
        description={`Yakin ingin menghapus Kelas ${deleteTarget?.name}? Jika kelas sudah terhubung dengan data santri/jadwal/nilai, kelas akan dinonaktifkan agar riwayat tetap aman.`}
      />
    </div>
  );
}

interface HalaqahRow {
  id: string;
  name: string;
  period: string;
  teacher_id: string | null;
  musyrif_id: string | null;
  teacher_name: string | null;
  musyrif_name: string | null;
  description: string | null;
  student_count: number;
  is_archived: number;
}

export function HalaqahsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<HalaqahRow | null>(null);
  const [viewTarget, setViewTarget] = useState<HalaqahRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HalaqahRow | null>(null);
  const [form, setForm] = useState({ name: '', period: '2026/2027', teacher_id: '', musyrif_id: '', description: '', is_archived: false });

  const { data, isLoading } = useQuery({
    queryKey: ['master-halaqahs'],
    queryFn: () => apiFetch<{ halaqahs: HalaqahRow[] }>('/master/halaqahs'),
  });
  const { data: teachersData } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });

  const createMut = useMutation({
    mutationFn: () => apiFetch('/master/halaqahs', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Halaqah Diniyah berhasil dibuat.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['master-halaqahs'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat halaqah', 'error'),
  });

  const editMut = useMutation({
    mutationFn: () => apiFetch(`/master/halaqahs/${editTarget!.id}`, { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Halaqah Diniyah berhasil diperbarui.', 'success');
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['master-halaqahs'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui halaqah', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch<{ message?: string }>(`/master/halaqahs/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Halaqah Diniyah dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['master-halaqahs'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus halaqah', 'error'),
  });

  const canCreate = hasPermission('halaqah', 'create');
  const canEdit = hasPermission('halaqah', 'edit');
  const canDelete = hasPermission('halaqah', 'delete');

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Halaqah Diniyah</h1>
          <p className="text-xs text-slate-500">Kelompok pembinaan Al-Qur&apos;an &amp; Diniyah, terpisah dari Kelas Akademik.</p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setForm({ name: '', period: '2026/2027', teacher_id: '', musyrif_id: '', description: '', is_archived: false });
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Halaqah</span>
          </button>
        )}
      </div>

      <DataTable
        loading={isLoading}
        data={data?.halaqahs ?? []}
        searchPlaceholder="Cari halaqah atau pembimbing..."
        searchFields={(r) => `${r.name} ${r.teacher_name || ''} ${r.period}`}
        columns={[
          {
            key: 'name',
            header: 'Nama Halaqah',
            render: (r) => (
              <div>
                <span className="font-semibold">{r.name}</span>
                {Boolean(r.is_archived) && <span className="ml-2 text-[11px] text-amber-600">(Diarsipkan)</span>}
              </div>
            ),
          },
          { key: 'period', header: 'Periode', render: (r) => <span className="font-mono-num text-xs">{r.period}</span> },
          { key: 'teacher', header: 'Guru Pembimbing', render: (r) => r.teacher_name || '-' },
          { key: 'musyrif', header: 'Musyrif', render: (r) => r.musyrif_name || '-' },
          { key: 'count', header: 'Anggota', align: 'right', render: (r) => `${r.student_count} santri` },
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewTarget(r)}
                onEdit={
                  canEdit
                    ? () => {
                        setEditTarget(r);
                        setForm({
                          name: r.name,
                          period: r.period || '2026/2027',
                          teacher_id: r.teacher_id || '',
                          musyrif_id: r.musyrif_id || '',
                          description: r.description || '',
                          is_archived: Boolean(r.is_archived),
                        });
                      }
                    : undefined
                }
                onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} title={`Detail ${viewTarget?.name || 'Halaqah'}`} maxWidth="sm">
        {viewTarget && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div><span className="text-slate-500 block">Nama Halaqah</span><strong className="text-sm">{viewTarget.name}</strong></div>
              <div><span className="text-slate-500 block">Periode</span><strong className="font-mono-num">{viewTarget.period}</strong></div>
              <div><span className="text-slate-500 block">Guru Pembimbing</span><strong>{viewTarget.teacher_name || '-'}</strong></div>
              <div><span className="text-slate-500 block">Musyrif</span><strong>{viewTarget.musyrif_name || '-'}</strong></div>
              <div><span className="text-slate-500 block">Jumlah Anggota</span><strong className="font-mono-num">{viewTarget.student_count} santri</strong></div>
              <div><span className="text-slate-500 block">Status</span><strong>{viewTarget.is_archived ? 'Diarsipkan' : 'Aktif'}</strong></div>
            </div>
            {viewTarget.description && (
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <span className="text-slate-500 block mb-1">Keterangan</span>
                <p>{viewTarget.description}</p>
              </div>
            )}
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={open || Boolean(editTarget)}
        onClose={() => {
          setOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? `Edit Halaqah: ${editTarget.name}` : 'Tambah Halaqah Diniyah'}
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editTarget) editMut.mutate();
            else createMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Nama Halaqah</label>
            <input required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Halaqah Ali bin Abi Thalib" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Periode</label>
            <input required value={form.period} onChange={(e) => setForm((f) => ({ ...f, period: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Guru Pembimbing</label>
            <select value={form.teacher_id} onChange={(e) => setForm((f) => ({ ...f, teacher_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="">-- Pilih Guru --</option>
              {(teachersData?.teachers ?? []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Musyrif</label>
            <select value={form.musyrif_id} onChange={(e) => setForm((f) => ({ ...f, musyrif_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="">-- Pilih Musyrif --</option>
              {(teachersData?.teachers ?? []).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Keterangan (Opsional)</label>
            <input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          {editTarget && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.is_archived} onChange={(e) => setForm((f) => ({ ...f, is_archived: e.target.checked }))} />
              <span>Arsipkan Halaqah</span>
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setOpen(false); setEditTarget(null); }} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending || editMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Halaqah Diniyah"
        description={`Yakin ingin menghapus ${deleteTarget?.name}? Jika sudah memiliki riwayat santri atau setoran, halaqah akan diarsipkan agar riwayat hafalan tidak hilang.`}
      />
    </div>
  );
}

interface TeacherRow {
  id: string;
  employee_code: string | null;
  full_name: string;
  gender: string | null;
  specialization: string | null;
  phone: string | null;
  email: string | null;
  username: string | null;
  role_name: string | null;
  status: string;
}

export function TeachersPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<TeacherRow | null>(null);
  const [viewTarget, setViewTarget] = useState<TeacherRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeacherRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: TeacherRow[] }>('/master/teachers'),
  });
  const { data: rolesData } = useQuery({
    queryKey: ['system-roles'],
    queryFn: () => apiFetch<{ roles: { id: string; code: string; name: string }[] }>('/users/roles/all'),
  });

  const [form, setForm] = useState({
    employee_code: '',
    full_name: '',
    gender: 'L',
    specialization: '',
    phone: '',
    email: '',
    status: 'aktif',
    username: '',
    password: '',
    role_id: '',
  });

  const createMut = useMutation({
    mutationFn: () => apiFetch('/master/teachers', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Data guru & pegawai ditambahkan.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['master-teachers'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menambah guru', 'error'),
  });

  const editMut = useMutation({
    mutationFn: () => apiFetch(`/master/teachers/${editTarget!.id}`, { method: 'PUT', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Data guru & pegawai diperbarui.', 'success');
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['master-teachers'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui guru', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch<{ message?: string }>(`/master/teachers/${id}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Data guru dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['master-teachers'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus guru', 'error'),
  });

  const canCreate = hasPermission('guru', 'create');
  const canEdit = hasPermission('guru', 'edit');
  const canDelete = hasPermission('guru', 'delete');

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Guru &amp; Pegawai</h1>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setForm({
                employee_code: '',
                full_name: '',
                gender: 'L',
                specialization: '',
                phone: '',
                email: '',
                status: 'aktif',
                username: '',
                password: '',
                role_id: '',
              });
              setOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Guru / Staf</span>
          </button>
        )}
      </div>

      <DataTable
        loading={isLoading}
        data={data?.teachers ?? []}
        searchPlaceholder="Cari nama, kode, atau spesialisasi..."
        searchFields={(r) => `${r.full_name} ${r.employee_code || ''} ${r.specialization || ''}`}
        columns={[
          { key: 'code', header: 'Kode', render: (r) => <span className="font-mono-num text-xs">{r.employee_code || '-'}</span> },
          { key: 'name', header: 'Nama Lengkap', render: (r) => <span className="font-semibold">{r.full_name}</span> },
          { key: 'spec', header: 'Bidang / Spesialisasi', render: (r) => r.specialization || '-' },
          { key: 'user', header: 'Akun & Role', render: (r) => <span className="text-xs font-mono-num">{r.username ? `${r.username} (${r.role_name})` : 'Belum ada akun'}</span> },
          { key: 'status', header: 'Status', render: (r) => <span className={`capitalize text-xs font-semibold ${r.status === 'aktif' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>{r.status}</span> },
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewTarget(r)}
                onEdit={
                  canEdit
                    ? () => {
                        setEditTarget(r);
                        setForm({
                          employee_code: r.employee_code || '',
                          full_name: r.full_name,
                          gender: r.gender === 'P' ? 'P' : 'L',
                          specialization: r.specialization || '',
                          phone: r.phone || '',
                          email: r.email || '',
                          status: r.status || 'aktif',
                          username: '',
                          password: '',
                          role_id: '',
                        });
                      }
                    : undefined
                }
                onDelete={canDelete ? () => setDeleteTarget(r) : undefined}
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewTarget)} onClose={() => setViewTarget(null)} title="Detail Guru & Pegawai" maxWidth="sm">
        {viewTarget && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div><span className="text-slate-500 block">Kode Pegawai</span><strong className="font-mono-num">{viewTarget.employee_code || '-'}</strong></div>
              <div><span className="text-slate-500 block">Jenis Kelamin</span><strong>{viewTarget.gender === 'P' ? 'Perempuan' : 'Laki-laki'}</strong></div>
              <div className="col-span-2"><span className="text-slate-500 block">Nama Lengkap</span><strong className="text-sm">{viewTarget.full_name}</strong></div>
              <div><span className="text-slate-500 block">Spesialisasi</span><strong>{viewTarget.specialization || '-'}</strong></div>
              <div><span className="text-slate-500 block">No. Telepon</span><strong className="font-mono-num">{viewTarget.phone || '-'}</strong></div>
              <div><span className="text-slate-500 block">Email</span><strong>{viewTarget.email || '-'}</strong></div>
              <div><span className="text-slate-500 block">Status</span><strong className="capitalize">{viewTarget.status}</strong></div>
              <div className="col-span-2"><span className="text-slate-500 block">Akun Login Terhubung</span><strong className="font-mono-num">{viewTarget.username ? `${viewTarget.username} (${viewTarget.role_name})` : 'Belum ada akun'}</strong></div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={open || Boolean(editTarget)}
        onClose={() => {
          setOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? `Edit Guru: ${editTarget.full_name}` : 'Tambah Guru & Pegawai'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editTarget) editMut.mutate();
            else createMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Kode Pegawai</label>
              <input value={form.employee_code} onChange={(e) => setForm((f) => ({ ...f, employee_code: e.target.value }))} placeholder="GR-004" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nama Lengkap</label>
              <input required value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Jenis Kelamin</label>
              <select value={form.gender} onChange={(e) => setForm((f) => ({ ...f, gender: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Spesialisasi</label>
              <input value={form.specialization} onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))} placeholder="Tahfizh / Bahasa Arab" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">No. Telepon</label>
              <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>

          {editTarget ? (
            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="aktif">Aktif</option>
                <option value="nonaktif">Nonaktif</option>
              </select>
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200 p-3 space-y-3 dark:border-slate-700">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Buat Akun Login Sekaligus (Opsional)</div>
              <div className="grid grid-cols-3 gap-2">
                <input value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} placeholder="Username" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
                <input type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder="Password" className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800" />
                <select value={form.role_id} onChange={(e) => setForm((f) => ({ ...f, role_id: e.target.value }))} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <option value="">-- Role --</option>
                  {(rolesData?.roles ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setOpen(false); setEditTarget(null); }} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending || editMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Data Guru / Staf"
        description={`Yakin ingin menghapus data ${deleteTarget?.full_name}? Data akan dinonaktifkan secara aman agar riwayat pengajaran tetap terjaga.`}
      />
    </div>
  );
}
