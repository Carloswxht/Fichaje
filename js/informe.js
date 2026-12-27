/* Fichaje · el registro de jornada en PDF y en hoja de cálculo. Lo mismo para el PDF que descarga cada persona y para el
   «Informe para la Inspección»: cada fichaje corregido sale con su hora original, y lo que no cuenta también sale.
   d = { empresa: {nombre, titular, nif}, marca, zona, desde, hasta, ahora, titulo, personas: [{id, nombre, email, baja}], registro } */
(function (raiz) {
  'use strict';
  var J = raiz.FichajeJornada, U = raiz.FichajeUI, R = raiz.FichajeRegistro;
  function fechaNum(d) { return d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); }
  function cuandoFue(iso, zona) { var t = Date.parse(iso); return fechaNum(J.dia(t, zona)) + ' ' + J.hora(t, zona); }

  // Las notas de una fila: qué se corrigió (con la hora original), quién lo pidió y quién lo aprobó.
  function notas(f, zona) {
    var c = { zona: zona }, r = f.j ? f.j.revisar.map(function (t) { return 'A revisar: ' + t.toLowerCase() + '.'; }) : [];
    f.eventos.forEach(function (e) {
      var de = J.TIPOS[e.tipo] + (e.original ? ' ' + R.horaDe(e.original, c, f.dia) : ' ' + R.horaDe(e.hora, c, f.dia));
      e.correcciones.forEach(function (k) {
        var h = k.hora ? R.horaDe(Date.parse(k.hora), c, f.dia) : '';
        var que = k.clase === 'anadir' ? { pendiente: 'añadida después, sin aprobar: no cuenta', aprobada: 'añadida después', rechazada: 'añadida después y rechazada: no cuenta' }[k.estado]
          : k.clase === 'anular' ? { pendiente: 'se pide que no cuente, sin aprobar', aprobada: 'no cuenta (fichada por error)', rechazada: 'se pidió que no contara, rechazado' }[k.estado]
          : { pendiente: 'se pide cambiarla a ' + h + ', sin aprobar', aprobada: 'corregida a ' + h, rechazada: 'se pidió cambiarla a ' + h + ', rechazado' }[k.estado];
        r.push(de + (k.clase === 'anadir' ? ' ' : ' (original): ') + que + '. Motivo: ' + k.motivo + (k.comentario ? ' («' + k.comentario.replace(/[.\s]+$/, '') + '»)' : '') + '. Pedida por ' + (k.pedida_por || '—') + ' el ' + cuandoFue(k.pedida_at, zona) +
          (k.resuelta_at ? '; ' + (k.estado === 'aprobada' ? 'aprobada' : 'rechazada') + ' por ' + (k.resuelta_por || '—') + ' el ' + cuandoFue(k.resuelta_at, zona) : '') + '.');
      });
      R.avisosDe(e).filter(function (t) { return !/^Ubicación|^Sin ubicación/.test(t); }).forEach(function (t) { r.push(de + ': ' + t.charAt(0).toLowerCase() + t.slice(1)); });
    });
    return r;
  }
  function deCada(d) {
    return d.personas.map(function (p) {
      var fs = J.filas(d.registro, p.id, d.desde, d.hasta, d.zona, d.ahora), dias = {};
      fs.forEach(function (f) { if (f.j) dias[f.dia] = 1; });
      return { p: p, filas: fs, dias: Object.keys(dias).length, total: J.total(fs.map(function (f) { return f.j; }).filter(Boolean)) };
    });
  }
  function celdas(f, zona) {
    var j = f.j, c = { zona: zona };
    return { entrada: j && j.entrada ? J.hora(j.entrada, zona) : '—', salida: j && j.salida ? R.horaDe(j.salida, c, f.dia) : j && j.abierta && !j.larga ? 'en curso' : '—', pausa: j && j.pausado >= 60000 ? J.duracion(j.pausado) : '—',
      total: j && j.entrada && (j.salida || (j.abierta && !j.larga)) ? J.duracion(j.trabajado) : '—' };
  }

  async function pdf(d) {
    var P = raiz.FichajePDF, M = P.MAR, ANCHO = P.AN - 2 * M, logo = await P.cargarLogo(d.marca && d.marca.logo), pags = [], g = null, y = 0;
    var tinta = P.rgb('#101828'), gris = P.rgb('#475467'), raya = P.rgb('#E4E7EC'), color = P.rgb(raiz.FichajeMarca.contrasteBlanco((d.marca || {}).color || '#0F3D5E') >= 4.5 ? d.marca.color : '#0F3D5E');
    var COL = [[M, 'Día'], [M + 88, 'Entrada'], [M + 134, 'Salida'], [M + 206, 'Pausas'], [M + 262, 'Trabajado'], [M + 326, 'Observaciones']], notaAncho = P.AN - M - COL[5][0];
    function pagina(p) {
      g = new P.Pagina(); pags.push(g);
      g.rect(0, 0, P.AN, 8, color);
      var x = M; if (logo) { g.imagen(M, 26, 40, 40); x += 52; }
      g.texto(P.recorta(d.empresa.titular || d.empresa.nombre, true, 13, 250), x, 42, 13, tinta, true);
      g.texto([d.empresa.titular && d.empresa.titular !== d.empresa.nombre ? d.empresa.nombre : null, d.empresa.nif ? 'NIF ' + d.empresa.nif : null].filter(Boolean).join(' · ') || 'Registro de jornada', x, 57, 9, gris);
      g.texto(d.titulo, P.AN - M, 42, 12, tinta, true, 'd');
      g.texto('Del ' + fechaNum(d.desde) + ' al ' + fechaNum(d.hasta), P.AN - M, 57, 9, gris, false, 'd');
      y = 92;
      if (p) {
        g.texto(P.recorta(p.p.nombre, true, 14, 330), M, y, 14, tinta, true); g.texto('Total: ' + J.duracion(p.total), P.AN - M, y, 12, tinta, true, 'd');
        g.texto((p.p.baja ? 'De baja · ' : '') + p.dias + (p.dias === 1 ? ' día con fichajes' : ' días con fichajes'), M, y + 14, 9, gris); y += 34;
        COL.forEach(function (c) { g.texto(c[1], c[0], y, 8, gris, true); }); y += 6; g.linea(M, y, P.AN - M, y, raya); y += 14;
      }
    }
    deCada(d).forEach(function (p) {
      pagina(p);
      if (!p.filas.length) g.texto('Sin fichajes en estas fechas.', M, y, 10, gris);
      p.filas.forEach(function (f) {
        var c = celdas(f, d.zona), ls = []; notas(f, d.zona).forEach(function (t) { ls = ls.concat(P.partir(t, false, 7.5, notaAncho)); });
        var alto = Math.max(16, ls.length * 9.5 + 7);
        if (y + Math.min(alto, 200) > P.AL - 60) pagina(p);
        var q = U.partesDe(f.dia); g.texto(q.s.slice(0, 3) + ' ' + fechaNum(f.dia), COL[0][0], y, 9, tinta);
        g.texto(c.entrada, COL[1][0], y, 9, tinta); g.texto(c.salida, COL[2][0], y, 9, tinta); g.texto(c.pausa, COL[3][0], y, 9, tinta); g.texto(c.total, COL[4][0], y, 9, tinta, true);
        var yn = y; ls.forEach(function (l) { if (yn > P.AL - 56) { pagina(p); yn = y; } g.texto(l, COL[5][0], yn, 7.5, gris); yn += 9.5; });
        y = Math.max(y + 16, yn + 7); g.linea(M, y - 11, P.AN - M, y - 11, raya, 0.4);
      });
    });
    if (!pags.length) { pagina(null); g.texto('Sin personas en estas fechas.', M, y, 10, gris); }
    var pie = 'Sacado el ' + fechaNum(J.dia(d.ahora, d.zona)) + ' a las ' + J.hora(d.ahora, d.zona) + '. Horas de ' + d.zona.replace('_', ' ') + '. Los días que no salen no tienen fichajes.';
    pags.forEach(function (x, i) { x.texto(pie, M, P.AL - 30, 7.5, gris); x.texto('Fichaje, de autonomIA Lab · ' + (i + 1) + ' de ' + pags.length, P.AN - M, P.AL - 30, 7.5, gris, false, 'd'); });
    return P.armar(pags, logo);
  }

  function excel(d) {
    var b = function (t) { return { v: t, b: true }; }, horas = function (ms) { return { v: Math.round(ms / 36000) / 100 }; }, cada = deCada(d), z = d.zona;
    var res = [[{ v: d.titulo, t: true }], ['Empresa', d.empresa.nombre], ['Titular', d.empresa.titular || ''], ['NIF', d.empresa.nif || ''], ['Desde', fechaNum(d.desde)], ['Hasta', fechaNum(d.hasta)], ['Zona horaria', z], ['Sacado el', fechaNum(J.dia(d.ahora, z)) + ' ' + J.hora(d.ahora, z)], [], [b('Persona'), b('Correo'), b('Estado'), b('Días con fichajes'), b('Horas trabajadas'), b('En horas y minutos')]];
    var jor = [[b('Persona'), b('Fecha'), b('Día'), b('Entrada'), b('Salida'), b('Pausas'), b('Trabajado'), b('Horas'), b('Observaciones')]];
    var fic = [[b('Persona'), b('Tipo'), b('Fecha que cuenta'), b('Hora que cuenta'), b('Hora original'), b('Hora del móvil'), b('Llegada a la base'), b('Sin conexión'), b('¿Cuenta?'), b('Avisos'), b('Latitud'), b('Longitud'), b('Precisión (m)'), b('Identificador')]];
    var cor = [[b('Persona'), b('Qué se pide'), b('Fichaje'), b('Hora original'), b('Hora nueva'), b('Motivo'), b('Comentario'), b('Pedida por'), b('Pedida el'), b('Estado'), b('Resuelta por'), b('Resuelta el'), b('Respuesta'), b('Identificador del fichaje')]];
    cada.forEach(function (p) {
      res.push([p.p.nombre, p.p.email || '', p.p.baja ? 'De baja' : 'De alta', p.dias, horas(p.total), J.duracion(p.total)]);
      p.filas.forEach(function (f) {
        var c = celdas(f, z), sirve = c.total !== '—';
        jor.push([p.p.nombre, fechaNum(f.dia), U.partesDe(f.dia).s, c.entrada, c.salida, c.pausa, c.total, sirve ? horas(f.j.trabajado) : '', notas(f, z).join(' ')]);
        f.eventos.forEach(function (e) {
          var o = e.fichaje || {}, dia = J.dia(e.hora, z);
          fic.push([p.p.nombre, J.TIPOS[e.tipo], fechaNum(dia), J.horaLarga(e.hora, z), e.original ? cuandoFue(o.hora, z) : 'Añadida después', o.hora_movil ? cuandoFue(o.hora_movil, z) : '', o.hora_base ? cuandoFue(o.hora_base, z) : '', o.sin_red ? 'Sí' : 'No', J.cuenta(e) ? 'Sí' : 'No',
            R.avisosDe(e).join(' '), o.lat != null ? String(o.lat) : '', o.lng != null ? String(o.lng) : '', o.precision != null ? o.precision : '', e.id]);
          e.correcciones.forEach(function (k) {
            cor.push([p.p.nombre, { hora: 'Cambiar la hora', anadir: 'Añadir un fichaje olvidado', anular: 'Que no cuente' }[k.clase], J.TIPOS[e.tipo], e.original ? cuandoFue(o.hora, z) : '', k.hora ? cuandoFue(k.hora, z) : '', k.motivo, k.comentario || '', k.pedida_por || '', cuandoFue(k.pedida_at, z),
              { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'Rechazada' }[k.estado], k.resuelta_por || '', k.resuelta_at ? cuandoFue(k.resuelta_at, z) : '', k.respuesta || '', k.clase === 'anadir' ? k.id : k.de]);
          });
        });
      });
    });
    return raiz.FichajeExcel.libro([{ nombre: 'Resumen', filas: res, anchos: [28, 30, 12, 18, 18, 20] }, { nombre: 'Jornadas', filas: jor, anchos: [26, 12, 12, 10, 16, 12, 14, 9, 90] },
      { nombre: 'Fichajes', filas: fic, anchos: [26, 20, 16, 16, 18, 18, 18, 13, 10, 50, 12, 12, 13, 38] }, { nombre: 'Correcciones', filas: cor, anchos: [26, 26, 20, 18, 18, 26, 40, 24, 18, 12, 24, 18, 40, 38] }]);
  }
  function nombreArchivo(d, ext) {
    var limpio = function (t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase(); };
    return ['registro-jornada', limpio(d.personas.length === 1 ? d.personas[0].nombre : d.empresa.nombre), d.desde, d.hasta].filter(Boolean).join('_') + '.' + ext;
  }
  async function bajarPDF(d) { U.bajar(await pdf(d), nombreArchivo(d, 'pdf'), 'application/pdf'); }
  function bajarExcel(d) { U.bajar(excel(d), nombreArchivo(d, 'xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
  raiz.FichajeInforme = { pdf: pdf, excel: excel, bajarPDF: bajarPDF, bajarExcel: bajarExcel, notas: notas };
})(this);
