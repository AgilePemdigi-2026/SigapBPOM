// UC-01 (REQ-1.2, SRS 3.4.1): transkrip live. Panel tersambung langsung ke STT realtime ElevenLabs dengan token sekali pakai
// dari gateway, jadi kunci API tidak keluar dari server dan audio sesi ini tidak melewati gateway. Pada mode otomatis teks final
// dikirim panel sebagai giliran teks; pada mode tahan teksnya hanya tampilan sementara dan cadangan, karena teks final berasal dari
// rekaman utuh (sttElevenLabs di server.mjs). Batas laju, kuota AI, dan transkrip tetap berlaku di gateway.

import { kataUmum } from './namaMirip.mjs';

const URL_TOKEN = 'https://api.elevenlabs.io/v1/single-use-token/realtime_scribe';
const URL_SESI = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime';

// Singkatan layanan BPOM yang sering salah dengar. Bukan merek: merek di daftar tetap menarik merek lain yang mirip.
const ISTILAH_UMUM = ['BPOM', 'UHT', 'PIRT', 'MD', 'ML', 'NA', 'izin edar'];

/**
 * Keyterms STT: istilah umum ditambah kata khas produk yang sedang ditawarkan agen (kandidat hasil ganda, saran nama mirip).
 * Dipecah per kata karena ElevenLabs menolak seluruh permintaan (400) bila satu istilah lebih dari 5 kata atau memuat <>{}[]\\.
 */
export const istilahStt = ({ kandidat, saran } = {}) => [...new Set([...ISTILAH_UMUM,
  ...([...(kandidat ?? []).map((p) => p.nama), ...(saran ?? []).map((s) => s.label)].join(' ').match(/[\p{L}\d]{4,20}/gu) ?? []).filter((k) => !kataUmum(k))])].slice(0, 50);

/**
 * Alamat WebSocket satu sesi: parameter ditetapkan server, panel mengirim PCM 16 kHz.
 * `manual` (mode tahan untuk bicara): ucapan ditetapkan saat penelepon melepas tombol, panel mengirim commit sendiri, tanpa VAD.
 * Selain itu VAD menutup ucapan setelah jeda. Peredam bising: `ambangVad` di atas bawaan ElevenLabs (0,4) dan `bicaraMinMs`
 * membuat suara pelan, jauh, atau sekejap (orang lain di sekitar, ketukan) tidak dianggap ucapan; `filter_background_audio`
 * menyaring suara latar di server. `jedaDetik` 1,2 agar jeda berpikir di tengah kalimat tidak memotong ucapan.
 * Naikkan ambangVad bila suara luar masih masuk, turunkan bila ucapan penelepon sering terpotong.
 */
export function alamatSttRealtime(token, { model = 'scribe_v2_realtime', manual = false, jedaDetik = 1.2, ambangVad = 0.6, bicaraMinMs = 400, istilah = [] } = {}) {
  const p = new URLSearchParams({ model_id: model, token, audio_format: 'pcm_16000', language_code: 'ind', filter_background_audio: 'true' });
  for (const k of istilah) p.append('keyterms', k);
  if (manual) p.set('commit_strategy', 'manual');
  else {
    p.set('commit_strategy', 'vad');
    p.set('vad_silence_threshold_secs', String(jedaDetik));
    p.set('vad_threshold', String(ambangVad));
    p.set('min_speech_duration_ms', String(bicaraMinMs));
  }
  return `${URL_SESI}?${p}`;
}

/** Token sekali pakai, berlaku 15 menit dan habis begitu dipakai satu sesi. Melempar Error bila ElevenLabs menolak. */
export async function buatTokenSttRealtime(kunci, fetchFn = fetch) {
  const r = await fetchFn(URL_TOKEN, { method: 'POST', headers: { 'xi-api-key': kunci }, signal: AbortSignal.timeout(5_000) });
  if (!r.ok) throw new Error(`stt_token ${r.status}`);
  const { token } = await r.json().catch(() => ({}));
  if (typeof token !== 'string' || !token) throw new Error('stt_token kosong');
  return token;
}

// Salah dengar STT untuk "BPOM" ("epom", "bebom", "BFOM") dibakukan sekali di gateway sebelum teks dipakai jalur mana pun.
// "pom" dan "bom" kata biasa (SPBU, peledak), jadi hanya dibakukan bila kata di sekitarnya menunjuk lembaga atau izinnya.
const BUKAN_BPOM = String.raw`(?!(?!-?nya\b)[\w-]|\.\w|\s+(?:bensin|mini|solar|pertamina|pertamini|shell|spbu|gas|air|pom|bom|ikan|atom|waktu|molotov|salt|dekat|terdekat)\b)`;
const POLA_PASTI = new RegExp(String.raw`(?<![\w@./-])(?<!\bgaram\s)(?!bpom)(?:b[\s.-]*[pf][\s.-]*o[\s.-]*m|(?:tipe|be|bi|pe|e)[\s.-]?pom|[bp]e[\s-]?bom|pebong)${BUKAN_BPOM}`, 'gi');
const AKHIR = String.raw`(?:-?nya)?(?=\s*(?:$|[?.!,]|(?:belum|atau|apa|ga|gak|nggak|enggak|tidak)\s*(?:$|[?.!,])))`;
const POLA_KONTEKS = new RegExp(`(?:${[
  String.raw`(?<=\b(?:(?:terdaftar|didaftarkan|teregistrasi)(?:\s+(?:di|ke|oleh))?|i[zj]in(?:\s+edar)?(?:nya)?(?:\s+dari)?)\s+)(?:pom|bom)`,
  String.raw`(?<=\b(?:peraturan|aturan|menurut)\s+)pom`,
  String.raw`(?<=\b(?:nomor|cek(?:\s+di)?|(?:sudah|udah|belum)(?:\s+(?:ada|lolos))?)\s+)pom(?=${AKHIR})`,
  // Awal ucapan terpotong: "[B]POM itu apa sih", "[B]POM nomor teleponnya berapa".
  String.raw`(?<=^\W*(?:(?:eh|halo|hai|kak|pak|bu|mbak|mas|terus)\W+){0,2})(?:pom|bom)(?=\s+(?:itu\s+(?:apa|singkatan)|nomor\s+telepon))`,
].join('|')})${BUKAN_BPOM}`, 'gi');

/** Ucapan dengan salah dengar "BPOM" dibakukan. Teks lain tidak berubah. */
export const bakukanUcapan = (teks) => teks.replace(POLA_PASTI, 'BPOM').replace(POLA_KONTEKS, 'BPOM');
