import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, Check } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import type { StudentRecord } from '../../types/index.ts';

interface StudentAutocompleteProps {
  value: string;
  onChange: (studentId: string, student?: StudentRecord) => void;
  placeholder?: string;
  disabled?: boolean;
}

export function StudentAutocomplete({
  value,
  onChange,
  placeholder = 'Ketik Nama atau ID Santri (contoh: MAN-2026-0001)...',
  disabled = false,
}: StudentAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);

  const { data } = useQuery({
    queryKey: ['students-lookup'],
    queryFn: () => apiFetch<{ students: StudentRecord[] }>('/students?status=aktif'),
  });

  const students = useMemo(() => data?.students ?? [], [data]);
  const selected = useMemo(
    () => students.find((s) => s.student_id === value),
    [students, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students.slice(0, 12);
    return students
      .filter(
        (s) =>
          s.nama_santri.toLowerCase().includes(q) ||
          s.id_santri.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [students, query]);

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          disabled={disabled}
          value={open ? query : selected ? `${selected.id_santri} — ${selected.nama_santri}` : query}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1976D2] focus:outline-none disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
      </div>

      {open && !disabled && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 right-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-500">Santri tidak ditemukan di master data.</div>
            ) : (
              filtered.map((s) => (
                <button
                  key={s.student_id}
                  type="button"
                  onClick={() => {
                    onChange(s.student_id, s);
                    setOpen(false);
                    setQuery('');
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-[#E3F2FD] dark:hover:bg-slate-800"
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{s.nama_santri}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                      {s.id_santri} · Kelas {s.kelas_nama || '-'} · {s.halaqah_nama || 'Tanpa Halaqah'}
                    </div>
                  </div>
                  {s.student_id === value && <Check className="h-4 w-4 text-[#0D47A1]" />}
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
