/* Fichaje · la app, el panel y la plataforma abren sin conexión (bases v28). Un solo archivo para las tres páginas. */
var VERSION = '0.1.1';
var CAJA = 'fichaje-v' + VERSION, LOGOS = 'fichaje-logos';
var PAGINAS = ['/', '/panel/', '/plataforma/'];
var ARCHIVOS = ['css/fichaje.css', 'css/plataforma.css', 'js/conexion.js', 'js/marca.js', 'js/ui.js', 'js/jornada.js', 'js/cola.js', 'js/entrar.js', 'js/registro.js', 'js/pdf.js', 'js/excel.js', 'js/informe.js', 'js/app.js', 'js/panel.js', 'js/plataforma.js'].map(function (a) { return '/' + a + '?v=' + VERSION; })
  .concat(['/js/vendor/supabase-2.120.0.js', '/manifest.json', '/panel/manifest.json', '/plataforma/manifest.json', '/icons/icono-192.png', '/icons/icono-180.png',
    '/fuentes/work-sans-latin-400-normal.woff2', '/fuentes/work-sans-latin-600-normal.woff2', '/fuentes/space-grotesk-latin-600-normal.woff2',
    '/fuentes/work-sans-400-a-redonda.woff2', '/fuentes/work-sans-600-a-redonda.woff2', '/fuentes/space-grotesk-600-a-redonda.woff2', '/fuentes/autonomia-mono-600-a-redonda.woff2']);
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CAJA).then(function (c) { return c.addAll(PAGINAS.concat(ARCHIVOS).map(function (u) { return new Request(u, { cache: 'reload' }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CAJA && k !== LOGOS; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
function guardar(caja, clave, r) { if (r.ok) { var copia = r.clone(); return caches.open(caja).then(function (c) { return c.put(clave, copia); }).then(function () { return r; }, function () { return r; }); } return r; }
// La página: de la red, pero como mucho 4 segundos (con mala cobertura no se espera): después, la guardada.
function pagina(req, ruta) {
  return new Promise(function (listo) {
    var hecho = false, dar = function (r) { if (!hecho && r) { hecho = true; listo(r); } };
    var guardada = function () { return caches.match(ruta).then(function (r) { return r || caches.match('/'); }); };
    var t = setTimeout(function () { guardada().then(dar); }, 4000);
    fetch(req).then(function (r) { clearTimeout(t); return r.ok ? guardar(CAJA, ruta, r) : r; }).then(dar, function () { clearTimeout(t); guardada().then(function (r) { dar(r || Response.error()); }); });
  });
}
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // Los logos de las empresas: cada subida tiene un nombre nuevo, así que el guardado siempre vale.
  if (/\/storage\/v1\/object\/public\/logos-fichaje\//.test(u.pathname)) { e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request).then(function (x) { return x.type === 'cors' ? guardar(LOGOS, e.request, x) : x; }); })); return; }
  if (u.origin !== location.origin || u.searchParams.has('nv')) return;   // «nv»: la pregunta por la versión, siempre a la red
  if (e.request.mode === 'navigate') { var ruta = u.pathname.replace(/index\.html$/, ''); e.respondWith(pagina(e.request, PAGINAS.indexOf(ruta) >= 0 ? ruta : '/')); return; }
  // Lo demás lleva la versión en la dirección o no cambia: lo guardado vale; si no está, de la red.
  e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request).then(function (x) { return guardar(CAJA, e.request, x); }); }));
});
