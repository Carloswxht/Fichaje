/* Fichaje · la app de quien ficha: Fichar, Mis fichajes y Perfil. Todo sale de lo guardado en el móvil y se pone al día por
   detrás: por eso abre y ficha igual con red, sin red o con Supabase cortado (bases v28). */
(function (raiz) {
  'use strict';
  var U = raiz.FichajeUI, B = raiz.FichajeBase, M = raiz.FichajeMarca, J = raiz.FichajeJornada, C = raiz.FichajeCola, R = raiz.FichajeRegistro, E = raiz.FichajeEntrar, h = U.h, $ = U.$;
  var VERSION = document.documentElement.dataset.version;
  var yo = null, reciente = null, anos = {}, ajuste = 0, sinRed = false, caducada = false, bloqueo = 0, reloj = null, vista = $('vista');

  // ---------- lo guardado en el móvil ----------
  function leer(k) { try { return JSON.parse(localStorage.getItem('fichaje-' + k) || 'null'); } catch (e) { return null; } }
  function guardar(k, v) { try { localStorage.setItem('fichaje-' + k, JSON.stringify(v)); } catch (e) { /* sin sitio: se sigue con lo que hay */ } }
  function ahora() { return Date.now() + ajuste; }
  function hoy() { return J.dia(ahora(), yo.empresa.zona); }
  function registro() { return R.juntar(Object.keys(anos).map(function (a) { return anos[a]; }).concat([reciente]), C.pendientes(), yo); }
  function ctx() { return { u: yo.id, zona: yo.empresa.zona, ahora: ahora, registro: registro, horario: yo.horario, mio: true, puedeCorregir: yo.activo }; }
  function mias() { var z = yo.empresa.zona, es = J.efectivos(registro()).filter(function (e) { return e.u === yo.id; }); return { es: es, js: J.jornadas(es, z, ahora()) }; }

  function ponerYo(v) {
    yo = v; guardar('yo', v); M.guardar(v.marca); M.instalable(v.marca);
    if (v.empresa.slug) try { localStorage.setItem('fichaje-enlace', v.empresa.slug); } catch (e) { /* nada */ }
    reciente = leer('reciente-' + v.id); if (reciente) ajuste = reciente.ajuste || 0;
    anos = {}; var a = leer('ano-' + v.id); if (a) anos[a.ano] = a;
    C.de(v.id, alCambiarCola, function () { caducada = true; U.repintar(); });
  }
  function alCambiarCola(resp, x) {
    if (resp && reciente && x) {
      if (x.k === 'fichar') reciente.fichajes = reciente.fichajes.filter(function (f) { return f.id !== resp.id; }).concat([resp]);
      if (x.k === 'corregir') reciente.correcciones = reciente.correcciones.filter(function (f) { return f.id !== resp.id; }).concat([resp]);
      guardar('reciente-' + yo.id, reciente); conRed(true);
    }
    U.repintar();
  }
  function conRed(si) { sinRed = !si; if (si) caducada = false; }

  // ---------- ponerse al día ----------
  var poniendo = null;
  function alDia() {
    if (!yo) return Promise.resolve();
    if (poniendo) return poniendo;
    poniendo = (async function () {
      var id = yo.id;
      try {
        await C.mandar();
        var v = await B.llamar('yo_fichaje');
        if (!yo || yo.id !== id) return;
        if (!v || v.otra_cuenta) { await fuera(E.SIN_ACCESO); return; }
        if (v.id !== id) { ponerYo(v); id = v.id; } else { yo = v; guardar('yo', v); M.guardar(v.marca); M.instalable(v.marca); }
        var z = v.empresa.zona, d = J.dia(ahora(), z), r = await B.llamar('mis_fichajes_fichaje', { p_desde: J.sumar(J.lunes(d), -35), p_hasta: J.sumar(d, 1) });
        if (!yo || yo.id !== id) return;
        var dif = Date.parse(r.ahora) - Date.now(); ajuste = Math.abs(dif) > 30000 ? dif : 0;
        r.t = Date.now(); r.ajuste = ajuste; reciente = r; guardar('reciente-' + id, r); conRed(true);
        // El año entero, una vez al día, para poder verlo y descargarlo también sin conexión.
        var a = d.slice(0, 4); if (!anos[a] || Date.now() - anos[a].t > 86400000) await bajarAno(a);
      } catch (e) {
        if (e.message === 'SESION_CADUCADA') caducada = true; else if (B.sinRed(e)) sinRed = true; else if (raiz.console) console.error(e);
      }
    })().finally(function () { poniendo = null; U.repintar(); });
    return poniendo;
  }
  async function bajarAno(a) {
    var id = yo.id, r = await B.llamar('mis_fichajes_fichaje', { p_desde: a + '-01-01', p_hasta: a + '-12-31' });
    if (!yo || yo.id !== id) return;
    r.t = Date.now(); r.ano = a; anos[a] = r; if (a === hoy().slice(0, 4)) guardar('ano-' + id, r);
  }
  // ¿Está en el móvil todo lo que pide este periodo?
  function tengo(r) { return !!(reciente && r[0] >= reciente.desde) || [r[0], r[1]].every(function (d) { return d > hoy() || anos[d.slice(0, 4)] || (reciente && d >= reciente.desde); }) && (r[0].slice(5) !== '01-01' || !!anos[r[0].slice(0, 4)]); }

  // ---------- fichar ----------
  // La ubicación solo se pide al fichar y solo si la empresa la tiene encendida. Nunca hace esperar más de 4 segundos ni impide fichar.
  function ubicacion() {
    return new Promise(function (listo) {
      if (!navigator.geolocation) return listo({ ubicacion: { estado: 'sin_senal' } });
      var t = setTimeout(function () { listo({ ubicacion: { estado: 'sin_senal' } }); }, 4000);
      navigator.geolocation.getCurrentPosition(function (p) { clearTimeout(t); listo({ ubicacion: { estado: 'ok', lat: +p.coords.latitude.toFixed(5), lng: +p.coords.longitude.toFixed(5), precision: Math.round(p.coords.accuracy) } }); },
        function (e) { clearTimeout(t); listo({ ubicacion: { estado: e.code === 1 ? 'denegada' : 'sin_senal' } }); }, { enableHighAccuracy: true, timeout: 3800, maximumAge: 60000 });
    });
  }
  async function fichar(tipo) {
    if (Date.now() < bloqueo) return;
    var pulsado = new Date().toISOString(), j = mias().js.slice(-1)[0]; bloqueo = Date.now() + 60000;
    if (tipo === 'salida' && j && j.abierta && ahora() - j.entrada < 120000) {
      var si = await U.preguntar({ titulo: '¿Fichar ya la salida?', texto: 'Has fichado la entrada hace un momento.', si: 'Sí, fichar la salida', no: 'No, sigo trabajando' });
      if (!si) { bloqueo = 0; return; }
      pulsado = new Date().toISOString();
    }
    bloqueo = Date.now() + 2500; setTimeout(U.repintar, 2600);
    if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) { /* nada */ }
    var nombre = { entrada: 'Entrada', salida: 'Salida', pausa: 'Pausa', vuelta: 'Vuelta de la pausa' }[tipo];
    try {
      var r = await C.apuntar('fichar', { id: C.uuid(), tipo: tipo, hora_movil: pulsado, version: VERSION }, yo.opciones.ubicacion ? ubicacion() : null);
      if (r.espera) { if (!caducada) sinRed = true; U.repintar(); U.avisar(nombre + ' guardada en el móvil. Se enviará sola al volver la red.'); }
      else U.avisar(nombre + ' guardada' + (r.guardado.hora ? ' a las ' + J.hora(Date.parse(r.guardado.hora), yo.empresa.zona) : '') + '.');
    } catch (e) {
      bloqueo = 0; U.repintar();
      await U.preguntar({ titulo: 'No se ha fichado', texto: B.mensaje(e), si: 'Entendido', no: 'Cerrar' });
    }
  }

  // ---------- trozos de pantalla ----------
  function banda() {
    var n = C.pendientes().filter(function (x) { return x.k === 'fichar'; }).length, otros = C.pendientes().length - n, t = [];
    if (n) t.push(n === 1 ? '1 fichaje' : n + ' fichajes'); if (otros) t.push(otros === 1 ? '1 corrección' : otros + ' correcciones');
    var espera = t.join(' y ');
    if (caducada) return h('div', { clase: 'banda', role: 'status' }, U.ic('sinred', 18), h('span', {}, h('b', { texto: 'Tu sesión ha caducado. ' }), 'Puedes seguir fichando. Entra otra vez para enviar' + (espera ? ' ' + espera : ' lo que hagas') + '. ', h('button', { type: 'button', clase: 'enlace', id: 'reentrar', texto: 'Entrar', onclick: function () { reentrar(); } })));
    if (!sinRed && navigator.onLine !== false) return null;
    return h('div', { clase: 'banda', role: 'status' }, U.ic('sinred', 18), h('span', {}, h('b', { texto: 'Sin conexión' + (reciente ? ' · datos ' + R.cuando(reciente.t, yo.empresa.zona) : '') + '.' }), espera ? ' ' + espera + (n + otros === 1 ? ' se enviará solo' : ' se enviarán solos') + ' al volver la red.' : ''));
  }
  function cabecera(estado) {
    var p = { trabajando: ['verde', 'Trabajando'], pausa: ['ambar', 'Pausa'], fuera: ['verde', 'Conectado'] }[estado || 'fuera'];
    if ((sinRed || caducada || navigator.onLine === false) && p[1] === 'Conectado') p = ['gris', 'Sin conexión'];
    return h('header', { clase: 'cab' }, M.avatar(yo.marca), h('span', { clase: 'cab-quien' }, h('b', { texto: yo.marca.nombre }), h('small', { texto: 'Hola, ' + yo.nombre.split(' ')[0] })), h('span', { clase: 'pildora punto ' + p[0], texto: p[1] }));
  }
  function rechazados() {
    var l = C.rechazados(); if (!l.length) return null;
    return h('section', { clase: 'tarjeta lista' }, h('h2', { texto: 'No se ha podido guardar' }), l.map(function (x) {
      var esF = x.k === 'fichar', t = Date.parse(esF ? x.p.hora_movil : x.p.hora || x.p.pedida), d = J.dia(t, yo.empresa.zona), hh = J.hora(t, yo.empresa.zona);
      return h('div', { clase: 'evento' }, h('div', { clase: 'evento-1' }, h('b', { texto: esF ? J.TIPOS[x.p.tipo] : 'Corrección' }), h('b', { clase: 'num', texto: U.fechaCorta(d) + ' ' + hh })), h('small', { texto: B.mensaje({ message: x.error }) }),
        h('div', { clase: 'dos' }, h('button', { type: 'button', clase: 'enlace', texto: 'Quitar este aviso', onclick: async function () {
          if (await U.preguntar({ titulo: '¿Quitar el aviso?', texto: esF ? 'Ese fichaje no está en el registro de tu empresa. Apúntalo antes si lo necesitas.' : 'Esa corrección no se ha enviado.', si: 'Quitarlo', no: 'Dejarlo', peligro: true })) C.quitarRechazado(x.id);
        } }), esF && yo.activo ? h('button', { type: 'button', clase: 'enlace', texto: 'Pedir que se añada', onclick: function () { U.ir('anadir', { tipo: x.p.tipo, dia: d, hora: hh }); } }) : null));
    }));
  }

  // ---------- Fichar ----------
  function pFichar() {
    var c = ctx(), z = c.zona, m = mias(), j = m.js[m.js.length - 1], est = J.estado(m.js), larga = j && j.larga, d = hoy();
    if (larga) est = 'fuera';
    var cont = h('main', { clase: 'fichar' }), bloq = Date.now() < bloqueo;
    var boton = function (tipo, texto, clase, icono) { return h('button', { type: 'button', clase: 'redondo ' + clase, id: 'fichar', 'data-tipo': tipo, disabled: bloq, onclick: function () { fichar(tipo); } }, U.ic(icono, 40), h('span', { texto: texto })); };
    var turno = J.textoTurno(yo.horario, d), tramos = J.turno(yo.horario, d, z);
    if (!yo.activo) cont.append(h('div', { clase: 'info' }, U.ic('info', 18), h('span', { texto: 'Tu cuenta está de baja y ya no puedes fichar. En «Mis fichajes» sigues viendo tus registros y puedes descargarlos.' })));
    else if (!yo.ficha) cont.append(h('div', { clase: 'info' }, U.ic('info', 18), h('span', { texto: 'Tu cuenta no tiene que fichar.' + (yo.rol === 'trabajador' ? ' Si es un error, díselo a tu encargado.' : ' Puedes cambiarlo en el panel, en Ajustes.') })), yo.rol !== 'trabajador' ? h('a', { clase: 'btn', href: '/panel/' + (M.slugConocido() ? '?e=' + M.slugConocido() : ''), texto: 'Abrir el panel' }) : null);
    else if (est === 'fuera') {
      cont.append(h('div', { clase: 'hora-grande' }, h('span', { id: 'fecha', texto: U.fecha(d) }), h('b', { id: 'reloj', clase: 'num', texto: J.hora(ahora(), z) })), boton('entrada', larga ? 'Fichar entrada de hoy' : 'Fichar entrada', 'verde', 'entrar'));
      if (larga) cont.append(h('div', { clase: 'info ambar' }, U.ic('info', 18), h('span', {}, 'La entrada del ' + U.fecha(j.dia).toLowerCase() + ' a las ' + J.hora(j.entrada, z) + ' no tiene salida. ', h('button', { type: 'button', clase: 'enlace', texto: 'Añadir la salida olvidada', onclick: function () { U.ir('anadir', { tipo: 'salida', dia: j.dia }); } }))));
    } else {
      var fin = tramos.map(function (t) { return t[1]; }).filter(function (t) { return t > ahora(); })[0];
      cont.append(h('div', { clase: 'hora-grande' }, h('span', { texto: est === 'pausa' ? 'En pausa desde las ' + J.hora(j.pausaDesde, z) : 'Llevas trabajando' }), h('b', { id: 'llevas', clase: 'num', texto: J.duracion(j.trabajado) }), h('span', { texto: 'Entrada a las ' + R.horaDe(j.entrada, c, d) + (fin ? ' · sales a las ' + J.hora(fin, z) : '') })));
      if (est === 'pausa') cont.append(boton('vuelta', 'Volver al trabajo', 'verde', 'seguir'), h('button', { type: 'button', clase: 'btn pastilla', id: 'fichar-salida', disabled: bloq, onclick: function () { fichar('salida'); } }, U.ic('salir', 20), 'Fichar salida'));
      else {
        cont.append(boton('salida', 'Fichar salida', 'negro', 'salir'));
        if (yo.opciones.pausas) cont.append(h('button', { type: 'button', clase: 'btn pastilla', id: 'pausa', disabled: bloq, onclick: function () { fichar('pausa'); } }, U.ic('pausa', 20), 'Empezar pausa'));
      }
    }
    if (ajuste && Math.abs(ajuste) > 120000) cont.append(h('div', { clase: 'info ambar' }, U.ic('info', 18), h('span', { texto: 'El reloj de tu móvil va ' + J.duracion(Math.abs(ajuste)) + (ajuste > 0 ? ' atrasado' : ' adelantado') + '. Ponlo en hora automática: sin conexión, la hora que cuenta es la suya.' })));
    var n = C.pendientes().filter(function (x) { return x.k === 'fichar'; }).length, deHoy = m.es.filter(function (e) { return J.cuenta(e) && (J.dia(e.hora, z) === d || (j && j.abierta && !larga && j.eventos.indexOf(e) >= 0)); });
    if (deHoy.length) cont.append(h('section', { clase: 'tarjeta lista', id: 'hoy' }, h('h2', { texto: 'Hoy' }), deHoy.map(function (e) {
      return h('div', { clase: 'fila' }, h('span', { clase: 'bola ' + (e.tipo === 'entrada' ? 'verde' : ''), texto: J.TIPOS[e.tipo] }), h('span', { clase: 'fila-linea' }, e.porEnviar ? R.pildora('ambar', C.ocupada() && !sinRed ? 'Enviando…' : 'Pendiente') : e.corregido || e.anadido ? R.pildora('ambar', 'Corregido') : null, h('b', { clase: 'num', texto: R.horaDe(e.hora, c, d) })));
    })));
    if (yo.activo && yo.ficha) {
      var r = R.rango('semana', d), sem = R.lista('semana', r, c, function () {}).total, max = J.horasSemana(yo.horario), dato = function (t, v, mas) { return h('div', { clase: 'fila' }, h('span', { texto: t }), h('b', { clase: 'num' + (mas || ''), texto: v })); };
      cont.append(h('section', { clase: 'tarjeta lista', id: 'resumen' }, dato('Tu turno de hoy', turno || (max ? 'Hoy no tienes turno' : 'Sin horario puesto')), dato('Esta semana', J.duracion(sem) + (max ? ' de ' + J.duracion(max) : '')), dato('Pendiente de enviar', n ? (n === 1 ? '1 fichaje' : n + ' fichajes') : 'Nada')));
    }
    var inst = E.tarjetaInstalar(function () { U.repintar(); });
    if (inst) cont.append(inst);
    var rz = rechazados(); if (rz) cont.prepend(rz);
    vista.append(cabecera(yo.activo && yo.ficha ? est : null), cont);
  }
  // El reloj y el «llevas trabajando» cambian solos sin volver a dibujar la pantalla (no se pierde un toque a medias).
  function latir() {
    if (!yo || document.hidden) return; var a = $('reloj'), b = $('llevas'), f = $('fecha');
    if (a) { var t = J.hora(ahora(), yo.empresa.zona); if (a.textContent !== t) a.textContent = t; }
    if (f && f.textContent !== U.fecha(hoy())) U.repintar();
    if (b) { var j = mias().js.slice(-1)[0]; if (j && j.larga) U.repintar(); else if (j) { var v = J.duracion(j.trabajado); if (b.textContent !== v) b.textContent = v; } }
  }

  // ---------- Mis fichajes ----------
  var periodo = { tipo: 'semana', dia: null };
  function mover(n) { var r = R.rango(periodo.tipo, periodo.dia || hoy()); periodo.dia = n < 0 ? J.sumar(r[0], -1) : J.sumar(r[1], 1); U.dibujar(); }
  function pMios() {
    var c = ctx(), t = periodo.tipo, r = R.rango(t, periodo.dia || hoy()), l = R.lista(t, r, c, function (d) { U.ir('dia', { dia: d }); }, function (d) { periodo = { tipo: 'mes', dia: d }; U.dibujar(); }), max = t === 'semana' ? J.horasSemana(yo.horario) : 0;
    var nombre = { semana: 'Semana', mes: 'Mes', ano: 'Año' }, flecha = function (n, txt, ic, off) { return h('button', { type: 'button', clase: 'flecha', 'aria-label': txt, disabled: off, onclick: function () { mover(n); } }, U.ic(ic, 20)); };
    vista.append(h('header', { clase: 'cab-mios' }, h('h1', { texto: 'Mis fichajes' }),
      h('div', { clase: 'pestanas', role: 'tablist', 'aria-label': 'Periodo' }, ['semana', 'mes', 'ano'].map(function (k) { return h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === t), 'data-k': k, texto: nombre[k], onclick: function () { periodo = { tipo: k, dia: null }; U.dibujar(); } }); })),
      h('div', { clase: 'periodo' }, flecha(-1, t === 'ano' ? 'Año anterior' : nombre[t] + ' anterior', 'izq'), h('span', {}, h('b', { id: 'periodo', texto: R.titulo(t, r) }), h('small', {}, 'Total ', h('b', { id: 'total', texto: J.duracion(l.total) }), max ? ' de ' + J.duracion(max) : '')), flecha(1, t === 'ano' ? 'Año siguiente' : nombre[t] + ' siguiente', 'der', r[1] >= hoy()))));
    var cont = h('main', { clase: 'cuerpo' }), falta = !tengo(r);
    if (falta) {
      var nota = h('p', { clase: 'nota', id: 'falta', texto: 'Buscando estas fechas…' }); cont.append(nota);
      if (sinRed || caducada || navigator.onLine === false) nota.textContent = 'Estas fechas no están guardadas en el móvil. Se verán cuando vuelva la conexión.';
      else Promise.all([r[0].slice(0, 4), r[1].slice(0, 4)].filter(function (a, i, x) { return x.indexOf(a) === i && !anos[a]; }).map(bajarAno)).then(function () { if (U.donde().p === 'mios') U.repintar(); }, function (e) { if (B.sinRed(e)) { sinRed = true; U.repintar(); } else nota.textContent = B.mensaje(e); });
    } else cont.append(l.nodo);
    cont.append(h('div', { clase: 'dos' }, yo.activo ? h('button', { type: 'button', clase: 'btn sec', id: 'corregir', onclick: function () { U.ir('elegir', { r: r }); } }, U.ic('lapiz', 18), 'Corregir') : null,
      h('button', { type: 'button', clase: 'btn', id: 'pdf', disabled: falta, onclick: function (ev) { descargar(r, ev.currentTarget); } }, U.ic('bajar', 18), 'Descargar PDF')),
      h('p', { clase: 'pie', texto: 'Tus registros se guardan 4 años. Ningún fichaje se borra.' }));
    vista.append(cont);
  }
  async function descargar(r, b) {
    b.disabled = true;
    try { await raiz.FichajeInforme.bajarPDF({ empresa: yo.empresa, marca: yo.marca, zona: yo.empresa.zona, desde: r[0], hasta: r[1] > hoy() ? hoy() : r[1], ahora: ahora(), titulo: 'Registro de jornada', personas: [{ id: yo.id, nombre: yo.nombre, email: yo.email, baja: !yo.activo }], registro: registro() }); U.avisar('PDF descargado.'); }
    catch (e) { if (raiz.console) console.error(e); U.avisar('No se ha podido hacer el PDF. Vuelve a intentarlo.'); }
    b.disabled = false;
  }
  function pDia(o) { var c = ctx(); vista.append(R.cabecera(U.fecha(o.dia)), h('main', { clase: 'cuerpo' }, R.detalle(o.dia, c, function (id) { U.ir('corregir', { id: id }); }), yo.activo ? h('button', { type: 'button', clase: 'btn sec', onclick: function () { U.ir('anadir', { dia: o.dia }); } }, U.ic('mas', 18), 'Añadir un fichaje olvidado') : null)); }
  function pElegir(o) {
    var c = ctx(), z = c.zona, es = J.efectivos(registro()).filter(function (e) { var d = J.dia(e.hora, z); return e.u === yo.id && J.cuenta(e) && !e.porEnviar && !e.pendiente && d >= o.r[0] && d <= o.r[1]; }).reverse();
    vista.append(R.cabecera('¿Qué quieres corregir?', R.titulo(o.r[1] === J.finDeMes(o.r[0]) ? 'mes' : o.r[0].slice(5) === '01-01' && o.r[1].slice(5) === '12-31' ? 'ano' : 'semana', o.r)), h('main', { clase: 'cuerpo' },
      h('button', { type: 'button', clase: 'btn sec', id: 'anadir', onclick: function () { U.ir('anadir', {}); } }, U.ic('mas', 18), 'Añadir un fichaje olvidado'),
      es.length ? h('section', { clase: 'tarjeta lista' }, es.map(function (e) { return h('button', { type: 'button', clase: 'fila', onclick: function () { U.ir('corregir', { id: e.id }); } }, h('span', { clase: 'fila-izq' }, h('b', { texto: J.TIPOS[e.tipo] }), h('small', { texto: U.fecha(J.dia(e.hora, z)) })), h('span', { clase: 'fila-linea' }, h('b', { clase: 'num', texto: J.hora(e.hora, z) }), U.ic('der', 18))); })) : h('p', { clase: 'vacio', texto: 'No hay fichajes que corregir en estas fechas.' })));
  }

  // ---------- Perfil ----------
  function pPerfil() {
    var dias = U.DIAS.map(function (d, i) { var t = (yo.horario || {})[i + 1]; return t ? h('div', { clase: 'fila' }, h('span', { texto: U.mayus(d) }), h('b', { clase: 'num', texto: t.slice(0, 2).join(' – ') + (t.length > 2 ? ' y ' + t.slice(2).join(' – ') : '') })) : null; }).filter(Boolean);
    var op = function (ic, t, fn, id) { return h('button', { type: 'button', clase: 'fila opcion', id: id, onclick: fn }, U.ic(ic, 20), h('span', { texto: t }), U.ic('der', 18)); };
    vista.append(h('header', { clase: 'cab-mios' }, h('h1', { texto: 'Perfil' })), h('main', { clase: 'cuerpo' },
      h('section', { clase: 'tarjeta quien' }, h('span', { clase: 'persona' , 'aria-hidden': 'true', texto: U.iniciales(yo.nombre) }), h('span', {}, h('b', { texto: yo.nombre }), h('small', { texto: yo.email }), h('small', { texto: yo.empresa.nombre + (yo.lugar ? ' · ' + yo.lugar : '') }))),
      dias.length ? h('section', { clase: 'tarjeta lista' }, h('h2', { texto: 'Tu horario' }), dias) : null,
      h('section', { clase: 'tarjeta lista' }, yo.activo && yo.rol !== 'trabajador' ? op('users', 'Abrir el panel', function () { location.href = '/panel/' + (M.slugConocido() ? '?e=' + M.slugConocido() : ''); }, 'al-panel') : null,
        !E.instalada() ? op('movil', 'Poner en la pantalla de inicio', E.instalar) : null, op('lapiz', 'Cambiar mi contraseña', cambiarClave), op('info', 'Qué guarda esta app', function () { U.ir('privacidad'); }), op('salir', 'Cerrar sesión', salir, 'salir')),
      h('p', { clase: 'pie', texto: 'Fichaje, de autonomIA Lab · v' + VERSION })));
  }
  async function cambiarClave() {
    if (!await U.preguntar({ titulo: 'Cambiar tu contraseña', texto: 'Te mandamos un correo a ' + yo.email + ' con un enlace para poner otra.', si: 'Enviar el correo' })) return;
    try { await B.correoClave(yo.email, E.aqui()); U.avisar('Correo enviado. Míralo también en la carpeta de spam.'); } catch (e) { U.avisar(B.mensaje(e)); }
  }
  function pPrivacidad() { vista.append(R.cabecera('Qué guarda esta app'), h('main', { clase: 'cuerpo texto' }, E.privacidad(yo.opciones.ubicacion))); }

  // ---------- entrar y salir ----------
  var opEntrar = { marca: function () { return M.delEnlace(B).then(function (m) { return m || M.guardada(); }); }, dentro: dentro };
  function parar() { clearInterval(reloj); reloj = null; }
  function pedirEntrar(motivo) { parar(); U.cerrarHoja(); U.empezar('fichar', pintar); return E.pantalla(opEntrar, motivo); }
  function reentrar() { var y = yo; parar(); U.aRaiz(); yo = null; E.pantalla({ marca: function () { return Promise.resolve(y.marca); }, dentro: dentro, volver: function () { ponerYo(y); arrancar(); } }, C.pendientes().length ? 'Entra con tu cuenta de siempre (' + y.email + ') para enviar lo pendiente.' : null); }
  // Cierra la sesión porque esa cuenta no puede entrar. La cola no se toca: espera a su dueño.
  async function fuera(motivo) { yo = null; C.de(null); try { localStorage.removeItem('fichaje-yo'); } catch (e) { /* nada */ } await B.cerrarSesion(); U.aRaiz(); return pedirEntrar(motivo); }
  async function salir() {
    var n = C.pendientes().length;
    if (!await U.preguntar(n ? { titulo: 'Tienes ' + (n === 1 ? 'algo' : n + ' cosas') + ' sin enviar', texto: 'Si cierras la sesión, se queda en este móvil y no llega a tu empresa hasta que vuelvas a entrar aquí con tu cuenta.', si: 'Cerrar sesión igualmente', no: 'Seguir dentro', peligro: true } : { titulo: '¿Cerrar la sesión?', texto: 'Tendrás que volver a entrar para fichar.', si: 'Cerrar sesión' })) return;
    if (yo) try { ['reciente-', 'ano-'].forEach(function (k) { localStorage.removeItem('fichaje-' + k + yo.id); }); } catch (e) { /* nada */ }
    fuera(null);
  }
  async function dentro() {
    var v;
    try { v = await B.llamar('yo_fichaje'); }
    catch (e) { var g = leer('yo'); if (g && B.haySesion() && B.sinRed(e)) { sinRed = true; ponerYo(g); arrancar(); return; } throw e; }
    if (!v || v.otra_cuenta) { await fuera(E.SIN_ACCESO); return; }
    caducada = false; sinRed = false; ponerYo(v); arrancar();
  }
  var PANTALLAS = { fichar: pFichar, mios: pMios, perfil: pPerfil, dia: pDia, elegir: pElegir, corregir: function (o) { vista.append(R.cabecera('Pedir una corrección'), h('main', { clase: 'cuerpo' }, R.corregir(o.id, ctx()))); },
    anadir: function (o) { vista.append(R.cabecera('Añadir un fichaje olvidado'), h('main', { clase: 'cuerpo' }, R.anadir(o, ctx(), yo.opciones.pausas))); }, privacidad: pPrivacidad };
  function pintar(o) {
    if (!yo) return;
    vista.textContent = ''; var b = banda(); if (b) vista.append(b);
    (PANTALLAS[o.p] || pFichar)(o);
    var barra = $('barra'), tab = ['fichar', 'mios', 'perfil'].indexOf(o.p) >= 0; barra.hidden = !tab;
    if (tab) { barra.textContent = ''; [['fichar', 'reloj', 'Fichar'], ['mios', 'cal', 'Mis fichajes'], ['perfil', 'user', 'Perfil']].forEach(function (t) { barra.append(h('button', { type: 'button', 'data-p': t[0], 'aria-current': t[0] === o.p ? 'page' : null, onclick: function () { U.pestana(t[0]); } }, U.ic(t[1], 24), t[2])); }); }
  }
  function arrancar() {
    U.empezar('fichar', pintar); U.reabrir(); U.dibujar(U.donde().y); parar(); reloj = setInterval(latir, 1000);
    alDia();
  }
  raiz.addEventListener('online', function () { sinRed = false; alDia(); });
  raiz.addEventListener('offline', function () { sinRed = true; U.repintar(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && yo) alDia(); });
  setInterval(function () { if (!document.hidden && yo) alDia(); }, 120000);
  // Hay redes que dicen estar y no están (el wifi de un bar), y al volver no avisan: mientras algo falle, se intenta cada 10 segundos.
  setInterval(function () { if (!document.hidden && yo && sinRed && !caducada && navigator.onLine !== false) alDia(); }, 10000);

  E.medirBarra(); E.vigilarErrores(); E.servicio('/sw.js'); E.alPoderInstalar(function () { if (yo) U.repintar(); });
  U.vigilarVersion(function () { return !C.ocupada() && Date.now() > bloqueo; });
  E.alAbrir(opEntrar).then(function (r) {
    if (r === true) return;
    if (r && r.motivo) return pedirEntrar(r.motivo);
    var g = leer('yo');
    if (g) { if (!B.haySesion()) caducada = true; ponerYo(g); arrancar(); return; }
    if (!B.haySesion()) return pedirEntrar();
    return dentro().catch(function (e) { return pedirEntrar(B.mensaje(e)); });
  });
  raiz.FichajeApp = { alDia: alDia };
})(this);
