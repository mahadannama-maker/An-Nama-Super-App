import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, FileText, Plus, X } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';
import { formatDateId } from '../../utils/format.ts';

interface PermissionRow {
  id: string;
  student_id: string;
  id_santri: string;
  nama_santri: string;
  kelas_nama: string | null;
  halaqah_nama: string | null;
  permission_type: string;
  start_date: string;
  end_date: string;
  reason: string;
  attachment_file_id: string | null;
  status: 'Pending' | 'Disetujui' | 'Ditolak';
  approval_notes: string | null;
  approver_name: string | null;
}

export function PerizinanPage({ approvalMode = false }: { approvalMode?: boolean }) {
  const { user, activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isRestricted = user?.roleCode === 'orang_tua' || user?.roleCode === 'santri';

  const [statusFilter, setStatusFilter] = useState(approvalMode ? 'Pending' : '');
  const [createOpen, setCreateOpen] = useState(false);
  const [decideTarget, setDecideTarget] = useState<{ row: PermissionRow; decision: 'Disetujui' | 'Ditolak' } | null>(null);
  const [decideNotes, setDecideNotes] = useState('');

  const [form, setForm] = useState({
    student_id: activeStudentId || '',
    permission_type: 'Izin Pulang',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: new Date().toISOString().slice(0, 10),
    reason: '',
    attachment_file_id: '',
  });
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['perizinan-list', statusFilter, activeStudentId],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (statusFilter) sp.set('status', statusFilter);
      if (activeStudentId) sp.set('studentId', activeStudentId);
      return apiFetch<{ requests: PermissionRow[] }>(`/perizinan?${sp.toString()}`);
    },
  });

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ id: string; name: string }>('/system/files/upload', {
        method: 'POST',
        body: fd,
      });
      setForm((f) => ({ ...f, attachment_file_id: res.id }));
      toast(`Lampiran ${res.name} terunggah.`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengunggah lampiran', 'error');
    } finally {
      setUploading(false);
    }
  };

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/perizinan', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          student_id: isRestricted ? activeStudentId : form.student_id,
        }),
      }),
    onSuccess: () => {
      toast('Pengajuan izin berhasil dikirim.', 'success');
      setCreateOpen(false);
      setForm((f) => ({ ...f, reason: '', attachment_file_id: '' }));
      queryClient.invalidateQueries({ queryKey: ['perizinan-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal mengirim pengajuan', 'error'),
  });

  const decideMut = useMutation({
    mutationFn: () =>
      apiFetch(`/perizinan/${decideTarget!.row.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision: decideTarget!.decision, notes: decideNotes }),
      }),
    onSuccess: () => {
      toast(`Pengajuan izin ${decideTarget?.decision}.`, 'success');
      setDecideTarget(null);
      setDecideNotes('');
      queryClient.invalidateQueries({ queryKey: ['perizinan-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memproses izin', 'error'),
  });

  const canApprove = hasPermission('perizinan', 'approve');
  const canCreate = hasPermission('perizinan', 'create');

  const columns: ColumnDef<PermissionRow>[] = [
    {
      key: 'student',
      header: 'Santri',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{r.nama_santri}</div>
          <div className="text-xs text-slate-500 font-mono-num">
            {r.id_santri} · Kelas {r.kelas_nama || '-'}
          </div>
        </div>
      ),
    },
    { key: 'type', header: 'Jenis Izin', render: (r) => r.permission_type },
    {
      key: 'dates',
      header: 'Periode',
      render: (r) => (
        <span className="font-mono-num text-xs">
          {formatDateId(r.start_date)} – {formatDateId(r.end_date)}
        </span>
      ),
    },
    {
      key: 'reason',
      header: 'Alasan & Lampiran',
      render: (r) => (
        <div className="max-w-xs text-xs">
          <div className="line-clamp-2">{r.reason}</div>
          {r.attachment_file_id && (
            <a
              href={`/api/system/files/${r.attachment_file_id}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 text-[#0D47A1] hover:underline dark:text-blue-400"
            >
              <FileText className="h-3 w-3" />
              <span>Lihat Lampiran</span>
            </a>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <div className="text-xs">
          <span
            className={`font-semibold ${
              r.status === 'Disetujui'
                ? 'text-emerald-700 dark:text-emerald-400'
                : r.status === 'Ditolak'
                ? 'text-red-600 dark:text-red-400'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {r.status === 'Disetujui' ? '✓ Disetujui' : r.status === 'Ditolak' ? '✕ Ditolak' : '⏳ Pending'}
          </span>
          {r.approval_notes && <div className="text-slate-500 mt-0.5">{r.approval_notes}</div>}
        </div>
      ),
    },
  ];

  if (canApprove) {
    columns.push({
      key: 'actions',
      header: 'Proses',
      align: 'right',
      render: (r) =>
        r.status === 'Pending' ? (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setDecideTarget({ row: r, decision: 'Disetujui' });
                setDecideNotes('');
              }}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
            >
              <Check className="h-3 w-3" />
              <span>Setujui</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDecideTarget({ row: r, decision: 'Ditolak' });
                setDecideNotes('');
              }}
              className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
            >
              <X className="h-3 w-3" />
              <span>Tolak</span>
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">{r.approver_name || 'Diproses'}</span>
        ),
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">
            {approvalMode ? 'Approval Perizinan Santri' : 'Perizinan Santri'}
          </h1>
          <p className="text-xs text-slate-500">
            Pengajuan izin, lampiran dokumen, persetujuan petugas, dan notifikasi otomatis.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Semua Status</option>
            <option value="Pending">Pending</option>
            <option value="Disetujui">Disetujui</option>
            <option value="Ditolak">Ditolak</option>
          </select>
          {canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Ajukan Izin</span>
            </button>
          )}
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={data?.requests ?? []}
        searchPlaceholder="Cari santri atau alasan izin..."
        searchFields={(r) => `${r.nama_santri} ${r.id_santri} ${r.reason} ${r.permission_type}`}
        columns={columns}
      />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Formulir Pengajuan Izin">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMut.mutate();
          }}
          className="space-y-4"
        >
          {!isRestricted && (
            <div>
              <label className="block text-xs font-medium mb-1">Santri</label>
              <StudentAutocomplete
                value={form.student_id}
                onChange={(sid) => setForm((f) => ({ ...f, student_id: sid }))}
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1">Jenis Izin</label>
            <select
              value={form.permission_type}
              onChange={(e) => setForm((f) => ({ ...f, permission_type: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="Izin Pulang">Izin Pulang</option>
              <option value="Izin Keluar Komplek">Izin Keluar Komplek</option>
              <option value="Izin Sakit / Berobat">Izin Sakit / Berobat</option>
              <option value="Izin Kegiatan Keluarga">Izin Kegiatan Keluarga</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal Mulai</label>
              <input type="date" required value={form.start_date} onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal Selesai</label>
              <input type="date" required value={form.end_date} onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Alasan Lengkap</label>
            <textarea
              required
              rows={3}
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Jelaskan keperluan izin..."
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Lampiran Surat / Dokumen (Opsional, JPG/PNG/PDF max 5MB)</label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              className="w-full text-xs text-slate-600"
            />
            {uploading && <span className="text-xs text-[#0D47A1]">Mengunggah file...</span>}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending || uploading} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              {createMut.isPending ? 'Mengirim...' : 'Kirim Pengajuan'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(decideTarget)}
        onClose={() => setDecideTarget(null)}
        title={`${decideTarget?.decision} Pengajuan Izin`}
        maxWidth="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            decideMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Santri: <strong>{decideTarget?.row.nama_santri}</strong> ({decideTarget?.row.permission_type})
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              {decideTarget?.decision === 'Ditolak' ? 'Alasan Penolakan (Wajib)' : 'Catatan Petugas (Opsional)'}
            </label>
            <textarea
              required={decideTarget?.decision === 'Ditolak'}
              rows={3}
              value={decideNotes}
              onChange={(e) => setDecideNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDecideTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button
              type="submit"
              disabled={decideMut.isPending}
              className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                decideTarget?.decision === 'Ditolak' ? 'bg-red-600' : 'bg-emerald-600'
              }`}
            >
              Konfirmasi {decideTarget?.decision}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
