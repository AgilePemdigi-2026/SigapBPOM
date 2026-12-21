import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PenulisUlangHermes, namaDariBalasan } from './tulisUlang.mjs';

test('tulis ulang: nama hanya dari kata yang disebut di percakapan, bukan karangan model', () => {
  const sumber = 'Penelepon: cek susu uht rasa strawberry\nAgen: Ditemukan 4 produk.\nPenelepon: kalau yang cokelat punya adikku?';
  assert.equal(namaDariBalasan('{"cek": true, "nama": "Susu UHT Cokelat"}', sumber), 'susu uht cokelat');
  assert.equal(namaDariBalasan('Baik. {"cek":true,"nama":"susu uht coklat"}', sumber), 'susu uht coklat');
  assert.equal(namaDariBalasan('{"cek": true, "nama": "Ultra Milk Cokelat"}', sumber), null);
  assert.equal(namaDariBalasan('{"cek": false}', sumber), null);
  assert.equal(namaDariBalasan('maaf saya tidak paham', sumber), null);
});

test('tulis ulang: galat atau batas waktu Hermes berarti tanpa nama, tidak melempar', async () => {
  const gagal = new PenulisUlangHermes({ url: 'http://x', kunci: 'k', model: 'm', fetch: async () => { throw new Error('timeout'); } });
  assert.deepEqual(await gagal.tulisUlang('cek indomie'), { nama: null, token: 0 });
  let body;
  const ok = new PenulisUlangHermes({
    url: 'http://x/', kunci: 'k', model: 'm',
    fetch: async (url, o) => { body = JSON.parse(o.body); return Response.json({ choices: [{ message: { content: '{"cek":true,"nama":"indomie goreng"}' } }], usage: { total_tokens: 42 } }); },
  });
  assert.deepEqual(await ok.tulisUlang('cek indomie goreng', [{ role: 'user', content: 'halo' }]), { nama: 'indomie goreng', token: 42 });
  assert.equal(body.stream, false);
  assert.match(body.messages[1].content, /Penelepon: halo\nUcapan terakhir: cek indomie goreng/);
});
