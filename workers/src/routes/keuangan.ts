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
import { importSavingsRowsFromUpload } from '../services/legacy-import.ts';

export const keuanganRoutes = new Hono<AppEnv>();

keuanganRoutes.use('*', requireAuth);

// 1. TABUNGAN SANTRI
keuanganRoutes.get('/savings/accounts', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['s.deleted_at IS NULL'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('s.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('s.student_id = ?');
    params.push(reqSid);
  }

  const rows = (
    await db
      .prepare(
        `SELECT s.student_id, s.id_santri, s.nama_santri, ac.name as kelas_nama, h.name as halaqah_nama,
                COALESCE(sa.balance, 0) as balance, sa.updated_at
         FROM students s
         LEFT JOIN savings_accounts sa ON sa.student_id = s.student_id
         LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
         LEFT JOIN halaqahs h ON h.id = s.halaqah_id
         WHERE ${conds.join(' AND ')}
         ORDER BY s.nama_santri ASC`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ accounts: rows });
});

keuanganRoutes.get('/savings/transactions', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('st.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('st.student_id = ?');
    params.push(reqSid);
  }

  const rows = (
    await db
      .prepare(
        `SELECT st.*, s.id_santri, s.nama_santri, u.full_name as officer_name
         FROM savings_transactions st
         JOIN students s ON s.student_id = st.student_id
         LEFT JOIN users u ON u.id = st.officer_user_id
         WHERE ${conds.join(' AND ')}
         ORDER BY st.created_at DESC LIMIT 1000`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ transactions: rows });
});

const savingsTxSchema = z.object({
  student_id: z.string().min(1),
  type: z.enum(['SETOR', 'TARIK']),
  amount: z.coerce.number().int().positive().max(1000000000),
  transaction_date: z.string().min(8),
  description: z.string().max(250).optional().nullable(),
});

keuanganRoutes.post('/savings/transactions', requirePermission('keuangan', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const parsed = savingsTxSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Nominal atau data transaksi tidak valid.', details: parsed.error.flatten() }, 400);
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  const runTx = async () => {
    const st = await db
      .prepare('SELECT student_id, id_santri FROM students WHERE student_id = ? AND deleted_at IS NULL')
      .bind(d.student_id)
      .first<{ student_id: string; id_santri: string }>();
    if (!st) throw new Error('NOT_FOUND');

    await db
      .prepare('INSERT OR IGNORE INTO savings_accounts (student_id, balance, updated_at) VALUES (?, 0, ?)')
      .bind(st.student_id, now)
      .run();

    const acc = await db
      .prepare('SELECT balance FROM savings_accounts WHERE student_id = ?')
      .bind(st.student_id)
      .first<{ balance: number }>();

    const currentBalance = Number(acc?.balance ?? 0);
    const nextBalance = d.type === 'SETOR' ? currentBalance + d.amount : currentBalance - d.amount;
    if (nextBalance < 0) {
      throw new Error('INSUFFICIENT_BALANCE');
    }

    const txId = generateId();
    const txCode = `TAB-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;

    await db
      .prepare('UPDATE savings_accounts SET balance = ?, updated_at = ? WHERE student_id = ?')
      .bind(nextBalance, now, st.student_id)
      .run();

    await db
      .prepare(
        `INSERT INTO savings_transactions (id, transaction_code, student_id, transaction_date, type, amount, balance_after, description, officer_user_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'VALID', ?)`
      )
      .bind(
        txId,
        txCode,
        st.student_id,
        d.transaction_date,
        d.type,
        d.amount,
        nextBalance,
        d.description || (d.type === 'SETOR' ? 'Setoran tabungan santri' : 'Penarikan tabungan santri'),
        user.id,
        now
      )
      .run();

    return { txId, txCode, nextBalance };
  };

  try {
    const result = db.rawRunInTransaction ? await db.rawRunInTransaction(runTx) : await runTx();
    await writeAuditLog(db, {
      userId: user.id,
      username: user.username,
      action: `SAVINGS_${d.type}`,
      module: 'keuangan',
      entityType: 'savings_transaction',
      entityId: result.txId,
      details: { student_id: d.student_id, amount: d.amount, balance_after: result.nextBalance },
      ipAddress: c.get('ipAddress'),
    });
    return c.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') return c.json({ error: 'Santri tidak ditemukan.' }, 404);
    if (msg === 'INSUFFICIENT_BALANCE') {
      return c.json({ error: 'Saldo tabungan tidak mencukupi untuk penarikan ini.' }, 400);
    }
    throw err;
  }
});

keuanganRoutes.post('/savings/import', requirePermission('keuangan', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const rows = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) {
    return c.json({ error: 'Tidak ada baris transaksi untuk diimpor.' }, 400);
  }
  if (rows.length > 3000) {
    return c.json({ error: 'Maksimal 3.000 baris per unggahan.' }, 400);
  }

  const summary = await importSavingsRowsFromUpload(db, user.id, rows);
  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'IMPORT_SAVINGS_CSV',
    module: 'keuangan',
    details: summary,
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, ...summary });
});

// Reversal (audit-safe cancellation of a savings transaction, never raw DELETE)
keuanganRoutes.post('/savings/transactions/:id/reverse', requirePermission('keuangan', 'approve'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const txId = c.req.param('id');
  const body = await c.req.json<Record<string, any>>().catch(() => ({} as Record<string, any>));
  const reason = String(body.reason || 'Koreksi / pembatalan transaksi').trim();
  const now = new Date().toISOString();

  const runReverse = async () => {
    const orig = await db
      .prepare('SELECT * FROM savings_transactions WHERE id = ?')
      .bind(txId)
      .first<{
        id: string;
        transaction_code: string;
        student_id: string;
        type: string;
        amount: number;
        status: string;
      }>();
    if (!orig) throw new Error('NOT_FOUND');
    if (orig.status === 'REVERSED' || orig.type === 'REVERSAL') throw new Error('ALREADY_REVERSED');

    const acc = await db
      .prepare('SELECT balance FROM savings_accounts WHERE student_id = ?')
      .bind(orig.student_id)
      .first<{ balance: number }>();
    const current = Number(acc?.balance ?? 0);
    const delta = orig.type === 'SETOR' ? -orig.amount : orig.amount;
    const nextBalance = current + delta;
    if (nextBalance < 0) throw new Error('INSUFFICIENT_FOR_REVERSAL');

    const revId = generateId();
    await db.prepare('UPDATE savings_accounts SET balance = ?, updated_at = ? WHERE student_id = ?').bind(nextBalance, now, orig.student_id).run();
    await db.prepare("UPDATE savings_transactions SET status = 'REVERSED' WHERE id = ?").bind(orig.id).run();
    await db
      .prepare(
        `INSERT INTO savings_transactions (id, transaction_code, student_id, transaction_date, type, amount, balance_after, description, officer_user_id, status, reversed_of_id, created_at)
         VALUES (?, ?, ?, ?, 'REVERSAL', ?, ?, ?, ?, 'VALID', ?, ?)`
      )
      .bind(
        revId,
        `REV-${orig.transaction_code}`,
        orig.student_id,
        now.slice(0, 10),
        orig.amount,
        nextBalance,
        `Reversal ${orig.transaction_code}: ${reason}`,
        user.id,
        orig.id,
        now
      )
      .run();
    return { revId, nextBalance };
  };

  try {
    const res = db.rawRunInTransaction ? await db.rawRunInTransaction(runReverse) : await runReverse();
    await writeAuditLog(db, {
      userId: user.id,
      username: user.username,
      action: 'SAVINGS_REVERSAL',
      module: 'keuangan',
      entityType: 'savings_transaction',
      entityId: txId,
      details: { reason, ...res },
      ipAddress: c.get('ipAddress'),
    });
    return c.json({ ok: true, ...res });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') return c.json({ error: 'Transaksi tidak ditemukan.' }, 404);
    if (msg === 'ALREADY_REVERSED') return c.json({ error: 'Transaksi sudah pernah dibatalkan (reversed).' }, 400);
    if (msg === 'INSUFFICIENT_FOR_REVERSAL') {
      return c.json({ error: 'Saldo saat ini tidak cukup untuk membatalkan setoran tersebut.' }, 400);
    }
    throw err;
  }
});

// 2. TAGIHAN & PEMBAYARAN SANTRI
keuanganRoutes.get('/bills', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const status = c.req.query('status') || '';
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('b.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('b.student_id = ?');
    params.push(reqSid);
  }
  if (status) {
    conds.push('b.status = ?');
    params.push(status);
  }

  const today = new Date().toISOString().slice(0, 10);
  // Auto-mark overdue bills that are past due_date and unpaid
  await db
    .prepare("UPDATE bills SET status = 'Terlambat' WHERE status = 'Belum Dibayar' AND due_date < ?")
    .bind(today)
    .run();

  const bills = (
    await db
      .prepare(
        `SELECT b.*, (b.amount - b.paid_amount) as remaining_amount,
                s.id_santri, s.nama_santri, ac.name as kelas_nama
         FROM bills b
         JOIN students s ON s.student_id = b.student_id
         LEFT JOIN academic_classes ac ON ac.id = s.kelas_id
         WHERE ${conds.join(' AND ')}
         ORDER BY b.due_date DESC, b.created_at DESC`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ bills });
});

keuanganRoutes.post('/bills', requirePermission('keuangan', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const body = await c.req.json<Record<string, any>>();
  const amount = Number(body.amount);
  if (!body.student_id || !body.category || !body.title || !amount || amount <= 0 || !body.due_date) {
    return c.json({ error: 'Data tagihan tidak lengkap atau tidak valid.' }, 400);
  }

  const id = generateId();
  const billCode = `INV-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO bills (id, bill_code, student_id, category, title, amount, paid_amount, due_date, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'Belum Dibayar', ?, ?, ?)`
    )
    .bind(id, billCode, body.student_id, body.category, body.title, amount, body.due_date, user.id, now, now)
    .run();

  return c.json({ ok: true, id, bill_code: billCode });
});

keuanganRoutes.get('/bills/payments', async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const reqSid = c.req.query('studentId') || c.req.header('x-active-student-id');
  const scope = resolveStudentScope(user, reqSid);
  if (!scope.ok) return c.json({ error: scope.error }, 403);

  const conds = ['1=1'];
  const params: unknown[] = [];
  if (scope.restricted && scope.activeStudentId) {
    conds.push('bp.student_id = ?');
    params.push(scope.activeStudentId);
  } else if (reqSid) {
    conds.push('bp.student_id = ?');
    params.push(reqSid);
  }

  const rows = (
    await db
      .prepare(
        `SELECT bp.*, b.bill_code, b.title as bill_title, b.category,
                s.id_santri, s.nama_santri, u.full_name as officer_name
         FROM bill_payments bp
         JOIN bills b ON b.id = bp.bill_id
         JOIN students s ON s.student_id = bp.student_id
         LEFT JOIN users u ON u.id = bp.officer_user_id
         WHERE ${conds.join(' AND ')}
         ORDER BY bp.created_at DESC LIMIT 200`
      )
      .bind(...params)
      .all()
  ).results;

  return c.json({ payments: rows });
});

keuanganRoutes.post('/bills/:billId/pay', requirePermission('keuangan', 'create'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const billId = c.req.param('billId');
  const body = await c.req.json<Record<string, any>>();
  const payAmount = Number(body.amount);
  const method = String(body.payment_method || 'Tunai');
  const payDate = String(body.payment_date || new Date().toISOString().slice(0, 10));
  const notes = String(body.notes || '').trim();

  if (!payAmount || payAmount <= 0) return c.json({ error: 'Nominal pembayaran harus lebih dari 0.' }, 400);

  const now = new Date().toISOString();
  const runPay = async () => {
    const bill = await db
      .prepare('SELECT * FROM bills WHERE id = ?')
      .bind(billId)
      .first<{ id: string; student_id: string; amount: number; paid_amount: number; due_date: string }>();
    if (!bill) throw new Error('NOT_FOUND');

    const remaining = bill.amount - bill.paid_amount;
    if (payAmount > remaining) throw new Error('EXCEEDS_REMAINING');

    const newPaid = bill.paid_amount + payAmount;
    const newStatus = newPaid >= bill.amount ? 'Lunas' : 'Dibayar Sebagian';

    const payId = generateId();
    const payCode = `PAY-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 899)}`;

    await db
      .prepare('UPDATE bills SET paid_amount = ?, status = ?, updated_at = ? WHERE id = ?')
      .bind(newPaid, newStatus, now, bill.id)
      .run();

    await db
      .prepare(
        `INSERT INTO bill_payments (id, payment_code, bill_id, student_id, amount, payment_method, payment_date, notes, officer_user_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(payId, payCode, bill.id, bill.student_id, payAmount, method, payDate, notes || null, user.id, now)
      .run();

    return { payId, payCode, newPaid, newStatus };
  };

  try {
    const res = db.rawRunInTransaction ? await db.rawRunInTransaction(runPay) : await runPay();
    await writeAuditLog(db, {
      userId: user.id,
      username: user.username,
      action: 'PAY_BILL',
      module: 'keuangan',
      entityType: 'bill_payment',
      entityId: res.payId,
      details: { billId, payAmount, ...res },
      ipAddress: c.get('ipAddress'),
    });
    return c.json({ ok: true, ...res });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') return c.json({ error: 'Tagihan tidak ditemukan.' }, 404);
    if (msg === 'EXCEEDS_REMAINING') {
      return c.json({ error: 'Nominal pembayaran melebihi sisa tagihan.' }, 400);
    }
    throw err;
  }
});
