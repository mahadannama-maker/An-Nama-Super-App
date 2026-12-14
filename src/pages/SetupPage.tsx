import React, { useState } from 'react';
import { ShieldCheck, CheckCircle2, Copy } from 'lucide-react';
import { apiFetch } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../components/ui/ToastProvider.tsx';

interface SampleSummary {
  studentsCount: number;
  parentDemoCredentials: { username: string; password: string; children: string[] };
  studentDemoCredentials: { username: string; idSantri: string; password: string };
}

export function SetupPage() {
  const { refreshAuth, identity } = useAuth();
  const { toast } = useToast();
  const [institutionName, setInstitutionName] = useState("Ma'had An-Nama'");
  const [appName, setAppName] = useState("AN-NAMA' SUPER APP");
  const [fullName, setFullName] = useState('Administrator Utama');
  const [username, setUsername] = useState('superadmin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [includeSampleData, setIncludeSampleData] = useState(true);
  const [includeLegacyHistory, setIncludeLegacyHistory] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [completedSummary, setCompletedSummary] = useState<SampleSummary | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast('Password minimal 8 karakter.', 'error');
      return;
    }
    if (password !== confirmPassword) {
      toast('Konfirmasi password tidak cocok.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; sampleSummary?: SampleSummary | null }>('/auth/setup', {
        method: 'POST',
        body: JSON.stringify({
          institutionName,
          appName,
          fullName,
          username,
          email,
          password,
          includeSampleData,
          includeLegacyHistory,
        }),
      });
      toast('Inisialisasi sistem berhasil diselesaikan.', 'success');
      if (res.sampleSummary) {
        setCompletedSummary(res.sampleSummary);
      } else {
        await refreshAuth();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menjalankan setup', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (completedSummary) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-4 dark:bg-slate-950">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-7 w-7" />
            <h1 className="text-xl font-bold">Sistem Siap Digunakan</h1>
          </div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Akun Super Admin telah dibuat dan halaman inisialisasi kini terkunci. Catat kredensial data contoh berikut apabila Anda ingin menguji portal Orang Tua Multi-Anak dan Santri:
          </p>
          <div className="mt-5 space-y-3 rounded-xl border border-[#BBDEFB] bg-[#E3F2FD]/50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800">
            <div>
              <div className="font-semibold text-[#0A2647] dark:text-white">Akun Orang Tua (2 Anak Terhubung)</div>
              <div className="mt-1 font-mono-num text-slate-700 dark:text-slate-300">
                Username: <strong>{completedSummary.parentDemoCredentials.username}</strong> · Password:{' '}
                <strong>{completedSummary.parentDemoCredentials.password}</strong>
              </div>
              <div className="text-slate-500 mt-0.5">
                Anak: {completedSummary.parentDemoCredentials.children.join(', ')}
              </div>
            </div>
            <div className="border-t border-blue-200/70 pt-3 dark:border-slate-700">
              <div className="font-semibold text-[#0A2647] dark:text-white">
                Akun Santri (Username terpisah dari ID Santri)
              </div>
              <div className="mt-1 font-mono-num text-slate-700 dark:text-slate-300">
                Username Login: <strong>{completedSummary.studentDemoCredentials.username}</strong> · ID Santri:{' '}
                <strong>{completedSummary.studentDemoCredentials.idSantri}</strong> · Password:{' '}
                <strong>{completedSummary.studentDemoCredentials.password}</strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => refreshAuth()}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#0A2647] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D47A1]"
          >
            <Copy className="h-4 w-4" />
            <span>Lanjut ke Halaman Login</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-[#F8FAFC] dark:bg-slate-950">
      <div className="hidden lg:flex relative flex-col justify-between bg-[#0A2647] p-10 text-white overflow-hidden">
        <img
          src="/src/assets/images/annama_campus_hero_1797221513500.jpg"
          alt="Kampus Ma'had An-Nama'"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="relative z-10 flex items-center gap-3">
          <img
            src={identity.logoUrl || '/src/assets/images/annama_crest_logo_1797221512478.jpg'}
            alt="Logo"
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-xl bg-white p-1 object-cover"
          />
          <div>
            <div className="text-lg font-bold">{identity.appName}</div>
            <div className="text-xs text-[#F4C542]">Inisialisasi Sistem Pertama Kali</div>
          </div>
        </div>
        <div className="relative z-10 max-w-md">
          <h2 className="text-3xl font-bold leading-tight text-balance">
            Bangun Fondasi Digital Pendidikan Pesantren Terpadu
          </h2>
          <p className="mt-3 text-sm text-blue-100/90 leading-relaxed">
            Buat akun Super Admin pertama untuk mengaktifkan seluruh modul Tahfizh, Tahsin, Akademik VII–XII, Perizinan, Keuangan, dan Portal Orang Tua Multi-Santri.
          </p>
        </div>
        <div className="relative z-10 text-xs text-blue-200/80">
          Setup hanya dijalankan satu kali dan terkunci otomatis setelah selesai.
        </div>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex items-center gap-2.5 text-[#0D47A1] dark:text-[#F4C542]">
            <ShieldCheck className="h-6 w-6" />
            <span className="text-xs font-semibold tracking-wide">First-Time Setup</span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-[#0A2647] dark:text-white">
            Konfigurasi Super Admin Pertama
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Tentukan identitas lembaga dan kredensial administrator utama.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Aplikasi
                </label>
                <input
                  required
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lembaga
                </label>
                <input
                  required
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nama Lengkap Super Admin
              </label>
              <input
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Username Login
                </label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="superadmin"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-mono-num focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email (Opsional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@annama.sch.id"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Password (min. 8 karakter)
                </label>
                <input
                  required
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Konfirmasi Password
                </label>
                <input
                  required
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSampleData}
                onChange={(e) => setIncludeSampleData(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D47A1]"
              />
              <span>
                <strong>Sertakan Data Contoh Awal</strong> — Membuat kelas VII–X, 4 halaqah, guru, 4 santri, serta akun orang tua dengan 2 anak terhubung untuk pengujian. (Kosongkan untuk database produksi bersih.)
              </span>
            </label>

            <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeLegacyHistory}
                onChange={(e) => setIncludeLegacyHistory(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0D47A1]"
              />
              <span>
                <strong>Impor Riwayat CSV Ma&apos;had</strong> — Memasukkan 30 santri (SNT-001 s/d SNT-034), 1.132 riwayat setoran tahfizh, dan 160 transaksi uang saku.
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#0A2647] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D47A1] transition-colors disabled:opacity-50"
            >
              {submitting ? 'Menyiapkan Sistem...' : 'Selesaikan Setup & Kunci Inisialisasi'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
