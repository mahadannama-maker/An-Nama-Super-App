import React, { useState } from 'react';
import { ChevronDown, Check, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from './ui/ToastProvider.tsx';

export function StudentSwitcher() {
  const { user, activeChild, setActiveStudentId } = useAuth();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);

  if (!user || user.roleCode !== 'orang_tua') return null;

  const children = user.linkedChildren;
  if (children.length === 0) {
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
        Belum ada profil santri terhubung
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex items-center gap-2.5 rounded-lg border border-[#BBDEFB] bg-[#E3F2FD]/70 px-3 py-1.5 text-left transition-colors hover:bg-[#E3F2FD] dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 max-w-[260px] sm:max-w-xs"
      >
        <Users className="h-4 w-4 text-[#0D47A1] dark:text-[#F4C542] shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-[#0A2647] dark:text-slate-100">
            {activeChild?.nama_santri} — {activeChild?.kelas_nama || 'Tanpa Kelas'}
          </div>
          <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
            {activeChild?.halaqah_nama || 'Tanpa Halaqah'} · {activeChild?.id_santri}
          </div>
        </div>
        <ChevronDown className="h-3.5 w-3.5 text-slate-500 shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 sm:right-0 sm:left-auto z-50 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Profil Anak Terhubung ({children.length})
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {children.map((child, idx) => {
                const isActive = child.student_id === activeChild?.student_id;
                return (
                  <button
                    key={child.student_id}
                    type="button"
                    onClick={() => {
                      setActiveStudentId(child.student_id);
                      setOpen(false);
                      toast(`Beralih ke profil ${child.nama_santri}`, 'info');
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      isActive
                        ? 'bg-[#E3F2FD] text-[#0A2647] dark:bg-slate-800 dark:text-white'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <span className="text-slate-400 font-mono-num">{idx + 1}.</span>
                        <span className="truncate">{child.nama_santri}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Kelas {child.kelas_nama || '-'} · {child.halaqah_nama || '-'}
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-400">
                        ID: {child.id_santri} · {child.relationship}
                      </div>
                    </div>
                    {isActive && <Check className="h-4 w-4 text-[#0D47A1] dark:text-[#F4C542] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
