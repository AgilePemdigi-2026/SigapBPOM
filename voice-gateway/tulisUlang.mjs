// Penulisan ulang kueri cek produk oleh model (Hermes). Dipakai hanya sebagai cadangan saat penguraian kata kunci di
// cekbpom.mjs gagal: nama tidak ditemukan, nama kurang jelas, atau ucapan merujuk produk sebelumnya ("yang kemarin dibeli
// adikku terdaftar juga?"). Model hanya menyusun nama yang dicari; status dan nomor izin edar tetap dari cekbpom (NFR-7).
import { memuatKata } from './namaMirip.mjs';

export const BATAS_WAKTU_TULIS_ULANG_MS = 2500;
const PESAN_RIWAYAT_MAKS = 8;
const NAMA_MAKS = 60;

export const PROMPT_TULIS_ULANG = [
  'Anda mengubah ucapan penelepon layanan BPOM menjadi kata kunci pencarian produk di cekbpom.pom.go.id.',
  'Pakai percakapan sebelumnya untuk memahami rujukan seperti "yang tadi", "yang rasa X", "merk lain", atau "yang kemarin".',
  'Balas HANYA JSON satu baris: {"cek": true, "nama": "<merek dan varian>"} bila penelepon menanyakan apakah suatu produk',
  'terdaftar atau punya izin edar BPOM, selain itu {"cek": false}.',
  'Isi "nama" dengan merek lalu jenis atau varian produk, tanpa kata tanya, tanpa ukuran kemasan, dan tanpa nama pabrik.',
  'Hanya pakai kata yang diucapkan penelepon atau tertulis di percakapan; jangan menebak merek yang tidak disebut.',
].join(' ');

const teksPesan = (riwayat) => riwayat.map((p) => `${p.role === 'user' ? 'Penelepon' : 'Agen'}: ${p.content}`).join('\n');

/**
 * Nama dari balasan model, atau null. Setiap kata nama wajib ada (secara longgar) di ucapan atau percakapan, agar model tidak
 * mengarang merek atau varian yang tidak pernah disebut.
 */
export function namaDariBalasan(balasan, sumber) {
  const json = String(balasan ?? '').match(/\{[^{}]*\}/)?.[0];
  let d;
  try { d = JSON.parse(json); } catch { return null; }
  const nama = String(d?.nama ?? '').toLowerCase().replace(/[^a-z0-9\s-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (d?.cek !== true || nama.length < 3 || nama.length > NAMA_MAKS) return null;
  return nama.split(' ').every((k) => memuatKata(sumber, k)) ? nama : null;
}

/** Penulis ulang lewat endpoint OpenAI-compatible Hermes, tanpa streaming. `tulisUlang` tidak pernah melempar. */
export class PenulisUlangHermes {
  constructor({ url, kunci, model, batasWaktuMs = BATAS_WAKTU_TULIS_ULANG_MS, fetch: f = globalThis.fetch }) {
    this.url = url.replace(/\/$/, '');
    this.kunci = kunci;
    this.model = model;
    this.batasWaktuMs = batasWaktuMs;
    this.fetch = f;
  }

  /** `{ nama, token }`; nama null bila bukan cek produk, model gagal, atau nama tidak berasal dari percakapan. */
  async tulisUlang(ucapan, riwayat = []) {
    const konteks = riwayat.slice(-PESAN_RIWAYAT_MAKS);
    try {
      const r = await this.fetch(`${this.url}/v1/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.kunci}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.model, stream: false,
          messages: [{ role: 'system', content: PROMPT_TULIS_ULANG }, { role: 'user', content: `${teksPesan(konteks)}\nUcapan terakhir: ${ucapan}` }],
        }),
        signal: AbortSignal.timeout(this.batasWaktuMs),
      });
      if (!r.ok) return { nama: null, token: 0 };
      const d = await r.json();
      const token = Number(d?.usage?.total_tokens ?? 0);
      return { nama: namaDariBalasan(d?.choices?.[0]?.message?.content, `${teksPesan(konteks)} ${ucapan}`), token };
    } catch {
      return { nama: null, token: 0 };
    }
  }
}
