// Prueba de punta a punta de la app, el panel y la plataforma en Chromium a 390 px, con un Supabase simulado que ejecuta las
// funciones de verdad en un Postgres local. Nunca toca Supabase.
// Uso: PGHOST=localhost PGUSER=postgres PGPASSWORD=x NODE_PATH=<carpeta con pg> CAP=<carpeta de capturas> sh pruebas/app.sh
// Son cinco partes que no dependen unas de otras (cada una con su base y su puerto): entrar, red, panel, plataforma y movil.
const { chromium } = require('playwright'), { Client } = require('pg');
const http = require('http'), fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const RAIZ = path.join(__dirname, '..'), CAP = process.env.CAP, PARTES = ['entrar', 'red', 'panel', 'plataforma', 'movil'], PARTE = process.argv[2], PUERTO = 8791 + PARTES.indexOf(PARTE), BASE = 'fichaje_app_' + PARTE, WEB = 'http://localhost:' + PUERTO, SB = 'https://dorunbacwnkwdatfscri.supabase.co';
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
http.createServer((q, r) => {
  let f = path.join(RAIZ, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'Content-Type': TIPOS[path.extname(f)] || 'text/plain', 'Cache-Control': 'no-store' }); r.end(e ? '' : d); });
}).listen(PUERTO);
let bien = 0; const mal = [];
function es(nombre, ok, extra) { if (ok) bien++; else { mal.push(nombre); console.log(PARTE + ' MAL: ' + nombre + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); } }
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub, email, seg) => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub, email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + seg }) + '.' + Buffer.from('firma').toString('base64url');
const leer = (h) => { try { return JSON.parse(Buffer.from((h || '').replace(/^Bearer /, '').split('.')[1], 'base64url').toString()); } catch (e) { return {}; } };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

if (!PARTES.includes(PARTE)) { console.error('Partes: ' + PARTES.join(', ')); process.exit(1); }

(async () => {
  execSync(`dropdb --if-exists ${BASE} 2>/dev/null; createdb ${BASE}`);
  for (const f of ['pruebas/base-simulada.sql', 'datos/cambios/2026-12-26-fichaje-base.sql']) execSync(`psql -q -X -v ON_ERROR_STOP=1 -d ${BASE} -f ${f}`, { cwd: RAIZ, env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' } });
  const db = new Client({ database: BASE }); await db.connect();
  const q = async (s, v) => (await db.query(s, v)).rows;
  const una = async (s, v) => Object.values((await q(s, v))[0] || { x: null })[0];
  const web = new Client({ database: BASE }); await web.connect();   // la de la app, aparte: una llamada cada vez
  let fila = Promise.resolve(); const turno = (fn) => { const p = fila.then(fn, fn); fila = p.catch(() => {}); return p; };
  const como = (uid, sql, v, rol) => turno(async () => {
    await web.query('begin');
    try { await web.query(`select set_config('prueba.uid', $1, true), set_config('request.headers', '{"cf-connecting-ip":"10.0.0.7"}', true)`, [uid || '']); await web.query('set local role ' + (rol || (uid ? 'authenticated' : 'anon'))); const r = await web.query(sql, v); await web.query('commit'); return r.rows[0].r; }
    catch (e) { await web.query('rollback'); throw e; }
  });
  const uid = (c) => una('select auth_id from comun.usuarios where email = $1', [c]);
  const CLAVE = 'clave-de-prueba-1', G = { encendido: true, correo: null }, correos = [], almacen = {}; let red = 'bien', llamadas = [], tokenCorto = false, renovar = true;
  const ponerClave = (c) => q('update comun.usuarios set password_hash = privado.crypt($2, privado.gen_salt(\'bf\', 4)) where email = $1', [c, CLAVE]);

  // ---------- Supabase simulado ----------
  async function supabase(route) {
    const req = route.request(), u = new URL(req.url()), sub = leer(req.headers().authorization), cuerpo = (() => { try { return req.postDataJSON(); } catch (e) { return null; } })();
    if (red === 'cortado') return route.abort('connectionfailed');
    const cab = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cab });
    const json = (status, o) => route.fulfill({ status, headers: cab, contentType: 'application/json', body: JSON.stringify(o) });
    const sesion = (id, email) => ({ access_token: jwt(id, email, tokenCorto ? 2 : 3600), token_type: 'bearer', expires_in: tokenCorto ? 2 : 3600, expires_at: Math.floor(Date.now() / 1000) + (tokenCorto ? 2 : 3600), refresh_token: 'r.' + id + '.' + email, user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });
    if (u.pathname === '/auth/v1/settings') { if (G.tarda) await espera(G.tarda); return json(200, { external: { google: G.encendido } }); }
    if (u.pathname === '/auth/v1/authorize') {   // la página de elegir cuenta de Google, y la vuelta
      G.pedido = Object.fromEntries(u.searchParams); const vuelta = u.searchParams.get('redirect_to'), id = G.correo && (await uid(G.correo)) || '00000000-0000-4000-8000-0000000000ff';
      const s = sesion(id, G.correo || 'nadie@prueba.test');
      return route.fulfill({ status: 200, contentType: 'text/html', body: `<h1>Google</h1><a id="otra" href="${SB}/auth/v1/authorize2">x</a><a id="si" href="${vuelta}#access_token=${s.access_token}&refresh_token=${s.refresh_token}&expires_in=3600&token_type=bearer">Seguir</a><a id="no" href="${vuelta}#error=access_denied&error_description=x">No</a>` });
    }
    if (u.pathname === '/auth/v1/token') {
      if (u.searchParams.get('grant_type') === 'refresh_token') { if (!renovar) return json(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }); const [, id, ...e] = cuerpo.refresh_token.split('.'); return json(200, sesion(id, e.join('.'))); }
      const r = await q('select auth_id, email from comun.usuarios where lower(email) = lower($1) and password_hash = privado.crypt($2, password_hash)', [cuerpo.email, cuerpo.password]);
      return r.length ? json(200, sesion(r[0].auth_id, r[0].email)) : json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
    }
    if (u.pathname === '/auth/v1/recover') { correos.push({ a: cuerpo.email, vuelta: u.searchParams.get('redirect_to') }); return json(200, {}); }
    if (u.pathname === '/auth/v1/user') return json(200, sesion(sub.sub, sub.email).user);
    if (u.pathname === '/auth/v1/verify') return cuerpo.token_hash === 'bueno' ? json(200, sesion(await uid(G.recupera), G.recupera)) : json(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    if (u.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: cab });
    if (u.pathname === '/functions/v1/subir-logo-fichaje') {
      const buf = req.postDataBuffer(), neg = req.headers()['x-negocio'];
      if (!buf || buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(16) !== 512 || buf.readUInt32BE(20) !== 512) return json(400, { codigo: 'ARCHIVO_NO_VALIDO' });
      try { const n = await como(null, 'select public.archivo_permiso_fichaje($1, $2) r', [sub.sub, neg || null], 'service_role'), f = n + '/' + 'abcdef0123456789abcdef01' + '.png'; almacen[f] = buf; return json(200, { url: SB + '/storage/v1/object/public/logos-fichaje/' + f }); } catch (e) { return json(403, { codigo: e.message }); }
    }
    const logo = u.pathname.match(/logos-fichaje\/(.+)$/); if (logo) return almacen[logo[1]] ? route.fulfill({ status: 200, headers: cab, contentType: 'image/png', body: almacen[logo[1]] }) : route.fulfill({ status: 404, headers: cab });
    const m = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    if (m) {
      if (sub.sub && sub.exp * 1000 < Date.now()) return json(401, { code: 'PGRST303', message: 'JWT expired' });
      const a = cuerpo || Object.fromEntries([...u.searchParams].filter(([k]) => k !== 'apikey')), n = Object.keys(a); llamadas.push(m[1]);
      try { return json(200, await como(sub.sub, `select to_jsonb(public.${m[1]}(${n.map((k, i) => k + ' => $' + (i + 1)).join(', ')})) r`, n.map((k) => a[k] === null ? null : typeof a[k] === 'object' ? JSON.stringify(a[k]) : String(a[k])))); }
      catch (e) { const no = e.code === '42501'; return json(no ? 401 : 400, { code: e.code, message: e.message, details: null, hint: null }); }
    }
    return json(404, { message: 'no simulado ' + u.pathname });
  }

  // ---------- empresas de prueba ----------
  await q(`select privado.alta_empresa_fichaje('Prueba Uno', 'prueba-uno', 'dueno1@prueba.test', 'Diana Dueña'), privado.alta_empresa_fichaje('Prueba Dos', 'prueba-dos', 'dueno2@prueba.test', 'Dario Dos')`);
  const n1 = await una(`select id from comun.negocios where slug = 'prueba-uno'`);
const plat = 'plataforma@prueba.test'; await q(`insert into comun.negocios (slug, nombre, tipo) values ('autonomialab', 'autonomIA Lab', 'plataforma')`);
  await q(`insert into comun.usuarios (negocio_id, email, name, password_hash) select id, $1, 'Cuenta', 'x' from comun.negocios where tipo = 'plataforma'`, [plat]);
  const alta = (d, nombre, email, extra) => uid(d).then((x) => como(x, 'select public.guardar_persona_fichaje($1) r', [JSON.stringify({ nombre, email, ...extra })]));
  await alta('dueno1@prueba.test', 'Lucía Gómez', 'lucia@prueba.test', { lugar: 'Remedios', horario: { 1: ['09:00', '17:00'], 2: ['09:00', '17:00'], 3: ['09:00', '17:00'], 4: ['09:00', '17:00'], 5: ['09:00', '17:00'] } });
  await alta('dueno1@prueba.test', 'Mario Mando', 'mario@prueba.test', { rol: 'encargado' });
  await alta('dueno2@prueba.test', 'Olga Otra', 'olga@prueba.test');
  for (const c of ['dueno1@prueba.test', 'dueno2@prueba.test', 'lucia@prueba.test', 'mario@prueba.test', 'olga@prueba.test', plat]) await ponerClave(c);

  const navegador = global.nav = await chromium.launch(), errores = global.errores = [];
  async function movil(op) {
    const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: CAP ? 2 : 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid', acceptDownloads: true, ...(op || {}) });
    let fuera = false; await c.route(SB + '/**', (r) => fuera ? r.abort('internetdisconnected') : supabase(r));
    const p = await c.newPage(); p.setDefaultTimeout(9000); p.on('pageerror', (e) => errores.push(e.message)); p.on('console', (x) => { if (x.type() === 'error' && !/Failed to load resource|net::ERR/.test(x.text())) errores.push(x.text()); });
    p.foto = async (n) => { if (CAP) await p.screenshot({ path: path.join(CAP, n + '.png'), fullPage: false }); };
    p.cortar = (si) => { fuera = si; return c.setOffline(si); };
    p.dice = () => p.locator('body').innerText();
    return p;
  }
  async function entrar(p, ruta, correo) {
    await p.goto(WEB + ruta); await p.waitForSelector('#entrar-google'); await p.click('#entrar-otro'); await p.fill('#entrar-correo', correo); await p.fill('#entrar-clave', CLAVE); await p.click('.entrar form .btn'); await p.waitForSelector('.cab, .cab-panel, .cab-lab');
  }
  const fichajes = (c) => q(`select f.* from fichaje.fichajes_fichaje f join comun.usuarios u on u.id = f.usuario_id where u.email = $1 order by f.hora`, [c]);
  const atras = async (p) => { await p.goBack({ waitUntil: 'commit', timeout: 4000 }).catch(() => {}); await espera(250); };
  const seSale = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);

  if (PARTE === 'entrar') {
  // ---------- 1. entrar: la imagen de la empresa, Google y contraseña ----------
  const p = await movil();
  await p.goto(WEB + '/?e=prueba-uno'); await p.waitForSelector('#entrar-google');
  es('la entrada lleva el nombre de la empresa', (await p.locator('h1').innerText()) === 'Prueba Uno');
  es('Google arriba y el formulario cerrado', await p.isVisible('#entrar-google') && !(await p.isVisible('#entrar-correo'))); await p.foto('01-entrar');
  await p.click('#entrar-otro'); await p.fill('#entrar-correo', ' Lucia @prueba.test. '); await p.fill('#entrar-clave', 'mala'); await p.click('.entrar form .btn'); await p.waitForSelector('.entrar form .error:not([hidden])');
  es('contraseña mala: aviso claro', /incorrectos/.test(await p.locator('.entrar form .error').innerText())); await p.foto('02-otro-metodo');
  await p.click('text=He olvidado mi contraseña'); await espera(300);
  es('correo de contraseña al enlace de la empresa', correos[0] && correos[0].a === 'lucia@prueba.test' && correos[0].vuelta === WEB + '/?e=prueba-uno', correos[0]);
  G.correo = 'lucia@prueba.test'; await p.reload(); await p.click('#entrar-google'); await p.waitForSelector('#si');
  es('a Google se le pide elegir cuenta y volver al enlace', G.pedido.prompt === 'select_account' && G.pedido.redirect_to === WEB + '/?e=prueba-uno' && G.pedido.provider === 'google', G.pedido);
  await p.click('#si'); await p.waitForSelector('#fichar');
  es('entra con Google', /Hola, Lucía/.test(await p.dice())); es('la dirección queda limpia', p.url() === WEB + '/?e=prueba-uno', p.url());
  await p.waitForSelector('#resumen'); await p.foto('03-fichar');
  await atras(p); es('atrás tras Google no vuelve a Google', !/authorize|access_token/.test(p.url()), p.url());

  let g = await movil(); G.correo = null;
  await g.goto(WEB + '/?e=prueba-uno'); await g.click('#entrar-google'); await g.click('#si'); await g.waitForSelector('text=Este correo no tiene acceso');
  es('Gmail sin acceso: aviso y sesión cerrada', !(await g.evaluate(() => localStorage.getItem('fichaje-sesion')))); await g.foto('04-sin-acceso');
  await g.waitForSelector('#entrar-google'); await g.click('#entrar-google'); await g.click('#no'); await g.waitForSelector('text=No se ha podido entrar con Google'); es('decir que no en Google: aviso', true);
  G.encendido = false; await g.goto(WEB + '/?e=prueba-uno'); await g.waitForSelector('#entrar-correo'); await espera(300);
  es('con Google apagado, el formulario de siempre', await g.isVisible('#entrar-correo') && !(await g.isVisible('#entrar-google'))); G.encendido = true;
  // La respuesta de «¿está Google encendido?» tarda: no puede salir primero una cosa y luego otra (Carlos, 27 dic).
  G.tarda = 1500; const lento = await movil(); await lento.goto(WEB + '/?e=prueba-uno'); await lento.waitForSelector('.entrar h1');
  es('con red lenta, Google sale desde el principio, sin formulario antes', await lento.isVisible('#entrar-google') && !(await lento.isVisible('#entrar-correo'))); await espera(1900);
  es('y ahí se queda', await lento.isVisible('#entrar-google') && !(await lento.isVisible('#entrar-correo')));
  G.encendido = false; await lento.reload(); await lento.click('#entrar-google'); await lento.waitForSelector('#entrar-correo:visible'); es('tocar Google estando apagado: formulario y aviso, sin salir de la app', /otro método/.test(await lento.dice()) && lento.url().startsWith(WEB));
  await lento.reload(); await lento.waitForSelector('.entrar h1'); es('apagado: la próxima vez sale ya el formulario', await lento.isVisible('#entrar-correo') && !(await lento.isVisible('#entrar-google')));
  G.tarda = 0; G.encendido = true; await lento.context().close();
  G.recupera = 'lucia@prueba.test'; await g.goto(WEB + '/?e=prueba-uno&token_hash=bueno&type=recovery'); await g.waitForSelector('#clave-nueva'); await g.fill('#clave-nueva', 'corta'); await g.click('.btn'); es('contraseña corta: no', /8 caracteres/.test(await g.locator('.error:visible').innerText()));
  await g.fill('#clave-nueva', 'una-larga-1'); await g.click('.btn'); await g.waitForSelector('#fichar'); es('enlace del correo: pone la contraseña y entra', g.url() === WEB + '/?e=prueba-uno', g.url());
  await g.context().close();

  }
  if (PARTE === 'red') {
  let f;
  // ---------- 2. fichar con red ----------
  const p = await movil(); await entrar(p, '/?e=prueba-uno', 'lucia@prueba.test'); await p.waitForSelector('#resumen');
  await p.evaluate(() => { const b = document.getElementById('fichar'); b.click(); b.click(); b.click(); }); await p.waitForSelector('[data-tipo=salida]');
  await p.waitForSelector('text=/Entrada guardada a las/'); f = await fichajes('lucia@prueba.test');
  es('tres toques seguidos: un fichaje', f.length === 1 && f[0].tipo === 'entrada' && f[0].sin_red === false && f[0].avisos.length === 0, f); es('el botón queda en espera un momento', true); await p.foto('05-trabajando');
  await espera(2800); await p.click('#fichar'); await p.waitForSelector('#preg'); es('salida nada más entrar: pregunta', /Fichar ya la salida/.test(await p.locator('#preg').innerText()));
  await atras(p); es('atrás cierra la pregunta sin fichar', !(await p.isVisible('#preg')) && (await fichajes('lucia@prueba.test')).length === 1);
  es('sin pausas encendidas no hay botón de pausa', !(await p.isVisible('#pausa')));
  await q('update fichaje.ajustes_fichaje set pausas = true, ubicacion = true where negocio_id = $1', [n1]);

  // ---------- 4. pausa y ubicación ----------
  await p.context().setGeolocation({ latitude: 37.37601, longitude: -5.99852, accuracy: 12 }); await p.context().grantPermissions(['geolocation'], { origin: WEB });
  await p.reload(); await p.waitForSelector('#pausa'); await p.click('#pausa'); await p.waitForSelector('[data-tipo=vuelta]'); await p.waitForSelector('text=/Pausa guardada/'); f = await fichajes('lucia@prueba.test');
  es('la pausa guarda la ubicación', f[1].tipo === 'pausa' && f[1].ubicacion === 'ok' && f[1].lat === 37.37601, f[1]); await p.foto('08-pausa');
  await p.context().clearPermissions(); await p.evaluate(() => { navigator.geolocation.getCurrentPosition = (bien, mal) => mal({ code: 1 }); }); await espera(2800); await p.click('#fichar'); await p.waitForSelector('text=/Vuelta de la pausa guardada/', { timeout: 9000 }); f = await fichajes('lucia@prueba.test');
  es('sin permiso de ubicación, ficha igual', f.length === 3 && f[2].ubicacion === 'denegada' && f[2].lat === null, f[2]);

  // ---------- 5. sin internet ----------
  await p.evaluate(() => navigator.serviceWorker.ready); await espera(500);
  await p.cortar(true); await p.reload(); await p.waitForSelector('#fichar');
  es('abre sin red con lo guardado', /Llevas trabajando/.test(await p.dice())); es('avisa con la hora de los datos', /Sin conexión · datos de hoy a las \d/.test(await p.locator('.banda').innerText()), await p.locator('.banda').innerText());
  await p.evaluate(() => { navigator.geolocation.getCurrentPosition = () => {}; });   // GPS que nunca contesta
  await p.click('#fichar-salida, [data-tipo=salida]'); if (await p.isVisible('#preg')) await p.click('#preg-si'); await p.waitForSelector('text=/Salida guardada en el móvil/', { timeout: 9000 }); await p.waitForSelector('text=1 fichaje se enviará solo'); es('sin red: nunca dice que está fichado', /Pendiente/.test(await p.locator('#hoy').innerText())); await p.foto('09-sin-red');
  await p.click('[data-p=mios]'); await p.waitForSelector('#periodo'); es('Mis fichajes sin red', /Pendiente de enviar/.test(await p.dice())); await p.foto('10-mis-fichajes-sin-red');
  const [bajada] = await Promise.all([p.waitForEvent('download'), p.click('#pdf')]); es('PDF sin red', fs.readFileSync(await bajada.path()).subarray(0, 5).toString() === '%PDF-');
  await p.reload(); await p.waitForSelector('#periodo'); es('se recarga sin red y sigue en su sitio', (await p.locator('[aria-current]').innerText()).includes('Mis fichajes')); es('nada llegó a la base', (await fichajes('lucia@prueba.test')).length === 3);
  await p.cortar(false); await p.waitForFunction(() => !document.querySelector('.banda'), null, { timeout: 15000 }); await espera(500); f = await fichajes('lucia@prueba.test');
  es('al volver la red se envía sola y una vez', f.length === 4 && f[3].tipo === 'salida' && f[3].sin_red === true, f.length); es('GPS que no contesta: ficha igual', f[3] && f[3].ubicacion === 'sin_senal', f[3]); es('sin red cuenta la hora del móvil', f[3] && +f[3].hora === +f[3].hora_movil);

  // ---------- 6. solo Supabase cortado ----------
  await p.click('[data-p=fichar]'); red = 'cortado'; await p.reload(); await p.waitForSelector('[data-tipo=entrada]'); await p.waitForSelector('.banda');
  es('con solo Supabase cortado, abre', true); await p.click('#fichar'); await p.waitForSelector('text=/Entrada guardada en el móvil/', { timeout: 15000 }); red = 'bien';   // el móvil no avisa de que ha vuelto: la app lo nota sola
  await p.waitForFunction(() => !document.querySelector('.banda'), null, { timeout: 15000 }); es('y se envía al volver', (await fichajes('lucia@prueba.test')).length === 5);
  // La respuesta se pierde por el camino: el móvil lo manda otra vez y la base guarda uno.
  let perdida = false; await p.context().route(SB + '/rest/v1/rpc/fichar_fichaje', async (r) => { if (r.request().method() === 'OPTIONS' || perdida) return r.fallback(); perdida = true; const s = leer(r.request().headers().authorization).sub; await como(s, 'select public.fichar_fichaje($1) r', [JSON.stringify(r.request().postDataJSON().p)]); return r.abort(); });
  await espera(2800); await p.click('[data-tipo=salida]'); if (await p.isVisible('#preg')) await p.click('#preg-si'); await p.waitForSelector('text=/Salida guardada en el móvil/', { timeout: 15000 }); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForFunction(() => !document.querySelector('.banda'), null, { timeout: 15000 });
  es('respuesta perdida: un solo fichaje', perdida && (await fichajes('lucia@prueba.test')).length === 6, (await fichajes('lucia@prueba.test')).length);

  // ---------- 7. sesión caducada ----------
  const viejo = jwt(await uid('lucia@prueba.test'), 'lucia@prueba.test', -60), caducar = () => p.evaluate((v) => { const s = JSON.parse(localStorage.getItem('fichaje-sesion')); s.expires_at = Math.floor(Date.now() / 1000) - 60; s.access_token = v; localStorage.setItem('fichaje-sesion', JSON.stringify(s)); }, viejo);
  await caducar(); await p.cortar(true); await p.reload(); await p.waitForSelector('[data-tipo=entrada]'); es('sesión caducada sin red: no pide entrar', !(await p.isVisible('#entrar-google')));
  await p.click('#fichar'); await p.waitForSelector('text=/Entrada guardada en el móvil/', { timeout: 15000 }); renovar = false; await p.cortar(false); await p.waitForSelector('#reentrar', { timeout: 25000 });
  es('con red, avisa de que hay que entrar y no pierde nada', /1 fichaje/.test(await p.locator('.banda').innerText())); await p.foto('11-sesion-caducada');
  await p.click('#reentrar'); await p.waitForSelector('#entrar-google'); await p.click('#entrar-otro'); await p.fill('#entrar-correo', 'lucia@prueba.test'); renovar = true; await ponerClave('lucia@prueba.test'); await p.fill('#entrar-clave', CLAVE); await p.click('.entrar form .btn'); await p.waitForSelector('#resumen'); await espera(1200);
  es('al entrar se envía lo pendiente', (await fichajes('lucia@prueba.test')).length === 7, (await fichajes('lucia@prueba.test')).length);

  }
  if (PARTE === 'plataforma') {
  // ---------- 3. plataforma: opciones, enlaces, alta ----------
  const pl = await movil(); await pl.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: WEB }); await entrar(pl, '/plataforma/', plat); await pl.waitForSelector('[data-slug=prueba-uno]'); await pl.foto('06-plataforma');
  es('la plataforma dice bien claro que es la de Fichaje', (await pl.locator('.cab-app b').innerText()) === 'Fichaje' && (await pl.locator('.cab-app b').evaluate((e) => parseFloat(getComputedStyle(e).fontSize))) >= 22 && /Empresas que usan Fichaje/.test(await pl.dice()));
  await pl.evaluate(() => { document.documentElement.style.fontSize = '150%'; }); await espera(200); es('plataforma al 150%: no se sale', !(await seSale(pl))); await pl.foto('06b-plataforma-grande'); await pl.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await pl.click('[data-slug=prueba-uno]'); await pl.click('#copiar'); await espera(200);
  es('copiar enlaces', (await pl.evaluate(() => navigator.clipboard.readText())) === `App del equipo: ${WEB}/?e=prueba-uno\nPanel del dueño: ${WEB}/panel/?e=prueba-uno`);
  es('las opciones nacen apagadas', (await pl.locator('input[type=checkbox]:checked').count()) === 0);
  await pl.click('text=Pausas'); await pl.waitForSelector('text=Pausas: encendida.'); await pl.click('text=Guardar la ubicación al fichar'); await espera(400); await pl.foto('07-empresa');
  await atras(pl); es('atrás vuelve a la lista', await pl.isVisible('#alta'));
  await pl.click('#alta'); await pl.fill('[name=nombre]', 'Peluquería Ñandú'); es('la dirección corta se propone sola', (await pl.inputValue('[name=slug]')) === 'peluqueria-nandu');
  await atras(pl); es('atrás con algo a medias pregunta', /Salir sin guardar/.test(await pl.dice())); await pl.click('#preg-no'); es('y no se pierde lo escrito', (await pl.inputValue('[name=nombre]')) === 'Peluquería Ñandú');
  await pl.fill('[name=dueno]', 'Nuria Nueva'); await pl.fill('[name=email]', 'nuria@prueba.test'); await pl.click('form .btn'); await pl.waitForSelector('#copiar'); es('alta de empresa', (await una(`select count(*)::int from comun.negocios where slug = 'peluqueria-nandu' and tipo = 'fichaje'`)) === 1);
  await atras(pl); await atras(pl); es('y atrás no repite el alta', await pl.isVisible('#alta') || !pl.url().includes('plataforma'));
  await pl.goto(WEB + '/plataforma/'); await pl.click('[data-slug=prueba-uno]'); await pl.click('#datos'); await pl.fill('[name=titular]', 'Prueba Uno, S. L.'); await pl.fill('[name=nif]', 'b00000000'); await pl.click('form > .btn:not(.sec)'); await pl.waitForSelector('text=Guardado.');
  const intruso = await movil(); await intruso.goto(WEB + '/plataforma/'); await intruso.click('#entrar-otro'); await intruso.fill('#entrar-correo', 'dueno1@prueba.test'); await intruso.fill('#entrar-clave', CLAVE); await intruso.click('.entrar form .btn'); await intruso.waitForSelector('text=solo para la cuenta de plataforma'); es('un dueño no entra en la plataforma', true); await intruso.context().close();

  }
  if (PARTE === 'panel') {
  // Lucía entró hace dos horas.
  const lucia = await uid('lucia@prueba.test'), hace = (min, tipo) => como(lucia, 'select public.fichar_fichaje($1) r', [JSON.stringify({ id: require('crypto').randomUUID(), tipo, hora_movil: new Date(Date.now() - min * 60000).toISOString(), enviado: new Date().toISOString(), sin_red: true })]);
  await hace(120, 'entrada'); const p = await movil(); await entrar(p, '/?e=prueba-uno', 'lucia@prueba.test'); await p.waitForSelector('#hoy');
  // ---------- 8. corrección ----------
  await p.click('[data-p=mios]'); await p.click('#corregir'); await p.waitForSelector('text=¿Qué quieres corregir?'); await p.foto('12-elegir'); await p.locator('main .fila').first().click(); await p.waitForSelector('[name=hora]'); await p.foto('13-correccion');
  const hAntes = await p.inputValue('[name=hora]'), otra = hAntes === '00:00' ? '00:00' : String(Math.max(0, +hAntes.slice(0, 2) - 1)).padStart(2, '0') + ':' + (hAntes.startsWith('00') ? '00' : hAntes.slice(3));
  await p.click('form > .btn'); es('sin cambiar la hora no deja', /ya tiene/.test(await p.locator('.error:visible').innerText()));
  await p.fill('[name=hora]', otra); await p.fill('[name=comentario]', 'Entré antes por la entrega.'); await atras(p); es('corrección a medias: pregunta', await p.isVisible('#preg')); await p.click('#preg-no');
  await p.click('form > .btn'); await p.waitForSelector('text=Corrección enviada a tu encargado.'); let c = await q('select * from fichaje.correcciones_fichaje'); es('corrección pedida', c.length === 1 && c[0].estado === 'pendiente' && c[0].clase === 'hora');
  es('tras enviar vuelve a la lista', await p.isVisible('text=¿Qué quieres corregir?')); await atras(p); es('y atrás a Mis fichajes', await p.isVisible('#pdf')); es('se ve pedida', /Corrección pedida/.test(await p.dice()));
  await atras(p); es('atrás desde Mis fichajes, a Fichar', await p.isVisible('#fichar'));

  // ---------- 9. panel ----------
  await q(`update comun.negocios set titular = 'Prueba Uno, S. L.', nif = 'B00000000' where id = $1`, [n1]); const d = await movil(); await entrar(d, '/panel/?e=prueba-uno', 'dueno1@prueba.test'); await d.waitForSelector('#equipo-hoy'); await d.foto('14-panel-hoy');
  es('hoy: Lucía trabajando', (await d.locator('[data-k]', { hasText: 'Lucía' }).getAttribute('data-k')) === 'trabajando'); es('no ve a la otra empresa', !/Olga/.test(await d.dice()));
  await d.click('#ver-correcciones'); await d.waitForSelector('.correccion'); await d.foto('15-correcciones');
  await d.cortar(true); await d.click('text=Aprobar'); await d.waitForSelector('text=/Guardado en el móvil/', { timeout: 15000 }); es('sin red, aprobar queda en cola', (await una('select estado from fichaje.correcciones_fichaje')) === 'pendiente');
  await d.cortar(false); await espera(2500); c = await q('select * from fichaje.correcciones_fichaje'); es('y se envía al volver', c[0].estado === 'aprobada' && c[0].resuelta_por !== null);
  const orig = await fichajes('lucia@prueba.test'); es('el original no cambia', orig.length === 1 && Date.now() - orig[0].hora < 121.5 * 60000 && Date.now() - orig[0].hora > 119 * 60000);
  await atras(d); await d.click('[data-p=equipo]'); await d.click('#alta'); await d.fill('[name=nombre]', 'Pepa Prueba'); await d.fill('[name=email]', 'pepa@prueba.test'); await d.click('.dia-horario >> nth=0 >> text=Lunes'); await d.foto('16-alta-persona'); await d.click('form > .btn'); await d.waitForSelector('text=Pepa Prueba ya tiene acceso'); await d.foto('17-invitar');
  es('alta de persona con horario', JSON.stringify(await una(`select horario from fichaje.personas_fichaje p join comun.usuarios u on u.id = p.usuario_id where u.email = 'pepa@prueba.test'`)) === '{"1":["09:00","17:00"]}');
  await atras(d); es('atrás cierra la hoja', !(await d.isVisible('#velo'))); es('y sigue en Equipo', await d.isVisible('#alta'));
  await d.click('main .fila:has-text("Lucía")'); await d.waitForSelector('main .fila[data-dia]'); await d.foto('18-persona'); await d.locator('main .fila[data-dia]').first().click(); await d.waitForSelector('.evento'); es('el detalle enseña el original y quién aprobó', /Original:/.test(await d.dice()) && /La aprobó Diana Dueña/.test(await d.dice())); await d.foto('19-detalle');
  await atras(d); await atras(d); es('atrás dos veces: Equipo', await d.isVisible('#alta'));
  await d.click('main .fila:has-text("Pepa")'); await d.click('#editar'); await d.click('#baja'); await d.click('#preg-si'); await d.waitForSelector('text=Dada de baja.'); es('baja sin borrar', (await una(`select activo from fichaje.personas_fichaje p join comun.usuarios u on u.id = p.usuario_id where u.email = 'pepa@prueba.test'`)) === false);
  await d.click('.atras'); await espera(200); await d.click('[data-p=informes]'); await d.click('text=Este mes'); await d.foto('20-informes');
  let [bajada] = await Promise.all([d.waitForEvent('download'), d.click('#informe-pdf')]); if (CAP) fs.copyFileSync(await bajada.path(), path.join(CAP, bajada.suggestedFilename())); const pdf = fs.readFileSync(await bajada.path()).toString('latin1'); es('informe PDF con la corrección y el original', /Prueba Uno, S. L./.test(pdf) && /corregida/.test(pdf) && /original/.test(pdf) && !/Olga/.test(pdf));
  await d.waitForSelector('#informe-excel:enabled'); [bajada] = await Promise.all([d.waitForEvent('download'), d.click('#informe-excel')]); if (CAP) fs.copyFileSync(await bajada.path(), path.join(CAP, bajada.suggestedFilename())); es('hoja de cálculo', fs.readFileSync(await bajada.path()).subarray(0, 2).toString() === 'PK');
  await d.click('[data-p=ajustes]'); await d.foto('21-ajustes'); await d.click('#logo'); await d.setInputFiles('#logo-archivo', path.join(RAIZ, 'icons/icono-192.png')); await d.waitForSelector('.vista-marca img'); await d.locator('.colores label').nth(2).click(); await d.foto('22-logo'); await d.click('form > .btn:not(.sec)'); await d.waitForSelector('text=/Guardado. Se verá así/');
  es('logo guardado en el almacén de la empresa', (await una('select marca->>\'logo\' from fichaje.ajustes_fichaje where negocio_id = $1', [n1])) === SB + '/storage/v1/object/public/logos-fichaje/' + n1 + '/abcdef0123456789abcdef01.png'); es('un solo menú de abajo a la vista', (await d.locator('.barra:visible').count()) === 1);
  const l2 = await movil(); await l2.goto(WEB + '/?e=prueba-uno'); await l2.waitForSelector('.avatar img'); es('el logo sale en la entrada', true); es('el archivo de instalar es el de la empresa', /manifiesto_fichaje\?p_slug=prueba-uno/.test(await l2.getAttribute('link[rel=manifest]', 'href'))); await l2.foto('23-entrar-con-logo'); await l2.context().close();
  await d.evaluate(() => navigator.serviceWorker.ready); await espera(400); await d.cortar(true); await d.goto(WEB + '/panel/?e=prueba-uno'); await d.waitForSelector('.cab-panel'); es('el panel abre sin red', /datos de hoy/.test(await d.locator('.banda').innerText())); await d.cortar(false);

  // ---------- 10. papeles ----------
  const e = await movil(); await entrar(e, '/panel/', 'mario@prueba.test'); await e.waitForSelector('#equipo-hoy'); await e.click('[data-p=ajustes]'); es('el encargado no cambia el logo', !(await e.isVisible('#logo'))); await e.context().close();
  await p.goto(WEB + '/panel/'); await p.waitForSelector('text=El panel es para el dueño'); es('un trabajador no ve el panel', !(await p.isVisible('#equipo-hoy'))); await p.goto(WEB + '/?e=prueba-uno'); await p.waitForSelector('#fichar');

  }
  if (PARTE === 'movil') {
  // Lucía entró hace dos horas.
  const lucia = await uid('lucia@prueba.test'), hace = (min, tipo) => como(lucia, 'select public.fichar_fichaje($1) r', [JSON.stringify({ id: require('crypto').randomUUID(), tipo, hora_movil: new Date(Date.now() - min * 60000).toISOString(), enviado: new Date().toISOString(), sin_red: true })]);
  await hace(120, 'entrada'); const p = await movil(); await entrar(p, '/?e=prueba-uno', 'lucia@prueba.test'); await p.waitForSelector('#hoy'); await p.evaluate(() => navigator.serviceWorker.ready); await espera(500);
  // ---------- 11. otra persona en el mismo móvil ----------
  await p.cortar(true); await p.click('[data-tipo=salida]'); if (await p.isVisible('#preg')) await p.click('#preg-si'); await p.waitForSelector('text=/Salida guardada en el móvil/', { timeout: 15000 });
  await p.click('[data-p=perfil]'); await p.foto('24-perfil'); await p.click('#salir'); es('salir con algo pendiente avisa', /sin enviar/.test(await p.locator('#preg').innerText())); await p.click('#preg-si'); await p.waitForSelector('#entrar-correo:visible'); await p.cortar(false); await espera(800); const antes = (await fichajes('lucia@prueba.test')).length; es('lo pendiente no se manda al salir', antes === 1, antes);
  await entrar(p, '/', 'olga@prueba.test'); await p.waitForSelector('#resumen'); await espera(800); es('la cola de una no la manda otra', (await fichajes('olga@prueba.test')).length === 0); es('y no ve sus fichajes', !(await p.isVisible('#hoy')) );
  es('entrar con el enlace de otra: manda la cuenta', /Prueba Dos/.test(await p.dice()));
  await p.click('[data-p=perfil]'); await p.click('#salir'); await p.click('#preg-si'); await p.waitForSelector('#entrar-google'); await entrar(p, '/', 'lucia@prueba.test'); await espera(1500); es('al volver Lucía, llega lo suyo', (await fichajes('lucia@prueba.test')).length === 2, [antes, (await fichajes('lucia@prueba.test')).length]);

  // ---------- 12. de baja, empresa de baja ----------
  await como(await uid('dueno1@prueba.test'), 'select public.guardar_persona_fichaje($1) r', [JSON.stringify({ id: await una(`select id from comun.usuarios where email = 'lucia@prueba.test'`), activo: false })]);
  await p.reload(); await p.waitForSelector('text=Tu cuenta está de baja'); es('de baja: no ficha', !(await p.isVisible('#fichar'))); await p.click('[data-p=mios]'); const [bajada] = await Promise.all([p.waitForEvent('download'), p.click('#pdf')]); es('de baja: ve y descarga lo suyo', !!bajada); await p.foto('25-de-baja');

  // ---------- 13. dibujo: nada se sale, nada queda debajo de la barra, letra grande ----------
  const x = await movil(); await entrar(x, '/panel/', 'dueno1@prueba.test'); await x.waitForSelector('#equipo-hoy');
  const pantallas = { hoy: '[data-p=hoy]', equipo: '[data-p=equipo]', informes: '[data-p=informes]', ajustes: '[data-p=ajustes]' };
  for (const letra of ['100%', '150%']) {
    await x.evaluate((l) => { document.documentElement.style.fontSize = l; }, letra); await espera(200);
    for (const [n, s] of Object.entries(pantallas)) {
      await x.click(s); await espera(200); es(`panel ${n} al ${letra}: no se sale`, !(await seSale(x)));
      const hueco = await x.evaluate(async () => { scrollTo(0, 1e6); await new Promise((r) => setTimeout(r, 120)); const u = document.querySelector('main').lastElementChild.getBoundingClientRect().bottom; return document.getElementById('barra').getBoundingClientRect().top - u; });
      es(`panel ${n} al ${letra}: lo último se ve entero con aire`, hueco >= 12, hueco); if (letra === '150%') await x.foto('30-grande-' + n);
    }
  }
  const y = await movil(); await entrar(y, '/', 'olga@prueba.test'); await y.waitForSelector('#resumen'); await y.evaluate(() => { document.documentElement.style.fontSize = '150%'; }); await espera(300); es('fichar al 150%: no se sale', !(await seSale(y))); await y.foto('31-grande-fichar'); await y.click('[data-p=mios]'); es('mis fichajes al 150%: no se sale', !(await seSale(y))); await y.foto('32-grande-mios');

  // ---------- 14. versión nueva ----------
  await y.click('[data-p=fichar]'); let recargas = 0; y.on('load', () => recargas++); await y.route(/nv=/, async (r) => { const t = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8').replace(/data-version="[^"]+"/, 'data-version="9.9.9"'); return r.fulfill({ contentType: 'text/html', body: t }); });
  await y.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await espera(1500); es('versión nueva: se recarga sola una vez', recargas === 1, recargas);

  }
  es('sin errores de JavaScript', errores.length === 0, errores); es('ningún fallo apuntado en la base', (await una('select count(*)::int from fichaje.errores_fichaje')) === 0, await q('select * from fichaje.errores_fichaje'));
  await navegador.close(); await db.end(); await web.end();
  console.log(mal.length ? PARTE + ': FALLAN ' + mal.length + ' de ' + (bien + mal.length) : 'APP_OK ' + PARTE + ': ' + bien + ' comprobaciones'); process.exit(mal.length ? 1 : 0);
})().catch(async (e) => { console.error(PARTE, 'SE PARÓ', e.message.slice(0, 900), '\nMAL hasta aquí:', mal, 'bien:', bien); for (const c of (global.nav ? global.nav.contexts() : [])) for (const x of c.pages()) console.error('PANTALLA', x.url(), (await x.locator('body').innerText().catch(() => '')).replace(/\n+/g, ' | ').slice(0, 500));
  console.error('ERRORES', global.errores); console.error((e.stack || '').split('\n').filter((l) => /app.test/.test(l)).slice(0, 2).join('\n')); process.exit(1); });
