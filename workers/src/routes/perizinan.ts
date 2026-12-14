import { Hono } from 'hono';
import { z } from 'zod';
import {
  type AppEnv,
  requireAuth,
  requirePermission,
  resolveStudentScope,
} from '../middleware/auth.ts';
import { generateId } from '../utils/crypto.ts';
import { writeAuditLog } from '../utils/audit.ts';

export const perizinanRoutes = new Hono<AppEnv>();

perizinanRoutes.use('*', requireAuth);

async function dispatchPermissionNotification(
  c: { env: AppEnv['Bindings'] },
  params: { studentId: string; title: string; message: string; targetAdminPhone?: boolean }
) {
  const db = c.env.DB;
  const now = new Date().toISOString();

  // Save in-app notifications for linked parents & student user
  const recipients = (
    await db
      .prepare(
        `SELECT user_id FROM students WHERE student_id = ? AND user_id IS NOT NULL
         UNION
         SELECT parent_user_id as user_id FROM parent_students WHERE student_id = ? AND verified = 1`
      )
      .bind(params.studentId, params.studentId)
      .all<{ user_id: string }>()
  ).results;

  for (const r of recipients) {
    await db
      .prepare(
        `INSERT INTO notifications (id, user_id, student_id, channel, title, message, is_read, delivery_status, created_at)
         VALUES (?, ?, ?, 'in_app', ?, ?, 0, 'sent', ?)`
      )
      .bind(generateId(), r.user_id, params.studentId, params.title, params.message, now)
      .run();
  }

  // Optional configurable WhatsApp webhook dispatch
  const notifRow = await db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'notifications'")
    .first<{ value_json: string }>();
  if (!notifRow) return;
  const cfg = JSON.parse(notifRow.value_json);

  const apiUrl = c.env.WHATSAPP_API_URL || '';
  const apiToken = c.env.WHATSAPP_API_TOKEN || '';
  const targetPhone = params.targetAdminPhone ? cfg.adminWhatsappNumber : null;

  if (cfg.whatsappEnabled && apiUrl && apiToken && targetPhone) {
    try {
      const parsedUrl = new URL(apiUrl);
      if (parsedUrl.protocol === 'https:') {
        await fetch(parsedUrl.toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiToken}`,
          },
          body: JSON.stringify({
            target: targetPhone,
            message: `${params.title}\n${params.message}`,
            provider: cfg.whatsappProvider || 'fonnte',
          }),
        });
      }
    } catch {
      // Do not block core workflow if external WA gateway fails
    }
  }
}

perizinanRoutes.get('/', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const status = c.req.query('status') || '';
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];

  if (scope.restricted && scope.activeStudentId) {
    conds.push('pr.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('pr.student_id = ?');
    params.push(reqSid);
  }
  if (status) {
    conds.push('pr.status = ?');
    params.push(status);
  }

  const rows = (
    await db
      .prepare(
        `SELECT pr.*, s.id_santri, s.nama_santri, ac.name as kelas_nama, h.name as halaqah_nama,
                u_req.full_name as requested_by_name,
                pa.decision, pa.notes as approval_notes, pa.decided_at, u_app.full_name as approver_name
         FROM permission_requests pr
         JOIN students s ON s.student_id = pr.student_id
         LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
         LEFT JOIN halaqahs h ON h.id = s.halaqah_id
         LEFT JOIN users u_req ON u_req.id = pr.requested_by_user_id
         LEFT JOIN permission_approvals pa ON pa.permission_request_id = pr.id
         LEFT JOIN users u_app ON u_app.id = pa.approver_user_id
         WHERE ${conds.join(' AND ')}
         ORDER BY pr.created_at DESC`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ requests: rows });
});

const createPermSchema = z.object({
  student_id: z.string().min(1),
  permission_type: z.string().min(2).max(60),
  start_date: z.string().min(8),
  end_date: z.string().min(8),
  reason: z.string().min(4).max(500),
  attachment_file_id: z.string().optional().nullable(),
});

perizinanRoutes.post('/', requirePermission('perizinan', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const parsed = createPermSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Data pengajuan izin tidak valid', details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;

  // Enforce ownership if parent or student submits
  const scope = resolveStudentScope(user, d.student_id);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const student = await db
    .prepare('SELECT student_id, id_santri, nama_santri FROM students WHERE student_id = ? AND deleted_at IS NULL')
    .bind(d.student_id)
    .first<{ student_id: string; id_santri: string; nama_santri: string }>();
  if (!student) return c.json({ error: 'Santri tidak ditemukan.' }, 404);

  const id = generateId();
  const now = new Date().toISOString();
  await db
    .prepare(
      `INSERT INTO permission_requests (id, student_id, requested_by_user_id, permission_type, start_date, end_date, reason, attachment_file_id, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
    )
    .bind(
      id,
      student.student_id,
      user.id,
      d.permission_type,
      d.start_date,
      d.end_date,
      d.reason.trim(),
      d.attachment_file_id || null,
      now,
      now
    )
    .run();

  await dispatchPermissionNotification(c, {
    studentId: student.student_id,
    title: 'Pengajuan Izin Baru',
    message: `${student.nama_santri} (${student.id_santri}) mengajukan ${d.permission_type} (${d.start_date} s/d ${d.end_date}).`,
    targetAdminPhone: true,
  });

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'CREATE_PERMISSION_REQUEST',
    module: 'perizinan',
    entityType: 'permission_request',
    entityId: id,
    details: { student_id: student.student_id, type: d.permission_type },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, id });
});

const updatePermSchema = z.object({
  permission_type: z.string().min(2).max(60),
  start_date: z.string().min(8),
  end_date: z.string().min(8),
  reason: z.string().min(4).max(500),
  attachment_file_id: z.string().optional().nullable(),
});

perizinanRoutes.put('/:id', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');

  const existing = await db
    .prepare('SELECT * FROM permission_requests WHERE id = ?')
    .bind(id)
    .first<{ id: string; student_id: string; requested_by_user_id: string | null; status: string; attachment_file_id: string | null }>();
  if (!existing) return c.json({ error: 'Pengajuan izin tidak ditemukan.' }, 404);

  const canStaffEdit = user.roleCode === 'super_admin' || user.permissions.includes('perizinan:edit');
  const scope = resolveStudentScope(user, existing.student_id);
  const canOwnerEdit =
    existing.status === 'Pending' &&
    scope.ok &&
    (user.permissions.includes('perizinan:create') || existing.requested_by_user_id === user.id);

  if (!canStaffEdit && !canOwnerEdit) {
    return c.json({ error: 'Anda tidak memiliki izin untuk mengedit pengajuan ini.' }, 403);
  }

  const body = await c.req.json<Record<string, any>>();
  const parsed = updatePermSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Data pengajuan izin tidak valid', details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  await db
    .prepare(
      `UPDATE permission_requests SET permission_type = ?, start_date = ?, end_date = ?, reason = ?, attachment_file_id = ?, updated_at = ?
       WHERE id = ?`
    )
    .bind(
      d.permission_type,
      d.start_date,
      d.end_date,
      d.reason.trim(),
      d.attachment_file_id !== undefined ? d.attachment_file_id || null : existing.attachment_file_id,
      now,
      id
    )
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'UPDATE_PERMISSION_REQUEST',
    module: 'perizinan',
    entityType: 'permission_request',
    entityId: id,
    details: { type: d.permission_type, start_date: d.start_date, end_date: d.end_date },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

perizinanRoutes.delete('/:id', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');

  const existing = await db
    .prepare('SELECT id, student_id, requested_by_user_id, status FROM permission_requests WHERE id = ?')
    .bind(id)
    .first<{ id: string; student_id: string; requested_by_user_id: string | null; status: string }>();
  if (!existing) return c.json({ error: 'Pengajuan izin tidak ditemukan.' }, 404);

  const canStaffDelete = user.roleCode === 'super_admin' || user.permissions.includes('perizinan:delete');
  const scope = resolveStudentScope(user, existing.student_id);
  const canOwnerDelete =
    existing.status === 'Pending' &&
    scope.ok &&
    (user.permissions.includes('perizinan:create') || existing.requested_by_user_id === user.id);

  if (!canStaffDelete && !canOwnerDelete) {
    return c.json({ error: 'Anda tidak memiliki izin untuk menghapus pengajuan ini.' }, 403);
  }

  await db.prepare('DELETE FROM permission_requests WHERE id = ?').bind(id).run();
  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'DELETE_PERMISSION_REQUEST',
    module: 'perizinan',
    entityType: 'permission_request',
    entityId: id,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

perizinanRoutes.post('/:id/decide', requirePermission('perizinan', 'approve'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();
  const decision = body.decision === 'Disetujui' ? 'Disetujui' : body.decision === 'Ditolak' ? 'Ditolak' : null;
  const notes = String(body.notes || '').trim();

  if (!decision) return c.json({ error: 'Keputusan harus Disetujui atau Ditolak.' }, 400);
  if (decision === 'Ditolak' && !notes) {
    return c.json({ error: 'Alasan penolakan wajib diisi.' }, 400);
  }

  const reqRow = await db
    .prepare(
      `SELECT pr.*, s.id_santri, s.nama_santri
       FROM permission_requests pr JOIN students s ON s.student_id = pr.student_id
       WHERE pr.id = ?`
    )
    .bind(id)
    .first<{ id: string; student_id: string; id_santri: string; nama_santri: string; status: string }>();

  if (!reqRow) return c.json({ error: 'Pengajuan izin tidak ditemukan.' }, 404);
  if (reqRow.status !== 'Pending') return c.json({ error: 'Pengajuan izin ini sudah diproses.' }, 400);

  const now = new Date().toISOString();
  await db
    .prepare('UPDATE permission_requests SET status = ?, updated_at = ? WHERE id = ?')
    .bind(decision, now, id)
    .run();

  await db
    .prepare(
      'INSERT INTO permission_approvals (id, permission_request_id, approver_user_id, decision, notes, decided_at) VALUES (?, ?, ?, ?, ?, ?)'
    )
    .bind(generateId(), id, user.id, decision, notes || null, now)
    .run();

  await dispatchPermissionNotification(c, {
    studentId: reqRow.student_id,
    title: `Izin ${decision}`,
    message: `Pengajuan izin ${reqRow.nama_santri} (${reqRow.id_santri}) telah ${decision}.${notes ? ` Catatan: ${notes}` : ''}`,
  });

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: `PERMISSION_${decision.toUpperCase()}`,
    module: 'perizinan',
    entityType: 'permission_request',
    entityId: id,
    details: { notes },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});
