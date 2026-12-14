import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Download, KeyRound, Save, Sparkles, Trash2, Upload } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { ActionButtons } from '../../components/ui/ActionButtons.tsx';
import { formatDateId } from '../../utils/format.ts';
import type { AppSettings } from '../../types/index.ts';

export function AppSettingsPage() {
  const { refreshAuth } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<'identity' | 'security' | 'notifications' | 'menus'>('identity');

  const { data } = useQuery({
    queryKey: ['system-settings'],
    queryFn: () => apiFetch<{ settings: AppSettings }>('/system/settings'),
  });

  const [identity, setIdentity] = useState({
    appName: "AN-NAMA' SUPER APP",
    institutionName: "Ma'had An-Nama'",
    description: '',
    footerText: '',
    logoUrl: '/assets/aistudio/Untitled_Design_2ce8126b.png',
  });
  const [security, setSecurity] = useState({
    sessionDurationHours: 24,
    maxLoginAttempts: 5,
    lockoutMinutes: 15,
    minPasswordLength: 8,
  });
  const [notifications, setNotifications] = useState({
    whatsappEnabled: false,
    whatsappProvider: 'fonnte',
    adminWhatsappNumber: '',
    templateSubmitted: '',
    templateApproved: '',
    templateRejected: '',
  });
  const [menus, setMenus] = useState<Record<string, boolean>>({
    tahsin: true,
    tahfizh: true,
    hafalan_lainnya: true,
    akademik: true,
    perizinan: true,
    keuangan: true,
  });

  React.useEffect(() => {
    if (!data?.settings) return;
    if (data.settings.identity) setIdentity((prev) => ({ ...prev, ...data.settings.identity }));
    if (data.settings.security) setSecurity((prev) => ({ ...prev, ...data.settings.security }));
    if (data.settings.notifications) setNotifications((prev) => ({ ...prev, ...data.settings.notifications }));
    if (data.settings.menus) setMenus((prev) => ({ ...prev, ...data.settings.menus }));
  }, [data]);

  const saveMut = useMutation({
    mutationFn: ({ key, value }: { key: string; value: unknown }) =>
      apiFetch(`/system/settings/${key}`, { method: 'PUT', body: JSON.stringify({ value }) }),
    onSuccess: async () => {
      toast('Pengaturan aplikasi berhasil disimpan.', 'success');
      await refreshAuth();
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan', 'error'),
  });

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Pengaturan Aplikasi</h1>
        <p className="text-xs text-slate-500">
          Seluruh konfigurasi lembaga, keamanan sesi, notifikasi WhatsApp, dan aktivasi modul disimpan di database.
        </p>
      </div>

      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 w-fit">
        {[
          { id: 'identity', label: 'Identitas Aplikasi' },
          { id: 'security', label: 'Akun & Keamanan' },
          { id: 'notifications', label: 'Notifikasi WhatsApp' },
          { id: 'menus', label: 'Aktivasi Modul' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              tab === t.id ? 'bg-white text-[#0A2647] shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        {tab === 'identity' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate({ key: 'identity', value: identity });
            }}
            className="space-y-4"
          >
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Aplikasi</label>
                <input value={identity.appName} onChange={(e) => setIdentity((i) => ({ ...i, appName: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nama Lembaga</label>
                <input value={identity.institutionName} onChange={(e) => setIdentity((i) => ({ ...i, institutionName: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Deskripsi</label>
              <input value={identity.description} onChange={(e) => setIdentity((i) => ({ ...i, description: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Teks Footer</label>
              <input value={identity.footerText} onChange={(e) => setIdentity((i) => ({ ...i, footerText: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <button type="submit" disabled={saveMut.isPending} className="inline-flex items-center gap-2 rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              <Save className="h-3.5 w-3.5" />
              <span>Simpan Identitas</span>
            </button>
          </form>
        )}

        {tab === 'security' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate({ key: 'security', value: security });
            }}
            className="space-y-4"
          >
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Durasi Sesi (Jam)</label>
                <input type="number" min={1} max={168} value={security.sessionDurationHours} onChange={(e) => setSecurity((s) => ({ ...s, sessionDurationHours: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Maks. Percobaan Login Gagal</label>
                <input type="number" min={3} max={20} value={security.maxLoginAttempts} onChange={(e) => setSecurity((s) => ({ ...s, maxLoginAttempts: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Durasi Lockout (Menit)</label>
                <input type="number" min={1} max={120} value={security.lockoutMinutes} onChange={(e) => setSecurity((s) => ({ ...s, lockoutMinutes: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
              </div>
            </div>
            <button type="submit" disabled={saveMut.isPending} className="inline-flex items-center gap-2 rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              <Save className="h-3.5 w-3.5" />
              <span>Simpan Kebijakan Keamanan</span>
            </button>
          </form>
        )}

        {tab === 'notifications' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMut.mutate({ key: 'notifications', value: notifications });
            }}
            className="space-y-4"
          >
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={notifications.whatsappEnabled} onChange={(e) => setNotifications((n) => ({ ...n, whatsappEnabled: e.target.checked }))} />
              <span>Aktifkan Notifikasi WhatsApp Perizinan (memerlukan WHATSAPP_API_URL &amp; TOKEN di server)</span>
            </label>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Provider Gateway</label>
                <select value={notifications.whatsappProvider} onChange={(e) => setNotifications((n) => ({ ...n, whatsappProvider: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                  <option value="fonnte">Fonnte</option>
                  <option value="wablas">Wablas</option>
                  <option value="custom_webhook">Custom Webhook</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nomor WhatsApp Admin Perizinan</label>
                <input value={notifications.adminWhatsappNumber} onChange={(e) => setNotifications((n) => ({ ...n, adminWhatsappNumber: e.target.value }))} placeholder="62812xxxxxxxx" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Template Pengajuan Baru</label>
              <input value={notifications.templateSubmitted} onChange={(e) => setNotifications((n) => ({ ...n, templateSubmitted: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <button type="submit" disabled={saveMut.isPending} className="inline-flex items-center gap-2 rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">
              <Save className="h-3.5 w-3.5" />
              <span>Simpan Konfigurasi Notifikasi</span>
            </button>
          </form>
        )}

        {tab === 'menus' && (
          <div className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                { key: 'tahsin', label: 'Modul Tahsin, Iqro & Tilawah' },
                { key: 'tahfizh', label: 'Modul Tahfizh Al-Qur\'an' },
                { key: 'hafalan_lainnya', label: 'Modul Hadits Arba\'in & Tuhfatul Athfal' },
                { key: 'akademik', label: 'Modul Akademik (VII–XII)' },
                { key: 'perizinan', label: 'Modul Perizinan Santri' },
                { key: 'keuangan', label: 'Modul Tabungan & Tagihan' },
              ].map((m) => (
                <label key={m.key} className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-700">
                  <span className="font-medium">{m.label}</span>
                  <input
                    type="checkbox"
                    checked={menus[m.key] !== false}
                    onChange={(e) => setMenus((prev) => ({ ...prev, [m.key]: e.target.checked }))}
                    className="h-4 w-4"
                  />
                </label>
              ))}
            </div>
            <button
              type="button"
              onClick={() => saveMut.mutate({ key: 'menus', value: menus })}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Simpan Aktivasi Modul</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function DatabasePage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['system-db-info'],
    queryFn: () =>
      apiFetch<{
        status: string;
        engine: string;
        tables: { name: string; count: number }[];
        migrations: { id: number; version: string; name: string; applied_at: string }[];
      }>('/system/database/info'),
  });

  const seedMut = useMutation({
    mutationFn: () => apiFetch('/system/database/seed-sample', { method: 'POST' }),
    onSuccess: () => {
      toast('Data contoh sekolah berhasil dimuat.', 'success');
      queryClient.invalidateQueries();
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memuat data contoh', 'error'),
  });

  const importLegacyMut = useMutation({
    mutationFn: () =>
      apiFetch<{
        ok: boolean;
        summary: {
          studentsCreated: number;
          studentsMatched: number;
          setoranInserted: number;
          setoranSkipped: number;
          savingsInserted: number;
          savingsSkipped: number;
        };
      }>('/system/database/import-legacy-csv', { method: 'POST' }),
    onSuccess: (res) => {
      const s = res.summary;
      toast(
        `Impor CSV selesai: ${s.studentsCreated} santri baru, ${s.setoranInserted} setoran & ${s.savingsInserted} transaksi uang saku masuk (${s.setoranSkipped + s.savingsSkipped} dilewati).`,
        'success'
      );
      queryClient.invalidateQueries();
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal mengimpor riwayat CSV', 'error'),
  });

  const downloadBackup = async () => {
    try {
      const dump = await apiFetch('/system/database/backup');
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `annama_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast('Backup JSON berhasil diunduh.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengunduh backup', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Pengaturan Database &amp; Backup</h1>
          <p className="text-xs text-slate-500">
            Engine: <strong>{data?.engine || 'SQLite / D1'}</strong> · Status: <strong className="text-emerald-700">{data?.status || 'connected'}</strong>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => importLegacyMut.mutate()}
            disabled={importLegacyMut.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{importLegacyMut.isPending ? 'Mengimpor Riwayat...' : 'Impor Riwayat CSV Tahfizh & Uang Saku'}</span>
          </button>
          <button
            type="button"
            onClick={() => seedMut.mutate()}
            disabled={seedMut.isPending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#C69214]" />
            <span>Isi Data Contoh (Jika Kosong)</span>
          </button>
          <button
            type="button"
            onClick={downloadBackup}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh Backup JSON</span>
          </button>
        </div>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {isLoading
          ? Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-16 rounded-lg bg-slate-200 animate-pulse dark:bg-slate-800" />)
          : (data?.tables ?? []).map((t) => (
              <div key={t.name} className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center justify-between dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-2 text-xs font-mono-num">
                  <Database className="h-3.5 w-3.5 text-[#0D47A1]" />
                  <span>{t.name}</span>
                </div>
                <span className="font-mono-num text-sm font-bold text-[#0A2647] dark:text-[#F4C542]">{t.count}</span>
              </div>
            ))}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white mb-3">Riwayat Database Migration</h2>
        <div className="space-y-2 text-xs">
          {(data?.migrations ?? []).map((m) => (
            <div key={m.id} className="flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
              <span className="font-mono-num font-semibold">{m.version}_{m.name}</span>
              <span className="text-slate-500">{formatDateId(m.applied_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AuditLogsPage() {
  const [tab, setTab] = useState<'activity' | 'login'>('activity');
  const [viewLog, setViewLog] = useState<{ kind: 'activity' | 'login'; row: Record<string, unknown> } | null>(null);
  const { data: auditData, isLoading: auditLoading } = useQuery({
    queryKey: ['system-audit-logs'],
    queryFn: () => apiFetch<{ logs: Record<string, unknown>[] }>('/system/audit-logs'),
  });
  const { data: loginData, isLoading: loginLoading } = useQuery({
    queryKey: ['system-login-logs'],
    queryFn: () => apiFetch<{ logs: Record<string, unknown>[] }>('/users/login-logs'),
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Log Aktivitas &amp; Riwayat Login</h1>
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setTab('activity')}
            className={`rounded-md px-3 py-1 text-xs font-medium ${tab === 'activity' ? 'bg-white text-[#0A2647] shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600'}`}
          >
            Audit Aktivitas
          </button>
          <button
            type="button"
            onClick={() => setTab('login')}
            className={`rounded-md px-3 py-1 text-xs font-medium ${tab === 'login' ? 'bg-white text-[#0A2647] shadow-sm dark:bg-slate-900 dark:text-white' : 'text-slate-600'}`}
          >
            Riwayat Login
          </button>
        </div>
      </div>

      {tab === 'activity' ? (
        <DataTable
          loading={auditLoading}
          data={auditData?.logs ?? []}
          searchPlaceholder="Cari username, aksi, atau modul..."
          searchFields={(r) => `${r.username} ${r.action} ${r.module}`}
          columns={[
            { key: 'time', header: 'Waktu', render: (r) => <span className="font-mono-num text-xs">{new Date(String(r.created_at)).toLocaleString('id-ID')}</span> },
            { key: 'user', header: 'Pengguna', render: (r) => <span className="font-mono-num text-xs">{String(r.username || '-')}</span> },
            { key: 'mod', header: 'Modul', render: (r) => String(r.module) },
            { key: 'act', header: 'Aksi', render: (r) => <span className="font-semibold text-xs">{String(r.action)}</span> },
            { key: 'ip', header: 'IP', render: (r) => <span className="font-mono-num text-xs text-slate-500">{String(r.ip_address || '-')}</span> },
            {
              key: 'actions',
              header: 'Aksi',
              align: 'right',
              render: (r) => <ActionButtons viewTitle="Lihat Detail Log" onView={() => setViewLog({ kind: 'activity', row: r })} />,
            },
          ]}
        />
      ) : (
        <DataTable
          loading={loginLoading}
          data={loginData?.logs ?? []}
          searchPlaceholder="Cari username atau status..."
          searchFields={(r) => `${r.username} ${r.reason}`}
          columns={[
            { key: 'time', header: 'Waktu', render: (r) => <span className="font-mono-num text-xs">{new Date(String(r.created_at)).toLocaleString('id-ID')}</span> },
            { key: 'user', header: 'Username', render: (r) => <span className="font-mono-num text-xs font-semibold">{String(r.username)}</span> },
            {
              key: 'ok',
              header: 'Status',
              render: (r) => (
                <span className={`text-xs font-semibold ${r.success ? 'text-emerald-700' : 'text-red-600'}`}>
                  {r.success ? '✓ Berhasil' : '✕ Gagal'}
                </span>
              ),
            },
            { key: 'reason', header: 'Keterangan', render: (r) => String(r.reason || '-') },
            { key: 'ip', header: 'IP Address', render: (r) => <span className="font-mono-num text-xs text-slate-500">{String(r.ip_address || '-')}</span> },
            {
              key: 'actions',
              header: 'Aksi',
              align: 'right',
              render: (r) => <ActionButtons viewTitle="Lihat Detail Login" onView={() => setViewLog({ kind: 'login', row: r })} />,
            },
          ]}
        />
      )}

      <Modal
        open={Boolean(viewLog)}
        onClose={() => setViewLog(null)}
        title={viewLog?.kind === 'activity' ? 'Detail Log Aktivitas' : 'Detail Riwayat Login'}
        maxWidth="md"
      >
        {viewLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div>
                <span className="text-slate-500 block">Waktu</span>
                <strong className="font-mono-num">{new Date(String(viewLog.row.created_at)).toLocaleString('id-ID')}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Username</span>
                <strong className="font-mono-num">{String(viewLog.row.username || '-')}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">IP Address</span>
                <strong className="font-mono-num">{String(viewLog.row.ip_address || '-')}</strong>
              </div>
              {viewLog.kind === 'activity' ? (
                <>
                  <div>
                    <span className="text-slate-500 block">Modul / Aksi</span>
                    <strong>{String(viewLog.row.module)} · {String(viewLog.row.action)}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Tipe Entitas</span>
                    <strong className="font-mono-num">{String(viewLog.row.entity_type || '-')}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500 block">ID Entitas</span>
                    <strong className="font-mono-num break-all">{String(viewLog.row.entity_id || '-')}</strong>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <span className="text-slate-500 block">Status</span>
                    <strong>{viewLog.row.success ? 'Berhasil' : 'Gagal'}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block">Keterangan</span>
                    <strong>{String(viewLog.row.reason || '-')}</strong>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-500 block">User Agent</span>
                    <p className="font-mono-num break-all text-slate-600 dark:text-slate-300">{String(viewLog.row.user_agent || '-')}</p>
                  </div>
                </>
              )}
            </div>
            {viewLog.kind === 'activity' && Boolean(viewLog.row.details_json) && (
              <div>
                <div className="text-slate-500 mb-1">Payload Detail</div>
                <pre className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono-num text-[11px] overflow-x-auto dark:border-slate-700 dark:bg-slate-800">
                  {(() => {
                    try {
                      return JSON.stringify(JSON.parse(String(viewLog.row.details_json)), null, 2);
                    } catch {
                      return String(viewLog.row.details_json);
                    }
                  })()}
                </pre>
              </div>
            )}
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewLog(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AccountSettingsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const { data: sessData } = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: () =>
      apiFetch<{
        sessions: { id: string; ip_address: string; user_agent: string; created_at: string; expires_at: string; revoked_at: string | null }[];
        currentSessionId: string;
      }>('/auth/sessions'),
  });

  const changeMut = useMutation({
    mutationFn: () =>
      apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      }),
    onSuccess: () => {
      toast('Password Anda berhasil diubah.', 'success');
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal mengubah password', 'error'),
  });

  const revokeMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Sesi dicabut.', 'success');
      queryClient.invalidateQueries({ queryKey: ['auth-sessions'] });
    },
  });

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Pengaturan Akun Saya</h1>
        <p className="text-xs text-slate-500">
          Username: <strong className="font-mono-num">{user?.username}</strong> · Role: <strong>{user?.roleName}</strong>
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          changeMut.mutate();
        }}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#0D47A1]" />
          <span>Ganti Password</span>
        </h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Password Saat Ini</label>
            <input required type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Password Baru (min. 8 karakter)</label>
            <input required type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
        </div>
        <button type="submit" disabled={changeMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]">
          Perbarui Password
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-[#0A2647] dark:text-white mb-3">Sesi Login Aktif</h2>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
          {(sessData?.sessions ?? []).map((s) => (
            <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-mono-num font-medium">
                  {s.ip_address} {s.id === sessData?.currentSessionId && <span className="text-emerald-700">(Sesi Ini)</span>}
                </div>
                <div className="truncate text-slate-500 max-w-md">{s.user_agent}</div>
                <div className="text-slate-400">{new Date(s.created_at).toLocaleString('id-ID')}</div>
              </div>
              {!s.revoked_at && s.id !== sessData?.currentSessionId && (
                <button
                  type="button"
                  onClick={() => revokeMut.mutate(s.id)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-red-600 hover:bg-red-50 dark:border-slate-700"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Cabut</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
