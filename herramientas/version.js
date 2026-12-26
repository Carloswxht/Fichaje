// Pone la versión en todos los sitios a la vez. Uso: node herramientas/version.js 0.1.1 (sin número, comprueba que coinciden).
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const A = ['index.html', 'panel/index.html', 'plataforma/index.html', 'sw.js'], nueva = process.argv[2];
if (nueva && !/^\d+\.\d+\.\d+$/.test(nueva)) { console.error('Versión no válida'); process.exit(1); }
const vistas = new Set();
for (const a of A) {
  let t = fs.readFileSync(path.join(R, a), 'utf8');
  if (nueva) { t = t.replace(/(data-version="|\?v=|var VERSION = ')\d+\.\d+\.\d+/g, '$1' + nueva); fs.writeFileSync(path.join(R, a), t); }
  for (const m of t.matchAll(/(?:data-version="|\?v=|var VERSION = ')(\d+\.\d+\.\d+)/g)) vistas.add(m[1]);
}
// Y que el service worker guarda todo lo que piden las páginas.
const sw = fs.readFileSync(path.join(R, 'sw.js'), 'utf8'), faltan = [];
for (const a of A.slice(0, 3)) for (const m of fs.readFileSync(path.join(R, a), 'utf8').matchAll(/(?:src|href)="\/((?:js|css|icons)\/[^"?]+)/g)) if (!sw.includes(m[1]) || !fs.existsSync(path.join(R, m[1]))) faltan.push(m[1]);
if (vistas.size !== 1 || faltan.length) { console.error('MAL', [...vistas], faltan); process.exit(1); }
console.log('VERSION_OK', [...vistas][0]);
