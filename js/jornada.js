/* Fichaje · las cuentas: de fichajes y correcciones a jornadas y horas. Sin pantalla: lo usan la app, el panel y el informe,
   y se prueba solo (pruebas/jornada.test.js). La hora se guarda siempre en UTC y se enseña en la zona de la empresa,
   aunque el móvil esté en otra: así los cambios de hora de marzo y octubre salen bien. */
(function (raiz) {
  'use strict';
  var MIN = 60000, HORA = 3600000, LARGA = 16 * HORA, formatos = {};
  function fmt(zona) {
    return formatos[zona] || (formatos[zona] = new Intl.DateTimeFormat('en-GB', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }));
  }
  function partes(ms, zona) { var o = {}; fmt(zona).formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; }); return o; }
  function dia(ms, zona) { var p = partes(ms, zona); return p.year + '-' + p.month + '-' + p.day; }
  function hora(ms, zona) { var p = partes(ms, zona); return p.hour + ':' + p.minute; }
  function horaLarga(ms, zona) { return hora(ms, zona) + ':' + partes(ms, zona).second; }
  // «2026-12-26» y «09:00» en la zona de la empresa → instante. Dos vueltas: el desfase puede cambiar ese mismo día.
  function instante(d, h, zona) {
    var base = Date.parse(d + 'T' + h + ':00Z'), t = base;
    if (isNaN(base)) return NaN;
    for (var i = 0; i < 2; i++) { var p = partes(t, zona); t -= Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - base; }
    return t;
  }
  function sumar(d, n) { return new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10); }
  function semanaDe(d) { return new Date(d + 'T00:00:00Z').getUTCDay() || 7; }      // 1 = lunes … 7 = domingo
  function lunes(d) { return sumar(d, 1 - semanaDe(d)); }
  function finDeMes(d) { return new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).toISOString().slice(0, 10); }

  // Cada fichaje con lo que cuenta de verdad: la última corrección aprobada. El original va siempre al lado.
  function efectivos(registro) {
    var cs = (registro.correcciones || []).slice().sort(function (a, b) { return Date.parse(a.resuelta_at || a.pedida_at) - Date.parse(b.resuelta_at || b.pedida_at); });
    var todos = (registro.fichajes || []).map(function (f) {
      return { id: f.id, u: f.u, tipo: f.tipo, hora: Date.parse(f.hora), original: Date.parse(f.hora), fichaje: f, avisos: f.avisos || [], sinRed: !!f.sin_red, porEnviar: !!f.por_enviar, correcciones: [] };
    });
    cs.forEach(function (c) {
      if (c.clase === 'anadir') todos.push({ id: c.id, u: c.u, tipo: c.tipo, hora: Date.parse(c.hora), original: null, anadido: c, propuesto: c.estado === 'pendiente', rechazado: c.estado === 'rechazada', avisos: [], correcciones: [c] });
    });
    var por = {}; todos.forEach(function (e) { por[e.id] = e; });
    cs.forEach(function (c) {
      var e = c.clase !== 'anadir' && por[c.de]; if (!e) return;
      e.correcciones.push(c);
      if (c.estado === 'pendiente') e.pendiente = c;
      if (c.estado !== 'aprobada') return;
      e.corregido = c; e.anulado = c.clase === 'anular';
      if (c.clase === 'hora') e.hora = Date.parse(c.hora);
    });
    return todos.sort(function (a, b) { return a.hora - b.hora || (a.id < b.id ? -1 : 1); });
  }
  function cuenta(e) { return !e.anulado && !e.propuesto && !e.rechazado; }

  // Recorre los fichajes de UNA persona. Lo raro no se arregla ni se inventa: se marca «a revisar».
  function jornadas(eventos, zona, ahora) {
    var lista = [], j = null, pausa = null;
    function nueva(e) { j = { u: e.u, dia: dia(e.hora, zona), entrada: null, salida: null, pausas: [], eventos: [], revisar: [], trabajado: 0, pausado: 0 }; lista.push(j); }
    function acabar(hasta) {
      if (pausa) { pausa.fin = hasta; pausa = null; }
      j.pausado = j.pausas.reduce(function (s, p) { return s + Math.max(0, (p.fin || hasta) - p.ini); }, 0);
      j.trabajado = Math.max(0, hasta - j.entrada - j.pausado);
    }
    eventos.filter(cuenta).forEach(function (e) {
      if (e.tipo === 'entrada') {
        if (j) { j.revisar.push('Falta la salida'); j = null; pausa = null; }
        nueva(e); j.entrada = e.hora; j.eventos.push(e);
      } else if (!j) {
        nueva(e); j.eventos.push(e); j.revisar.push('Falta la entrada'); if (e.tipo === 'salida') j.salida = e.hora;
        j = null;
      } else {
        j.eventos.push(e);
        if (e.tipo === 'pausa') { if (pausa) j.revisar.push('Dos pausas seguidas'); else { pausa = { ini: e.hora, fin: null }; j.pausas.push(pausa); } }
        else if (e.tipo === 'vuelta') { if (pausa) { pausa.fin = e.hora; pausa = null; } else j.revisar.push('Vuelta sin pausa'); }
        else { j.salida = e.hora; acabar(e.hora); if (j.salida - j.entrada > LARGA) j.revisar.push('Jornada muy larga'); j = null; }
      }
    });
    if (j) {
      j.abierta = true; j.enPausa = !!pausa; j.pausaDesde = pausa && pausa.ini;
      var p = pausa; if (ahora > j.entrada) acabar(ahora); if (p) p.fin = null;
      if (ahora - j.entrada > LARGA) { j.larga = true; j.revisar.push('Sigue abierta desde hace mucho'); }
    }
    return lista;
  }
  function estado(js) { var u = js[js.length - 1]; return !u || !u.abierta ? 'fuera' : u.enPausa ? 'pausa' : 'trabajando'; }
  // Lo que suma en el total: una jornada sin salida no suma nada (salvo la de ahora mismo, que va contando).
  function total(js) { return js.reduce(function (s, j) { return s + (j.salida || (j.abierta && !j.larga) ? j.trabajado : 0); }, 0); }
  function duracion(ms) { var m = Math.floor(ms / MIN), h = Math.floor(m / 60); m = m % 60; return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; }

  // Filas del registro de UNA persona entre dos días: cada jornada con todo lo suyo, y lo que no cuenta (anulado, rechazado,
  // pendiente de aprobar) en su día. Es lo que enseñan la lista, el detalle y el informe: nada se queda fuera.
  function filas(registro, u, desde, hasta, zona, ahora) {
    var es = efectivos(registro).filter(function (e) { return e.u === u; }), js = jornadas(es, zona, ahora), r = [];
    js.forEach(function (j) { r.push({ dia: j.dia, j: j, eventos: j.eventos.slice() }); });
    es.filter(function (e) { return !cuenta(e); }).forEach(function (e) {
      var d = dia(e.hora, zona), f = r.filter(function (x) { return x.j && x.j.entrada && e.hora >= x.j.entrada && e.hora <= (x.j.salida || x.j.entrada + LARGA); })[0] || r.filter(function (x) { return x.dia === d; })[0];
      if (!f) { f = { dia: d, j: null, eventos: [] }; r.push(f); }
      f.eventos.push(e);
    });
    r.forEach(function (f) { f.eventos.sort(function (a, b) { return a.hora - b.hora; }); });
    return r.filter(function (f) { return f.dia >= desde && f.dia <= hasta; }).sort(function (a, b) { return a.eventos[0].hora - b.eventos[0].hora; });
  }

  // El turno puesto por el encargado para un día: [[ini, fin], …] en instantes. Vacío si ese día no trabaja.
  function turno(horario, d, zona) {
    var t = (horario || {})[semanaDe(d)], r = []; if (!t) return r;
    for (var i = 0; i + 1 < t.length; i += 2) r.push([instante(d, t[i], zona), instante(t[i + 1] <= t[i] ? sumar(d, 1) : t[i + 1] < t[0] ? sumar(d, 1) : d, t[i + 1], zona)]);
    return r;
  }
  function textoTurno(horario, d) { var t = (horario || {})[semanaDe(d)]; return !t ? '' : t.slice(0, 2).join(' – ') + (t.length > 2 ? ' y ' + t.slice(2).join(' – ') : ''); }
  function horasSemana(horario) {
    return Object.keys(horario || {}).reduce(function (s, k) {
      var t = horario[k]; for (var i = 0; i + 1 < t.length; i += 2) { var m = function (x) { return +x.slice(0, 2) * 60 + +x.slice(3); }, x = m(t[i + 1]) - m(t[i]); s += (x <= 0 ? x + 1440 : x) * MIN; } return s;
    }, 0);
  }
  var TIPOS = { entrada: 'Entrada', salida: 'Salida', pausa: 'Empieza la pausa', vuelta: 'Vuelve de la pausa' };
  var A = { MIN: MIN, HORA: HORA, partes: partes, dia: dia, hora: hora, horaLarga: horaLarga, instante: instante, sumar: sumar, semanaDe: semanaDe, lunes: lunes, finDeMes: finDeMes, efectivos: efectivos, cuenta: cuenta,
    jornadas: jornadas, filas: filas, estado: estado, total: total, duracion: duracion, turno: turno, textoTurno: textoTurno, horasSemana: horasSemana, TIPOS: TIPOS };
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else raiz.FichajeJornada = A;
})(this);
