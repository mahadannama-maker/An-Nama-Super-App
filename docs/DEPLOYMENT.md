# Panduan Instalasi, Migrasi & Deployment Cloudflare

## 1. Prasyarat
- Node.js v22+
- Akun GitHub & Cloudflare
- Wrangler CLI (`npm install -g wrangler`)

## 2. Konfigurasi Environment
Salin `.env.example` menjadi `.env` untuk pengembangan lokal (jangan commit `.env` ke GitHub):
- `SESSION_SECRET`: String acak kuat untuk keamanan sesi.
- `APP_URL`: URL aplikasi aktif.
- `WHATSAPP_API_URL` & `WHATSAPP_API_TOKEN`: Opsional untuk integrasi notifikasi WhatsApp perizinan.

## 3. Setup Cloudflare D1 & R2
1. Login ke Cloudflare:
   ```bash
   wrangler login
   ```
2. Buat database D1:
   ```bash
   wrangler d1 create annama-db
   ```
   Salin `database_id` yang dihasilkan ke dalam file `wrangler.toml`.
3. Buat bucket R2 untuk penyimpanan lampiran & foto:
   ```bash
   wrangler r2 bucket create annama-files
   ```
4. Jalankan migrasi skema ke D1:
   ```bash
   wrangler d1 migrations apply annama-db --remote
   ```

## 4. Deployment Worker API & Pages Frontend
1. Deploy backend Hono ke Cloudflare Workers:
   ```bash
   npm run cf:deploy
   ```
2. Build & deploy frontend ke Cloudflare Pages:
   ```bash
   npm run build
   wrangler pages deploy dist --project-name=annama-super-app
   ```

## 5. GitHub Actions Otomatis
Tambahkan repository secrets di GitHub (`CLOUDFLARE_API_TOKEN` dan `CLOUDFLARE_ACCOUNT_ID`). Setiap push ke branch `main` akan menjalankan typecheck, build, migrasi D1, serta deploy otomatis via `.github/workflows/deploy.yml`.

## 6. First-Time Setup Super Admin
1. Buka URL aplikasi yang baru di-deploy.
2. Sistem otomatis mendeteksi belum adanya Super Admin dan menampilkan halaman **First-Time Setup**.
3. Isi nama lembaga, username Super Admin, dan password kuat (minimal 8 karakter).
4. Setelah selesai, halaman setup terkunci permanen.

## 7. Backup & Restore
Administrator dengan izin `database:export` dapat mengunduh snapshot JSON seluruh tabel melalui menu **Sistem → Database & Backup**, atau melakukan snapshot native D1 melalui `wrangler d1 export annama-db --remote --output=backup.sql`.
