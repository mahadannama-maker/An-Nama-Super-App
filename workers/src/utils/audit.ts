import type { D1LikeDatabase } from '../db/types.ts';
import { generateId } from '../utils/crypto.ts';

export async function writeAuditLog(
  db: D1LikeDatabase,
  params: {
    userId?: string | null;
    username?: string | null;
    action: string;
    module: string;
    entityType?: string;
    entityId?: string;
    details?: unknown;
    ipAddress?: string;
  }
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (id, user_id, username, action, module, entity_type, entity_id, details_json, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        generateId(),
        params.userId ?? null,
        params.username ?? null,
        params.action,
        params.module,
        params.entityType ?? null,
        params.entityId ?? null,
        params.details ? JSON.stringify(params.details) : null,
        params.ipAddress ?? null,
        new Date().toISOString()
      )
      .run();
  } catch (e) {
    console.error('Audit log write failed:', e);
  }
}
