import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alamatSttRealtime, bakukanUcapan, buatTokenSttRealtime, istilahStt } from './sttRealtime.mjs';

test('req_1_2 token STT realtime diminta dengan kunci server dan dikembalikan apa adanya', async () => {
  const permintaan = [];
  const fetchFn = async (url, init) => { permintaan.push({ url, init }); return Response.json({ token: 'sutkn_uji' }); };
  assert.equal(await buatTokenSttRealtime('kunci-uji', fetchFn), 'sutkn_uji');
  assert.equal(permintaan[0].url, 'https://api.elevenlabs.io/v1/single-use-token/realtime_scribe');
  assert.equal(permintaan[0].init.method, 'POST');
  assert.equal(permintaan[0].init.headers['xi-api-key'], 'kunci-uji');
});

test('req_1_2 penolakan atau token kosong dari ElevenLabs menjadi galat, bukan token palsu', async () => {
  await assert.rejects(buatTokenSttRealtime('k', async () => new Response('{}', { status: 401 })), /stt_token 401/);
  await assert.rejects(buatTokenSttRealtime('k', async () => Response.json({})), /stt_token kosong/);
});

test('req_1_2 alamat sesi memakai PCM 16 kHz, bahasa Indonesia, dan commit VAD setelah jeda', () => {
  const url = new URL(alamatSttRealtime('sutkn_a/b'));
  assert.equal(url.origin + url.pathname, 'wss://api.elevenlabs.io/v1/speech-to-text/realtime');
  assert.equal(url.searchParams.get('token'), 'sutkn_a/b');
  assert.equal(url.searchParams.get('model_id'), 'scribe_v2_realtime');
  assert.equal(url.searchParams.get('audio_format'), 'pcm_16000');
  assert.equal(url.searchParams.get('language_code'), 'ind');
  assert.equal(url.searchParams.get('commit_strategy'), 'vad');
  assert.equal(url.searchParams.get('vad_silence_threshold_secs'), '1.2');
  // Peredam bising: suara pelan atau sekejap di sekitar penelepon tidak memicu ucapan.
  assert.equal(url.searchParams.get('vad_threshold'), '0.6');
  assert.equal(url.searchParams.get('min_speech_duration_ms'), '400');
  assert.equal(url.searchParams.get('filter_background_audio'), 'true');
});

test('req_1_2 mode tahan untuk bicara memakai commit manual tanpa parameter VAD', () => {
  const url = new URL(alamatSttRealtime('t', { manual: true }));
  assert.equal(url.searchParams.get('commit_strategy'), 'manual');
  assert.equal(url.searchParams.get('vad_threshold'), null);
  assert.equal(url.searchParams.get('language_code'), 'ind');
});

test('req_1_2 salah dengar "BPOM" dibakukan', () => {
  for (const [asal, baku] of [
    ['epom itu apa sih', 'BPOM itu apa sih'], ['Sari Roti sudah e pom belum?', 'Sari Roti sudah BPOM belum?'], ['terdaftar di Bebom?', 'terdaftar di BPOM?'],
    ['BFOM nomor teleponnya berapa?', 'BPOM nomor teleponnya berapa?'], ['nomor B POM bahaya nggak', 'nomor BPOM bahaya nggak'], ['ada B-POM nya ga', 'ada BPOM nya ga'],
    ['POM itu apa sih?', 'BPOM itu apa sih?'], ['Bom nomor teleponnya berapa', 'BPOM nomor teleponnya berapa'], ['Sari Roti sudah POM belum?', 'Sari Roti sudah BPOM belum?'],
    ['Indomie terdaftar di bom?', 'Indomie terdaftar di BPOM?'], ['Kapal Api ada izin POM nggak', 'Kapal Api ada izin BPOM nggak'], ['izin POM-nya mana', 'izin BPOM-nya mana'],
  ]) assert.equal(bakukanUcapan(asal), baku);
});

test('req_1_2 "pom", "bom", nama merek, dan "BPOM" yang sudah benar tidak ikut diubah', () => {
  for (const teks of [
    'saya beli obat di pom bensin', 'e pom bensin mana ya', 'sudah isi di pom mini belum', 'nomor pom dekat rumah', 'daftar pom di Bandung', 'sudah ada pom belum di desa itu',
    'saya mau lapor bom di kantor pos', 'ada yang lapor bom ke polisi', 'ikan hasil bom ikan aman dimakan nggak', 'nomor bom ikan', 'bakso bom sudah halal belum',
    'garam epom boleh diminum', 'garam epsom boleh diminum', 'lem epoksi aman nggak', 'cek produk Pom Pom Potato', 'tolong cek Pomade Gatsby', 'cek Bombay Sapphire', 'cek Bebong sari',
    'Badan POM itu apa', 'Balai POM di Cirebon', 'cekbpom.pom.go.id', 'emailnya halo@pom.go.id', 'apakah Indomie terdaftar di BPOM', 'vitamin B kompleks', 'permen Bom Bom ada izin nggak',
  ]) assert.equal(bakukanUcapan(teks), teks);
});

test('req_1_2 keyterms: istilah umum, kata khas kandidat dan saran per kata, tanpa nilai yang ditolak ElevenLabs', () => {
  assert.deepEqual(istilahStt(undefined), ['BPOM', 'UHT', 'PIRT', 'MD', 'ML', 'NA', 'izin edar']);
  const k = istilahStt({ kandidat: [{ nama: 'Wardah [Baru] Perfect Bright' }, { nama: 'Minuman Mengandung Susu, Malt dan Cokelat' }], saran: [{ label: 'Pantene' }] });
  assert.ok(['Wardah', 'Perfect', 'Malt', 'Pantene'].every((x) => k.includes(x)));
  assert.ok(!k.includes('Susu') && !k.includes('dan') && k.every((x) => !/[<>{}[\]\\]/.test(x)));
  assert.deepEqual(new URL(alamatSttRealtime('t', { istilah: ['UHT', 'izin edar'] })).searchParams.getAll('keyterms'), ['UHT', 'izin edar']);
});
