# ArsipCloud — Cloud Document Manager

Aplikasi manajemen dokumen berbasis web yang dirancang untuk memenuhi seluruh komponen wajib Final Project Cloud Computing dengan biaya layanan cloud seminimal mungkin (Rp 0 pada kuota gratis Azure for Students / Free Tier).

## Pemetaan Komponen Tugas

| Komponen Wajib | Implementasi di ArsipCloud |
| :--- | :--- |
| **Cloud Architecture** | Monolith ringan Node.js/Express terhubung ke PostgreSQL dan Azure Blob Storage melalui HTTPS |
| **Cloud Security** | Login/Register (`bcryptjs`), sesi `JWT HttpOnly`, kontrol akses **RBAC** (`admin` vs `user`), header keamanan HTTP, secret via environment variables |
| **Cloud Storage** | **Azure Blob Storage** (private container `documents`) + **PostgreSQL** untuk metadata; otomatis fallback ke `./data/blobs` & SQLite saat dijalankan lokal tanpa Azure |
| **Virtualization** | `Dockerfile` (`node:24-alpine`, non-root user, healthcheck) siap deploy ke **Azure Container Apps** (scale-to-zero) atau `docker-compose.yml` |
| **Azure Subscription** | Siap jalan di Azure Container Apps + Azure Storage Account dalam satu Resource Group via `deploy/azure-deploy.sh` |
| **Resource Management** | Halaman **Resource Cloud** menampilkan Resource Group, region, driver aktif, CPU, memori proses (RSS/Heap), dan uptime |
| **Konsep Tambahan (MapReduce)** | Modul `src/mapreduce.js` menjalankan fase **Map** (worker paralel per batch dokumen), **Shuffle & Group**, dan **Reduce** untuk merangkum frekuensi kata serta distribusi ukuran arsip |

## Arsitektur Sistem

```mermaid
flowchart LR
    U[Browser Pengguna] -->|HTTPS / TLS| ACA[Azure Container Apps - Docker Node.js]
    subgraph RG[Azure Resource Group: rg-arsipcloud]
        ACA -->|JWT & RBAC + MapReduce| ACA
        ACA -->|Upload / Download Private Blob| BLOB[(Azure Blob Storage)]
        ACA -->|Metadata User & Dokumen| DB[(PostgreSQL / SQLite)]
    end
```

## Cara Menjalankan Secara Lokal (Tanpa Akun Azure)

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

## Menjalankan dengan Docker & PostgreSQL

```bash
docker compose up --build
```

Untuk menghubungkan ke Azure Blob Storage secara lokal, isi `AZURE_STORAGE_CONNECTION_STRING` di file `.env` (lihat `.env.example`).

## Deploy ke Microsoft Azure

1. Push container image ke GitHub Container Registry (`ghcr.io`) agar tidak perlu menyewa Azure Container Registry.
2. Login Azure CLI (`az login`), lalu jalankan skrip pada `deploy/azure-deploy.sh` untuk membuat Resource Group, Storage Account private container, Container Apps Environment, dan aplikasi dengan HTTPS publik otomatis.
3. Jika memakai Azure Database for PostgreSQL (atau Neon/Supabase free tier), set secret `DATABASE_URL` pada environment variable Container App.
