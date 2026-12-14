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

// Safe metadata update for savings transaction (keeps ledger amount/type immutable; use Reversal for amount/balance changes)
keuanganRoutes.put('/savings/transactions/:id', requirePermission('keuangan', 'edit'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const id = c.req.param('id');
  const body = await c.req.json<Record<string, any>>();
  const txDate = String(body.transaction_date || '').trim();
  const desc = String(body.description || '').trim();
  if (!txDate || txDate.length < 8) {
    return c.json({ error: 'Tanggal transaksi wajib diisi.' }, 400);
  }

  const existing = await db.prepare('SELECT id FROM savings_transactions WHERE id = ?').bind(id).first();
  if (!existing) return c.json({ error: 'Transaksi tabungan tidak ditemukan.' }, 404);

  await db
    .prepare('UPDATE savings_transactions SET transaction_date = ?, description = ? WHERE id = ?')
    .bind(txDate, desc || null, id)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'UPDATE_SAVINGS_TX_NOTE',
    module: 'keuangan',
    entityType: 'savings_transaction',
    entityId: id,
    details: { transaction_date: txDate, description: desc },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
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

keuanganRoutes.put('/bills/:billId', requirePermission('keuangan', 'edit'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const billId = c.req.param('billId');
  const body = await c.req.json<Record<string, any>>();
  const amount = Number(body.amount);
  const title = String(body.title || '').trim();
  const category = String(body.category || '').trim();
  const dueDate = String(body.due_date || '').trim();
  if (!category || !title || !amount || amount <= 0 || !dueDate) {
    return c.json({ error: 'Data tagihan tidak lengkap atau tidak valid.' }, 400);
  }

  const existing = await db
    .prepare('SELECT id, paid_amount FROM bills WHERE id = ?')
    .bind(billId)
    .first<{ id: string; paid_amount: number }>();
  if (!existing) return c.json({ error: 'Tagihan tidak ditemukan.' }, 404);
  if (amount < existing.paid_amount) {
    return c.json({ error: `Nominal tagihan tidak boleh lebih kecil dari jumlah yang sudah dibayar (${existing.paid_amount}).` }, 400);
  }

  const today = new Date().toISOString().slice(0, 10);
  const newStatus =
    existing.paid_amount >= amount
      ? 'Lunas'
      : existing.paid_amount > 0
      ? 'Dibayar Sebagian'
      : dueDate < today
      ? 'Terlambat'
      : 'Belum Dibayar';

  await db
    .prepare('UPDATE bills SET category = ?, title = ?, amount = ?, due_date = ?, status = ?, updated_at = ? WHERE id = ?')
    .bind(category, title, amount, dueDate, newStatus, new Date().toISOString(), billId)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'UPDATE_BILL',
    module: 'keuangan',
    entityType: 'bill',
    entityId: billId,
    details: { title, amount, dueDate, newStatus },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true, status: newStatus });
});

keuanganRoutes.delete('/bills/:billId', requirePermission('keuangan', 'delete'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const billId = c.req.param('billId');
  const existing = await db
    .prepare('SELECT id, bill_code, paid_amount FROM bills WHERE id = ?')
    .bind(billId)
    .first<{ id: string; bill_code: string; paid_amount: number }>();
  if (!existing) return c.json({ error: 'Tagihan tidak ditemukan.' }, 404);

  const payCount = await db
    .prepare('SELECT COUNT(*) as c FROM bill_payments WHERE bill_id = ?')
    .bind(billId)
    .first<{ c: number }>();
  if (existing.paid_amount > 0 || (payCount?.c ?? 0) > 0) {
    return c.json({ error: 'Tagihan yang sudah memiliki riwayat pembayaran tidak dapat dihapus. Hapus pembayaran terkait terlebih dahulu.' }, 400);
  }

  await db.prepare('DELETE FROM bills WHERE id = ?').bind(billId).run();
  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'DELETE_BILL',
    module: 'keuangan',
    entityType: 'bill',
    entityId: billId,
    details: { bill_code: existing.bill_code },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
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

keuanganRoutes.put('/bills/payments/:paymentId', requirePermission('keuangan', 'edit'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const paymentId = c.req.param('paymentId');
  const body = await c.req.json<Record<string, any>>();
  const payMethod = String(body.payment_method || '').trim();
  const payDate = String(body.payment_date || '').trim();
  const notes = String(body.notes || '').trim();
  if (!payMethod || !payDate) {
    return c.json({ error: 'Metode dan tanggal pembayaran wajib diisi.' }, 400);
  }

  const existing = await db.prepare('SELECT id, payment_code FROM bill_payments WHERE id = ?').bind(paymentId).first<{ id: string; payment_code: string }>();
  if (!existing) return c.json({ error: 'Data pembayaran tidak ditemukan.' }, 404);

  await db
    .prepare('UPDATE bill_payments SET payment_method = ?, payment_date = ?, notes = ? WHERE id = ?')
    .bind(payMethod, payDate, notes || null, paymentId)
    .run();

  await writeAuditLog(db, {
    userId: user.id,
    username: user.username,
    action: 'UPDATE_BILL_PAYMENT',
    module: 'keuangan',
    entityType: 'bill_payment',
    entityId: paymentId,
    details: { payMethod, payDate },
    ipAddress: c.get('ipAddress'),
  });

  return c.json({ ok: true });
});

keuanganRoutes.delete('/bills/payments/:paymentId', requirePermission('keuangan', 'delete'), async (c) => {
  const user = c.get('user');
  const db = c.env.DB;
  const paymentId = c.req.param('paymentId');
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const runDeletePay = async () => {
    const pay = await db
      .prepare('SELECT id, payment_code, bill_id, amount FROM bill_payments WHERE id = ?')
      .bind(paymentId)
      .first<{ id: string; payment_code: string; bill_id: string; amount: number }>();
    if (!pay) throw new Error('NOT_FOUND');

    const bill = await db
      .prepare('SELECT id, amount, paid_amount, due_date FROM bills WHERE id = ?')
      .bind(pay.bill_id)
      .first<{ id: string; amount: number; paid_amount: number; due_date: string }>();
    if (!bill) throw new Error('BILL_NOT_FOUND');

    await db.prepare('DELETE FROM bill_payments WHERE id = ?').bind(paymentId).run();

    const sumRow = await db
      .prepare('SELECT COALESCE(SUM(amount), 0) as total_paid FROM bill_payments WHERE bill_id = ?')
      .bind(bill.id)
      .first<{ total_paid: number }>();
    const newPaid = Math.max(0, Number(sumRow?.total_paid ?? 0));
    const newStatus =
      newPaid >= bill.amount
        ? 'Lunas'
        : newPaid > 0
        ? 'Dibayar Sebagian'
        : bill.due_date < today
        ? 'Terlambat'
        : 'Belum Dibayar';

    await db
      .prepare('UPDATE bills SET paid_amount = ?, status = ?, updated_at = ? WHERE id = ?')
      .bind(newPaid, newStatus, now, bill.id)
      .run();

    return { payment_code: pay.payment_code, bill_id: bill.id, newPaid, newStatus };
  };

  try {
    const res = db.rawRunInTransaction ? await db.rawRunInTransaction(runDeletePay) : await runDeletePay();
    await writeAuditLog(db, {
      userId: user.id,
      username: user.username,
      action: 'DELETE_BILL_PAYMENT',
      module: 'keuangan',
      entityType: 'bill_payment',
      entityId: paymentId,
      details: res,
      ipAddress: c.get('ipAddress'),
    });
    return c.json({ ok: true, ...res });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'NOT_FOUND') return c.json({ error: 'Data pembayaran tidak ditemukan.' }, 404);
    if (msg === 'BILL_NOT_FOUND') return c.json({ error: 'Tagihan terkait tidak ditemukan.' }, 404);
    throw err;
  }
});
