export interface LinkedChild {
  student_id: string;
  id_santri: string;
  nama_santri: string;
  kelas_id: string | null;
  kelas_nama: string | null;
  halaqah_id: string | null;
  halaqah_nama: string | null;
  relationship: string;
  is_primary: number;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  roleId: string;
  roleCode: string;
  roleName: string;
  permissions: string[];
  studentId: string | null;
  linkedChildren: LinkedChild[];
  sessionId: string;
}

export interface AppIdentity {
  appName: string;
  institutionName: string;
  description: string;
  footerText: string;
  logoUrl?: string;
}

export interface AppSettings {
  identity?: AppIdentity;
  appearance?: {
    primaryColor: string;
    accentColor: string;
    defaultTheme: 'light' | 'dark';
    sidebarCompactDefault: boolean;
  };
  security?: {
    sessionDurationHours: number;
    maxLoginAttempts: number;
    lockoutMinutes: number;
    minPasswordLength: number;
    allowSelfRegistration: boolean;
  };
  notifications?: {
    whatsappEnabled: boolean;
    whatsappProvider: string;
    adminWhatsappNumber: string;
    templateSubmitted: string;
    templateApproved: string;
    templateRejected: string;
  };
  menus?: Record<string, boolean>;
}

export interface StudentRecord {
  student_id: string;
  id_santri: string;
  user_id: string | null;
  username?: string | null;
  account_active?: number;
  nisn: string | null;
  nama_santri: string;
  jenis_kelamin: 'L' | 'P';
  tempat_lahir: string | null;
  tanggal_lahir: string | null;
  alamat: string | null;
  no_hp: string | null;
  nama_ayah: string | null;
  nama_ibu: string | null;
  kontak_wali: string | null;
  tahun_masuk: number;
  status: 'aktif' | 'alumni' | 'nonaktif' | 'keluar';
  kelas_id: string | null;
  kelas_nama?: string | null;
  grade_level?: string | null;
  halaqah_id: string | null;
  halaqah_nama?: string | null;
  target_juz: number;
  savings_balance?: number;
  total_points?: number;
  badge_name?: string;
}
