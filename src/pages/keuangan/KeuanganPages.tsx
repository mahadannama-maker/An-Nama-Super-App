import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, FileSpreadsheet, Plus, RotateCcw, Upload } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { ActionButtons } from '../../components/ui/ActionButtons.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';
import { formatDateId, formatRupiah } from '../../utils/format.ts';
import { exportToExcel, parseExcelFile } from '../../utils/excel.ts';

interface SavingsAccountRow {
  student_id: string;
  id_santri: string;
  nama_santri: string;
  kelas_nama: string | null;
  halaqah_nama?: string | null;
  balance: number;
  updated_at?: string | null;
}

interface SavingsTxRow {
  id: string;
  transaction_code: string;
  student_id: string;
  id_santri: string;
  nama_santri: string;
  transaction_date: string;
  type: 'SETOR' | 'TARIK' | 'REVERSAL';
  amount: number;
  balance_after: number;
  description: string | null;
  officer_name: string | null;
  status: 'VALID' | 'REVERSED';
}

export function TabunganPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [txModal, setTxModal] = useState<'SETOR' | 'TARIK' | null>(null);
  const [reverseTarget, setReverseTarget] = useState<SavingsTxRow | null>(null);
  const [viewAccount, setViewAccount] = useState<SavingsAccountRow | null>(null);
  const [viewTx, setViewTx] = useState<SavingsTxRow | null>(null);
  const [editTx, setEditTx] = useState<SavingsTxRow | null>(null);
  const [editTxForm, setEditTxForm] = useState({ transaction_date: '', description: '' });
  const [form, setForm] = useState({
    student_id: '',
    amount: 50000,
    transaction_date: new Date().toISOString().slice(0, 10),
    description: '',
  });

  const { data: accountsData, isLoading: accLoading } = useQuery({
    queryKey: ['savings-accounts', activeStudentId],
    queryFn: () =>
      apiFetch<{
        accounts: SavingsAccountRow[];
      }>(`/keuangan/savings/accounts${activeStudentId ? `?studentId=${activeStudentId}` : ''}`),
  });

  const { data: txData, isLoading: txLoading } = useQuery({
    queryKey: ['savings-tx', activeStudentId],
    queryFn: () =>
      apiFetch<{ transactions: SavingsTxRow[] }>(
        `/keuangan/savings/transactions${activeStudentId ? `?studentId=${activeStudentId}` : ''}`
      ),
  });

  const txMut = useMutation({
    mutationFn: () =>
      apiFetch('/keuangan/savings/transactions', {
        method: 'POST',
        body: JSON.stringify({ ...form, type: txModal }),
      }),
    onSuccess: () => {
      toast(`Transaksi ${txModal} berhasil dicatat.`, 'success');
      setTxModal(null);
      queryClient.invalidateQueries({ queryKey: ['savings-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['savings-tx'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Transaksi gagal', 'error'),
  });

  const reverseMut = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/keuangan/savings/transactions/${id}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Koreksi bendahara' }),
      }),
    onSuccess: () => {
      toast('Transaksi berhasil dibatalkan (Reversal).', 'success');
      setReverseTarget(null);
      queryClient.invalidateQueries({ queryKey: ['savings-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['savings-tx'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal reversal', 'error'),
  });

  const editTxMut = useMutation({
    mutationFn: () =>
      apiFetch(`/keuangan/savings/transactions/${editTx!.id}`, {
        method: 'PUT',
        body: JSON.stringify(editTxForm),
      }),
    onSuccess: () => {
      toast('Catatan & tanggal transaksi diperbarui.', 'success');
      setEditTx(null);
      queryClient.invalidateQueries({ queryKey: ['savings-tx'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui transaksi', 'error'),
  });

  const [importing, setImporting] = useState(false);
  const canCreate = hasPermission('keuangan', 'create');
  const canEdit = hasPermission('keuangan', 'edit');
  const canApprove = hasPermission('keuangan', 'approve');

  const handleImportSavings = async (file: File) => {
    setImporting(true);
    try {
      const rows = await parseExcelFile(file);
      if (rows.length === 0) {
        toast('File kosong atau format tidak terbaca.', 'error');
        return;
      }
      const res = await apiFetch<{ inserted: number; skipped: number; studentsCreated: number }>('/keuangan/savings/import', {
        method: 'POST',
        body: JSON.stringify({ rows }),
      });
      toast(
        `Impor uang saku selesai: ${res.inserted} transaksi masuk, ${res.skipped} dilewati${res.studentsCreated ? `, ${res.studentsCreated} santri baru` : ''}.`,
        'success'
      );
      queryClient.invalidateQueries({ queryKey: ['savings-accounts'] });
      queryClient.invalidateQueries({ queryKey: ['savings-tx'] });
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengimpor file transaksi', 'error');
    } finally {
      setImporting(false);
    }
  };
  const accounts = accountsData?.accounts ?? [];
  const txs = txData?.transactions ?? [];

  const txCols: ColumnDef<SavingsTxRow>[] = [
    { key: 'code', header: 'Kode', render: (r) => <span className="font-mono-num text-xs">{r.transaction_code}</span> },
    { key: 'date', header: 'Tanggal', render: (r) => <span className="font-mono-num text-xs">{formatDateId(r.transaction_date)}</span> },
    {
      key: 'student',
      header: 'Santri',
      render: (r) => (
        <div>
          <div className="font-medium">{r.nama_santri}</div>
          <div className="text-xs text-slate-500 font-mono-num">{r.id_santri}</div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Jenis',
      render: (r) => (
        <span className={`font-semibold text-xs ${r.type === 'SETOR' ? 'text-emerald-700' : r.type === 'TARIK' ? 'text-amber-700' : 'text-slate-500'}`}>
          {r.type} {r.status === 'REVERSED' ? '(Dibatalkan)' : ''}
        </span>
      ),
    },
    { key: 'amount', header: 'Nominal', align: 'right', render: (r) => formatRupiah(r.amount) },
    { key: 'bal', header: 'Saldo Akhir', align: 'right', render: (r) => formatRupiah(r.balance_after) },
    { key: 'desc', header: 'Keterangan', render: (r) => <span className="text-xs text-slate-500">{r.description || '-'}</span> },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <ActionButtons
          onView={() => setViewTx(r)}
          onEdit={
            canEdit
              ? () => {
                  setEditTx(r);
                  setEditTxForm({
                    transaction_date: r.transaction_date,
                    description: r.description || '',
                  });
                }
              : undefined
          }
          extra={
            canApprove && r.status === 'VALID' && r.type !== 'REVERSAL' ? (
              <button
                type="button"
                onClick={() => setReverseTarget(r)}
                title="Batalkan Transaksi (Reversal)"
                className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 mr-1"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reversal</span>
              </button>
            ) : undefined
          }
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Tabungan Santri</h1>
          <p className="text-xs text-slate-500">Pengelolaan saldo tabungan dengan transaksi atomik dan audit trail reversal.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              exportToExcel(accounts as unknown as Record<string, unknown>[], 'Rekap_Saldo_Tabungan.xlsx');
              toast('Rekap saldo diekspor.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Ekspor Saldo</span>
          </button>
          {canCreate && (
            <>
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
                    if (f) handleImportSavings(f);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setTxModal('SETOR')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <ArrowDownLeft className="h-3.5 w-3.5" />
                <span>Setoran Tabungan</span>
              </button>
              <button
                type="button"
                onClick={() => setTxModal('TARIK')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>Penarikan Tabungan</span>
              </button>
            </>
          )}
        </div>
      </div>

      <DataTable
        loading={accLoading}
        data={accounts}
        searchPlaceholder="Cari santri atau ID Santri..."
        searchFields={(r) => `${r.nama_santri} ${r.id_santri}`}
        columns={[
          { key: 'id', header: 'ID Santri', render: (r) => <span className="font-mono-num text-xs font-semibold">{r.id_santri}</span> },
          { key: 'name', header: 'Nama Santri', render: (r) => r.nama_santri },
          { key: 'kelas', header: 'Kelas', render: (r) => r.kelas_nama || '-' },
          { key: 'balance', header: 'Saldo Terkini', align: 'right', render: (r) => <span className="font-bold text-[#0A2647] dark:text-[#F4C542]">{formatRupiah(r.balance)}</span> },
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewAccount(r)}
                extra={
                  canCreate ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setForm((f) => ({ ...f, student_id: r.student_id }));
                          setTxModal('SETOR');
                        }}
                        title="Setor Tabungan"
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-slate-800 transition-colors"
                      >
                        <ArrowDownLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setForm((f) => ({ ...f, student_id: r.student_id }));
                          setTxModal('TARIK');
                        }}
                        title="Tarik Tabungan"
                        className="inline-flex items-center justify-center rounded-md p-1.5 text-amber-700 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-slate-800 transition-colors"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                      </button>
                    </>
                  ) : undefined
                }
              />
            ),
          },
        ]}
      />

      <div>
        <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white mb-3">Riwayat Transaksi Tabungan</h2>
        <DataTable
          loading={txLoading}
          data={txs}
          searchPlaceholder="Cari kode transaksi atau santri..."
          searchFields={(r) => `${r.transaction_code} ${r.nama_santri} ${r.id_santri}`}
          columns={txCols}
        />
      </div>

      <Modal open={Boolean(txModal)} onClose={() => setTxModal(null)} title={txModal === 'SETOR' ? 'Input Setoran Tabungan' : 'Input Penarikan Tabungan'}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.student_id) {
              toast('Pilih santri terlebih dahulu.', 'error');
              return;
            }
            txMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Santri</label>
            <StudentAutocomplete value={form.student_id} onChange={(sid) => setForm((f) => ({ ...f, student_id: sid }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Nominal (Rp)</label>
              <input type="number" min={1000} required value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal</label>
              <input type="date" required value={form.transaction_date} onChange={(e) => setForm((f) => ({ ...f, transaction_date: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Keterangan</label>
            <input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Contoh: Uang saku bulan ini" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTxModal(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={txMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Transaksi</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        onConfirm={() => reverseTarget && reverseMut.mutate(reverseTarget.id)}
        loading={reverseMut.isPending}
        title="Batalkan Transaksi (Reversal)"
        description={`Buat jurnal pembalik (reversal) untuk transaksi ${reverseTarget?.transaction_code} sebesar ${formatRupiah(reverseTarget?.amount)}? Riwayat asli tetap tercatat untuk audit.`}
        confirmLabel="Ya, Lakukan Reversal"
      />

      <Modal open={Boolean(viewAccount)} onClose={() => setViewAccount(null)} title="Detail Rekening Tabungan Santri">
        {viewAccount && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-[#0A2647] dark:text-white">{viewAccount.nama_santri}</div>
                <div className="text-slate-500 font-mono-num mt-0.5">
                  {viewAccount.id_santri} · Kelas {viewAccount.kelas_nama || '-'}
                  {viewAccount.halaqah_nama ? ` · ${viewAccount.halaqah_nama}` : ''}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-500">Saldo Terkini</div>
                <div className="text-base font-bold text-[#0A2647] dark:text-[#F4C542] font-mono-num">
                  {formatRupiah(viewAccount.balance)}
                </div>
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200 mb-2">Transaksi Terakhir</div>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {txs.filter((t) => t.student_id === viewAccount.student_id).slice(0, 10).length === 0 ? (
                  <p className="p-3 text-slate-500 text-center">Belum ada transaksi tabungan.</p>
                ) : (
                  txs
                    .filter((t) => t.student_id === viewAccount.student_id)
                    .slice(0, 10)
                    .map((t) => (
                      <div key={t.id} className="px-3 py-2 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-medium">
                            <span className={t.type === 'SETOR' ? 'text-emerald-700' : t.type === 'TARIK' ? 'text-amber-700' : 'text-slate-500'}>
                              {t.type}
                            </span>{' '}
                            <span className="font-mono-num text-slate-500">· {formatDateId(t.transaction_date)}</span>
                          </div>
                          <div className="text-slate-500">{t.description || t.transaction_code}</div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="font-semibold">{formatRupiah(t.amount)}</div>
                          <div className="text-[11px] text-slate-500">Saldo: {formatRupiah(t.balance_after)}</div>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(viewTx)} onClose={() => setViewTx(null)} title="Detail Transaksi Tabungan" maxWidth="sm">
        {viewTx && (
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Kode Transaksi</span>
              <span className="font-mono-num font-semibold">{viewTx.transaction_code}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Tanggal</span>
              <span className="font-mono-num">{formatDateId(viewTx.transaction_date)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Santri</span>
              <span className="font-medium">{viewTx.nama_santri} ({viewTx.id_santri})</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Jenis / Status</span>
              <span className="font-semibold">{viewTx.type} · {viewTx.status}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Nominal</span>
              <span className="font-mono-num font-bold text-[#0A2647] dark:text-[#F4C542]">{formatRupiah(viewTx.amount)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Saldo Setelah Transaksi</span>
              <span className="font-mono-num">{formatRupiah(viewTx.balance_after)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Petugas</span>
              <span>{viewTx.officer_name || '-'}</span>
            </div>
            <div className="pt-1">
              <div className="text-slate-500 mb-1">Keterangan</div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {viewTx.description || '-'}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(editTx)} onClose={() => setEditTx(null)} title="Edit Keterangan Transaksi" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editTxMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <div><strong>{editTx?.transaction_code}</strong> · {editTx?.nama_santri}</div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              Nominal ({formatRupiah(editTx?.amount)}) dan jenis transaksi tidak dapat diubah demi integritas saldo; gunakan fitur Reversal untuk membatalkan.
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tanggal Transaksi</label>
            <input
              type="date"
              required
              value={editTxForm.transaction_date}
              onChange={(e) => setEditTxForm((f) => ({ ...f, transaction_date: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Keterangan</label>
            <input
              value={editTxForm.description}
              onChange={(e) => setEditTxForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditTx(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={editTxMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

interface BillRow {
  id: string;
  bill_code: string;
  student_id: string;
  id_santri: string;
  nama_santri: string;
  kelas_nama: string | null;
  category: string;
  title: string;
  amount: number;
  paid_amount: number;
  remaining_amount: number;
  due_date: string;
  status: 'Belum Dibayar' | 'Dibayar Sebagian' | 'Lunas' | 'Terlambat';
}

interface BillPaymentRow {
  id: string;
  payment_code: string;
  bill_id: string;
  student_id: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  notes: string | null;
  officer_user_id: string | null;
  created_at: string;
  bill_code: string;
  bill_title: string;
  category: string;
  id_santri: string;
  nama_santri: string;
  officer_name: string | null;
}

export function TagihanPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<BillRow | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('Tunai');
  const [viewBill, setViewBill] = useState<BillRow | null>(null);
  const [editBill, setEditBill] = useState<BillRow | null>(null);
  const [editBillForm, setEditBillForm] = useState({ category: 'SPP Bulanan', title: '', amount: 0, due_date: '' });
  const [deleteBill, setDeleteBill] = useState<BillRow | null>(null);
  const [viewPayment, setViewPayment] = useState<BillPaymentRow | null>(null);
  const [editPayment, setEditPayment] = useState<BillPaymentRow | null>(null);
  const [editPayForm, setEditPayForm] = useState({ payment_method: 'Tunai', payment_date: '', notes: '' });
  const [deletePayment, setDeletePayment] = useState<BillPaymentRow | null>(null);

  const [billForm, setBillForm] = useState({
    student_id: '',
    category: 'SPP Bulanan',
    title: '',
    amount: 850000,
    due_date: new Date().toISOString().slice(0, 10),
  });

  const { data: billsData, isLoading } = useQuery({
    queryKey: ['bills-list', activeStudentId],
    queryFn: () => apiFetch<{ bills: BillRow[] }>(`/keuangan/bills${activeStudentId ? `?studentId=${activeStudentId}` : ''}`),
  });

  const { data: paymentsData } = useQuery({
    queryKey: ['bills-payments', activeStudentId],
    queryFn: () => apiFetch<{ payments: BillPaymentRow[] }>(`/keuangan/bills/payments${activeStudentId ? `?studentId=${activeStudentId}` : ''}`),
  });

  const createMut = useMutation({
    mutationFn: () => apiFetch('/keuangan/bills', { method: 'POST', body: JSON.stringify(billForm) }),
    onSuccess: () => {
      toast('Tagihan santri dibuat.', 'success');
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['bills-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat tagihan', 'error'),
  });

  const editBillMut = useMutation({
    mutationFn: () =>
      apiFetch(`/keuangan/bills/${editBill!.id}`, {
        method: 'PUT',
        body: JSON.stringify(editBillForm),
      }),
    onSuccess: () => {
      toast('Tagihan berhasil diperbarui.', 'success');
      setEditBill(null);
      queryClient.invalidateQueries({ queryKey: ['bills-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui tagihan', 'error'),
  });

  const deleteBillMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/keuangan/bills/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Tagihan berhasil dihapus.', 'success');
      setDeleteBill(null);
      queryClient.invalidateQueries({ queryKey: ['bills-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus tagihan', 'error'),
  });

  const payMut = useMutation({
    mutationFn: () =>
      apiFetch(`/keuangan/bills/${payTarget!.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ amount: payAmount, payment_method: payMethod }),
      }),
    onSuccess: () => {
      toast('Pembayaran tagihan berhasil dicatat.', 'success');
      setPayTarget(null);
      queryClient.invalidateQueries({ queryKey: ['bills-list'] });
      queryClient.invalidateQueries({ queryKey: ['bills-payments'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Pembayaran gagal', 'error'),
  });

  const editPayMut = useMutation({
    mutationFn: () =>
      apiFetch(`/keuangan/bills/payments/${editPayment!.id}`, {
        method: 'PUT',
        body: JSON.stringify(editPayForm),
      }),
    onSuccess: () => {
      toast('Data pembayaran berhasil diperbarui.', 'success');
      setEditPayment(null);
      queryClient.invalidateQueries({ queryKey: ['bills-payments'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui pembayaran', 'error'),
  });

  const deletePayMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/keuangan/bills/payments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Pembayaran berhasil dihapus & status tagihan diperbarui.', 'success');
      setDeletePayment(null);
      queryClient.invalidateQueries({ queryKey: ['bills-list'] });
      queryClient.invalidateQueries({ queryKey: ['bills-payments'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus pembayaran', 'error'),
  });

  const canCreate = hasPermission('keuangan', 'create');
  const canEdit = hasPermission('keuangan', 'edit');
  const canDelete = hasPermission('keuangan', 'delete');
  const bills = billsData?.bills ?? [];
  const payments = paymentsData?.payments ?? [];

  const cols: ColumnDef<BillRow>[] = [
    { key: 'code', header: 'No. Tagihan', render: (r) => <span className="font-mono-num text-xs">{r.bill_code}</span> },
    {
      key: 'student',
      header: 'Santri',
      render: (r) => (
        <div>
          <div className="font-medium">{r.nama_santri}</div>
          <div className="text-xs text-slate-500 font-mono-num">{r.id_santri} · {r.kelas_nama || '-'}</div>
        </div>
      ),
    },
    { key: 'title', header: 'Tagihan', render: (r) => `${r.title} (${r.category})` },
    { key: 'due', header: 'Jatuh Tempo', render: (r) => <span className="font-mono-num text-xs">{formatDateId(r.due_date)}</span> },
    { key: 'amt', header: 'Total', align: 'right', render: (r) => formatRupiah(r.amount) },
    { key: 'rem', header: 'Sisa', align: 'right', render: (r) => <span className="font-semibold">{formatRupiah(r.remaining_amount)}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <span
          className={`text-xs font-semibold ${
            r.status === 'Lunas'
              ? 'text-emerald-700 dark:text-emerald-400'
              : r.status === 'Terlambat'
              ? 'text-red-600 dark:text-red-400'
              : 'text-amber-700 dark:text-amber-400'
          }`}
        >
          {r.status}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <ActionButtons
          onView={() => setViewBill(r)}
          onEdit={
            canEdit
              ? () => {
                  setEditBill(r);
                  setEditBillForm({
                    category: r.category,
                    title: r.title,
                    amount: r.amount,
                    due_date: r.due_date,
                  });
                }
              : undefined
          }
          onDelete={canDelete ? () => setDeleteBill(r) : undefined}
          extra={
            canCreate && r.status !== 'Lunas' ? (
              <button
                type="button"
                onClick={() => {
                  setPayTarget(r);
                  setPayAmount(r.remaining_amount);
                }}
                className="rounded-md bg-[#0D47A1] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0A2647] mr-1"
              >
                Bayar
              </button>
            ) : undefined
          }
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Tagihan &amp; Pembayaran Santri</h1>
          <p className="text-xs text-slate-500">Pemantauan SPP, daftar ulang, tunggakan, dan riwayat pembayaran.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              exportToExcel(bills as unknown as Record<string, unknown>[], 'Laporan_Tagihan_Santri.xlsx');
              toast('Laporan tagihan diekspor.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Ekspor Laporan</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Buat Tagihan</span>
            </button>
          )}
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={bills}
        searchPlaceholder="Cari nomor tagihan atau santri..."
        searchFields={(r) => `${r.bill_code} ${r.nama_santri} ${r.id_santri} ${r.title}`}
        columns={cols}
      />

      <div>
        <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white mb-3">Riwayat Pembayaran</h2>
        <DataTable
          data={payments}
          searchPlaceholder="Cari kode bayar, santri, atau tagihan..."
          searchFields={(r) => `${r.payment_code} ${r.nama_santri} ${r.id_santri} ${r.bill_title}`}
          columns={[
            { key: 'code', header: 'Kode Bayar', render: (r) => <span className="font-mono-num text-xs">{r.payment_code}</span> },
            { key: 'date', header: 'Tanggal', render: (r) => <span className="font-mono-num text-xs">{formatDateId(r.payment_date)}</span> },
            { key: 'student', header: 'Santri', render: (r) => `${r.nama_santri} (${r.id_santri})` },
            { key: 'bill', header: 'Tagihan', render: (r) => r.bill_title },
            { key: 'method', header: 'Metode', render: (r) => r.payment_method },
            { key: 'amt', header: 'Dibayar', align: 'right', render: (r) => formatRupiah(r.amount) },
            {
              key: 'actions',
              header: 'Aksi',
              align: 'right',
              render: (r) => (
                <ActionButtons
                  onView={() => setViewPayment(r)}
                  onEdit={
                    canEdit
                      ? () => {
                          setEditPayment(r);
                          setEditPayForm({
                            payment_method: r.payment_method,
                            payment_date: r.payment_date,
                            notes: r.notes || '',
                          });
                        }
                      : undefined
                  }
                  onDelete={canDelete ? () => setDeletePayment(r) : undefined}
                />
              ),
            },
          ]}
        />
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Buat Tagihan Santri">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!billForm.student_id) {
              toast('Pilih santri terlebih dahulu.', 'error');
              return;
            }
            createMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Santri</label>
            <StudentAutocomplete value={billForm.student_id} onChange={(sid) => setBillForm((f) => ({ ...f, student_id: sid }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Kategori</label>
              <select value={billForm.category} onChange={(e) => setBillForm((f) => ({ ...f, category: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="SPP Bulanan">SPP Bulanan</option>
                <option value="Uang Makan">Uang Makan</option>
                <option value="Seragam & Kitab">Seragam &amp; Kitab</option>
                <option value="Daftar Ulang">Daftar Ulang</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Jatuh Tempo</label>
              <input type="date" required value={billForm.due_date} onChange={(e) => setBillForm((f) => ({ ...f, due_date: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Judul Tagihan</label>
            <input required value={billForm.title} onChange={(e) => setBillForm((f) => ({ ...f, title: e.target.value }))} placeholder="Contoh: SPP Januari 2027" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nominal Tagihan (Rp)</label>
            <input type="number" min={1000} required value={billForm.amount} onChange={(e) => setBillForm((f) => ({ ...f, amount: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Tagihan</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(payTarget)} onClose={() => setPayTarget(null)} title="Pembayaran Tagihan" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            payMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="text-xs text-slate-600 dark:text-slate-300">
            <div><strong>{payTarget?.nama_santri}</strong> — {payTarget?.title}</div>
            <div className="mt-1 font-mono-num">Sisa Tagihan: <strong>{formatRupiah(payTarget?.remaining_amount)}</strong></div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nominal Bayar (Rp)</label>
            <input type="number" min={1000} max={payTarget?.remaining_amount} required value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Metode Pembayaran</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="Tunai">Tunai</option>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="Potong Tabungan">Potong Tabungan</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPayTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={payMut.isPending} className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white">Proses Pembayaran</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(viewBill)} onClose={() => setViewBill(null)} title="Detail Tagihan Santri">
        {viewBill && (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Nomor Tagihan</span>
                <span className="font-mono-num font-semibold">{viewBill.bill_code}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Santri</span>
                <span className="font-medium">{viewBill.nama_santri} ({viewBill.id_santri})</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Judul &amp; Kategori</span>
                <span className="font-medium">{viewBill.title} ({viewBill.category})</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Jatuh Tempo</span>
                <span className="font-mono-num">{formatDateId(viewBill.due_date)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Total Tagihan</span>
                <span className="font-mono-num font-semibold">{formatRupiah(viewBill.amount)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Sudah Dibayar</span>
                <span className="font-mono-num text-emerald-700 dark:text-emerald-400">{formatRupiah(viewBill.paid_amount)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Sisa Tagihan</span>
                <span className="font-mono-num font-bold text-[#0A2647] dark:text-[#F4C542]">{formatRupiah(viewBill.remaining_amount)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-slate-500">Status</span>
                <span className="font-semibold">{viewBill.status}</span>
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Riwayat Pembayaran Tagihan Ini</div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {payments.filter((p) => p.bill_id === viewBill.id).length === 0 ? (
                  <p className="p-3 text-slate-500 text-center">Belum ada pembayaran tercatat.</p>
                ) : (
                  payments
                    .filter((p) => p.bill_id === viewBill.id)
                    .map((p) => (
                      <div key={p.id} className="px-3 py-2 flex items-center justify-between">
                        <div>
                          <div className="font-mono-num font-medium">{p.payment_code}</div>
                          <div className="text-slate-500">{formatDateId(p.payment_date)} · {p.payment_method}</div>
                        </div>
                        <div className="font-mono-num font-semibold">{formatRupiah(p.amount)}</div>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(editBill)} onClose={() => setEditBill(null)} title="Edit Tagihan Santri">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editBillMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <strong>{editBill?.bill_code}</strong> · {editBill?.nama_santri} ({editBill?.id_santri})
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Kategori</label>
              <select value={editBillForm.category} onChange={(e) => setEditBillForm((f) => ({ ...f, category: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="SPP Bulanan">SPP Bulanan</option>
                <option value="Uang Makan">Uang Makan</option>
                <option value="Seragam & Kitab">Seragam &amp; Kitab</option>
                <option value="Daftar Ulang">Daftar Ulang</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Jatuh Tempo</label>
              <input type="date" required value={editBillForm.due_date} onChange={(e) => setEditBillForm((f) => ({ ...f, due_date: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Judul Tagihan</label>
            <input required value={editBillForm.title} onChange={(e) => setEditBillForm((f) => ({ ...f, title: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nominal Tagihan (Rp)</label>
            <input type="number" min={Math.max(1000, editBill?.paid_amount ?? 0)} required value={editBillForm.amount} onChange={(e) => setEditBillForm((f) => ({ ...f, amount: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditBill(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={editBillMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Perubahan</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteBill)}
        onClose={() => setDeleteBill(null)}
        onConfirm={() => deleteBill && deleteBillMut.mutate(deleteBill.id)}
        loading={deleteBillMut.isPending}
        title="Hapus Tagihan Santri"
        description={`Hapus tagihan ${deleteBill?.bill_code} (${deleteBill?.title}) untuk ${deleteBill?.nama_santri}? Tagihan yang sudah dibayar harus dihapus riwayat pembayarannya terlebih dahulu.`}
        confirmLabel="Ya, Hapus Tagihan"
      />

      <Modal open={Boolean(viewPayment)} onClose={() => setViewPayment(null)} title="Detail Kwitansi Pembayaran" maxWidth="sm">
        {viewPayment && (
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Kode Bayar</span>
              <span className="font-mono-num font-semibold">{viewPayment.payment_code}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Tanggal Bayar</span>
              <span className="font-mono-num">{formatDateId(viewPayment.payment_date)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Santri</span>
              <span className="font-medium">{viewPayment.nama_santri} ({viewPayment.id_santri})</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Tagihan</span>
              <span className="font-medium">{viewPayment.bill_title} ({viewPayment.bill_code})</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Metode</span>
              <span>{viewPayment.payment_method}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Nominal Dibayar</span>
              <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">{formatRupiah(viewPayment.amount)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-500">Petugas</span>
              <span>{viewPayment.officer_name || '-'}</span>
            </div>
            <div className="pt-1">
              <div className="text-slate-500 mb-1">Catatan</div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {viewPayment.notes || '-'}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(editPayment)} onClose={() => setEditPayment(null)} title="Edit Data Pembayaran" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editPayMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <div><strong>{editPayment?.payment_code}</strong> · {editPayment?.nama_santri}</div>
            <div className="font-mono-num mt-0.5">Nominal: {formatRupiah(editPayment?.amount)}</div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Tanggal Pembayaran</label>
            <input type="date" required value={editPayForm.payment_date} onChange={(e) => setEditPayForm((f) => ({ ...f, payment_date: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Metode Pembayaran</label>
            <select value={editPayForm.payment_method} onChange={(e) => setEditPayForm((f) => ({ ...f, payment_method: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="Tunai">Tunai</option>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="Potong Tabungan">Potong Tabungan</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Catatan</label>
            <input value={editPayForm.notes} onChange={(e) => setEditPayForm((f) => ({ ...f, notes: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditPayment(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={editPayMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletePayment)}
        onClose={() => setDeletePayment(null)}
        onConfirm={() => deletePayment && deletePayMut.mutate(deletePayment.id)}
        loading={deletePayMut.isPending}
        title="Hapus Riwayat Pembayaran"
        description={`Hapus pembayaran ${deletePayment?.payment_code} sebesar ${formatRupiah(deletePayment?.amount)}? Status tagihan ${deletePayment?.bill_code} akan dihitung ulang otomatis.`}
        confirmLabel="Ya, Hapus Pembayaran"
      />
    </div>
  );
}
