export interface D1LikeResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: {
    changes: number;
    last_row_id: number | string;
  };
}

export interface D1LikePreparedStatement {
  bind(...values: unknown[]): D1LikePreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<D1LikeResult>;
  all<T = Record<string, unknown>>(): Promise<D1LikeResult<T>>;
}

export interface D1LikeDatabase {
  prepare(query: string): D1LikePreparedStatement;
  exec(query: string): Promise<void>;
  batch(statements: D1LikePreparedStatement[]): Promise<D1LikeResult[]>;
  isLocalNode?: boolean;
  rawRunInTransaction?: <T>(fn: () => Promise<T> | T) => Promise<T>;
}

export interface StorageLikeBucket {
  put(key: string, data: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: Uint8Array; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

export interface AppBindings {
  DB: D1LikeDatabase;
  BUCKET?: StorageLikeBucket;
  SESSION_SECRET?: string;
  APP_URL?: string;
  WHATSAPP_API_URL?: string;
  WHATSAPP_API_TOKEN?: string;
}
