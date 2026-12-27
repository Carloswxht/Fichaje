/* Fichaje · piezas comunes de la pantalla. El botón de atrás, la hoja que sube desde abajo y las preguntas son las de Turnos
   (registrado); las pantallas, los formularios y el dibujo son de Fichaje. */
(function (raiz) {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  var I = {
    reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', cal: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>', users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.900M16 3.100a4 4 0 0 1 0 7.800"/>',
    casa: '<path d="M3 12l9-8 9 8M5 10v10h14V10"/>', grafica: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    entrar: '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/>', salir: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    pausa: '<path d="M10 5v14M14 5v14"/>', seguir: '<path d="M7 4.500v15l12-7.500z"/>', sinred: '<path d="M2 8.800a15 15 0 0 1 4.200-2.600M10.700 5.100A15 15 0 0 1 22 8.800M5 12.600a10 10 0 0 1 5.200-2.400M16.900 11.400a10 10 0 0 1 2.100 1.200M8.500 16.400a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>',
    izq: '<path d="M15 18l-6-6 6-6"/>', der: '<path d="M9 18l6-6-6-6"/>', lapiz: '<path d="M12 20h9"/><path d="M16.500 3.500a2.100 2.100 0 0 1 3 3L7 19l-4 1 1-4z"/>', mas: '<path d="M12 5v14M5 12h14"/>',
    bajar: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>', papel: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', check: '<path d="M20 6 9 17l-5-5"/>', movil: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
    ajustes: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/>', imagen: '<rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.100-3.100a2 2 0 0 0-2.800 0L6 21"/>'
  };
  function ic(n, s) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ico'); svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', s || 20); svg.setAttribute('height', s || 20); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = I[n]; return svg;
  }

  // h('div', {clase:'x', onclick: fn, texto:'…'}, hijos…)
  function h(etiqueta, attrs) {
    var e = document.createElement(etiqueta);
    attrs = attrs || {};
    for (var k in attrs) {
      if (attrs[k] == null || attrs[k] === false) continue;
      if (k === 'texto') e.textContent = attrs[k];
      else if (k === 'clase') e.className = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      (Array.isArray(c) ? c : [c]).forEach(function (x) { if (x != null && x !== false) e.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    }
    return e;
  }

  // ---------- fechas (claves AAAA-MM-DD, sin zona: ya vienen en el día de la empresa) ----------
  function partesDe(k) { var d = new Date(k + 'T00:00:00Z'); return { s: DIAS[(d.getUTCDay() + 6) % 7], d: d.getUTCDate(), m: d.getUTCMonth(), a: d.getUTCFullYear() }; }
  function mayus(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function fecha(k) { var p = partesDe(k); return mayus(p.s) + ' ' + p.d + ' de ' + MESES[p.m]; }          // Viernes 26 de diciembre
  function fechaDia(k) { var p = partesDe(k); return mayus(p.s) + ' ' + p.d; }                              // Viernes 26
  function fechaCorta(k) { var p = partesDe(k); return p.d + ' ' + MESES[p.m].slice(0, 3); }               // 26 dic
  function mes(k) { var p = partesDe(k); return mayus(MESES[p.m]) + ' ' + p.a; }
  function iniciales(n) { return raiz.FichajeMarca.iniciales(n || '?'); }

  // ---------- el botón «Atrás» del móvil (el de Turnos, bases v27) ----------
  // Cada cosa que se abre (una pantalla, una hoja, una pregunta) apunta una entrada en el historial; «Atrás» cierra lo último
  // que se abrió. Si se cierra desde la app, su entrada se quita sola.
  var ATRAS = !raiz.FICHAJE_SIN_ATRAS && !!(raiz.history && raiz.history.pushState);
  var pilaAtras = [], atrasN = 0, sobran = 0, ignorar = 0, vaciar = null;
  function atrasAbrir(alVolver) {
    if (!ATRAS) return null;
    var id = ++atrasN;
    pilaAtras.push({ id: id, fn: alVolver });
    try {
      if (sobran > 0) { sobran--; history.replaceState({ fichajeAtras: id }, ''); }
      else history.pushState({ fichajeAtras: id }, '');
    } catch (e) {}
    return id;
  }
  function atrasQuitar(id) {
    if (!ATRAS || id == null) return;
    for (var i = pilaAtras.length - 1; i >= 0; i--) if (pilaAtras[i].id === id) break;
    if (i < 0) return;
    sobran += pilaAtras.length - i; pilaAtras.length = i;
    if (!vaciar) vaciar = setTimeout(function () {
      vaciar = null;
      if (sobran > 0) { var n = sobran; sobran = 0; ignorar++; history.go(-n); }
    }, 0);
  }
  function atrasVaciar() { if (pilaAtras.length) atrasQuitar(pilaAtras[0].id); }
  function atrasHay(id) { for (var i = 0; i < pilaAtras.length; i++) if (pilaAtras[i].id === id) return true; return false; }
  if (ATRAS) raiz.addEventListener('popstate', function (ev) {
    if (ignorar > 0) { ignorar--; return; }
    var e = pilaAtras.pop();
    if (e) { try { e.fn(); } catch (err) { if (raiz.console) console.error(err); } return; }
    // Entradas que quedaron de antes de recargarse la app (se actualizó sola o el móvil la cerró): se saltan solas.
    if (ev && ev.state && ev.state.fichajeAtras) history.back();
  });
  function atrasCuenta() { return pilaAtras.length; }


  // Si la página se recargó con algo abierto, su entrada sigue en el historial: se aprovecha o se quita, sin pasos fantasma (F7).
  if (ATRAS && history.state && history.state.fichajeAtras) {
    sobran = 1; vaciar = setTimeout(function () { vaciar = null; if (sobran > 0) { var n = sobran; sobran = 0; ignorar++; history.go(-n); } }, 1500);
  }

  // ---------- hoja que sube desde abajo ----------
  var velo = document.getElementById('velo');
  var hojaCuerpo = document.getElementById('hoja');
  var hojaAtras = null;
  function abrirHoja(titulo, cuerpo, clase) {
    hojaCuerpo.innerHTML = '';
    velo.className = 'velo' + (clase ? ' ' + clase : '');
    if (titulo) hojaCuerpo.appendChild(typeof titulo === 'string' ? h('h3', { texto: titulo }) : titulo);
    hojaCuerpo.appendChild(cuerpo);
    if (velo.hidden || !atrasHay(hojaAtras)) hojaAtras = atrasAbrir(function () { hojaAtras = null; cerrarHoja(); });
    velo.hidden = false;
    velo.querySelector('.hoja').scrollTop = 0;
  }
  function cerrarHoja() { velo.hidden = true; velo.className = 'velo'; hojaCuerpo.innerHTML = ''; if (hojaAtras != null) { atrasQuitar(hojaAtras); hojaAtras = null; } }
  if (velo) velo.addEventListener('click', function (e) { if (e.target === velo) cerrarHoja(); });

  // Pregunta de la app, encima de todo. o = { titulo, texto, si, no, peligro }. Devuelve una promesa con true o false.
  function preguntar(o) {
    return new Promise(function (listo) {
      var viejo = document.getElementById('preg'); if (viejo) viejo.remove();
      var idA = null;
      var fin = function (r) { capa.remove(); document.removeEventListener('keydown', tecla); if (idA != null) atrasQuitar(idA); idA = null; listo(r); };
      var tecla = function (e) { if (e.key === 'Escape') fin(false); };
      var capa = h('div', { clase: 'velo velo-preg', id: 'preg' },
        h('div', { clase: 'hoja salir-preg preg', role: 'alertdialog', 'aria-modal': 'true' },
          h('div', { clase: 'asa' }),
          h('h3', { texto: o.titulo }),
          o.texto ? h('p', { texto: o.texto }) : null,
          o.aviso ? h('p', { clase: 'preg-aviso', texto: o.aviso }) : null,
          h('button', { type: 'button', clase: 'btn' + (o.peligro ? ' preg-rojo' : ''), id: 'preg-si', onclick: function () { fin(true); } }, o.si || 'Sí'),
          h('button', { type: 'button', clase: 'btn sec', id: 'preg-no', onclick: function () { fin(false); } }, o.no || 'Cancelar')));
      capa.addEventListener('click', function (e) { if (e.target === capa) fin(false); });
      document.addEventListener('keydown', tecla);
      document.body.appendChild(capa);
      idA = atrasAbrir(function () { idA = null; fin(false); });
    });
  }

  function avisar(txt) {
    var a = $('aviso'); a.textContent = txt; a.hidden = false;
    clearTimeout(avisar.t); avisar.t = setTimeout(function () { a.hidden = true; }, 4500);
  }

  // ---------- pantallas ----------
  // ir(nombre, datos): abre una pantalla encima de la de ahora. pestana(nombre): las de la barra de abajo no se acumulan;
  // «Atrás» desde cualquiera de ellas vuelve a la primera, y desde la primera sale de la app.
  var pinta = null, primera = null, actual = null, pila = [], tarea = null, luego = null;
  function empezar(raizP, fn) { primera = raizP; pinta = fn; actual = { p: raizP }; pila = []; }
  function dibujar(y) { tarea = null; $('aviso').hidden = true; recordar(); pinta(actual); raiz.scrollTo(0, y || 0); if (luego) { avisar(luego); luego = null; } }
  function apilar(destino) {
    var e = { vuelve: Object.assign({}, actual, { y: raiz.scrollY || 0 }) };
    function volver() {
      if (tarea && tarea.sucia()) {   // algo a medio escribir: se pregunta antes de perderlo
        var t = tarea; e.id = atrasAbrir(volver);
        preguntar({ titulo: '¿Salir sin guardar?', texto: 'Lo que has escrito se perderá.', si: 'Salir sin guardar', no: 'Seguir escribiendo', peligro: true }).then(function (s) { if (s) { t.descartar(); cerrar(); } });
        return;
      }
      var k = pila.indexOf(e); if (k >= 0) pila.length = k;
      actual = e.vuelve; dibujar(actual.y);
    }
    e.volver = volver; e.id = atrasAbrir(volver); pila.push(e); actual = destino;
  }
  function ir(p, datos) { apilar(Object.assign({ p: p }, datos || {})); dibujar(); }
  function pestana(p) {
    if (actual.p === p && !pila.length) { raiz.scrollTo(0, 0); return; }
    if (pila.length) { atrasQuitar(pila[0].id); actual = pila[0].vuelve; pila = []; }
    if (p !== primera) apilar({ p: p }); else actual = { p: primera };
    dibujar();
  }
  // cerrar(texto): cierra la pantalla de encima desde la app (ya guardada) y, si se da, enseña ese aviso en la de debajo.
  function cerrar(texto) { var e = pila[pila.length - 1]; if (!e) return; luego = texto || null; tarea = null; atrasQuitar(e.id); e.volver(); }
  function atras() { if (pila.length) history.back(); }   // la flecha de arriba: lo mismo que el botón del móvil
  // Datos nuevos: se vuelve a dibujar, salvo con un formulario delante (no se le quita el teclado a nadie).
  function repintar() { if (pinta && !tarea) { var y = raiz.scrollY; pinta(actual); raiz.scrollTo(0, y); } }
  function aRaiz() { atrasVaciar(); pila = []; actual = { p: primera }; tarea = null; recordar(); }
  function ocupado() { return !!(tarea && tarea.sucia()) || (velo && !velo.hidden) || !!$('preg'); }
  // Una vuelta corta (30 min y el mismo día) abre donde estaba; después, en lo de hoy (fallo F11).
  var RECUERDO = raiz.FICHAJE_PANEL ? 'fichaje-donde-' + raiz.FICHAJE_PANEL : 'fichaje-donde';
  function recordar() { try { sessionStorage.setItem(RECUERDO, JSON.stringify({ t: Date.now(), pasos: pila.map(function (e) { return e.vuelve; }).slice(1).concat(pila.length ? [actual] : []) })); } catch (e) { /* nada */ } }
  function reabrir() {
    var r = null; try { r = JSON.parse(sessionStorage.getItem(RECUERDO) || 'null'); } catch (e) { /* nada */ }
    if (!r || Date.now() - r.t > 1800000 || new Date(r.t).toDateString() !== new Date().toDateString()) return;
    (r.pasos || []).forEach(function (x) { apilar(x); });
  }

  // ---------- formularios ----------
  function campo(etiqueta, control, ayuda) { return h('label', { clase: 'campo' }, h('span', { texto: etiqueta }), control, ayuda ? h('small', { texto: ayuda }) : null); }
  function entrada(nombre, valor, tipo, extra) {
    var e = h('input', Object.assign({ name: nombre, type: tipo || 'text', autocomplete: 'off' }, extra || {}));
    if (valor != null) e.value = valor;
    return e;
  }
  // El correo es de texto, no «email»: así el dictado puede meter un espacio o un punto y se limpian (fallo F2).
  function correo(nombre, valor) { return entrada(nombre, valor, 'text', { inputmode: 'email', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', autocomplete: 'username' }); }
  function selector(nombre, opciones, valor) {
    var s = h('select', { name: nombre });
    opciones.forEach(function (o) { var op = h('option', { value: o[0], texto: o[1] }); if (String(o[0]) === String(valor == null ? '' : valor)) op.selected = true; s.appendChild(op); });
    return s;
  }
  // Opciones grandes, una sola. cada: [valor, texto, ayuda]
  function opciones(nombre, etiqueta, cada, valor) {
    return h('fieldset', { clase: 'opciones' }, h('legend', { texto: etiqueta }), cada.map(function (o) {
      var i = h('input', { type: 'radio', name: nombre, value: o[0] }); i.checked = String(o[0]) === String(valor);
      return h('label', {}, i, h('span', {}, h('b', { texto: o[1] }), o[2] ? h('small', { texto: o[2] }) : null));
    }));
  }
  function marcar(nombre, texto, si, ayuda) {
    var i = h('input', { type: 'checkbox', name: nombre }); i.checked = !!si;
    return h('label', { clase: 'marcar' }, i, h('span', {}, h('b', { texto: texto }), ayuda ? h('small', { texto: ayuda }) : null));
  }
  function valores(f) {
    var o = {};
    Array.prototype.forEach.call(f.elements, function (e) {
      if (!e.name || e.type === 'password' || e.type === 'file') return;
      if (e.type === 'radio') { if (e.checked) o[e.name] = e.value; } else if (e.type === 'checkbox') o[e.name] = e.checked; else o[e.name] = e.value.trim();
    });
    return o;
  }
  // op: { campos, boton, guardar(valores, f), borrador: 'nombre', despues: nodos }. Lo que se escribe se guarda en el móvil hasta
  // que se manda o se descarta: si la app se cierra a medias, al volver sigue ahí (fallo F1).
  function formulario(op) {
    var err = h('p', { clase: 'error', role: 'alert', hidden: true }), llave = op.borrador ? 'fichaje-borrador-' + op.borrador : null, forzada = false, inicial;
    var boton = h('button', { type: 'submit', clase: 'btn', texto: op.boton });
    var f = h('form', { novalidate: true }, op.campos, err, boton, op.despues || null);
    var foto = function () { return JSON.stringify(valores(f)); };
    function sucia() { return f.isConnected && (forzada || foto() !== inicial); }
    function soltar() { if (llave) try { localStorage.removeItem(llave); } catch (e) { /* nada */ } }
    f.descartar = function () { soltar(); forzada = false; inicial = foto(); };
    f.tocar = function () { forzada = true; };
    f.fallo = function (t) { err.textContent = t || ''; err.hidden = !t; if (t) err.scrollIntoView({ block: 'center' }); };
    inicial = foto();
    if (llave) {
      var b = null; try { b = JSON.parse(localStorage.getItem(llave) || 'null'); } catch (e) { /* nada */ }
      if (b) Array.prototype.forEach.call(f.elements, function (e) {
        if (!(e.name in b) || e.type === 'password' || e.type === 'file') return;
        if (e.type === 'radio') e.checked = e.value === b[e.name]; else if (e.type === 'checkbox') e.checked = b[e.name]; else e.value = b[e.name];
      });
      var anotar = function () { try { if (foto() !== inicial) localStorage.setItem(llave, foto()); else soltar(); } catch (e) { /* sin sitio */ } };
      f.addEventListener('input', anotar); f.addEventListener('change', anotar);
    }
    f.addEventListener('submit', async function (ev) {
      ev.preventDefault(); if (boton.disabled) return;
      f.fallo(''); boton.disabled = true;
      try { await op.guardar(valores(f), f); } catch (e) { f.fallo(e.claro || raiz.FichajeBase.mensaje(e)); }
      boton.disabled = false;
    });
    if (!op.suelto) tarea = { sucia: sucia, descartar: f.descartar };
    return f;
  }
  function claro(t) { var e = new Error(t); e.claro = t; return e; }

  // ---------- logo: encaja la imagen en un cuadrado blanco de 512 px, sin recortarla ----------
  function prepararLogo(archivo) {
    return new Promise(function (bien, mal) {
      var url = URL.createObjectURL(archivo), img = new Image();
      img.onload = function () {
        try {
          var L = 512, m = 24, cv = document.createElement('canvas'); cv.width = L; cv.height = L;
          var g = cv.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, L, L);
          var e = Math.min((L - 2 * m) / img.naturalWidth, (L - 2 * m) / img.naturalHeight), w = Math.round(img.naturalWidth * e), a = Math.round(img.naturalHeight * e);
          g.imageSmoothingQuality = 'high'; g.drawImage(img, Math.round((L - w) / 2), Math.round((L - a) / 2), w, a);
          cv.toBlob(function (b) { if (b) bien(b); else mal(new Error('ARCHIVO_NO_VALIDO')); }, 'image/png');
        } catch (x) { mal(new Error('ARCHIVO_NO_VALIDO')); }
        URL.revokeObjectURL(url);
      };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('ARCHIVO_NO_VALIDO')); };
      img.src = url;
    });
  }
  // Nombre, color y logo: lo usan el dueño (Ajustes) y la plataforma. marca: la de ahora; negocio: solo en la plataforma.
  var COLORES = [['#0F3D5E', 'Azul marino'], ['#1F4E99', 'Azul'], ['#1E7B4F', 'Verde'], ['#0F6B6B', 'Verde azulado'], ['#8A1C2B', 'Granate'], ['#7A4A1E', 'Marrón'], ['#4B3B8F', 'Morado'], ['#3D4A5C', 'Pizarra'], ['#101828', 'Negro']];
  function aspecto(marca, empresa, negocio) {
    var M = raiz.FichajeMarca, url = marca.logo || null, nuevo = null, vista = null, f = null, color = (M.valido(marca.color) ? marca.color : M.AZUL).toUpperCase();
    var caja = h('div', { clase: 'vista-marca' }), fallo = h('p', { clase: 'error', hidden: true });
    var nombre = entrada('nombre_app', marca.nombre && marca.nombre !== empresa ? marca.nombre : '', 'text', { maxlength: 40, placeholder: empresa });
    var lista = COLORES.some(function (c) { return c[0] === color; }) ? COLORES : COLORES.concat([[color, 'El de ahora']]);
    var colores = h('fieldset', { clase: 'colores' }, h('legend', { texto: 'Color' }), h('div', {}, lista.map(function (c) {
      var i = h('input', { type: 'radio', name: 'color', value: c[0], 'aria-label': c[1] }); i.checked = c[0] === color;
      return h('label', { title: c[1], style: 'background:' + c[0] }, i, ic('check', 22));
    })));
    var archivo = h('input', { type: 'file', accept: 'image/*', id: 'logo-archivo', hidden: true });
    var quitar = h('button', { type: 'button', clase: 'btn sec', texto: 'Quitar el logo', onclick: function () { url = nuevo = vista = null; f.tocar(); ver(); } });
    function ver() {
      var v = f ? valores(f) : { color: color }, m = { nombre: v.nombre_app || (f && v.nombre) || marca.nombre || empresa, color: v.color, logo: vista || url };
      caja.textContent = ''; caja.appendChild(M.avatar(m, 'grande')); caja.appendChild(h('span', {}, h('b', { texto: m.nombre }), h('small', { texto: 'Fichaje, de autonomIA Lab' })));
      quitar.hidden = !(vista || url);
    }
    archivo.addEventListener('change', async function () {
      if (!archivo.files[0]) return; fallo.hidden = true;
      try { nuevo = await prepararLogo(archivo.files[0]); vista = URL.createObjectURL(nuevo); f.tocar(); ver(); }
      catch (e) { fallo.textContent = raiz.FichajeBase.mensaje(e); fallo.hidden = false; }
      archivo.value = '';
    });
    return { campos: [h('p', { clase: 'rotulo', texto: 'Así se ve' }), caja, fallo, archivo,
      h('button', { type: 'button', clase: 'btn sec', texto: 'Elegir el logo', onclick: function () { archivo.click(); } }), quitar, campo('Nombre en la app (opcional)', nombre), colores],
      unir: function (form) { f = form; form.addEventListener('input', ver); ver(); },
      valor: async function () { if (nuevo) { url = await raiz.FichajeBase.subirLogo(nuevo, negocio); nuevo = null; } var v = valores(f); return { nombre: v.nombre_app || null, color: v.color.toLowerCase(), logo: url }; } };
  }

  async function copiar(texto, hecho) {
    try { await navigator.clipboard.writeText(texto); avisar(hecho); } catch (x) { raiz.prompt('Copia el texto:', texto); }
  }
  // Entrega un archivo hecho en el móvil (PDF u hoja de cálculo).
  function bajar(bytes, nombre, tipo) {
    var u = URL.createObjectURL(new Blob([bytes], { type: tipo })), a = h('a', { href: u, download: nombre });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  // ¿Sigue la app con una versión vieja en memoria? Lo mira al volver, al rato de abrir y cada 10 minutos, y se recarga sola,
  // pero nunca con algo a medias (la pieza de Turnos; fallo F4). libre(): si en la app no hay nada a medias.
  function vigilarVersion(libre) {
    var VERSION = document.documentElement.dataset.version;
    function mirar() {
      if (document.hidden || !navigator.onLine) return;
      fetch(location.pathname + '?nv=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
        var m = /data-version="([0-9.]+)"/.exec(t || '');
        if (!m || m[1] === VERSION || ocupado() || !libre()) return;
        try { if (sessionStorage.getItem('fichaje-recargada') === m[1]) return; sessionStorage.setItem('fichaje-recargada', m[1]); } catch (e) { return; }
        location.reload();
      }).catch(function () { /* sin conexión: ya lo mirará */ });
    }
    document.addEventListener('visibilitychange', function () { if (!document.hidden) mirar(); });
    setInterval(mirar, 600000); setTimeout(mirar, 3000);
    return VERSION;
  }

  raiz.FichajeUI = { $: $, h: h, ic: ic, MESES: MESES, DIAS: DIAS, partesDe: partesDe, mayus: mayus, fecha: fecha, fechaDia: fechaDia, fechaCorta: fechaCorta, mes: mes, iniciales: iniciales,
    abrirHoja: abrirHoja, cerrarHoja: cerrarHoja, preguntar: preguntar, avisar: avisar, atrasAbrir: atrasAbrir, atrasQuitar: atrasQuitar, atrasCuenta: atrasCuenta,
    empezar: empezar, ir: ir, pestana: pestana, atras: atras, cerrar: cerrar, repintar: repintar, dibujar: dibujar, aRaiz: aRaiz, reabrir: reabrir, ocupado: ocupado, donde: function () { return actual || {}; },
    campo: campo, entrada: entrada, correo: correo, selector: selector, opciones: opciones, marcar: marcar, valores: valores, formulario: formulario, claro: claro, aspecto: aspecto, COLORES: COLORES, copiar: copiar, bajar: bajar, vigilarVersion: vigilarVersion };
})(this);
