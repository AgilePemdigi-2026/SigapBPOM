<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/sigap-logo-v2-dark.png">
  <img src="docs/assets/sigap-logo-v2.png" alt="SIGAP — Sistem Informasi dan Gerbang Aduan Publik" width="360">
</picture>

<p><strong>AI Voice Agent untuk layanan HaloBPOM</strong><br>
Jawaban instan bersumber resmi untuk masyarakat, antrean yang hanya berisi kasus yang benar-benar butuh petugas.</p>

<p>
  <img alt="Sprint" src="https://img.shields.io/badge/sprint-3%20aktif-0B5CAD">
  <img alt="Versi" src="https://img.shields.io/badge/versi-0.1.0-0B2A5B">
  <img alt="Astro" src="https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-3ECF8E?logo=supabase&logoColor=white">
  <img alt="ElevenLabs" src="https://img.shields.io/badge/STT%2FTTS-ElevenLabs-111111">
</p>

<p>
  <a href="#fitur">Fitur</a> ·
  <a href="#arsitektur">Arsitektur</a> ·
  <a href="#tech-stack-dan-alasannya">Tech Stack</a> ·
  <a href="#skema-database">Database</a> ·
  <a href="#memulai">Memulai</a> ·
  <a href="#aturan-kontribusi">Kontribusi</a>
</p>

</div>

---

SIGAP adalah AI Voice Agent untuk kanal layanan HaloBPOM milik Badan Pengawas Obat dan Makanan (BPOM). Masyarakat menekan tombol **"Telepon CS AI"** di situs HaloBPOM, lalu berbicara langsung dengan agen suara yang:

- menjawab **legalitas produk** (nomor izin edar dan status izin) dari data registrasi resmi BPOM;
- menjawab **pertanyaan edukasi** obat dan makanan dari basis pengetahuan, selalu dengan sumber rujukan;
- **mencatat pengaduan** produk sampai lengkap, lalu menerbitkan nomor tiket;
- **meneruskan ke petugas** pertanyaan yang butuh penilaian manusia, misalnya nasihat medis, dengan tiket eskalasi.

Petugas HaloBPOM memakai dashboard web untuk memantau layanan secara live, membaca transkrip, menangani pengaduan sampai tiket ditutup, mengelola basis pengetahuan, dan mengunduh laporan.

<div align="center">
  <img src="docs/assets/sigi.png" alt="Sigi, burung raja-udang biru kehijauan yang sedang menyimak lewat headset" width="176">
  <p><strong>Sigi</strong> · Maskot asisten suara SIGAP</p>
</div>

## Daftar Isi

- [Latar Belakang](#latar-belakang)
- [Pengguna](#pengguna)
- [Fitur](#fitur)
- [Alur Pengguna](#alur-pengguna)
- [Arsitektur](#arsitektur)
- [Tech Stack dan Alasannya](#tech-stack-dan-alasannya)
- [Skema Database](#skema-database)
- [Aturan Bisnis](#aturan-bisnis)
- [Target Kinerja](#target-kinerja)
- [Rencana Rilis](#rencana-rilis)
- [Struktur Repo](#struktur-repo)
- [Memulai](#memulai)
- [Aturan Kontribusi](#aturan-kontribusi)

## Latar Belakang

HaloBPOM melayani informasi dan pengaduan lewat telepon 1500533, pesan, surel, dan media sosial. Banyak pertanyaan sebenarnya bisa dijawab dari data publik seperti cekbpom.pom.go.id, tetapi penelepon tetap menghubungi petugas. Akibatnya:

- pertanyaan rutin mengantre bersama pengaduan yang benar-benar butuh penilaian manusia;
- pengaduan masuk dengan data tidak lengkap sehingga petugas perlu bolak-balik menghubungi pelapor;
- percakapan dan tindak lanjut tidak terekam secara terstruktur.

SIGAP menjawab pertanyaan rutin secara instan dari sumber resmi, sehingga antrean petugas hanya berisi kasus yang memang butuh manusia.

**Di luar cakupan versi 1:** nasihat medis otomatis, keputusan tindak lanjut pengaduan secara otomatis, integrasi telepon PSTN 1500533 (akses hanya lewat browser), manajemen akun petugas, dan bahasa selain Indonesia.

## Pengguna

| Pengguna | Karakteristik | Akses |
|---|---|---|
| Penelepon | Masyarakat umum dengan literasi digital beragam, tanpa login. Menu suara dibuat hanya dua pilihan dengan bahasa sehari-hari. | Publik |
| Petugas HaloBPOM | Pegawai BPOM yang memakai dashboard setiap hari kerja. | Login email dan password |
| Petugas berhak ekspor | Sebagian petugas yang boleh mengunduh laporan. | Login + flag `hak_ekspor` |

## Fitur

Versi pertama mencakup delapan use case dari SRS v1.0, ditambah tampilan status AI Agent di dashboard.

| Kode | Use case | Pengguna | Ringkasan |
|---|---|---|---|
| UC-01 | Menanyakan Informasi Produk | Penelepon | Cek legalitas lewat tool calling, jawaban edukasi bersumber, eskalasi ke petugas |
| UC-02 | Menyampaikan Pengaduan Produk | Penelepon | Kumpulkan nama produk, kronologi, nama, dan nomor telepon, lalu terbitkan tiket |
| UC-03 | Melakukan Login Dashboard | Petugas | Login, kunci akun setelah 3 kali gagal, sesi berakhir setelah 30 menit idle |
| UC-04 | Memantau Layanan | Petugas | Ringkasan statistik, panggilan berjalan live, antrean tiket eskalasi, status AI Agent |
| UC-05 | Membaca Transkrip Percakapan | Petugas | Riwayat per periode, transkrip dengan data pribadi tersamarkan, catatan pemeriksaan |
| UC-06 | Menangani Pengaduan | Petugas | Telaah, jadwal pemeriksaan, tanggapan resmi, tutup tiket, lalu hubungi pelapor lewat WhatsApp atau telepon (ADR 0006) |
| UC-07 | Mengelola Basis Pengetahuan | Petugas | Tambah materi bersumber, nonaktifkan tanpa hapus permanen, graf pengetahuan |
| UC-08 | Merekap dan Mengunduh Laporan | Petugas | Rekap per periode, unduh PDF atau CSV bagi petugas berhak ekspor |

Status pengaduan berjalan berjenjang: **Belum Ditelaah → Sedang Ditelaah → Menunggu Pemeriksaan → Tanggapan Disusun → Selesai**, dengan cabang **Diteruskan ke Instansi Lain** untuk pengaduan di luar kewenangan BPOM.

Halaman yang dibangun:

| Halaman | Rute | UC |
|---|---|---|
| Halaman Publik HaloBPOM + Panel Percakapan Suara | `/homepage` | UC-01, UC-02 |
| Login Petugas | `/login` | UC-03 |
| Ringkasan Layanan | `/ringkasan` | UC-04 |
| Panggilan Berjalan | `/panggilan-berjalan` | UC-04 |
| Tiket Eskalasi | `/tiket-eskalasi` | UC-04 |
| Riwayat Percakapan + Detail Transkrip | `/riwayat-percakapan` | UC-05 |
| Daftar Pengaduan + Detail Pengaduan | `/pengaduan` | UC-06 |
| Basis Pengetahuan | `/basis-pengetahuan` | UC-07 |
| Rekap dan Laporan | `/rekap-laporan` | UC-08 |

## Alur Pengguna

Penelepon membuka halaman publik, menekan "Telepon CS AI", dan mengizinkan mikrofon. Agen memutar menu "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." Ucapan penelepon dan jawaban agen tampil di transkrip langsung, sehingga penelepon dengan gangguan pendengaran tetap bisa membaca jawabannya.

```mermaid
flowchart TD
  A[Halaman publik HaloBPOM] --> B[Tekan Telepon CS AI]
  B --> C{Izin mikrofon}
  C -->|Ditolak| C1[Pesan cara mengaktifkan mikrofon]
  C -->|Diizinkan| D[Menu: 1 informasi, 2 pengaduan]
  D -->|1| E[Sebut produk atau pertanyaan]
  E --> F{Jenis pertanyaan}
  F -->|Legalitas| G[Tool cek registrasi BPOM]
  G --> G1[Nomor izin edar dan status]
  F -->|Edukasi| H[Cari basis pengetahuan]
  H --> H1[Jawaban dan sumber]
  F -->|Butuh petugas| I[Minta nomor telepon]
  I --> I1[Tiket eskalasi ESK]
  F -->|Di luar topik| J[Pesan di luar cakupan]
  D -->|2| K[Kumpulkan 4 data pengaduan]
  K --> K1[Tiket pengaduan ADU]
  I1 --> L[Antrean petugas]
  K1 --> L
  L --> M[Petugas login dan menangani di dashboard]
```

## Arsitektur

SIGAP memakai arsitektur berlapis:

1. **Presentasi (Astro).** Halaman publik dengan panel panggilan suara dan dashboard petugas.
2. **Layanan suara.** *Voice Gateway*, layanan Node kecil, melayani satu giliran percakapan per permintaan HTTPS. Selama penelepon bicara, panel mengalirkan audio mikrofon lewat WebSocket Secure langsung ke ElevenLabs Speech-to-Text realtime, dengan token sekali pakai dari gateway. Teks finalnya dikirim ke gateway, yang meneruskannya ke Hermes Agent lalu mengirim balik jawaban per kalimat beserta suara MP3 dari ElevenLabs Text-to-Speech. Percakapan bersifat half-duplex ([ADR 0003](docs/decisions/0003-transport-audio-per-giliran.md)).
3. **Agen AI.** Hermes Agent menjalankan model GPT dan menyusun jawaban. Gateway menjalankan tool SIGAP atas nama agen: `cek_registrasi_bpom` (langsung ke cekbpom.pom.go.id) dan `cari_basis_pengetahuan`. Alur pengaduan dan eskalasi berjalan di gateway tanpa AI dan menerbitkan tiket lewat Edge Functions.
4. **Backend (Supabase).** Edge Functions menjadi lapisan control untuk gateway (tiket, transkrip, panggilan aktif, katalog materi) dan untuk login serta simpan materi dari dashboard. Postgres menyimpan seluruh data dengan Row Level Security, pgvector menyimpan indeks RAG, dan Auth menangani sesi petugas. Dashboard membaca data lewat server Astro dengan token petugas, dan halaman Panggilan Berjalan memperbarui datanya dengan polling setiap 5 detik.

```mermaid
flowchart LR
  subgraph Browser
    P[Astro: halaman publik + panel suara]
    D[Astro: dashboard petugas]
  end
  subgraph VPS
    W[Server Astro + /api]
    G[Voice Gateway]
    H[Hermes Agent + GPT]
  end
  subgraph Supabase
    EF[Edge Functions: control]
    DB[(Postgres + RLS + pgvector)]
    AU[Auth]
  end
  P -- giliran HTTPS NDJSON, suara MP3 --> G
  P -- audio WSS, STT realtime --> EL[ElevenLabs]
  G -- STT unggahan, TTS --> EL
  G -- teks --> H
  G -- scraping --> CB[cekbpom.pom.go.id]
  G -- tiket, transkrip, panggilan aktif, katalog --> EF
  D -- HTTPS --> W
  W -- login, simpan materi --> EF
  W -- PostgREST, token petugas --> DB
  W -- sesi --> AU
  W -- kesehatan --> G
  EF --> DB
```

Kode dipisah menurut pola **Boundary, Control, Entity** (NFR-18):

| Lapisan | Isi di SIGAP |
|---|---|
| Boundary | Halaman dan komponen Astro, endpoint Edge Functions |
| Control | Modul use case di Edge Functions dan layanan agen, misalnya `PengaduanController` dan `BasisPengetahuanController` |
| Entity | Tabel Postgres beserta enum status dan constraint |

Semua layanan eksternal (cekbpom, LLM, STT, TTS, embedding) diakses lewat **adapter** yang punya implementasi produksi dan implementasi tiruan (mock). Dengan begitu penyedia bisa diganti tanpa menyentuh kode use case, dan tim tetap bisa mengembangkan serta mendemokan sistem walaupun akses resmi cekbpom belum tersedia.

## Tech Stack dan Alasannya

Keputusan lengkap ada di [ADR 0001](docs/decisions/0001-stack.md).

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Frontend | **Astro + TypeScript** | Halaman dirender di server, bagian interaktif (panel suara, tabel live, formulir) memakai *island*. Halaman publik tetap ringan untuk masyarakat dengan perangkat beragam, dashboard cukup interaktif tanpa harus menjadi SPA penuh. Cocok untuk tim dengan pengalaman menengah. |
| Backend | **Supabase** | Satu platform menyediakan semua yang dibutuhkan dashboard: Postgres, Auth untuk sesi petugas, Realtime untuk dashboard live (UC-04), Storage untuk berkas laporan (UC-08), dan Edge Functions untuk aturan bisnis. Jauh lebih sedikit kode dibanding membangun backend sendiri. |
| Database | **Postgres + pgvector + RLS** | Data layanan bersifat relasional (percakapan, tiket, pengaduan, tanggapan), dan status butuh constraint yang ketat. pgvector membuat indeks RAG berada di database yang sama dengan materinya, sehingga materi yang dinonaktifkan langsung tidak ikut dicari. Row Level Security menjaga akses di tingkat baris. |
| Agen AI | **Hermes Agent + model GPT (langganan)** | Mendukung pengenalan maksud, RAG, dan *tool calling*. Tool calling penting karena status legalitas produk wajib berasal dari data registrasi, tidak boleh dibangkitkan model (NFR-7). |
| STT dan TTS | **ElevenLabs API** | STT realtime lewat WebSocket dan TTS streaming membantu mengejar target jawaban ≤ 3 detik ([ADR 0003](docs/decisions/0003-transport-audio-per-giliran.md)). Belum ada data uji yang menunjukkan penyedia lain lebih akurat untuk bahasa Indonesia. |
| Deployment | **VPS Linux di Indonesia (Docker + Caddy)** | Menjalankan Astro, Voice Gateway, dan Hermes Agent. Caddy menjadi reverse proxy HTTPS ([ADR 0004](docs/decisions/0004-caddy-reverse-proxy.md)). VPS demo saat ini belum berada di Indonesia (issue #30). |

### Mengapa Astro, bukan framework JavaScript lain?

Halaman publik HaloBPOM harus ringan di ponsel, sedangkan dashboard petugas butuh komponen interaktif. Astro melayani keduanya dari satu proyek.

1. **JavaScript hanya untuk bagian interaktif.** Dengan *islands*, halaman dikirim sebagai HTML statis. Hanya panel suara, tabel live, dan formulir yang membawa JavaScript, jadi halaman cepat dimuat di ponsel (NFR-3).
2. **Tidak tumpang tindih dengan Supabase.** Auth, database, realtime, storage, dan aturan bisnis sudah ada di Supabase. Astro cukup menjadi lapisan tampilan (*Boundary* di pola BCE).
3. **Sesi diperiksa di server.** Dengan SSR, otorisasi dilakukan sebelum halaman dikirim, bukan dengan menyembunyikan menu (PROJECT_RULES bagian 5).
4. **Bebas memilih library UI.** Island bisa ditulis dengan `.astro`, React, Svelte, atau Vue.
5. **Mudah dipelajari, TypeScript bawaan.** Komponen `.astro` pada dasarnya HTML + CSS + skrip, dan satu bahasa dipakai dari halaman sampai Edge Functions.

| Framework | Kenapa tidak dipilih untuk SIGAP |
|---|---|
| Next.js (React) | Fitur full-stack-nya tumpang tindih dengan Supabase. Mengirim runtime React ke setiap halaman, dan model server/client component menambah kompleksitas yang tidak dibutuhkan. |
| React + Vite (SPA) | Semua halaman dirender di browser, sehingga halaman publik lebih berat dan pemeriksaan sesi baru terjadi setelah JavaScript termuat. |
| Nuxt (Vue) / SvelteKit | Sama-sama framework full-stack yang bagus, tetapi lapisan server-nya juga tumpang tindih dengan Supabase. Keunggulan islands Astro untuk halaman publik yang ringan tidak didapat secara bawaan. |
| Angular | Terlalu berat untuk ukuran proyek dan durasi tiga sprint. Kurva belajarnya paling curam. |

Kelemahan Astro yang disadari: bagian yang sangat interaktif tetap butuh komponen island, dan pembaruan live dari Supabase Realtime harus ditangani di dalam island tersebut. Untuk ukuran SIGAP, hal ini masih sepadan dengan keuntungan halaman yang ringan.

**Alternatif yang dipertimbangkan:**

- *Backend kustom (Laravel, sesuai SRS yang menyebut Behat).* Ditolak karena autentikasi, realtime, dan penyimpanan berkas harus dibangun sendiri, padahal Supabase sudah menyediakannya.
- *Penyedia STT/TTS lain.* Belum ada hasil uji akurasi bahasa Indonesia yang lebih baik dari ElevenLabs.

**Konsekuensi yang harus ditangani:**

- Penguncian akun setelah tiga kali gagal (REQ-3.5) tidak ada bawaan di Supabase Auth, jadi dibuat sendiri lewat Edge Function login.
- Setiap tabel wajib dijaga Row Level Security. Kunci `service_role` hanya dipakai di sisi server.
- Model GPT diakses lewat langganan, jadi syarat layanan dan kuotanya harus dipastikan. Bila tidak memadai, cukup ganti adapter LLM ke OpenAI API.
- SRS mensyaratkan data disimpan di Indonesia (UU No. 27 Tahun 2022 tentang PDP). Supabase belum punya region Indonesia (terdekat Singapura), jadi sebelum produksi lokasi data harus dikonfirmasi ke dosen atau BPOM, atau Supabase di-self-host di server Indonesia.
- Behat (PHP) tidak cocok dengan stack TypeScript, jadi skenario Gherkin dijalankan dengan Cucumber.js dan Playwright ([ADR 0002](docs/decisions/0002-kerangka-uji-penerimaan.md)).

## Skema Database

Database adalah Postgres milik Supabase. Migrasi dikelola lewat Supabase CLI.

### Akun dan identitas

| Tabel | Kolom utama | Catatan |
|---|---|---|
| `petugas` | `id uuid` (sama dengan `auth.users`), `nama`, `hak_ekspor boolean`, `gagal_login int`, `terkunci_sampai timestamptz` | Email dan hash password disimpan Supabase Auth di `auth.users`. Menyimpan penghitung gagal login untuk penguncian akun. Fungsi helper `is_petugas()` dipakai kebijakan RLS seluruh tabel dashboard. |
| `penelepon` | `id uuid`, `no_telp`, `nama_pelapor`, `nik_pelapor` (nullable) | Hanya dibuka oleh Edge Functions. Dashboard membaca view `penelepon_tersamar` yang mengembalikan nama dan nomor yang sudah disamarkan. |

### Percakapan

| Tabel | Kolom utama | Catatan |
|---|---|---|
| `percakapan` | `id`, `penelepon_id` (nullable), `waktu_mulai`, `waktu_selesai`, `jenis_interaksi` enum (`informasi_produk`, `pengaduan`), `status_penyelesaian` enum (`berjalan`, `selesai_ai`, `dieskalasi`, `tiket_terbit`, `pengaduan_tidak_lengkap`, `terputus`), `tahap_ai`, `topik`, `ringkasan` | Satu baris per sesi panggilan. Diindeks pada `waktu_mulai` dan `status_penyelesaian`. |
| `ucapan` | `percakapan_id`, `urutan`, `pembicara` enum (`sistem`, `penelepon`), `teks`, `detik_ke` | Transkrip per baris ucapan. |
| `log_tool` | `percakapan_id`, `nama_tool`, `durasi_ms`, `berhasil`, `waktu` | Rekam pemanggilan tool agen untuk halaman AI Agent. |

### Tiket dan penanganan pengaduan

| Tabel | Kolom utama | Catatan |
|---|---|---|
| `tiket` | `id`, `no_tiket` (unik, `ADU-xxxx` atau `ESK-xxxx`), `jenis` enum (`pengaduan`, `eskalasi`), `percakapan_id`, `ringkasan`, `status` enum (`belum_ditelaah`, `sedang_ditelaah`, `menunggu_pemeriksaan`, `tanggapan_disusun`, `selesai`, `diteruskan`), `tgl_terbit` | Constraint mencegah tiket berpindah ke `selesai` tanpa baris tanggapan (BR-2). |
| `pengaduan` | `id`, `tiket_id` (nullable), `percakapan_id`, `nama_produk`, `kronologi`, `kelengkapan boolean`, `tgl_pengaduan` | `tiket_id` kosong bila panggilan berakhir sebelum data lengkap. |
| `hasil_telaah` | `tiket_id`, `petugas_id`, `keputusan` enum (`telaah_dokumen`, `pemeriksaan_lapangan`, `bukan_kewenangan`), `catatan`, `tgl_telaah` | |
| `jadwal_pemeriksaan` | `tiket_id`, `tgl_pemeriksaan`, `unit_pelaksana`, `status` | |
| `tanggapan` | `tiket_id`, `petugas_id`, `isi`, `tgl_tanggapan` | |
| `notifikasi` | `tiket_id`, `status_kirim` enum, `tgl_kirim`, `dihubungi_oleh` | Catatan kontak tindak lanjut: belum atau sudah dihubungi lewat WhatsApp atau telepon (ADR 0006). |
| `catatan_pemeriksaan` | `percakapan_id`, `petugas_id`, `isi` (not null), `waktu` | Catatan petugas saat membaca transkrip. |

### Basis pengetahuan (RAG)

| Tabel | Kolom utama | Catatan |
|---|---|---|
| `materi_pengetahuan` | `id`, `judul` (not null), `isi`, `kategori`, `rujukan_sumber` (not null), `status` enum (`aktif`, `tidak_aktif`), `diperbarui_oleh`, `tgl_pemutakhiran` | Materi tidak pernah dihapus permanen (BR-5). |
| `materi_potongan` | `materi_id`, `urutan`, `teks`, `embedding vector(1536)` | Indeks HNSW. Pencarian hanya mengambil potongan dari materi berstatus aktif. |

### Diagram relasi

```mermaid
erDiagram
  petugas ||--o{ hasil_telaah : membuat
  petugas ||--o{ tanggapan : menyusun
  petugas ||--o{ catatan_pemeriksaan : menulis
  petugas ||--o{ materi_pengetahuan : memperbarui
  penelepon ||--o{ percakapan : melakukan
  percakapan ||--o{ ucapan : berisi
  percakapan ||--o| tiket : memicu
  percakapan ||--o| pengaduan : menghasilkan
  percakapan ||--o{ log_tool : mencatat
  percakapan ||--o{ catatan_pemeriksaan : memiliki
  tiket ||--o| pengaduan : mengidentifikasi
  tiket ||--o{ hasil_telaah : ditelaah
  tiket ||--o{ jadwal_pemeriksaan : dijadwalkan
  tiket ||--o{ tanggapan : ditanggapi
  tiket ||--o{ notifikasi : memicu
  materi_pengetahuan ||--o{ materi_potongan : diindeks
```

## Aturan Bisnis

| Kode | Aturan |
|---|---|
| BR-1 | Tiket pengaduan hanya terbit setelah nama produk, kronologi, nama, dan nomor telepon lengkap. |
| BR-2 | Tiket tidak bisa ditutup sebelum tanggapan resmi tersimpan. |
| BR-3 | Pengaduan di luar kewenangan BPOM berstatus "Diteruskan ke Instansi Lain" dan tidak lanjut ke tahap berikutnya. |
| BR-4 | Setiap materi basis pengetahuan wajib punya rujukan sumber. |
| BR-5 | Materi usang dinonaktifkan, tidak dihapus permanen. |
| BR-6 | Permintaan ulang nama produk paling banyak dua kali. |
| BR-7 | Kandidat produk yang disebutkan paling banyak tiga. |
| BR-8 | Hanya petugas berhak ekspor yang bisa mengunduh laporan. |

Batasan keselamatan: agen tidak memberi nasihat medis (NFR-6), tidak menyebut status legalitas tanpa hasil tool (NFR-7), dan tidak mengambil keputusan tindak lanjut pengaduan (NFR-9).

## Target Kinerja

| Aspek | Target | Kode |
|---|---|---|
| Jawaban suara mulai setelah penelepon selesai bicara | ≤ 3 detik pada 95% interaksi | NFR-1 |
| Pencarian data registrasi produk | ≤ 5 detik | NFR-2 |
| Muat halaman dashboard (10 Mbps) | ≤ 3 detik | NFR-3 |
| Panggilan serentak | ≥ 50 | NFR-4 |
| Rekap satu bulan | ≤ 10 detik | NFR-5 |
| Ketersediaan selama jam layanan | ≥ 99% | NFR-16 |

## Rencana Rilis

Total 24 poin dalam tiga sprint. **Sprint aktif: Sprint 3 (mulai Minggu 13).**

> **Kerjakan hanya backlog sprint aktif.** Fitur sprint berikutnya tidak boleh dikerjakan lebih awal, termasuk halaman, tabel database, maupun data tiruannya. Menu untuk UC yang belum masuk sprint cukup berupa halaman placeholder. Aturan lengkap ada di [PROJECT_RULES bagian 9](docs/PROJECT_RULES.md#9-batas-lingkup-sprint-wajib).

| Sprint | Fitur | Fokus teknis |
|---|---|---|
| 1 | UC-01 Informasi Produk, UC-03 Login, UC-07 Basis Pengetahuan | Pipeline suara end-to-end, tool calling cekbpom, RAG dan indeks, autentikasi, kerangka dashboard |
| 2 | UC-02 Pengaduan, UC-04 Memantau Layanan | Dialog pengumpulan data bertahap, register pengaduan dan tiket, dashboard live |
| 3 | UC-05 Transkrip, UC-06 Menangani Pengaduan, UC-08 Laporan | Masking data pribadi, mesin status pengaduan, tindak lanjut WhatsApp, ekspor PDF/CSV |

## Struktur Repo

```
.
├── .githooks/            # hook commit-msg dan pre-push bersama tim
├── .github/              # template pull request (wajib isi Sprint dan Task)
├── docs/
│   ├── decisions/        # Architecture Decision Records (ADR)
│   ├── panduan/          # panduan pengguna dashboard petugas (draf)
│   ├── prd/              # PRD, features.json, tasks.json, spec per fitur (F1, F2, F3, ...)
│   ├── reference/        # PRD rinci: REQ, NFR, BR, kamus pesan, label tombol dan field
│   ├── source/           # SRS v1.0 dan Sprint Planning (docx)
│   ├── assets/           # logo SIGAP
│   ├── api.md            # kontrak endpoint Astro /api dan Voice Gateway /voice
│   └── PROJECT_RULES.md  # aturan proyek yang mengikat semua kontributor
├── features/             # skenario Gherkin per UC dan langkahnya (ADR 0002)
├── knowledge/            # korpus dokumen BPOM untuk RAG Voice Gateway
├── public/               # aset statis, termasuk AudioWorklet transkrip live
├── scripts/
│   ├── seed-materi.ts    # membuat supabase/seed_materi.sql dari knowledge/
│   └── setup-hooks.sh    # mengaktifkan .githooks
├── src/
│   ├── components/       # komponen Astro, termasuk panel suara
│   ├── layouts/          # layout dasar dan dashboard
│   ├── lib/              # control, adapter, dan data tiruan
│   ├── pages/            # halaman publik dan dashboard, serta endpoint api/
│   ├── styles/           # CSS global
│   └── middleware.ts     # pemeriksaan sesi petugas di server untuk semua route dashboard
├── supabase/             # migrasi, Edge Functions, tes basis data (lihat supabase/README.md)
└── voice-gateway/        # Voice Gateway Node: giliran suara, tool agen, alur pengaduan dan eskalasi
```

## Memulai

Panduan instalasi ini disusun bertahap. Langkah 1 dan 2 cukup untuk melihat halaman publik dan dashboard. Langkah 3 menjalankan stack lengkap seperti di CI, dan langkah 4 menambahkan suara serta AI asli.

### Prasyarat

| Perangkat | Dipakai untuk | Wajib |
|---|---|---|
| Git dan Node.js 22.22 atau lebih baru (syarat Astro 7) beserta npm | Semua langkah | Ya |
| Docker Desktop atau Docker Engine | Supabase lokal (langkah 3) | Untuk stack lengkap |
| [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) | Basis data, Auth, dan Edge Functions lokal (langkah 3) | Untuk stack lengkap |
| Google Chrome | Uji penerimaan `@ui` lewat browser | Untuk `npm run test:bdd:ui` |
| Kunci API ElevenLabs dan endpoint Hermes Agent | Suara dan jawaban AI asli (langkah 4) | Opsional |

### 1. Clone dan pasang dependensi

```bash
git clone https://github.com/AgilePemdigi-2026/SigapBPOM.git
cd SigapBPOM
bash scripts/setup-hooks.sh
npm install
```

`setup-hooks.sh` wajib dijalankan sekali setelah clone agar hook commit dan push aktif.

### 2. Mode cepat tanpa Supabase

Halaman publik dan dashboard berjalan dengan sesi dan data tiruan. Akun demo tertera di halaman login.

```bash
SIGAP_SESI=tiruan npm run dev
```

Buka `http://localhost:4321/homepage` untuk halaman publik dan `http://localhost:4321/login` untuk dashboard. Panel suara membutuhkan Voice Gateway (langkah 3 atau 4). Di server pengembangan, `http://localhost:4321/homepage?demo=produk-tunggal` memutar contoh percakapan tanpa gateway. Nama contoh lainnya ada di `src/lib/mock/transkripTiruan.ts`.

### 3. Stack lokal lengkap

Urutan ini sama dengan job `supabase` di CI. Jalankan setiap perintah di terminal terpisah.

1. **Supabase lokal.** Seed memuat akun uji `petugas@halobpom.go.id` (password ada di `supabase/seed.sql`).

   ```bash
   supabase start
   supabase db reset
   supabase status -o env
   ```

   Catat `API_URL` dan `ANON_KEY` dari keluaran perintah terakhir.

2. **Edge Functions.** Salin `supabase/functions/.env.example` menjadi `supabase/functions/.env`, isi misalnya `SIGAP_KUNCI_INTERNAL=kunci-uji-lokal` dan `SIGAP_KUNCI_LOGIN=kunci-login-lokal`, lalu:

   ```bash
   supabase functions serve --env-file supabase/functions/.env
   ```

3. **Voice Gateway** (port 8090). Tanpa kunci ElevenLabs dan Hermes, cekbpom dan jawaban AI dilayani server tiruan yang dinyalakan skenario uji di port 8091:

   ```bash
   PORT=8090 SUPABASE_URL=http://127.0.0.1:54321 SIGAP_KUNCI_INTERNAL=kunci-uji-lokal KORPUS_DIR=knowledge \
     PENGETAHUAN_VEKTOR=1 CEKBPOM_AKTIF=1 CEKBPOM_BASE_URL=http://127.0.0.1:8091 HERMES_URL=http://127.0.0.1:8091 \
     node voice-gateway/server.mjs
   ```

4. **Dashboard.** `SUPABASE_URL` dan `SUPABASE_ANON_KEY` harus ada di environment proses, bukan hanya di `.env`:

   ```bash
   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<ANON_KEY dari langkah 1> SIGAP_KUNCI_LOGIN=kunci-login-lokal \
     VOICE_GATEWAY_URL=http://127.0.0.1:8090 npm run dev
   ```

   Dev server meneruskan `/voice/*` ke gateway di port 8090. Login memakai akun seed dari langkah 1.

Di Windows (PowerShell), isi environment dengan `$env:NAMA="nilai"` sebelum perintahnya.

### 4. Suara dan AI asli

Salin `voice-gateway/.env.example` menjadi `voice-gateway/.env`, lalu isi `ELEVENLABS_API_KEY`, `HERMES_URL`, `HERMES_API_KEY`, `SUPABASE_URL`, dan `SIGAP_KUNCI_INTERNAL`. Isi juga `CEKBPOM_AKTIF=1` tanpa `CEKBPOM_BASE_URL` agar data diambil dari cekbpom.pom.go.id. Jalankan gateway dengan:

```bash
node --env-file=voice-gateway/.env voice-gateway/server.mjs
```

Mode AI lokal (Ollama) dijelaskan di [Menyiapkan provider AI lokal](#menyiapkan-provider-ai-lokal-adr-0007).

### 5. Menjalankan pengujian

```bash
npm test                 # uji unit
npm run test:bdd         # uji penerimaan lapisan control
npm run test:bdd:ui      # skenario SRS Lampiran F lewat browser, butuh stack langkah 3
npx supabase test db     # uji basis data pgTAP, butuh Supabase lokal
```

Rincian uji `@ui` (variabel tambahan, laporan HTML di `test-results/bdd-ui/laporan.html`, dan mode tiruan) ada di [features/README.md](features/README.md).

### 6. Deploy

- **Dashboard:** `Dockerfile` di root (`docker build -t sigap-web . && docker run -p 4321:4321 --env-file .env sigap-web`). Coolify memakai berkas yang sama.
- **Voice Gateway:** `voice-gateway/Dockerfile`, dijalankan bersama dashboard dengan Docker Compose dan Caddy sebagai reverse proxy HTTPS di VPS ([ADR 0004](docs/decisions/0004-caddy-reverse-proxy.md)).
- **Supabase Cloud:** migrasi diterapkan otomatis lewat integrasi GitHub saat merge ke `main`. Langkah deploy Edge Functions, secret, dan indeks materi ada di [supabase/README.md](supabase/README.md).

### Perintah npm

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan di `http://localhost:4321`. `/voice/*` diteruskan ke Voice Gateway lokal di port 8090 |
| `npm run build` | Build produksi ke folder `dist/`. Servernya dijalankan dengan `node dist/server/entry.mjs` |
| `npm run preview` | Menjalankan hasil build secara lokal |
| `npm test` | Unit test lapisan control, adapter, dan Voice Gateway |
| `npm run test:bdd` | Uji penerimaan Gherkin di `features/` (cekbpom tiruan) |
| `npm run test:bdd:ui` | Skenario `@ui` SRS Lampiran F lewat browser, butuh stack lokal penuh |
| `npm run test:bdd:live` | Skenario `@live`: scraping cekbpom.pom.go.id asli |

Astro berjalan dalam mode server (adapter Node), dan `src/middleware.ts` memeriksa sesi petugas sebelum halaman dashboard dikirim. Membuka halaman dashboard tanpa login mengarah ke `/login`. Login memakai Supabase Auth lewat Edge Function `login`. `SIGAP_SESI=tiruan` hanya berlaku di pengembangan lokal dan diabaikan di build produksi. Cara menjalankan stack lokal penuh (Supabase, Edge Functions, Voice Gateway, dashboard) ada di [features/README.md](features/README.md).

### Variabel environment

Setiap variabel beserta keterangannya tercatat di berkas contoh. Nilainya hanya placeholder, dan berkas `.env` tidak pernah di-commit.

| Berkas | Dipakai oleh | Cara memuat |
|---|---|---|
| [`.env.example`](.env.example) | Server Astro (dashboard) | Environment proses, misalnya diisi di shell atau `environment` docker compose |
| [`voice-gateway/.env.example`](voice-gateway/.env.example) | Voice Gateway | Environment proses: `node --env-file=voice-gateway/.env voice-gateway/server.mjs` saat lokal, daftar `environment` docker compose di VPS |
| [`supabase/functions/.env.example`](supabase/functions/.env.example) | Edge Functions | `supabase functions serve --env-file supabase/functions/.env` saat lokal, `supabase secrets set` di cloud |

Variabel Voice Gateway untuk pilihan provider AI (UC-04, [ADR 0007](docs/decisions/0007-provider-ai-lokal.md)):

| Variabel | Keterangan |
|---|---|
| `HERMES_LOKAL_URL` | Profil Hermes `sigap-lokal`, misalnya `http://host.docker.internal:8643`. Kosong berarti mode Lokal langsung mengucapkan pesan AI lokal tidak aktif lalu dieskalasi |
| `HERMES_LOKAL_API_KEY` | Kunci API server profil lokal, berbeda dari `HERMES_API_KEY` |
| `HERMES_LOKAL_MODEL` | Nama model yang dikirim ke profil lokal (bawaan `sigap-hermes`) |
| `HERMES_LOKAL_BATAS_WAKTU_MS` | Batas waktu jawaban profil lokal (bawaan 20000) |
| `OLLAMA_URL` | Alamat Ollama untuk pemeriksaan kesehatan `GET /api/tags` setiap 30 detik. Kosong berarti AI Lokal "Belum terpantau" |
| `OLLAMA_PERIKSA_MS` | Jarak pemeriksaan Ollama (bawaan 30000), hanya dipersingkat untuk uji @ui di CI |
| `AI_PROVIDER_BAWAAN` | Provider pemilih tiruan (`cloud` atau `lokal`) bila Supabase tidak dikonfigurasi. Tidak dipakai di produksi |

### Menyiapkan provider AI lokal (ADR 0007)

Mode Lokal memakai profil Hermes kedua yang hanya bicara ke Ollama di PC lokal, jadi isi percakapan yang dikirim ke model tidak keluar ke penyedia LLM cloud. STT dan TTS tetap memakai ElevenLabs di kedua mode.

1. **PC lokal (Ollama).** Pasang Ollama, lalu `ollama pull qwen3:8b` (mode thinking dimatikan di profil). Atur environment sistem `OLLAMA_HOST=0.0.0.0` dan `OLLAMA_KEEP_ALIVE=-1` agar model tetap di VRAM, lalu restart Ollama. Windows Firewall hanya mengizinkan port 11434 dari rentang Tailscale `100.64.0.0/10`; port ini tidak boleh terbuka ke internet karena Ollama tidak punya autentikasi.
2. **Tailscale.** Pasang Tailscale di PC lokal dan VPS dalam satu tailnet, lalu pastikan VPS menjangkau `http://<ip-tailscale-pc>:11434/api/tags`.
3. **Profil Hermes `sigap-lokal` di VPS.** Salin konfigurasi profil `sigap-cloud` (prompt, skill, tool) ke profil baru di port 8643 dengan `provider: custom`, `base_url: http://<ip-tailscale-pc>:11434/v1`, model `qwen3:8b`, tanpa `fallback_model`, tanpa kunci OpenAI, OpenRouter, atau kunci cloud lain, dan dengan kunci API server sendiri.
4. **Voice Gateway.** Isi `HERMES_LOKAL_URL`, `HERMES_LOKAL_API_KEY`, dan `OLLAMA_URL=http://<ip-tailscale-pc>:11434` di environment service voice, lalu deploy ulang gateway dan Edge Function `provider-ai` ([supabase/README.md](supabase/README.md)).
5. **Hak petugas.** Beri `petugas.hak_atur_ai = true` lewat Supabase Studio kepada petugas yang boleh mengganti provider di halaman Pantau AI Agent.

## Aturan Kontribusi

Baca [docs/PROJECT_RULES.md](docs/PROJECT_RULES.md) sebelum berkontribusi. Ringkasannya:

- **Sumber kebenaran** adalah `docs/prd/` dan `docs/reference/PRD-rinci.md`, di bawah SRS v1.0. Perubahan kebutuhan masuk ke PRD lebih dulu, baru kode menyusul.
- **Teks UI dan pesan sistem** harus persis seperti kamus pesan di PRD rinci.
- **Branch** memakai pola `<tipe>/<kode-uc>-<deskripsi>`, misalnya `feat/uc-03-login-dashboard`. `main` hanya diubah lewat PR dengan minimal satu reviewer.
- **Commit** memakai Conventional Commits dalam bahasa Inggris, misalnya `feat(uc-03): lock account after three failed login attempts`.
- **Setiap perubahan** harus bisa ditelusuri ke kode kebutuhan (REQ, NFR, BR) di deskripsi PR dan nama test.
- **Tanpa rahasia di repo.** Semua kredensial lewat environment variable.
- **Ikuti sprint.** Setiap PR menyebut `Sprint:` dan `Task:` dari `docs/prd/tasks.json`, sesuai template PR. PR yang menyentuh UC di luar sprint aktif ditolak, dan ide di luar task dicatat sebagai isu.

## Dokumen Terkait

- [PRD](docs/prd/PRD.md) dan spec fitur: [F1](docs/prd/specs/F1.md), [F2](docs/prd/specs/F2.md), [F3](docs/prd/specs/F3.md)
- [PRD rinci](docs/reference/PRD-rinci.md): REQ, NFR, BR, kamus pesan sistem
- ADR: [0001 Stack Teknologi](docs/decisions/0001-stack.md), [0002 Kerangka Uji Penerimaan Gherkin](docs/decisions/0002-kerangka-uji-penerimaan.md), [0003 Transport Audio per Giliran](docs/decisions/0003-transport-audio-per-giliran.md), [0004 Caddy sebagai Reverse Proxy](docs/decisions/0004-caddy-reverse-proxy.md)
- Kontrak API: [endpoint Astro dan Voice Gateway](docs/api.md), [Edge Functions](supabase/README.md)
- [Panduan dashboard petugas](docs/panduan/panduan-dashboard-petugas.md) (draf, SRS 2.6 butir 1)
- Bantuan "Telepon CS AI" (SRS 2.6 butir 2): bagian "TELEPON CS AI, LALU PILIH LAYANAN" di halaman `/homepage`
- [Aturan Proyek](docs/PROJECT_RULES.md)
- SRS v1.0 dan Sprint Planning di [docs/source/](docs/source/)

---

<div align="center">
  <img src="docs/assets/sigap-mark.png" alt="SIGAP" width="48"><br>
  <sub>SIGAP · Kelompok 2 PPL Praktikum I4 · S1 Sistem Informasi, FST Universitas Airlangga</sub>
</div>
