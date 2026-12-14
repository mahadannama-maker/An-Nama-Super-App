import React, { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  ScrollText,
  Settings,
  Shield,
  Sun,
  TrendingUp,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { StudentSwitcher } from '../components/StudentSwitcher.tsx';
import { PWAInstallButton } from '../components/PWAInstallPrompt.tsx';
import { apiFetch } from '../services/api.ts';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  module: string;
  action?: string;
  menuKey?: string;
  hideForRoles?: string[];
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Utama',
    items: [
      { label: 'Dashboard Utama', to: '/', icon: LayoutDashboard, module: 'dashboard' },
    ],
  },
  {
    title: 'Pembelajaran Al-Qur\'an',
    items: [
      { label: 'Buku Iqro', to: '/tahsin/iqro', icon: BookOpen, module: 'iqro', menuKey: 'tahsin' },
      { label: 'Tilawah Al-Qur\'an', to: '/tahsin/tilawah', icon: BookMarked, module: 'tilawah', menuKey: 'tahsin' },
      { label: 'Tahsin Al-Qur\'an', to: '/tahsin', icon: GraduationCap, module: 'tahsin', menuKey: 'tahsin' },
      { label: 'Dashboard Tahfizh', to: '/tahfizh', icon: BarChart3, module: 'tahfizh', menuKey: 'tahfizh' },
      { label: 'Input Setoran', to: '/tahfizh/input', icon: PlusCircle, module: 'tahfizh', action: 'create', menuKey: 'tahfizh' },
      { label: 'Progress Santri', to: '/tahfizh/progress', icon: TrendingUp, module: 'tahfizh', menuKey: 'tahfizh' },
      { label: 'Kelola Penilaian', to: '/tahfizh/settings', icon: Settings, module: 'tahfizh', action: 'manage_config', menuKey: 'tahfizh' },
      { label: 'Riwayat Setoran', to: '/tahfizh/history', icon: ScrollText, module: 'tahfizh', menuKey: 'tahfizh' },
      { label: 'Leaderboard', to: '/tahfizh/leaderboard', icon: Award, module: 'tahfizh', menuKey: 'tahfizh' },
      { label: 'Laporan Excel', to: '/tahfizh/reports', icon: FileSpreadsheet, module: 'tahfizh', action: 'export', menuKey: 'tahfizh' },
      { label: 'Hadits Arba\'in', to: '/hafalan/arbain', icon: BookOpen, module: 'arbain', menuKey: 'hafalan_lainnya' },
      { label: 'Tuhfatul Athfal', to: '/hafalan/tuhfatul', icon: BookMarked, module: 'tuhfatul', menuKey: 'hafalan_lainnya' },
    ],
  },
  {
    title: 'Akademik',
    items: [
      { label: 'Dashboard Akademik', to: '/akademik', icon: GraduationCap, module: 'akademik', menuKey: 'akademik' },
      { label: 'Data Kelas', to: '/akademik/kelas', icon: Layers, module: 'kelas', menuKey: 'akademik' },
      { label: 'Mata Pelajaran', to: '/akademik/mapel', icon: BookOpen, module: 'akademik', menuKey: 'akademik' },
      { label: 'Data Guru', to: '/akademik/guru', icon: UserCheck, module: 'guru', menuKey: 'akademik' },
      { label: 'Jadwal Pelajaran', to: '/akademik/jadwal', icon: Calendar, module: 'akademik', menuKey: 'akademik' },
      { label: 'Input & Rekap Nilai', to: '/akademik/nilai', icon: ClipboardCheck, module: 'akademik', menuKey: 'akademik' },
      { label: 'Rapor Akademik', to: '/akademik/rapor', icon: FileText, module: 'akademik', menuKey: 'akademik' },
    ],
  },
  {
    title: 'Administrasi & Layanan',
    items: [
      { label: 'Ajukan & Riwayat Izin', to: '/perizinan', icon: ClipboardCheck, module: 'perizinan', menuKey: 'perizinan' },
      { label: 'Approval Perizinan', to: '/perizinan/approval', icon: UserCheck, module: 'perizinan', action: 'approve', menuKey: 'perizinan' },
      { label: 'Tabungan Santri', to: '/keuangan/tabungan', icon: Wallet, module: 'keuangan', menuKey: 'keuangan' },
      { label: 'Tagihan & Pembayaran', to: '/keuangan/tagihan', icon: FileSpreadsheet, module: 'keuangan', menuKey: 'keuangan' },
      { label: 'Laporan Keuangan', to: '/keuangan/laporan', icon: BarChart3, module: 'keuangan', action: 'export', menuKey: 'keuangan' },
    ],
  },
  {
    title: 'Sistem',
    items: [
      { label: 'Manajemen Santri', to: '/sistem/santri', icon: Users, module: 'santri' },
      { label: 'Manajemen User', to: '/sistem/users', icon: UserCog, module: 'users' },
      { label: 'Manajemen Guru & Staf', to: '/sistem/guru', icon: UserCheck, module: 'guru' },
      { label: 'Manajemen Orang Tua', to: '/sistem/orang-tua', icon: Home, module: 'orang_tua' },
      { label: 'Manajemen Kelas', to: '/sistem/kelas', icon: Layers, module: 'kelas' },
      { label: 'Manajemen Halaqah', to: '/sistem/halaqah', icon: BookOpen, module: 'halaqah' },
      { label: 'Role & Permission', to: '/sistem/roles', icon: Shield, module: 'roles' },
      { label: 'Pengaturan Aplikasi', to: '/sistem/settings', icon: Settings, module: 'settings' },
      { label: 'Database & Backup', to: '/sistem/database', icon: Database, module: 'database' },
      { label: 'Log Aktivitas', to: '/sistem/audit', icon: ScrollText, module: 'audit' },
      { label: 'Pengaturan Akun', to: '/akun', icon: UserCog, module: 'dashboard' },
    ],
  },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, identity, settings, theme, toggleTheme, hasPermission, logout } = useAuth();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ notifications: { id: string; title: string; message: string; is_read: number; created_at: string }[] }>('/system/notifications'),
    enabled: Boolean(user),
  });

  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/system/notifications/read-all', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unreadCount = useMemo(
    () => (notifData?.notifications ?? []).filter((n) => !n.is_read).length,
    [notifData]
  );

  const visibleGroups = useMemo(() => {
    const menusCfg = settings.menus ?? {};
    return NAV_GROUPS.map((g) => ({
      ...g,
      items: g.items.filter((item) => {
        if (item.menuKey && menusCfg[item.menuKey] === false && user?.roleCode !== 'super_admin') {
          return false;
        }
        return hasPermission(item.module, item.action || 'view');
      }),
    })).filter((g) => g.items.length > 0);
  }, [settings.menus, hasPermission, user?.roleCode]);

  const currentBreadcrumb = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const found = g.items.find((i) => i.to === location.pathname);
      if (found) return { group: g.title, label: found.label };
    }
    return { group: 'Beranda', label: 'Dashboard' };
  }, [location.pathname]);

  const renderSidebarBody = (isMobile: boolean) => (
    <div className="flex h-full flex-col bg-[#0A2647] text-slate-100">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5">
        <Link to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-3 min-w-0">
          <img
            src={identity.logoUrl || '/src/assets/images/annama_crest_logo_1797221512478.jpg'}
            alt={identity.institutionName}
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-lg object-cover bg-white shrink-0 border border-[#C69214]/40"
          />
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <div className="truncate text-sm font-bold tracking-tight text-white">{identity.appName}</div>
              <div className="truncate text-[11px] text-[#F4C542]">{identity.institutionName}</div>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
            aria-label={collapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
        {visibleGroups.map((group) => {
          const isGroupClosed = collapsedGroups[group.title];
          return (
            <div key={group.title}>
              {(!collapsed || isMobile) && (
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({ ...prev, [group.title]: !prev[group.title] }))
                  }
                  className="flex w-full items-center justify-between px-2.5 py-1 text-[11px] font-semibold tracking-wide text-blue-200/75 hover:text-white"
                >
                  <span>{group.title}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${isGroupClosed ? '-rotate-90' : ''}`}
                  />
                </button>
              )}
              {(!isGroupClosed || (collapsed && !isMobile)) && (
                <div className="mt-1 space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = location.pathname === item.to;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed && !isMobile ? item.label : undefined}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                          active
                            ? 'bg-[#0D47A1] text-white shadow-sm'
                            : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#F4C542]' : ''}`} />
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        {(!collapsed || isMobile) && user && (
          <div className="mb-2.5 px-2">
            <div className="truncate text-xs font-semibold text-white">{user.fullName}</div>
            <div className="truncate text-[11px] text-blue-200/80">
              {user.roleName} · <span className="font-mono-num">{user.username}</span>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-white hover:bg-red-600/80 hover:border-red-500 transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Keluar</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 border-r border-slate-200 dark:border-slate-800 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarBody(false)}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{renderSidebarBody(true)}</div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6 py-2.5 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                  <span>{currentBreadcrumb.group}</span>
                  <span>/</span>
                  <span className="font-medium text-[#0A2647] dark:text-slate-200 truncate">
                    {currentBreadcrumb.label}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <PWAInstallButton variant="header" />
              <StudentSwitcher />

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Notifikasi"
                  className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#C69214] px-1 text-[10px] font-bold text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                    <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                        <span className="text-xs font-semibold text-[#0A2647] dark:text-white">
                          Notifikasi
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markAllRead.mutate()}
                            className="text-[11px] font-medium text-[#0D47A1] hover:underline dark:text-blue-400"
                          >
                            Tandai semua dibaca
                          </button>
                        )}
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                        {(notifData?.notifications ?? []).length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-500">
                            Belum ada notifikasi.
                          </div>
                        ) : (
                          notifData!.notifications.map((n) => (
                            <div key={n.id} className={`py-2.5 text-xs ${n.is_read ? 'opacity-65' : ''}`}>
                              <div className="font-semibold text-slate-900 dark:text-slate-100">{n.title}</div>
                              <div className="mt-0.5 text-slate-600 dark:text-slate-400 leading-relaxed">
                                {n.message}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Ubah tema terang atau gelap"
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4 text-[#F4C542]" /> : <Moon className="h-4 w-4" />}
              </button>

              <Link
                to="/akun"
                className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <span>{user?.fullName}</span>
              </Link>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>

        <footer className="border-t border-slate-200 px-6 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>{identity.footerText}</span>
          <span>{identity.institutionName}</span>
        </footer>
      </div>
    </div>
  );
}
