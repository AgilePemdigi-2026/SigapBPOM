// Boundary: petugas menandai nomor pelapor tidak terdaftar di WhatsApp dan tidak bisa ditelepon (migrasi 20261205100000).
// Middleware sudah menolak permintaan tanpa sesi; Astro security.checkOrigin menolak kiriman lintas situs. Tanpa body.
import type { APIRoute } from 'astro';
import { penangananPetugas, respons, tandaiNomorTidakValid } from '../../../../lib/penanganan.ts';

export const POST: APIRoute = async ({ params, locals }) => {
  return respons(await tandaiNomorTidakValid(penangananPetugas(locals.tokenAkses), params.tiket));
};
