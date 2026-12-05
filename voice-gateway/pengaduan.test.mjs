import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BatasTiketTercapai, EkstraktorAturan, FIELD_PENGADUAN, JENIS_INTERAKSI, PESAN_BATAS_PERCAKAPAN, PESAN_MINTA_NOMOR_TELEPON, PROMPT_DATA_KURANG,
  PengaduanController, PESAN_PENGADUAN_TIDAK_LENGKAP, PercakapanDitolak, SUARA_PENGADUAN, pesanTiketPengaduan, promptDataKurang, prosesGiliranPengaduan,
  validasiNomorTelepon,
} from './pengaduan.mjs';
import { GerbangPengaduanSupabase, GerbangPengaduanTiruan } from './layananPengaduan.mjs';
import {
  PESAN_KONFIRMASI_ULANG, PESAN_NOMOR_DIKOREKSI, PESAN_NOMOR_SALAH, PembatasTiket, digitDariUcapan, jawabanKonfirmasi, masalahNomorTelepon,
  nomorTeleponDariUcapan, pesanKonfirmasiNomor,
} from './eskalasi.mjs';
import { PESAN_BATAS_AI, PESAN_LAYANAN_1, PESAN_LAYANAN_2, PESAN_TAWARAN_PENUTUP, RiwayatPanggilan, SesiPenuh, inginMenutup, pilihMenu } from './percakapan.mjs';

const ID = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
const ekstrak = (u, ditanya = null, data = {}, kurang = null) => new EkstraktorAturan().ekstrak(u, { ditanya, kurang, data });

// Masukan dosen 5 Desember 2026: nomor dibacakan ulang dan dibenarkan penelepon sebelum tiket terbit.
async function tanganiLaluBenarkan(c, id, ucapan, opsi) {
  const h = await c.tangani(id, ucapan, opsi);
  assert.equal(h.bacaNomor, true, ucapan);
  return c.tangani(id, 'ya', opsi);
}
async function prosesLaluBenarkan(arg) {
  const h = await prosesGiliranPengaduan(arg);
  assert.equal(h.tahap, 'konfirmasi_nomor');
  return prosesGiliranPengaduan({ ...arg, ucapan: 'ya' });
}

test('req_2_1 pilihan 2 menandai percakapan pengaduan dan memutar prompt data pengaduan', () => {
  const riwayat = new RiwayatPanggilan();
  const pengaduan = new PengaduanController();
  const hasil = pilihMenu(riwayat, pengaduan, ID, 2);
  assert.equal(hasil.jawaban, 'Silakan sebutkan nama produk, kronologi kejadian, nama, dan nomor telepon Anda.');
  assert.equal(hasil.jawaban, PESAN_LAYANAN_2);
  assert.equal(hasil.suara, '/voice/statis/layanan-2');
  assert.equal(riwayat.jenisInteraksi(ID), JENIS_INTERAKSI.PENGADUAN);
  assert.equal(riwayat.layanan(ID), 2);
  assert.ok(pengaduan.aktif(ID));
});

test('req_1_1 pilihan 1 tetap alur UC-01 dan tidak memulai pengaduan', () => {
  const riwayat = new RiwayatPanggilan();
  const pengaduan = new PengaduanController();
  const hasil = pilihMenu(riwayat, pengaduan, ID, 1);
  assert.equal(hasil.jawaban, PESAN_LAYANAN_1);
  assert.equal(hasil.suara, '/voice/statis/layanan-1');
  assert.equal(riwayat.jenisInteraksi(ID), JENIS_INTERAKSI.INFORMASI_PRODUK);
  assert.ok(!pengaduan.aktif(ID));
});

test('req_2_1 pindah dari pengaduan ke informasi produk membuang alur pengaduan', () => {
  const riwayat = new RiwayatPanggilan();
  const pengaduan = new PengaduanController();
  pilihMenu(riwayat, pengaduan, ID, 2);
  pilihMenu(riwayat, pengaduan, ID, 1);
  assert.ok(!pengaduan.aktif(ID));
  assert.equal(riwayat.jenisInteraksi(ID), JENIS_INTERAKSI.INFORMASI_PRODUK);
});

test('req_2_1 pilihan tidak dikenal ditolak tanpa mengubah percakapan', () => {
  const riwayat = new RiwayatPanggilan();
  const pengaduan = new PengaduanController();
  for (const n of [0, 3, NaN, undefined]) assert.equal(pilihMenu(riwayat, pengaduan, ID, n), null);
  assert.equal(riwayat.jenisInteraksi(ID), null);
  assert.ok(!pengaduan.aktif(ID));
});

// T-F4.1-02: ekstraksi dan tanya ulang data pengaduan (REQ-2.2)

test('req_2_2 satu ucapan memuat keempat data wajib', () => {
  const h = ekstrak('Saya membeli Sirup Batuk Sehat kemarin, setelah diminum anak saya demam dan muncul ruam. Nama saya Ahmad Fauzi, nomor telepon saya 0812 3456 7890.');
  assert.equal(h.namaProduk, 'Sirup Batuk Sehat');
  assert.equal(h.kronologi, 'setelah diminum anak saya demam dan muncul ruam');
  assert.equal(h.namaPelapor, 'Ahmad Fauzi');
  assert.equal(h.nomorTelepon, '081234567890');
});

test('req_2_2 ucapan ketik santai dengan "nama X" dan "nomer telpon" tetap memberi keempat data', () => {
  const kurang = ['namaProduk', 'kronologi', 'namaPelapor', 'nomorTelepon'];
  const h = ekstrak('nama produk susu greenfield,saya kemarin beli padahal expired masi lama tapi setelah minum peut lgsg mual,nama hariz,nomer telpon 08968128888', null, {}, kurang);
  assert.equal(h.namaProduk, 'susu greenfield');
  assert.equal(h.kronologi, 'saya kemarin beli padahal expired masi lama tapi setelah minum peut lgsg mual');
  assert.equal(h.namaPelapor, 'hariz');
  assert.equal(h.nomorTelepon, '08968128888');
});

test('req_2_2 jawaban sesuai template layanan 2 (berlabel atau berurutan) langsung lengkap tanpa tanya ulang', async () => {
  const kasus = [
    ['nama produk: susu greenfield, kronologi: setelah minum perut mual dan muntah, nama: hariz, no hp: 08968128888',
      ['susu greenfield', 'setelah minum perut mual dan muntah', 'hariz', '08968128888']],
    ['Nama produk: Susu Greenfield\nKronologi: setelah diminum perut saya mual\nNama: Hariz Adhim\nNomor telepon: 08968128888',
      ['Susu Greenfield', 'setelah diminum perut saya mual', 'Hariz Adhim', '08968128888']],
    ['produk susu greenfield, kronologinya setelah minum perut mual, nama hariz, telepon 08968128888',
      ['susu greenfield', 'setelah minum perut mual', 'hariz', '08968128888']],
    ['nama produk susu greenfield, kronologi saya beli kemarin tapi setelah minum perut mual, nama hariz, nomor telepon 08968128888',
      ['susu greenfield', 'saya beli kemarin tapi setelah minum perut mual', 'hariz', '08968128888']],
    ['susu greenfield, setelah minum perut langsung mual, hariz, 08968128888',
      ['susu greenfield', 'setelah minum perut langsung mual', 'hariz', '08968128888']],
    ['susu greenfield, perut saya mual setelah minum susunya, hariz, 0896 8128 888',
      ['susu greenfield', 'perut saya mual setelah minum susunya', 'hariz', '08968128888']],
    ['susu greenfield kemarin saya beli di indomaret lalu diminum perut saya sakit, nama saya hariz, 08968128888',
      ['susu greenfield', 'susu greenfield kemarin saya beli di indomaret lalu diminum perut saya sakit', 'hariz', '08968128888']],
    ['Mie instan sedap, ada belatung di dalam bungkusnya waktu dibuka, Rina, 081234567890',
      ['Mie instan sedap', 'ada belatung di dalam bungkusnya waktu dibuka', 'Rina', '081234567890']],
  ];
  for (const [ucapan, [namaProduk, kronologi, namaPelapor, nomorTelepon]] of kasus) {
    assert.deepEqual(ekstrak(ucapan, null, {}, [...FIELD_PENGADUAN]), { namaProduk, kronologi, namaPelapor, nomorTelepon }, ucapan);
    const c = new PengaduanController({ gerbang: new GerbangPengaduanTiruan() });
    c.mulai(ID);
    assert.equal((await tanganiLaluBenarkan(c, ID, ucapan)).lengkap, true, ucapan);
  }
});

test('req_2_2 bentuk singkat pengantar nama pelapor dikenali, nama toko atau produk tidak', () => {
  for (const [ucapan, nama] of [['nama hariz', 'hariz'], ['namanya Rina Wati', 'Rina Wati'], ['nama aku Budi', 'Budi'], ['nama gw Andi', 'Andi']]) {
    assert.equal(ekstrak(`Susu Greenfield bikin mual, ${ucapan}, 081234567890`).namaPelapor, nama, ucapan);
  }
  assert.equal(ekstrak('Saya beli susu di toko, nama tokonya Indomaret, setelah minum mual').namaPelapor, undefined);
  assert.equal(ekstrak('Nama produknya Krim Glowing Ajaib').namaPelapor, undefined);
});

test('req_2_2 data sebagian hanya mengisi yang disebutkan', () => {
  const h = ekstrak('Nama produknya Krim Glowing Ajaib. Atas nama Siti Aminah.');
  assert.deepEqual(h, { namaProduk: 'Krim Glowing Ajaib', namaPelapor: 'Siti Aminah' });
});

test('req_2_2 nomor telepon diterima dalam bentuk angka, +62, dan kata', () => {
  assert.equal(ekstrak('nomor saya 0812-3456-7890').nomorTelepon, '081234567890');
  assert.equal(ekstrak('+62 812 3456 7890').nomorTelepon, '081234567890');
  assert.equal(ekstrak('nol delapan satu dua tiga empat lima enam tujuh delapan sembilan nol').nomorTelepon, '081234567890');
});

test('req_2_2 validasi format nomor telepon Indonesia', () => {
  assert.equal(validasiNomorTelepon('0812 3456 7890'), '081234567890');
  assert.equal(validasiNomorTelepon('+6281234567890'), '081234567890');
  assert.equal(validasiNomorTelepon('6281234567890'), '081234567890');
  for (const n of ['12345', '0812', '02112345678', '081234567890123', '', null, 'abc']) assert.equal(validasiNomorTelepon(n), null, String(n));
  assert.deepEqual(ekstrak('nomor saya 08123456'), {});
});

test('req_2_2 jawaban singkat atas pertanyaan tanya ulang diterima apa adanya', () => {
  assert.equal(ekstrak('Budi Santoso', 'namaPelapor').namaPelapor, 'Budi Santoso');
  assert.equal(ekstrak('Nama saya Budi', 'namaPelapor').namaPelapor, 'Budi');
  assert.equal(ekstrak('Obat Flu Cepat Sembuh', 'namaProduk').namaProduk, 'Obat Flu Cepat Sembuh');
  assert.equal(ekstrak('Perut saya mual dan pusing setelah minum obatnya', 'kronologi').kronologi, 'Perut saya mual dan pusing setelah minum obatnya');
});

test('req_2_2 ucapan tanpa isi tidak mengisi data yang ditanyakan', () => {
  for (const f of FIELD_PENGADUAN) assert.deepEqual(ekstrak('iya', f), {}, f);
  assert.deepEqual(ekstrak('hmm', 'kronologi'), {});
  assert.deepEqual(ekstrak('ya sudah', 'namaPelapor'), {});
});

test('req_2_2 data lain dalam ucapan tidak dianggap jawaban atas data yang ditanyakan', () => {
  assert.deepEqual(ekstrak('Nama saya Budi Santoso', 'kronologi'), { namaPelapor: 'Budi Santoso' });
});

test('req_2_2 kata keterangan waktu dan nama anggota keluarga tidak tertangkap sebagai data', () => {
  assert.equal(ekstrak('Susu kental manis merek A, saya beli kemarin dan anak saya sakit perut', 'namaProduk').namaProduk, undefined);
  assert.equal(ekstrak('anak saya bernama Budi muntah setelah minum sirup obat batuk').namaPelapor, undefined);
});

// Kalimat persis SRS Tabel B.3 (Basic Path, Alternative Path 1, Exception Path 1).
const SRS_BASIC = 'Krim Wajah Glowing membuat kulit saya iritasi setelah dua hari pemakaian. Nama saya Budi Santoso, nomor telepon 081234567890.';
const SRS_ALTERNATIF = 'Krim Wajah Glowing membuat kulit saya iritasi. Nama saya Budi Santoso.';
const SRS_EXCEPTION = 'Krim Wajah Glowing membuat kulit saya iritasi.';

test('req_2_2 kalimat Basic Path SRS: nama produk di awal kalimat tertangkap dan kronologi tidak terpotong', () => {
  assert.deepEqual(ekstrak(SRS_BASIC), {
    namaProduk: 'Krim Wajah Glowing',
    kronologi: 'Krim Wajah Glowing membuat kulit saya iritasi setelah dua hari pemakaian',
    namaPelapor: 'Budi Santoso',
    nomorTelepon: '081234567890',
  });
});

test('req_2_2 kalimat Alternative Path dan Exception Path SRS hanya mengisi data yang disebutkan', () => {
  assert.deepEqual(ekstrak(SRS_ALTERNATIF), {
    namaProduk: 'Krim Wajah Glowing', kronologi: 'Krim Wajah Glowing membuat kulit saya iritasi', namaPelapor: 'Budi Santoso',
  });
  assert.deepEqual(ekstrak(SRS_EXCEPTION), { namaProduk: 'Krim Wajah Glowing', kronologi: 'Krim Wajah Glowing membuat kulit saya iritasi' });
});

test('req_2_2 kalimat akibat: anak kalimat dibuang, subjek kata ganti atau permintaan bukan nama produk', () => {
  assert.equal(ekstrak('Krim Wajah Glowing yang saya beli membuat kulit saya iritasi.').namaProduk, 'Krim Wajah Glowing');
  assert.equal(ekstrak('Nama saya Budi Santoso, Sabun Wangi bikin kulit anak saya gatal.').namaProduk, 'Sabun Wangi');
  assert.equal(ekstrak('Setelah dua hari, Krim Wajah Glowing membuat kulit saya iritasi.').kronologi, 'Setelah dua hari, Krim Wajah Glowing membuat kulit saya iritasi');
  assert.deepEqual(ekstrak('Krim Wajah Glowing yang membuat kulit saya iritasi.'), {
    namaProduk: 'Krim Wajah Glowing', kronologi: 'Krim Wajah Glowing yang membuat kulit saya iritasi',
  });
  // Produk dikenali lewat kata kerja: kalimatnya tetap utuh sebagai kronologi, keluhannya tidak hilang.
  assert.deepEqual(ekstrak('Saya membeli Krim Wajah Glowing yang membuat kulit saya iritasi setelah dua hari pemakaian.'), {
    namaProduk: 'Krim Wajah Glowing', kronologi: 'Saya membeli Krim Wajah Glowing yang membuat kulit saya iritasi setelah dua hari pemakaian',
  });
  assert.deepEqual(ekstrak('Saya mau membuat pengaduan produk'), {});
  assert.deepEqual(ekstrak('Krim ini membuat kulit saya gatal'), {});
});

test('req_2_2 prompt tanya ulang per data persis kamus Lampiran A', () => {
  assert.equal(PESAN_MINTA_NOMOR_TELEPON, 'Mohon sebutkan nomor telepon Anda.');
  assert.equal(PROMPT_DATA_KURANG.nomorTelepon.pesan, 'Mohon sebutkan nomor telepon Anda.');
  assert.equal(PROMPT_DATA_KURANG.namaProduk.pesan, 'Mohon sebutkan nama produk yang Anda adukan.');
  assert.equal(PROMPT_DATA_KURANG.kronologi.pesan, 'Mohon ceritakan kronologi kejadiannya.');
  assert.equal(PROMPT_DATA_KURANG.namaPelapor.pesan, 'Mohon sebutkan nama Anda.');
  assert.deepEqual(Object.keys(PROMPT_DATA_KURANG), FIELD_PENGADUAN);
});

test('req_2_2 data tidak lengkap hanya memicu tanya ulang untuk data yang kurang', async () => {
  const c = new PengaduanController();
  c.mulai(ID);
  let h = await c.tangani(ID, 'Saya beli Sirup Batuk Sehat kemarin, setelah diminum anak saya demam dan muncul ruam.');
  assert.equal(h.lengkap, false);
  assert.deepEqual(h.kurang, ['namaPelapor', 'nomorTelepon']);
  // Data yang kurang ditanyakan bersamaan agar bisa dijawab sekaligus.
  assert.equal(h.jawaban, 'Mohon sebutkan nama dan nomor telepon Anda. Boleh disebutkan sekaligus.');
  assert.equal(h.suara, 'kurang-nama-telepon');
  h = await c.tangani(ID, 'Ahmad Fauzi');
  assert.deepEqual(h.kurang, ['nomorTelepon']);
  assert.equal(h.jawaban, 'Mohon sebutkan nomor telepon Anda.');
  assert.equal(h.suara, 'ulang-telepon');
  // Nomor tidak valid: tetap hanya nomor yang ditanyakan ulang, data lain tidak hilang, dan salahnya dijelaskan.
  h = await c.tangani(ID, 'nomor saya 0812345');
  assert.deepEqual(h.kurang, ['nomorTelepon']);
  assert.equal(h.jawaban, PESAN_NOMOR_SALAH.pendek.pesan);
  assert.equal(h.suara, 'telepon-pendek');
  // Tidak ada angka yang terdengar: cukup diminta ulang dengan pesan baku.
  h = await c.tangani(ID, 'sebentar ya');
  assert.equal(h.jawaban, 'Mohon sebutkan nomor telepon Anda.');
});

// Masukan uji coba 2026-11-25: nama produk yang didahului kata kerja tidak baku ("konsumsi", "minum", "pakai") tidak
// tertangkap, jadi agen menanyakan ulang nama produk yang sudah disebut.

test('req_2_2 transkrip uji coba: nama produk setelah kata kerja tidak baku tidak ditanyakan ulang', async () => {
  const c = new PengaduanController();
  c.mulai(ID);
  const h = await c.tangani(ID, 'saya mengalami sesak nafas setelah konsumsi susu uht greenfield');
  assert.deepEqual(h.kurang, ['namaPelapor', 'nomorTelepon']);
  assert.equal(h.jawaban, 'Mohon sebutkan nama dan nomor telepon Anda. Boleh disebutkan sekaligus.');
});

test('req_2_2 nama produk dikenali setelah kata kerja konsumsi tidak baku', () => {
  for (const [ucapan, produk] of [
    ['saya mengalami sesak nafas setelah konsumsi susu uht greenfield', 'susu uht greenfield'],
    ['anak saya muntah setelah mengkonsumsi Biskuit Coklat Ceria', 'Biskuit Coklat Ceria'],
    ['saya pusing setelah minum Jamu Pegal Linu kemarin', 'Jamu Pegal Linu'],
    ['kulit saya gatal setelah pakai Krim Wajah Glowing', 'Krim Wajah Glowing'],
    ['perut saya sakit sehabis makan Mie Instan Pedas', 'Mie Instan Pedas'],
    ['saya diare setelah memakan Sosis Ayam Enak', 'Sosis Ayam Enak'],
  ]) {
    assert.equal(ekstrak(ucapan).namaProduk, produk, ucapan);
  }
});

// Masukan uji coba 2026-11-04: nomor ditanya berulang tanpa penjelasan, dan data ditanyakan satu per satu.

test('req_2_2 transkrip uji coba: jawaban pertama tanpa pola tetap diisi, sisanya ditanyakan sekaligus', async () => {
  const c = new PengaduanController();
  c.mulai(ID);
  let h = await c.tangani(ID, 'Susan Greenfield');
  assert.deepEqual(h.kurang, ['kronologi', 'namaPelapor', 'nomorTelepon']);
  assert.equal(h.jawaban, 'Mohon sebutkan kronologi kejadian, nama, dan nomor telepon Anda. Boleh disebutkan sekaligus.');
  h = await c.tangani(ID, 'Kulit saya merah dan gatal-gatal, Abin, kosong lapan lima enam lapan tujuh');
  assert.deepEqual(h.kurang, ['nomorTelepon']);
  assert.equal(h.jawaban, PESAN_NOMOR_SALAH.pendek.pesan);
  h = await tanganiLaluBenarkan(c, ID, 'Kosong delapan dua satu tiga satu tujuh tiga empat belas kosong enam');
  assert.deepEqual(h.data, { namaProduk: 'Susan Greenfield', kronologi: 'Kulit saya merah dan gatal-gatal', namaPelapor: 'Abin', nomorTelepon: '082131731406' });
});

test('req_2_2 keempat data dalam satu ucapan tanpa kata pengantar', () => {
  const h = ekstrak('Susu Greenfield, kulit saya merah dan gatal-gatal, Abin, 0821 3173 1406.', null, {}, FIELD_PENGADUAN);
  assert.deepEqual(h, { nomorTelepon: '082131731406', namaProduk: 'Susu Greenfield', kronologi: 'kulit saya merah dan gatal-gatal', namaPelapor: 'Abin' });
});

test('req_2_2 potongan pengantar dan keterangan waktu tidak dianggap data', () => {
  assert.deepEqual(ekstrak('Saya beli kemarin, nomor saya', 'namaPelapor', {}, ['namaPelapor', 'nomorTelepon']), {});
  assert.deepEqual(ekstrak('Lu kenapa?', 'namaProduk', {}, FIELD_PENGADUAN), {});
});

test('req_2_2 nomor diucapkan dengan belasan, puluhan, dan "lapan"', () => {
  assert.equal(digitDariUcapan('kosong delapan dua satu tiga satu tujuh tiga empat belas kosong enam'), '082131731406');
  assert.equal(digitDariUcapan('nol lapan satu dua dua puluh satu sebelas sepuluh dua puluh'), '081221111020');
  assert.equal(ekstrak('nol delapan satu dua tiga empat lima enam tujuh delapan sembilan belas').nomorTelepon, '081234567819');
});

test('req_2_2 alasan nomor ditolak: kurang angka, kelebihan angka, atau bukan 08', () => {
  assert.equal(masalahNomorTelepon('kosong lapan lima enam lapan tujuh'), 'pendek');
  assert.equal(masalahNomorTelepon('0812 3456 7890 1234'), 'panjang');
  assert.equal(masalahNomorTelepon('satu dua tiga empat lima enam tujuh delapan sembilan nol'), 'awalan');
  assert.equal(masalahNomorTelepon('0812 3456 7890'), null);
  assert.equal(masalahNomorTelepon('halo'), null);
  // Berawalan 08 dan panjangnya pas, tetapi awalannya tidak dipakai operator seluler mana pun.
  assert.equal(masalahNomorTelepon('0801 2345 6789'), 'operator');
  assert.equal(nomorTeleponDariUcapan('0801 2345 6789'), null);
  assert.equal(validasiNomorTelepon('08041234567'), null);
  for (const n of ['081112345678', '082112345678', '085212345678', '087712345678', '083812345678', '089612345678', '088112345678']) {
    assert.equal(validasiNomorTelepon(n), n);
  }
});

test('dosen_5_des nomor dibacakan ulang per angka dan jawaban ya/tidak dikenali', () => {
  assert.equal(pesanKonfirmasiNomor('081234567890'), 'Nomor telepon Anda nol delapan satu dua, tiga empat lima enam, tujuh delapan sembilan nol. Apakah sudah benar?');
  for (const u of ['Ya', 'Iya, benar.', 'betul', 'sudah benar', 'Nggak salah kok']) assert.equal(jawabanKonfirmasi(u), 'ya', u);
  for (const u of ['Tidak', 'Tidak, salah.', 'bukan', 'salah nomornya', 'belum']) assert.equal(jawabanKonfirmasi(u), 'tidak', u);
  for (const u of ['hmm', 'apa?', '']) assert.equal(jawabanKonfirmasi(u), null, u);
});

test('dosen_5_des tiket pengaduan terbit hanya setelah nomor dibenarkan; tidak, nomor lain, dan jawaban ragu ditangani', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  const tercatat = catatTerbit(gerbang);
  const giliran = (ucapan) => prosesGiliranPengaduan({ pengaduan, riwayat, id: ID, ucapan, ip: '1.1.1.1' });
  let h = await giliran(UCAPAN_LENGKAP);
  assert.equal(h.tahap, 'konfirmasi_nomor');
  assert.equal(h.jawaban, pesanKonfirmasiNomor('081234567890'));
  assert.equal(h.suara, null);
  h = await giliran('hmm');
  assert.equal(h.jawaban, PESAN_KONFIRMASI_ULANG);
  assert.equal(h.suara, '/voice/statis/konfirmasi-ulang');
  h = await giliran('tidak, salah');
  assert.equal(h.jawaban, PESAN_NOMOR_DIKOREKSI);
  h = await giliran('0813 1111 2222');
  assert.equal(h.jawaban, pesanKonfirmasiNomor('081311112222'));
  // Langsung menyebut nomor lain saat dikonfirmasi juga dibacakan ulang.
  h = await giliran('bukan, nomornya 0857 3333 4444');
  assert.equal(h.jawaban, pesanKonfirmasiNomor('085733334444'));
  assert.equal(tercatat.length, 0);
  h = await giliran('iya benar');
  assert.match(h.jawaban, /^Pengaduan Anda telah dicatat/);
  assert.equal(tercatat[0].nomorTelepon, '085733334444');
  // Nomor yang dibacakan ulang tidak sampai ke model, dalam bentuk angka maupun kata.
  const model = JSON.stringify(riwayat.untukModel(ID));
  for (const rahasia of ['0857', '0813', 'nol delapan']) assert.ok(!model.includes(rahasia), rahasia);
});

test('req_2_2 setiap prompt data kurang punya suara statis', () => {
  for (let m = 1; m < 16; m++) {
    const kurang = FIELD_PENGADUAN.filter((_, i) => m & (1 << i));
    const { pesan, suara } = promptDataKurang(kurang);
    if (kurang.length === 1) assert.deepEqual({ pesan, suara }, PROMPT_DATA_KURANG[kurang[0]]);
    else assert.equal(SUARA_PENGADUAN[suara], pesan);
  }
  for (const { pesan, suara } of Object.values(PESAN_NOMOR_SALAH)) assert.equal(SUARA_PENGADUAN[suara], pesan);
});

test('req_2_2 data lengkap lanjut ke penerbitan tiket tanpa tanya ulang', async () => {
  const c = new PengaduanController();
  c.mulai(ID);
  await c.tangani(ID, 'Nama produknya Sirup Batuk Sehat. Setelah diminum anak saya demam dan muncul ruam.');
  await c.tangani(ID, 'Ahmad Fauzi');
  const h = await tanganiLaluBenarkan(c, ID, '0812 3456 7890');
  assert.equal(h.lengkap, true);
  assert.deepEqual(h.data, {
    namaProduk: 'Sirup Batuk Sehat', kronologi: 'Setelah diminum anak saya demam dan muncul ruam', namaPelapor: 'Ahmad Fauzi', nomorTelepon: '081234567890',
  });
});

test('req_2_2 ekstraktor lain bisa dipasang lewat interface', async () => {
  const c = new PengaduanController({ ekstraktor: { ekstrak: async () => ({ namaProduk: 'A', kronologi: 'b c d', namaPelapor: 'E', nomorTelepon: '+6281234567890' }) } });
  c.mulai(ID);
  const h = await tanganiLaluBenarkan(c, ID, 'apa saja');
  assert.equal(h.lengkap, true);
  assert.equal(h.data.nomorTelepon, '081234567890');
});

// T-F4.2-02: penerbitan tiket pengaduan (REQ-2.3, REQ-2.4, BR-1)

const UCAPAN_LENGKAP = 'Nama produknya Sirup Batuk Sehat. Setelah diminum anak saya demam dan muncul ruam. Nama saya Ahmad Fauzi, nomor telepon saya 0812 3456 7890.';

function rakitan(opsi = {}) {
  const gerbang = new GerbangPengaduanTiruan(() => new Date('2026-11-02T03:00:00Z'));
  const pengaduan = new PengaduanController({ gerbang, ...opsi });
  const riwayat = new RiwayatPanggilan();
  pilihMenu(riwayat, pengaduan, ID, 2);
  return { gerbang, pengaduan, riwayat };
}

test('req_2_3 pesan tiket pengaduan sama persis dengan kamus PRD Lampiran A', () => {
  assert.equal(
    pesanTiketPengaduan('ADU-20261102-0001'),
    'Pengaduan Anda telah dicatat dengan nomor tiket ADU-20261102-0001. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk tindak lanjutnya.',
  );
});

test('req_2_3 pengaduan lengkap menghasilkan satu tiket ADU dan pesan tiket diucapkan', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  const h = await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: UCAPAN_LENGKAP, ip: '1.1.1.1' });
  assert.equal(h.tiket, 'ADU-20261102-0001');
  assert.equal(h.jawaban, 'Pengaduan Anda telah dicatat dengan nomor tiket ADU-20261102-0001. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk tindak lanjutnya.');
  assert.equal(gerbang.tiketPerPercakapan.size, 1);
  // Masih di layanan 2: giliran berikutnya tetap di control ini, bukan ke AI.
  assert.ok(pengaduan.aktif(ID));
});

test('br_1 tiket tidak terbit sebelum keempat data lengkap', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  const h = await prosesGiliranPengaduan({ pengaduan, riwayat, id: ID, ucapan: 'Nama produknya Sirup Batuk Sehat.', ip: '1.1.1.1' });
  assert.equal(h.tiket, null);
  assert.equal(h.tahap, 'tanya_ulang');
  assert.equal(gerbang.tiketPerPercakapan.size, 0);
});

function catatTerbit(gerbang) {
  const tercatat = [];
  const asli = gerbang.terbitkanTiket.bind(gerbang);
  gerbang.terbitkanTiket = async (d) => { tercatat.push(d); return asli(d); };
  return tercatat;
}

test('req_2_3 skenario Basic Path SRS: satu kalimat lengkap langsung menerbitkan tiket', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  const tercatat = catatTerbit(gerbang);
  const h = await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: SRS_BASIC, ip: '1.1.1.1' });
  assert.equal(h.jawaban, 'Pengaduan Anda telah dicatat dengan nomor tiket ADU-20261102-0001. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk tindak lanjutnya.');
  assert.deepEqual(tercatat, [{
    percakapanId: ID, namaProduk: 'Krim Wajah Glowing', kronologi: 'Krim Wajah Glowing membuat kulit saya iritasi setelah dua hari pemakaian',
    namaPelapor: 'Budi Santoso', nomorTelepon: '081234567890',
  }]);
});

test('req_2_3 setelah tiket terbit agen menawarkan bantuan lagi, lalu "tidak, terima kasih" menutup panggilan', async () => {
  const { pengaduan, riwayat } = rakitan();
  const h = await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: SRS_BASIC, ip: '1.1.1.1' });
  // Pesan tiket tetap sama dengan kamus; tawaran diucapkan terpisah sesudahnya.
  assert.equal(h.jawaban, 'Pengaduan Anda telah dicatat dengan nomor tiket ADU-20261102-0001. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk tindak lanjutnya.');
  assert.equal(h.tawaran, PESAN_TAWARAN_PENUTUP);
  assert.equal(riwayat.jawabanTerakhir(ID), `${h.jawaban} ${PESAN_TAWARAN_PENUTUP}`);
  assert.equal(inginMenutup('tidak, terima kasih', riwayat.jawabanTerakhir(ID)), true);
  assert.equal(inginMenutup('ya, saya mau tanya obat batuk', riwayat.jawabanTerakhir(ID)), false);
});

test('req_2_2 skenario Alternative Path 1 SRS: hanya nomor telepon yang ditanyakan kembali', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  const tercatat = catatTerbit(gerbang);
  let h = await prosesGiliranPengaduan({ pengaduan, riwayat, id: ID, ucapan: SRS_ALTERNATIF, ip: '1.1.1.1' });
  assert.equal(h.jawaban, 'Mohon sebutkan nomor telepon Anda.');
  assert.equal(h.kurang, 1);
  h = await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: '081234567890', ip: '1.1.1.1' });
  assert.equal(h.jawaban, 'Pengaduan Anda telah dicatat dengan nomor tiket ADU-20261102-0001. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk tindak lanjutnya.');
  assert.equal(tercatat[0].namaProduk, 'Krim Wajah Glowing');
  assert.equal(tercatat[0].kronologi, 'Krim Wajah Glowing membuat kulit saya iritasi');
});

test('req_2_5 skenario Exception Path 1 SRS: data sebagian disimpan tanpa tiket', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  await prosesGiliranPengaduan({ pengaduan, riwayat, id: ID, ucapan: SRS_EXCEPTION, ip: '1.1.1.1' });
  const hasil = await pengaduan.panggilanBerakhir(ID);
  assert.equal(hasil.pesan, 'Panggilan berakhir. Pengaduan belum lengkap sehingga nomor tiket tidak diterbitkan.');
  const simpan = gerbang.tidakLengkap.get(ID);
  assert.equal(simpan.namaProduk, 'Krim Wajah Glowing');
  assert.equal(simpan.kronologi, 'Krim Wajah Glowing membuat kulit saya iritasi');
  assert.equal(gerbang.tiketPerPercakapan.size, 0);
});

// Satu percakapan satu tiket (tiket.percakapan_id unik): pengaduan kedua tidak boleh dijawab seolah tercatat.

test('req_2_3 pesan pengaduan kedua sama persis dengan kamus Lampiran A (batas percakapan satu panggilan)', () => {
  assert.equal(PESAN_BATAS_PERCAKAPAN, 'Batas percakapan untuk panggilan ini sudah tercapai. Silakan akhiri dan mulai panggilan baru.');
  assert.equal(PESAN_BATAS_PERCAKAPAN, PESAN_BATAS_AI.panggilan);
});

test('req_2_3 tetap di layanan 2 atau menekan 2 lagi setelah tiket terbit tidak mencatat atau mengaku mencatat pengaduan kedua', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  const tercatat = catatTerbit(gerbang);
  await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: SRS_BASIC, ip: '1.1.1.1' });
  // [] = langsung menyampaikan pengaduan kedua tanpa memilih menu lagi.
  for (const pilihan of [[], [2], [1, 2]]) {
    for (const n of pilihan) pilihMenu(riwayat, pengaduan, ID, n);
    // Ucapan tetap ditangani gateway tanpa AI, supaya data pelapor tidak sampai ke model.
    assert.ok(pengaduan.aktif(ID));
    const h = await prosesGiliranPengaduan({ pengaduan, riwayat, id: ID, ucapan: UCAPAN_LENGKAP, ip: '1.1.1.1' });
    assert.equal(h.jawaban, PESAN_BATAS_PERCAKAPAN);
    assert.equal(h.tiket, null);
    assert.equal(h.suara, null);
  }
  assert.equal(tercatat.length, 1);
  const model = JSON.stringify(riwayat.untukModel(ID));
  for (const data of ['Ahmad Fauzi', 'Budi Santoso', '0812', 'Sirup Batuk Sehat']) assert.ok(!model.includes(data));
  assert.equal(await pengaduan.panggilanBerakhir(ID), null);
  assert.equal(gerbang.tidakLengkap.size, 0);
});

test('req_2_3 memilih layanan 1 setelah tiket terbit kembali ke alur UC-01', async () => {
  const { pengaduan, riwayat } = rakitan();
  await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: SRS_BASIC, ip: '1.1.1.1' });
  pilihMenu(riwayat, pengaduan, ID, 2);
  pilihMenu(riwayat, pengaduan, ID, 1);
  assert.ok(!pengaduan.aktif(ID));
});

test('req_2_3 giliran yang tiketnya terbit selama ekstraksi tidak menerbitkan atau mengaku mencatat lagi', async () => {
  let lepas;
  const tahan = new Promise((r) => { lepas = r; });
  const ekstraktor = new EkstraktorAturan();
  const { gerbang, pengaduan } = rakitan({ ekstraktor: { ekstrak: async (u, k) => (u === 'tahan' ? (await tahan, {}) : ekstraktor.ekstrak(u, k)) } });
  const tercatat = catatTerbit(gerbang);
  const kedua = pengaduan.tangani(ID, 'tahan');
  assert.match((await tanganiLaluBenarkan(pengaduan, ID, SRS_BASIC)).jawaban, /^Pengaduan Anda telah dicatat/);
  lepas();
  assert.equal((await kedua).jawaban, PESAN_BATAS_PERCAKAPAN);
  assert.equal(tercatat.length, 1);
});

test('req_2_3 retry setelah gagal terbit tidak membuat tiket ganda', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  const asli = gerbang.terbitkanTiket.bind(gerbang);
  let gagal = true;
  gerbang.terbitkanTiket = async (d) => {
    const nomor = await asli(d);
    if (gagal) { gagal = false; throw new Error('jaringan putus setelah tiket tersimpan'); }
    return nomor;
  };
  await assert.rejects(prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: UCAPAN_LENGKAP, ip: '1.1.1.1' }));
  assert.ok(pengaduan.aktif(ID));
  const h = await prosesGiliranPengaduan({ pengaduan, riwayat, id: ID, ucapan: 'baik, terima kasih', ip: '1.1.1.1' });
  assert.equal(h.tiket, 'ADU-20261102-0001');
  assert.equal(gerbang.tiketPerPercakapan.size, 1);
});

test('req_2_3 giliran serentak berbagi satu penerbitan', async () => {
  const { gerbang, pengaduan } = rakitan();
  let panggilan = 0;
  const asli = gerbang.terbitkanTiket.bind(gerbang);
  gerbang.terbitkanTiket = async (d) => { panggilan++; return asli(d); };
  await pengaduan.tangani(ID, UCAPAN_LENGKAP);
  const [a, b] = await Promise.all([pengaduan.tangani(ID, 'ya'), pengaduan.tangani(ID, 'ya')]);
  assert.equal(panggilan, 1);
  assert.equal(a.tiket, b.tiket);
});

test('req_2_3 giliran pengaduan lengkap tidak memanggil AI dan ucapan mentah tidak masuk riwayat', async () => {
  const { pengaduan, riwayat } = rakitan();
  await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: UCAPAN_LENGKAP, ip: '1.1.1.1' });
  // prosesGiliranPengaduan tidak punya akses ke klien AI; yang bisa dibuktikan: apa pun yang akan dikirim ke model bersih dari data pelapor.
  const kePrompt = JSON.stringify(riwayat.untukModel(ID));
  for (const rahasia of ['Ahmad Fauzi', '0812', '081234567890', 'Sirup Batuk Sehat', 'demam dan muncul ruam']) assert.ok(!kePrompt.includes(rahasia), rahasia);
});

test('req_2_3 batas penerbitan tiket per panggilan memicu BatasTiketTercapai tanpa tiket', async () => {
  const pembatas = new PembatasTiket({ perPanggilan: 1, perIpHarian: 5, perNomorHarian: 3 });
  const { gerbang, pengaduan } = rakitan({ pembatas });
  pembatas.cadangkan(ID, '1.1.1.1', '081200000000');
  await assert.rejects(tanganiLaluBenarkan(pengaduan, ID, UCAPAN_LENGKAP, { ip: '1.1.1.1' }), BatasTiketTercapai);
  assert.equal(gerbang.tiketPerPercakapan.size, 0);
});

// T-F4.3-01: panggilan berakhir sebelum data lengkap (REQ-2.5)

test('req_2_5 pesan pengaduan tidak lengkap sama persis dengan kamus PRD Lampiran A', () => {
  assert.equal(PESAN_PENGADUAN_TIDAK_LENGKAP, 'Panggilan berakhir. Pengaduan belum lengkap sehingga nomor tiket tidak diterbitkan.');
});

test('req_2_5 akhiri panggilan dengan data sebagian menyimpan pengaduan_tidak_lengkap tanpa tiket', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  await prosesGiliranPengaduan({ pengaduan, riwayat, id: ID, ucapan: 'Nama produknya Krim Glowing Ajaib. Atas nama Siti Aminah.', ip: '1.1.1.1' });
  const hasil = await pengaduan.panggilanBerakhir(ID);
  assert.equal(hasil.pesan, PESAN_PENGADUAN_TIDAK_LENGKAP);
  assert.equal(hasil.tersimpan, true);
  const simpan = gerbang.tidakLengkap.get(ID);
  assert.equal(simpan.status, 'pengaduan_tidak_lengkap');
  assert.equal(simpan.namaProduk, 'Krim Glowing Ajaib');
  assert.equal(simpan.namaPelapor, 'Siti Aminah');
  assert.equal(gerbang.tiketPerPercakapan.size, 0);
  assert.ok(!pengaduan.aktif(ID));
});

test('req_2_5 akhiri panggilan tepat setelah menekan 2 tanpa data apa pun tidak menyimpan pengaduan', async () => {
  const { gerbang, pengaduan } = rakitan();
  let simpan = 0;
  gerbang.simpanTidakLengkap = async () => { simpan++; };
  const hasil = await pengaduan.panggilanBerakhir(ID);
  assert.deepEqual(hasil, { pesan: PESAN_PENGADUAN_TIDAK_LENGKAP, tersimpan: false, lengkap: 0 });
  assert.equal(simpan, 0);
  assert.ok(!pengaduan.aktif(ID));
});

test('req_2_5 akhiri berulang (tombol lalu koneksi putus) hanya menyimpan sekali', async () => {
  const { gerbang, pengaduan } = rakitan();
  await pengaduan.tangani(ID, SRS_EXCEPTION);
  let simpan = 0;
  const asli = gerbang.simpanTidakLengkap.bind(gerbang);
  gerbang.simpanTidakLengkap = async (d) => { simpan++; return asli(d); };
  const [a, b] = await Promise.all([pengaduan.panggilanBerakhir(ID), pengaduan.panggilanBerakhir(ID)]);
  assert.equal(simpan, 1);
  assert.ok(a && b === null);
});

test('req_2_5 pengaduan yang sudah bertiket atau bukan pengaduan tidak disimpan sebagai tidak lengkap', async () => {
  const { gerbang, pengaduan, riwayat } = rakitan();
  await prosesLaluBenarkan({ pengaduan, riwayat, id: ID, ucapan: UCAPAN_LENGKAP, ip: '1.1.1.1' });
  assert.equal(await pengaduan.panggilanBerakhir(ID), null);
  assert.equal(gerbang.tidakLengkap.size, 0);
  assert.equal(await pengaduan.panggilanBerakhir('7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b'), null);
});

test('req_2_5 galat penyimpanan tidak mengganggu penutupan panggilan', async () => {
  const { gerbang, pengaduan } = rakitan();
  await pengaduan.tangani(ID, SRS_EXCEPTION);
  gerbang.simpanTidakLengkap = async () => { throw new Error('down'); };
  const hasil = await pengaduan.panggilanBerakhir(ID);
  assert.equal(hasil.tersimpan, false);
  assert.equal(hasil.pesan, PESAN_PENGADUAN_TIDAK_LENGKAP);
});

test('req_2_5 penerbitan yang sedang berjalan saat panggilan berakhir tidak berakhir sebagai tidak lengkap', async () => {
  const { gerbang, pengaduan } = rakitan();
  const asli = gerbang.terbitkanTiket.bind(gerbang);
  gerbang.terbitkanTiket = async (d) => { await new Promise((r) => setTimeout(r, 20)); return asli(d); };
  await pengaduan.tangani(ID, UCAPAN_LENGKAP);
  const lengkap = pengaduan.tangani(ID, 'ya');
  await new Promise((r) => setImmediate(r));
  const akhir = pengaduan.panggilanBerakhir(ID);
  assert.equal((await lengkap).tiket, 'ADU-20261102-0001');
  assert.equal(await akhir, null);
  assert.equal(gerbang.tidakLengkap.size, 0);
});

test('req_2_5 koneksi putus: sesi tidak aktif yang dibuang memicu penyimpanan pengaduan tidak lengkap', async () => {
  let t = 0;
  const riwayat = new RiwayatPanggilan(() => t);
  const gerbang = new GerbangPengaduanTiruan();
  const pengaduan = new PengaduanController({ gerbang });
  riwayat.saatDibuang = (id) => { pengaduan.panggilanBerakhir(id); };
  pilihMenu(riwayat, pengaduan, ID, 2);
  await pengaduan.tangani(ID, SRS_EXCEPTION);
  t = 16 * 60 * 1000;
  riwayat.bersihkan();
  await new Promise((r) => setImmediate(r));
  assert.equal(gerbang.tidakLengkap.get(ID)?.status, 'pengaduan_tidak_lengkap');
});

// Kapasitas sesi dan penolakan server

const idKe = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

test('req_2_5 kapasitas penuh menggeser sesi tertua tanpa pengaduan dan tidak memicu penyimpanan tidak lengkap', async () => {
  const riwayat = new RiwayatPanggilan();
  const gerbang = new GerbangPengaduanTiruan();
  const pengaduan = new PengaduanController({ gerbang });
  const dibuang = [];
  riwayat.saatDibuang = (id) => dibuang.push(id);
  riwayat.dilindungi = (id) => pengaduan.aktif(id);
  pilihMenu(riwayat, pengaduan, idKe(0), 2); // pengaduan berjalan, paling tua
  for (let i = 1; i < 200; i++) riwayat.ambil(idKe(i));
  riwayat.ambil(idKe(500)); // sesi ke-201: yang tergeser idKe(1), bukan pengaduan idKe(0)
  assert.ok(pengaduan.aktif(idKe(0)));
  assert.ok(riwayat.sesi.has(idKe(0)));
  assert.ok(!riwayat.sesi.has(idKe(1)));
  assert.deepEqual(dibuang, []);
  assert.equal(gerbang.tidakLengkap.size, 0);
});

test('req_2_5 kapasitas penuh oleh pengaduan berjalan menolak sesi baru, bukan menggeser', () => {
  const riwayat = new RiwayatPanggilan();
  const pengaduan = new PengaduanController({ gerbang: new GerbangPengaduanTiruan() });
  riwayat.dilindungi = (id) => pengaduan.aktif(id);
  for (let i = 0; i < 200; i++) pilihMenu(riwayat, pengaduan, idKe(i), 2);
  assert.throws(() => riwayat.ambil(idKe(900)), SesiPenuh);
  assert.equal(riwayat.sesi.size, 200);
  for (let i = 0; i < 200; i++) assert.ok(pengaduan.aktif(idKe(i)));
});

test('req_2_5 kapasitas sesi pengaduan penuh menggeser sesi bertiket dulu, bukan pengaduan berjalan', async () => {
  const lengkap = { namaProduk: 'A', kronologi: 'b c d', namaPelapor: 'E', nomorTelepon: '081234567890' };
  const pengaduan = new PengaduanController({ gerbang: new GerbangPengaduanTiruan(), ekstraktor: { ekstrak: () => lengkap } });
  pengaduan.mulai(idKe(0)); // pengaduan berjalan, paling tua
  for (let i = 1; i < 500; i++) {
    pengaduan.mulai(idKe(i));
    await tanganiLaluBenarkan(pengaduan, idKe(i), 'data lengkap');
  }
  pengaduan.mulai(idKe(900));
  assert.ok(pengaduan.aktif(idKe(0)));
  assert.ok(!pengaduan.sesi.has(idKe(1)));
  assert.equal(pengaduan.sesi.size, 500);
});

test('req_2_5 sesi tidak aktif tetap memicu saatDibuang lewat bersihkan', () => {
  let t = 0;
  const riwayat = new RiwayatPanggilan(() => t);
  const dibuang = [];
  riwayat.saatDibuang = (id) => dibuang.push(id);
  riwayat.ambil(ID);
  t = 16 * 60 * 1000;
  riwayat.bersihkan();
  assert.deepEqual(dibuang, [ID]);
});

test('req_2_3 server menolak percakapan (409): alur pengaduan dihentikan dan tidak diulang', async () => {
  const gerbang = new GerbangPengaduanTiruan();
  gerbang.terbitkanTiket = async () => { throw new PercakapanDitolak(); };
  const { pengaduan } = rakitan({ gerbang });
  await assert.rejects(tanganiLaluBenarkan(pengaduan, ID, UCAPAN_LENGKAP), PercakapanDitolak);
  assert.ok(!pengaduan.aktif(ID));
});

test('req_2_5 server menolak penyimpanan tidak lengkap (409): dianggap tidak tersimpan', async () => {
  const gerbang = new GerbangPengaduanTiruan();
  gerbang.simpanTidakLengkap = async () => { throw new PercakapanDitolak(); };
  const { pengaduan } = rakitan({ gerbang });
  await pengaduan.tangani(ID, SRS_EXCEPTION);
  const hasil = await pengaduan.panggilanBerakhir(ID);
  assert.equal(hasil.tersimpan, false);
});

test('req_2_3 gerbang Supabase memetakan 409 menjadi PercakapanDitolak tanpa membocorkan isi respons', async () => {
  const asli = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ status: 'error', message: 'x' }), { status: 409 });
  try {
    const g = new GerbangPengaduanSupabase('https://contoh.supabase.co', 'kunci-uji');
    await assert.rejects(g.simpanTidakLengkap({ percakapanId: ID }), PercakapanDitolak);
  } finally {
    globalThis.fetch = asli;
  }
});

test('req_2_3 gerbang tiruan: satu percakapan satu tiket, format ADU-YYYYMMDD-NNNN', async () => {
  const g = new GerbangPengaduanTiruan(() => new Date('2026-11-02T03:00:00Z'));
  const d = { percakapanId: ID, namaProduk: 'A', kronologi: 'b c d', namaPelapor: 'E', nomorTelepon: '081234567890' };
  assert.equal(await g.terbitkanTiket(d), 'ADU-20261102-0001');
  assert.equal(await g.terbitkanTiket(d), 'ADU-20261102-0001');
  assert.equal(await g.terbitkanTiket({ ...d, percakapanId: '7f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b' }), 'ADU-20261102-0002');
  await assert.rejects(g.terbitkanTiket({ ...d, nomorTelepon: '' }));
});
