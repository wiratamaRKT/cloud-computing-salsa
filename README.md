# ArsipCloud — Cloud Document Manager

Aplikasi manajemen dokumen berbasis web yang di-deploy ke **Vercel + Supabase** (100% gratis tanpa kartu kredit) serta dilengkapi **Dockerfile** dan workflow **GitHub Container Registry (GHCR)** untuk containerization.

## Pemetaan Komponen Tugas

| Komponen Wajib | Implementasi di ArsipCloud |
| :--- | :--- |
| **Cloud Architecture** | Monolith ringan Node.js/Express terhubung ke Supabase PostgreSQL dan Supabase Storage melalui HTTPS |
| **Cloud Security** | Login/Register (`bcryptjs`), sesi `JWT HttpOnly`, kontrol akses **RBAC** (`admin` vs `user`), header keamanan HTTP, secret via environment variables |
| **Cloud Storage** | **Supabase Storage** (bucket private `documents`) + **Supabase PostgreSQL** untuk metadata; otomatis fallback ke `./data/blobs` & SQLite saat dijalankan lokal |
| **Virtualization** | `Dockerfile` (`node:24-alpine`, non-root user, healthcheck), `docker-compose.yml`, serta auto-build image ke GHCR via `.github/workflows/docker.yml` |
| **Cloud Platform & Demo** | Berjalan online di **Vercel** + **Supabase** (sesuai alternatif Cloud Platform & Hosting pada Slide 6) |
| **Resource Management** | Halaman **Resource Cloud** menampilkan provider cloud, region, driver aktif, CPU, memori proses (RSS/Heap), dan uptime |
| **Konsep Tambahan (MapReduce)** | Modul `src/mapreduce.js` menjalankan fase **Map** (worker paralel per batch dokumen), **Shuffle & Group**, dan **Reduce** untuk merangkum frekuensi kata serta distribusi ukuran arsip |

## Arsitektur Sistem

```mermaid
flowchart LR
    U[Browser Pengguna] -->|HTTPS / TLS| APP[Vercel Serverless / Docker Container]
    APP -->|JWT & RBAC + MapReduce| APP
    APP -->|Upload / Download Private Object| OBJ[(Supabase Storage)]
    APP -->|Metadata User & Dokumen| DB[(Supabase PostgreSQL / SQLite)]
```

## Cara Menjalankan Secara Lokal

Prasyarat: Node.js 24+ (menggunakan modul `node:sqlite` bawaan untuk mode lokal).

```bash
npm install
npm start
```

Buka `http://localhost:3000`. Pada boot pertama, sistem otomatis membuat folder `data/` dan mengisi data awal.

### Akun Demo Bawaan

| Peran | Email | Kata Sandi | Hak Akses |
| :--- | :--- | :--- | :--- |
| `admin` | `admin@arsipcloud.id` | `admin123` | Lihat/unduh/hapus semua dokumen, kelola peran pengguna, jalankan MapReduce, pantau Resource Cloud |
| `user` | `salsa@arsipcloud.id` | `user123` | Unggah, unduh, dan hapus dokumen pribadi, jalankan MapReduce pada dokumen sendiri, pantau Resource Cloud |

## Verifikasi Otomatis

```bash
npm test
```

## Deploy Produksi (Vercel + Supabase)

1. **Siapkan Supabase (Database + Object Storage)**:
   - Buat project gratis di [supabase.com](https://supabase.com).
   - Buka **Connect → Session pooler** → copy connection string ke `DATABASE_URL`.
   - Buka **Project Settings → Data API** → copy **Project URL** ke `SUPABASE_URL`.
   - Buka **Project Settings → API Keys → View legacy API keys** → copy key **`service_role`** ke `SUPABASE_SERVICE_ROLE_KEY`.
2. **Deploy di Vercel**:
   - Login ke [vercel.com](https://vercel.com) menggunakan GitHub → **Add New... → Project** → pilih repo ini (`api/index.js` dan `vercel.json` sudah siap).
   - Pada bagian **Environment Variables**, isi: `NODE_ENV`, `JWT_SECRET`, `SUPABASE_STORAGE_BUCKET`, `DATABASE_URL`, `SUPABASE_URL`, dan `SUPABASE_SERVICE_ROLE_KEY`.
   - Klik **Deploy** untuk memperoleh URL HTTPS publik (`https://...vercel.app`).
