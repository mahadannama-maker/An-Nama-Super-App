import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider } from './components/ui/ToastProvider.tsx';
import { AppLayout } from './layouts/AppLayout.tsx';
import { OfflineIndicator, PWAFirstVisitPrompt } from './components/PWAInstallPrompt.tsx';
import { SetupPage } from './pages/SetupPage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import {
  TahfizhDashboardPage,
  TahfizhHistoryPage,
  TahfizhInputPage,
  TahfizhLeaderboardPage,
  TahfizhProgressPage,
  TahfizhReportsPage,
  TahfizhSettingsPage,
} from './pages/tahfizh/TahfizhPages.tsx';
import { DiniyahModulePage } from './pages/diniyah/DiniyahModulePage.tsx';
import {
  AcademicDashboardPage,
  GradesPage,
  RaporPage,
  SchedulesPage,
  SubjectsPage,
} from './pages/academic/AcademicPages.tsx';
import { PerizinanPage } from './pages/perizinan/PerizinanPage.tsx';
import { TabunganPage, TagihanPage } from './pages/keuangan/KeuanganPages.tsx';
import { StudentsPage } from './pages/system/StudentsPage.tsx';
import { ParentsPage, RolesPage, UsersPage } from './pages/system/UsersAndRolesPages.tsx';
import { ClassesPage, HalaqahsPage, TeachersPage } from './pages/system/MasterEntitiesPages.tsx';
import {
  AccountSettingsPage,
  AppSettingsPage,
  AuditLogsPage,
  DatabasePage,
} from './pages/system/SettingsAndDatabasePages.tsx';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PermissionGate({
  module,
  action = 'view',
  children,
}: {
  module: string;
  action?: string;
  children: React.ReactNode;
}) {
  const { hasPermission } = useAuth();
  if (!hasPermission(module, action)) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-8 text-center dark:border-red-900 dark:bg-slate-900">
        <h2 className="text-base font-bold text-red-700 dark:text-red-400">Akses Ditolak</h2>
        <p className="mt-1 text-xs text-slate-500">
          Akun Anda tidak memiliki izin untuk membuka halaman ini ({module}:{action}).
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

function AppShell() {
  const { loading, needsSetup, user } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950">
        <div className="text-center space-y-3">
          <div className="mx-auto h-10 w-10 rounded-full border-4 border-[#0A2647] border-t-transparent animate-spin" />
          <p className="text-xs font-medium text-slate-500">Memuat AN-NAMA&apos; SUPER APP...</p>
        </div>
      </div>
    );
  }

  if (needsSetup) {
    return <SetupPage />;
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />

        {/* Tahsin & Hafalan Lainnya */}
        <Route path="/tahsin/iqro" element={<PermissionGate module="iqro"><DiniyahModulePage module="iqro" /></PermissionGate>} />
        <Route path="/tahsin/tilawah" element={<PermissionGate module="tilawah"><DiniyahModulePage module="tilawah" /></PermissionGate>} />
        <Route path="/tahsin" element={<PermissionGate module="tahsin"><DiniyahModulePage module="tahsin" /></PermissionGate>} />
        <Route path="/hafalan/arbain" element={<PermissionGate module="arbain"><DiniyahModulePage module="arbain" /></PermissionGate>} />
        <Route path="/hafalan/tuhfatul" element={<PermissionGate module="tuhfatul"><DiniyahModulePage module="tuhfatul" /></PermissionGate>} />

        {/* Tahfizh */}
        <Route path="/tahfizh" element={<PermissionGate module="tahfizh"><TahfizhDashboardPage /></PermissionGate>} />
        <Route path="/tahfizh/input" element={<PermissionGate module="tahfizh" action="create"><TahfizhInputPage /></PermissionGate>} />
        <Route path="/tahfizh/progress" element={<PermissionGate module="tahfizh"><TahfizhProgressPage /></PermissionGate>} />
        <Route path="/tahfizh/settings" element={<PermissionGate module="tahfizh" action="manage_config"><TahfizhSettingsPage /></PermissionGate>} />
        <Route path="/tahfizh/history" element={<PermissionGate module="tahfizh"><TahfizhHistoryPage /></PermissionGate>} />
        <Route path="/tahfizh/leaderboard" element={<PermissionGate module="tahfizh"><TahfizhLeaderboardPage /></PermissionGate>} />
        <Route path="/tahfizh/reports" element={<PermissionGate module="tahfizh" action="export"><TahfizhReportsPage /></PermissionGate>} />

        {/* Akademik */}
        <Route path="/akademik" element={<PermissionGate module="akademik"><AcademicDashboardPage /></PermissionGate>} />
        <Route path="/akademik/kelas" element={<PermissionGate module="kelas"><ClassesPage /></PermissionGate>} />
        <Route path="/akademik/mapel" element={<PermissionGate module="akademik"><SubjectsPage /></PermissionGate>} />
        <Route path="/akademik/guru" element={<PermissionGate module="guru"><TeachersPage /></PermissionGate>} />
        <Route path="/akademik/jadwal" element={<PermissionGate module="akademik"><SchedulesPage /></PermissionGate>} />
        <Route path="/akademik/nilai" element={<PermissionGate module="akademik"><GradesPage /></PermissionGate>} />
        <Route path="/akademik/rapor" element={<PermissionGate module="akademik"><RaporPage /></PermissionGate>} />

        {/* Perizinan */}
        <Route path="/perizinan" element={<PermissionGate module="perizinan"><PerizinanPage /></PermissionGate>} />
        <Route path="/perizinan/approval" element={<PermissionGate module="perizinan" action="approve"><PerizinanPage approvalMode /></PermissionGate>} />

        {/* Keuangan */}
        <Route path="/keuangan/tabungan" element={<PermissionGate module="keuangan"><TabunganPage /></PermissionGate>} />
        <Route path="/keuangan/tagihan" element={<PermissionGate module="keuangan"><TagihanPage /></PermissionGate>} />
        <Route path="/keuangan/laporan" element={<PermissionGate module="keuangan" action="export"><TagihanPage /></PermissionGate>} />

        {/* Sistem */}
        <Route path="/sistem/santri" element={<PermissionGate module="santri"><StudentsPage /></PermissionGate>} />
        <Route path="/sistem/users" element={<PermissionGate module="users"><UsersPage /></PermissionGate>} />
        <Route path="/sistem/guru" element={<PermissionGate module="guru"><TeachersPage /></PermissionGate>} />
        <Route path="/sistem/orang-tua" element={<PermissionGate module="orang_tua"><ParentsPage /></PermissionGate>} />
        <Route path="/sistem/kelas" element={<PermissionGate module="kelas"><ClassesPage /></PermissionGate>} />
        <Route path="/sistem/halaqah" element={<PermissionGate module="halaqah"><HalaqahsPage /></PermissionGate>} />
        <Route path="/sistem/roles" element={<PermissionGate module="roles"><RolesPage /></PermissionGate>} />
        <Route path="/sistem/settings" element={<PermissionGate module="settings"><AppSettingsPage /></PermissionGate>} />
        <Route path="/sistem/database" element={<PermissionGate module="database"><DatabasePage /></PermissionGate>} />
        <Route path="/sistem/audit" element={<PermissionGate module="audit"><AuditLogsPage /></PermissionGate>} />
        <Route path="/akun" element={<AccountSettingsPage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppShell />
            <PWAFirstVisitPrompt />
            <OfflineIndicator />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
