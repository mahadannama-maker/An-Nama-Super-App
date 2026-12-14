import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { apiFetch } from '../services/api.ts';
import { useToast } from '../components/ui/ToastProvider.tsx';
import { Modal } from '../components/ui/Modal.tsx';
import { PWAInstallButton } from '../components/PWAInstallPrompt.tsx';

export function LoginPage() {
  const { identity, refreshAuth } = useAuth();
  const { toast } = useToast();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState<'request' | 'confirm'>('request');
  const [resetUsername, setResetUsername] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPass, setResetNewPass] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password }),
      });
      toast('Login berhasil. Selamat datang.', 'success');
      await refreshAuth();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login gagal', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/auth/forgot-password/request', {
        method: 'POST',
        body: JSON.stringify({ username: resetUsername }),
      });
      toast(res.message, 'info');
      setForgotStep('confirm');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses permintaan', 'error');
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/auth/forgot-password/confirm', {
        method: 'POST',
        body: JSON.stringify({
          username: resetUsername,
          code: resetCode,
          newPassword: resetNewPass,
        }),
      });
      toast('Password berhasil diatur ulang. Silakan login.', 'success');
      setForgotOpen(false);
      setForgotStep('request');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengatur ulang password', 'error');
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F8FAFC] dark:bg-slate-950">
      <div className="hidden lg:flex lg:col-span-7 relative flex-col justify-between bg-[#0A2647] p-12 text-white overflow-hidden">
        <img
          src="/src/assets/images/annama_campus_hero_1797221513500.jpg"
          alt="Ma'had An-Nama'"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0A2647] via-[#0A2647]/60 to-transparent" />

        <div className="relative z-10 flex items-center gap-3.5">
          <img
            src={identity.logoUrl || '/src/assets/images/annama_crest_logo_1797221512478.jpg'}
            alt={identity.institutionName}
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-xl bg-white p-1 object-cover border border-[#C69214]/40"
          />
          <div>
            <div className="text-lg font-bold tracking-tight">{identity.appName}</div>
            <div className="text-xs text-[#F4C542]">{identity.institutionName}</div>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1 className="text-4xl font-bold leading-tight text-balance">
            Sistem Informasi Pendidikan &amp; Manajemen Pesantren Terpadu
          </h1>
          <p className="mt-4 text-sm text-blue-100/90 leading-relaxed">
            Menghubungkan pembinaan Tahfizh Al-Qur&apos;an, Tahsin, Akademik formal VII–XII, perizinan santri, keuangan tabungan &amp; tagihan, serta pemantauan terpadu orang tua wali santri.
          </p>
        </div>

        <div className="relative z-10 text-xs text-blue-200/80">{identity.footerText}</div>
      </div>

      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <img
              src={identity.logoUrl || '/src/assets/images/annama_crest_logo_1797221512478.jpg'}
              alt={identity.institutionName}
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-xl bg-white p-1 border border-slate-200 object-cover"
            />
            <div>
              <div className="text-base font-bold text-[#0A2647] dark:text-white">{identity.appName}</div>
              <div className="text-xs text-[#C69214]">{identity.institutionName}</div>
            </div>
          </div>

          <h2 className="text-2xl font-bold text-[#0A2647] dark:text-white">Masuk ke Sistem</h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Gunakan <strong>Username</strong> akun dan password Anda (bukan ID Santri).
          </p>

          <form onSubmit={handleLogin} className="mt-7 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  required
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username akun"
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-xs font-medium text-[#0D47A1] hover:underline dark:text-blue-400"
                >
                  Lupa password?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-10 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1976D2] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label="Tampilkan atau sembunyikan password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#0A2647] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0D47A1] transition-colors disabled:opacity-50"
            >
              {loading ? 'Memverifikasi...' : 'Masuk'}
            </button>
          </form>

          <div className="mt-5">
            <PWAInstallButton variant="card" />
          </div>
        </div>
      </div>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Pemulihan Password"
        subtitle="Mekanisme reset password terverifikasi melalui administrator pesantren."
        maxWidth="sm"
      >
        {forgotStep === 'request' ? (
          <form onSubmit={handleRequestReset} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Username Akun
              </label>
              <input
                required
                value={resetUsername}
                onChange={(e) => setResetUsername(e.target.value)}
                placeholder="Masukkan username Anda"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#0D47A1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2647]"
            >
              Kirim Permintaan Pemulihan
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <div className="rounded-lg bg-[#E3F2FD] p-3 text-xs text-[#0A2647] dark:bg-slate-800 dark:text-blue-200">
              Hubungi Administrator untuk mendapatkan kode verifikasi 8 karakter yang dikirim ke notifikasi Super Admin.
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kode Verifikasi
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="ABCD1234"
                  className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm font-mono-num uppercase dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Password Baru (min. 8 karakter)
              </label>
              <input
                required
                type="password"
                value={resetNewPass}
                onChange={(e) => setResetNewPass(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-[#0D47A1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0A2647]"
            >
              Simpan Password Baru
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
