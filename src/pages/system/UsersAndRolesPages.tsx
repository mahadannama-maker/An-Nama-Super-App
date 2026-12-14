import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Link2, Pencil, Plus, Shield, Trash2, Users } from 'lucide-react';
import { apiFetch } from '../../services/api.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useToast } from '../../components/ui/ToastProvider.tsx';
import { DataTable } from '../../components/ui/DataTable.tsx';
import { Modal } from '../../components/ui/Modal.tsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.tsx';
import { ActionButtons } from '../../components/ui/ActionButtons.tsx';
import { StudentAutocomplete } from '../../components/ui/StudentAutocomplete.tsx';

interface UserRow {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  role_id: string;
  role_code: string;
  role_name: string;
  is_active: number;
  student_id: string | null;
  id_santri: string | null;
  nama_santri?: string | null;
  last_login_at: string | null;
  created_at?: string | null;
}

interface RoleRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_system: number;
}

export function UsersPage() {
  const { user: currentUser, hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [viewUser, setViewUser] = useState<UserRow | null>(null);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [resetTarget, setResetTarget] = useState<UserRow | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkPass, setBulkPass] = useState('SantriAnnama#2026');

  const { data: usersData, isLoading } = useQuery({
    queryKey: ['system-users'],
    queryFn: () => apiFetch<{ users: UserRow[] }>('/users'),
  });
  const { data: rolesData } = useQuery({
    queryKey: ['system-roles'],
    queryFn: () => apiFetch<{ roles: RoleRow[] }>('/users/roles/all'),
  });

  const [form, setForm] = useState({
    username: '',
    password: '',
    full_name: '',
    email: '',
    phone: '',
    role_id: '',
    student_id: '',
    is_active: true,
  });

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/users', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          role_id: form.role_id || rolesData?.roles?.[0]?.id,
          student_id: form.student_id || null,
        }),
      }),
    onSuccess: () => {
      toast('Akun pengguna berhasil dibuat.', 'success');
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system-users'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat akun', 'error'),
  });

  const editMut = useMutation({
    mutationFn: () =>
      apiFetch(`/users/${editUser!.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          username: form.username,
          full_name: form.full_name,
          email: form.email,
          phone: form.phone,
          role_id: form.role_id,
          is_active: form.is_active,
          student_id: form.student_id || null,
        }),
      }),
    onSuccess: () => {
      toast('Akun diperbarui (ID Santri tidak berubah).', 'success');
      setEditUser(null);
      queryClient.invalidateQueries({ queryKey: ['system-users'] });
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui akun', 'error'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Akun pengguna berhasil dihapus.', 'success');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['system-users'] });
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus akun', 'error'),
  });

  const resetMut = useMutation({
    mutationFn: () =>
      apiFetch(`/users/${resetTarget!.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPassword }),
      }),
    onSuccess: () => {
      toast('Password akun berhasil direset.', 'success');
      setResetTarget(null);
      setResetPassword('');
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal mereset password', 'error'),
  });

  const bulkMut = useMutation({
    mutationFn: () =>
      apiFetch<{ created: number }>('/users/bulk-student-accounts', {
        method: 'POST',
        body: JSON.stringify({ defaultPassword: bulkPass }),
      }),
    onSuccess: (res) => {
      toast(`${res.created} akun santri berhasil dibuat secara massal.`, 'success');
      setBulkOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system-users'] });
      queryClient.invalidateQueries({ queryKey: ['students-list'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat akun massal', 'error'),
  });

  const canCreate = hasPermission('users', 'create');
  const canEdit = hasPermission('users', 'edit');
  const canDelete = hasPermission('users', 'delete');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen User &amp; Akun Login</h1>
          <p className="text-xs text-slate-500">
            Admin dapat mengubah username login kapan saja tanpa mengubah ID Santri permanen.
          </p>
        </div>
        {canCreate && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setBulkOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-900"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Buat Akun Santri Massal</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setForm({
                  username: '',
                  password: '',
                  full_name: '',
                  email: '',
                  phone: '',
                  role_id: rolesData?.roles?.[0]?.id || '',
                  student_id: '',
                  is_active: true,
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Akun</span>
            </button>
          </div>
        )}
      </div>

      <DataTable
        loading={isLoading}
        data={usersData?.users ?? []}
        searchPlaceholder="Cari username, nama, atau ID Santri..."
        searchFields={(r) => `${r.username} ${r.full_name} ${r.id_santri || ''} ${r.role_name}`}
        columns={[
          { key: 'username', header: 'Username Login', render: (r) => <span className="font-mono-num font-semibold">{r.username}</span> },
          { key: 'name', header: 'Nama Lengkap', render: (r) => r.full_name },
          { key: 'role', header: 'Role', render: (r) => r.role_name },
          {
            key: 'student',
            header: 'ID Santri Terkait',
            render: (r) => <span className="font-mono-num text-xs text-slate-500">{r.id_santri || '-'}</span>,
          },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <span className={`text-xs font-semibold ${r.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                {r.is_active ? 'Aktif' : 'Nonaktif'}
              </span>
            ),
          },
          {
            key: 'act',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewUser(r)}
                onEdit={
                  canEdit
                    ? () => {
                        setEditUser(r);
                        setForm({
                          username: r.username,
                          password: '',
                          full_name: r.full_name,
                          email: r.email || '',
                          phone: r.phone || '',
                          role_id: r.role_id,
                          student_id: r.student_id || '',
                          is_active: Boolean(r.is_active),
                        });
                      }
                    : undefined
                }
                onDelete={canDelete && r.id !== currentUser?.id ? () => setDeleteTarget(r) : undefined}
                extra={
                  canEdit ? (
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(r);
                        setResetPassword('');
                      }}
                      title="Reset Password"
                      className="inline-flex items-center justify-center rounded-md p-1.5 text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-slate-800 transition-colors"
                    >
                      <KeyRound className="h-4 w-4" />
                    </button>
                  ) : null
                }
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewUser)} onClose={() => setViewUser(null)} title="Detail Akun Pengguna" maxWidth="sm">
        {viewUser && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div><span className="text-slate-500 block">Username Login</span><strong className="font-mono-num">{viewUser.username}</strong></div>
              <div><span className="text-slate-500 block">Role</span><strong>{viewUser.role_name}</strong></div>
              <div className="col-span-2"><span className="text-slate-500 block">Nama Lengkap</span><strong className="text-sm">{viewUser.full_name}</strong></div>
              <div><span className="text-slate-500 block">Email</span><strong>{viewUser.email || '-'}</strong></div>
              <div><span className="text-slate-500 block">No. HP</span><strong className="font-mono-num">{viewUser.phone || '-'}</strong></div>
              <div><span className="text-slate-500 block">ID Santri Terkait</span><strong className="font-mono-num">{viewUser.id_santri || '-'}</strong></div>
              <div><span className="text-slate-500 block">Status Akun</span><strong>{viewUser.is_active ? 'Aktif' : 'Nonaktif'}</strong></div>
              <div className="col-span-2">
                <span className="text-slate-500 block">Login Terakhir</span>
                <strong>{viewUser.last_login_at ? new Date(viewUser.last_login_at).toLocaleString('id-ID') : 'Belum pernah login'}</strong>
              </div>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewUser(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={modalOpen || Boolean(editUser)}
        onClose={() => {
          setModalOpen(false);
          setEditUser(null);
        }}
        title={editUser ? 'Edit Akun Pengguna' : 'Tambah Akun Pengguna'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editUser) editMut.mutate();
            else createMut.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Username Login</label>
              <input required value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Role</label>
              <select value={form.role_id} onChange={(e) => setForm((f) => ({ ...f, role_id: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                {(rolesData?.roles ?? []).map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Nama Lengkap</label>
            <input required value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Email (Opsional)</label>
              <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">No. Telepon (Opsional)</label>
              <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>

          {!editUser && (
            <div>
              <label className="block text-xs font-medium mb-1">Password Awal (min. 8 karakter)</label>
              <input required type="password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">Hubungkan ke Profil Santri (Jika Akun Santri)</label>
            <StudentAutocomplete value={form.student_id} onChange={(sid) => setForm((f) => ({ ...f, student_id: sid }))} />
          </div>

          {editUser && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} />
              <span>Akun Aktif (dapat login)</span>
            </label>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => { setModalOpen(false); setEditUser(null); }} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createMut.isPending || editMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(resetTarget)} onClose={() => setResetTarget(null)} title={`Reset Password: ${resetTarget?.username}`} maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            resetMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Password Baru (min. 8 karakter)</label>
            <input required type="password" minLength={8} value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setResetTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={resetMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Reset Password</button>
          </div>
        </form>
      </Modal>

      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title="Buat Akun Santri Secara Massal" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            bulkMut.mutate();
          }}
          className="space-y-4"
        >
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Membuat akun login otomatis bagi santri yang belum memiliki akun (menggunakan NISN atau username unik terpisah dari ID Santri).
          </p>
          <div>
            <label className="block text-xs font-medium mb-1">Password Awal Massal</label>
            <input required minLength={8} value={bulkPass} onChange={(e) => setBulkPass(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setBulkOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={bulkMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Proses Massal</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMut.mutate(deleteTarget.id)}
        loading={deleteMut.isPending}
        title="Hapus Akun Pengguna"
        description={`Yakin ingin menghapus akun "${deleteTarget?.username}" (${deleteTarget?.full_name})? Sesi aktifnya akan dicabut dan tautan ke profil santri akan dilepas tanpa menghapus data santri.`}
      />
    </div>
  );
}

interface ParentRow {
  user_id: string;
  username: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  is_active: number;
  address: string | null;
  occupation: string | null;
}

interface ParentLinkRow {
  id: string;
  parent_user_id: string;
  student_id: string;
  id_santri: string;
  nama_santri: string;
  kelas_nama: string | null;
  halaqah_nama: string | null;
  relationship: string;
  is_primary: number;
}

// MANAJEMEN ORANG TUA MULTI-SANTRI
export function ParentsPage() {
  const { hasPermission } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [linkOpen, setLinkOpen] = useState(false);
  const [selectedParentId, setSelectedParentId] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [relationship, setRelationship] = useState('Ayah');
  const [isPrimary, setIsPrimary] = useState(true);

  const [viewParent, setViewParent] = useState<ParentRow | null>(null);
  const [editParent, setEditParent] = useState<ParentRow | null>(null);
  const [parentForm, setParentForm] = useState({ full_name: '', phone: '', email: '', address: '', occupation: '', is_active: true });
  const [deleteParent, setDeleteParent] = useState<ParentRow | null>(null);

  const [editLink, setEditLink] = useState<ParentLinkRow | null>(null);
  const [linkForm, setLinkForm] = useState({ relationship: 'Ayah', is_primary: true });
  const [unlinkTarget, setUnlinkTarget] = useState<ParentLinkRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['system-parents'],
    queryFn: () => apiFetch<{ parents: ParentRow[]; links: ParentLinkRow[] }>('/users/parents'),
  });

  const linkMut = useMutation({
    mutationFn: () =>
      apiFetch('/users/parents/link', {
        method: 'POST',
        body: JSON.stringify({
          parent_user_id: selectedParentId,
          student_id: selectedStudentId,
          relationship,
          is_primary: isPrimary,
        }),
      }),
    onSuccess: () => {
      toast('Santri berhasil dihubungkan ke akun Orang Tua.', 'success');
      setLinkOpen(false);
      queryClient.invalidateQueries({ queryKey: ['system-parents'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghubungkan santri', 'error'),
  });

  const editParentMut = useMutation({
    mutationFn: () =>
      apiFetch(`/users/parents/${editParent!.user_id}`, {
        method: 'PUT',
        body: JSON.stringify(parentForm),
      }),
    onSuccess: () => {
      toast('Profil orang tua diperbarui.', 'success');
      setEditParent(null);
      queryClient.invalidateQueries({ queryKey: ['system-parents'] });
      queryClient.invalidateQueries({ queryKey: ['system-users'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui orang tua', 'error'),
  });

  const deleteParentMut = useMutation({
    mutationFn: (userId: string) => apiFetch(`/users/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Akun orang tua dihapus.', 'success');
      setDeleteParent(null);
      queryClient.invalidateQueries({ queryKey: ['system-parents'] });
      queryClient.invalidateQueries({ queryKey: ['system-users'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menghapus akun orang tua', 'error'),
  });

  const editLinkMut = useMutation({
    mutationFn: () =>
      apiFetch(`/users/parents/link/${editLink!.id}`, {
        method: 'PUT',
        body: JSON.stringify(linkForm),
      }),
    onSuccess: () => {
      toast('Relasi orang tua & santri diperbarui.', 'success');
      setEditLink(null);
      queryClient.invalidateQueries({ queryKey: ['system-parents'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memperbarui relasi', 'error'),
  });

  const unlinkMut = useMutation({
    mutationFn: (linkId: string) => apiFetch(`/users/parents/link/${linkId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Relasi orang tua & santri dihapus.', 'success');
      setUnlinkTarget(null);
      queryClient.invalidateQueries({ queryKey: ['system-parents'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal memutus relasi', 'error'),
  });

  const parents = data?.parents ?? [];
  const links = data?.links ?? [];
  const canEdit = hasPermission('orang_tua', 'edit');
  const canDelete = hasPermission('users', 'delete') || hasPermission('orang_tua', 'delete');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Orang Tua &amp; Relasi Multi-Santri</h1>
          <p className="text-xs text-slate-500">
            Satu akun orang tua dapat dihubungkan dengan beberapa santri sekaligus untuk fitur Pindah Profil Anak tanpa logout.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setSelectedParentId(parents[0]?.user_id || '');
              setSelectedStudentId('');
              setLinkOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Hubungkan Anak ke Orang Tua</span>
          </button>
        )}
      </div>

      <DataTable
        loading={isLoading}
        data={parents}
        searchPlaceholder="Cari nama atau username orang tua..."
        searchFields={(r) => `${r.full_name} ${r.username}`}
        columns={[
          {
            key: 'parent',
            header: 'Akun Orang Tua / Wali',
            render: (r) => (
              <div>
                <div className="font-semibold text-slate-900 dark:text-white">{r.full_name}</div>
                <div className="text-xs text-slate-500 font-mono-num">Username: {r.username} · {r.phone || '-'}</div>
              </div>
            ),
          },
          {
            key: 'children',
            header: 'Santri Terhubung',
            render: (r) => {
              const myLinks = links.filter((l) => l.parent_user_id === r.user_id);
              if (myLinks.length === 0) return <span className="text-xs text-slate-400">Belum ada anak terhubung</span>;
              return (
                <div className="space-y-1.5">
                  {myLinks.map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700">
                      <div>
                        <span className="font-semibold">{l.nama_santri}</span>{' '}
                        <span className="font-mono-num text-slate-500">({l.id_santri})</span>
                        <div className="text-[11px] text-slate-500">
                          Kelas {l.kelas_nama || '-'} · {l.halaqah_nama || '-'} · {l.relationship} {l.is_primary ? '· Wali Utama' : ''}
                        </div>
                      </div>
                      {canEdit && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditLink(l);
                              setLinkForm({ relationship: l.relationship, is_primary: Boolean(l.is_primary) });
                            }}
                            className="text-[#0D47A1] hover:text-[#0A2647] p-1"
                            title="Edit relasi"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setUnlinkTarget(l)}
                            className="text-red-600 hover:text-red-800 p-1"
                            title="Putus relasi"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            },
          },
          {
            key: 'actions',
            header: 'Aksi',
            align: 'right',
            render: (r) => (
              <ActionButtons
                onView={() => setViewParent(r)}
                onEdit={
                  canEdit
                    ? () => {
                        setEditParent(r);
                        setParentForm({
                          full_name: r.full_name,
                          phone: r.phone || '',
                          email: r.email || '',
                          address: r.address || '',
                          occupation: r.occupation || '',
                          is_active: Boolean(r.is_active),
                        });
                      }
                    : undefined
                }
                onDelete={canDelete ? () => setDeleteParent(r) : undefined}
              />
            ),
          },
        ]}
      />

      <Modal open={Boolean(viewParent)} onClose={() => setViewParent(null)} title="Detail Orang Tua / Wali" maxWidth="sm">
        {viewParent && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
              <div className="col-span-2"><span className="text-slate-500 block">Nama Lengkap</span><strong className="text-sm">{viewParent.full_name}</strong></div>
              <div><span className="text-slate-500 block">Username</span><strong className="font-mono-num">{viewParent.username}</strong></div>
              <div><span className="text-slate-500 block">No. HP / WA</span><strong className="font-mono-num">{viewParent.phone || '-'}</strong></div>
              <div><span className="text-slate-500 block">Email</span><strong>{viewParent.email || '-'}</strong></div>
              <div><span className="text-slate-500 block">Pekerjaan</span><strong>{viewParent.occupation || '-'}</strong></div>
              <div className="col-span-2"><span className="text-slate-500 block">Alamat</span><strong>{viewParent.address || '-'}</strong></div>
            </div>
            <div>
              <div className="font-semibold mb-1.5">Santri Terhubung</div>
              {links.filter((l) => l.parent_user_id === viewParent.user_id).length === 0 ? (
                <p className="text-slate-500">Belum ada anak terhubung.</p>
              ) : (
                <div className="space-y-1.5">
                  {links
                    .filter((l) => l.parent_user_id === viewParent.user_id)
                    .map((l) => (
                      <div key={l.id} className="rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700">
                        <div className="font-semibold">{l.nama_santri} ({l.id_santri})</div>
                        <div className="text-slate-500">{l.relationship} · Kelas {l.kelas_nama || '-'} · {l.halaqah_nama || '-'}</div>
                      </div>
                    ))}
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setViewParent(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs dark:border-slate-700">Tutup</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(editParent)} onClose={() => setEditParent(null)} title={`Edit Profil Orang Tua (${editParent?.username || ''})`} maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editParentMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Nama Lengkap</label>
            <input required value={parentForm.full_name} onChange={(e) => setParentForm((f) => ({ ...f, full_name: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">No. HP / WhatsApp</label>
              <input value={parentForm.phone} onChange={(e) => setParentForm((f) => ({ ...f, phone: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Email</label>
              <input type="email" value={parentForm.email} onChange={(e) => setParentForm((f) => ({ ...f, email: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Pekerjaan</label>
            <input value={parentForm.occupation} onChange={(e) => setParentForm((f) => ({ ...f, occupation: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Alamat</label>
            <textarea rows={2} value={parentForm.address} onChange={(e) => setParentForm((f) => ({ ...f, address: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={parentForm.is_active} onChange={(e) => setParentForm((f) => ({ ...f, is_active: e.target.checked }))} />
            <span>Akun Aktif</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditParent(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={editParentMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editLink)} onClose={() => setEditLink(null)} title={`Edit Relasi: ${editLink?.nama_santri || ''}`} maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            editLinkMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Hubungan</label>
            <select value={linkForm.relationship} onChange={(e) => setLinkForm((f) => ({ ...f, relationship: e.target.value }))} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              <option value="Ayah">Ayah</option>
              <option value="Ibu">Ibu</option>
              <option value="Wali">Wali</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={linkForm.is_primary} onChange={(e) => setLinkForm((f) => ({ ...f, is_primary: e.target.checked }))} />
            <span>Wali Utama</span>
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditLink(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={editLinkMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Relasi</button>
          </div>
        </form>
      </Modal>

      <Modal open={linkOpen} onClose={() => setLinkOpen(false)} title="Hubungkan Santri ke Akun Orang Tua">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!selectedParentId || !selectedStudentId) {
              toast('Pilih akun orang tua dan santri.', 'error');
              return;
            }
            linkMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Akun Orang Tua</label>
            <select value={selectedParentId} onChange={(e) => setSelectedParentId(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
              {parents.map((p) => (
                <option key={p.user_id} value={p.user_id}>{p.full_name} (@{p.username})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Santri</label>
            <StudentAutocomplete value={selectedStudentId} onChange={(sid) => setSelectedStudentId(sid)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Hubungan</label>
              <select value={relationship} onChange={(e) => setRelationship(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="Ayah">Ayah</option>
                <option value="Ibu">Ibu</option>
                <option value="Wali">Wali</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={isPrimary} onChange={(e) => setIsPrimary(e.target.checked)} />
                <span>Wali Utama</span>
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setLinkOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={linkMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Relasi</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteParent)}
        onClose={() => setDeleteParent(null)}
        onConfirm={() => deleteParent && deleteParentMut.mutate(deleteParent.user_id)}
        loading={deleteParentMut.isPending}
        title="Hapus Akun Orang Tua"
        description={`Yakin ingin menghapus akun orang tua "${deleteParent?.full_name}" (@${deleteParent?.username})? Data santri tidak akan ikut terhapus.`}
      />

      <ConfirmDialog
        open={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        onConfirm={() => unlinkTarget && unlinkMut.mutate(unlinkTarget.id)}
        loading={unlinkMut.isPending}
        title="Putus Relasi Orang Tua & Santri"
        description={`Putuskan hubungan wali antara akun orang tua dengan santri ${unlinkTarget?.nama_santri}?`}
      />
    </div>
  );
}

// ROLE & PERMISSION MATRIX PAGE
export function RolesPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [newRoleOpen, setNewRoleOpen] = useState(false);
  const [roleCode, setRoleCode] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');

  const { data } = useQuery({
    queryKey: ['system-roles-full'],
    queryFn: () =>
      apiFetch<{
        roles: RoleRow[];
        permissions: { id: string; module: string; action: string; code: string }[];
        rolePermissions: { role_id: string; permission_id: string }[];
      }>('/users/roles/all'),
  });

  const roles = data?.roles ?? [];
  const permissions = data?.permissions ?? [];
  const activeRoleId = selectedRoleId || roles[0]?.id || '';
  const activeRole = roles.find((r) => r.id === activeRoleId);

  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  React.useEffect(() => {
    if (!data || !activeRoleId) return;
    const set = new Set(
      data.rolePermissions.filter((rp) => rp.role_id === activeRoleId).map((rp) => rp.permission_id)
    );
    setCheckedIds(set);
  }, [data, activeRoleId]);

  const savePermsMut = useMutation({
    mutationFn: () =>
      apiFetch(`/users/roles/${activeRoleId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissionIds: Array.from(checkedIds) }),
      }),
    onSuccess: () => {
      toast('Hak akses role berhasil disimpan.', 'success');
      queryClient.invalidateQueries({ queryKey: ['system-roles-full'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal menyimpan hak akses', 'error'),
  });

  const createRoleMut = useMutation({
    mutationFn: () =>
      apiFetch('/users/roles', {
        method: 'POST',
        body: JSON.stringify({ code: roleCode, name: roleName, description: roleDesc }),
      }),
    onSuccess: () => {
      toast('Role baru ditambahkan.', 'success');
      setNewRoleOpen(false);
      setRoleCode('');
      setRoleName('');
      queryClient.invalidateQueries({ queryKey: ['system-roles-full'] });
    },
    onError: (err) => toast(err instanceof Error ? err.message : 'Gagal membuat role', 'error'),
  });

  const modules = Array.from(new Set(permissions.map((p) => p.module)));
  const actions = ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage_config'];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#0A2647] dark:text-white">Manajemen Role &amp; Permission Granular</h1>
          <p className="text-xs text-slate-500">Seluruh hak akses diverifikasi pada setiap endpoint API di backend.</p>
        </div>
        <button
          type="button"
          onClick={() => setNewRoleOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A2647] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0D47A1]"
        >
          <Shield className="h-3.5 w-3.5" />
          <span>Tambah Role Dinamis</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-3 space-y-1 dark:border-slate-800 dark:bg-slate-900">
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedRoleId(r.id)}
              className={`w-full rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                r.id === activeRoleId
                  ? 'bg-[#0A2647] text-white'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <div className="font-semibold">{r.name}</div>
              <div className={`text-[11px] font-mono-num ${r.id === activeRoleId ? 'text-blue-200' : 'text-slate-500'}`}>
                {r.code}
              </div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3 mb-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-bold text-[#0A2647] dark:text-white">{activeRole?.name}</h2>
              <p className="text-xs text-slate-500">{activeRole?.description}</p>
            </div>
            {activeRole?.code !== 'super_admin' && (
              <button
                type="button"
                onClick={() => savePermsMut.mutate()}
                disabled={savePermsMut.isPending}
                className="rounded-lg bg-[#0D47A1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0A2647]"
              >
                {savePermsMut.isPending ? 'Menyimpan...' : 'Simpan Hak Akses'}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Modul</th>
                  {actions.map((a) => (
                    <th key={a} className="py-2 px-2 text-center capitalize">{a.replace('_', ' ')}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {modules.map((mod) => (
                  <tr key={mod}>
                    <td className="py-2 pr-3 font-medium capitalize">{mod.replace('_', ' ')}</td>
                    {actions.map((act) => {
                      const p = permissions.find((x) => x.module === mod && x.action === act);
                      if (!p) return <td key={act} />;
                      const checked = activeRole?.code === 'super_admin' || checkedIds.has(p.id);
                      return (
                        <td key={act} className="py-2 px-2 text-center">
                          <input
                            type="checkbox"
                            disabled={activeRole?.code === 'super_admin'}
                            checked={checked}
                            onChange={(e) => {
                              const next = new Set(checkedIds);
                              if (e.target.checked) next.add(p.id);
                              else next.delete(p.id);
                              setCheckedIds(next);
                            }}
                            className="h-4 w-4 rounded border-slate-300 text-[#0D47A1]"
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Modal open={newRoleOpen} onClose={() => setNewRoleOpen(false)} title="Tambah Role Baru" maxWidth="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRoleMut.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium mb-1">Kode Role</label>
            <input required value={roleCode} onChange={(e) => setRoleCode(e.target.value)} placeholder="koordinator_tahfizh" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono-num dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Nama Role</label>
            <input required value={roleName} onChange={(e) => setRoleName(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Deskripsi</label>
            <input value={roleDesc} onChange={(e) => setRoleDesc(e.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewRoleOpen(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-xs">Batal</button>
            <button type="submit" disabled={createRoleMut.isPending} className="rounded-lg bg-[#0A2647] px-4 py-2 text-xs font-semibold text-white">Simpan Role</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
