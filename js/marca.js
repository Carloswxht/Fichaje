/* Fichaje · aspecto de cada empresa (nombre, color y logo), guardado en la base por el dueño.
   Se guarda una copia en el móvil para que al abrir salga ya con su aspecto. */
(function (raiz) {
  'use strict';
  var AZUL = '#0F3D5E';
  var CLAVE = 'fichaje-marca';

  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function luz(hex) {
    return rgb(hex).map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); })
      .reduce(function (s, c, i) { return s + c * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  // Contraste con el blanco (1 a 21). Con menos de 4,5 el texto blanco no se lee bien.
  function contrasteBlanco(hex) { return 1.05 / (luz(hex) + 0.05); }
  function valido(hex) { return /^#[0-9a-fA-F]{6}$/.test(hex || ''); }

  function iniciales(nombre) {
    var p = String(nombre || 'Fichaje').trim().split(/\s+/);
    return ((p[0] || 'F').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase();
  }

  function guardar(marca) { try { localStorage.setItem(CLAVE, JSON.stringify(marca || null)); } catch (e) { /* sin sitio: no pasa nada */ } }
  function guardada() { try { return JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; } }
  function olvidar() { try { localStorage.removeItem(CLAVE); } catch (e) { /* nada */ } }

  // Enlace de cada empresa: ?e=SLUG (https://fichaje.autonomialab.es/?e=timon y /panel/?e=timon).
  // Se lee al abrir la página, antes de que se quite nada de la dirección.
  var SLUG = (function () {
    try { var e = (new URLSearchParams(location.search).get('e') || '').trim().toLowerCase(); return /^[a-z0-9][a-z0-9-]{1,39}$/.test(e) ? e : null; }
    catch (x) { return null; }
  })();
  // Se recuerda el enlace de la empresa en este móvil (para el manifiesto, aunque luego se abra sin él).
  var CLAVE_SLUG = 'fichaje-enlace';
  try { if (SLUG) localStorage.setItem(CLAVE_SLUG, SLUG); } catch (x) { /* nada */ }
  function slugConocido() { if (SLUG) return SLUG; try { var s = localStorage.getItem(CLAVE_SLUG) || ''; return /^[a-z0-9][a-z0-9-]{1,39}$/.test(s) ? s : null; } catch (x) { return null; } }
  function enlace() { return SLUG; }
  // La misma página con el enlace de la empresa (para la vuelta de los correos).
  function conEnlace(ruta) { return ruta + (SLUG ? '?e=' + SLUG : ''); }
  // Imagen pública de la empresa del enlace (nombre, color y logo; sin cuenta). null si no hay enlace o no existe.
  function delEnlace(base) {
    if (!SLUG || !base) return Promise.resolve(null);
    return base.llamar('marca_publica_fichaje', { p_slug: SLUG }).catch(function () { return null; });
  }


  // El acceso directo del móvil lleva el nombre de la empresa (p. ej. «Timón»), no «Fichaje»:
  // título de la página, título para iPhone y un manifiesto hecho al momento con su nombre y su enlace.
  var manifiestoBase = null;
  function instalable(marca) {
    var nombre = marca && String(marca.nombre || '').trim();
    if (!nombre || typeof document === 'undefined') return;
    document.title = nombre;
    var apple = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (!apple) { apple = document.createElement('meta'); apple.name = 'apple-mobile-web-app-title'; document.head.appendChild(apple); }
    apple.content = nombre;
    var link = document.querySelector('link[rel="manifest"]');
    if (!link) return;
    if (!manifiestoBase) manifiestoBase = link.href;
    // El manifiesto lo sirve la base, con una dirección de verdad: así Chrome la instala como app.
    var tb = raiz.FichajeBase, slug = slugConocido();
    var url = (slug && tb) ? tb.url + '/rest/v1/rpc/manifiesto_fichaje?p_slug=' + encodeURIComponent(slug) + (raiz.FICHAJE_PANEL ? '&p_panel=1' : '') + '&apikey=' + encodeURIComponent(tb.clave) : manifiestoBase;
    if (link.href !== url) link.href = url;
    var ap = document.querySelector('link[rel="apple-touch-icon"]');
    if (ap && marca.logo && /^https:\/\//.test(marca.logo)) ap.href = marca.logo;
  }

  // Cuadro con el logo o las iniciales, en el color de la empresa. Con crossOrigin para que se guarde y se vea sin conexión.
  function avatar(marca, clase) {
    var a = document.createElement('span'); a.className = 'avatar ' + (clase || ''); a.setAttribute('aria-hidden', 'true');
    marca = marca || {};
    var color = valido(marca.color) ? marca.color : AZUL;
    a.style.background = color; a.style.color = contrasteBlanco(color) >= 4.5 ? '#fff' : '#101828';
    var letra = iniciales(marca.nombre);
    if (/^(https:\/\/|blob:)/.test(marca.logo || '')) {
      var img = document.createElement('img'); img.alt = ''; img.crossOrigin = 'anonymous'; img.referrerPolicy = 'no-referrer'; img.src = marca.logo;
      img.onerror = function () { a.textContent = letra; a.classList.remove('con-logo'); };
      a.classList.add('con-logo'); a.appendChild(img);
    } else a.textContent = letra;
    return a;
  }

  raiz.FichajeMarca = { AZUL: AZUL, guardar: guardar, guardada: guardada, olvidar: olvidar, contrasteBlanco: contrasteBlanco, valido: valido, iniciales: iniciales,
    enlace: enlace, slugConocido: slugConocido, conEnlace: conEnlace, delEnlace: delEnlace, instalable: instalable, avatar: avatar };
})(this);
