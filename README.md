# AN-NAMA' SUPER APP — Integrated Education Management System

Sistem informasi pendidikan dan manajemen pesantren terpadu untuk **Ma'had An-Nama'**. Dibangun menggunakan arsitektur modern **React + TypeScript + Vite + Tailwind CSS + Hono + SQLite / Cloudflare D1 + R2**.

## Fitur Inti & Arsitektur Data

1. **ID Santri Permanen & Pemisahan Username**:
   - `id_santri` (contoh: `MAN-2026-0001`) adalah identitas bisnis permanen untuk seluruh relasi transaksi.
   - `username` adalah kolom login akun pengguna yang terpisah dari `id_santri` dan dapat diubah oleh admin tanpa memengaruhi riwayat santri.
2. **Pemisahan Kelas Akademik & Halaqah Diniyah**:
   - Kelas Akademik (`VII`–`XII`) digunakan untuk jadwal pelajaran formal, nilai, dan rapor.
   - Halaqah Diniyah digunakan untuk Tahfizh, Tahsin, Iqro, Tilawah, Hadits Arba'in, dan Tuhfatul Athfal.
   - Riwayat perpindahan kelas (`student_class_history`) dan halaqah (`student_halaqah_history`) tersimpan penuh.
3. **Akun Orang Tua Multi-Santri & Student Switcher**:
   - Relasi `parent_students` many-to-many menghubungkan satu akun orang tua ke beberapa anak.
   - Orang tua dapat berpindah profil anak langsung dari header tanpa logout.
   - Seluruh API memvalidasi kepemilikan `student_id` di server untuk mencegah akses tidak sah.
4. **RBAC Granular**:
   - 15 role standar + role dinamis dengan verifikasi hak akses (`module:action`) di backend pada setiap endpoint.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Aplikasi berjalan pada `http://localhost:3000`. Database SQLite lokal otomatis dibuat di `data/annama.db` menggunakan migrasi `database/migrations/0001_init.sql`.

Saat pertama kali dibuka, halaman **First-Time Setup** akan muncul untuk membuat akun Super Admin pertama dan mengunci inisialisasi secara otomatis.

Lihat panduan lengkap instalasi dan deployment Cloudflare di [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
