-- Masukan dosen 5 Desember 2026: pembacaan nomor lengkap pelapor tercatat, dan nomor yang tidak bisa dihubungi
-- ditandai tidak valid (migrasi 20261205100000).
begin;
select plan(16);

select has_table('public', 'log_akses_kontak', 'Tabel log akses kontak ada');
select has_function('public', 'tandai_nomor_tidak_valid', array['text'], 'RPC tandai_nomor_tidak_valid ada');

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000001205', 'petugas.log@halobpom.go.id')
on conflict (id) do nothing;
insert into public.petugas (id, nama) values ('00000000-0000-0000-0000-000000001205', 'Petugas Log') on conflict (id) do nothing;

insert into public.penelepon (id, no_telp, nama_pelapor)
values ('77777777-0000-0000-0000-000000012051', '081234567890', 'Sari');

insert into public.percakapan (id, penelepon_id, jenis_interaksi, status_penyelesaian) values
  ('88888888-0000-0000-0000-000000012051', '77777777-0000-0000-0000-000000012051', 'pengaduan', 'tiket_terbit'),
  ('88888888-0000-0000-0000-000000012052', '77777777-0000-0000-0000-000000012051', 'informasi_produk', 'dieskalasi'),
  ('88888888-0000-0000-0000-000000012053', '77777777-0000-0000-0000-000000012051', 'pengaduan', 'tiket_terbit');

insert into public.tiket (id, no_tiket, jenis, percakapan_id, status) values
  ('99999999-0000-0000-0000-000000012051', 'ADU-20261205-2051', 'pengaduan', '88888888-0000-0000-0000-000000012051', 'tanggapan_disusun'),
  ('99999999-0000-0000-0000-000000012052', 'ESK-20261205-2052', 'eskalasi', '88888888-0000-0000-0000-000000012052', 'belum_ditelaah'),
  ('99999999-0000-0000-0000-000000012053', 'ADU-20261205-2053', 'pengaduan', '88888888-0000-0000-0000-000000012053', 'tanggapan_disusun');

-- 1. Hak akses log dan RPC baru
set local role anon;
select throws_ok($$ select public.tandai_nomor_tidak_valid('ESK-20261205-2052') $$, '42501', null, 'Anon tidak boleh menandai nomor tidak valid');
select throws_ok($$ select count(*) from public.log_akses_kontak $$, '42501', null, 'Anon tidak boleh membaca log akses');

reset role;
set local role authenticated;
set local "request.jwt.claim.sub" to '00000000-0000-0000-0000-000000001205';
select throws_ok($$ select count(*) from public.log_akses_kontak $$, '42501', null, 'Petugas tidak boleh membaca log akses lewat API');

-- 2. Setiap pembacaan nomor lengkap tercatat
select is((public.ambil_kontak_pelapor('ADU-20261205-2051') ->> 'nomor_tidak_valid')::boolean, false, 'Awalnya nomor tidak ditandai tidak valid');
select lives_ok($$ select public.ambil_kontak_pelapor('ADU-20261205-2051') $$, 'Pembacaan kedua');

reset role;
select is(
  (select count(*)::int from public.log_akses_kontak where tiket_id = '99999999-0000-0000-0000-000000012051'
     and petugas_id = '00000000-0000-0000-0000-000000001205'),
  2,
  'Dua pembacaan nomor lengkap tercatat atas nama petugas'
);

-- 3. Pengaduan dengan nomor tidak valid boleh ditutup
set local role authenticated;
set local "request.jwt.claim.sub" to '00000000-0000-0000-0000-000000001205';
select throws_ok($$ select public.tutup_tiket('ADU-20261205-2051') $$, 'SGHUB', null, 'Belum dihubungi dan belum ditandai tidak valid: ditolak');
select is((public.tandai_nomor_tidak_valid('ADU-20261205-2051') ->> 'nomor_tidak_valid')::boolean, true, 'Nomor pengaduan ditandai tidak valid');
select is(
  (select sudah_dihubungi from public.detail_pengaduan_tiket where no_tiket = 'ADU-20261205-2051' limit 1),
  true,
  'Daftar Pengaduan tidak lagi menandai belum dihubungi'
);
select is(public.tutup_tiket('ADU-20261205-2051'), 'selesai'::public.status_tiket, 'Tiket bernomor tidak valid bisa ditutup');

-- 4. Pelapor yang sudah dihubungi tidak bisa ditandai tidak valid
select lives_ok($$ select public.tandai_sudah_dihubungi('ADU-20261205-2053') $$, 'Pelapor lain sudah dihubungi');
select throws_ok($$ select public.tandai_nomor_tidak_valid('ADU-20261205-2053') $$, '55000', null, 'Sudah dihubungi tidak bisa jadi tidak valid');

-- 5. Eskalasi bernomor tidak valid keluar dari antrean
select lives_ok($$ select public.tandai_nomor_tidak_valid('ESK-20261205-2052') $$, 'Nomor eskalasi ditandai tidak valid');
reset role;
select is((select status from public.tiket where no_tiket = 'ESK-20261205-2052'), 'selesai'::public.status_tiket, 'Tiket eskalasi menjadi selesai');

select * from finish();
rollback;
