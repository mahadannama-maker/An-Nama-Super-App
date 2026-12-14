import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Eye, FileSpreadsheet, Plus, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { Drawer } from '../../components/ui/Drawer.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { exportToExcel, parseExcelFile } from '../../utils/excel.ts';
import { formatDateId, formatRupiah } from '../../utils/format.ts';
import type { StudentRecord } from '../../types/index.ts';

export function StudentsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [kelasFilter, setKelasFilter] = useState('');
  const [halaqahFilter, setHalaqahFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<StudentRecord | null>(null);
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  const [moveModal, setMoveModal] = useState<{ student: StudentRecord; type: 'class' | 'halaqah' } | null>(null);
  const [moveTargetId, setMoveTargetId] = useState('');
  const [moveNotes, setMoveNotes] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<StudentRecord | null>(null);

  const { data: classesData } = useQuery({
    queryKey: ['master-classes'],
    queryFn: () => apiFetch<{ classes: { id: string; name: string; grade_level: string }[] }>('/master/classes'),
  });
  const { data: halaqahsData } = useQuery({
    queryKey: ['master-halaqahs'],
    queryFn: () => apiFetch<{ halaqahs: { id: string; name: string }[] }>('/master/halaqahs'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['students-list', kelasFilter, halaqahFilter, statusFilter],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (kelasFilter) sp.set('kelasId', kelasFilter);
      if (halaqahFilter) sp.set('halaqahId', halaqahFilter);
      if (statusFilter) sp.set('status', statusFilter);
      return apiFetch<{ students: StudentRecord[] }>(`/students?${sp.toString()}`);
    },
  });

  const { data: detailData, isLoading: detailLoading } = useQuery({
    queryKey: ['student-detail', detailStudentId],
    queryFn: () =>
      apiFetch<{
        student: StudentRecord & { halaqah_teacher_name?: string };
        classHistory: { id: string; kelas_nama: string; start_date: string; end_date: string | null; notes: string | null }[];
        halaqahHistory: { id: string; halaqah_name: string; period: string; start_date: string; end_date: string | null; notes: string | null }[];
        parents: { id: string; full_name: string; username: string; relationship: string; phone: string | null }[];
        savingsBalance: number;
      }>(`/students/${detailStudentId}/detail`),
    enabled: Boolean(detailStudentId),
  });

  const [form, setForm] = useState({
    id_santri: '',
    username: '',
    password: '',
    nama_santri: '',
    nisn: '',
    jenis_kelamin: 'L' as 'L' | 'P',
    tempat_lahir: '',
    tanggal_lahir: '',
    alamat: '',
    no_hp: '',
    nama_ayah: '',
    nama_ibu: '',
    kontak_wali: '',
    tahun_masuk: new Date().getFullYear(),
    status: 'aktif' as StudentRecord['status'],
    kelas_id: '',
    halaqah_id: '',
    target_juz: 30,
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/students', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          username: form.username.trim() || undefined,
          password: form.password || undefined,
          kelas_id: form.kelas_id || null,
          halaqah_id: form.halaqah_id || null,
        }),
      }),
    onSuccess: () => {
      toast('Santri baru berhasil didaftarkan.', 'success');
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menambah santri', 'error'),
  });

  const editMut = useMutation({
    mutationFn: () =>
      apiFetch(`/students/${editTarget!.student_id}`, {
        method: 'PUT',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      toast('Data santri berhasil diperbarui.', 'success');
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui santri', 'error'),
  });

  const moveMut = useMutation({
    mutationFn: () => {
      const { student, type } = moveModal!;
      const endpoint = type === 'class' ? `/students/${student.student_id}/move-class` : `/students/${student.student_id}/move-halaqah`;
      const payload = type === 'class' ? { kelas_id: moveTargetId, notes: moveNotes } : { halaqah_id: moveTargetId, notes: moveNotes };
      return apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      toast(
        moveModal?.type === 'class'
          ? 'Kelas Akademik dipindahkan (Halaqah & ID Santri tetap aman).'
          : 'Halaqah Diniyah dipindahkan (Kelas Akademik & ID Santri tetap aman).',
        'success'
      );
      setMoveModal(null);
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
      queryClient.invalidateQueries({ queryKey: ['student-detail'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memindahkan penempatan', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (sid: string) => apiFetch<{ message?: string }>(`/students/${sid}`, { method: 'DELETE' }),
    onSuccess: (res) => {
      toast(res.message || 'Santri dinonaktifkan.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus', 'error'),
  });

  const handleImportExcel = async (file: File) => {
    try {
      const rows = await parseExcelFile(file);
      const res = await apiFetch<{ inserted: number; skipped: number }>('/students/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      toast(`Impor selesai: ${res.inserted} masuk, ${res.skipped} dilewati.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengimpor file Excel', 'error');
    }
  };

  const students = data?.students ?? [];
  const canCreate = hasPermission('santri', 'create');
  const canEdit = hasPermission('santri', 'edit');
  const canDelete = hasPermission('santri', 'delete');

  const cols: ColumnDef<StudentRecord>[] = [
    {
      key: 'id_santri',
      header: 'ID Santri',
      sortValue: (r) => r.id_santri,
      render: (r) => (
        <div>
          <div className="font-mono-num text-xs font-bold text-[#0A2647] dark:text-[#F4C542]">{r.id_santri}</div>
          <div className="text-[11px] text-slate-500 font-mono-num">User: {r.username || 'Belum ada akun'}</div>
        </div>
      ),
    },
    {
      key: 'name',
      header: 'Nama Santri',
      sortValue: (r) => r.nama_santri,
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900 dark:text-white">{r.nama_santri}</div>
          <div className="text-xs text-slate-500">
            {r.jenis_kelamin === 'L' ? 'Putra' : 'Putri'} · Masuk {r.tahun_masuk}
          </div>
        </div>
      ),
    },
    {
      key: 'kelas',
      header: 'Kelas Akademik',
      render: (r) => <span className="text-xs font-medium">{r.kelas_nama ? `Kelas ${r.kelas_nama}` : '-'}</span>,
    },
    {
      key: 'halaqah',
      header: 'Halaqah Diniyah',
      render: (r) => <span className="text-xs">{r.halaqah_nama || '-'}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span className={`text-xs font-semibold capitalize ${r.status === 'aktif' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
          {r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setDetailStudentId(r.student_id)}
            title="Detail Santri"
            className="rounded p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Eye className="h-4 w-4" />
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditTarget(r);
                  setForm({
                    id_santri: r.id_santri,
                    username: r.username || '',
                    password: '',
                    nama_santri: r.nama_santri,
                    nisn: r.nisn || '',
                    jenis_kelamin: r.jenis_kelamin,
                    tempat_lahir: r.tempat_lahir || '',
                    tanggal_lahir: r.tanggal_lahir || '',
                    alamat: r.alamat || '',
                    no_hp: r.no_hp || '',
                    nama_ayah: r.nama_ayah || '',
                    nama_ibu: r.nama_ibu || '',
                    kontak_wali: r.kontak_wali || '',
                    tahun_masuk: r.tahun_masuk,
                    status: r.status,
                    kelas_id: r.kelas_id || '',
                    halaqah_id: r.halaqah_id || '',
                    target_juz: r.target_juz,
                  });
                }}
                className="rounded px-2 py-1 text-xs font-medium text-[#0D47A1] hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoveModal({ student: r, type: 'class' });
                  setMoveTargetId(r.kelas_id || classesData?.classes?.[0]?.id || '');
                  setMoveNotes('');
                }}
                title="Pindah Kelas Akademik"
                className="rounded p-1.5 text-[#0D47A1] hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => setDeleteTarget(r)}
              className="rounded p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
              title="Nonaktifkan / Hapus"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Santri</h1>
          <p className="text-xs text-slate-500">
            ID Santri permanen menjadi identitas utama seluruh transaksi, terpisah dari Username login, Kelas Akademik, dan Halaqah.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              exportToExcel(
                students.map((s) => ({
                  id_santri: s.id_santri,
                  username: s.username || '',
                  nisn: s.nisn || '',
                  nama_santri: s.nama_santri,
                  jenis_kelamin: s.jenis_kelamin,
                  kelas: s.kelas_nama || '',
                  halaqah: s.halaqah_nama || '',
                  tahun_masuk: s.tahun_masuk,
                  status: s.status,
                })),
                'Master_Santri_Annama.xlsx'
              );
              toast('Data santri diekspor ke Excel.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
          {canCreate && (
            <>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                <Upload className="h-3.5 w-3.5" />
                <span>Import Excel</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleImportExcel(e.target.files[0])}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setForm({
                    id_santri: `MAN-${new Date().getFullYear()}-${String(students.length + 1).padStart(4, '0')}`,
                    username: '',
                    password: '',
                    nama_santri: '',
                    nisn: '',
                    jenis_kelamin: 'L',
                    tempat_lahir: '',
                    tanggal_lahir: '',
                    alamat: '',
                    no_hp: '',
                    nama_ayah: '',
                    nama_ibu: '',
                    kontak_wali: '',
                    tahun_masuk: new Date().getFullYear(),
                    status: 'aktif',
                    kelas_id: classesData?.classes?.[0]?.id || '',
                    halaqah_id: halaqahsData?.halaqahs?.[0]?.id || '',
                    target_juz: 30,
                  });
                  setCreateOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Santri</span>
              </button>
            </>
          )}
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={students}
        searchPlaceholder="Cari ID Santri, Nama, atau Username..."
        searchFields={(r) => `${r.id_santri} ${r.nama_santri} ${r.username || ''}`}
        toolbarExtra={
          <>
            <select
              value={kelasFilter}
              onChange={(e) => setKelasFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Semua Kelas</option>
              {(classesData?.classes ?? []).map((c) => (
                <option key={c.id} value={c.id}>Kelas {c.name}</option>
              ))}
            </select>
            <select
              value={halaqahFilter}
              onChange={(e) => setHalaqahFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Semua Halaqah</option>
              {(halaqahsData?.halaqahs ?? []).map((h) => (
                <option key={h.id} value={h.id}>{h.name}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">Semua Status</option>
              <option value="aktif">Aktif</option>
              <option value="alumni">Alumni</option>
              <option value="nonaktif">Nonaktif</option>
              <option value="keluar">Keluar</option>
            </select>
          </>
        }
        columns={cols}
      />

      {/* Modal Tambah / Edit Santri */}
      <Modal
        open={createOpen || Boolean(editTarget)}
        onClose={() => {
          setCreateOpen(false);
          setEditTarget(null);
        }}
        title={editTarget ? `Edit Profil Santri (${editTarget.id_santri})` : 'Tambah Santri Baru'}
        maxWidth="xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editTarget) editMut.mutate();
            else createMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">ID Santri (Permanen)</label>
              <input
                required
                disabled={Boolean(editTarget)}
                value={form.id_santri}
                onChange={(e) => setForm((f) => ({ ...f, id_santri: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nama Lengkap</label>
              <input
                required
                value={form.nama_santri}
                onChange={(e) => setForm((f) => ({ ...f, nama_santri: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">NISN (Opsional)</label>
              <input
                value={form.nisn}
                onChange={(e) => setForm((f) => ({ ...f, nisn: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {!editTarget && (
            <div className="grid sm:grid-cols-2 gap-3 rounded-lg border border-[#BBDEFB] bg-[#E3F2FD]/40 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <div>
                <label className="block text-xs font-medium mb-1">Username Login (Terpisah dari ID Santri)</label>
                <input
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  placeholder="Contoh: 123456789 (opsional)"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Password Awal Akun Santri</label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="Min. 8 karakter jika username diisi"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Jenis Kelamin</label>
              <select value={form.jenis_kelamin} onChange={(e) => setForm((f) => ({ ...f, jenis_kelamin: e.target.value as 'L' | 'P' }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tahun Masuk</label>
              <input type="number" value={form.tahun_masuk} onChange={(e) => setForm((f) => ({ ...f, tahun_masuk: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Juz</label>
              <input type="number" min={1} max={30} value={form.target_juz} onChange={(e) => setForm((f) => ({ ...f, target_juz: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as StudentRecord['status'] }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="aktif">Aktif</option>
                <option value="alumni">Alumni</option>
                <option value="nonaktif">Nonaktif</option>
                <option value="keluar">Keluar</option>
              </select>
            </div>
          </div>

          {!editTarget && (
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Kelas Akademik Awal</label>
                <select value={form.kelas_id} onChange={(e) => setForm((f) => ({ ...f, kelas_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                  <option value="">-- Pilih Kelas --</option>
                  {(classesData?.classes ?? []).map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Halaqah Diniyah Awal</label>
                <select value={form.halaqah_id} onChange={(e) => setForm((f) => ({ ...f, halaqah_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                  <option value="">-- Pilih Halaqah --</option>
                  {(halaqahsData?.halaqahs ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                </select>
              </div>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Nama Ayah</label>
              <input value={form.nama_ayah} onChange={(e) => setForm((f) => ({ ...f, nama_ayah: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Nama Ibu</label>
              <input value={form.nama_ibu} onChange={(e) => setForm((f) => ({ ...f, nama_ibu: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Kontak Wali</label>
              <input value={form.kontak_wali} onChange={(e) => setForm((f) => ({ ...f, kontak_wali: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => { setCreateOpen(false); setEditTarget(null); }} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending || editMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      {/* Drawer Detail Santri */}
      <Drawer
        open={Boolean(detailStudentId)}
        onClose={() => setDetailStudentId(null)}
        title={detailData?.student?.nama_santri || 'Detail Santri'}
        subtitle={detailData?.student ? `ID Santri: ${detailData.student.id_santri}` : undefined}
      >
        {detailLoading ? (
          <div className="space-y-3">
            <div className="h-20 rounded-lg bg-slate-100 animate-pulse dark:bg-slate-800" />
            <div className="h-40 rounded-lg bg-slate-100 animate-pulse dark:bg-slate-800" />
          </div>
        ) : detailData?.student ? (
          <div className="space-y-6 text-xs">
            <div className="rounded-xl border border-slate-200 p-4 space-y-2 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">ID Santri (Permanen)</span>
                <span className="font-mono-num font-bold">{detailData.student.id_santri}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Username Login</span>
                <span className="font-mono-num">{detailData.student.username || 'Belum terhubung'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Kelas Akademik</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">Kelas {detailData.student.kelas_nama || '-'}</span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoveModal({ student: detailData.student, type: 'class' });
                        setMoveTargetId(detailData.student.kelas_id || classesData?.classes?.[0]?.id || '');
                        setMoveNotes('');
                      }}
                      className="text-[#0D47A1] hover:underline"
                    >
                      Pindah
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Halaqah Diniyah</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{detailData.student.halaqah_nama || '-'}</span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoveModal({ student: detailData.student, type: 'halaqah' });
                        setMoveTargetId(detailData.student.halaqah_id || halaqahsData?.halaqahs?.[0]?.id || '');
                        setMoveNotes('');
                      }}
                      className="text-[#0D47A1] hover:underline"
                    >
                      Pindah
                    </button>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Saldo Tabungan</span>
                <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(detailData.savingsBalance)}
                </span>
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-[#0A2647] dark:text-white mb-2">Orang Tua / Wali Terhubung</h4>
              {detailData.parents.length === 0 ? (
                <p className="text-slate-500">Belum ada akun orang tua terhubung.</p>
              ) : (
                <div className="space-y-1.5">
                  {detailData.parents.map((p) => (
                    <div key={p.id} className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between dark:border-slate-800">
                      <div>
                        <div className="font-medium">{p.full_name} ({p.relationship})</div>
                        <div className="text-slate-500 font-mono-num">@{p.username} · {p.phone || '-'}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-[#0A2647] dark:text-white mb-2">Riwayat Kelas Akademik</h4>
              <div className="space-y-1.5">
                {detailData.classHistory.map((ch) => (
                  <div key={ch.id} className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between dark:border-slate-800">
                    <div>
                      <div className="font-medium">Kelas {ch.kelas_nama}</div>
                      <div className="text-slate-500">{ch.notes || '-'}</div>
                    </div>
                    <div className="font-mono-num text-slate-500">
                      {formatDateId(ch.start_date)} – {ch.end_date ? formatDateId(ch.end_date) : 'Aktif'}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-[#0A2647] dark:text-white mb-2">Riwayat Halaqah Diniyah</h4>
              <div className="space-y-1.5">
                {detailData.halaqahHistory.map((hh) => (
                  <div key={hh.id} className="rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between dark:border-slate-800">
                    <div>
                      <div className="font-medium">{hh.halaqah_name}</div>
                      <div className="text-slate-500">{hh.notes || '-'}</div>
                    </div>
                    <div className="font-mono-num text-slate-500">
                      {formatDateId(hh.start_date)} – {hh.end_date ? formatDateId(hh.end_date) : 'Aktif'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>

      {/* Modal Pindah Kelas / Halaqah */}
      <Modal
        open={Boolean(moveModal)}
        onClose={() => setMoveModal(null)}
        title={moveModal?.type === 'class' ? 'Pindah Kelas Akademik' : 'Pindah Halaqah Diniyah'}
        subtitle="Riwayat sebelumnya tetap tersimpan dan relasi lain tidak berubah."
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            moveMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Santri: <strong>{moveModal?.student.nama_santri}</strong> ({moveModal?.student.id_santri})
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              {moveModal?.type === 'class' ? 'Kelas Akademik Tujuan' : 'Halaqah Diniyah Tujuan'}
            </label>
            <select
              required
              value={moveTargetId}
              onChange={(e) => setMoveTargetId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {moveModal?.type === 'class'
                ? (classesData?.classes ?? []).map((c) => <option key={c.id} value={c.id}>Kelas {c.name}</option>)
                : (halaqahsData?.halaqahs ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Catatan Perpindahan</label>
            <input
              value={moveNotes}
              onChange={(e) => setMoveNotes(e.target.value)}
              placeholder="Contoh: Kenaikan kelas tahun ajaran baru"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMoveModal(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={moveMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Perpindahan</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.student_id)}
        loading={deleteMut.isPending}
        title="Nonaktifkan / Hapus Santri"
        description={`Jika ${deleteTarget?.nama_santri} sudah memiliki transaksi hafalan, nilai, atau keuangan, statusnya akan diubah menjadi Nonaktif agar riwayat tetap terjaga.`}
      />
    </div>
  );
}
