-- Kerahasiaan dan validasi nomor pelapor (masukan dosen 5 Desember 2026, lanjutan ADR 0006).
--
-- 1. log_akses_kontak: setiap kali nomor lengkap pelapor dibaca lewat ambil_kontak_pelapor, petugas, tiket, dan
--    waktunya tercatat. Tabel ini tidak bisa dibaca anon maupun petugas lewat API; audit lewat Supabase Studio.
-- 2. tandai_nomor_tidak_valid: nomor yang ternyata tidak terdaftar di WhatsApp dan tidak bisa ditelepon dicatat di
--    baris tindak_lanjut tabel notifikasi dengan status 'gagal' (nilai enum yang sudah ada, tidak dipakai sejak jalur
--    SMS dimatikan). Tiket eskalasi menjadi selesai karena jawabannya tidak bisa disampaikan.
-- 3. tutup_tiket menerima pengaduan yang pelapornya tidak dapat dihubungi; syarat tanggapan disusun tetap berlaku.
-- 4. detail_pengaduan_tiket.sudah_dihubungi bernilai true juga untuk nomor tidak valid, agar tanda "Belum dihubungi"
--    di Daftar Pengaduan tidak menempel selamanya pada tiket yang memang tidak bisa dihubungi.

-- 1.
create table if not exists public.log_akses_kontak (
  id bigint generated always as identity primary key,
  tiket_id uuid not null references public.tiket (id) on delete cascade,
  petugas_id uuid references auth.users (id) on delete set null,
  diakses_pada timestamptz not null default now()
);

comment on table public.log_akses_kontak is
  'Jejak pembacaan nomor lengkap pelapor (ambil_kontak_pelapor): siapa, tiket mana, kapan. Hanya dibaca lewat Studio.';

create index if not exists log_akses_kontak_tiket_idx on public.log_akses_kontak (tiket_id);
create index if not exists log_akses_kontak_petugas_idx on public.log_akses_kontak (petugas_id, diakses_pada);

alter table public.log_akses_kontak enable row level security;
revoke all on public.log_akses_kontak from public, anon, authenticated;

-- Sama dengan migrasi 20261124100000, ditambah pencatatan akses dan kolom nomor_tidak_valid. Tidak lagi `stable`
-- karena menulis log.
create or replace function public.ambil_kontak_pelapor(p_no_tiket text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_kontak record;
  v_notifikasi record;
begin
  if not public.is_petugas() then
    raise exception 'Akses ditolak: hanya petugas yang dapat membaca kontak pelapor' using errcode = '42501';
  end if;

  if p_no_tiket is null or btrim(p_no_tiket) = '' then
    raise exception 'Nomor tiket tidak valid' using errcode = '22023';
  end if;

  -- Nomor di register pengaduan didahulukan, lalu nomor penelepon percakapan tiket (urutan klaim SMS lama).
  select t.id as tiket_id, coalesce(nullif(btrim(p.nomor_telepon), ''), pl.no_telp) as no_telp
    into v_kontak
  from public.tiket t
  left join public.pengaduan p on p.tiket_id = t.id
  left join public.percakapan c on c.id = t.percakapan_id
  left join public.penelepon pl on pl.id = c.penelepon_id
  where t.no_tiket = btrim(p_no_tiket)
  limit 1;
  if not found then
    raise exception 'Tiket % tidak ditemukan', p_no_tiket using errcode = 'P0002';
  end if;

  insert into public.log_akses_kontak (tiket_id, petugas_id) values (v_kontak.tiket_id, auth.uid());

  select n.status_kirim, n.tgl_kirim into v_notifikasi
  from public.notifikasi n
  where n.tiket_id = v_kontak.tiket_id and n.jenis = 'tindak_lanjut';

  return jsonb_build_object(
    'no_telp', v_kontak.no_telp,
    'sudah_dihubungi', coalesce(v_notifikasi.status_kirim = 'terkirim', false),
    'nomor_tidak_valid', coalesce(v_notifikasi.status_kirim = 'gagal', false),
    'dihubungi_pada', v_notifikasi.tgl_kirim
  );
end;
$$;

revoke execute on function public.ambil_kontak_pelapor(text) from public, anon;
grant execute on function public.ambil_kontak_pelapor(text) to authenticated, service_role;

-- 2.
create or replace function public.tandai_nomor_tidak_valid(p_no_tiket text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tiket_id uuid;
  v_jenis public.jenis_tiket;
  v_status public.status_tiket;
begin
  if not public.is_petugas() then
    raise exception 'Akses ditolak: hanya petugas yang dapat menandai kontak pelapor' using errcode = '42501';
  end if;

  if p_no_tiket is null or btrim(p_no_tiket) = '' then
    raise exception 'Nomor tiket tidak valid' using errcode = '22023';
  end if;

  select id, jenis, status into v_tiket_id, v_jenis, v_status
  from public.tiket
  where no_tiket = btrim(p_no_tiket)
  for update;

  if not found then
    raise exception 'Tiket % tidak ditemukan', p_no_tiket using errcode = 'P0002';
  end if;

  -- Pelapor yang sudah berhasil dihubungi tidak bisa berubah menjadi nomor tidak valid.
  if exists (
    select 1 from public.notifikasi n
    where n.tiket_id = v_tiket_id and n.jenis = 'tindak_lanjut' and n.status_kirim = 'terkirim'
  ) then
    raise exception 'Pelapor tiket % sudah dihubungi', p_no_tiket using errcode = '55000';
  end if;

  -- Eskalasi: jawaban tidak bisa disampaikan, jadi tiketnya keluar dari antrean (tgl_selesai diisi trigger).
  if v_jenis = 'eskalasi' and v_status <> 'selesai' then
    update public.tiket set status = 'selesai' where id = v_tiket_id;
  end if;

  -- Idempoten: menandai ulang tidak mengubah waktu dan petugas pertama.
  insert into public.notifikasi (tiket_id, jenis, status_kirim, tgl_kirim, dihubungi_oleh)
  values (v_tiket_id, 'tindak_lanjut', 'gagal', now(), auth.uid())
  on conflict (tiket_id, jenis) do update
     set status_kirim = 'gagal', tgl_kirim = excluded.tgl_kirim, dihubungi_oleh = excluded.dihubungi_oleh
   where public.notifikasi.status_kirim not in ('terkirim', 'gagal');

  return public.ambil_kontak_pelapor(p_no_tiket);
end;
$$;

revoke execute on function public.tandai_nomor_tidak_valid(text) from public, anon;
grant execute on function public.tandai_nomor_tidak_valid(text) to authenticated, service_role;

-- 3. Sama dengan migrasi 20261125120000 selain status 'gagal' yang ikut diterima.
create or replace function public.tutup_tiket(
  p_no_tiket text
)
returns public.status_tiket
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tiket_id uuid;
  v_status_sekarang public.status_tiket;
  v_jenis public.jenis_tiket;
begin
  if not public.is_petugas() then
    raise exception 'Akses ditolak: hanya petugas yang dapat menutup tiket' using errcode = '42501';
  end if;

  if p_no_tiket is null or btrim(p_no_tiket) = '' then
    raise exception 'Nomor tiket tidak valid' using errcode = '22023';
  end if;

  select id, status, jenis into v_tiket_id, v_status_sekarang, v_jenis
  from public.tiket
  where no_tiket = btrim(p_no_tiket) or id::text = btrim(p_no_tiket)
  for update;

  if not found then
    raise exception 'Tiket % tidak ditemukan', p_no_tiket using errcode = 'P0002';
  end if;

  -- UC-06 hanya untuk tiket pengaduan; tiket eskalasi ditangani lewat antrean Tiket Eskalasi (UC-04).
  if v_jenis <> 'pengaduan' then
    raise exception 'Tiket % bukan tiket pengaduan', p_no_tiket using errcode = 'SG409';
  end if;

  -- Idempoten: tiket sudah selesai
  if v_status_sekarang = 'selesai' then
    return 'selesai'::public.status_tiket;
  end if;

  if v_status_sekarang = 'diteruskan' then
    raise exception 'Tiket % sudah diteruskan ke instansi lain', p_no_tiket using errcode = 'SG409';
  end if;

  -- REQ-6.5, BR-2: hanya tiket yang tanggapannya sudah tersimpan (status Tanggapan Disusun) yang dapat ditutup.
  if v_status_sekarang <> 'tanggapan_disusun' then
    raise exception 'Tiket tidak dapat ditutup. Susun tanggapan terlebih dahulu.' using errcode = 'SGBR2';
  end if;

  -- Pelapor harus sudah menerima tanggapan, atau nomornya sudah dipastikan tidak bisa dihubungi (ADR 0006).
  if not exists (
    select 1 from public.notifikasi n
    where n.tiket_id = v_tiket_id and n.jenis = 'tindak_lanjut' and n.status_kirim in ('terkirim', 'gagal')
  ) then
    raise exception 'Tiket tidak dapat ditutup. Hubungi pelapor terlebih dahulu.' using errcode = 'SGHUB';
  end if;

  -- tgl_selesai diisi trigger tiket_isi_tgl_selesai.
  update public.tiket set status = 'selesai' where id = v_tiket_id;

  return 'selesai'::public.status_tiket;
end;
$$;

-- 4. Sama dengan migrasi 20261124100000 selain syarat sudah_dihubungi.
create or replace view public.detail_pengaduan_tiket as
select
  t.id as tiket_id,
  t.no_tiket,
  t.jenis as jenis_tiket,
  t.status as status_tiket,
  t.ringkasan,
  t.tgl_terbit,
  t.percakapan_id,
  pg.id as pengaduan_id,
  pg.nama_produk,
  pg.nama_produk_diadukan,
  public.samarkan_teks_pelapor(pg.kronologi, pg.nama_pelapor) as kronologi,
  pg.kelengkapan,
  pg.tgl_pengaduan,
  coalesce(
    pt.nama_pelapor,
    case
      when pg.nama_pelapor is not null and length(trim(pg.nama_pelapor)) > 0
        then left(trim(pg.nama_pelapor), 1) || '***'
      else null
    end
  ) as nama_pelapor_tersamar,
  coalesce(
    pt.no_telp,
    case
      when pg.nomor_telepon is not null and length(trim(pg.nomor_telepon)) >= 8
        then left(trim(pg.nomor_telepon), 4) || repeat('*', length(trim(pg.nomor_telepon)) - 8) || right(trim(pg.nomor_telepon), 4)
      else null
    end
  ) as no_telp_tersamar,
  exists (
    select 1 from public.notifikasi n
    where n.tiket_id = t.id and n.jenis = 'tindak_lanjut' and n.status_kirim in ('terkirim', 'gagal')
  ) as sudah_dihubungi
from public.tiket t
left join public.pengaduan pg on pg.tiket_id = t.id or pg.percakapan_id = t.percakapan_id
left join public.percakapan p on p.id = t.percakapan_id
left join public.penelepon_tersamar pt on pt.id = p.penelepon_id
where (select public.is_petugas());
