import React, { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

const DISMISS_KEY = 'annama_pwa_prompt_dismissed';

function InstallGuideModal({
  open,
  onClose,
  isIOS,
  isAndroid,
}: {
  open: boolean;
  onClose: () => void;
  isIOS: boolean;
  isAndroid: boolean;
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="An-Nama' Apps"
              className="h-12 w-12 rounded-xl border border-slate-200 bg-white p-1 object-contain"
            />
            <div>
              <h3 className="text-base font-bold text-[#0A2647] dark:text-white">
                Pasang An-Nama&apos; Apps
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tambahkan ke layar utama perangkat Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan instalasi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-700 dark:bg-slate-800/70 dark:text-slate-200">
          {isIOS ? (
            <>
              <div className="font-semibold text-[#0A2647] dark:text-[#F4C542]">
                Panduan untuk iPhone / iPad (Safari):
              </div>
              <ol className="space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Ketuk tombol <strong className="inline-flex items-center gap-1"><Share className="h-3.5 w-3.5 inline" /> Bagikan (Share)</strong> pada bilah menu Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
                </li>
                <li>
                  Pastikan nama aplikasi <strong>An-Nama&apos; Apps</strong> lalu ketuk <strong>Tambah</strong>.
                </li>
              </ol>
            </>
          ) : isAndroid ? (
            <>
              <div className="font-semibold text-[#0A2647] dark:text-[#F4C542]">
                Panduan untuk Android (Chrome / Browser):
              </div>
              <ol className="space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Ketuk ikon <strong className="inline-flex items-center gap-0.5"><MoreVertical className="h-3.5 w-3.5 inline" /> Menu (titik tiga)</strong> di pojok kanan atas browser.
                </li>
                <li>
                  Pilih <strong>Tambahkan ke Layar utama</strong> atau <strong>Instal aplikasi</strong>.
                </li>
                <li>
                  Ketuk <strong>Instal</strong> untuk menampilkan ikon <strong>An-Nama&apos; Apps</strong> di layar utama HP Anda.
                </li>
              </ol>
            </>
          ) : (
            <>
              <div className="font-semibold text-[#0A2647] dark:text-[#F4C542]">
                Panduan Instalasi di Browser Desktop:
              </div>
              <ol className="space-y-2 list-decimal list-inside leading-relaxed">
                <li>
                  Klik ikon <strong>Instal (Install An-Nama&apos; Apps)</strong> di sisi kanan kolom alamat browser (Chrome / Edge).
                </li>
                <li>
                  Atau buka menu browser (<strong>⋮</strong>) → <strong>Simpan dan bagikan / Apps</strong> → <strong>Instal halaman ini sebagai aplikasi</strong>.
                </li>
              </ol>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-xl bg-[#0A2647] py-2.5 text-xs font-semibold text-white hover:bg-[#0D47A1] transition-colors"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}

export function PWAFirstVisitPrompt() {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleInstallClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') {
        setGuideOpen(true);
      }
    } else {
      setGuideOpen(true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      {!dismissed && (
        <div className="fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[400px]">
          <div className="rounded-2xl border border-[#BBDEFB] bg-white p-4 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <img
                src="/pwa-192x192.png"
                alt="An-Nama' Apps"
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white p-1 object-contain"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#0A2647] dark:text-white leading-snug">
                    Pasang An-Nama&apos; Apps
                  </h3>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Tutup ajakan instalasi"
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Instal aplikasi ke layar utama perangkat Anda agar akses lebih cepat seperti aplikasi native.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0A2647] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1] transition-colors"
                  >
                    <Download className="h-3.5 w-3.5 text-[#F4C542]" />
                    <span>Instal ke Layar Utama</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Nanti
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
      />
    </>
  );
}

export function PWAInstallButton({ variant = 'header' }: { variant?: 'header' | 'card' }) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'unavailable') setGuideOpen(true);
    } else {
      setGuideOpen(true);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#BBDEFB] bg-[#E3F2FD]/60 px-4 py-2.5 text-xs font-semibold text-[#0A2647] hover:bg-[#E3F2FD] transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-blue-200 dark:hover:bg-slate-700"
        >
          <Smartphone className="h-4 w-4 text-[#0D47A1] dark:text-[#F4C542]" />
          <span>Instal An-Nama&apos; Apps ke Layar Utama</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          title="Instal An-Nama' Apps ke Layar Utama"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#BBDEFB] bg-[#E3F2FD]/70 px-2.5 py-1.5 text-xs font-semibold text-[#0A2647] hover:bg-[#E3F2FD] transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-blue-200"
        >
          <Download className="h-3.5 w-3.5 text-[#0D47A1] dark:text-[#F4C542]" />
          <span className="hidden sm:inline">Instal App</span>
        </button>
      )}

      <InstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        isIOS={isIOS}
        isAndroid={isAndroid}
      />
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg">
      <WifiOff className="h-3.5 w-3.5" />
      <span>Mode Offline — Menampilkan data tersimpan</span>
    </div>
  );
}
