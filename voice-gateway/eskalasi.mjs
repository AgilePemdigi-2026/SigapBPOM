// Control UC-01 alur eskalasi (T-F1.4-03, REQ-1.7, NFR-6): pertanyaan medis atau keamanan konsumsi tidak dijawab AI,
// melainkan diteruskan ke petugas dengan tiket ESK. Seluruh alur memakai pesan baku tanpa memanggil AI.
import { KODE_IZIN_EDAR, kueriProduk } from './cekbpom.mjs';

/** Kamus pesan Lampiran A (UC-01 "Butuh petugas"). */
export const PESAN_BUTUH_PETUGAS = 'Pertanyaan Anda akan diteruskan kepada petugas. Mohon sebutkan nomor telepon Anda.';
/** Bagian kedua pesan "Butuh petugas", dipakai saat nomor tidak valid. Sama dengan pesan 422 Edge Function. */
export const PESAN_MINTA_ULANG_TELEPON = 'Mohon sebutkan nomor telepon Anda.';
/** Kamus pesan Lampiran A (UC-01 "Tiket eskalasi terbit"). */
export const pesanTiketEskalasi = (nomorTiket) => `Nomor tiket Anda ${nomorTiket}. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk menyampaikan jawabannya.`;

const sederhanakan = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const KONDISI_BADAN = 'hamil|menyusui|lansia|penderita|darah tinggi|diabetes|maag|asma|jantung|ginjal';
const KONDISI = `${KONDISI_BADAN}|bayi|balita|anak`;
const OBAT = 'obat|pil|kapsul|tablet|sirup|antibiotik|vitamin|suplemen|jamu|salep';
const MINUM = '(?:(?:di|me)?minum(?:in)?|(?:di|meng|me)?konsumsi|mengonsumsi|(?:di)?telan|(?:di)?suntik)(?:nya)?';
const PAKAI = `(?:${MINUM}|(?:di)?makan|(?:di)?pakai|memakai|(?:di)?pake|pemakaian|(?:di)?oles(?:in|kan)?|(?:di|meng)gunakan|penggunaan)`;
const ORANG = '(?:saya|aku|gue|gw|anak|bayi|balita|adik|adek|kakak|suami|istri|ibu|mama|bapak|ayah|papa|nenek|kakek|keponakan)(?:ku|nya)?';
const GAWAT = '(?:sesak|kejang|pingsan|berdarah|pe[nr]darahan)';
// Keluhan yang bukan kegunaan lazim di nama produk, jadi cukup disebut bersama orangnya.
const GEJALA = '(?:sakit|demam|pusing|mual|muntah|diare|mencret|nyeri|lemas|lemes|mimisan|bengkak|benjolan|keputihan|kesemutan|bentol|biduran)';
// Keluhan yang baru berarti medis bila muncul sesudah memakai sesuatu ("krim jerawat" saja bukan keluhan).
const REAKSI = `(?:${GAWAT}|${GEJALA}|panas|perih|gatal|gatel|ruam|batuk|(?<!warna )merah|kemerahan|kering|mengelupas|ngelupas|melepuh|iritasi|bruntusan|breakout|jerawat(?:an)?|bintik|berdebar|deg degan|gemetar|(?:me)?ngantuk|flek|haid|mens(?:truasi)?)`;
const UMUR = '(?:\\d+|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas)(?: (?:belas|puluh|setengah))? ?(?:tahun|thn|th|bulan|bln|minggu|hari)';
const BERUMUR = `(?:umur|usia|anak|bayi|balita)(?:nya)?\\b(?! (?:simpan|produk|izin)).{0,20}\\b${UMUR}`;
const BERI = '(?:dikasih|dikasi|(?<!terima )kasih|diberi)';
const GAPAPA = '(?:gapapa|gpp|(?:ga|gak|nggak|ngga|enggak|tidak|tak) (?:papa|apa apa|kenapa kenapa|kenapa napa))';

// Orang dengan keluhan, kecuali keluhannya kegunaan produk ("obat sakit kepala X") atau kemasan ("kalengnya bengkak").
const polaOrang = (gejala) => new RegExp(`\\b${ORANG}\\s+(?:\\S+\\s+){0,6}?(?<!\\b(?:obat|sirup|salep|krim|pereda|penurun|anti|untuk|buat|kaleng|kalengnya|kemasan|kemasannya)\\s)${gejala}\\b`);

// Nasihat medis, dosis, dan penilaian keamanan konsumsi untuk kondisi tertentu butuh penilaian petugas (NFR-6).
const POLA_MEDIS = [
  /\b(aman|boleh|bahaya|berbahaya)(kah)?\b.*\b(diminum|dikonsumsi|dimakan|dipakai|digunakan|minum|konsumsi)\b/,
  /\b(dosis|takaran|aturan minum|efek samping|overdosis|interaksi obat|alergi|keracunan|diagnosis)\b/,
  /\bobat (apa|(yang|yg) (cocok|bagus|ampuh))\b/,
  /\b(saya|anak saya|ibu saya|bapak saya|suami saya|istri saya)\b.*\b(sakit|demam|batuk|pilek|pusing|mual|muntah|diare|gatal|ruam|sesak|nyeri)\b/,
  // "minum promag tiap hari aman nggak": penilaian keamanan setelah kata konsumsi. "Pakai" saja tidak dihitung agar pertanyaan
  // umum yang ada di korpus ("tato temporer pakai henna aman ga") tetap dijawab dari sana.
  new RegExp(`\\b(?:${MINUM}|dimakan|dipakai|digunakan)\\b.*\\b(?:(?:aman|boleh|bahaya|berbahaya)(?:kah| (?:ga|gak|gk|nggak|ngga|enggak|engga|tidak))|${GAPAPA})\\b`),
  new RegExp(`\\b${GAPAPA}\\b.*\\b${MINUM}\\b`),
  // Tertelan, serta lupa, berhenti, salah, atau kelebihan minum. "Kemakan iklan" kiasan.
  /\b(?:(?:ter|ke)(?:telan|minum|makan)|ketelen)\b(?! (?:iklan|promo|hoaks|hoax|berita|omongan|janji|usia))/,
  new RegExp(`\\b(?:lupa|telat|terlambat|berhenti|stop|salah|kelebihan|keseringan|terlalu (?:banyak|sering)|kebanyakan(?! (?:orang|masyarakat|warga)))\\s+(?:\\S+\\s+)?${MINUM}\\b`),
  new RegExp(`\\b${MINUM}\\b.*\\b(?:kebanyakan|kelebihan|keseringan)\\b`),
  // Diminum bersamaan, frekuensi, dan waktu minum. Campuran bahan terlarang adalah soal produk, bukan cara minum.
  new RegExp(`\\b${MINUM}\\b.*\\b(?:bareng|barengan|bersamaan|berbarengan|sekaligus|(?:di)?campur(?! (?:dengan |sama )?(?:bahan|bko|boraks|formalin|pewarna))|berapa kali|kali sehari|(?:sebelum|sesudah|setelah) makan)\\b`),
  new RegExp(`\\b(?:bareng|barengan|bersamaan|berapa kali)\\b.*\\b${MINUM}\\b`),
  // Pemberian menurut umur ("umur 2 tahun dikasih ..."). Tanpa kata pemberian bisa nama produk ("susu anak 1 tahun X").
  new RegExp(`\\b${BERUMUR}\\b.*\\b(?:${BERI}|${PAKAI})\\b`),
  new RegExp(`\\b(?:${BERI}|${PAKAI})\\b.*\\b${BERUMUR}\\b`),
  /\b(?:dikasih|dikasi|diberi|minum|diobati) apa\b/,
  // Minta obat atau cara mengobati, juga bila syaratnya terdaftar ("rekomendasi obat flu yang sudah BPOM").
  new RegExp(`\\b(?:rekomen(?:dasi)?(?:in|kan|nya)?|(?:di)?saran(?:in|kan)?)\\s+(?:(?:dong|merek|merk|jenis|nama|beberapa)\\s+)?(?:${OBAT})\\b`),
  /\b(?:obatnya apa|apa obatnya)\b(?! (?:sudah|udah|belum|ada|asli|palsu|itu|ini))/,
  /\bcara (?:mengobati|ngobatin|menyembuhkan|nyembuhin|meredakan|ngeredain)\b/,
  polaOrang(GAWAT),
];

// Keluhan, termasuk setelah memakai produk. Laporan yang tegas tanpa pertanyaan tetap di alur pengaduan (REQ-2.1).
const POLA_KELUHAN = [
  polaOrang(GEJALA),
  new RegExp(`\\b${PAKAI}\\b.*\\b(?:terus|langsung|malah|jadi|menjadi|bikin|kok)\\s+(?:\\S+\\s+){0,2}?${REAKSI}\\b`),
  new RegExp(`\\b(?:setelah|sesudah|sehabis|habis|abis|sejak|semenjak|gara gara|akibat|karena|padahal)\\s+(?:\\S+\\s+){0,3}?${PAKAI}\\b.*\\b${REAKSI}\\b`),
  new RegExp(`\\b${REAKSI}\\b.*\\b(?:setelah|sesudah|sehabis|habis|abis|sejak|semenjak|gara gara|akibat|karena|padahal)\\s+(?:\\S+\\s+){0,3}?${PAKAI}\\b`),
];
const POLA_LAPOR_TEGAS = /\b(?:mau|ingin|pengen|pingin|hendak)\s+(?:\S+\s+)?(?:(?:me|nge)?lapor(?:kan|in)?|(?:meng|ng)adu(?:kan|in)?|pengaduan|komplain)\b/;
const POLA_TANYA_SARAN = /\b(?:apa|apakah|gimana|bagaimana|kenapa|boleh|bahaya)\b/;

// Mencari obat untuk suatu tujuan, pengaruh obat, dan kondisi pribadi. Kata registrasi atau iklan menandakan pertanyaan aturan
// ("obat untuk menurunkan berat badan harus punya izin edar?").
const POLA_PRIBADI = [
  new RegExp(`\\b(?:ada|adakah|minta|cari|butuh|perlu|tanya)\\s+(?!info|resep)(?:\\S+\\s+)?(?:${OBAT})\\b.*\\b(?:untuk|buat|biar|supaya)\\b`),
  new RegExp(`\\b(?:${OBAT})\\b.*\\b(?:ngaruh|berpengaruh|pengaruhnya|ketergantungan|kecanduan)\\b`),
  new RegExp(`\\b(?:saya|aku|gue|gw|istri|suami|anak)\\s+(?:\\S+\\s+){0,3}?(?:hamil|menyusui|mengidap|menderita|didiagnos[ai]s?|punya (?:riwayat|penyakit|keluhan|${KONDISI_BADAN}))\\b`),
];
const POLA_ATURAN = /\b(?:terdaftar|daftar|pendaftaran|izin|ijin|izinnya|registrasi|bpom|legal|ilegal|resmi|cek|edar|iklan|klaim|palsu|syarat|impor|ekspor)\b/;

// Kondisi pemakai sebagai sasaran penilaian. "... untuk ibu hamil", "bagi penderita diabetes" tetap medis walau ada kata registrasi.
const POLA_KONDISI = [
  new RegExp(`\\b(aman|bahaya|berbahaya|boleh|bisa|cocok|sesuai)\\b.*\\b(${KONDISI})\\b`),
  new RegExp(`\\b(untuk|bagi|buat)\\b( ibu| orang| pasien)? (${KONDISI})\\b`),
];
// "Apakah ..." tentang kondisi tertentu juga medis, kecuali pertanyaan registrasi produk yang namanya memuat anak atau bayi.
const POLA_TANYA_KONDISI = new RegExp(`\\bapakah\\b.*\\b(${KONDISI})\\b`);
// "Anak" dalam urusan keluarga atau administrasi bukan kondisi pemakai ("akte kelahiran anak saya"), selama tidak ada tanda
// kesehatan, konsumsi, atau produk. Kondisi lain ("hamil", "asma") selalu medis.
const POLA_URUSAN_KELUARGA = /\b(?:akt[ae]|kartu (?:keluarga|identitas)|ktp|paspor|ijazah|(?:daftar|masuk|pindah|biaya) sekolah|libur|warisan|hak asuh|menikah|anak (?:perusahaan|cabang|buah))\b|\b(?:punya|mempunyai|memiliki) (?:\S+ )?anak(?: (?:ga|gak|nggak|tidak|belum|ya|sih|lagi|kandung|angkat))*$/;
const POLA_TANDA_KESEHATAN = new RegExp(`\\b(?:${KONDISI_BADAN}|${OBAT}|${PAKAI}|${REAKSI}|aman|bahaya|berbahaya|cocok|jajan\\w*|makanan|minuman|susu|produk|krim|bedak|kosmetik|vaksin\\w*|imunisasi|sehat|kesehatan|penyakit|sembuh|cacar|campak|flu|pilek|stunting|gizi|gula|rokok|vape|alkohol|dokter|dirawat)\\b`);

// Penelepon meminta dilayani manusia ("mau ngomong sama petugas aja", "sambungkan saya ke petugasnya"). Kata kerja harus
// langsung diikuti petugas, paling jauh tiga kata sambung atau kata ganti, agar "minta cek milo, kata petugas toko" tidak ikut
// tertangkap. Cerita ("tadi saya bicara dengan petugas apotek") bukan permintaan.
const POLA_MINTA_PETUGAS = /(?<!\b(?:sudah|udah|tadi|pernah|habis|abis|kemarin)\s(?:\S+\s)?)\b(sambung|sambungkan|disambungkan|hubungkan|dihubungkan|alihkan|dialihkan|ngomong|bicara|berbicara|ngobrol)\s+(?:(?:dengan|sama|ama|ke|kepada|langsung|aja|saja|dong|saya|aku|kami)\s+){0,3}(petugas(?:nya)?|operator(?:nya)?|cs manusia|agen manusia|manusia|orang asli)\b/;

/** Ucapan berisi pertanyaan medis atau keamanan konsumsi, atau permintaan dilayani manusia, yang diteruskan ke petugas. */
export const butuhPetugas = (ucapan) => {
  const s = sederhanakan(ucapan);
  // REQ-1.3: "Apakah Paracetamol Sirup Anak sudah terdaftar?" dicek di cekbpom; niat registrasi memakai pendeteksi jalur cek.
  const cocok = (daftar) => daftar.some((p) => p.test(s));
  return cocok(POLA_MEDIS) || POLA_MINTA_PETUGAS.test(s)
    || (cocok(POLA_KELUHAN) && (!POLA_LAPOR_TEGAS.test(s) || POLA_TANYA_SARAN.test(s)))
    || (cocok(POLA_PRIBADI) && !POLA_ATURAN.test(s))
    || ((cocok(POLA_KONDISI) || (POLA_TANYA_KONDISI.test(s) && !kueriProduk(ucapan)))
      && !(POLA_URUSAN_KELUARGA.test(s) && !POLA_TANDA_KESEHATAN.test(s)));
};

// "lapan" lazim diucapkan untuk delapan. Belasan dan puluhan ("tiga belas", "dua puluh satu") juga lazim saat menyebut nomor.
const ANGKA = { nol: '0', kosong: '0', satu: '1', dua: '2', tiga: '3', empat: '4', lima: '5', enam: '6', tujuh: '7', delapan: '8', lapan: '8', sembilan: '9' };
const ANGKA_GABUNG = { sepuluh: '10', sebelas: '11' };

/** Deretan digit yang terdengar dalam ucapan, dari angka maupun kata ("kosong delapan", "empat belas", "dua puluh satu"). */
export function digitDariUcapan(ucapan) {
  const kata = sederhanakan(ucapan).replace(/\bplus enam dua\b/g, '62').split(' ');
  let digit = '';
  for (let i = 0; i < kata.length; i++) {
    const k = kata[i];
    if (/^\d+$/.test(k)) digit += k;
    else if (ANGKA_GABUNG[k]) digit += ANGKA_GABUNG[k];
    else if (ANGKA[k] !== undefined) {
      const d = ANGKA[k];
      if (kata[i + 1] === 'belas' && d !== '0') { digit += `1${d}`; i++; }
      else if (kata[i + 1] === 'puluh' && d !== '0') {
        const satuan = ANGKA[kata[i + 2]];
        if (satuan !== undefined && satuan !== '0') { digit += d + satuan; i += 2; } else { digit += `${d}0`; i++; }
      } else digit += d;
    }
  }
  return digit.replace(/^62/, '0');
}

/**
 * Nomor telepon dari transkrip STT, berupa angka ("0812 3456 7890") atau kata ("nol delapan satu dua ...").
 * Format sama dengan entity penelepon di supabase/functions/_shared/entity/penelepon.ts: `08…`, 10–13 digit.
 */
export function nomorTeleponDariUcapan(ucapan) {
  return nomorSeluler(digitDariUcapan(ucapan));
}

// Awalan nomor seluler operator Indonesia (Telkomsel, Indosat, XL, Axis, Tri, Smartfren), 10–13 digit. Sama dengan
// POLA_NOMOR_SELULER di supabase/functions/_shared/entity/penelepon.ts.
// ponytail: daftar awalan tetap; tambahkan bila operator menerbitkan awalan baru.
const POLA_NOMOR_SELULER = /^08(?:1[1-9]|2[1-3]|3[1-38]|5[1-9]|7[78]|8[1-9]|9[5-9])\d{6,9}$/;
/** Nomor `08…` yang awalannya dipakai operator seluler Indonesia, atau null. Angka acak berawalan 08 ikut tertolak. */
export const nomorSeluler = (nomor) => (POLA_NOMOR_SELULER.test(nomor) ? nomor : null);

/**
 * Alasan nomor yang terdengar tidak diterima, agar penelepon tahu apa yang salah: 'pendek', 'panjang', 'awalan',
 * atau null bila hampir tidak ada angka yang terdengar (cukup diminta ulang) atau nomornya sudah valid.
 */
export function masalahNomorTelepon(ucapan) {
  const d = digitDariUcapan(ucapan);
  if (d.length < 3 || nomorSeluler(d)) return null;
  if (!d.startsWith('08')) return 'awalan';
  if (d.length < 10) return 'pendek';
  return d.length > 13 ? 'panjang' : 'operator';
}

const ULANG_PER_ANGKA = 'Mohon sebutkan ulang nomor telepon Anda satu per satu angka, diawali nol delapan.';
/** Penjelasan nomor telepon yang ditolak, beserta kunci suara statisnya. Belum ada di kamus Lampiran A. */
export const PESAN_NOMOR_SALAH = Object.freeze({
  pendek: { pesan: `Nomor telepon yang terdengar kurang dari 10 angka. ${ULANG_PER_ANGKA}`, suara: 'telepon-pendek' },
  panjang: { pesan: `Nomor telepon yang terdengar lebih dari 13 angka. ${ULANG_PER_ANGKA}`, suara: 'telepon-panjang' },
  awalan: { pesan: 'Nomor telepon harus diawali nol delapan. Mohon sebutkan ulang nomor telepon Anda satu per satu angka.', suara: 'telepon-awalan' },
  operator: { pesan: `Nomor telepon yang terdengar bukan nomor seluler Indonesia. ${ULANG_PER_ANGKA}`, suara: 'telepon-operator' },
});

// Kata tanya atau permintaan yang menandai pertanyaan baru, bukan jawaban atas permintaan nomor telepon.
const POLA_PERTANYAAN_BARU = /\b(apa|apakah|bagaimana|gimana|kenapa|mengapa|kapan|berapa|siapa|dimana|kemana|bolehkah|bisakah|tolong|cara|cek)\b|\?/;
const KATA_PERTANYAAN_MIN = 4;

/**
 * Saat agen menunggu nomor telepon untuk tiket eskalasi, penelepon kadang malah bertanya hal lain ("gimana cara mendaftarkan
 * produk?"). Ucapan tanpa angka yang berbentuk pertanyaan, atau cukup panjang, membatalkan permintaan nomor agar
 * pertanyaannya diproses biasa, tidak terus dibalas "Mohon sebutkan nomor telepon Anda".
 */
export function pertanyaanBaruSaatEskalasi(ucapan) {
  if (digitDariUcapan(ucapan)) return false;
  const s = sederhanakan(ucapan);
  return POLA_PERTANYAAN_BARU.test(s) || s.split(' ').filter(Boolean).length >= KATA_PERTANYAAN_MIN;
}

const KATA_DIGIT = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
/**
 * Nomor dibacakan per angka dalam kelompok 4-4-sisa agar jeda suaranya wajar. Koma hanya di antara dua kelompok
 * pertama, jadi penyamaran transkrip (samarkanNomorTelepon di penelepon.ts) tetap menangkap seluruh nomor.
 */
export const ejaNomor = (nomor) =>
  [nomor.slice(0, 4), nomor.slice(4, 8), nomor.slice(8)].map((g) => [...g].map((d) => KATA_DIGIT[d]).join(' ')).join(', ');

/**
 * Masukan dosen 5 Desember 2026: nomor yang terdengar dibacakan ulang dan harus dibenarkan penelepon sebelum tiket
 * terbit, agar salah dengar STT tidak membuat petugas tidak bisa menghubungi pelapor. Belum ada di kamus Lampiran A.
 */
export const pesanKonfirmasiNomor = (nomor) => `Nomor telepon Anda ${ejaNomor(nomor)}. Apakah sudah benar?`;
export const PESAN_KONFIRMASI_ULANG = 'Mohon jawab ya bila nomor telepon tadi benar, atau tidak bila salah.';
export const PESAN_NOMOR_DIKOREKSI = 'Baik. Mohon sebutkan ulang nomor telepon Anda satu per satu angka.';
/** Pesan konfirmasi tetap beserta kunci suara statisnya, untuk peta suara gateway. */
export const SUARA_KONFIRMASI = Object.freeze({ 'konfirmasi-ulang': PESAN_KONFIRMASI_ULANG, 'telepon-koreksi': PESAN_NOMOR_DIKOREKSI });

const POLA_TIDAK = /\b(?:tidak|enggak|engga|nggak|ngga|gak|ga|bukan|salah|keliru|belum)\b/;
const POLA_YA = /\b(?:ya|iya|iyah|yap|yup|benar|betul|bener|sudah|udah|sip|oke|ok|okay|tepat|cocok)\b/;
/** Jawaban penelepon atas pembacaan ulang nomor: 'ya', 'tidak', atau null bila tidak jelas. */
export function jawabanKonfirmasi(ucapan) {
  // "tidak salah" berarti benar, sedangkan "tidak, salah" berarti salah: dibedakan sebelum tanda baca dibuang.
  const s = sederhanakan(String(ucapan ?? '').toLowerCase().replace(/\b(?:tidak|enggak|nggak|gak|ga)\s+(?:salah|keliru)\b/g, 'benar'));
  if (POLA_TIDAK.test(s)) return 'tidak';
  return POLA_YA.test(s) ? 'ya' : null;
}

/** Pesan dan suara saat nomor telepon belum diterima: penjelasannya bila ada angka yang terdengar, selain itu pesan baku. */
export function mintaUlangTelepon(ucapan) {
  const masalah = masalahNomorTelepon(ucapan);
  return masalah ? PESAN_NOMOR_SALAH[masalah] : { pesan: PESAN_MINTA_ULANG_TELEPON, suara: 'ulang-telepon' };
}

/** Interface penerbit tiket. Implementasi tiruan dipakai selama Supabase belum tersedia (#30). */
export class PenerbitTiketTiruan {
  constructor(now = () => new Date()) {
    this.now = now;
    this.urutan = new Map();
  }

  async terbitkan({ nomorTelepon, pertanyaan }) {
    if (!nomorTelepon || !pertanyaan) throw new Error('data tiket tidak lengkap');
    const tanggal = this.now().toISOString().slice(0, 10).replaceAll('-', '');
    const n = (this.urutan.get(tanggal) ?? 0) + 1;
    this.urutan.set(tanggal, n);
    return `ESK-${tanggal}-${String(n).padStart(4, '0')}`;
  }
}

/** Implementasi lewat Edge Function `terbitkan-tiket-eskalasi` (supabase/README.md). Fungsi itu sendiri tidak diubah. */
export class PenerbitTiketSupabase {
  constructor(url, kunci) {
    this.url = url.replace(/\/$/, '');
    this.kunci = kunci;
  }

  async terbitkan({ percakapanId, nomorTelepon, pertanyaan }) {
    const r = await fetch(`${this.url}/functions/v1/terbitkan-tiket-eskalasi`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-sigap-kunci': this.kunci },
      body: JSON.stringify({ percakapanId, nomorTelepon, pertanyaan }),
      signal: AbortSignal.timeout(15_000),
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d?.data?.nomorTiket) throw new Error(`tiket ${r.status}`);
    return d.data.nomorTiket;
  }
}

/**
 * Batas penerbitan tiket agar gateway publik tidak dipakai membanjiri antrean petugas dengan nomor sembarang:
 * per panggilan, per IP per hari, dan per nomor telepon per hari. Mengembalikan jenis batas yang terlampaui, atau null.
 */
export class PembatasTiket {
  constructor({ perPanggilan = 2, perIpHarian = 5, perNomorHarian = 3 } = {}, now = () => Date.now()) {
    this.batas = { panggilan: perPanggilan, ip: perIpHarian, nomor: perNomorHarian };
    this.now = now;
    this.hari = '';
    this.hitungan = { panggilan: new Map(), ip: new Map(), nomor: new Map() };
  }

  gulir() {
    const hari = new Date(this.now()).toISOString().slice(0, 10);
    if (hari === this.hari) return;
    this.hari = hari;
    for (const m of Object.values(this.hitungan)) m.clear();
  }

  /** Memeriksa lalu langsung memesan kuota dalam satu langkah sinkron, agar giliran serentak tidak lolos bersamaan. */
  cadangkan(id, ip, nomor) {
    this.gulir();
    const kunci = { panggilan: id, ip, nomor };
    for (const jenis of ['panggilan', 'ip', 'nomor']) {
      if ((this.hitungan[jenis].get(kunci[jenis]) ?? 0) >= this.batas[jenis]) return jenis;
    }
    this.ubah(kunci, 1);
    return null;
  }

  /** Mengembalikan kuota yang dipesan bila penerbitan tiket gagal. */
  batalkan(id, ip, nomor) {
    this.ubah({ panggilan: id, ip, nomor }, -1);
  }

  ubah(kunci, n) {
    for (const jenis of ['panggilan', 'ip', 'nomor']) {
      const nilai = Math.max(0, (this.hitungan[jenis].get(kunci[jenis]) ?? 0) + n);
      this.hitungan[jenis].set(kunci[jenis], nilai);
    }
  }
}

// Deret nomor seluler (08…, +62 8…) berupa angka atau kata (termasuk "tiga belas", "dua puluh satu"), juga yang belum lengkap. Angka tepat setelah kode izin edar
// ("TR 083 245 461") atau yang menempel pada huruf, angka, atau tanda hubung (tiket ESK, tanggal 15-08-2026) tidak tersentuh.
// ponytail: tanggal berawalan 08 (08-06-2026) ikut tersamar; bedakan format tanggal bila mengganggu.
const POLA_DERET_TELEPON = new RegExp(
  `(?<![\\p{L}\\p{N}-]|\\b(?:${KODE_IZIN_EDAR})\\s?-?\\s?)(?:\\+?62\\s?|0)8[\\d\\s-]*\\d`
  + `|\\b(?:nol|kosong|plus enam dua)\\s+delapan(?:\\s+(?:${Object.keys(ANGKA).join('|')}|sepuluh|sebelas|belas|puluh))+\\b`,
  'giu',
);

/** NFR-13: deret nomor telepon dalam ucapan diganti "(nomor telepon)" sebelum masuk riwayat model atau ringkasan tiket ESK. */
export const samarkanDeretTelepon = (teks) => String(teks ?? '').replace(POLA_DERET_TELEPON, '(nomor telepon)');
