import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';

export function ClassesPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ grade_level: 'VII', name: '', homeroom_teacher_id: '', capacity: 32 });

  const { data, isLoading } = useQuery({
    queryKey: ['master-classes'],
    queryFn: () =>
      apiFetch<{
        classes: {
          id: string;
          grade_level: string;
          name: string;
          academic_year_name: string | null;
          homeroom_teacher_name: string | null;
          student_count: number;
          capacity: number;
        }[];
      }>('/master/classes'),
  });
  const { data: teachersData } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });

  const mut = useMutation({
    mutationFn: () => apiFetch('/master/classes', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Kelas Akademik berhasil dibuat.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['master-classes'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat kelas', 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Kelas Akademik (VII–XII)</h1>
          <p className="text-xs text-slate-500">Pengelompokan pembelajaran formal, terpisah dari Halaqah Diniyah.</p>
        </div>
        {hasPermission('kelas', 'create') && (
          <button
            type="button"
            onClick={() => setOpen(true)}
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
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Kelas Akademik" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mut.mutate();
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
              <input type="number" value={form.capacity} onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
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
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={mut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function HalaqahsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', period: '2026/2027', teacher_id: '', musyrif_id: '', description: '' });

  const { data, isLoading } = useQuery({
    queryKey: ['master-halaqahs'],
    queryFn: () =>
      apiFetch<{
        halaqahs: {
          id: string;
          name: string;
          period: string;
          teacher_name: string | null;
          musyrif_name: string | null;
          student_count: number;
          is_archived: number;
        }[];
      }>('/master/halaqahs'),
  });
  const { data: teachersData } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });

  const mut = useMutation({
    mutationFn: () => apiFetch('/master/halaqahs', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Halaqah Diniyah berhasil dibuat.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['master-halaqahs'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat halaqah', 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Halaqah Diniyah</h1>
          <p className="text-xs text-slate-500">Kelompok pembinaan Al-Qur&apos;an &amp; Diniyah, terpisah dari Kelas Akademik.</p>
        </div>
        {hasPermission('halaqah', 'create') && (
          <button
            type="button"
            onClick={() => setOpen(true)}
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
          { key: 'name', header: 'Nama Halaqah', render: (r) => <span className="font-semibold">{r.name}</span> },
          { key: 'period', header: 'Periode', render: (r) => <span className="font-mono-num text-xs">{r.period}</span> },
          { key: 'teacher', header: 'Guru Pembimbing', render: (r) => r.teacher_name || '-' },
          { key: 'musyrif', header: 'Musyrif', render: (r) => r.musyrif_name || '-' },
          { key: 'count', header: 'Anggota', align: 'right', render: (r) => `${r.student_count} santri` },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Halaqah Diniyah" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mut.mutate();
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
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={mut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function TeachersPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () =>
      apiFetch<{
        teachers: {
          id: string;
          employee_code: string | null;
          full_name: string;
          specialization: string | null;
          phone: string | null;
          username: string | null;
          role_name: string | null;
          status: string;
        }[];
      }>('/master/teachers'),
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
    username: '',
    password: '',
    role_id: '',
  });

  const mut = useMutation({
    mutationFn: () => apiFetch('/master/teachers', { method: 'POST', body: JSON.stringify(form) }),
    onSuccess: () => {
      toast('Data guru & pegawai ditambahkan.', 'success');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['master-teachers'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menambah guru', 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Guru &amp; Pegawai</h1>
        {hasPermission('guru', 'create') && (
          <button
            type="button"
            onClick={() => setOpen(true)}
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
          { key: 'status', header: 'Status', render: (r) => <span className="capitalize text-xs font-semibold text-emerald-700 dark:text-emerald-400">{r.status}</span> },
        ]}
      />

      <Modal open={open} onClose={() => setOpen(false)} title="Tambah Guru & Pegawai">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            mut.mutate();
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
              <label className="block text-xs font-medium mb-1">Spesialisasi</label>
              <input value={form.specialization} onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))} placeholder="Tahfizh / Bahasa Arab" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">No. Telepon</label>
              <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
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
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={mut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
