// UC-01 (REQ-1.2, SRS 3.4.1): transkrip live. Panel tersambung langsung ke STT realtime ElevenLabs dengan token sekali pakai
// dari gateway, jadi kunci API tidak keluar dari server dan audio tidak melewati gateway. Teks yang sudah final dikirim panel
// sebagai giliran teks, sehingga batas laju, kuota AI, dan transkrip tetap berlaku di gateway.

const URL_TOKEN = 'https://api.elevenlabs.io/v1/single-use-token/realtime_scribe';
const URL_SESI = 'wss://api.elevenlabs.io/v1/speech-to-text/realtime';

/**
 * Alamat WebSocket satu sesi: parameter ditetapkan server, panel mengirim PCM 16 kHz.
 * `manual` (mode tahan untuk bicara): ucapan ditetapkan saat penelepon melepas tombol, panel mengirim commit sendiri, tanpa VAD.
 * Selain itu VAD menutup ucapan setelah jeda. Peredam bising: `ambangVad` di atas bawaan ElevenLabs (0,4) dan `bicaraMinMs`
 * membuat suara pelan, jauh, atau sekejap (orang lain di sekitar, ketukan) tidak dianggap ucapan; `filter_background_audio`
 * menyaring suara latar di server. `jedaDetik` 1,2 agar jeda berpikir di tengah kalimat tidak memotong ucapan.
 * Naikkan ambangVad bila suara luar masih masuk, turunkan bila ucapan penelepon sering terpotong.
 */
export function alamatSttRealtime(token, { model = 'scribe_v2_realtime', manual = false, jedaDetik = 1.2, ambangVad = 0.6, bicaraMinMs = 400 } = {}) {
  const p = new URLSearchParams({ model_id: model, token, audio_format: 'pcm_16000', language_code: 'ind', filter_background_audio: 'true' });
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
