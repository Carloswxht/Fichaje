/* Fichaje · el registro de una persona en pantalla: la lista por semana, mes o año, el detalle de un día y las correcciones.
   Lo usan la app (lo mío) y el panel (lo de cada persona).
   c = { u, zona, ahora(), registro(), horario, mio, puedeCorregir, nombre, slugLogo } */
(function (raiz) {
  'use strict';
  var U = raiz.FichajeUI, J = raiz.FichajeJornada, h = U.h;
  function pildora(clase, texto) { return h('span', { clase: 'pildora ' + clase, texto: texto }); }
  function horaDe(ms, c, d) { var t = J.hora(ms, c.zona); return d && J.dia(ms, c.zona) !== d ? t + ' (' + U.fechaCorta(J.dia(ms, c.zona)) + ')' : t; }

  // ---------- periodos ----------
  function rango(tipo, d) {
    if (tipo === 'semana') { var l = J.lunes(d); return [l, J.sumar(l, 6)]; }
    if (tipo === 'mes') return [d.slice(0, 8) + '01', J.finDeMes(d)];
    return [d.slice(0, 5) + '01-01', d.slice(0, 5) + '12-31'];
  }
  function titulo(tipo, r) {
    if (tipo === 'mes') return U.mes(r[0]);
    if (tipo === 'ano') return r[0].slice(0, 4);
    var a = U.partesDe(r[0]), b = U.partesDe(r[1]);
    return a.m === b.m ? a.d + ' – ' + U.fechaCorta(r[1]) : U.fechaCorta(r[0]) + ' – ' + U.fechaCorta(r[1]);
  }

  // ---------- una fila por jornada ----------
  function resumenFila(f, c) {
    var j = f.j, dic = [], marca = null;
    if (j && (j.entrada || j.salida)) {
      dic.push((j.entrada ? J.hora(j.entrada, c.zona) : 'sin entrada') + ' – ' + (j.salida ? horaDe(j.salida, c, f.dia) : j.abierta && !j.larga ? (j.enPausa ? 'en pausa' : 'trabajando') : 'sin salida'));
      if (j.pausado >= 60000) dic.push('pausa ' + J.duracion(j.pausado));
    } else dic.push(f.eventos.some(function (e) { return e.propuesto; }) ? 'Fichaje añadido, sin aprobar' : 'Fichaje que no cuenta');
    var ev = f.eventos, vivo = j && j.abierta && !j.larga;
    if (ev.some(function (e) { return e.pendiente || e.propuesto; })) marca = pildora('ambar', 'Corrección pedida');
    else if (j && j.revisar.length) marca = pildora('rojo', 'A revisar');
    else if (ev.some(function (e) { return e.porEnviar; })) marca = pildora('ambar', 'Pendiente de enviar');
    else if (ev.some(function (e) { return e.corregido || e.anadido && !e.rechazado; })) marca = pildora('ambar', 'Corregido');
    else if (vivo) marca = h('span', { clase: 'en-curso', texto: 'En curso' });
    return { texto: dic.join(' · '), total: j && j.entrada && (j.salida || vivo) ? J.duracion(j.trabajado) : '—', marca: marca };
  }
  function filaDia(f, c, abrir) {
    var r = resumenFila(f, c);
    return h('button', { type: 'button', clase: 'fila', 'data-dia': f.dia, onclick: abrir }, h('span', { clase: 'fila-izq' }, h('b', { texto: U.fechaDia(f.dia) }), h('small', { texto: r.texto })),
      h('span', { clase: 'fila-der' }, h('b', { clase: 'num', texto: r.total }), r.marca));
  }
  // La lista del periodo. abrirDia(dia), abrirMes(dia).
  function lista(tipo, r, c, abrirDia, abrirMes) {
    var hoy = J.dia(c.ahora(), c.zona), fs = J.filas(c.registro(), c.u, r[0], r[1], c.zona, c.ahora()), caja = h('section', { clase: 'tarjeta lista' });
    var total = J.total(fs.map(function (f) { return f.j; }).filter(Boolean));
    if (tipo === 'ano') {
      for (var m = 12; m >= 1; m--) {
        var ini = r[0].slice(0, 5) + String(m).padStart(2, '0') + '-01'; if (ini > hoy) continue;
        var del = fs.filter(function (f) { return f.dia.slice(0, 7) === ini.slice(0, 7); }); if (!del.length) continue;
        var dias = {}; del.forEach(function (f) { if (f.j) dias[f.dia] = 1; }); var n = Object.keys(dias).length;
        caja.appendChild(h('button', { type: 'button', clase: 'fila', 'data-mes': ini, onclick: abrirMes.bind(null, ini) }, h('span', { clase: 'fila-izq' }, h('b', { texto: U.mayus(U.MESES[m - 1]) }), h('small', { texto: n + (n === 1 ? ' día' : ' días') })),
          h('span', { clase: 'fila-der' }, h('b', { clase: 'num', texto: J.duracion(J.total(del.map(function (f) { return f.j; }).filter(Boolean))) }))));
      }
    } else if (tipo === 'semana') {
      for (var i = 6; i >= 0; i--) {
        var d = J.sumar(r[0], i); if (d > hoy) continue;
        var suyas = fs.filter(function (f) { return f.dia === d; });
        if (!suyas.length) caja.appendChild(h('div', { clase: 'fila' }, h('span', { clase: 'fila-izq' }, h('b', { texto: U.fechaDia(d) }), h('small', { texto: 'Sin fichajes' })), h('span', { clase: 'fila-der' }, h('b', { clase: 'num', texto: '—' }))));
        suyas.slice().reverse().forEach(function (f) { caja.appendChild(filaDia(f, c, abrirDia.bind(null, f.dia))); });
      }
    } else fs.slice().reverse().forEach(function (f) { caja.appendChild(filaDia(f, c, abrirDia.bind(null, f.dia))); });
    if (!caja.children.length) caja.appendChild(h('p', { clase: 'vacio', texto: r[0] > hoy ? 'Aún no ha llegado.' : 'No hay fichajes en estas fechas.' }));
    return { nodo: caja, total: total, filas: fs };
  }

  // ---------- el detalle de un día: cada fichaje con su original y su corrección ----------
  function quienFue(c0) {
    var t = [];
    t.push('La pidió ' + (c0.pedida_por || 'alguien') + '.');
    if (c0.estado === 'aprobada') t.push('La aprobó ' + (c0.resuelta_por || 'alguien') + '.');
    if (c0.estado === 'rechazada') t.push('La rechazó ' + (c0.resuelta_por || 'alguien') + '.' + (c0.respuesta ? ' «' + c0.respuesta + '»' : ''));
    return t.join(' ');
  }
  function textoCorreccion(c0, e, c) {
    var hora = c0.hora ? horaDe(Date.parse(c0.hora), c, J.dia(e.original || e.hora, c.zona)) : '', q;
    if (c0.clase === 'anadir') q = { pendiente: 'Fichaje añadido, esperando que lo aprueben.', aprobada: 'Fichaje añadido después.', rechazada: 'Fichaje añadido y rechazado: no cuenta.' }[c0.estado];
    else if (c0.clase === 'anular') q = { pendiente: 'Se ha pedido que no cuente.', aprobada: 'No cuenta: se fichó por error.', rechazada: 'Se pidió que no contara y se rechazó: sí cuenta.' }[c0.estado];
    else q = { pendiente: 'Se ha pedido cambiarla a las ' + hora + '.', aprobada: 'Corregida a las ' + hora + '.', rechazada: 'Se pidió cambiarla a las ' + hora + ' y se rechazó.' }[c0.estado];
    return [q + ' ' + c0.motivo + (c0.comentario ? ': «' + c0.comentario.replace(/[.\s]+$/, '') + '»' : '') + '.', quienFue(c0)];
  }
  function avisosDe(e) {
    var f = e.fichaje || {}, a = [];
    if (e.porEnviar) a.push('Guardado en el móvil, pendiente de enviar.'); else if (e.sinRed) a.push('Fichado sin conexión: la hora es la del móvil.');
    if (e.avisos.indexOf('reloj') >= 0) a.push('El reloj del móvil iba ' + J.duracion(Math.abs(f.desfase || 0) * 1000) + (f.desfase > 0 ? ' atrasado.' : ' adelantado.'));
    if (e.avisos.indexOf('local_sin_comprobar') >= 0) a.push('No se pudo comprobar que fuera desde el local.');
    if (e.avisos.indexOf('tras_baja') >= 0) a.push('Llegó cuando la persona ya estaba de baja.');
    if (f.ubicacion === 'ok') a.push('Ubicación guardada.'); else if (f.ubicacion === 'denegada') a.push('Sin ubicación: no dio permiso.'); else if (f.ubicacion === 'sin_senal') a.push('Sin ubicación: no había señal.');
    return a;
  }
  function detalle(d, c, corregir) {
    var fs = J.filas(c.registro(), c.u, d, d, c.zona, c.ahora());
    return fs.map(function (f) {
      var j = f.j;
      return h('section', { clase: 'tarjeta lista' },
        j && j.entrada && (j.salida || j.abierta && !j.larga) ? h('div', { clase: 'fila' }, h('span', { texto: 'Trabajado' }), h('b', { clase: 'num', texto: J.duracion(j.trabajado) })) : null,
        j ? j.revisar.map(function (t) { return h('p', { clase: 'revisar', texto: 'A revisar: ' + t.charAt(0).toLowerCase() + t.slice(1) + '.' }); }) : null,
        f.eventos.map(function (e) {
          var tacha = e.anulado || e.rechazado, puede = c.puedeCorregir && !e.porEnviar && !e.propuesto && !e.rechazado && !e.anulado && !e.pendiente, mapa = e.fichaje && e.fichaje.ubicacion === 'ok' && !c.mio;
          return h('div', { clase: 'evento' + (tacha ? ' tachado' : '') }, h('div', { clase: 'evento-1' }, h('b', { texto: J.TIPOS[e.tipo] }), h('b', { clase: 'num', texto: horaDe(e.hora, c, d) })),
            e.corregido && e.corregido.clase === 'hora' && e.original ? h('small', { texto: 'Original: ' + horaDe(e.original, c, d) }) : null,
            e.correcciones.map(function (k) { return textoCorreccion(k, e, c).map(function (t) { return h('small', { texto: t }); }); }).reduce(function (a, b) { return a.concat(b); }, []),
            avisosDe(e).map(function (t) { return h('small', { texto: t }); }),
            mapa ? h('a', { clase: 'enlace', target: '_blank', rel: 'noopener noreferrer', href: 'https://www.openstreetmap.org/?mlat=' + e.fichaje.lat + '&mlon=' + e.fichaje.lng + '#map=17/' + e.fichaje.lat + '/' + e.fichaje.lng, texto: 'Ver dónde (a unos ' + (e.fichaje.precision || '?') + ' m)' }) : null,
            puede ? h('button', { type: 'button', clase: 'enlace corregir', texto: 'Corregir', onclick: corregir.bind(null, e.id) }) : null);
        }));
    });
  }
  function buscar(id, c) { return J.efectivos(c.registro()).filter(function (e) { return e.id === id; })[0]; }

  // ---------- pedir una corrección ----------
  function aviso(c) {
    return h('div', { clase: 'info' }, U.ic('info', 18), h('span', { texto: (c.mio ? 'Tu encargado la revisará.' : 'Quedará pendiente hasta que alguien con permiso la apruebe.') + ' El fichaje original se conserva y el informe enseña los dos.' }));
  }
  function mandar(p, c, f) {
    return raiz.FichajeCola.apuntar('corregir', p).then(function (r) {
      f.descartar(); U.cerrar(r.espera ? 'Guardada en el móvil. Se enviará sola al volver la red.' : c.mio ? 'Corrección enviada a tu encargado.' : 'Corrección guardada. Falta aprobarla.');
    });
  }
  function base(clase, c) { var p = { id: raiz.FichajeCola.uuid(), clase: clase, pedida: new Date().toISOString() }; if (!c.mio) p.usuario_id = c.u; return p; }
  // La hora escrita, en el día (el de antes, ese o el siguiente) que quede más cerca del fichaje: los turnos de noche.
  function cercana(hora, ref, zona) {
    var d = J.dia(ref, zona);
    return [-1, 0, 1].map(function (n) { return J.instante(J.sumar(d, n), hora, zona); }).sort(function (a, b) { return Math.abs(a - ref) - Math.abs(b - ref); })[0];
  }
  function corregir(id, c) {
    var e = buscar(id, c); if (!e) return [h('p', { clase: 'vacio', texto: 'Ese fichaje ya no está en esta lista.' })];
    var nombre = J.TIPOS[e.tipo].toLowerCase(), hora = U.entrada('hora', J.hora(e.hora, c.zona), 'time'), dia = h('small', {}), campoHora = h('label', { clase: 'campo' }, h('span', { texto: 'Hora correcta' }), hora, dia);
    var olvido = { entrada: 'Olvidé fichar la entrada', salida: 'Olvidé fichar la salida', pausa: 'Olvidé fichar la pausa', vuelta: 'Olvidé fichar la vuelta' }[e.tipo];
    var f = U.formulario({ boton: 'Enviar corrección', borrador: 'corregir-' + id, campos: [
      h('div', { clase: 'tarjeta de-que' }, h('span', {}, h('small', { clase: 'rotulo', texto: 'Fichaje' }), h('b', { texto: U.fechaDia(J.dia(e.hora, c.zona)) + ' · ' + J.TIPOS[e.tipo] })), h('b', { clase: 'num', texto: J.hora(e.hora, c.zona) })),
      campoHora, U.opciones('motivo', 'Motivo', [[olvido, olvido], ['Fiché por error', 'Fiché por error', 'Este fichaje dejará de contar.'], ['Otro motivo', 'Otro motivo']], olvido),
      U.campo('Comentario (opcional)', h('textarea', { name: 'comentario', rows: 3, maxlength: 300 })), aviso(c)],
      guardar: function (v, f) {
        var error = v.motivo === 'Fiché por error', p = Object.assign(base(error ? 'anular' : 'hora', c), { de: id, motivo: v.motivo, comentario: v.comentario });
        if (!error) {
          if (!v.hora) throw U.claro('Escribe la hora correcta.');
          var t = cercana(v.hora, e.hora, c.zona);
          if (J.hora(t, c.zona) === J.hora(e.hora, c.zona)) throw U.claro('Esa es la hora que ya tiene. Cámbiala, o elige «Fiché por error».');
          if (t > c.ahora() + 60000) throw U.claro('Esa hora aún no ha llegado.');
          p.hora = new Date(t).toISOString();
        }
        if (v.motivo === 'Otro motivo' && !v.comentario) throw U.claro('Cuenta el motivo en el comentario.');
        return mandar(p, c, f);
      } });
    function ver() {
      var v = U.valores(f); campoHora.hidden = v.motivo === 'Fiché por error';
      var t = v.hora ? cercana(v.hora, e.hora, c.zona) : null, d = t && J.dia(t, c.zona);
      dia.textContent = d && d !== J.dia(e.hora, c.zona) ? 'Será ' + U.fecha(d).toLowerCase() + '.' : 'Ahora pone que la ' + (e.tipo === 'pausa' || e.tipo === 'vuelta' ? 'hora' : nombre) + ' fue a las ' + J.hora(e.hora, c.zona) + '.';
    }
    f.addEventListener('input', ver); f.addEventListener('change', ver); ver();
    return [f];
  }
  function anadir(o, c, pausas) {
    var hoy = J.dia(c.ahora(), c.zona), tipos = ['entrada', 'salida'].concat(pausas ? ['pausa', 'vuelta'] : []);
    var f = U.formulario({ boton: 'Enviar corrección', borrador: 'anadir-' + c.u, campos: [
      U.opciones('tipo', '¿Qué falta?', tipos.map(function (t) { return [t, J.TIPOS[t]]; }), o.tipo || 'salida'),
      U.campo('Día', U.entrada('dia', o.dia || hoy, 'date', { max: hoy })), U.campo('Hora', U.entrada('hora', o.hora || '', 'time')),
      U.opciones('motivo', 'Motivo', [['Olvidé fichar', 'Olvidé fichar'], ['No funcionaba el móvil', 'No funcionaba el móvil'], ['Otro motivo', 'Otro motivo']], 'Olvidé fichar'),
      U.campo('Comentario (opcional)', h('textarea', { name: 'comentario', rows: 3, maxlength: 300 })), aviso(c)],
      guardar: function (v, f) {
        if (!v.dia || !v.hora) throw U.claro('Faltan el día o la hora.');
        var t = J.instante(v.dia, v.hora, c.zona); if (isNaN(t)) throw U.claro('Revisa el día y la hora.');
        if (t > c.ahora() + 60000) throw U.claro('Esa hora aún no ha llegado.');
        if (v.motivo === 'Otro motivo' && !v.comentario) throw U.claro('Cuenta el motivo en el comentario.');
        return mandar(Object.assign(base('anadir', c), { tipo: v.tipo, hora: new Date(t).toISOString(), motivo: v.motivo, comentario: v.comentario }), c, f);
      } });
    return [f];
  }

  // Junta lo bajado con lo que espera en el móvil. Lo repetido, una vez (manda lo último).
  function juntar(partes, cola, yo) {
    var F = {}, C = {};
    partes.forEach(function (p) { if (!p) return; (p.fichajes || []).forEach(function (f) { F[f.id] = f; }); (p.correcciones || []).forEach(function (x) { C[x.id] = x; }); });
    (cola || []).forEach(function (x) {
      if (x.k === 'fichar' && !F[x.id]) F[x.id] = { id: x.id, u: yo.id, tipo: x.p.tipo, hora: x.p.hora_movil, avisos: [], sin_red: true, por_enviar: true };
      if (x.k === 'corregir' && !C[x.id]) C[x.id] = Object.assign({}, x.p, { u: x.p.usuario_id || yo.id, estado: 'pendiente', pedida_id: yo.id, pedida_por: yo.nombre, pedida_at: x.p.pedida, por_enviar: true });
      if (x.k === 'resolver' && C[x.p.p_id] && C[x.p.p_id].estado === 'pendiente') C[x.p.p_id] = Object.assign({}, C[x.p.p_id], { estado: x.p.p_aprobar ? 'aprobada' : 'rechazada', resuelta_por: yo.nombre, resuelta_at: new Date(x.t).toISOString(), respuesta: x.p.p_respuesta });
    });
    return { fichajes: Object.keys(F).map(function (k) { return F[k]; }), correcciones: Object.keys(C).map(function (k) { return C[k]; }) };
  }
  function cabecera(titulo, sub) { return h('header', { clase: 'cab-pantalla' }, h('button', { type: 'button', clase: 'atras', 'aria-label': 'Atrás', onclick: U.atras }, U.ic('izq', 22)), h('span', {}, h('h1', { texto: titulo }), sub ? h('small', { texto: sub }) : null)); }
  // Cuándo se bajó lo que se ve: «hoy a las 8:15» o «del 24 dic a las 8:15».
  function cuando(t, zona) { var d = J.dia(t, zona); return (d === J.dia(Date.now(), zona) ? 'de hoy a las ' : 'del ' + U.fechaCorta(d) + ' a las ') + J.hora(t, zona); }

  raiz.FichajeRegistro = { pildora: pildora, rango: rango, titulo: titulo, lista: lista, detalle: detalle, corregir: corregir, anadir: anadir, juntar: juntar, cabecera: cabecera, cuando: cuando, horaDe: horaDe, textoCorreccion: textoCorreccion, avisosDe: avisosDe };
})(this);
