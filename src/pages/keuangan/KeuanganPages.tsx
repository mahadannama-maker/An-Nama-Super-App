import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownLeft, ArrowUpRight, FileSpreadsheet, Plus, RotateCcw, Upload } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';
import { formatDateId, formatRupiah } from '../../utils/format.ts';
import { exportToExcel, parseExcelFile } from '../../utils/excel.ts';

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
        accounts: { student_id: string; id_santri: string; nama_santri: string; kelas_nama: string | null; balance: number }[];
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

  const [importing, setImporting] = useState(false);
  const canCreate = hasPermission('keuangan', 'create');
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
  ];

  if (canApprove) {
    txCols.push({
      key: 'act',
      header: 'Reversal',
      align: 'right',
      render: (r) =>
        r.status === 'VALID' && r.type !== 'REVERSAL' ? (
          <button
            type="button"
            onClick={() => setReverseTarget(r)}
            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs hover:bg-slate-50 dark:border-slate-700"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reversal</span>
          </button>
        ) : null,
    });
  }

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
              exportToExcel(accounts, 'Rekap_Saldo_Tabungan.xlsx');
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

export function TagihanPage() {
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<BillRow | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('Tunai');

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
    queryFn: () => apiFetch<{ payments: Record<string, unknown>[] }>(`/keuangan/bills/payments${activeStudentId ? `?studentId=${activeStudentId}` : ''}`),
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

  const canCreate = hasPermission('keuangan', 'create');
  const bills = billsData?.bills ?? [];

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
  ];

  if (canCreate) {
    cols.push({
      key: 'pay',
      header: 'Aksi',
      align: 'right',
      render: (r) =>
        r.status !== 'Lunas' ? (
          <button
            type="button"
            onClick={() => {
              setPayTarget(r);
              setPayAmount(r.remaining_amount);
            }}
            className="rounded-md bg-[#0D47A1] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0A2647]"
          >
            Bayar
          </button>
        ) : null,
    });
  }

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
          data={paymentsData?.payments ?? []}
          columns={[
            { key: 'code', header: 'Kode Bayar', render: (r) => <span className="font-mono-num text-xs">{String(r.payment_code)}</span> },
            { key: 'date', header: 'Tanggal', render: (r) => <span className="font-mono-num text-xs">{formatDateId(String(r.payment_date))}</span> },
            { key: 'student', header: 'Santri', render: (r) => `${r.nama_santri} (${r.id_santri})` },
            { key: 'bill', header: 'Tagihan', render: (r) => `${r.bill_title}` },
            { key: 'method', header: 'Metode', render: (r) => String(r.payment_method) },
            { key: 'amt', header: 'Dibayar', align: 'right', render: (r) => formatRupiah(Number(r.amount)) },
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
    </div>
  );
}
