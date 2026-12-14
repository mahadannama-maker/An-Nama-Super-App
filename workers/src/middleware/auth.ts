import type { Context, Next } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppBindings, D1LikeDatabase } from '../db/types.ts';
import { sha256Hex } from '../utils/crypto.ts';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  roleId: string;
  roleCode: string;
  roleName: string;
  permissions: string[];
  studentId: string | null;
  linkedChildren: {
    student_id: string;
    id_santri: string;
    nama_santri: string;
    kelas_id: string | null;
    kelas_nama: string | null;
    halaqah_id: string | null;
    halaqah_nama: string | null;
    relationship: string;
    is_primary: number;
  }[];
  sessionId: string;
}

export type AppEnv = {
  Bindings: AppBindings;
  Variables: {
    user: AuthUser;
    ipAddress: string;
  };
};

export const SESSION_COOKIE_NAME = 'annama_session';

export function getClientIp(c: Context<AppEnv>): string {
  return (
    c.req.header('cf-connecting-ip') ||
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    '127.0.0.1'
  );
}

export function isHttpsRequest(c: Context): boolean {
  const fwdProto = c.req.header('x-forwarded-proto');
  if (fwdProto) return fwdProto.split(',')[0].trim() === 'https';
  try {
    return new URL(c.req.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function csrfGuard(c: Context<AppEnv>, next: Next) {
  const method = c.req.method.toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const xrw = c.req.header('x-requested-with');
    const origin = c.req.header('origin');
    const host = c.req.header('x-forwarded-host') || c.req.header('host');
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return c.json({ error: 'Permintaan lintas origin tidak diizinkan (CSRF check)' }, 403);
        }
      } catch {
        return c.json({ error: 'Origin tidak valid' }, 403);
      }
    } else if (!xrw) {
      // Require either matching Origin/Host or X-Requested-With on state-changing requests
      return c.json({ error: 'Header keamanan tidak lengkap' }, 403);
    }
  }
  await next();
}

export async function loadUserPermissions(
  db: D1LikeDatabase,
  userId: string,
  roleId: string,
  roleCode: string
): Promise<string[]> {
  if (roleCode === 'super_admin') {
    const allPerms = await db.prepare('SELECT code FROM permissions').all<{ code: string }>();
    return allPerms.results.map((p) => p.code);
  }
  const rolePerms = await db
    .prepare(
      `SELECT p.code FROM role_permissions rp
       JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ?`
    )
    .bind(roleId)
    .all<{ code: string }>();
  const set = new Set(rolePerms.results.map((p) => p.code));

  const overrides = await db
    .prepare(
      `SELECT p.code, up.allowed FROM user_permissions up
       JOIN permissions p ON p.id = up.permission_id
       WHERE up.user_id = ?`
    )
    .bind(userId)
    .all<{ code: string; allowed: number }>();

  for (const ov of overrides.results) {
    if (ov.allowed === 1) set.add(ov.code);
    else set.delete(ov.code);
  }
  return Array.from(set);
}

export async function loadLinkedChildren(db: D1LikeDatabase, parentUserId: string) {
  const rows = await db
    .prepare(
      `SELECT s.student_id, s.id_santri, s.nama_santri, s.kelas_id, ac.name as kelas_nama,
              s.halaqah_id, h.name as halaqah_nama, ps.relationship, ps.is_primary
       FROM parent_students ps
       JOIN students s ON s.student_id = ps.student_id
       LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
       LEFT JOIN halaqahs h ON h.id = s.halaqah_id
       WHERE ps.parent_user_id = ? AND ps.verified = 1 AND s.deleted_at IS NULL
       ORDER BY ps.is_primary DESC, s.nama_santri ASC`
    )
    .bind(parentUserId)
    .all<AuthUser['linkedChildren'][number]>();
  return rows.results;
}

export async function requireAuth(c: Context<AppEnv>, next: Next) {
  const db = c.env.DB;
  const rawToken = getCookie(c, SESSION_COOKIE_NAME);
  if (!rawToken) {
    return c.json({ error: 'Sesi tidak ditemukan. Silakan login terlebih dahulu.' }, 401);
  }

  const tokenHash = await sha256Hex(rawToken);
  const now = new Date().toISOString();

  const sessionRow = await db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, u.id, u.username, u.full_name, u.email, u.phone,
              u.role_id, u.is_active, u.deleted_at, r.code as role_code, r.name as role_name
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN roles r ON r.id = u.role_id
       WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ?`
    )
    .bind(tokenHash, now)
    .first<{
      session_id: string;
      expires_at: string;
      id: string;
      username: string;
      full_name: string;
      email: string | null;
      phone: string | null;
      role_id: string;
      is_active: number;
      deleted_at: string | null;
      role_code: string;
      role_name: string;
    }>();

  if (!sessionRow || sessionRow.is_active !== 1 || sessionRow.deleted_at !== null) {
    return c.json({ error: 'Sesi kedaluwarsa atau akun tidak aktif.' }, 401);
  }

  const permissions = await loadUserPermissions(db, sessionRow.id, sessionRow.role_id, sessionRow.role_code);
  const studentRow = await db
    .prepare('SELECT student_id FROM students WHERE user_id = ? AND deleted_at IS NULL')
    .bind(sessionRow.id)
    .first<{ student_id: string }>();

  const linkedChildren =
    sessionRow.role_code === 'orang_tua' ? await loadLinkedChildren(db, sessionRow.id) : [];

  c.set('ipAddress', getClientIp(c));
  c.set('user', {
    id: sessionRow.id,
    username: sessionRow.username,
    fullName: sessionRow.full_name,
    email: sessionRow.email,
    phone: sessionRow.phone,
    roleId: sessionRow.role_id,
    roleCode: sessionRow.role_code,
    roleName: sessionRow.role_name,
    permissions,
    studentId: studentRow?.student_id ?? null,
    linkedChildren,
    sessionId: sessionRow.session_id,
  });

  return next();
}

export function requirePermission(module: string, action: string) {
  return async (c: Context<AppEnv>, next: Next) => {
    const user = c.get('user');
    if (!user) return c.json({ error: 'Unauthorized' }, 401);
    if (user.roleCode === 'super_admin') return next();
    const required = `${module}:${action}`;
    if (!user.permissions.includes(required)) {
      return c.json(
        { error: `Akses ditolak. Memerlukan hak akses ${required}.` },
        403
      );
    }
    return next();
  };
}

/**
 * Enforces strict Parent-Student and Student-Self authorization (IDOR protection).
 * Returns:
 *  - allowedStudentIds: null (unrestricted staff/admin) OR string[] (restricted student_ids)
 *  - activeStudentId: validated single student_id when requested/applicable
 */
export function resolveStudentScope(
  user: AuthUser,
  requestedStudentId?: string | null
): { ok: true; restricted: boolean; allowedIds: string[]; activeStudentId: string | null } | { ok: false; error: string } {
  if (user.roleCode === 'santri') {
    if (!user.studentId) {
      return { ok: false, error: 'Akun santri belum terhubung dengan profil santri.' };
    }
    if (requestedStudentId && requestedStudentId !== user.studentId) {
      return { ok: false, error: 'Akses ditolak: Anda hanya dapat mengakses data profil Anda sendiri.' };
    }
    return {
      ok: true,
      restricted: true,
      allowedIds: [user.studentId],
      activeStudentId: user.studentId,
    };
  }

  if (user.roleCode === 'orang_tua') {
    const allowedIds = user.linkedChildren.map((c) => c.student_id);
    if (allowedIds.length === 0) {
      return { ok: false, error: 'Belum ada santri yang terhubung dan terverifikasi pada akun orang tua ini.' };
    }
    if (requestedStudentId) {
      if (!allowedIds.includes(requestedStudentId)) {
        return { ok: false, error: 'Akses ditolak: Santri tersebut tidak terhubung dengan akun orang tua Anda.' };
      }
      return {
        ok: true,
        restricted: true,
        allowedIds,
        activeStudentId: requestedStudentId,
      };
    }
    return {
      ok: true,
      restricted: true,
      allowedIds,
      activeStudentId: allowedIds[0],
    };
  }

  return {
    ok: true,
    restricted: false,
    allowedIds: [],
    activeStudentId: requestedStudentId ?? null,
  };
}
