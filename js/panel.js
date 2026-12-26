/* Fichaje · el panel del dueño y del encargado: Hoy, Equipo, Informes y Ajustes. Abre sin red con lo último guardado;
   aprobar o rechazar una corrección funciona sin red y se envía después. */
(function (raiz) {
  'use strict';
  var U = raiz.FichajeUI, B = raiz.FichajeBase, M = raiz.FichajeMarca, J = raiz.FichajeJornada, C = raiz.FichajeCola, R = raiz.FichajeRegistro, E = raiz.FichajeEntrar, h = U.h, $ = U.$;
  var VERSION = document.documentElement.dataset.version, MARGEN = 5 * 60000;
  var yo = null, datos = null, ajuste = 0, sinRed = false, caducada = false, meses = {}, vista = $('vista');
  function leer(k) { try { return JSON.parse(localStorage.getItem('fichaje-' + k) || 'null'); } catch (e) { return null; } }
  function guardar(k, v) { try { localStorage.setItem('fichaje-' + k, JSON.stringify(v)); } catch (e) { /* sin sitio */ } }
  function ahora() { return Date.now() + ajuste; }
  function zona() { return yo.empresa.zona; }
  function hoy() { return J.dia(ahora(), zona()); }
  function app() { return location.origin + '/' + (yo.empresa.slug ? '?e=' + yo.empresa.slug : ''); }
  function mando() { return yo && yo.activo && (yo.rol === 'dueno' || yo.rol === 'encargado'); }

  function ponerYo(v) {
    yo = v; guardar('yo', v); M.guardar(v.marca); M.instalable({ nombre: v.marca.nombre + ' · Panel', logo: v.marca.logo });
    if (v.empresa.slug) try { localStorage.setItem('fichaje-enlace', v.empresa.slug); } catch (e) { /* nada */ }
    datos = leer('panel-' + v.id); if (datos) ajuste = datos.ajuste || 0; meses = {};
    C.de(v.id, function (resp, x) { if (x && datos && x.k === 'resolver') { datos.pendientes = datos.pendientes.filter(function (c) { return c.id !== resp.id; }); datos.correcciones = datos.correcciones.filter(function (c) { return c.id !== resp.id; }).concat([resp]); meses = {}; } if (x && x.k === 'corregir') meses = {}; refrescar(); if (x) alDia(); }, function () { caducada = true; refrescar(); });
  }
  // Con el informe delante no se vuelve a dibujar: se perderían las fechas elegidas.
  function refrescar() { if (U.donde().p === 'informes' && $('informe-pdf')) return; U.repintar(); }
  var poniendo = null, otra = false;
  function alDia() {
    if (!yo) return Promise.resolve(); if (poniendo) { otra = true; return poniendo; }
    poniendo = (async function () {
      var id = yo.id;
      try {
        await C.mandar();
        var v = await B.llamar('yo_fichaje'); if (!yo || yo.id !== id) return;
        if (!v || v.otra_cuenta) { await fuera(E.SIN_ACCESO); return; }
        yo = v; guardar('yo', v); M.guardar(v.marca);
        if (!mando()) { U.aRaiz(); U.dibujar(); return; }
        var d = await B.llamar('panel_fichaje'); if (!yo || yo.id !== id) return;
        var dif = Date.parse(d.ahora) - Date.now(); ajuste = Math.abs(dif) > 30000 ? dif : 0; d.t = Date.now(); d.ajuste = ajuste;
        datos = d; guardar('panel-' + id, d); sinRed = false; caducada = false;
      } catch (e) { if (e.message === 'SESION_CADUCADA') caducada = true; else if (B.sinRed(e)) sinRed = true; else if (raiz.console) console.error(e); }
    })().finally(function () { poniendo = null; refrescar(); if (otra) { otra = false; alDia(); } });
    return poniendo;
  }
  function pendientes() { var ya = {}; C.pendientes().forEach(function (x) { if (x.k === 'resolver') ya[x.p.p_id] = 1; }); return (datos.pendientes || []).filter(function (c) { return !ya[c.id]; }); }
  function persona(id) { return (datos.personas || []).filter(function (p) { return p.id === id; })[0]; }

  // ---------- cómo está cada uno ahora ----------
  function situacion(p) {
    var z = zona(), t = ahora(), d = hoy(), es = J.efectivos(datos).filter(function (e) { return e.u === p.id; }), js = J.jornadas(es, z, t), j = js[js.length - 1], tr = J.turno(p.horario, d, z), lugar = p.lugar ? ' · ' + p.lugar : '';
    var de = function (ms) { return J.hora(ms, z) + (J.dia(ms, z) !== d ? ' de ayer' : ''); };
    var hizo = js.some(function (x) { return x.dia === d || (x.salida && J.dia(x.salida, z) === d) || (x.abierta && !x.larga); });
    if (j && j.abierta && j.larga) return { k: 'revisar', orden: 1, clase: 'rojo', txt: 'Sin salida', sub: 'Entrada ' + de(j.entrada) + ', falta la salida', toca: tr.length > 0 };
    if (j && j.enPausa) return { k: 'pausa', orden: 2, clase: 'ambar', txt: 'Pausa', sub: 'En pausa desde ' + de(j.pausaDesde), toca: true };
    if (j && j.abierta) return { k: 'trabajando', orden: 2, clase: 'verde', txt: 'Trabajando', sub: 'Entrada ' + de(j.entrada) + lugar, toca: true };
    // El último tramo de hoy que ya ha empezado: ¿hay una entrada que le corresponda?
    var i = tr.length - 1; while (i >= 0 && tr[i][0] + MARGEN > t) i--;
    if (i >= 0) {
      var desde = i ? (tr[i - 1][1] + tr[i][0]) / 2 : tr[i][0] - 3 * J.HORA;
      if (!es.some(function (e) { return J.cuenta(e) && e.tipo === 'entrada' && e.hora >= desde; })) return { k: 'falta', orden: 0, clase: 'rojo', txt: 'Sin fichar', sub: 'Turno ' + J.hora(tr[i][0], z) + ' · sin entrada', toca: true };
    }
    if (hizo && j && j.salida) { var sigue = tr.filter(function (x) { return x[0] > t; })[0]; return { k: 'fuera', orden: 4, clase: 'gris', txt: sigue ? 'Fuera' : 'Terminado', sub: 'Salida ' + de(j.salida) + (sigue ? ' · vuelve a las ' + J.hora(sigue[0], z) : lugar), toca: true }; }
    var va = tr.filter(function (x) { return x[0] + MARGEN > t; })[0];
    return va ? { k: 'luego', orden: 3, clase: 'gris', txt: 'Aún no', sub: 'Entra a las ' + J.hora(va[0], z) + lugar, toca: true } : { k: 'libre', orden: 5, clase: 'gris', txt: 'Sin turno', sub: p.lugar || 'Hoy no ha fichado', toca: false };
  }

  // ---------- trozos ----------
  function banda() {
    var n = C.pendientes().length, t = n ? (n === 1 ? ' 1 cambio se enviará solo' : ' ' + n + ' cambios se enviarán solos') + ' al volver la red.' : '';
    if (caducada) return h('div', { clase: 'banda', role: 'status' }, U.ic('sinred', 18), h('span', {}, h('b', { texto: 'Tu sesión ha caducado. ' }), 'Ves lo último guardado. ', h('button', { type: 'button', clase: 'enlace', texto: 'Entrar', onclick: function () { var y = yo; yo = null; U.aRaiz(); E.pantalla({ marca: function () { return Promise.resolve(y.marca); }, dentro: dentro, volver: function () { ponerYo(y); arrancar(); } }); } })));
    if (!sinRed && navigator.onLine !== false) return null;
    return h('div', { clase: 'banda', role: 'status' }, U.ic('sinred', 18), h('span', {}, h('b', { texto: 'Sin conexión' + (datos ? ' · datos ' + R.cuando(datos.t, zona()) : '') + '.' }), t));
  }
  function cab(titulo) { return h('header', { clase: 'cab-panel' }, h('span', {}, h('small', { texto: yo.marca.nombre + ' · Panel' }), h('h1', { texto: titulo })), M.avatar(yo.marca)); }
  function filaPersona(p, s) { return h('button', { type: 'button', clase: 'fila', 'data-u': p.id, 'data-k': s ? s.k : null, onclick: function () { U.ir('persona', { u: p.id }); } }, h('span', { clase: 'persona', 'aria-hidden': 'true', texto: U.iniciales(p.nombre) }), h('span', { clase: 'fila-izq' }, h('b', { texto: p.nombre }), h('small', { texto: s ? s.sub : [{ dueno: 'Dueño', encargado: 'Encargado', trabajador: '' }[p.rol], p.lugar].filter(Boolean).join(' · ') || p.email })), s ? R.pildora(s.clase, s.txt) : U.ic('der', 18)); }
  function cuerpo() { return h('main', { clase: 'cuerpo' }, Array.prototype.concat.apply([], arguments)); }
  function sinDatos() { return h('p', { clase: 'vacio', texto: sinRed || caducada ? 'Aún no hay nada guardado en este móvil. Se verá cuando haya conexión.' : 'Cargando…' }); }

  // ---------- Hoy ----------
  function pHoy() {
    vista.append(cab('Hoy, ' + U.fechaCorta(hoy()))); if (!datos) { vista.append(cuerpo(sinDatos())); return; }
    var l = datos.personas.filter(function (p) { return p.activo && p.ficha; }).map(function (p) { return { p: p, s: situacion(p) }; }).sort(function (a, b) { return a.s.orden - b.s.orden || a.p.nombre.localeCompare(b.p.nombre, 'es'); });
    var son = function (k) { return l.filter(function (x) { return x.s.k === k; }).length; }, toca = l.filter(function (x) { return x.s.toca; }).length, pen = pendientes(), dentroN = son('trabajando') + son('pausa');
    var dato = function (t, n, mas, clase, fn) { return h(fn ? 'button' : 'div', { type: fn ? 'button' : null, clase: 'dato', onclick: fn }, h('span', { texto: t }), h('b', { clase: 'num ' + (clase || '') }, String(n), mas ? h('small', { texto: ' / ' + mas }) : null)); };
    var rech = C.rechazados();
    vista.append(cuerpo(
      h('div', { clase: 'datos' }, dato('Trabajando', dentroN, toca || l.length), dato('Sin fichar', son('falta'), null, son('falta') ? 'rojo' : ''), dato('Correcciones', pen.length, null, '', function () { U.ir('correcciones'); })),
      rech.length ? h('section', { clase: 'tarjeta lista' }, h('h2', { texto: 'No se ha podido guardar' }), rech.map(function (x) { return h('div', { clase: 'evento' }, h('b', { texto: 'Una corrección' }), h('small', { texto: B.mensaje({ message: x.error }) }), h('button', { type: 'button', clase: 'enlace', texto: 'Entendido', onclick: function () { C.quitarRechazado(x.id); } })); })) : null,
      pen.length ? h('button', { type: 'button', clase: 'aviso-ambar', id: 'ver-correcciones', onclick: function () { U.ir('correcciones'); } }, h('span', {}, h('b', { texto: pen.length === 1 ? '1 corrección' : pen.length + ' correcciones' }), pen.length === 1 ? ' espera tu revisión' : ' esperan tu revisión'), U.ic('der', 20)) : null,
      l.length ? h('section', { clase: 'tarjeta lista', id: 'equipo-hoy' }, h('h2', { texto: 'Equipo' }), l.map(function (x) { return filaPersona(x.p, x.s); }))
        : h('section', { clase: 'tarjeta empieza' }, h('b', { texto: 'Empieza por tu equipo' }), h('p', { texto: 'Da de alta a cada persona con su nombre y su correo. Entrará con Google o con su contraseña.' }), h('button', { type: 'button', clase: 'btn', texto: 'Añadir una persona', onclick: function () { U.ir('alta'); } })),
      h('button', { type: 'button', clase: 'btn', id: 'al-informe', onclick: function () { U.pestana('informes'); } }, U.ic('papel', 18), 'Informe para la Inspección'),
      E.tarjetaInstalar(function () { U.repintar(); })));
  }

  // ---------- correcciones ----------
  function pCorrecciones() {
    var z = zona(), l = pendientes(), c = { zona: z };
    vista.append(R.cabecera('Correcciones', l.length ? (l.length === 1 ? '1 sin revisar' : l.length + ' sin revisar') : null), cuerpo(l.length ? l.map(function (k) {
      var p = persona(k.u) || { nombre: '—' }, an = k.antes, dia = J.dia(Date.parse(an ? an.hora : k.hora), z), tipo = J.TIPOS[k.tipo || (an && an.tipo)];
      var cambio = k.clase === 'hora' ? [J.hora(Date.parse(an.hora), z), R.horaDe(Date.parse(k.hora), c, dia)] : k.clase === 'anadir' ? ['Sin fichar', J.hora(Date.parse(k.hora), z)] : [J.hora(Date.parse(an.hora), z), 'No cuenta'];
      return h('section', { clase: 'tarjeta correccion', 'data-id': k.id }, h('div', { clase: 'evento-1' }, h('b', { texto: p.nombre }), h('small', { texto: U.fecha(dia) })),
        h('p', { clase: 'cambio' }, h('span', { texto: tipo }), h('span', { clase: 'num viejo', texto: cambio[0] }), h('span', { 'aria-hidden': 'true', texto: '→' }), h('b', { clase: 'num', texto: cambio[1] })),
        h('p', { texto: k.motivo + (k.comentario ? ': «' + k.comentario + '»' : '') }), h('small', { texto: 'La pidió ' + k.pedida_por + ' el ' + U.fechaCorta(J.dia(Date.parse(k.pedida_at), z)) + ' a las ' + J.hora(Date.parse(k.pedida_at), z) + '.' }),
        k.puedo ? h('div', { clase: 'dos' }, h('button', { type: 'button', clase: 'btn sec', texto: 'Rechazar', onclick: function () { rechazar(k); } }), h('button', { type: 'button', clase: 'btn', texto: 'Aprobar', onclick: function () { resolver(k, true, null); } })) : h('p', { clase: 'nota', texto: 'La tiene que revisar otra persona: nadie aprueba lo suyo.' }));
    }) : h('p', { clase: 'vacio', texto: 'No hay correcciones esperando.' })));
  }
  function rechazar(k) {
    var f = U.formulario({ suelto: true, boton: 'Rechazar', campos: [U.campo('Por qué (lo verá quien la pidió)', h('textarea', { name: 'respuesta', rows: 3, maxlength: 300 }))], guardar: function (v) {
      if (!v.respuesta) throw U.claro('Escribe el motivo.'); U.cerrarHoja(); return resolver(k, false, v.respuesta);
    } });
    U.abrirHoja('Rechazar la corrección', f);
  }
  async function resolver(k, si, respuesta) {
    try { var r = await C.apuntar('resolver', { p_id: k.id, p_aprobar: si, p_respuesta: respuesta }); U.avisar(r.espera ? 'Guardado en el móvil. Se enviará solo al volver la red.' : si ? 'Corrección aprobada.' : 'Corrección rechazada.'); }
    catch (e) { await U.preguntar({ titulo: 'No se ha guardado', texto: B.mensaje(e), si: 'Entendido', no: 'Cerrar' }); alDia(); }
  }

  // ---------- Equipo ----------
  function pEquipo() {
    vista.append(cab('Equipo')); if (!datos) { vista.append(cuerpo(sinDatos())); return; }
    var act = datos.personas.filter(function (p) { return p.activo; }), baja = datos.personas.filter(function (p) { return !p.activo; });
    vista.append(cuerpo(h('button', { type: 'button', clase: 'btn', id: 'alta', onclick: function () { U.ir('alta'); } }, U.ic('mas', 18), 'Añadir una persona'),
      h('section', { clase: 'tarjeta lista' }, act.map(function (p) { return filaPersona(p); })), baja.length ? h('section', { clase: 'tarjeta lista' }, h('h2', { texto: 'De baja' }), baja.map(function (p) { return filaPersona(p); })) : null));
  }
  // El horario: qué días y a qué hora. Con «partido», dos tramos.
  function camposHorario(hor) {
    hor = hor || {};
    var filas = U.DIAS.map(function (n, i) {
      var k = i + 1, t = hor[k], si = U.marcar('d' + k, U.mayus(n), !!t), par = U.marcar('p' + k, 'Partido', !!(t && t[2]));
      var hora = function (x, v, l) { return U.entrada(x + k, v || '', 'time', { 'aria-label': n + ', ' + l }); }, uno = h('span', { clase: 'tramo' }, hora('a', t && t[0] || '09:00', 'entrada'), '–', hora('b', t && t[1] || '17:00', 'salida')), dos = h('span', { clase: 'tramo' }, hora('x', t && t[2] || '17:00', 'segunda entrada'), '–', hora('y', t && t[3] || '20:00', 'segunda salida'));
      var f = h('div', { clase: 'dia-horario' }, si, h('div', { clase: 'tramos' }, uno, dos, par));
      f.ver = function () { var s = si.firstChild.checked; f.lastChild.hidden = !s; dos.hidden = !par.firstChild.checked; }; f.ver(); f.addEventListener('change', f.ver); return f;
    });
    var caja = h('fieldset', { clase: 'horario' }, h('legend', { texto: 'Horario de cada semana (opcional)' }), h('small', { texto: 'Sirve para saber quién no ha fichado y cuánto lleva cada uno.' }), filas,
      h('button', { type: 'button', clase: 'enlace', texto: 'Poner el lunes también de martes a viernes', onclick: function () {
        var q = function (n) { return caja.querySelector('[name=' + n + ']'); };
        [2, 3, 4, 5].forEach(function (k) { ['d', 'p'].forEach(function (x) { q(x + k).checked = q(x + 1).checked; }); ['a', 'b', 'x', 'y'].forEach(function (x) { q(x + k).value = q(x + 1).value; }); });
        filas.forEach(function (f) { f.ver(); }); caja.dispatchEvent(new Event('input', { bubbles: true }));
      } }));
    caja.ver = function () { filas.forEach(function (f) { f.ver(); }); };
    return caja;
  }
  function horarioDe(v) {
    var o = {};
    for (var k = 1; k <= 7; k++) if (v['d' + k]) {
      var t = [v['a' + k], v['b' + k]].concat(v['p' + k] ? [v['x' + k], v['y' + k]] : []), n = U.DIAS[k - 1];
      if (t.some(function (x) { return !x; })) throw U.claro('Faltan horas del ' + n + '.');
      if (t.length === 2 ? t[0] === t[1] : !(t[0] < t[1] && t[1] < t[2] && t[2] !== t[3])) throw U.claro('Revisa las horas del ' + n + '.');
      o[k] = t;
    }
    return o;
  }
  function campoRol(p) { return yo.rol === 'dueno' ? U.opciones('rol', 'Qué puede hacer', [['trabajador', 'Trabajador', 'Ficha y ve lo suyo.'], ['encargado', 'Encargado', 'Además, ve el panel, aprueba correcciones y da de alta a trabajadores.']], p.rol || 'trabajador') : null; }
  function pAlta() {
    var hor = camposHorario({}), f = U.formulario({ boton: 'Dar de alta', borrador: 'alta', campos: [U.campo('Nombre y apellidos', U.entrada('nombre', '', 'text', { maxlength: 60, autocapitalize: 'words' })),
      U.campo('Correo', U.correo('email'), 'Si es de Gmail, entrará con un toque con «Acceder con Google».'), U.campo('Lugar de trabajo (opcional)', U.entrada('lugar', '', 'text', { maxlength: 80 })), campoRol({}), hor],
      guardar: async function (v, f) {
        if (!v.nombre) throw U.claro('Escribe su nombre.'); if (!B.limpiarCorreo(v.email)) throw U.claro('Escribe su correo.');
        var p = await B.llamar('guardar_persona_fichaje', { p: { nombre: v.nombre, email: B.limpiarCorreo(v.email), lugar: v.lugar, rol: v.rol || 'trabajador', ficha: true, horario: horarioDe(v) } });
        if (datos) datos.personas.push(p); f.descartar(); U.cerrar(); await alDia(); invitar(p);
      } });
    hor.ver(); vista.append(R.cabecera('Añadir una persona'), cuerpo(f));
  }
  function invitar(p) {
    var texto = 'Hola, ' + p.nombre.split(' ')[0] + '. Ya puedes fichar en ' + yo.marca.nombre + '. Abre este enlace en tu móvil: ' + app() + ' y entra con tu correo ' + p.email + '. Si es de Gmail, toca «Acceder con Google». Si no, toca «Otro método de ingreso» y después «He olvidado mi contraseña» para poner la tuya.';
    U.abrirHoja(p.nombre + ' ya tiene acceso', h('div', {}, h('p', { clase: 'nota', texto: 'Mándale el enlace para que entre desde su móvil.' }), h('blockquote', { texto: texto }),
      navigator.share ? h('button', { type: 'button', clase: 'btn', texto: 'Enviar el enlace', onclick: function () { navigator.share({ text: texto }).catch(function () { /* lo ha cerrado */ }); } }) : null,
      h('button', { type: 'button', clase: 'btn sec', texto: 'Copiar el mensaje', onclick: function () { U.copiar(texto, 'Mensaje copiado.'); } }), h('button', { type: 'button', clase: 'btn sec', texto: 'Mandarle el correo para su contraseña', onclick: function () { claveDe(p); } })));
  }
  async function claveDe(p) { try { await B.correoClave(p.email, app()); U.avisar('Correo enviado a ' + p.email + '.'); } catch (e) { U.avisar(B.mensaje(e)); } }
  function puedoCon(p) { return p.rol === 'trabajador' || (yo.rol === 'dueno' && p.rol === 'encargado') || p.id === yo.id && yo.rol === 'dueno'; }

  // ---------- una persona ----------
  function mesDe(p, d) { return meses[p + d.slice(0, 7)]; }
  function pPersona(o) {
    var p = datos && persona(o.u); if (!p) { vista.append(R.cabecera('Persona'), cuerpo(sinDatos())); return; }
    var d = o.mes || hoy(), r = R.rango('mes', d), m = mesDe(p.id, d), c = ctx(p, r), cont = cuerpo();
    cont.append(h('section', { clase: 'tarjeta quien' }, h('span', { clase: 'persona', 'aria-hidden': 'true', texto: U.iniciales(p.nombre) }), h('span', {}, h('b', { texto: p.nombre }), h('small', { texto: p.email }), h('small', { texto: [{ dueno: 'Dueño', encargado: 'Encargado', trabajador: 'Trabajador' }[p.rol], p.lugar, p.activo ? null : 'De baja'].filter(Boolean).join(' · ') }))));
    if (puedoCon(p)) cont.append(h('div', { clase: 'dos' }, h('button', { type: 'button', clase: 'btn sec', id: 'editar', onclick: function () { U.ir('editar', { u: p.id }); } }, U.ic('lapiz', 18), 'Datos y horario'), p.activo ? h('button', { type: 'button', clase: 'btn sec', texto: 'Enviar acceso', onclick: function () { invitar(p); } }) : null));
    var ir = function (n) { return function () { o.mes = n < 0 ? J.sumar(r[0], -1) : J.sumar(r[1], 1); U.dibujar(); }; }, l = m ? R.lista('mes', r, c, function (x) { U.ir('dia', { u: p.id, dia: x, mes: d }); }) : null;
    cont.append(h('div', { clase: 'periodo' }, h('button', { type: 'button', clase: 'flecha', 'aria-label': 'Mes anterior', onclick: ir(-1) }, U.ic('izq', 20)), h('span', {}, h('b', { texto: R.titulo('mes', r) }), h('small', { texto: l ? 'Total ' + J.duracion(l.total) : '' })), h('button', { type: 'button', clase: 'flecha', 'aria-label': 'Mes siguiente', disabled: r[1] >= hoy(), onclick: ir(1) }, U.ic('der', 20))));
    if (l) cont.append(l.nodo, h('button', { type: 'button', clase: 'btn sec', onclick: function () { U.ir('anadir', { u: p.id, mes: d }); } }, U.ic('mas', 18), 'Añadir un fichaje olvidado'));
    else {
      var nota = h('p', { clase: 'nota', texto: 'Buscando sus fichajes…' }); cont.append(nota);
      B.llamar('informe_fichaje', { p_desde: r[0], p_hasta: r[1], p_usuario: p.id }).then(function (x) { meses[p.id + d.slice(0, 7)] = x; if (U.donde().u === p.id) U.repintar(); }, function (e) { nota.textContent = B.sinRed(e) ? 'Sin conexión. Los fichajes de cada persona se ven cuando hay red.' : B.mensaje(e); });
    }
    vista.append(R.cabecera(p.nombre), cont);
  }
  function ctx(p, r) { return { u: p.id, zona: zona(), ahora: ahora, horario: p.horario, mio: false, puedeCorregir: true, registro: function () { return R.juntar([mesDe(p.id, r[0])], C.pendientes(), yo); } }; }
  function deMes(o, fn) { var p = datos && persona(o.u), r = R.rango('mes', o.mes || hoy()); if (!p || !mesDe(p.id, r[0])) return h('p', { clase: 'vacio', texto: 'Vuelve atrás y abre otra vez a esa persona.' }); return fn(p, ctx(p, r)); }
  function pDia(o) { vista.append(R.cabecera(U.fecha(o.dia), (persona(o.u) || {}).nombre), cuerpo(deMes(o, function (p, c) { return R.detalle(o.dia, c, function (id) { U.ir('corregir', { u: o.u, mes: o.mes, id: id }); }); }))); }
  function pEditar(o) {
    var p = persona(o.u); if (!p) return pEquipo();
    var suyo = p.rol === 'dueno', hor = camposHorario(p.horario), f = U.formulario({ boton: 'Guardar', borrador: 'editar-' + p.id, campos: [U.campo('Nombre y apellidos', U.entrada('nombre', p.nombre, 'text', { maxlength: 60 })), U.campo('Lugar de trabajo (opcional)', U.entrada('lugar', p.lugar || '', 'text', { maxlength: 80 })),
      suyo ? null : campoRol(p), U.marcar('ficha', 'Tiene que fichar', p.ficha, 'Sin marcar, no ficha ni sale en «Hoy».'), hor],
      guardar: async function (v, f) {
        if (!v.nombre) throw U.claro('Escribe el nombre.');
        var q = { id: p.id, nombre: v.nombre, lugar: v.lugar, ficha: v.ficha, horario: horarioDe(v) }; if (v.rol) q.rol = v.rol;
        var n = await B.llamar('guardar_persona_fichaje', { p: q }); cambiar(n); f.descartar(); U.cerrar('Guardado.'); alDia();
      } });
    hor.ver();
    vista.append(R.cabecera('Datos y horario', p.nombre), cuerpo(f, suyo ? null : h('button', { type: 'button', clase: 'btn ' + (p.activo ? 'rojo' : 'sec'), id: 'baja', texto: p.activo ? 'Dar de baja' : 'Volver a dar de alta', onclick: async function () {
      if (!await U.preguntar(p.activo ? { titulo: '¿Dar de baja a ' + p.nombre + '?', texto: 'Dejará de poder fichar. Sus fichajes no se borran: siguen en el informe y puede verlos y descargarlos.', si: 'Dar de baja', peligro: true } : { titulo: '¿Volver a dar de alta a ' + p.nombre + '?', texto: 'Podrá fichar otra vez con el mismo correo.', si: 'Dar de alta' })) return;
      try { cambiar(await B.llamar('guardar_persona_fichaje', { p: { id: p.id, activo: !p.activo } })); f.descartar(); U.cerrar(p.activo ? 'Dada de baja.' : 'Dada de alta.'); alDia(); } catch (e) { U.avisar(B.mensaje(e)); }
    } })));
  }
  function cambiar(n) { datos.personas = datos.personas.map(function (x) { return x.id === n.id ? n : x; }); }

  // ---------- Informes ----------
  function pInformes() {
    vista.append(cab('Informes')); if (!datos) { vista.append(cuerpo(sinDatos())); return; }
    var d = hoy(), ini = d.slice(0, 8) + '01', ant = J.sumar(ini, -1), estado = h('p', { clase: 'nota', role: 'status', hidden: true });
    var de = U.entrada('desde', ant.slice(0, 8) + '01', 'date', { max: d }), a = U.entrada('hasta', ant, 'date', { max: d }), quien = U.selector('quien', [['', 'Todo el equipo']].concat(datos.personas.map(function (p) { return [p.id, p.nombre + (p.activo ? '' : ' (de baja)')]; })), '');
    var atajo = function (t, x, y) { return h('button', { type: 'button', clase: 'btn sec', texto: t, onclick: function () { de.value = x; a.value = y; } }); }, bs = [];
    async function hacer(que) {
      estado.className = 'nota'; estado.hidden = false; bs.forEach(function (b) { b.disabled = true; });
      try {
        if (!de.value || !a.value || a.value < de.value) throw U.claro('Revisa las fechas.');
        if (de.value < J.sumar(a.value, -1466)) throw U.claro('Como mucho, 4 años cada vez.');
        var partes = [], x = de.value, u = quien.value ? Number(quien.value) : null;
        while (x <= a.value) { var fin = J.finDeMes(x); if (fin > a.value) fin = a.value; estado.textContent = 'Reuniendo ' + U.mes(x).toLowerCase() + '…'; partes.push(await B.llamar('informe_fichaje', { p_desde: x, p_hasta: fin, p_usuario: u })); x = J.sumar(fin, 1); }
        estado.textContent = 'Preparando el archivo…';
        var reg = R.juntar(partes, [], yo), con = {}; reg.fichajes.forEach(function (f) { con[f.u] = 1; }); reg.correcciones.forEach(function (f) { con[f.u] = 1; });
        var ps = datos.personas.filter(function (p) { return u ? p.id === u : con[p.id] || (p.activo && p.ficha); }).sort(function (m, n) { return m.nombre.localeCompare(n.nombre, 'es'); }).map(function (p) { return { id: p.id, nombre: p.nombre, email: p.email, baja: !p.activo }; });
        var inf = { empresa: yo.empresa, marca: yo.marca, zona: zona(), desde: de.value, hasta: a.value, ahora: ahora(), titulo: 'Registro de jornada', personas: ps, registro: reg };
        if (que === 'pdf') await raiz.FichajeInforme.bajarPDF(inf); else raiz.FichajeInforme.bajarExcel(inf);
        estado.textContent = 'Hecho. Está en las descargas de tu móvil.';
      } catch (e) { if (!e.claro && raiz.console && !B.sinRed(e)) console.error(e); estado.className = 'error'; estado.textContent = e.claro || (B.sinRed(e) ? 'Para hacer el informe hace falta conexión.' : B.mensaje(e)); }
      bs.forEach(function (b) { b.disabled = false; });
    }
    bs = [h('button', { type: 'button', clase: 'btn', id: 'informe-pdf', onclick: function () { hacer('pdf'); } }, U.ic('papel', 18), 'Descargar PDF'), h('button', { type: 'button', clase: 'btn sec', id: 'informe-excel', onclick: function () { hacer('xlsx'); } }, U.ic('bajar', 18), 'Hoja de cálculo')];
    vista.append(cuerpo(h('section', { clase: 'tarjeta apilada' }, h('h2', { clase: 'grande', texto: 'Informe para la Inspección' }), h('p', { clase: 'nota', texto: 'Cada día de cada persona, con la entrada, la salida, las pausas y el total. Lo corregido sale con su hora original, el motivo y quién lo aprobó.' }),
      h('div', { clase: 'dos' }, atajo('Este mes', ini, d), atajo('Mes pasado', ant.slice(0, 8) + '01', ant)), h('div', { clase: 'dos' }, U.campo('Desde', de), U.campo('Hasta', a)), U.campo('Quién', quien), bs, estado),
      !yo.empresa.nif || !yo.empresa.titular ? h('p', { clase: 'nota', texto: 'El informe saldrá sin ' + [!yo.empresa.titular ? 'la razón social' : null, !yo.empresa.nif ? 'el NIF' : null].filter(Boolean).join(' ni ') + ' de la empresa. Pídele a autonomIA Lab que lo añada.' }) : null));
  }

  // ---------- Ajustes ----------
  function pAjustes() {
    var dueno = yo.rol === 'dueno', op = function (ic, t, fn, id) { return h('button', { type: 'button', clase: 'fila opcion', id: id, onclick: fn }, U.ic(ic, 20), h('span', { texto: t }), U.ic('der', 18)); }, o = yo.opciones, nota = function (t, si, q) { return h('div', { clase: 'fila' }, h('span', { clase: 'fila-izq' }, h('b', { texto: t }), h('small', { texto: q })), R.pildora(si ? 'verde' : 'gris', si ? 'Encendida' : 'Apagada')); };
    vista.append(cab('Ajustes'), cuerpo(
      h('section', { clase: 'tarjeta quien' }, h('span', { clase: 'persona', 'aria-hidden': 'true', texto: U.iniciales(yo.nombre) }), h('span', {}, h('b', { texto: yo.nombre }), h('small', { texto: yo.email }), h('small', { texto: { dueno: 'Dueño', encargado: 'Encargado' }[yo.rol] }))),
      h('section', { clase: 'tarjeta lista' }, op('reloj', yo.ficha ? 'Ir a fichar' : 'Abrir la app de fichar', function () { location.href = app(); }), dueno ? op('imagen', 'Tu logo, nombre y color', function () { U.ir('logo'); }, 'logo') : null, dueno && datos ? op('user', 'Si yo ficho, y mi horario', function () { U.ir('editar', { u: yo.id }); }) : null,
        op('users', 'Copiar el enlace para el equipo', function () { U.copiar(app(), 'Enlace copiado.'); }), !E.instalada() ? op('movil', 'Poner el panel en la pantalla de inicio', E.instalar) : null, op('info', 'Qué guarda esta app', function () { U.ir('privacidad'); }), op('salir', 'Cerrar sesión', salir, 'salir')),
      h('section', { clase: 'tarjeta lista' }, h('h2', { texto: 'Opciones de tu empresa' }), nota('Pausas', o.pausas, 'Fichar el principio y el final de cada pausa.'), nota('Ubicación', o.ubicacion, 'Guardar dónde se está solo al fichar.'), nota('Solo desde el local', o.solo_local, 'Fichar solo con la conexión del local.'),
        o.solo_local && dueno && datos ? conexiones() : null, h('p', { clase: 'nota', texto: 'Las enciende o las apaga autonomIA Lab. Pídeselo.' })),
      h('p', { clase: 'pie', texto: 'Fichaje, de autonomIA Lab · v' + VERSION })));
  }
  function conexiones() {
    var l = datos.conexiones || [], poner = async function (args, t) { try { datos.conexiones = await B.llamar('guardar_conexion_fichaje', args); U.repintar(); U.avisar(t); } catch (e) { U.avisar(B.mensaje(e)); } };
    return h('div', { clase: 'conexiones' }, h('b', { texto: 'Conexiones del local' }), l.length ? l.map(function (c) { return h('div', { clase: 'fila' }, h('span', { texto: c.nombre }), h('button', { type: 'button', clase: 'enlace', texto: 'Quitar', onclick: async function () { if (await U.preguntar({ titulo: '¿Quitar «' + c.nombre + '»?', texto: 'Desde esa conexión no se podrá fichar.', si: 'Quitar', peligro: true })) poner({ p_nombre: null, p_quitar: c.red }, 'Conexión quitada.'); } })); }) : h('p', { clase: 'info ambar', texto: 'Aún no hay ninguna: mientras tanto se puede fichar desde cualquier sitio.' }),
      h('button', { type: 'button', clase: 'btn sec', texto: 'Añadir la conexión de ahora', onclick: function () {
        U.abrirHoja('Añadir la conexión de ahora', U.formulario({ suelto: true, boton: 'Añadir', campos: [h('p', { clase: 'nota', texto: 'Hazlo estando en el local y con su wifi, no con los datos del móvil. Si tu operador cambia la dirección del local, habrá que repetirlo.' }), U.campo('Nombre', U.entrada('nombre', '', 'text', { maxlength: 40, placeholder: 'Local' }))], guardar: async function (v) { await poner({ p_nombre: v.nombre || null, p_quitar: null }, 'Conexión añadida.'); U.cerrarHoja(); } }));
      } }));
  }
  function pLogo() {
    var a = U.aspecto(yo.marca, yo.empresa.nombre), f = U.formulario({ boton: 'Guardar', campos: a.campos, guardar: async function (v, f) {
      var m = await B.llamar('guardar_marca_fichaje', { p: await a.valor() }); yo.marca = m; guardar('yo', yo); M.guardar(m); f.descartar(); U.cerrar('Guardado. Se verá así en la app de todo el equipo.'); alDia();
    } });
    a.unir(f); vista.append(R.cabecera('Tu logo'), cuerpo(f));
  }

  // ---------- entrar y salir ----------
  var opEntrar = { marca: function () { return M.delEnlace(B).then(function (m) { return m || M.guardada(); }); }, dentro: dentro };
  function pedirEntrar(motivo) { U.empezar('hoy', pintar); return E.pantalla(opEntrar, motivo); }
  async function fuera(motivo) { yo = null; datos = null; C.de(null); try { localStorage.removeItem('fichaje-yo'); } catch (e) { /* nada */ } await B.cerrarSesion(); U.aRaiz(); return pedirEntrar(motivo); }
  async function salir() {
    var n = C.pendientes().length;
    if (!await U.preguntar({ titulo: n ? 'Hay cambios sin enviar' : '¿Cerrar la sesión?', texto: n ? 'Si cierras la sesión, se quedan en este móvil hasta que vuelvas a entrar aquí.' : 'También se cerrará en la app de fichar de este móvil.', si: 'Cerrar sesión', peligro: !!n })) return;
    try { localStorage.removeItem('fichaje-panel-' + yo.id); } catch (e) { /* nada */ }
    fuera(null);
  }
  async function dentro() {
    var v; try { v = await B.llamar('yo_fichaje'); } catch (e) { var g = leer('yo'); if (g && B.haySesion() && B.sinRed(e)) { sinRed = true; ponerYo(g); arrancar(); return; } throw e; }
    if (!v || v.otra_cuenta) { await fuera(E.SIN_ACCESO); return; }
    caducada = false; sinRed = false; ponerYo(v); arrancar();
  }
  var PANTALLAS = { hoy: pHoy, equipo: pEquipo, informes: pInformes, ajustes: pAjustes, correcciones: pCorrecciones, alta: pAlta, persona: pPersona, dia: pDia, editar: pEditar, logo: pLogo,
    corregir: function (o) { vista.append(R.cabecera('Pedir una corrección', (persona(o.u) || {}).nombre), cuerpo(deMes(o, function (p, c) { return R.corregir(o.id, c); }))); },
    anadir: function (o) { vista.append(R.cabecera('Añadir un fichaje olvidado', (persona(o.u) || {}).nombre), cuerpo(deMes(o, function (p, c) { return R.anadir(o, c, yo.opciones.pausas); }))); },
    privacidad: function () { vista.append(R.cabecera('Qué guarda esta app'), h('main', { clase: 'cuerpo texto' }, E.privacidad(yo.opciones.ubicacion))); } };
  function pintar(o) {
    if (!yo) return; vista.textContent = ''; var b = banda(), barra = $('barra'); if (b) vista.append(b);
    if (!mando()) { barra.hidden = true; vista.append(cab('Panel'), cuerpo(h('div', { clase: 'info' }, U.ic('info', 18), h('span', { texto: yo.activo ? 'El panel es para el dueño y los encargados.' : 'Tu cuenta está de baja.' })), h('a', { clase: 'btn', href: app(), texto: 'Ir a la app de fichar' }))); return; }
    if (!datos && ['correcciones', 'editar', 'alta'].indexOf(o.p) >= 0) { vista.append(R.cabecera(''), cuerpo(sinDatos())); barra.hidden = true; return; }
    (PANTALLAS[o.p] || pHoy)(o);
    var tab = ['hoy', 'equipo', 'informes', 'ajustes'].indexOf(o.p) >= 0; barra.hidden = !tab;
    if (tab) { barra.textContent = ''; [['hoy', 'casa', 'Hoy'], ['equipo', 'users', 'Equipo'], ['informes', 'grafica', 'Informes'], ['ajustes', 'ajustes', 'Ajustes']].forEach(function (t) { barra.append(h('button', { type: 'button', 'data-p': t[0], 'aria-current': t[0] === o.p ? 'page' : null, onclick: function () { U.pestana(t[0]); } }, U.ic(t[1], 24), t[2])); }); }
  }
  function arrancar() { U.empezar('hoy', pintar); U.reabrir(); U.dibujar(U.donde().y); alDia(); }
  raiz.addEventListener('online', function () { sinRed = false; alDia(); });
  raiz.addEventListener('offline', function () { sinRed = true; refrescar(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && yo) alDia(); });
  setInterval(function () { if (!document.hidden && yo) alDia(); }, 60000);
  setInterval(function () { if (!document.hidden && yo && sinRed && !caducada && navigator.onLine !== false) alDia(); }, 10000);   // redes que dicen estar y no están

  E.medirBarra(); E.vigilarErrores(); E.servicio('/sw.js'); E.alPoderInstalar(function () { if (yo) refrescar(); });
  U.vigilarVersion(function () { return !C.ocupada(); });
  E.alAbrir(opEntrar).then(function (r) {
    if (r === true) return; if (r && r.motivo) return pedirEntrar(r.motivo);
    var g = leer('yo'); if (g) { if (!B.haySesion()) caducada = true; ponerYo(g); arrancar(); return; }
    if (!B.haySesion()) return pedirEntrar();
    return dentro().catch(function (e) { return pedirEntrar(B.mensaje(e)); });
  });
  raiz.FichajeApp = { alDia: alDia };
})(this);
