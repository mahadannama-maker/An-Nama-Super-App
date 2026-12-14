import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileSpreadsheet, Plus } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable, type ColumnDef } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { ActionButtons } from '../../components/ui/ActionButtons.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';
import { formatDateId } from '../../utils/format.ts';
import { exportToExcel } from '../../utils/excel.ts';

export type DiniyahModuleType = 'iqro' | 'tilawah' | 'tahsin' | 'arbain' | 'tuhfatul';

const MODULE_META: Record<DiniyahModuleType, { title: string; subtitle: string; endpoint: string }> = {
  iqro: {
    title: 'Buku Iqro',
    subtitle: 'Pencatatan perkembangan jilid, halaman, dan capaian Iqro santri per halaqah.',
    endpoint: '/diniyah/iqro',
  },
  tilawah: {
    title: 'Tilawah Al-Qur\'an',
    subtitle: 'Monitoring bacaan tilawah Al-Qur\'an juz, surah, dan kelancaran tajwid.',
    endpoint: '/diniyah/tilawah',
  },
  tahsin: {
    title: 'Tahsin Al-Qur\'an',
    subtitle: 'Pembinaan makharijul huruf, sifatul huruf, dan ahkamul tajwid santri.',
    endpoint: '/diniyah/tahsin',
  },
  arbain: {
    title: 'Hadits Arba\'in',
    subtitle: 'Pencatatan hafalan 42 Hadits Arba\'in An-Nawawiyah, kelancaran, dan ketepatan lafaz.',
    endpoint: '/diniyah/arbain',
  },
  tuhfatul: {
    title: 'Tuhfatul Athfal',
    subtitle: 'Pencatatan hafalan matan nazham Tuhfatul Athfal berdasarkan bab, bait, lafaz, dan harakat.',
    endpoint: '/diniyah/tuhfatul',
  },
};

const createInitialForm = (): Record<string, string | number> => ({
  student_id: '',
  teacher_id: '',
  assessment_date: new Date().toISOString().slice(0, 10),
  jilid: 1,
  page: 1,
  juz: 1,
  surah_name: '',
  page_or_ayat: '',
  level: 'Tahsin Dasar',
  page_or_section: '',
  achievement: '',
  score: 88,
  hadith_number: 1,
  hadith_title: '',
  memorization_status: 'Lulus',
  fluency: 'Lancar',
  lafaz_accuracy: 90,
  chapter_name: '',
  bait_range: '',
  harakat_accuracy: 90,
  notes: '',
});

export function DiniyahModulePage({ module }: { module: DiniyahModuleType }) {
  const meta = MODULE_META[module];
  const { activeStudentId, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [viewItem, setViewItem] = useState<Record<string, unknown> | null>(null);
  const [editItem, setEditItem] = useState<Record<string, unknown> | null>(null);
  const [deleteItem, setDeleteItem] = useState<Record<string, unknown> | null>(null);
  const [halaqahId, setHalaqahId] = useState('');

  const { data: halaqahData } = useQuery({
    queryKey: ['master-halaqahs'],
    queryFn: () => apiFetch<{ halaqahs: { id: string; name: string }[] }>('/master/halaqahs'),
  });
  const { data: teachersData } = useQuery({
    queryKey: ['master-teachers'],
    queryFn: () => apiFetch<{ teachers: { id: string; full_name: string }[] }>('/master/teachers'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['diniyah-records', module, halaqahId, activeStudentId],
    queryFn: () => {
      const sp = new URLSearchParams();
      if (halaqahId) sp.set('halaqahId', halaqahId);
      if (activeStudentId) sp.set('studentId', activeStudentId);
      return apiFetch<{ records: Record<string, unknown>[] }>(`${meta.endpoint}?${sp.toString()}`);
    },
  });

  const [form, setForm] = useState<Record<string, string | number>>(createInitialForm);

  const openCreate = () => {
    setEditItem(null);
    setForm(createInitialForm());
    setModalOpen(true);
  };

  const openEdit = (r: Record<string, unknown>) => {
    setEditItem(r);
    setForm({
      ...createInitialForm(),
      student_id: String(r.student_id || ''),
      teacher_id: String(r.teacher_id || ''),
      assessment_date: String(r.assessment_date || new Date().toISOString().slice(0, 10)),
      jilid: Number(r.jilid ?? 1),
      page: Number(r.page ?? 1),
      juz: Number(r.juz ?? 1),
      surah_name: String(r.surah_name || ''),
      page_or_ayat: String(r.page_or_ayat || ''),
      level: String(r.level || 'Tahsin Dasar'),
      page_or_section: String(r.page_or_section || ''),
      achievement: String(r.achievement || ''),
      score: Number(r.score ?? 88),
      hadith_number: Number(r.hadith_number ?? 1),
      hadith_title: String(r.hadith_title || ''),
      memorization_status: String(r.memorization_status || 'Lulus'),
      fluency: module === 'tuhfatul' ? Number(r.fluency ?? 90) : String(r.fluency || 'Lancar'),
      lafaz_accuracy: Number(r.lafaz_accuracy ?? 90),
      chapter_name: String(r.chapter_name || ''),
      bait_range: String(r.bait_range || ''),
      harakat_accuracy: Number(r.harakat_accuracy ?? 90),
      notes: String(r.notes || ''),
    });
    setModalOpen(true);
  };

  const saveMut = useMutation({
    mutationFn: () =>
      editItem
        ? apiFetch(`${meta.endpoint}/${String(editItem.id)}`, {
            method: 'PUT',
            body: JSON.stringify({
              ...form,
              teacher_id: form.teacher_id || null,
            }),
          })
        : apiFetch(meta.endpoint, {
            method: 'POST',
            body: JSON.stringify({
              ...form,
              teacher_id: form.teacher_id || teachersData?.teachers?.[0]?.id || null,
            }),
          }),
    onSuccess: () => {
      toast(editItem ? `Data ${meta.title} berhasil diperbarui.` : `Data ${meta.title} berhasil disimpan.`, 'success');
      setModalOpen(false);
      setEditItem(null);
      queryClient.invalidateQueries({ queryKey: ['diniyah-records', module] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan data', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`${meta.endpoint}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast(`Data ${meta.title} dihapus.`, 'success');
      setDeleteItem(null);
      queryClient.invalidateQueries({ queryKey: ['diniyah-records', module] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus data', 'error'),
  });

  const records = data?.records ?? [];
  const canCreate = hasPermission(module, 'create');
  const canEdit = hasPermission(module, 'edit');
  const canDelete = hasPermission(module, 'delete');

  const columns: ColumnDef<Record<string, unknown>>[] = [
    {
      key: 'date',
      header: 'Tanggal',
      render: (r) => <span className="font-mono-num text-xs">{formatDateId(String(r.assessment_date))}</span>,
    },
    {
      key: 'student',
      header: 'Santri & Halaqah',
      render: (r) => (
        <div>
          <div className="font-medium text-slate-900 dark:text-white">{String(r.nama_santri)}</div>
          <div className="text-xs text-slate-500 font-mono-num">
            {String(r.id_santri)} · {String(r.halaqah_nama || '-')}
          </div>
        </div>
      ),
    },
  ];

  if (module === 'iqro') {
    columns.push(
      { key: 'jilid', header: 'Jilid / Hal', render: (r) => `Jilid ${r.jilid} · Hal. ${r.page}` },
      { key: 'ach', header: 'Capaian', render: (r) => String(r.achievement) },
      { key: 'score', header: 'Nilai', align: 'right', render: (r) => Number(r.score) }
    );
  } else if (module === 'tilawah') {
    columns.push(
      { key: 'surah', header: 'Juz & Surah', render: (r) => `Juz ${r.juz} · ${r.surah_name} (${r.page_or_ayat})` },
      { key: 'ach', header: 'Capaian', render: (r) => String(r.achievement) },
      { key: 'score', header: 'Nilai', align: 'right', render: (r) => Number(r.score) }
    );
  } else if (module === 'tahsin') {
    columns.push(
      { key: 'lvl', header: 'Tingkat & Materi', render: (r) => `${r.level} · ${r.page_or_section}` },
      { key: 'ach', header: 'Capaian', render: (r) => String(r.achievement) },
      { key: 'score', header: 'Nilai', align: 'right', render: (r) => Number(r.score) }
    );
  } else if (module === 'arbain') {
    columns.push(
      { key: 'hadith', header: 'Hadits', render: (r) => `Hadits #${r.hadith_number} ${r.hadith_title ? `— ${r.hadith_title}` : ''}` },
      { key: 'status', header: 'Status', render: (r) => String(r.memorization_status) },
      { key: 'acc', header: 'Ketepatan Lafaz', align: 'right', render: (r) => `${r.lafaz_accuracy}%` }
    );
  } else if (module === 'tuhfatul') {
    columns.push(
      { key: 'chap', header: 'Bab & Bait', render: (r) => `${r.chapter_name} (${r.bait_range})` },
      { key: 'lafaz', header: 'Lafaz / Harakat', align: 'right', render: (r) => `${r.lafaz_accuracy} / ${r.harakat_accuracy}` },
      { key: 'flu', header: 'Kelancaran', align: 'right', render: (r) => Number(r.fluency) }
    );
  }

  columns.push({
    key: 'teacher',
    header: 'Pembimbing',
    render: (r) => <span className="text-xs text-slate-600 dark:text-slate-400">{String(r.teacher_name || '-')}</span>,
  });

  columns.push({
    key: 'actions',
    header: 'Aksi',
    align: 'right',
    render: (r) => (
      <ActionButtons
        onView={() => setViewItem(r)}
        onEdit={canEdit ? () => openEdit(r) : undefined}
        onDelete={canDelete ? () => setDeleteItem(r) : undefined}
      />
    ),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">{meta.title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{meta.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={halaqahId}
            onChange={(e) => setHalaqahId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Semua Halaqah</option>
            {(halaqahData?.halaqahs ?? []).map((h) => (
              <option key={h.id} value={h.id}>{h.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              exportToExcel(records, `Laporan_${module}.xlsx`);
              toast('Excel berhasil diekspor.', 'success');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Ekspor Excel</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Catat Progres</span>
            </button>
          )}
        </div>
      </div>

      <DataTable
        loading={isLoading}
        data={records}
        searchPlaceholder="Cari santri atau ID Santri..."
        searchFields={(r) => `${r.nama_santri} ${r.id_santri}`}
        columns={columns}
      />

      <Modal open={Boolean(viewItem)} onClose={() => setViewItem(null)} title={`Detail ${meta.title}`}>
        {viewItem && (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <div className="font-semibold text-[#0A2647] dark:text-white">{String(viewItem.nama_santri)}</div>
              <div className="text-xs text-slate-500 font-mono-num">
                {String(viewItem.id_santri)} · Halaqah {String(viewItem.halaqah_nama || '-')}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-slate-500">Tanggal Penilaian</div>
                <div className="font-mono-num font-semibold text-sm">{formatDateId(String(viewItem.assessment_date))}</div>
              </div>
              <div>
                <div className="text-slate-500">Guru Pembimbing</div>
                <div className="font-medium text-sm">{String(viewItem.teacher_name || '-')}</div>
              </div>
              {module === 'iqro' && (
                <>
                  <div>
                    <div className="text-slate-500">Jilid / Halaman</div>
                    <div className="font-semibold text-sm">Jilid {String(viewItem.jilid)} · Hal. {String(viewItem.page)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Nilai</div>
                    <div className="font-mono-num font-bold text-sm text-[#0D47A1] dark:text-[#F4C542]">{Number(viewItem.score)}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-500">Capaian</div>
                    <div className="font-medium text-sm">{String(viewItem.achievement || '-')}</div>
                  </div>
                </>
              )}
              {module === 'tilawah' && (
                <>
                  <div>
                    <div className="text-slate-500">Juz &amp; Surah</div>
                    <div className="font-semibold text-sm">Juz {String(viewItem.juz)} · {String(viewItem.surah_name)} ({String(viewItem.page_or_ayat)})</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Nilai</div>
                    <div className="font-mono-num font-bold text-sm text-[#0D47A1] dark:text-[#F4C542]">{Number(viewItem.score)}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-500">Capaian</div>
                    <div className="font-medium text-sm">{String(viewItem.achievement || '-')}</div>
                  </div>
                </>
              )}
              {module === 'tahsin' && (
                <>
                  <div>
                    <div className="text-slate-500">Tingkat &amp; Materi</div>
                    <div className="font-semibold text-sm">{String(viewItem.level)} · {String(viewItem.page_or_section)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Nilai</div>
                    <div className="font-mono-num font-bold text-sm text-[#0D47A1] dark:text-[#F4C542]">{Number(viewItem.score)}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-500">Capaian</div>
                    <div className="font-medium text-sm">{String(viewItem.achievement || '-')}</div>
                  </div>
                </>
              )}
              {module === 'arbain' && (
                <>
                  <div className="col-span-2">
                    <div className="text-slate-500">Hadits</div>
                    <div className="font-semibold text-sm">Hadits #{String(viewItem.hadith_number)} {viewItem.hadith_title ? `— ${String(viewItem.hadith_title)}` : ''}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Status &amp; Kelancaran</div>
                    <div className="font-medium text-sm">{String(viewItem.memorization_status)} · {String(viewItem.fluency)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Ketepatan Lafaz</div>
                    <div className="font-mono-num font-bold text-sm text-[#0D47A1] dark:text-[#F4C542]">{String(viewItem.lafaz_accuracy)}%</div>
                  </div>
                </>
              )}
              {module === 'tuhfatul' && (
                <>
                  <div className="col-span-2">
                    <div className="text-slate-500">Bab &amp; Rentang Bait</div>
                    <div className="font-semibold text-sm">{String(viewItem.chapter_name)} ({String(viewItem.bait_range)})</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Lafaz / Harakat</div>
                    <div className="font-mono-num font-semibold text-sm">{String(viewItem.lafaz_accuracy)} / {String(viewItem.harakat_accuracy)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Kelancaran</div>
                    <div className="font-mono-num font-bold text-sm text-[#0D47A1] dark:text-[#F4C542]">{String(viewItem.fluency)}</div>
                  </div>
                </>
              )}
            </div>
            <div>
              <div className="text-xs text-slate-500">Catatan Guru</div>
              <div className="mt-1 rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-700">
                {String(viewItem.notes || '-')}
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewItem(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={`${editItem ? 'Edit' : 'Input'} Progres ${meta.title}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!editItem && !form.student_id) {
              toast('Pilih santri terlebih dahulu.', 'error');
              return;
            }
            saveMut.mutate();
          }}
          className="space-y-4"
        >
          {editItem ? (
            <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800/70">
              <div className="font-semibold text-sm text-[#0A2647] dark:text-white">{String(editItem.nama_santri)}</div>
              <div className="text-slate-500 font-mono-num">{String(editItem.id_santri)} · {String(editItem.halaqah_nama || '-')}</div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-medium mb-1">Santri</label>
              <StudentAutocomplete
                value={String(form.student_id)}
                onChange={(sid) => setForm((f) => ({ ...f, student_id: sid }))}
              />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Tanggal Penilaian</label>
              <input
                type="date"
                required
                value={String(form.assessment_date)}
                onChange={(e) => setForm((f) => ({ ...f, assessment_date: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Guru Pembimbing</label>
              <select
                value={String(form.teacher_id || (!editItem ? teachersData?.teachers?.[0]?.id || '' : ''))}
                onChange={(e) => setForm((f) => ({ ...f, teacher_id: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">-- Pilih Guru --</option>
                {(teachersData?.teachers ?? []).map((t) => (
                  <option key={t.id} value={t.id}>{t.full_name}</option>
                ))}
              </select>
            </div>
          </div>

          {module === 'iqro' && (
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Jilid (1–6)</label>
                <input type="number" min={1} max={6} value={form.jilid} onChange={(e) => setForm((f) => ({ ...f, jilid: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Halaman</label>
                <input type="number" min={1} value={form.page} onChange={(e) => setForm((f) => ({ ...f, page: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nilai</label>
                <input type="number" min={0} max={100} value={form.score} onChange={(e) => setForm((f) => ({ ...f, score: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
            </div>
          )}

          {module === 'tilawah' && (
            <>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Juz</label>
                  <input type="number" min={1} max={30} value={form.juz} onChange={(e) => setForm((f) => ({ ...f, juz: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Nama Surah</label>
                  <input required value={String(form.surah_name)} onChange={(e) => setForm((f) => ({ ...f, surah_name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Halaman / Ayat</label>
                  <input required value={String(form.page_or_ayat)} onChange={(e) => setForm((f) => ({ ...f, page_or_ayat: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nilai</label>
                <input type="number" min={0} max={100} value={form.score} onChange={(e) => setForm((f) => ({ ...f, score: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
            </>
          )}

          {module === 'tahsin' && (
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Tingkat</label>
                <input required value={String(form.level)} onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Materi / Bagian</label>
                <input required value={String(form.page_or_section)} onChange={(e) => setForm((f) => ({ ...f, page_or_section: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Nilai</label>
                <input type="number" min={0} max={100} value={form.score} onChange={(e) => setForm((f) => ({ ...f, score: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
              </div>
            </div>
          )}

          {(module === 'iqro' || module === 'tilawah' || module === 'tahsin') && (
            <div>
              <label className="block text-xs font-medium mb-1">Capaian</label>
              <input
                required
                value={String(form.achievement)}
                onChange={(e) => setForm((f) => ({ ...f, achievement: e.target.value }))}
                placeholder="Contoh: Bacaan tartil dan ghunnah tepat"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          )}

          {module === 'arbain' && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Nomor Hadits (1–42)</label>
                  <input type="number" min={1} max={42} value={form.hadith_number} onChange={(e) => setForm((f) => ({ ...f, hadith_number: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Judul Hadits</label>
                  <input value={String(form.hadith_title)} onChange={(e) => setForm((f) => ({ ...f, hadith_title: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Status Hafalan</label>
                  <select value={String(form.memorization_status)} onChange={(e) => setForm((f) => ({ ...f, memorization_status: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                    <option value="Proses">Proses</option>
                    <option value="Lulus">Lulus</option>
                    <option value="Mutqin">Mutqin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kelancaran</label>
                  <input required value={String(form.fluency)} onChange={(e) => setForm((f) => ({ ...f, fluency: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Ketepatan Lafaz (%)</label>
                  <input type="number" min={0} max={100} value={form.lafaz_accuracy} onChange={(e) => setForm((f) => ({ ...f, lafaz_accuracy: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
            </>
          )}

          {module === 'tuhfatul' && (
            <>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Bab Nazham</label>
                  <input required value={String(form.chapter_name)} onChange={(e) => setForm((f) => ({ ...f, chapter_name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Rentang Bait</label>
                  <input required value={String(form.bait_range)} onChange={(e) => setForm((f) => ({ ...f, bait_range: e.target.value }))} placeholder="Bait 1 - 15" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Ketepatan Lafaz</label>
                  <input type="number" min={0} max={100} value={form.lafaz_accuracy} onChange={(e) => setForm((f) => ({ ...f, lafaz_accuracy: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Kelancaran</label>
                  <input type="number" min={0} max={100} value={form.fluency} onChange={(e) => setForm((f) => ({ ...f, fluency: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Ketepatan Harakat</label>
                  <input type="number" min={0} max={100} value={form.harakat_accuracy} onChange={(e) => setForm((f) => ({ ...f, harakat_accuracy: Number(e.target.value) }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">Catatan Guru</label>
            <textarea
              rows={2}
              value={String(form.notes)}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700">Batal</button>
            <button type="submit" disabled={saveMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0D47A1]">
              {saveMut.isPending ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteItem)}
        onClose={() => setDeleteItem(null)}
        onConfirm={() => deleteItem && deleteMut.mutate(String(deleteItem.id))}
        loading={deleteMut.isPending}
        title={`Hapus Data ${meta.title}`}
        description={`Yakin ingin menghapus catatan ${meta.title} milik ${String(deleteItem?.nama_santri || '')}?`}
        confirmLabel="Ya, Hapus"
      />
    </div>
  );
}
