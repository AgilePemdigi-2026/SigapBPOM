import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BATAS_ULANG_NAMA, DEFINISI_TOOL, NAMA_TOOL, PESAN_BATAS_ULANG_NAMA, PESAN_NAMA_TIDAK_JELAS, PESAN_TIDAK_DITEMUKAN, cekDenganTulisUlang, cekRegistrasiBpom,
  kueriLanjutan, nomorPilihan, pesanHasilGanda, pesanProdukDitemukan, pesanSaranNama, saranDipilih,
} from './alatCekRegistrasi.mjs';
import { saranNama } from './namaMirip.mjs';
import { PESAN_LAYANAN_1, PESAN_TAWARAN_PENUTUP } from './percakapan.mjs';

// Data contoh sama dengan PRODUK_TIRUAN di src/lib/mock/transkripTiruan.ts.
const PRODUK = [
  { nama: 'Susu Formula Sehat', merek: 'Sehat', nomorIzinEdar: 'BPOM RI MD 865009001234', status: 'Berlaku', pendaftar: 'PT Nutrisi Sehat Indonesia', berlakuSampai: '', sumber: 'cekbpom.pom.go.id' },
  { nama: 'Paracetamol 500 mg Tablet', merek: 'Paracetamol', nomorIzinEdar: 'DBL1234567810A1', status: 'Berlaku', pendaftar: 'PT Farma Nusantara', berlakuSampai: '', sumber: 'cekbpom.pom.go.id' },
  { nama: 'Paracetamol Sirup Anak', merek: 'Paracetamol', nomorIzinEdar: 'DBL1234567837A1', status: 'Berlaku', pendaftar: 'PT Farma Nusantara', berlakuSampai: '', sumber: 'cekbpom.pom.go.id' },
  { nama: 'Paracetamol Kaplet Forte', merek: 'Paracetamol', nomorIzinEdar: 'DBL1234567904A1', status: 'Tidak Berlaku', pendaftar: 'PT Medika Prima', berlakuSampai: '', sumber: 'cekbpom.pom.go.id' },
  { nama: 'Paracetamol Drop Bayi', merek: 'Paracetamol', nomorIzinEdar: 'DBL1234567911A1', status: 'Berlaku', pendaftar: 'PT Medika Prima', berlakuSampai: '', sumber: 'cekbpom.pom.go.id' },
];

/** Adapter cekbpom tiruan dengan interface yang sama dengan CekBpom: `cari(kueri)` -> `{ total, produk }`. */
class CekBpomTiruan {
  constructor(data = PRODUK, { gangguan = false } = {}) {
    this.data = data;
    this.gangguan = gangguan;
    this.kueri = [];
  }

  async cari(kueri) {
    this.kueri.push(kueri);
    if (this.gangguan) throw new Error('cekbpom tidak terjangkau');
    const produk = this.data.filter((p) => (kueri.nomor ? p.nomorIzinEdar.endsWith(kueri.nomor) : p.nama.toLowerCase().includes(kueri.nama)));
    return { total: produk.length, produk: produk.slice(0, 10) };
  }
}

const SETELAH_MENU_1 = { jawabanTerakhir: PESAN_LAYANAN_1 };

test('t_f1_2_03 definisi tool bernama cek_registrasi_bpom dengan parameter nama produk atau nomor izin edar', () => {
  assert.equal(NAMA_TOOL, 'cek_registrasi_bpom');
  assert.equal(DEFINISI_TOOL.function.name, 'cek_registrasi_bpom');
  assert.deepEqual(Object.keys(DEFINISI_TOOL.function.parameters.properties), ['nama_produk', 'nomor_izin_edar']);
});

test('t_f1_2_03 hasil tunggal: "Susu Formula Sehat" dibacakan dengan kalimat baku tanpa AI', async () => {
  const cek = new CekBpomTiruan();
  const hasil = await cekRegistrasiBpom(cek, 'Susu Formula Sehat', SETELAH_MENU_1);
  assert.equal(hasil.jalur, 'tunggal');
  assert.ok(hasil.jawaban.startsWith('Susu Formula Sehat terdaftar dengan nomor izin edar BPOM RI MD 865009001234, status izin Berlaku.'), hasil.jawaban);
  assert.ok(hasil.jawaban.endsWith(PESAN_TAWARAN_PENUTUP));
  assert.equal(hasil.konteks, null, 'tidak ada pesan untuk AI');
  assert.equal(hasil.produk.jenis, 'tunggal');
  assert.equal(hasil.produk.produk.nomorIzinEdar, 'BPOM RI MD 865009001234');
  assert.deepEqual(cek.kueri, [{ nama: 'susu formula sehat' }]);
});

test('t_f1_2_03 kalimat produk ditemukan mengikuti kamus pesan Lampiran A', () => {
  assert.equal(pesanProdukDitemukan(PRODUK[3]), 'Paracetamol Kaplet Forte terdaftar dengan nomor izin edar DBL1234567904A1, status izin Tidak Berlaku.');
});

test('req_1_5 br_7 hasil ganda: jumlah dan paling banyak tiga kandidat dibacakan tanpa AI, lalu penelepon memilih nomornya', async () => {
  const cek = new CekBpomTiruan();
  const ganda = await cekRegistrasiBpom(cek, 'Apakah paracetamol sudah terdaftar di BPOM?');
  assert.equal(ganda.jalur, 'ganda');
  assert.equal(ganda.jawaban, 'Ditemukan 4 produk. Pilih salah satu: Paracetamol 500 mg Tablet, Paracetamol Sirup Anak, atau Paracetamol Kaplet Forte.');
  assert.equal(ganda.konteks, null, 'tidak ada pesan untuk AI');
  assert.equal(ganda.produk.jenis, 'kandidat');
  assert.equal(ganda.produk.total, 4);
  assert.equal(ganda.produk.produk.length, 3);
  assert.equal(ganda.keadaan.kandidat.length, 3);

  const pilih = await cekRegistrasiBpom(cek, 'yang nomor dua', { ...ganda.keadaan, jawabanTerakhir: ganda.jawaban });
  assert.equal(pilih.jalur, 'tunggal');
  assert.ok(pilih.jawaban.startsWith('Paracetamol Sirup Anak terdaftar dengan nomor izin edar DBL1234567837A1, status izin Berlaku.'));
  assert.equal(pilih.produk.produk.nama, 'Paracetamol Sirup Anak');
  assert.equal(pilih.keadaan.kandidat, null);
  assert.equal(cek.kueri.length, 1, 'pilihan diambil dari kandidat tanpa memanggil cekbpom lagi');
});

test('req_1_5 br_7 SRS Tabel B.2 Alternative Path 4: "Susu Formula" menyebut jumlah dan tiga kandidat tanpa AI, lalu kandidat dipilih dengan namanya', async () => {
  const susu = ['Prima', 'Bunda', 'Anak', 'Lanjutan'].map((n, i) => ({ ...PRODUK[0], nama: `Susu Formula ${n}`, nomorIzinEdar: `MD 86500900000${i}` }));
  const cek = new CekBpomTiruan([PRODUK[0], ...susu]);
  const ganda = await cekRegistrasiBpom(cek, 'Susu Formula', SETELAH_MENU_1);
  assert.equal(ganda.jawaban, 'Ditemukan 5 produk. Pilih salah satu: Susu Formula Sehat, Susu Formula Prima, atau Susu Formula Bunda.');
  assert.equal(ganda.konteks, null);

  const keadaan = { ...ganda.keadaan, jawabanTerakhir: ganda.jawaban };
  const pilih = await cekRegistrasiBpom(cek, 'Susu Formula Sehat', keadaan);
  assert.equal(pilih.jalur, 'tunggal');
  assert.ok(pilih.jawaban.startsWith('Susu Formula Sehat terdaftar dengan nomor izin edar BPOM RI MD 865009001234, status izin Berlaku.'), pilih.jawaban);
  assert.equal(cek.kueri.length, 1, 'kandidat dipilih tanpa memanggil cekbpom lagi');

  const ulang = await cekRegistrasiBpom(cek, 'Susu Formula', keadaan);
  assert.equal(ulang.jalur, 'ganda', 'nama yang cocok dengan beberapa kandidat dicari ulang');
  assert.equal(cek.kueri.length, 2);
});

test('req_1_5 br_7 dua kandidat digabung dengan "atau", dan nama kandidat kembar tidak dipilih lewat namanya', async () => {
  assert.equal(pesanHasilGanda(2, PRODUK.slice(1, 3)), 'Ditemukan 2 produk. Pilih salah satu: Paracetamol 500 mg Tablet atau Paracetamol Sirup Anak.');
  const kembar = [PRODUK[1], { ...PRODUK[1], merek: 'Lain', nomorIzinEdar: 'DBL9999999999A1' }];
  const cek = new CekBpomTiruan(kembar);
  const ganda = await cekRegistrasiBpom(cek, 'Paracetamol 500 mg Tablet', SETELAH_MENU_1);
  assert.equal(ganda.jawaban, 'Ditemukan 2 produk. Pilih salah satu: Paracetamol 500 mg Tablet atau Paracetamol 500 mg Tablet.');
  const ulang = await cekRegistrasiBpom(cek, 'Paracetamol 500 mg Tablet', { ...ganda.keadaan, jawabanTerakhir: ganda.jawaban });
  assert.equal(ulang.jalur, 'ganda');
  assert.equal(cek.kueri.length, 2);
  const nomor = await cekRegistrasiBpom(cek, 'nomor dua', { ...ulang.keadaan, jawabanTerakhir: ulang.jawaban });
  assert.equal(nomor.produk.produk.nomorIzinEdar, 'DBL9999999999A1', 'nama kembar tetap bisa dipilih dengan nomornya');
});

test('req_1_5 nomor pilihan dikenali dari kata atau angka, di luar jumlah kandidat ditolak', () => {
  assert.equal(nomorPilihan('nomor dua', 3), 2);
  assert.equal(nomorPilihan('yang ketiga saja', 3), 3);
  assert.equal(nomorPilihan('Pertama.', 3), 1);
  assert.equal(nomorPilihan('2', 3), 2);
  assert.equal(nomorPilihan('nomor tiga', 2), null);
  assert.equal(nomorPilihan('saya punya dua anak yang demam', 3), null);
  assert.equal(nomorPilihan('Paracetamol sirup', 3), null);
  // Kata pengisi tidak mengubah pilihan menjadi pencarian produk "dua".
  assert.equal(nomorPilihan('oke, yang nomor dua aja deh kak', 3), 2);
  assert.equal(nomorPilihan('apa bedanya nomor satu sama nomor dua', 3), null);
});

test('t_f1_2_03 hasil kosong: pesan baku tidak ditemukan tanpa AI dan tanpa status apa pun (NFR-7)', async () => {
  const hasil = await cekRegistrasiBpom(new CekBpomTiruan(), 'Apakah krim glowing ajaib terdaftar di BPOM?');
  assert.equal(hasil.jalur, 'tidak_ditemukan');
  assert.equal(hasil.jawaban, PESAN_TIDAK_DITEMUKAN);
  assert.equal(PESAN_TIDAK_DITEMUKAN, 'Produk tidak ditemukan pada data registrasi BPOM. Tekan 2 untuk menyampaikan pengaduan.');
  assert.equal(hasil.konteks, null);
  assert.equal(hasil.produk.jenis, 'tidak_ditemukan');
});

test('req_1_3 SRS Tabel B.2 Alternative Path 3: "Krim Pemutih Instan" setelah menu 1 dijawab pesan tidak ditemukan tanpa AI', async () => {
  const hasil = await cekRegistrasiBpom(new CekBpomTiruan(), 'Krim Pemutih Instan', SETELAH_MENU_1);
  assert.equal(hasil.jawaban, PESAN_TIDAK_DITEMUKAN);
  assert.equal(hasil.konteks, null);
});

test('req_1_4 br_6 SRS Tabel B.2 Exception Path 2: "Su... Formu... Seh..." diminta ulang tanpa cekbpom, lalu "Susu Formula Sehat" dibacakan tanpa AI', async () => {
  const cek = new CekBpomTiruan();
  const samar = await cekRegistrasiBpom(cek, 'Su... Formu... Seh...', SETELAH_MENU_1);
  assert.equal(samar.jalur, 'tidak_jelas');
  assert.equal(samar.jawaban, PESAN_NAMA_TIDAK_JELAS);
  assert.equal(cek.kueri.length, 0);

  const jelas = await cekRegistrasiBpom(cek, 'Susu Formula Sehat', { ...samar.keadaan, jawabanTerakhir: samar.jawaban });
  assert.ok(jelas.jawaban.startsWith('Susu Formula Sehat terdaftar dengan nomor izin edar BPOM RI MD 865009001234, status izin Berlaku.'), jelas.jawaban);
  assert.equal(jelas.konteks, null);
});

test('br_6 nama tidak jelas diminta ulang paling banyak dua kali, lalu tidak diminta lagi', async () => {
  const cek = new CekBpomTiruan();
  let keadaan = { ulangNama: 0, kandidat: null, jawabanTerakhir: PESAN_LAYANAN_1 };
  for (const ucapan of ['Apakah sudah terdaftar di BPOM?', 'eh itu']) {
    const hasil = await cekRegistrasiBpom(cek, ucapan, keadaan);
    assert.equal(hasil.jalur, 'tidak_jelas', ucapan);
    assert.equal(hasil.jawaban, 'Maaf, nama produk kurang jelas. Mohon sebutkan kembali.');
    assert.equal(hasil.produk, undefined);
    keadaan = { ...hasil.keadaan, jawabanTerakhir: PESAN_NAMA_TIDAK_JELAS };
  }
  assert.equal(keadaan.ulangNama, BATAS_ULANG_NAMA);

  const ketiga = await cekRegistrasiBpom(cek, 'itu tuh', keadaan);
  assert.equal(ketiga.jalur, 'batas_ulang');
  assert.equal(ketiga.jawaban, null, 'tidak ada permintaan ulang ketiga');
  assert.equal(ketiga.konteks, PESAN_BATAS_ULANG_NAMA);
  assert.match(ketiga.konteks, /Jangan meminta nama produk lagi/);
  assert.equal(cek.kueri.length, 0, 'cekbpom tidak dipanggil untuk nama yang tidak jelas');
});

test('br_6 nama yang akhirnya jelas setelah diminta ulang dicari dan hitungan ulang kembali nol', async () => {
  const hasil = await cekRegistrasiBpom(new CekBpomTiruan(), 'susu formula sehat', { ulangNama: 1, kandidat: null, jawabanTerakhir: PESAN_NAMA_TIDAK_JELAS });
  assert.equal(hasil.jalur, 'tunggal');
  assert.equal(hasil.keadaan.ulangNama, 0);
});

test('nfr_7 cekbpom gangguan: Hermes dilarang menyebut status, tanpa kartu', async () => {
  const hasil = await cekRegistrasiBpom(new CekBpomTiruan(PRODUK, { gangguan: true }), 'Apakah Susu Formula Sehat terdaftar?');
  assert.equal(hasil.jalur, 'gagal');
  assert.equal(hasil.jawaban, null);
  assert.match(hasil.konteks, /Jangan menyebut status atau nomor izin edar apa pun/);
  assert.equal(hasil.produk, undefined);
  assert.ok(hasil.galat);
});

test('t_f1_2_03 ucapan yang bukan pertanyaan registrasi tidak ditangani tool', async () => {
  const cek = new CekBpomTiruan();
  assert.equal(await cekRegistrasiBpom(cek, 'Bagaimana cara membaca label gizi?'), null);
  assert.equal(await cekRegistrasiBpom(cek, 'Apa itu BPOM?', SETELAH_MENU_1), null);
  // Pertanyaan aturan yang memuat "ijin bpom" atau "izinnya" tidak dicari dengan kueri sisa kata ("berlaku sampai kapan").
  assert.equal(await cekRegistrasiBpom(cek, 'ijin bpom itu berlaku sampai kapan'), null);
  assert.equal(await cekRegistrasiBpom(cek, 'izinnya udah mati kak, masih bisa dipakai ga'), null);
  assert.equal(cek.kueri.length, 0);
});

/** Adapter tiruan yang juga punya `cariMirip`, seperti CekBpom: nama yang terdengar dicocokkan dengan daftar merek. */
class CekBpomDenganMerek extends CekBpomTiruan {
  constructor(data, merek) { super(data); this.merek = merek; this.dicariMirip = []; }
  async cariMirip(nama) { this.dicariMirip.push(nama); return saranNama(nama, this.merek); }
}
const PANTENE = [
  { nama: 'Pantene Shampoo Anti Ketombe', merek: 'Pantene', nomorIzinEdar: 'NA18230100123', status: 'Berlaku', pendaftar: 'PT P&G Indonesia', berlakuSampai: '', sumber: 'cekbpom.pom.go.id' },
];

test('req_1_4 nama salah dengar tidak ditemukan: agen menyarankan merek yang mirip tanpa menyebut status (NFR-7)', async () => {
  const cek = new CekBpomDenganMerek(PANTENE, ['PANTENE', 'HELLO PANDA']);
  const hasil = await cekRegistrasiBpom(cek, 'Apakah panteen terdaftar di BPOM?');
  assert.equal(hasil.jalur, 'saran');
  assert.deepEqual(cek.dicariMirip, ['panteen']);
  assert.equal(hasil.jawaban, pesanSaranNama([{ label: 'Pantene' }]));
  assert.match(hasil.jawaban, /^Produk tidak ditemukan pada data registrasi BPOM\. Mungkin maksudnya Pantene\? .*tekan 2/);
  assert.doesNotMatch(hasil.jawaban, /Berlaku|NA\d/);
  assert.equal(hasil.keadaan.saran[0].kueri, 'pantene');
});

test('req_1_4 penelepon memilih saran dengan "iya", menyebut namanya, atau nomornya, lalu produk dicari ulang', async () => {
  const cek = new CekBpomDenganMerek(PANTENE, ['PANTENE']);
  const awal = await cekRegistrasiBpom(cek, 'Apakah panteen terdaftar di BPOM?');
  for (const jawab of ['iya', 'Pantene', 'panteen', 'nomor satu']) {
    const hasil = await cekRegistrasiBpom(cek, jawab, { ...awal.keadaan, jawabanTerakhir: awal.jawaban });
    assert.equal(hasil.jalur, 'tunggal', jawab);
    assert.equal(hasil.jawaban, `${pesanProdukDitemukan(PANTENE[0])} ${PESAN_TAWARAN_PENUTUP}`);
  }
});

test('req_1_4 saran dipilih: ucapan lain bukan pilihan, "iya" memilih saran pertama', () => {
  const saran = [{ label: 'Pantene', kueri: 'pantene' }, { label: 'Pantheon', kueri: 'pantheon' }];
  assert.equal(saranDipilih('iya', saran).label, 'Pantene');
  assert.equal(saranDipilih('yang kedua', saran).label, 'Pantheon');
  assert.equal(saranDipilih('apakah sunsilk terdaftar', saran), null);
});

test('req_1_4 tanpa merek mirip, atau adapter tanpa cariMirip, tetap pesan kamus tidak ditemukan', async () => {
  const tanpaMirip = await cekRegistrasiBpom(new CekBpomDenganMerek(PRODUK, ['HELLO PANDA']), 'Apakah krim glowing ajaib terdaftar di BPOM?');
  assert.equal(tanpaMirip.jalur, 'tidak_ditemukan');
  assert.equal(tanpaMirip.jawaban, PESAN_TIDAK_DITEMUKAN);
  const lama = await cekRegistrasiBpom(new CekBpomTiruan(), 'Apakah panteen terdaftar di BPOM?');
  assert.equal(lama.jawaban, PESAN_TIDAK_DITEMUKAN);
});

test('req_1_3 pertanyaan lanjutan memakai produk sebelumnya, varian lama diganti, kata khas berarti produk baru', () => {
  assert.equal(kueriLanjutan('kalau yang rasa strawberry?', 'susu uht'), 'susu uht rasa strawberry');
  assert.equal(kueriLanjutan('bagaimana dengan yang cokelat?', 'susu uht rasa strawberry'), 'susu uht cokelat');
  assert.equal(kueriLanjutan('kalau indomie?', 'susu uht'), 'indomie');
  assert.equal(kueriLanjutan('kalau yang rasa strawberry?', null), null);
});

test('req_1_3 lanjutan: varian setelah "yang", produk baru setelah "kalau" atau "merk", dan bukan lanjutan', () => {
  assert.equal(kueriLanjutan('yang 189ml?', 'bear brand'), 'bear brand 189 ml');
  assert.equal(kueriLanjutan('terus yang manis', 'kecap bango'), 'kecap bango manis');
  assert.equal(kueriLanjutan('kalau body lotionnya?', 'scarlett serum'), 'scarlett body lotion');
  assert.equal(kueriLanjutan('bagaimana dengan mie sedaap?', 'indomie goreng'), 'mie sedaap');
  assert.equal(kueriLanjutan('terus yang merk emina?', 'wardah sunscreen'), 'emina');
  assert.equal(kueriLanjutan('makasih, kalau milo?', 'bear brand'), 'milo');
  // Pilihan kandidat, pertanyaan lain, rujukan, atau "terus X" tanpa "yang" bukan lanjutan.
  for (const ucapan of [
    'yang ketiga aja', 'kalau sudah kedaluwarsa masih boleh dipakai?', 'terus cara ceknya gimana', 'terus yang merk lain?',
    'terus hasilnya gimana', 'kalau udah ga berlaku gimana', 'yang tadi ya kak', 'lalu saya beli di mana', 'terus hasilnya',
    'kalau udah expired', 'kalau saya mau daftar produk sendiri',
  ]) {
    assert.equal(kueriLanjutan(ucapan, 'indomie'), null, ucapan);
  }
});

test('req_1_3 lanjutan "kalau yang X" yang tidak ditemukan sebagai varian dicari sebagai merek sendiri', async () => {
  const data = [{ ...PRODUK[0], nama: 'Mie Sedaap Goreng', nomorIzinEdar: 'MD 9' }];
  const cekBpom = new CekBpomTiruan(data);
  const hasil = await cekRegistrasiBpom(cekBpom, 'kalau yang sedaap', { namaTerakhir: 'indomie' });
  assert.deepEqual(cekBpom.kueri.map((k) => k.nama), ['indomie sedaap', 'sedaap']);
  assert.equal(hasil.jalur, 'tunggal');
  assert.equal(hasil.produk.produk.nomorIzinEdar, 'MD 9');
});

test('req_1_5 kandidat dipilih per kata: "oke makasih" tidak memilih kandidat "Rasa Cokelat"', async () => {
  const kandidat = [{ ...PRODUK[0], nama: 'Indomie Original' }, { ...PRODUK[0], nama: 'Indomie Rasa Cokelat', nomorIzinEdar: 'MD 2' }];
  assert.equal(await cekRegistrasiBpom(new CekBpomTiruan(), 'oke makasih kak', { kandidat }), null);
  const pilih = await cekRegistrasiBpom(new CekBpomTiruan(), 'yang coklat', { kandidat });
  assert.equal(pilih.produk.produk.nomorIzinEdar, 'MD 2');
});

test('req_1_5 kata khas yang cocok dengan satu kandidat memilih kandidat itu, angka cocok sebagai potongan teks', async () => {
  const kandidat = [{ ...PRODUK[0], nama: 'Ultra Milk Original' }, { ...PRODUK[0], nama: 'Ultra Milk 250ML', nomorIzinEdar: 'MD 3' }];
  const cekBpom = new CekBpomTiruan();
  const pilih = await cekRegistrasiBpom(cekBpom, 'yang 250 ml', { kandidat, namaTerakhir: 'ultra milk' });
  assert.equal(pilih.jalur, 'tunggal');
  assert.equal(pilih.produk.produk.nomorIzinEdar, 'MD 3');
  assert.deepEqual(cekBpom.kueri, []);
});

test('req_1_3 tulis ulang model: cadangan saat tidak ditemukan atau ada rujukan, tidak dipakai bila hasil awal sudah ada', async () => {
  const data = [{ ...PRODUK[0], nama: 'Susu UHT Rasa Strawberry', nomorIzinEdar: 'MD 9' }];
  const diminta = [];
  const tulis = async (u) => { diminta.push(u); return 'susu uht rasa strawberry'; };
  const rujuk = await cekDenganTulisUlang(new CekBpomTiruan(data), 'yang kemarin dibeli adikku terdaftar juga ga', { namaTerakhir: 'susu uht' }, tulis);
  assert.equal(rujuk.ditulisUlang, 'susu uht rasa strawberry');
  assert.equal(rujuk.produk.produk.nomorIzinEdar, 'MD 9');
  const salahDengar = await cekDenganTulisUlang(new CekBpomTiruan(data), 'cek bpom susu yuhate stroberi', {}, tulis);
  assert.equal(salahDengar.jalur, 'tunggal');
  diminta.length = 0;
  assert.equal((await cekDenganTulisUlang(new CekBpomTiruan(data), 'cek bpom susu uht rasa strawberry', {}, tulis)).ditulisUlang, undefined);
  assert.equal(await cekDenganTulisUlang(new CekBpomTiruan(data), 'apa itu izin edar', {}, tulis), null);
  assert.deepEqual(diminta, []);
  // Nama yang tidak ditemukan setelah ditulis ulang tidak mengganti hasil awal.
  const tetap = await cekDenganTulisUlang(new CekBpomTiruan([]), 'cek bpom xyzabc', {}, tulis);
  assert.equal(tetap.jalur, 'tidak_ditemukan');
});
