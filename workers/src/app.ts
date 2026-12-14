import { Hono } from 'hono';
import { type AppEnv, csrfGuard } from './middleware/auth.ts';
import { authRoutes } from './routes/auth.ts';
import { dashboardRoutes } from './routes/dashboard.ts';
import { studentRoutes } from './routes/students.ts';
import { userRoutes } from './routes/users.ts';
import { masterRoutes } from './routes/master.ts';
import { tahfizhRoutes } from './routes/tahfizh.ts';
import { diniyahRoutes } from './routes/diniyah.ts';
import { academicRoutes } from './routes/academic.ts';
import { perizinanRoutes } from './routes/perizinan.ts';
import { keuanganRoutes } from './routes/keuangan.ts';
import { systemRoutes } from './routes/system.ts';

export function createApiApp() {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use('*', csrfGuard);

  app.get('/health', (c) => c.json({ ok: true, service: "AN-NAMA' SUPER APP API" }));

  app.route('/auth', authRoutes);
  app.route('/dashboard', dashboardRoutes);
  app.route('/students', studentRoutes);
  app.route('/users', userRoutes);
  app.route('/master', masterRoutes);
  app.route('/tahfizh', tahfizhRoutes);
  app.route('/diniyah', diniyahRoutes);
  app.route('/academic', academicRoutes);
  app.route('/perizinan', perizinanRoutes);
  app.route('/keuangan', keuanganRoutes);
  app.route('/system', systemRoutes);

  app.onError((err, c) => {
    console.error('[API Error]', err);
    return c.json({ error: 'Terjadi kesalahan pada server. Silakan coba lagi.' }, 500);
  });

  app.notFound((c) => c.json({ error: 'Endpoint tidak ditemukan.' }, 404));

  return app;
}
