import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { D1LikeDatabase, D1LikePreparedStatement, D1LikeResult, StorageLikeBucket } from './types.ts';

class NodePreparedStatement implements D1LikePreparedStatement {
  private db: DatabaseSync;
  private sql: string;
  private params: unknown[];

  constructor(db: DatabaseSync, sql: string, params: unknown[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }

  bind(...values: unknown[]): D1LikePreparedStatement {
    return new NodePreparedStatement(this.db, this.sql, values);
  }

  private sanitizeParams(): (string | number | bigint | Uint8Array | null)[] {
    return this.params.map((v) => {
      if (v === undefined) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      return v as string | number | bigint | Uint8Array | null;
    });
  }

  async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...this.sanitizeParams()) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) return (row[colName] as T) ?? null;
    return { ...row } as T;
  }

  async run(): Promise<D1LikeResult> {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.sanitizeParams());
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }

  async all<T = Record<string, unknown>>(): Promise<D1LikeResult<T>> {
    const stmt = this.db.prepare(this.sql);
    const rows = stmt.all(...this.sanitizeParams()) as Record<string, unknown>[];
    return {
      results: rows.map((r) => ({ ...r } as T)),
      success: true,
      meta: { changes: 0, last_row_id: 0 },
    };
  }

  _execSync(): D1LikeResult {
    const stmt = this.db.prepare(this.sql);
    const info = stmt.run(...this.sanitizeParams());
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(info.changes ?? 0),
        last_row_id: Number(info.lastInsertRowid ?? 0),
      },
    };
  }
}

export function createNodeD1Database(dbFilePath: string): D1LikeDatabase & { rawDb: DatabaseSync } {
  const dir = path.dirname(dbFilePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbFilePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  return {
    rawDb: db,
    isLocalNode: true,
    prepare(query: string): D1LikePreparedStatement {
      return new NodePreparedStatement(db, query);
    },
    async exec(query: string): Promise<void> {
      db.exec(query);
    },
    async batch(statements: D1LikePreparedStatement[]): Promise<D1LikeResult[]> {
      db.exec('BEGIN IMMEDIATE;');
      try {
        const results: D1LikeResult[] = [];
        for (const s of statements) {
          if (s instanceof NodePreparedStatement) {
            results.push(s._execSync());
          } else {
            results.push(await s.run());
          }
        }
        db.exec('COMMIT;');
        return results;
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
    },
    async rawRunInTransaction<T>(fn: () => Promise<T> | T): Promise<T> {
      db.exec('BEGIN IMMEDIATE;');
      try {
        const result = await fn();
        db.exec('COMMIT;');
        return result;
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
    },
  };
}

export function createLocalR2Bucket(baseDir: string): StorageLikeBucket {
  const resolvedBase = path.resolve(baseDir);
  if (!fs.existsSync(resolvedBase)) {
    fs.mkdirSync(resolvedBase, { recursive: true });
  }

  function safeKeyPath(key: string): string {
    const cleanKey = key.replace(/^\/+/, '');
    const target = path.resolve(resolvedBase, cleanKey);
    if (!target.startsWith(resolvedBase + path.sep)) {
      throw new Error('Invalid storage key path');
    }
    return target;
  }

  return {
    async put(key: string, data: Uint8Array, contentType: string): Promise<void> {
      const filePath = safeKeyPath(key);
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, data);
      fs.writeFileSync(filePath + '.meta.json', JSON.stringify({ contentType }));
    },
    async get(key: string): Promise<{ data: Uint8Array; contentType: string } | null> {
      const filePath = safeKeyPath(key);
      if (!fs.existsSync(filePath)) return null;
      const data = new Uint8Array(fs.readFileSync(filePath));
      let contentType = 'application/octet-stream';
      if (fs.existsSync(filePath + '.meta.json')) {
        try {
          const meta = JSON.parse(fs.readFileSync(filePath + '.meta.json', 'utf8'));
          if (meta.contentType) contentType = meta.contentType;
        } catch {
          // ignore invalid meta
        }
      }
      return { data, contentType };
    },
    async delete(key: string): Promise<void> {
      const filePath = safeKeyPath(key);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      if (fs.existsSync(filePath + '.meta.json')) fs.unlinkSync(filePath + '.meta.json');
    },
  };
}
