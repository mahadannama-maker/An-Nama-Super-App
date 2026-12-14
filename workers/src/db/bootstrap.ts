import type { D1LikeDatabase } from './types.ts';
import { generateId, hashPassword } from '../utils/crypto.ts';

export const DEFAULT_ROLES = [
  { code: 'super_admin', name: 'Super Admin', description: 'Akses penuh seluruh modul dan konfigurasi sistem' },
  { code: 'admin', name: 'Admin', description: 'Administrator operasional pesantren' },
  { code: 'admin_akademik', name: 'Admin Akademik', description: 'Pengelola kelas formal, mapel, jadwal, nilai, dan rapor' },
  { code: 'admin_kesantrian', name: 'Admin Kesantrian', description: 'Pengelola santri, halaqah, dan kegiatan diniyah' },
  { code: 'admin_perizinan', name: 'Admin Perizinan', description: 'Pengelola persetujuan izin dan riwayat perizinan santri' },
  { code: 'admin_keuangan', name: 'Admin Keuangan', description: 'Pengelola tabungan, tagihan, dan pembayaran santri' },
  { code: 'admin_hafalan', name: 'Admin Hafalan', description: 'Pengelola program Tahfizh, Tahsin, Hadits, dan Tuhfatul Athfal' },
  { code: 'guru_akademik', name: 'Guru Akademik', description: 'Pengajar mata pelajaran formal VII-XII' },
  { code: 'guru_quran', name: 'Guru Al-Qur\'an', description: 'Pembimbing dan pengoreksi setoran Tahfizh' },
  { code: 'guru_tahsin', name: 'Guru Tahsin', description: 'Pembimbing Iqro, Tilawah, dan Tahsin Al-Qur\'an' },
  { code: 'guru_hadits', name: 'Guru Hadits', description: 'Penguji hafalan Hadits Arba\'in dan Tuhfatul Athfal' },
  { code: 'guru_diniyah', name: 'Guru Diniyah', description: 'Pengajar materi diniyah pada halaqah' },
  { code: 'musyrif', name: 'Musyrif', description: 'Pembimbing halaqah dan pemantau kesantrian' },
  { code: 'santri', name: 'Santri', description: 'Akses pribadi santri untuk jadwal, progres, izin, dan keuangan' },
  { code: 'orang_tua', name: 'Orang Tua/Wali Santri', description: 'Akses wali santri untuk memantau anak-anak yang terhubung' },
] as const;

export const MODULES = [
  'dashboard',
  'tahfizh',
  'tahsin',
  'iqro',
  'tilawah',
  'arbain',
  'tuhfatul',
  'akademik',
  'perizinan',
  'keuangan',
  'santri',
  'guru',
  'orang_tua',
  'kelas',
  'halaqah',
  'users',
  'roles',
  'settings',
  'database',
  'audit',
] as const;

export const ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'export', 'manage_config'] as const;

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  super_admin: ['*'],
  admin: [
    'dashboard:view',
    'tahfizh:view', 'tahfizh:create', 'tahfizh:edit', 'tahfizh:export',
    'tahsin:view', 'tahsin:create', 'tahsin:edit', 'tahsin:export',
    'iqro:view', 'iqro:create', 'iqro:edit',
    'tilawah:view', 'tilawah:create', 'tilawah:edit',
    'arbain:view', 'arbain:create', 'arbain:edit', 'arbain:export',
    'tuhfatul:view', 'tuhfatul:create', 'tuhfatul:edit', 'tuhfatul:export',
    'akademik:view', 'akademik:create', 'akademik:edit', 'akademik:export',
    'perizinan:view', 'perizinan:create', 'perizinan:approve', 'perizinan:export',
    'keuangan:view', 'keuangan:create', 'keuangan:edit', 'keuangan:export',
    'santri:view', 'santri:create', 'santri:edit', 'santri:export',
    'guru:view', 'guru:create', 'guru:edit',
    'orang_tua:view', 'orang_tua:create', 'orang_tua:edit',
    'kelas:view', 'kelas:create', 'kelas:edit',
    'halaqah:view', 'halaqah:create', 'halaqah:edit',
    'users:view', 'users:create', 'users:edit',
    'audit:view',
  ],
  admin_akademik: [
    'dashboard:view',
    'akademik:view', 'akademik:create', 'akademik:edit', 'akademik:delete', 'akademik:export', 'akademik:manage_config',
    'kelas:view', 'kelas:create', 'kelas:edit', 'kelas:delete',
    'guru:view', 'santri:view', 'santri:export',
  ],
  admin_kesantrian: [
    'dashboard:view',
    'santri:view', 'santri:create', 'santri:edit', 'santri:export',
    'halaqah:view', 'halaqah:create', 'halaqah:edit',
    'orang_tua:view', 'orang_tua:create', 'orang_tua:edit',
    'perizinan:view', 'perizinan:create', 'perizinan:approve',
    'tahfizh:view', 'tahsin:view', 'arbain:view', 'tuhfatul:view',
  ],
  admin_perizinan: [
    'dashboard:view',
    'perizinan:view', 'perizinan:create', 'perizinan:edit', 'perizinan:approve', 'perizinan:export',
    'santri:view',
  ],
  admin_keuangan: [
    'dashboard:view',
    'keuangan:view', 'keuangan:create', 'keuangan:edit', 'keuangan:approve', 'keuangan:export',
    'santri:view', 'orang_tua:view',
  ],
  admin_hafalan: [
    'dashboard:view',
    'tahfizh:view', 'tahfizh:create', 'tahfizh:edit', 'tahfizh:delete', 'tahfizh:export', 'tahfizh:manage_config',
    'tahsin:view', 'tahsin:create', 'tahsin:edit', 'tahsin:export',
    'iqro:view', 'iqro:create', 'iqro:edit',
    'tilawah:view', 'tilawah:create', 'tilawah:edit',
    'arbain:view', 'arbain:create', 'arbain:edit', 'arbain:export',
    'tuhfatul:view', 'tuhfatul:create', 'tuhfatul:edit', 'tuhfatul:export',
    'halaqah:view', 'santri:view',
  ],
  guru_akademik: [
    'dashboard:view',
    'akademik:view', 'akademik:create', 'akademik:edit', 'akademik:export',
    'kelas:view', 'santri:view',
  ],
  guru_quran: [
    'dashboard:view',
    'tahfizh:view', 'tahfizh:create', 'tahfizh:edit', 'tahfizh:export',
    'halaqah:view', 'santri:view',
  ],
  guru_tahsin: [
    'dashboard:view',
    'tahsin:view', 'tahsin:create', 'tahsin:edit', 'tahsin:export',
    'iqro:view', 'iqro:create', 'iqro:edit',
    'tilawah:view', 'tilawah:create', 'tilawah:edit',
    'halaqah:view', 'santri:view',
  ],
  guru_hadits: [
    'dashboard:view',
    'arbain:view', 'arbain:create', 'arbain:edit', 'arbain:export',
    'tuhfatul:view', 'tuhfatul:create', 'tuhfatul:edit', 'tuhfatul:export',
    'halaqah:view', 'santri:view',
  ],
  guru_diniyah: [
    'dashboard:view',
    'tahfizh:view', 'tahsin:view', 'arbain:view', 'tuhfatul:view',
    'halaqah:view', 'santri:view',
  ],
  musyrif: [
    'dashboard:view',
    'tahfizh:view', 'tahsin:view', 'iqro:view', 'tilawah:view', 'arbain:view', 'tuhfatul:view',
    'perizinan:view', 'perizinan:create',
    'halaqah:view', 'santri:view',
  ],
  santri: [
    'dashboard:view',
    'tahfizh:view', 'tahsin:view', 'iqro:view', 'tilawah:view', 'arbain:view', 'tuhfatul:view',
    'akademik:view', 'perizinan:view', 'perizinan:create', 'keuangan:view',
  ],
  orang_tua: [
    'dashboard:view',
    'tahfizh:view', 'tahsin:view', 'iqro:view', 'tilawah:view', 'arbain:view', 'tuhfatul:view',
    'akademik:view', 'perizinan:view', 'perizinan:create', 'keuangan:view',
  ],
};

export async function ensureSystemDefaults(db: D1LikeDatabase): Promise<void> {
  const now = new Date().toISOString();

  // Check if roles already seeded
  const roleCount = await db.prepare('SELECT COUNT(*) as cnt FROM roles').first<{ cnt: number }>();
  if (!roleCount || roleCount.cnt === 0) {
    for (const r of DEFAULT_ROLES) {
      await db
        .prepare(
          'INSERT OR IGNORE INTO roles (id, code, name, description, is_system, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
        )
        .bind(generateId(), r.code, r.name, r.description, now, now)
        .run();
    }
  }

  // Ensure all permissions exist
  const permCount = await db.prepare('SELECT COUNT(*) as cnt FROM permissions').first<{ cnt: number }>();
  if (!permCount || permCount.cnt < MODULES.length * ACTIONS.length) {
    for (const mod of MODULES) {
      for (const act of ACTIONS) {
        const code = `${mod}:${act}`;
        await db
          .prepare(
            'INSERT OR IGNORE INTO permissions (id, module, action, code, description) VALUES (?, ?, ?, ?, ?)'
          )
          .bind(generateId(), mod, act, code, `${act} pada modul ${mod}`)
          .run();
      }
    }
  }

  // Ensure role_permissions are populated for default roles if empty
  const rpCount = await db.prepare('SELECT COUNT(*) as cnt FROM role_permissions').first<{ cnt: number }>();
  if (!rpCount || rpCount.cnt === 0) {
    const rolesRows = (await db.prepare('SELECT id, code FROM roles').all<{ id: string; code: string }>()).results;
    const permRows = (await db.prepare('SELECT id, code FROM permissions').all<{ id: string; code: string }>()).results;
    const permByCode = new Map(permRows.map((p) => [p.code, p.id]));

    for (const role of rolesRows) {
      const assigned = ROLE_PERMISSION_MAP[role.code] ?? [];
      if (assigned.includes('*')) {
        for (const p of permRows) {
          await db
            .prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)')
            .bind(role.id, p.id)
            .run();
        }
      } else {
        for (const code of assigned) {
          const pid = permByCode.get(code);
          if (pid) {
            await db
              .prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)')
              .bind(role.id, pid)
              .run();
          }
        }
      }
    }
  }

  // Ensure default tahfizh_settings exist
  const tsCount = await db.prepare('SELECT COUNT(*) as cnt FROM tahfizh_settings').first<{ cnt: number }>();
  if (!tsCount || tsCount.cnt === 0) {
    const fluencyPoints = {
      'Mutqin (Sangat Lancar)': 25,
      'Jayyid Jiddan (Lancar)': 20,
      'Jayyid (Cukup Lancar)': 15,
      'Maqbul (Kurang Lancar)': 10,
      'Perlu Murojaah': 5,
    };
    const qualityCategories = [
      { minScore: 90, label: 'Mumtaz', bonusPoints: 25 },
      { minScore: 80, label: 'Jayyid Jiddan', bonusPoints: 20 },
      { minScore: 70, label: 'Jayyid', bonusPoints: 15 },
      { minScore: 60, label: 'Maqbul', bonusPoints: 10 },
      { minScore: 0, label: 'Perlu Pembinaan', bonusPoints: 5 },
    ];
    const badges = [
      { name: 'Pemula', minPoints: 0, color: '#64748B' },
      { name: 'Mujahid Qur\'an', minPoints: 150, color: '#1976D2' },
      { name: 'Penjaga Ayat', minPoints: 400, color: '#0D47A1' },
      { name: 'Hafizh Muda', minPoints: 800, color: '#C69214' },
      { name: 'Mutqin Utama', minPoints: 1500, color: '#0A2647' },
    ];
    await db
      .prepare(
        `INSERT INTO tahfizh_settings (id, weight_quality, weight_fluency, fluency_points_json, quality_categories_json, badges_json, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        'default',
        0.6,
        0.4,
        JSON.stringify(fluencyPoints),
        JSON.stringify(qualityCategories),
        JSON.stringify(badges),
        now
      )
      .run();
  }

  // Ensure default app_settings exist
  const defaultSettings: { key: string; value: unknown; category: string }[] = [
    {
      key: 'identity',
      category: 'identity',
      value: {
        appName: "AN-NAMA' SUPER APP",
        institutionName: "Ma'had An-Nama'",
        description: "Sistem Informasi Pendidikan & Manajemen Pesantren Terpadu Ma'had An-Nama'",
        footerText: "© 2026 Ma'had An-Nama' — Sistem Pendidikan Terpadu",
        logoUrl: '/assets/aistudio/Untitled_Design_2ce8126b.png',
      },
    },
    {
      key: 'appearance',
      category: 'appearance',
      value: {
        primaryColor: '#0A2647',
        accentColor: '#C69214',
        defaultTheme: 'light',
        sidebarCompactDefault: false,
      },
    },
    {
      key: 'security',
      category: 'security',
      value: {
        sessionDurationHours: 24,
        maxLoginAttempts: 5,
        lockoutMinutes: 15,
        minPasswordLength: 8,
        allowSelfRegistration: false,
      },
    },
    {
      key: 'notifications',
      category: 'notifications',
      value: {
        whatsappEnabled: false,
        whatsappProvider: 'fonnte',
        adminWhatsappNumber: '',
        templateSubmitted: 'Izin baru diajukan oleh {nama_santri} ({id_santri}) pada {tanggal}.',
        templateApproved: 'Pengajuan izin {nama_santri} ({id_santri}) telah DISETUJUI.',
        templateRejected: 'Pengajuan izin {nama_santri} ({id_santri}) DITOLAK. Alasan: {alasan}.',
      },
    },
    {
      key: 'menus',
      category: 'menus',
      value: {
        tahsin: true,
        tahfizh: true,
        hafalan_lainnya: true,
        akademik: true,
        perizinan: true,
        keuangan: true,
      },
    },
  ];

  for (const s of defaultSettings) {
    await db
      .prepare(
        'INSERT OR IGNORE INTO app_settings (key, value_json, category, updated_at) VALUES (?, ?, ?, ?)'
      )
      .bind(s.key, JSON.stringify(s.value), s.category, now)
      .run();
  }

  // Migrate legacy generated crest logo path to the official An-Nama' logo asset
  const existingIdentity = await db
    .prepare("SELECT value_json FROM app_settings WHERE key = 'identity'")
    .first<{ value_json: string }>();
  if (existingIdentity) {
    try {
      const parsedId = JSON.parse(existingIdentity.value_json) as Record<string, unknown>;
      if (
        !parsedId.logoUrl ||
        parsedId.logoUrl === '/src/assets/images/annama_crest_logo_1797221512478.jpg'
      ) {
        parsedId.logoUrl = '/assets/aistudio/Untitled_Design_2ce8126b.png';
        await db
          .prepare("UPDATE app_settings SET value_json = ?, updated_at = ? WHERE key = 'identity'")
          .bind(JSON.stringify(parsedId), now)
          .run();
      }
    } catch {
      // ignore malformed JSON
    }
  }

  // Ensure default academic year and semester exist
  const ayCount = await db.prepare('SELECT COUNT(*) as cnt FROM academic_years').first<{ cnt: number }>();
  if (!ayCount || ayCount.cnt === 0) {
    const ayId = generateId();
    await db
      .prepare(
        'INSERT INTO academic_years (id, name, start_date, end_date, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)'
      )
      .bind(ayId, '2026/2027', '2026-07-01', '2027-06-30', now, now)
      .run();
    await db
      .prepare(
        'INSERT INTO semesters (id, academic_year_id, name, semester_number, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, 1, ?, ?)'
      )
      .bind(generateId(), ayId, 'Ganjil 2026/2027', now, now)
      .run();
    await db
      .prepare(
        'INSERT INTO semesters (id, academic_year_id, name, semester_number, is_active, created_at, updated_at) VALUES (?, ?, ?, 2, 0, ?, ?)'
      )
      .bind(generateId(), ayId, 'Genap 2026/2027', now, now)
      .run();
  }
}

export async function seedSampleInstitutionData(
  db: D1LikeDatabase,
  createdByUserId: string
): Promise<{
  studentsCount: number;
  parentDemoCredentials: { username: string; password: string; children: string[] };
  studentDemoCredentials: { username: string; idSantri: string; password: string };
}> {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);

  const ay = await db
    .prepare('SELECT id FROM academic_years WHERE is_active = 1 LIMIT 1')
    .first<{ id: string }>();
  const sem = await db
    .prepare('SELECT id FROM semesters WHERE is_active = 1 LIMIT 1')
    .first<{ id: string }>();
  const ayId = ay?.id ?? generateId();
  const semId = sem?.id ?? generateId();

  const roles = (await db.prepare('SELECT id, code FROM roles').all<{ id: string; code: string }>()).results;
  const roleByCode = new Map(roles.map((r) => [r.code, r.id]));

  // Teachers
  const t1UserId = generateId();
  const t2UserId = generateId();
  const t3UserId = generateId();
  const teacherPassHash = await hashPassword('GuruAnnama#2026');

  const teachersToSeed = [
    { id: generateId(), userId: t1UserId, username: 'ust.hanif', name: 'Ust. Hanif Al-Hafizh', role: 'guru_quran', spec: 'Tahfizh & Al-Qur\'an', code: 'GR-001' },
    { id: generateId(), userId: t2UserId, username: 'ust.faruq', name: 'Ust. Faruq Ridwan, S.Pd', role: 'guru_akademik', spec: 'Matematika & IPA', code: 'GR-002' },
    { id: generateId(), userId: t3UserId, username: 'ustzh.aisyah', name: 'Ustadzah Aisyah Nur', role: 'guru_tahsin', spec: 'Tahsin, Iqro & Hadits', code: 'GR-003' },
  ];

  for (const t of teachersToSeed) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO users (id, username, password_hash, full_name, role_id, is_active, created_at, updated_at, created_by)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .bind(t.userId, t.username, teacherPassHash, t.name, roleByCode.get(t.role)!, now, now, createdByUserId)
      .run();
    await db
      .prepare(
        `INSERT OR IGNORE INTO teachers (id, user_id, employee_code, full_name, gender, specialization, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'L', ?, 'aktif', ?, ?)`
      )
      .bind(t.id, t.userId, t.code, t.name, t.spec, now, now)
      .run();
  }

  // Academic Classes (VII - XII)
  const kelas7A = generateId();
  const kelas7B = generateId();
  const kelas8A = generateId();
  const kelas9B = generateId();
  const kelas10A = generateId();

  const classesData = [
    { id: kelas7A, level: 'VII', name: 'VII A', homeroom: teachersToSeed[1].id },
    { id: kelas7B, level: 'VII', name: 'VII B', homeroom: teachersToSeed[2].id },
    { id: kelas8A, level: 'VIII', name: 'VIII A', homeroom: teachersToSeed[1].id },
    { id: kelas9B, level: 'IX', name: 'IX B', homeroom: teachersToSeed[2].id },
    { id: kelas10A, level: 'X', name: 'X A', homeroom: teachersToSeed[1].id },
  ];
  for (const c of classesData) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO academic_classes (id, grade_level, name, academic_year_id, homeroom_teacher_id, capacity, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 30, 1, ?, ?)`
      )
      .bind(c.id, c.level, c.name, ayId, c.homeroom, now, now)
      .run();
  }

  // Halaqah Diniyah (strictly separate from academic classes!)
  const halAbuBakar = generateId();
  const halUmar = generateId();
  const halUtsman = generateId();
  const halKhadijah = generateId();

  const halaqahsData = [
    { id: halAbuBakar, name: 'Halaqah Abu Bakar', teacherId: teachersToSeed[0].id, desc: 'Pembinaan Tahfizh & Diniyah Putra I' },
    { id: halUmar, name: 'Halaqah Umar', teacherId: teachersToSeed[0].id, desc: 'Pembinaan Tahfizh & Diniyah Putra II' },
    { id: halUtsman, name: 'Halaqah Utsman', teacherId: teachersToSeed[2].id, desc: 'Pembinaan Tahsin & Diniyah Putra III' },
    { id: halKhadijah, name: 'Halaqah Khadijah', teacherId: teachersToSeed[2].id, desc: 'Pembinaan Tahfizh & Diniyah Putri' },
  ];
  for (const h of halaqahsData) {
    await db
      .prepare(
        `INSERT OR IGNORE INTO halaqahs (id, name, period, teacher_id, musyrif_id, description, is_archived, created_at, updated_at)
         VALUES (?, ?, '2026/2027', ?, ?, ?, 0, ?, ?)`
      )
      .bind(h.id, h.name, h.teacherId, h.teacherId, h.desc, now, now)
      .run();
  }

  // Subjects
  const subMtk = generateId();
  const subBArab = generateId();
  const subFiqih = generateId();
  const subIpa = generateId();
  for (const s of [
    { id: subMtk, code: 'MTK-01', name: 'Matematika', cat: 'Umum', kkm: 75 },
    { id: subBArab, code: 'ARB-01', name: 'Bahasa Arab', cat: 'Diniyah', kkm: 78 },
    { id: subFiqih, code: 'FQH-01', name: 'Fiqih Ibadah', cat: 'Diniyah', kkm: 80 },
    { id: subIpa, code: 'IPA-01', name: 'Ilmu Pengetahuan Alam', cat: 'Umum', kkm: 75 },
  ]) {
    await db
      .prepare(
        'INSERT OR IGNORE INTO subjects (id, code, name, category, kkm, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'
      )
      .bind(s.id, s.code, s.name, s.cat, s.kkm, now, now)
      .run();
  }

  // Schedules (academic_class_id only!)
  const scheds = [
    { cls: kelas7A, sub: subMtk, t: teachersToSeed[1].id, day: 1, start: '07:30', end: '09:00', room: 'R. 101' },
    { cls: kelas7A, sub: subBArab, t: teachersToSeed[0].id, day: 2, start: '07:30', end: '09:00', room: 'R. 101' },
    { cls: kelas9B, sub: subFiqih, t: teachersToSeed[2].id, day: 1, start: '09:15', end: '10:45', room: 'R. 203' },
    { cls: kelas9B, sub: subIpa, t: teachersToSeed[1].id, day: 3, start: '07:30', end: '09:00', room: 'Lab IPA' },
  ];
  for (const sc of scheds) {
    await db
      .prepare(
        `INSERT INTO schedules (id, academic_class_id, subject_id, teacher_id, semester_id, day_of_week, start_time, end_time, room, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(generateId(), sc.cls, sc.sub, sc.t, semId, sc.day, sc.start, sc.end, sc.room, now, now)
      .run();
  }

  // Diniyah Schedules (halaqah_id only!)
  for (const ds of [
    { hal: halAbuBakar, t: teachersToSeed[0].id, act: 'Setoran Ziyadah Ba\'da Subuh', day: 1, start: '05:15', end: '06:30', loc: 'Masjid Utama Lt. 1' },
    { hal: halKhadijah, t: teachersToSeed[2].id, act: 'Murojaah & Tahsin Putri', day: 1, start: '05:15', end: '06:30', loc: 'Aula Putri' },
  ]) {
    await db
      .prepare(
        `INSERT INTO diniyah_schedules (id, halaqah_id, teacher_id, activity_name, day_of_week, start_time, end_time, location, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(generateId(), ds.hal, ds.t, ds.act, ds.day, ds.start, ds.end, ds.loc, now)
      .run();
  }

  // Students — Note strict separation of id_santri vs username!
  const studentPassHash = await hashPassword('SantriAnnama#2026');
  const studentsSeed = [
    {
      student_id: generateId(),
      id_santri: 'MAN-2026-0001',
      username: '123456789',
      nama: 'Ahmad Abdullah',
      jk: 'L',
      kelasId: kelas7A,
      halaqahId: halAbuBakar,
      ayah: 'Bapak Abdullah',
      ibu: 'Ibu Maryam',
      wali: '081234567801',
      tahun: 2026,
      target: 15,
    },
    {
      student_id: generateId(),
      id_santri: 'MAN-2026-0002',
      username: '123456790',
      nama: 'Fatimah Abdullah',
      jk: 'P',
      kelasId: kelas9B,
      halaqahId: halKhadijah,
      ayah: 'Bapak Abdullah',
      ibu: 'Ibu Maryam',
      wali: '081234567801',
      tahun: 2024,
      target: 30,
    },
    {
      student_id: generateId(),
      id_santri: 'MAN-2026-0003',
      username: '20260003',
      nama: 'Zaid Al-Ghifari',
      jk: 'L',
      kelasId: kelas7B,
      halaqahId: halUmar,
      ayah: 'Bapak Hasan',
      ibu: 'Ibu Aminah',
      wali: '081298765432',
      tahun: 2026,
      target: 10,
    },
    {
      student_id: generateId(),
      id_santri: 'MAN-2026-0004',
      username: '20260004',
      nama: 'Bilal Al-Mubarok',
      jk: 'L',
      kelasId: kelas8A,
      halaqahId: halAbuBakar,
      ayah: 'Bapak Rahmat',
      ibu: 'Ibu Salma',
      wali: '081355501122',
      tahun: 2025,
      target: 20,
    },
  ];

  for (const st of studentsSeed) {
    const sUserId = generateId();
    await db
      .prepare(
        `INSERT INTO users (id, username, password_hash, full_name, role_id, is_active, created_at, updated_at, created_by)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .bind(sUserId, st.username, studentPassHash, st.nama, roleByCode.get('santri')!, now, now, createdByUserId)
      .run();

    await db
      .prepare(
        `INSERT INTO students (
           student_id, id_santri, user_id, nisn, nama_santri, jenis_kelamin, tempat_lahir, tanggal_lahir,
           alamat, no_hp, nama_ayah, nama_ibu, kontak_wali, tahun_masuk, status, kelas_id, halaqah_id,
           target_juz, created_at, updated_at, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, 'Bekasi', '2012-05-14', 'Jl. Pesantren No. 12', ?, ?, ?, ?, ?, 'aktif', ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        st.student_id,
        st.id_santri,
        sUserId,
        st.username,
        st.nama,
        st.jk,
        st.wali,
        st.ayah,
        st.ibu,
        st.wali,
        st.tahun,
        st.kelasId,
        st.halaqahId,
        st.target,
        now,
        now,
        createdByUserId
      )
      .run();

    // Initial class history & halaqah history
    await db
      .prepare(
        `INSERT INTO student_class_history (id, student_id, academic_class_id, academic_year_id, start_date, notes, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, 'Penempatan awal', ?, ?)`
      )
      .bind(generateId(), st.student_id, st.kelasId, ayId, `${st.tahun}-07-15`, createdByUserId, now)
      .run();

    await db
      .prepare(
        `INSERT INTO student_halaqah_history (id, student_id, halaqah_id, period, start_date, notes, created_by, created_at)
         VALUES (?, ?, ?, '2026/2027', ?, 'Penempatan awal halaqah', ?, ?)`
      )
      .bind(generateId(), st.student_id, st.halaqahId, `${st.tahun}-07-15`, createdByUserId, now)
      .run();

    // Initial savings account
    await db
      .prepare('INSERT INTO savings_accounts (student_id, balance, updated_at) VALUES (?, ?, ?)')
      .bind(st.student_id, 500000, now)
      .run();

    await db
      .prepare(
        `INSERT INTO savings_transactions (id, transaction_code, student_id, transaction_date, type, amount, balance_after, description, officer_user_id, status, created_at)
         VALUES (?, ?, ?, ?, 'SETOR', 500000, 500000, 'Saldo awal pembukaan tabungan santri', ?, 'VALID', ?)`
      )
      .bind(generateId(), `TAB-${st.id_santri}-001`, st.student_id, today, createdByUserId, now)
      .run();
  }

  // Parent Account (Bapak Abdullah) linked to TWO children: Ahmad & Fatimah!
  const parentUserId = generateId();
  const parentPassHash = await hashPassword('WaliAnnama#2026');
  await db
    .prepare(
      `INSERT INTO users (id, username, password_hash, full_name, phone, role_id, is_active, created_at, updated_at, created_by)
       VALUES (?, 'abdullah123', ?, 'Bapak Abdullah', '081234567801', ?, 1, ?, ?, ?)`
    )
    .bind(parentUserId, parentPassHash, roleByCode.get('orang_tua')!, now, now, createdByUserId)
    .run();

  await db
    .prepare(
      'INSERT INTO parents (id, user_id, full_name, phone, address, occupation, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(generateId(), parentUserId, 'Bapak Abdullah', '081234567801', 'Bekasi Selatan', 'Wiraswasta', now, now)
    .run();

  await db
    .prepare(
      'INSERT INTO parent_students (id, parent_user_id, student_id, relationship, is_primary, verified, created_at) VALUES (?, ?, ?, ?, 1, 1, ?)'
    )
    .bind(generateId(), parentUserId, studentsSeed[0].student_id, 'Ayah', now)
    .run();
  await db
    .prepare(
      'INSERT INTO parent_students (id, parent_user_id, student_id, relationship, is_primary, verified, created_at) VALUES (?, ?, ?, ?, 1, 1, ?)'
    )
    .bind(generateId(), parentUserId, studentsSeed[1].student_id, 'Ayah', now)
    .run();

  // Sample Tahfizh Setoran
  const setoranSamples = [
    { s: studentsSeed[0], juz: 30, surah: 'An-Naba', a1: 1, a2: 40, score: 92, fluency: 'Mutqin (Sangat Lancar)', pts: 48, date: today },
    { s: studentsSeed[0], juz: 30, surah: 'An-Nazi\'at', a1: 1, a2: 26, score: 88, fluency: 'Jayyid Jiddan (Lancar)', pts: 40, date: today },
    { s: studentsSeed[1], juz: 29, surah: 'Al-Mulk', a1: 1, a2: 30, score: 96, fluency: 'Mutqin (Sangat Lancar)', pts: 50, date: today },
    { s: studentsSeed[1], juz: 28, surah: 'Al-Mujadilah', a1: 1, a2: 22, score: 90, fluency: 'Mutqin (Sangat Lancar)', pts: 48, date: today },
    { s: studentsSeed[2], juz: 30, surah: 'Al-Infithar', a1: 1, a2: 19, score: 84, fluency: 'Jayyid Jiddan (Lancar)', pts: 38, date: today },
    { s: studentsSeed[3], juz: 30, surah: 'Al-Muthaffifin', a1: 1, a2: 36, score: 91, fluency: 'Mutqin (Sangat Lancar)', pts: 48, date: today },
  ];

  for (const sr of setoranSamples) {
    await db
      .prepare(
        `INSERT INTO tahfizh_setoran (
           id, student_id, halaqah_id, teacher_id, setoran_date, setoran_time, juz, surah_name,
           ayat_start, ayat_end, quality_score, fluency_level, points_earned, notes, created_at, updated_at, created_by
         ) VALUES (?, ?, ?, ?, ?, '06:00', ?, ?, ?, ?, ?, ?, ?, 'Bacaan baik dan makhraj terjaga', ?, ?, ?)`
      )
      .bind(
        generateId(),
        sr.s.student_id,
        sr.s.halaqahId,
        teachersToSeed[0].id,
        sr.date,
        sr.juz,
        sr.surah,
        sr.a1,
        sr.a2,
        sr.score,
        sr.fluency,
        sr.pts,
        now,
        now,
        createdByUserId
      )
      .run();
  }

  // Sample Leaderboard Cache
  const lbMap = new Map<string, { student: typeof studentsSeed[0]; cnt: number; pts: number; sum: number }>();
  for (const sr of setoranSamples) {
    const cur = lbMap.get(sr.s.student_id) ?? { student: sr.s, cnt: 0, pts: 0, sum: 0 };
    cur.cnt += 1;
    cur.pts += sr.pts;
    cur.sum += sr.score;
    lbMap.set(sr.s.student_id, cur);
  }
  for (const [, v] of lbMap) {
    await db
      .prepare(
        `INSERT OR REPLACE INTO leaderboard_cache (student_id, halaqah_id, kelas_id, total_setoran, total_points, avg_score, badge_name, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Pemula', ?)`
      )
      .bind(v.student.student_id, v.student.halaqahId, v.student.kelasId, v.cnt, v.pts, Math.round((v.sum / v.cnt) * 10) / 10, now)
      .run();
  }

  // Sample Academic Grades, Tahsin, Iqro, Tilawah, Arbain, Tuhfatul, Bills, Permissions
  await db
    .prepare(
      `INSERT INTO academic_grades (id, student_id, academic_class_id, subject_id, semester_id, teacher_id, tugas_score, uts_score, uas_score, final_score, predicate, notes, created_at, updated_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 90, 88, 92, 90, 'A', 'Sangat baik dalam pemahaman', ?, ?, ?)`
    )
    .bind(generateId(), studentsSeed[0].student_id, kelas7A, subMtk, semId, teachersToSeed[1].id, now, now, createdByUserId)
    .run();

  await db
    .prepare(
      `INSERT INTO academic_grades (id, student_id, academic_class_id, subject_id, semester_id, teacher_id, tugas_score, uts_score, uas_score, final_score, predicate, notes, created_at, updated_at, created_by)
       VALUES (?, ?, ?, ?, ?, ?, 95, 92, 94, 94, 'A', 'Mumtaz dalam fiqih ibadah', ?, ?, ?)`
    )
    .bind(generateId(), studentsSeed[1].student_id, kelas9B, subFiqih, semId, teachersToSeed[2].id, now, now, createdByUserId)
    .run();

  await db
    .prepare(
      `INSERT INTO iqro_progress (id, student_id, halaqah_id, teacher_id, assessment_date, jilid, page, achievement, score, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, 5, 24, ?, 89, 'Siap lanjut halaman berikutnya', ?, ?)`
    )
    .bind(generateId(), studentsSeed[0].student_id, halAbuBakar, teachersToSeed[2].id, today, "Lancar mad thabi'i dan izhar", now, createdByUserId)
    .run();

  await db
    .prepare(
      `INSERT INTO tilawah_progress (id, student_id, halaqah_id, teacher_id, assessment_date, juz, surah_name, page_or_ayat, achievement, score, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, 12, 'Hud', 'Hal. 230 / Ayat 45-60', 'Tartil & ghunnah tepat', 93, 'Sangat stabil', ?, ?)`
    )
    .bind(generateId(), studentsSeed[1].student_id, halKhadijah, teachersToSeed[2].id, today, now, createdByUserId)
    .run();

  await db
    .prepare(
      `INSERT INTO tahsin_progress (id, student_id, halaqah_id, teacher_id, assessment_date, level, page_or_section, achievement, score, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, ?, 'Tahsin Lanjutan', 'Makharijul Huruf Halqiyah', 'Tuntas dan fasih', 91, 'Lanjut sifatul huruf', ?, ?)`
    )
    .bind(generateId(), studentsSeed[0].student_id, halAbuBakar, teachersToSeed[2].id, today, now, createdByUserId)
    .run();

  await db
    .prepare(
      `INSERT INTO arbain_progress (id, student_id, halaqah_id, teacher_id, hadith_number, hadith_title, memorization_status, fluency, lafaz_accuracy, assessment_date, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, 1, ?, 'Mutqin', 'Sangat Lancar', 96, ?, 'Sanad dan matan hafal sempurna', ?, ?)`
    )
    .bind(generateId(), studentsSeed[0].student_id, halAbuBakar, teachersToSeed[2].id, "Innamal A'malu bin Niyyat", today, now, createdByUserId)
    .run();

  await db
    .prepare(
      `INSERT INTO tuhfatul_progress (id, student_id, halaqah_id, teacher_id, chapter_name, bait_range, lafaz_accuracy, fluency, harakat_accuracy, assessment_date, notes, created_at, created_by)
       VALUES (?, ?, ?, ?, 'Ahkamun Nun As-Sakinah wat Tanwin', 'Bait 6 - 16', 94, 92, 95, ?, 'Nazham lancar dan harakat tepat', ?, ?)`
    )
    .bind(generateId(), studentsSeed[1].student_id, halKhadijah, teachersToSeed[2].id, today, now, createdByUserId)
    .run();

  await db
    .prepare(
      `INSERT INTO bills (id, bill_code, student_id, category, title, amount, paid_amount, due_date, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, 'SPP Bulanan', 'SPP Bulan Desember 2026', 850000, 0, '2026-12-20', 'Belum Dibayar', ?, ?, ?)`
    )
    .bind(generateId(), 'INV-2026-0001', studentsSeed[0].student_id, createdByUserId, now, now)
    .run();

  await db
    .prepare(
      `INSERT INTO bills (id, bill_code, student_id, category, title, amount, paid_amount, due_date, status, created_by, created_at, updated_at)
       VALUES (?, ?, ?, 'SPP Bulanan', 'SPP Bulan Desember 2026', 850000, 850000, '2026-12-20', 'Lunas', ?, ?, ?)`
    )
    .bind(generateId(), 'INV-2026-0002', studentsSeed[1].student_id, createdByUserId, now, now)
    .run();

  await db
    .prepare(
      `INSERT INTO permission_requests (id, student_id, requested_by_user_id, permission_type, start_date, end_date, reason, status, created_at, updated_at)
       VALUES (?, ?, ?, 'Izin Pulang', '2026-12-18', '2026-12-20', 'Acara keluarga walimatul ursy kakak kandung', 'Pending', ?, ?)`
    )
    .bind(generateId(), studentsSeed[0].student_id, parentUserId, now, now)
    .run();

  return {
    studentsCount: studentsSeed.length,
    parentDemoCredentials: {
      username: 'abdullah123',
      password: 'WaliAnnama#2026',
      children: ['Ahmad Abdullah (MAN-2026-0001)', 'Fatimah Abdullah (MAN-2026-0002)'],
    },
    studentDemoCredentials: {
      username: '123456789',
      idSantri: 'MAN-2026-0001',
      password: 'SantriAnnama#2026',
    },
  };
}
