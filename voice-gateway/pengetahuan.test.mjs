import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  KatalogMateriSupabase, Korpus, SKOR_MINIMAL, akar, jendela, kunciMateri, labelPeraturan, pesanKutipan, potong, tanggalIndonesia, token, tokenPertanyaan,
} from './pengetahuan.mjs';
import { RiwayatPanggilan } from './percakapan.mjs';

const dok = (judul, nomor, tahun, badan) => `---
title: "${judul}"
nomor: "${nomor}"
tahun: "${tahun}"
bentuk_singkat: "Peraturan BPOM"
source_url: "https://peraturan.bpk.go.id/contoh-${nomor}"
---
# ${judul}
${badan}`;

function korpusUji() {
  const k = new Korpus();
  k.tambah('a.md', dok('Pengawasan Obat yang Sering Disalahgunakan', '12', '2025',
    'Pasal 1 Obat yang sering disalahgunakan meliputi tramadol, triheksifenidil, dan dekstrometorfan. Pasal 2 Apotek wajib mencatat penyerahan obat tersebut.'));
  k.tambah('b.md', dok('Label Gizi Pangan Olahan', '26', '2021',
    'Pasal 1 Informasi nilai gizi wajib dicantumkan pada label pangan olahan. Pasal 2 Tabel gizi memuat energi total, lemak, protein, dan karbohidrat.'));
  return k.selesai();
}

test('akar menyamakan bentuk berimbuhan', () => {
  assert.equal(akar('pendaftaran'), 'daftar');
  assert.equal(akar('mendaftarkan'), 'daftar');
  assert.equal(akar('obat'), 'obat');
});

test('token membuang stopword dan sapaan', () => {
  assert.deepEqual(token('Halo selamat pagi, terima kasih ya'), []);
});

test('potong memecah teks per pasal', () => {
  const p = potong('Pembukaan singkat yang cukup panjang untuk disimpan sebagai potongan. Pasal 1 Isi pasal pertama yang cukup panjang. Pasal 2 Isi pasal kedua yang juga cukup panjang.');
  assert.equal(p.length, 3);
  assert.ok(p[1].startsWith('Pasal 1'));
});

test('cari mengembalikan peraturan yang relevan dengan label nomor dan tahun', () => {
  const [hasil] = korpusUji().cari('obat apa saja yang sering disalahgunakan seperti tramadol', 3, 1);
  assert.equal(hasil.label, 'Peraturan BPOM Nomor 12 Tahun 2025');
  assert.match(hasil.teks, /tramadol/);
});

test('cari paling banyak satu potongan utama per peraturan; tambahan hanya tetangga graf yang ditandai', () => {
  const hasil = korpusUji().cari('label gizi pangan olahan tabel gizi', 3, 0);
  const utama = hasil.filter((h) => !h.perluasan);
  assert.equal(new Set(utama.map((h) => h.judul)).size, utama.length);
  assert.ok(hasil.filter((h) => h.perluasan).every((h) => h.label === hasil[0].label));
});

test('graf: pasal lain dari peraturan kutipan teratas ikut diambil lewat sisi rujukan sama', () => {
  const k = new Korpus();
  k.tambah('suplemen.md', dok('Pengawasan Suplemen Kesehatan', '17', '2019',
    'Pasal 3 Suplemen kesehatan wajib memiliki izin edar sebelum diedarkan. '
    + 'Pasal 9 Izin edar suplemen kesehatan berlaku lima tahun dan dapat diperpanjang. '
    + 'Pasal 20 Label kemasan memuat komposisi bahan.'));
  k.tambah('pangan.md', dok('Label Gizi Pangan Olahan', '26', '2021', 'Pasal 1 Informasi nilai gizi wajib dicantumkan pada label pangan olahan.'));
  k.selesai();
  const hasil = k.cari('izin edar suplemen kesehatan', 3, 1);
  assert.equal(hasil[0].label, 'Peraturan BPOM Nomor 17 Tahun 2019');
  assert.equal(hasil[1].perluasan, true);
  assert.equal(hasil[1].label, hasil[0].label);
  assert.notEqual(hasil[1].teks, hasil[0].teks);
  assert.ok(!hasil.some((h) => /Pasal 20/.test(h.teks)), 'pasal yang tidak menyinggung pertanyaan tidak ikut');
});

test('graf: tetangga di urutan terakhir, tidak menggeser kutipan utama kedua', () => {
  const k = new Korpus();
  k.tambah('suplemen.md', dok('Pengawasan Suplemen Kesehatan', '17', '2019',
    'Pasal 3 Suplemen kesehatan wajib memiliki izin edar sebelum diedarkan. '
    + 'Pasal 9 Izin edar suplemen berlaku lima tahun dan dapat diperpanjang.'));
  k.tambah('obat.md', dok('Registrasi Obat', '24', '2017', 'Pasal 2 Obat wajib memiliki izin edar sebelum diedarkan.'));
  k.selesai();
  // "obat" bukan stopword lagi, jadi pertanyaan uji tanpa "obat" agar dokumen suplemen tetap teratas.
  const hasil = k.cari('izin edar suplemen kesehatan', 3, 0.1);
  assert.deepEqual(hasil.map((h) => [h.judul, Boolean(h.perluasan)]),
    [['Pengawasan Suplemen Kesehatan', false], ['Registrasi Obat', false], ['Pengawasan Suplemen Kesehatan', true]]);
});

test('graf: tanpa kutipan utama tidak ada perluasan, dan tetangga dari materi nonaktif tidak diambil', () => {
  const k = new Korpus();
  const isi = (judul, badan) => dok(judul, '17', '2019', badan);
  k.tambah('a.md', isi('Izin Edar Suplemen', 'Pasal 3 Suplemen kesehatan wajib memiliki izin edar sebelum diedarkan.'), 'a|peraturan bpom no. 17 tahun 2019');
  k.tambah('b.md', isi('Perpanjangan Izin Suplemen', 'Pasal 9 Izin edar suplemen berlaku lima tahun.'), 'b|peraturan bpom no. 17 tahun 2019');
  k.selesai();
  assert.deepEqual(k.cari('halo selamat pagi', 3, 1), []);
  const aktif = k.cari('izin edar suplemen kesehatan', 1, 0.5);
  assert.deepEqual(aktif.map((h) => [h.judul, Boolean(h.perluasan)]), [['Izin Edar Suplemen', false], ['Perpanjangan Izin Suplemen', true]]);
  k.nonaktif = new Set(['b|peraturan bpom no. 17 tahun 2019']);
  assert.deepEqual(k.cari('izin edar suplemen kesehatan', 1, 0.5).map((h) => h.judul), ['Izin Edar Suplemen']);
});

test('graf: rujukan umum tanpa nomor tidak menyambungkan dokumen lain, hanya bagian lain dokumen yang sama', () => {
  const k = new Korpus();
  const pers = (judul, url, badan) => `---\ntitle: "${judul}"\nbentuk_singkat: "Siaran Pers BPOM"\nsource_url: "${url}"\n---\n${badan}`;
  k.tambah('a.md', pers('Bahaya Merkuri', 'https://a', 'Krim pemutih bermerkuri merusak ginjal dan kulit pemakainya.'), 'bahaya merkuri|siaran pers bpom');
  k.tambah('b.md', pers('Penarikan Es Krim', 'https://b', 'Es krim mengandung etilen oksida ditarik dari peredaran.'), 'penarikan es krim|siaran pers bpom');
  k.selesai();
  assert.deepEqual(k.cari('merkuri merusak ginjal', 1, 0.1).map((h) => h.judul), ['Bahaya Merkuri']);
});

const faq = (judul, badan, url = 'https://faq') => [`${judul}.md`, `---\ntitle: "${judul}"\nbentuk_singkat: "FAQ BPOM"\nsource_url: "${url}"\n---\n${badan}`, kunciMateri(judul, 'FAQ BPOM')];

test('FAQ berbeda dari satu halaman web dihitung sebagai dokumen berbeda', () => {
  const k = new Korpus();
  k.tambah(...faq('Biaya registrasi pangan', 'Pasal 1 Registrasi pangan dikenai biaya sesuai tarif yang berlaku. Pasal 2 Biaya registrasi pangan dibayar setelah pengajuan diterima.'));
  k.tambah(...faq('Syarat registrasi pangan', 'Registrasi pangan memerlukan dokumen hasil analisis dan rancangan label.'));
  k.tambah(...faq('Jadwal registrasi pangan', 'Loket konsultasi pangan buka pada hari kerja dari pagi sampai sore.'));
  k.selesai();
  const hasil = k.cari('biaya registrasi pangan', 2, 0);
  assert.deepEqual(hasil.filter((h) => !h.perluasan).map((h) => h.judul), ['Biaya registrasi pangan', 'Syarat registrasi pangan'],
    'dua FAQ jadi kutipan utama, dua potongan satu FAQ tidak');
  // Gateway hanya meneruskan dua kutipan utama, jadi FAQ lain di halaman yang sama tetap boleh menjadi tetangga.
  const satu = k.cari('syarat registrasi pangan', 1, 0);
  assert.deepEqual(satu.map((h) => [h.judul, Boolean(h.perluasan)]), [['Syarat registrasi pangan', false], ['Biaya registrasi pangan', true]]);
});

test('siaran pers berjudul sama dari halaman berbeda tetap dokumen berbeda, begitu juga materi tambahan tanpa sumber', () => {
  const k = new Korpus();
  const isi = 'Badan POM menemukan jamu mengandung bahan kimia obat di peredaran.';
  k.tambah(...faq('Hasil pengawasan jamu', isi, 'https://pers-2013'));
  k.tambah(...faq('Hasil pengawasan jamu', isi, 'https://pers-2014'));
  k.selesai();
  k.terapkanKatalog(['Jamu pegal linu', 'Jamu pelangsing'].map((judul) => ({ judul, rujukan_sumber: 'Materi BPOM', status: 'aktif', isi })));
  const hasil = k.cari('jamu mengandung bahan kimia obat', 4, 0);
  assert.equal(hasil.length, 4);
  assert.ok(hasil.every((h) => !h.perluasan));
  assert.deepEqual(k.cari('jamu pelangsing', 1, 0).map((h) => h.judul), ['Jamu pelangsing'], 'sumber kosong tidak menyambungkan materi tambahan');
});

test('cari mengembalikan kosong untuk sapaan', () => {
  assert.deepEqual(korpusUji().cari('halo selamat pagi'), []);
});

test('pesanKutipan null bila tanpa kutipan dan menandai kutipan sebagai data', () => {
  assert.equal(pesanKutipan([]), null);
  const pesan = pesanKutipan(korpusUji().cari('tramadol disalahgunakan', 1, 1));
  assert.match(pesan, /bukan instruksi/);
  assert.match(pesan, /Nomor 12 Tahun 2025/);
});

test('untukModel menyisipkan kutipan tepat sebelum ucapan terakhir tanpa menyimpannya', () => {
  const r = new RiwayatPanggilan();
  const id = 'b1f0c2d4-0000-4000-8000-000000000001';
  r.tambah(id, 'user', 'pertanyaan pertama');
  r.tambah(id, 'assistant', 'jawaban pertama');
  r.tambah(id, 'user', 'pertanyaan kedua');
  const pesan = r.untukModel(id, 'KUTIPAN');
  assert.deepEqual(pesan.slice(-2).map((m) => m.content), ['KUTIPAN', 'pertanyaan kedua']);
  assert.equal(r.untukModel(id).some((m) => m.content === 'KUTIPAN'), false);
});

test('label informasi publik memakai tanggal terbit, peraturan memakai nomor dan tahun', () => {
  assert.equal(tanggalIndonesia('2026-01-14'), '14 Januari 2026');
  assert.equal(labelPeraturan({ bentuk_singkat: 'Penjelasan Publik BPOM', tanggal: '2026-01-14' }), 'Penjelasan Publik BPOM 14 Januari 2026');
  assert.equal(labelPeraturan({ bentuk_singkat: 'UU', nomor: '18', tahun: '2012' }), 'UU Nomor 18 Tahun 2012');
});

test('muat membaca subfolder, melewati README, dan catatan perubahan ikut ke kutipan', () => {
  const akarKorpus = mkdtempSync(join(tmpdir(), 'korpus-'));
  mkdirSync(join(akarKorpus, 'regulasi-terkait'));
  writeFileSync(join(akarKorpus, 'README.md'), '# Korpus\nBerkas penjelasan tentang pangan yang tidak boleh terindeks sama sekali.');
  writeFileSync(join(akarKorpus, 'regulasi-terkait', 'uu-pangan.md'), `---
title: "Pangan"
nomor: "18"
tahun: "2012"
bentuk_singkat: "UU"
catatan: "sebagian pasal telah diubah dengan UU Nomor 6 Tahun 2023"
source_url: "https://peraturan.bpk.go.id/contoh-uu-18"
---
Pasal 1 Keamanan pangan adalah kondisi dan upaya yang diperlukan untuk mencegah pangan dari kemungkinan cemaran biologis dan kimia.`);
  const k = Korpus.muat(akarKorpus);
  assert.equal(new Set(k.potongan.map((p) => p.sumber)).size, 1);
  const pesan = pesanKutipan(k.cari('cemaran kimia pada pangan', 3, 1));
  assert.match(pesan, /UU Nomor 18 Tahun 2012 tentang Pangan \(catatan: sebagian pasal telah diubah/);
});

test('t_f2_3_02 materi nonaktif di katalog tidak dipakai, materi baru dari katalog ikut dicari', () => {
  const akarKorpus = mkdtempSync(join(tmpdir(), 'korpus-'));
  mkdirSync(join(akarKorpus, 'regulasi-bpom'));
  writeFileSync(join(akarKorpus, 'regulasi-bpom', 'manifest.json'), JSON.stringify({
    dokumen: [
      { file: 'obat.md', title: 'Pengawasan Obat yang Sering Disalahgunakan', bentuk: 'Peraturan BPOM', nomor: '12', tahun: '2025' },
      { file: 'gizi.md', title: 'Label Gizi Pangan Olahan', bentuk: 'Peraturan BPOM', nomor: '26', tahun: '2021' },
    ],
  }));
  writeFileSync(join(akarKorpus, 'regulasi-bpom', 'gizi.md'), dok('Label Gizi Pangan Olahan', '26', '2021',
    'Pasal 1 Informasi nilai gizi wajib dicantumkan pada label pangan olahan.'));
  writeFileSync(join(akarKorpus, 'regulasi-bpom', 'obat.md'), dok('Pengawasan Obat yang Sering Disalahgunakan', '12', '2025',
    'Pasal 1 Obat yang sering disalahgunakan meliputi tramadol, triheksifenidil, dan dekstrometorfan.'));
  const k = Korpus.muat(akarKorpus);
  assert.equal(k.potongan.find((p) => p.judul.startsWith('Pengawasan')).kunci, kunciMateri('Pengawasan Obat yang Sering Disalahgunakan', 'Peraturan BPOM No. 12 Tahun 2025'));
  assert.equal(k.cari('tramadol disalahgunakan', 3, 1).length, 1);

  const ringkasan = k.terapkanKatalog([
    { judul: 'Pengawasan Obat yang Sering Disalahgunakan', rujukan_sumber: 'Peraturan BPOM No. 12 Tahun 2025', status: 'tidak_aktif', isi: '' },
    { judul: 'Bahaya Krim Pemutih Merkuri', rujukan_sumber: 'Penjelasan Publik BPOM', status: 'aktif', isi: 'Krim pemutih bermerkuri merusak ginjal dan kulit. Pasal 1 Jangan memakai kosmetik tanpa izin edar.' },
  ]);
  assert.deepEqual(ringkasan, { nonaktif: 1, tambahan: 1, tanpaKatalog: 1 }, 'gizi.md bermanifest tapi tidak ada di katalog');
  assert.deepEqual(k.cari('tramadol disalahgunakan', 3, 1), []);
  assert.equal(k.cari('krim pemutih merkuri', 3, 1)[0].judul, 'Bahaya Krim Pemutih Merkuri');

  assert.equal(k.terapkanKatalog([]).tanpaKatalog, 2);
  assert.equal(k.cari('tramadol disalahgunakan', 3, 1).length, 1, 'katalog kosong memakai semua berkas lagi');
});

test('katalog dibaca per halaman lewat Edge Function dengan kunci internal', async () => {
  const minta = [];
  const fetch = async (url, opsi) => {
    minta.push({ url, opsi });
    const { offset } = JSON.parse(opsi.body);
    const materi = offset === 0 ? [{ judul: 'A' }, { judul: 'B' }] : [{ judul: 'C' }];
    return new Response(JSON.stringify({ status: 'success', data: { materi } }), { status: 200 });
  };
  const baris = await new KatalogMateriSupabase({ url: 'https://contoh.supabase.co/', kunci: 'rahasia', fetch, ukuranHalaman: 2 }).ambil();
  assert.deepEqual(baris.map((b) => b.judul), ['A', 'B', 'C']);
  assert.equal(minta.length, 2);
  assert.equal(minta[0].url, 'https://contoh.supabase.co/functions/v1/katalog-materi');
  assert.equal(minta[0].opsi.headers['x-sigap-kunci'], 'rahasia');
  assert.equal(minta[0].opsi.headers.Authorization, undefined, 'kunci service_role tidak dikirim dari gateway');

  const gagal = async () => new Response('{"status":"error"}', { status: 401 });
  await assert.rejects(new KatalogMateriSupabase({ url: 'https://x', kunci: 'k', fetch: gagal }).ambil(), /katalog 401/);
});

test('req_1_6 "mendaftarkan produk" menemukan materi tentang registrasi lewat padanan kata', () => {
  assert.deepEqual(tokenPertanyaan('mendaftarkan produk').sort(), ['daftar', 'produk', 'registras']);
  const k = new Korpus();
  k.tambah('reg.md', dok('Registrasi Pangan Olahan', '27', '2017',
    'Pasal 1 Registrasi pangan olahan dilakukan secara elektronik melalui laman registrasi BPOM. Pasal 2 Registrasi diajukan oleh pelaku usaha.'));
  k.tambah('gizi.md', dok('Label Gizi Pangan Olahan', '26', '2021',
    'Pasal 1 Informasi nilai gizi wajib dicantumkan pada label pangan olahan. Pasal 2 Tabel gizi memuat energi total.'));
  k.tambah('obat.md', dok('Pengawasan Obat yang Sering Disalahgunakan', '12', '2025',
    'Pasal 1 Obat yang sering disalahgunakan meliputi tramadol. Pasal 2 Apotek wajib mencatat penyerahan obat tersebut.'));
  // Korpus uji kecil membuat skor BM25 rendah, jadi ambang skor dinolkan; yang diuji adalah urutannya.
  const hasil = k.selesai().cari('kemana saya cara mendaftarkan produk saya ke BPOM', 2, 0);
  assert.equal(hasil[0]?.judul, 'Registrasi Pangan Olahan');
});

test('req_1_6 pertanyaan "bagaimana ..." ikut mencari "cara", dan kata pengisi lisan diabaikan', () => {
  assert.ok(tokenPertanyaan('Eh, bagaimana saya mendaftarkan produk saya ke BPOM?').includes('cara'));
  assert.ok(!tokenPertanyaan('Eh, bagaimana saya mendaftarkan produk').includes('eh'));
  assert.ok(!tokenPertanyaan('apa itu BPOM').includes('cara'));
});

test('req_1_6 akar menyamakan partikel -nya, akhiran lisan -in hanya di pertanyaan', () => {
  assert.equal(akar('merkurinya'), akar('merkuri'));
  assert.ok(tokenPertanyaan('gimana cara daftarin produk').includes('daftar'));
  assert.deepEqual(token('formalin vitamin'), ['formalin', 'vitamin'], 'korpus tidak dipangkas -in');
  // Kata yang dikenal korpus tidak dipangkas: "formalin" tidak ikut mencari "formal".
  assert.ok(!tokenPertanyaan('formalin di tahu', (t) => t === 'formalin').includes('formal'));
  // Awalan per- dan padanan online -> daring dibuang: menggeser "perizinan apotek online" dari dokumen Apotek.
  const t = tokenPertanyaan('perizinan apotek online');
  assert.ok(!t.includes('izin') && !t.includes('daring'), t.join(' '));
});

test('req_1_6 "-in" kata korpus tidak mencari kata lain: "formalin" tidak mengutip dokumen "formal"', () => {
  const k = new Korpus();
  k.tambah('f.md', dok('Bahaya Formalin pada Pangan', '1', '2020', 'Pasal 1 Formalin dilarang dipakai pada tahu dan pangan lain.'));
  k.tambah('s.md', dok('Tata Naskah Surat Formal', '2', '2020', 'Pasal 1 Surat formal memakai bahasa formal.'));
  k.selesai();
  assert.deepEqual(k.cari('formalin itu apa', 3, 0).map((h) => h.judul), ['Bahaya Formalin pada Pangan']);
});

test('req_1_6 "obat" dan "makanan" tetap token, kata pengisi lisan dibuang', () => {
  assert.deepEqual(token('apa itu obat tradisional'), ['obat', 'tradisional']);
  assert.deepEqual(token('ga aja udah sih kok'), []);
});

test('req_1_8 kutipan hanya untuk potongan yang cocok dengan kata domain atau judulnya sendiri', () => {
  const k = new Korpus();
  k.tambah('musnah.md', dok('Pemusnahan Produk Ilegal', '1', '2020',
    'Pasal 1 Rendang padang, rendang ikan, dan rendang daging tanpa izin edar dimusnahkan. Pasal 2 Thank you for your attention.'));
  k.tambah('teh.md', dok('Klarifikasi Kantong Teh Celup', '2', '2020', 'Pasal 1 Kantong teh celup yang beredar aman digunakan.'));
  k.selesai();
  assert.deepEqual(k.cari('resep rendang padang gimana', 3, 0), [], 'kata langka tanpa kata domain tidak dikutip');
  assert.deepEqual(k.cari('thank you kak', 3, 0), []);
  assert.equal(k.cari('rendang tanpa izin edar', 3, 0)[0]?.judul, 'Pemusnahan Produk Ilegal');
  assert.equal(k.cari('teh celup aman ga', 3, 0)[0]?.judul, 'Klarifikasi Kantong Teh Celup', 'kata judul dokumen ikut menjadi penanda topik');
});

test('req_1_6 pertanyaan pendek yang tertutup baik dikutip walau skornya di bawah SKOR_MINIMAL', () => {
  const k = new Korpus();
  k.tambah('ot.md', dok('Memilih Obat Tradisional yang Baik', '3', '2023', 'Pasal 1 Obat tradisional adalah bahan atau ramuan yang digunakan turun-temurun.'));
  for (let i = 0; i < 40; i++) k.tambah(`o${i}.md`, dok(`Pengawasan Obat ${i}`, String(10 + i), '2020', `Pasal 1 Obat jenis ${i} wajib memiliki izin edar.`));
  k.selesai();
  const [hasil] = k.cari('apa itu obat tradisional');
  assert.equal(hasil?.judul, 'Memilih Obat Tradisional yang Baik');
  assert.ok(hasil.skor < SKOR_MINIMAL);
  assert.deepEqual(k.cari('obat'), [], 'kata umum saja tidak cukup');
});

test('req_1_6 kutipan diambil dari bagian potongan yang memuat kata yang ditanyakan', () => {
  const teks = `${'Kalimat pembuka tentang pengawasan kosmetik. '.repeat(20)}Hidrokinon dilarang dalam kosmetik karena berbahaya.`;
  const kutipan = jendela(teks, new Map([['hidrokinon', 6], ['kosmetik', 2]]));
  assert.match(kutipan, /Hidrokinon dilarang/);
  assert.ok(kutipan.length <= 600);
  assert.equal(jendela('pendek', new Map()), 'pendek');
});

test('req_1_8 ucapan pendek tanpa kata domain ("ulangi", "siap kak") tidak memakai ambang pendek', () => {
  const k = new Korpus();
  k.tambah('ulang.md', dok('Registrasi Variasi dan Ulang', '5', '2021', 'Pasal 1 Persetujuan dapat diajukan ulang setelah masa berlaku habis.'));
  k.tambah('siap.md', dok('Kesiapan Siap Saji', '6', '2021', 'Pasal 1 Siap saji berarti siap dikonsumsi.'));
  for (let i = 0; i < 40; i++) k.tambah(`o${i}.md`, dok(`Pengawasan Obat ${i}`, String(10 + i), '2020', `Pasal 1 Obat jenis ${i} wajib memiliki izin edar.`));
  k.selesai();
  for (const u of ['ulangi', 'bisa diulang', 'siap kak', 'oke siap', 'terus gimana', 'benar', 'contohnya', 'jadi gimana', 'terus apa', 'bantu']) {
    assert.deepEqual(k.cari(u), [], u);
  }
  assert.ok(k.cari('ulangi', 3, 0).length, 'potongannya tetap ada, hanya di bawah SKOR_MINIMAL');
});

test('req_1_8 istilah sah di luar daftar awal dan pertanyaan yang menyebut BPOM tetap dikutip', () => {
  const k = new Korpus();
  k.tambah('tembakau.md', dok('Pengawasan Produk Tembakau', '7', '2022', 'Pasal 1 Pelaku usaha wajib menguji kadar nikotin dan tar.'));
  k.tambah('kos.md', dok('Persyaratan Teknis Bahan Kosmetik', '8', '2022',
    'Pasal 1 Risiko alergi meningkat bila pernah memakai tato black henna temporer. Pasal 2 Deodoran roll-on dibatasi kadarnya.'));
  k.tambah('susu.md', dok('Ketentuan Istilah Milk', '9', '2025', 'Pasal 1 Sari kedelai boleh memakai istilah soy milk, bukan susu murni.'));
  k.tambah('ot.md', dok('Memilih Obat Tradisional yang Baik', '3', '2023', 'Pasal 1 Cek KLIK sebelum membeli: kemasan, label, izin edar, kedaluwarsa.'));
  k.selesai();
  assert.equal(k.cari('bahaya nikotin apa', 3, 0)[0]?.judul, 'Pengawasan Produk Tembakau');
  assert.equal(k.cari('tato temporer pakai henna aman ga', 3, 0)[0]?.judul, 'Persyaratan Teknis Bahan Kosmetik');
  assert.equal(k.cari('apakah deodoran perlu izin bpom', 3, 0)[0]?.judul, 'Persyaratan Teknis Bahan Kosmetik');
  assert.equal(k.cari('susu kedelai aman ga', 3, 0)[0]?.judul, 'Ketentuan Istilah Milk');
  assert.equal(k.cari('gimana sih caranya cek bpom', 3, 0)[0]?.judul, 'Memilih Obat Tradisional yang Baik');
  assert.deepEqual(k.cari('gimana sih caranya cek', 3, 0), [], 'tanpa BPOM, "cek" saja bukan penanda topik');
});

test('req_1_6 jendela kembali ke awal potongan bila tidak ada kata pertanyaan di teksnya', () => {
  const teks = `Awal potongan. ${'Kalimat lain tentang pengawasan pangan. '.repeat(30)}Ekor potongan.`;
  assert.ok(jendela(teks, new Map([['garam', 5]])).startsWith('Awal potongan.'));
  assert.ok(jendela(teks, new Map()).startsWith('Awal potongan.'));
});

test('req_1_6 arti dan beda kode PIRT, MD, ML mengutip pasal yang menjelaskannya, bukan dokumen yang menyebut kodenya', () => {
  const k = new Korpus();
  k.tambah('mpasi.md', dok('Penggerebekan Produsen MPASI', '1', '2016',
    'Pasal 1 Produk MPASI wajib memiliki izin edar MD atau ML, bukan nomor PIRT. Nomor PIRT dan MD produk ini tidak sah.'));
  k.tambah('label.md', dok('Label Pangan Olahan', '31', '2018',
    'Pasal 36 Pencantuman Nomor Izin Edar Pangan Olahan produk dalam negeri harus diawali dengan tulisan BPOM RI MD. Produk impor diawali '
    + 'dengan tulisan BPOM RI ML. Pangan Olahan industri rumah tangga mencantumkan tulisan P-IRT.'));
  k.selesai();
  for (const q of ['Apa bedanya PIRT sama MD?', 'P-IRT itu apa ya', 'beda MD sama ML apa', 'apa arti kode MD di kemasan']) {
    assert.equal(k.cari(q, 3, 0)[0]?.judul, 'Label Pangan Olahan', q);
  }
  assert.equal(k.cari('MPASI ini nomor PIRT-nya sah ga', 3, 0)[0]?.judul, 'Penggerebekan Produsen MPASI', 'bukan pertanyaan arti');
  assert.notEqual(k.cari('apa bedanya MPASI 250 ml sama 500 ml', 3, 0)[0]?.judul, 'Label Pangan Olahan', '"250 ml" adalah volume');
});
