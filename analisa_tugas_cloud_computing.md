# Analisa Tugas Client: Final Project Cloud Computing

## 1. Ringkasan Umum Tugas

Tugas ini adalah **Final Project (Tugas Individu)** untuk mata kuliah **Cloud Computing** dengan fokus utama **Implementasi Aplikasi dan Layanan Cloud Computing**.

Inti tantangan dari tugas ini adalah membangun satu aplikasi utuh yang **benar-benar berjalan dan memanfaatkan layanan cloud**, bukan sekadar aplikasi lokal yang dijalankan di `localhost` atau XAMPP. Mahasiswa (client) dituntut untuk menyelesaikan tiga tahapan utama:

1. **Rancang** — Membuat rancangan dan diagram arsitektur cloud.
2. **Implementasi** — Membangun aplikasi dan mengintegrasikannya dengan layanan cloud nyata.
3. **Demo** — Membuktikan secara langsung bahwa aplikasi berjalan online dan layanan cloud aktif digunakan.

---

## 2. Bedah Komponen Wajib & Keterkaitan Materi Kuliah

### A. Enam Komponen Wajib (Harus Ditunjukkan)

Setiap proyek wajib membuktikan keberadaan dan fungsi dari enam komponen berikut:

| No | Komponen Wajib | Bentuk Implementasi yang Diminta | Catatan Teknis |
| :--- | :--- | :--- | :--- |
| 1 | **Cloud Architecture** | Diagram alur aplikasi | Menunjukkan alur komunikasi dari pengguna (client) ke server/container, database, storage, dan layer keamanan. |
| 2 | **Cloud Security** | Login & hak akses | Minimal mencakup autentikasi (login/register) dan otorisasi berbasis peran (misal Admin vs User), plus HTTPS/SSL serta pengelolaan environment variable/secret. |
| 3 | **Cloud Storage** | Simpan data di cloud (Distributed Storage) | Data aplikasi tersimpan di database cloud dan/atau object storage (misal Azure Blob Storage untuk file/gambar, Azure Database for MySQL/PostgreSQL). |
| 4 | **Virtualization** | VM atau Container | Aplikasi di-deploy menggunakan Virtual Machine (misal Azure VM) atau Container (Docker / Azure Container Apps / Azure Container Instances). |
| 5 | **Azure Subscription** | Demo layanan Azure | Wajib menunjukkan penggunaan layanan aktif di portal Microsoft Azure (bukan hanya teori). |
| 6 | **Resource Management** | Kelola resource cloud | Menunjukkan pengelolaan resource di cloud seperti Resource Group, konfigurasi spesifikasi (CPU/RAM), monitoring metrik, atau pengaturan akses/biaya. |

### B. Materi Perkuliahan & Demo Konsep Tambahan

Selain empat materi inti yang otomatis melekat pada enam komponen di atas (*Cloud architecture & security*, *Distributed storage*, *Virtualization*, dan *Azure & resource management*), client **wajib memilih minimal satu (1) konsep tambahan** untuk didemokan. Slide secara eksplisit menyebutkan bahwa konsep tambahan ini **dapat berupa implementasi sederhana, simulasi, atau demonstrasi**.

| Opsi Konsep Tambahan | Gambaran Singkat | Tingkat Kerumitan untuk Demo | Ide Implementasi Praktis |
| :--- | :--- | :--- | :--- |
| **Data Streaming** | Pengiriman dan pemrosesan data secara real-time/berkelanjutan. | Rendah – Menengah | Fitur live monitoring/notifikasi real-time menggunakan WebSocket, Server-Sent Events (SSE), atau Azure Event Hubs (sangat cocok untuk tema *Smart Agriculture* atau *Disaster Info*). |
| **MapReduce** | Pemrosesan data skala besar dengan memecah tugas (*Map*) lalu menggabungkan hasil (*Reduce*). | Rendah – Menengah | Modul analitik/rekapitulasi data batch di backend (misal menghitung total stok, rata-rata nilai, atau statistik laporan dengan simulasi paralel/worker). Cocok untuk *Big Data Analytics* atau *Inventory/Academic System*. |
| **Data Virtualization** | Menggabungkan beberapa sumber data berbeda ke dalam satu tampilan terpadu tanpa menyalin data fisiknya. | Menengah | Dashboard yang menarik dan menggabungkan data secara langsung dari 2 sumber berbeda (misal database SQL + API eksternal / storage JSON) dalam satu tampilan API/UI. |
| **Distributed Shared Memory** | Memori bersama yang diakses oleh beberapa node/instance aplikasi secara terdistribusi. | Menengah – Tinggi | Penggunaan in-memory cache terdistribusi seperti Redis (misal Azure Cache for Redis) untuk berbagi session atau cache data antar container/instance. |

---

## 3. Analisis Bobot Penilaian & Strategi Prioritas

Berikut rincian bobot penilaian resmi dari materi tugas (Total 100%):

| Komponen Penilaian | Bobot | Kategori Prioritas |
| :--- | :---: | :--- |
| Konsep Cloud Computing | 20% | Sangat Tinggi |
| Implementasi Azure | 20% | Sangat Tinggi |
| Arsitektur & layanan cloud | 15% | Tinggi |
| Security & resource management | 15% | Tinggi |
| Fungsionalitas aplikasi | 15% | Tinggi |
| Presentasi & demonstrasi | 10% | Menengah |
| Dokumentasi | 5% | Pendukung |
| **Total** | **100%** | |

### Insight Penting untuk Pengerjaan

1. **70% nilai berasal dari aspek Cloud & Azure**, bukan dari kompleksitas fitur aplikasi. Fungsionalitas aplikasi hanya berbobot 15%. Artinya, aplikasi tidak perlu terlalu rumit atau banyak modul, asalkan fungsional, rapi, dan seluruh layanan cloud-nya benar-benar aktif serta bisa dibuktikan.
2. **Microsoft Azure wajib dipakai, jangan dilewatkan.** Meski pada slide teknologi disebutkan opsi lain (AWS, Google Cloud, Firebase, Supabase), **Microsoft Azure ditulis "diutamakan"**, menjadi syarat wajib di komponen *Azure Subscription*, dan memegang bobot **20% tersendiri** pada rubrik penilaian. Jika hanya memakai Firebase/Supabase tanpa Azure, client berisiko kehilangan hingga 20% nilai.
3. **Bukti live lebih penting daripada teori.** Slide teknologi menekankan: *"Pilih layanan yang dapat dibuktikan penggunaannya saat demonstrasi."* Jadi pastikan saat demo nanti client bisa membuka portal Azure (menunjukkan Resource Group, VM/Container, Storage, dan metrik monitoring) sekaligus membuka URL aplikasi yang berjalan live.

---

## 4. Analisis Pilihan Tema & Stack Teknologi

### A. Pilihan Tema Project

Client diminta memilih satu tema berikut (atau mengusulkan tema lain selama menerapkan konsep Cloud Computing):

1. **Smart Agriculture** — Monitoring pertanian.
2. **Academic System** — Data mahasiswa & nilai.
3. **Inventory System** — Stok barang online.
4. **Disaster Info** — Pelaporan bencana.
5. **Document Manager** — Simpan & kelola dokumen.
6. **Big Data Analytics** — Olah & visualisasi data.

**Rekomendasi tema paling efisien untuk dikerjakan:**
- **Document Manager** atau **Inventory System**: Sangat natural untuk memamerkan **Cloud Storage** (upload/download dokumen atau foto produk ke Azure Blob Storage), **Cloud Security** (role Admin & User), serta mudah ditambahkan demo **MapReduce** (rekapitulasi data) atau **Data Virtualization**.
- **Smart Agriculture** atau **Disaster Info**: Sangat cocok jika ingin mengambil demo **Data Streaming** (simulasi sensor suhu/kelembaban atau feed laporan bencana real-time yang masuk ke dashboard).

### B. Pilihan Teknologi yang Disarankan di Slide

- **Cloud Platform**: Microsoft Azure (diutamakan); alternatif/pendamping: AWS, Google Cloud, Firebase, Supabase.
- **App Development**:
  - Frontend: HTML / CSS / JavaScript (bisa framework modern atau vanilla yang ringan).
  - Backend: PHP / Python / Node.js.
  - Database: MySQL / PostgreSQL.
- **Deployment**: Virtual Machine (VM), Container (Docker), atau Cloud hosting / platform deployment.

> **Saran Arsitektur Paling Aman & Praktis:**
> Bungkus aplikasi (misal Node.js/Python/PHP + Frontend) ke dalam **Docker Container**, lalu deploy ke **Azure VM** atau **Azure Container Apps** (memenuhi poin *Virtualization* + *Azure Subscription*). Simpan data terstruktur di **Azure Database for MySQL/PostgreSQL** (atau database di dalam container/cloud DB) dan file unggahan di **Azure Blob Storage** (memenuhi *Cloud Storage / Distributed Storage*). Kelola semua resource dalam satu **Azure Resource Group** agar mudah didemokan pada poin *Resource Management*.

---

## 5. Daftar Deliverables & Kriteria Kelulusan (Final Check)

### A. Lima Item yang Harus Dikumpulkan

1. **Source Code** — File program lengkap (disarankan rapi dengan README dan `Dockerfile` jika memakai container).
2. **URL Aplikasi** — Link aplikasi online yang aktif dan bisa diakses melalui internet.
3. **Arsitektur** — Diagram arsitektur cloud yang jelas dan sesuai implementasi nyata.
4. **Demo** — Bukti aplikasi berjalan (live demo dan/atau rekaman/screenshot bukti layanan cloud aktif).
5. **Presentasi** — Materi/slide penjelasan project untuk dipaparkan oleh client.

### B. Syarat Mutlak Keberhasilan (Final Check)

Project dinyatakan berhasil apabila memenuhi tiga kriteria berikut:
- Aplikasi dapat diakses secara publik melalui internet.
- Data benar-benar tersimpan di cloud dan dapat diambil kembali dari cloud.
- Keamanan (*Cloud Security*) dan pengelolaan resource (*Resource Management*) dapat dijelaskan dengan baik oleh client.

**Peringatan Keras dari Soal:** Menjalankan aplikasi hanya di `localhost` / XAMPP **belum memenuhi** syarat implementasi cloud.

---

## 6. Hal yang Perlu Diklarifikasi ke Client Sebelum Mulai

Sebelum menyepakati ruang lingkup kerja, estimasi waktu, dan biaya dengan client, pastikan menanyakan poin-poin berikut:

1. **Ketersediaan Akun Microsoft Azure**: Apakah client sudah memiliki akun **Azure for Students** (gratis menggunakan email kampus) atau Azure Subscription aktif? Ini krusial karena pendaftaran Azure memerlukan verifikasi akun kampus atau kartu pembayaran, dan saat presentasi client perlu login ke portal Azure-nya sendiri.
2. **Pilihan Tema & Konsep Demo Tambahan**: Apakah client sudah punya preferensi dari 6 tema yang tersedia (atau tema usulan sendiri) serta memilih 1 dari 4 demo tambahan (*Data Streaming*, *MapReduce*, *Data Virtualization*, atau *Distributed Shared Memory*)?
3. **Ruang Lingkup Deliverables yang Dipesan**: Apakah client memesan paket lengkap (Source code + Deploy Azure + Diagram Arsitektur + Slide Presentasi + Panduan Demo/Penjelasan), atau hanya bagian teknis (aplikasi + deploy) saja?
4. **Jadwal Deadline & Presentasi**: Kapan tanggal pengumpulan dan jadwal demo di kelas? Ini penting untuk mengatur masa aktif resource Azure agar kredit/kuota tidak habis sebelum hari presentasi.
5. **Preferensi Bahasa Pemrograman**: Apakah client punya preferensi stack (PHP, Python, atau Node.js) agar lebih mudah saat menjelaskan source code ketika sesi tanya jawab dengan dosen?
