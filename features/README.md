# Uji penerimaan BDD (Gherkin)

Skenario penerimaan per use case ditulis dalam Gherkin dan dijalankan dengan Cucumber.js (ADR 0002). Ada tiga jenis:

| Perintah | Isi | Butuh |
|---|---|---|
| `npm run test:bdd` | Skenario control (tanpa tag): langkahnya memanggil lapisan control dengan adapter tiruan | Tidak ada, cepat |
| `npm run test:bdd:ui` | Skenario `@ui`: teks SRS Lampiran F apa adanya, dijalankan lewat browser (Playwright) terhadap dashboard dan panel suara yang sedang berjalan, seperti Behat dengan Mink | Stack lokal di bawah |
| `npm run test:bdd:live` | Skenario `@live`: memanggil layanan luar asli (cekbpom) | Internet |

Skenario control yang ada: UC-01 (cek registrasi dan tool `cek_registrasi_bpom`), UC-05 (Tabel B.6), UC-06 (Tabel B.7), dan UC-08 (Tabel B.9). Langkah dashboard Sprint 3 ditulis seperti SRS ("petugas mengisi", "petugas memilih", "petugas menekan"); aksi setiap tombol berlabel Lampiran B didaftarkan file langkah UC lewat `features/support/dashboard.mjs`. Bila halamannya belum dibuat, elemen Lampiran B (misalnya `TranskripPercakapan` atau `TabelRekapitulasi`) diperiksa dari data yang disiapkan control untuk elemen itu.

Skenario `@belum-tersedia` menunggu bagian yang belum dibuat, sehingga tidak ikut `npm run test:bdd`. Daftarnya bisa dilihat dengan `npx cucumber-js --profile belum` (langkahnya berstatus pending). Tag dicabut begitu bagian itu masuk main. Saat ini tidak ada; skenario SMS tindak lanjut UC-06 diganti skenario WhatsApp manual (ADR 0006).

Skenario `@ui` yang ada: UC-01 (Tabel B.2), UC-02 (Tabel B.3), UC-03 (Tabel B.4), UC-04 (Tabel B.5), UC-05 (Tabel B.6), UC-06 (Tabel B.7), UC-07 (Tabel B.8), dan UC-08 (Tabel B.9).
Skenario Provider AI UC-04 (`features/uc-04-provider-ai.ui.feature`, REQ-4.5) mengatur kondisi perangkat AI lokal di server tiruan port 8091. Pada stack lengkap (langkah di bawah, sama dengan CI) server itu juga menjadi Ollama tiruan: Voice Gateway memeriksa `/api/tags`-nya lewat `OLLAMA_URL` setiap `OLLAMA_PERIKSA_MS`, dan dashboard membaca kesehatan dari gateway lewat `VOICE_GATEWAY_URL=http://127.0.0.1:8090`, jadi feature ini berjalan bersama UC-01 dan UC-02. Langkah kondisi perangkat menunggu sampai `/api/pantau-agent` dashboard melaporkan status AI Lokal yang diminta.

## Menjalankan skenario `@ui`

1. Supabase lokal dengan seed terbaru (akun uji `petugas@halobpom.go.id` dari Tabel B.4 ada di `supabase/seed.sql`):

   ```bash
   supabase start
   supabase db reset
   ```

2. Edge Functions dengan kunci internal lokal. Isi `supabase/functions/.env` (salin dari `.env.example`), misalnya `SIGAP_KUNCI_INTERNAL=kunci-uji-lokal` dan `SIGAP_KUNCI_LOGIN=kunci-login-lokal`, lalu:

   ```bash
   supabase functions serve --env-file supabase/functions/.env
   ```

3. Voice Gateway, dibutuhkan UC-01 dan UC-02. cekbpom dan Hermes dilayani server tiruan (`features/support/tiruan.mjs`) yang dinyalakan skenario UC-01 di port 8091, jadi kunci ElevenLabs dan Hermes tidak perlu. Ucapan yang tidak ada di tabel `the AI agent answers` sengaja dijawab galat. Pengetahuan dicari lewat Edge Function `cari-pengetahuan` (`PENGETAHUAN_VEKTOR=1`), tempat Background UC-01 mengindeks materi rujukannya; jangan jalankan `scripts/indeks-materi.ts` pada database uji, karena materi lain yang terindeks bisa ikut dikutip. Batas tiket harian dilonggarkan karena skenario mengirim nomor telepon yang sama berulang kali:

   ```bash
   PORT=8090 SUPABASE_URL=http://127.0.0.1:54321 SIGAP_KUNCI_INTERNAL=kunci-uji-lokal KORPUS_DIR=knowledge TIKET_HARIAN_PER_NOMOR=1000 TIKET_HARIAN_PER_IP=1000 PENGETAHUAN_VEKTOR=1 CEKBPOM_AKTIF=1 CEKBPOM_BASE_URL=http://127.0.0.1:8091 HERMES_URL=http://127.0.0.1:8091 OLLAMA_URL=http://127.0.0.1:8091 OLLAMA_PERIKSA_MS=500 node voice-gateway/server.mjs
   ```

   Gateway membatasi 30 giliran per 5 menit per IP, dan satu run memakai 27 giliran (UC-01 18, UC-02 9; nomor telepon dibacakan ulang lalu dijawab "Ya"). Sebelum menjalankan ulang dalam 5 menit, mulai ulang gateway.

4. Dashboard. `SUPABASE_URL` dan `SUPABASE_ANON_KEY` harus ada di environment proses (lihat `supabase status -o env`), bukan hanya di `.env`. Batas login per IP dilonggarkan karena satu run login belasan kali. Dev server meneruskan `/voice/*` ke gateway di port 8090, dan `VOICE_GATEWAY_URL` membuat halaman Pantau AI Agent membaca kesehatan dari gateway itu (skenario Provider AI UC-04).

   ```bash
   SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_ANON_KEY=<anon key lokal> SIGAP_KUNCI_LOGIN=kunci-login-lokal LOGIN_PERCOBAAN_MAKS=1000 VOICE_GATEWAY_URL=http://127.0.0.1:8090 npm run dev
   ```

5. Jalankan skenario:

   ```bash
   npm run test:bdd:ui
   ```

   - `SIGAP_UI_URL` mengatur alamat dashboard (bawaan `http://localhost:4321`).
   - Browser yang dipakai adalah Google Chrome yang terpasang. Tanpa Chrome, jalankan `npx playwright install chromium` lalu pakai `PW_CHANNEL=chromium`.
   - `PW_HEADED=1` menampilkan jendela browser selama uji.
   - Setiap langkah tampil di terminal dengan tanda lulus atau gagal, dan laporan HTML tersimpan di `test-results/bdd-ui/laporan.html`.
   - Skenario yang gagal meninggalkan tangkapan layar di `test-results/bdd-ui/`.

Di Windows (PowerShell), environment diisi dengan `$env:NAMA="nilai"` sebelum perintahnya, dan `supabase` harus ada di PATH karena langkah data uji memanggil `supabase db query --local`.

### Tanpa Supabase (mode tiruan)

Skenario yang tidak menyiapkan data lewat Supabase lokal bisa dijalankan dengan sesi dan data tiruan. Isi `SIGAP_SESI=tiruan` untuk dashboard dan untuk Cucumber; login memakai akun demo `src/lib/sesiTiruan.ts`. Langkah yang hanya bisa disiapkan di Supabase (misalnya mencabut `hak_atur_ai`) berstatus skipped. Tanpa Voice Gateway, dashboard bisa membaca `/voice/kesehatan` server tiruan langsung; karena `VOICE_GATEWAY_URL` juga mengarahkan `/voice/*`, cara ini hanya untuk feature Provider AI, bukan UC-01 dan UC-02.

```bash
SIGAP_SESI=tiruan VOICE_GATEWAY_URL=http://127.0.0.1:8091 LOGIN_PERCOBAAN_MAKS=1000 npm run dev
SIGAP_SESI=tiruan npm run test:bdd:ui -- --tags @REQ-4.5
```

Profil `ui` sudah memuat semua `features/**/*.feature`, jadi menyebut satu file saja tidak membatasi run; pakai `--tags`.

## Pemetaan langkah SRS ke browser

Langkah ditulis sama persis dengan SRS (`features/step_definitions/web.steps.mjs`) dan mengikuti cheat sheet Behat/Mink: setiap skenario dimulai dengan `Given I am on the "<url>" page`, prasyarat lain menyusul dengan `And ...`, dan login petugas hanya ada di `Background`. Langkah aksi dan pemeriksaan memakai kosakata cheat sheet (`I go to`, `I press`, `I follow`, `I fill in "x" with "y"`, `I select "x" from "y"`, `I should see "x"`, `I should see "x" in the "y" element`, `I should see the "x" element`, `I should be on "x"`, `the "x" checkbox should (not) be checked`). Langkah persiapan data (`there is an active call`, `the local AI device is down`, `I do not have export permission`, dan sejenisnya) tetap khusus SIGAP; yang ditulis sesudah `Given I am on ...` memuat ulang halaman agar perubahan datanya terbaca.

Beberapa hal tidak bisa dilakukan browser uji secara harfiah:

- Panel suara tidak bisa didengar atau diajak bicara. Ucapan penelepon diketik di kolom `Ketik pertanyaan untuk CS AI` lalu dikirim dengan `I press "Kirim"`; gateway memprosesnya dengan alur yang sama seperti ucapan suara. Setiap kalimat agen juga ditampilkan di transkrip panel, jadi diperiksa dengan `I should see "..." in the "TranskripPercakapan" element`.
- Nomor tiket contoh di SRS (`ADU-0456`, `ESK-0123`) dicocokkan dengan nomor tiket yang benar-benar terbit (`ADU-YYYYMMDD-NNNN`, `ESK-YYYYMMDD-NNNN`).
- `I should see "..."` mencocokkan satu elemen secara persis, dan juga memeriksa teks konfirmasi bawaan browser (`window.confirm`, mis. saat memilih AI Lokal yang sedang tidak aktif), yang disetujui otomatis seperti petugas menekan OK.
- `I select "x" from "y"` juga memilih tombol radio dalam grup berlabel `y` (mis. grup `Provider AI`), dan `the "x" checkbox should be checked` juga berlaku untuk tombol radio, seperti di Mink.

Elemen yang disebut skenario dicari lewat atribut `data-name` sesuai Lampiran B, misalnya `PanelPercakapanSuara`, `KartuStatistikLayanan`, `AntreanTiketEskalasi`, dan `FormulirMateri`. Prasyarat yang tersirat di SRS (petugas sudah login, ada tiket di antrean, ada materi yang akan dihapus, data registrasi cekbpom, jawaban AI) ditulis sebagai `Background`. Data uji disiapkan dan dibersihkan di Supabase lokal.
