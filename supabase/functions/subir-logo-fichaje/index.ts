// =====================================================================
// Fichaje · Edge Function «subir-logo-fichaje» (26 dic 2026). Sale de «archivos-turnos» de Turnos y cumple las bases v24.
// ---------------------------------------------------------------------
// Única puerta para subir el logo de una empresa al almacén público «logos-fichaje» de autonomialab-db:
//   1. comprueba de quién es la sesión y pregunta a la base en qué empresa puede (public.archivo_permiso_fichaje):
//      el dueño, en la suya; la cuenta de plataforma, en la que diga con «x-negocio»;
//   2. comprueba por dentro que es un PNG, JPG o WebP de verdad (como mucho 2 MB);
//   3. lo guarda en la carpeta de esa empresa con un nombre al azar (nunca pisa el anterior) y devuelve su dirección.
// La web lo prepara antes (cuadrado, 512 px) y guarda después la dirección con public.guardar_marca_fichaje.
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY los pone Supabase solo. Desplegar con verify_jwt = false.
// =====================================================================

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info, x-negocio',
  'Access-Control-Max-Age': '86400',
};
const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const BUCKET = 'logos-fichaje';

function respuesta(status: number, cuerpo: unknown) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}
function fallo(codigo: string, status = 400) { return respuesta(status, { codigo }); }

// Qué imagen es de verdad, mirando sus primeros bytes (no vale con lo que diga la cabecera).
function clase(b: Uint8Array): { ext: string; mime: string } | null {
  const es = (desde: number, ...v: number[]) => v.every((x, i) => b[desde + i] === x);
  if (b.length < 24) return null;
  if (es(0, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) return { ext: 'png', mime: 'image/png' };
  if (es(0, 0xFF, 0xD8, 0xFF)) return { ext: 'jpg', mime: 'image/jpeg' };
  if (es(0, 0x52, 0x49, 0x46, 0x46) && es(8, 0x57, 0x45, 0x42, 0x50)) return { ext: 'webp', mime: 'image/webp' };
  return null;
}

// De quién es la sesión que manda la web (o '' si no hay o no vale).
async function quien(req: Request, url: string, clave: string): Promise<string> {
  const m = (req.headers.get('authorization') || '').match(/^Bearer\s+(\S+)$/i);
  if (!m || m[1] === clave || m[1].startsWith('sb_')) return '';
  try {
    const r = await fetch(url + '/auth/v1/user', { headers: { apikey: clave, Authorization: 'Bearer ' + m[1] } });
    if (!r.ok) return '';
    const u = await r.json();
    return u && typeof u.id === 'string' && /^[0-9a-f-]{36}$/.test(u.id) ? u.id : '';
  } catch (_) {
    return '';
  }
}

async function permiso(url: string, clave: string, auth: string, negocio: number | null): Promise<number> {
  const r = await fetch(url + '/rest/v1/rpc/archivo_permiso_fichaje', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: clave, Authorization: 'Bearer ' + clave },
    body: JSON.stringify({ p_auth: auth, p_negocio: negocio }),
  });
  const texto = await r.text();
  if (!r.ok) {
    let codigo = 'ERROR_SERVIDOR';
    try { const m = String(JSON.parse(texto).message || ''); if (/^[A-Z_]+$/.test(m)) codigo = m; } catch (_) { /* sin JSON */ }
    if (codigo === 'ERROR_SERVIDOR') console.error('archivo_permiso_fichaje', r.status, texto);
    throw new Error(codigo);
  }
  return Number(JSON.parse(texto));
}

function azar() {
  const b = new Uint8Array(12);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export async function atender(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return fallo('METODO', 405);

  const url = Deno.env.get('SUPABASE_URL');
  const clave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !clave) { console.error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY'); return fallo('ERROR_SERVIDOR', 500); }

  const pedido = (req.headers.get('x-negocio') || '').trim();
  if (pedido && !/^\d{1,9}$/.test(pedido)) return fallo('DATOS_NO_VALIDOS');

  const largo = Number(req.headers.get('content-length') || '0');
  if (largo > MAX_BYTES) return fallo('ARCHIVO_GRANDE', 413);
  let bytes: Uint8Array;
  try { bytes = new Uint8Array(await req.arrayBuffer()); } catch (_) { return fallo('FALTAN_DATOS'); }
  if (bytes.length > MAX_BYTES) return fallo('ARCHIVO_GRANDE', 413);
  const imagen = clase(bytes);
  if (!imagen) return fallo('ARCHIVO_NO_VALIDO');

  const auth = await quien(req, url, clave);
  if (!auth) return fallo('SESION_CADUCADA', 401);

  try {
    const negocio = await permiso(url, clave, auth, pedido ? Number(pedido) : null);
    const ruta = `${negocio}/${azar()}.${imagen.ext}`;
    const r = await fetch(`${url}/storage/v1/object/${BUCKET}/${ruta}`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + clave, apikey: clave, 'Content-Type': imagen.mime, 'Cache-Control': '31536000', 'x-upsert': 'false' },
      body: bytes,
    });
    if (!r.ok) { console.error('Storage', r.status, await r.text()); return fallo('ERROR_SERVIDOR', 500); }
    return respuesta(200, { url: `${url}/storage/v1/object/public/${BUCKET}/${ruta}` });
  } catch (e) {
    const codigo = e instanceof Error ? e.message : 'ERROR_SERVIDOR';
    return fallo(codigo, codigo === 'ERROR_SERVIDOR' ? 500 : (codigo === 'SESION_CADUCADA' ? 401 : 403));
  }
}

Deno.serve(atender);
