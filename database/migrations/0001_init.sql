-- AN-NAMA' SUPER APP — Relational Schema (Cloudflare D1 / SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS database_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_system INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS permissions (
  id TEXT PRIMARY KEY,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  description TEXT
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  role_id TEXT NOT NULL REFERENCES roles(id),
  is_active INTEGER NOT NULL DEFAULT 1,
  failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT,
  updated_by TEXT,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_id);

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  allowed INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, permission_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY,
  r2_key TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS file_blobs (
  file_id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE,
  content_base64 TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS academic_years (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS semesters (
  id TEXT PRIMARY KEY,
  academic_year_id TEXT NOT NULL REFERENCES academic_years(id),
  name TEXT NOT NULL,
  semester_number INTEGER NOT NULL CHECK(semester_number IN (1, 2)),
  is_active INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teachers (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE REFERENCES users(id),
  employee_code TEXT UNIQUE,
  full_name TEXT NOT NULL,
  gender TEXT CHECK(gender IN ('L', 'P')),
  specialization TEXT,
  phone TEXT,
  email TEXT,
  status TEXT NOT NULL DEFAULT 'aktif' CHECK(status IN ('aktif', 'nonaktif')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_teachers_user ON teachers(user_id);

CREATE TABLE IF NOT EXISTS academic_classes (
  id TEXT PRIMARY KEY,
  grade_level TEXT NOT NULL CHECK(grade_level IN ('VII', 'VIII', 'IX', 'X', 'XI', 'XII')),
  name TEXT NOT NULL,
  academic_year_id TEXT REFERENCES academic_years(id),
  homeroom_teacher_id TEXT REFERENCES teachers(id),
  capacity INTEGER DEFAULT 32,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_classes_year ON academic_classes(academic_year_id);

CREATE TABLE IF NOT EXISTS halaqahs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  period TEXT NOT NULL DEFAULT '2026/2027',
  teacher_id TEXT REFERENCES teachers(id),
  musyrif_id TEXT REFERENCES teachers(id),
  description TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_halaqahs_teacher ON halaqahs(teacher_id);

CREATE TABLE IF NOT EXISTS students (
  student_id TEXT PRIMARY KEY,
  id_santri TEXT NOT NULL UNIQUE,
  user_id TEXT UNIQUE REFERENCES users(id),
  nisn TEXT,
  nama_santri TEXT NOT NULL,
  jenis_kelamin TEXT NOT NULL CHECK(jenis_kelamin IN ('L', 'P')),
  tempat_lahir TEXT,
  tanggal_lahir TEXT,
  alamat TEXT,
  no_hp TEXT,
  nama_ayah TEXT,
  nama_ibu TEXT,
  kontak_wali TEXT,
  tahun_masuk INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'aktif' CHECK(status IN ('aktif', 'alumni', 'nonaktif', 'keluar')),
  kelas_id TEXT REFERENCES academic_classes(id),
  halaqah_id TEXT REFERENCES halaqahs(id),
  foto_file_id TEXT REFERENCES files(id),
  target_juz INTEGER NOT NULL DEFAULT 30,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT,
  updated_by TEXT,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_students_id_santri ON students(id_santri);
CREATE INDEX IF NOT EXISTS idx_students_kelas ON students(kelas_id);
CREATE INDEX IF NOT EXISTS idx_students_halaqah ON students(halaqah_id);
CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);

CREATE TABLE IF NOT EXISTS parents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  occupation TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS parent_students (
  id TEXT PRIMARY KEY,
  parent_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students(student_id) ON DELETE CASCADE,
  relationship TEXT NOT NULL DEFAULT 'Wali',
  is_primary INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  UNIQUE (parent_user_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_parent_students_parent ON parent_students(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_parent_students_student ON parent_students(student_id);

CREATE TABLE IF NOT EXISTS student_class_history (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  academic_class_id TEXT NOT NULL REFERENCES academic_classes(id),
  academic_year_id TEXT REFERENCES academic_years(id),
  start_date TEXT NOT NULL,
  end_date TEXT,
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_class_history_student ON student_class_history(student_id);

CREATE TABLE IF NOT EXISTS student_halaqah_history (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  period TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT,
  notes TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_halaqah_history_student ON student_halaqah_history(student_id);

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Umum' CHECK(category IN ('Umum', 'Diniyah', 'Muatan Lokal')),
  kkm INTEGER NOT NULL DEFAULT 75,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teacher_assignments (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES teachers(id),
  module TEXT NOT NULL,
  academic_class_id TEXT REFERENCES academic_classes(id),
  halaqah_id TEXT REFERENCES halaqahs(id),
  subject_id TEXT REFERENCES subjects(id),
  academic_year_id TEXT REFERENCES academic_years(id),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  academic_class_id TEXT NOT NULL REFERENCES academic_classes(id),
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  teacher_id TEXT NOT NULL REFERENCES teachers(id),
  semester_id TEXT REFERENCES semesters(id),
  day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 1 AND 7),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  room TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_schedules_class ON schedules(academic_class_id);

CREATE TABLE IF NOT EXISTS diniyah_schedules (
  id TEXT PRIMARY KEY,
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT REFERENCES teachers(id),
  activity_name TEXT NOT NULL,
  day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 1 AND 7),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  location TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_diniyah_schedules_halaqah ON diniyah_schedules(halaqah_id);

CREATE TABLE IF NOT EXISTS academic_grades (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  academic_class_id TEXT NOT NULL REFERENCES academic_classes(id),
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  semester_id TEXT NOT NULL REFERENCES semesters(id),
  teacher_id TEXT REFERENCES teachers(id),
  tugas_score REAL NOT NULL DEFAULT 0,
  uts_score REAL NOT NULL DEFAULT 0,
  uas_score REAL NOT NULL DEFAULT 0,
  final_score REAL NOT NULL DEFAULT 0,
  predicate TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT,
  updated_by TEXT,
  UNIQUE (student_id, academic_class_id, subject_id, semester_id)
);
CREATE INDEX IF NOT EXISTS idx_grades_student ON academic_grades(student_id);
CREATE INDEX IF NOT EXISTS idx_grades_class ON academic_grades(academic_class_id);

CREATE TABLE IF NOT EXISTS tahfizh_settings (
  id TEXT PRIMARY KEY,
  weight_quality REAL NOT NULL DEFAULT 0.6,
  weight_fluency REAL NOT NULL DEFAULT 0.4,
  fluency_points_json TEXT NOT NULL,
  quality_categories_json TEXT NOT NULL,
  badges_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS tahfizh_setoran (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT NOT NULL REFERENCES teachers(id),
  setoran_date TEXT NOT NULL,
  setoran_time TEXT NOT NULL,
  juz INTEGER NOT NULL CHECK(juz BETWEEN 1 AND 30),
  surah_name TEXT NOT NULL,
  ayat_start INTEGER NOT NULL,
  ayat_end INTEGER NOT NULL,
  quality_score REAL NOT NULL,
  fluency_level TEXT NOT NULL,
  points_earned INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_setoran_student ON tahfizh_setoran(student_id);
CREATE INDEX IF NOT EXISTS idx_setoran_halaqah ON tahfizh_setoran(halaqah_id);
CREATE INDEX IF NOT EXISTS idx_setoran_date ON tahfizh_setoran(setoran_date);

CREATE TABLE IF NOT EXISTS tahfizh_assessments (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT NOT NULL REFERENCES teachers(id),
  period TEXT NOT NULL,
  juz_tested INTEGER NOT NULL,
  score REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'Lulus',
  notes TEXT,
  assessed_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leaderboard_cache (
  student_id TEXT PRIMARY KEY REFERENCES students(student_id) ON DELETE CASCADE,
  halaqah_id TEXT REFERENCES halaqahs(id),
  kelas_id TEXT REFERENCES academic_classes(id),
  total_setoran INTEGER NOT NULL DEFAULT 0,
  total_points INTEGER NOT NULL DEFAULT 0,
  avg_score REAL NOT NULL DEFAULT 0,
  badge_name TEXT NOT NULL DEFAULT 'Pemula',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tahsin_progress (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT REFERENCES teachers(id),
  assessment_date TEXT NOT NULL,
  level TEXT NOT NULL,
  page_or_section TEXT NOT NULL,
  achievement TEXT NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_tahsin_student ON tahsin_progress(student_id);

CREATE TABLE IF NOT EXISTS iqro_progress (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT REFERENCES teachers(id),
  assessment_date TEXT NOT NULL,
  jilid INTEGER NOT NULL CHECK(jilid BETWEEN 1 AND 6),
  page INTEGER NOT NULL,
  achievement TEXT NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_iqro_student ON iqro_progress(student_id);

CREATE TABLE IF NOT EXISTS tilawah_progress (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT REFERENCES teachers(id),
  assessment_date TEXT NOT NULL,
  juz INTEGER NOT NULL CHECK(juz BETWEEN 1 AND 30),
  surah_name TEXT NOT NULL,
  page_or_ayat TEXT NOT NULL,
  achievement TEXT NOT NULL,
  score REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_tilawah_student ON tilawah_progress(student_id);

CREATE TABLE IF NOT EXISTS arbain_progress (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT REFERENCES teachers(id),
  hadith_number INTEGER NOT NULL CHECK(hadith_number BETWEEN 1 AND 42),
  hadith_title TEXT,
  memorization_status TEXT NOT NULL DEFAULT 'Lulus' CHECK(memorization_status IN ('Belum', 'Proses', 'Lulus', 'Mutqin')),
  fluency TEXT NOT NULL,
  lafaz_accuracy REAL NOT NULL DEFAULT 0,
  assessment_date TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_arbain_student ON arbain_progress(student_id);

CREATE TABLE IF NOT EXISTS tuhfatul_progress (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  halaqah_id TEXT NOT NULL REFERENCES halaqahs(id),
  teacher_id TEXT REFERENCES teachers(id),
  chapter_name TEXT NOT NULL,
  bait_range TEXT NOT NULL,
  lafaz_accuracy REAL NOT NULL DEFAULT 0,
  fluency REAL NOT NULL DEFAULT 0,
  harakat_accuracy REAL NOT NULL DEFAULT 0,
  assessment_date TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_tuhfatul_student ON tuhfatul_progress(student_id);

CREATE TABLE IF NOT EXISTS permission_requests (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  requested_by_user_id TEXT REFERENCES users(id),
  permission_type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  attachment_file_id TEXT REFERENCES files(id),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending', 'Disetujui', 'Ditolak')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_perm_req_student ON permission_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_perm_req_status ON permission_requests(status);

CREATE TABLE IF NOT EXISTS permission_approvals (
  id TEXT PRIMARY KEY,
  permission_request_id TEXT NOT NULL REFERENCES permission_requests(id) ON DELETE CASCADE,
  approver_user_id TEXT NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL CHECK(decision IN ('Disetujui', 'Ditolak')),
  notes TEXT,
  decided_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings_accounts (
  student_id TEXT PRIMARY KEY REFERENCES students(student_id),
  balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS savings_transactions (
  id TEXT PRIMARY KEY,
  transaction_code TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  transaction_date TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('SETOR', 'TARIK', 'REVERSAL')),
  amount INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  description TEXT,
  officer_user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'VALID' CHECK(status IN ('VALID', 'REVERSED')),
  reversed_of_id TEXT REFERENCES savings_transactions(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_savings_tx_student ON savings_transactions(student_id);

CREATE TABLE IF NOT EXISTS bills (
  id TEXT PRIMARY KEY,
  bill_code TEXT NOT NULL UNIQUE,
  student_id TEXT NOT NULL REFERENCES students(student_id),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount > 0),
  paid_amount INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Belum Dibayar' CHECK(status IN ('Belum Dibayar', 'Dibayar Sebagian', 'Lunas', 'Terlambat')),
  created_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bills_student ON bills(student_id);
CREATE INDEX IF NOT EXISTS idx_bills_status ON bills(status);

CREATE TABLE IF NOT EXISTS bill_payments (
  id TEXT PRIMARY KEY,
  payment_code TEXT NOT NULL UNIQUE,
  bill_id TEXT NOT NULL REFERENCES bills(id),
  student_id TEXT NOT NULL REFERENCES students(student_id),
  amount INTEGER NOT NULL CHECK(amount > 0),
  payment_method TEXT NOT NULL DEFAULT 'Tunai',
  payment_date TEXT NOT NULL,
  notes TEXT,
  officer_user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bill_payments_bill ON bill_payments(bill_id);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  updated_at TEXT NOT NULL,
  updated_by TEXT
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  student_id TEXT REFERENCES students(student_id),
  channel TEXT NOT NULL DEFAULT 'in_app',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  delivery_status TEXT NOT NULL DEFAULT 'sent',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  username TEXT,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details_json TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);

CREATE TABLE IF NOT EXISTS login_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  username TEXT NOT NULL,
  success INTEGER NOT NULL,
  reason TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_logs_created ON login_logs(created_at);
