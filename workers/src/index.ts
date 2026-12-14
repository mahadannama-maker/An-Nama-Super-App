import { createApiApp } from './app.ts';
import type { D1LikeDatabase, StorageLikeBucket } from './db/types.ts';

interface CloudflareWorkerEnv {
  DB: D1LikeDatabase;
  BUCKET?: {
    put(key: string, value: ArrayBuffer | Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
    get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer>; httpMetadata?: { contentType?: string } } | null>;
    delete(key: string): Promise<void>;
  };
  ASSETS?: {
    fetch(request: Request): Promise<Response>;
  };
  SESSION_SECRET?: string;
  APP_URL?: string;
  WHATSAPP_API_URL?: string;
  WHATSAPP_API_TOKEN?: string;
}

const api = createApiApp();

export default {
  async fetch(request: Request, env: CloudflareWorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/') && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    const bucketAdapter: StorageLikeBucket | undefined = env.BUCKET
      ? {
          async put(key, data, contentType) {
            await env.BUCKET!.put(key, data, { httpMetadata: { contentType } });
          },
          async get(key) {
            const obj = await env.BUCKET!.get(key);
            if (!obj) return null;
            return {
              data: new Uint8Array(await obj.arrayBuffer()),
              contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
            };
          },
          async delete(key) {
            await env.BUCKET!.delete(key);
          },
        }
      : undefined;

    return api.fetch(request, {
      DB: env.DB,
      BUCKET: bucketAdapter,
      SESSION_SECRET: env.SESSION_SECRET,
      APP_URL: env.APP_URL,
      WHATSAPP_API_URL: env.WHATSAPP_API_URL,
      WHATSAPP_API_TOKEN: env.WHATSAPP_API_TOKEN,
    });
  },
};
