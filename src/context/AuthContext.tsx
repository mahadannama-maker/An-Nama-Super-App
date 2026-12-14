import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AppIdentity, AppSettings, AuthUser, LinkedChild } from '../types/index.ts';
import { apiFetch, setApiActiveStudentId } from '../services/api.ts';

interface AuthContextValue {
  loading: boolean;
  needsSetup: boolean;
  user: AuthUser | null;
  settings: AppSettings;
  identity: AppIdentity;
  activeStudentId: string | null;
  activeChild: LinkedChild | null;
  setActiveStudentId: (studentId: string) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  hasPermission: (module: string, action: string) => boolean;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
}

const DEFAULT_IDENTITY: AppIdentity = {
  appName: "AN-NAMA' SUPER APP",
  institutionName: "Ma'had An-Nama'",
  description: "Sistem Informasi Pendidikan dan Manajemen Pesantren Terpadu",
  footerText: "© 2026 Ma'had An-Nama'",
  logoUrl: '/assets/aistudio/Untitled_Design_2ce8126b.png',
};

function normalizeIdentity(raw?: Partial<AppIdentity> | null): AppIdentity {
  const merged = { ...DEFAULT_IDENTITY, ...(raw || {}) };
  if (!merged.logoUrl || merged.logoUrl.includes('annama_crest_logo_')) {
    merged.logoUrl = DEFAULT_IDENTITY.logoUrl;
  }
  return merged;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [settings, setSettings] = useState<AppSettings>({});
  const [identity, setIdentity] = useState<AppIdentity>(DEFAULT_IDENTITY);
  const [activeStudentId, setActiveStudentIdState] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
  });

  const applyTheme = useCallback((next: 'light' | 'dark') => {
    setTheme(next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, applyTheme]);

  const setActiveStudentId = useCallback(
    (studentId: string) => {
      setActiveStudentIdState(studentId);
      setApiActiveStudentId(studentId);
      queryClient.invalidateQueries();
    },
    [queryClient]
  );

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const status = await apiFetch<{ needsSetup: boolean; identity?: AppIdentity }>('/auth/setup-status');
      setNeedsSetup(status.needsSetup);
      if (status.identity) {
        setIdentity(normalizeIdentity(status.identity));
      }
      if (status.needsSetup) {
        setUser(null);
        setActiveStudentIdState(null);
        setApiActiveStudentId(null);
        return;
      }

      try {
        const me = await apiFetch<{ user: AuthUser; settings: AppSettings }>('/auth/me');
        setUser(me.user);
        setSettings(me.settings || {});
        if (me.settings?.identity) {
          setIdentity(normalizeIdentity(me.settings.identity));
        }
        if (me.user.roleCode === 'orang_tua') {
          const currentValid = me.user.linkedChildren.some((c) => c.student_id === activeStudentId);
          const nextId = currentValid
            ? activeStudentId!
            : me.user.linkedChildren[0]?.student_id ?? null;
          setActiveStudentIdState(nextId);
          setApiActiveStudentId(nextId);
        } else if (me.user.roleCode === 'santri') {
          setActiveStudentIdState(me.user.studentId);
          setApiActiveStudentId(me.user.studentId);
        } else {
          setActiveStudentIdState(null);
          setApiActiveStudentId(null);
        }
      } catch {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [activeStudentId]);

  useEffect(() => {
    refreshAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasPermission = useCallback(
    (module: string, action: string) => {
      if (!user) return false;
      if (user.roleCode === 'super_admin') return true;
      return user.permissions.includes(`${module}:${action}`);
    },
    [user]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setActiveStudentIdState(null);
    setApiActiveStudentId(null);
    queryClient.clear();
  }, [queryClient]);

  const activeChild =
    user?.roleCode === 'orang_tua'
      ? user.linkedChildren.find((c) => c.student_id === activeStudentId) ?? user.linkedChildren[0] ?? null
      : null;

  return (
    <AuthContext.Provider
      value={{
        loading,
        needsSetup,
        user,
        settings,
        identity,
        activeStudentId,
        activeChild,
        setActiveStudentId,
        theme,
        toggleTheme,
        hasPermission,
        refreshAuth,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
