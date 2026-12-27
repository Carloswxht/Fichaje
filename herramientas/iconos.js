// Genera los iconos de Fichaje (PNG): el reloj del botón de fichar, en blanco sobre el azul de Fichaje. Uso: node herramientas/iconos.js
const { chromium } = require('playwright'), path = require('path');
const svg = (e) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0F3D5E"/><g transform="translate(256 256) scale(${e})" fill="none" stroke="#fff" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"><circle r="138"/><path d="M0-78V0l52 34"/></g></svg>`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  for (const [n, t, e] of [['icono-512', 512, 1.1], ['icono-192', 192, 1.1], ['icono-180', 180, 1.1], ['icono-maskable-512', 512, 0.88]]) {
    await p.setViewportSize({ width: t, height: t }); await p.setContent(`<style>html,body{margin:0}svg{display:block;width:${t}px;height:${t}px}</style>${svg(e)}`);
    await p.screenshot({ path: path.join(__dirname, '..', 'icons', n + '.png') });
  }
  await b.close();
})();
