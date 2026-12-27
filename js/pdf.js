/* Fichaje · un PDF pequeño hecho a mano en el móvil, sin librerías de fuera (el motor de Turnos): A4, letra Helvetica. */
(function (raiz) {
  'use strict';
  var AN = 595.28, AL = 841.89, MAR = 42;

  // Anchos de Helvetica y Helvetica-Bold (milésimas), del 32 al 126.
  var W1 = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
  var W2 = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
  var ESPECIALES = { '\u2013': 0x96, '\u2014': 0x97, '\u20ac': 0x80, '\u2018': 0x91, '\u2019': 0x92, '\u201c': 0x93, '\u201d': 0x94, '\u2026': 0x85, '\u2022': 0x95 };

  // Texto → bytes WinAnsi (como cadena de códigos 0–255).
  function ansi(s) {
    var o = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i), ch = s.charAt(i);
      if (ESPECIALES[ch]) o += String.fromCharCode(ESPECIALES[ch]);
      else if (c < 256 && !(c >= 0x80 && c < 0xa0)) o += ch;
      else o += '?';
    }
    return o;
  }
  function base(ch) { return ch.normalize ? ch.normalize('NFD').charAt(0) : ch; }
  function ancho(s, negrita, tam) {
    var t = 0, tabla = negrita ? W2 : W1;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 32 || c > 126) { var b = base(s.charAt(i)).charCodeAt(0); c = b >= 32 && b <= 126 ? b : 110; }
      t += tabla[c - 32];
    }
    return t * tam / 1000;
  }
  function esc(s) { return ansi(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }
  function rgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    var n = parseInt(m ? m[1] : '0F3D5E', 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  function mezcla(c, blanco) { return c.map(function (x) { return x + (1 - x) * blanco; }); }
  function n3(x) { return (Math.round(x * 1000) / 1000).toString(); }
  function col(c) { return c.map(n3).join(' '); }
  function recorta(s, negrita, tam, max) {
    if (ancho(s, negrita, tam) <= max) return s;
    while (s.length > 1 && ancho(s + '…', negrita, tam) > max) s = s.slice(0, -1);
    return s.replace(/\s+$/, '') + '…';
  }
  function partir(s, negrita, tam, max) {
    var pal = s.split(' '), lineas = [], l = '';
    pal.forEach(function (p) { var x = l ? l + ' ' + p : p; if (ancho(x, negrita, tam) > max && l) { lineas.push(l); l = p; } else l = x; });
    if (l) lineas.push(l);
    return lineas;
  }

  // Una página: órdenes de dibujo con «y» desde arriba.
  function Pagina() { this.o = []; }
  Pagina.prototype.rect = function (x, y, w, h, relleno, borde, grosor) {
    if (relleno) this.o.push(col(relleno) + ' rg ' + n3(x) + ' ' + n3(AL - y - h) + ' ' + n3(w) + ' ' + n3(h) + ' re f');
    if (borde) this.o.push(n3(grosor || 0.75) + ' w ' + col(borde) + ' RG ' + n3(x) + ' ' + n3(AL - y - h) + ' ' + n3(w) + ' ' + n3(h) + ' re S');
  };
  Pagina.prototype.linea = function (x1, y1, x2, y2, c, grosor) {
    this.o.push(n3(grosor || 0.6) + ' w ' + col(c) + ' RG ' + n3(x1) + ' ' + n3(AL - y1) + ' m ' + n3(x2) + ' ' + n3(AL - y2) + ' l S');
  };
  // alinear: 'i' izquierda, 'd' derecha (x es el borde derecho), 'c' centro.
  Pagina.prototype.texto = function (s, x, y, tam, c, negrita, alinear, espacio) {
    s = String(s);
    var w = ancho(s, negrita, tam) + (espacio ? espacio * Math.max(0, s.length - 1) : 0);
    if (alinear === 'd') x -= w; else if (alinear === 'c') x -= w / 2;
    this.o.push('BT /' + (negrita ? 'F2' : 'F1') + ' ' + n3(tam) + ' Tf ' + col(c) + ' rg ' + (espacio ? n3(espacio) + ' Tc ' : '') + n3(x) + ' ' + n3(AL - y) + ' Td (' + esc(s) + ') Tj' + (espacio ? ' 0 Tc' : '') + ' ET');
  };
  Pagina.prototype.imagen = function (x, y, w, h) { this.o.push('q ' + n3(w) + ' 0 0 ' + n3(h) + ' ' + n3(x) + ' ' + n3(AL - y - h) + ' cm /Im1 Do Q'); };

  // Reúne las páginas en un PDF (Uint8Array).
  function armar(paginas, logo) {
    var objs = [];   // cada uno: cadena binaria (códigos 0–255)
    var nPag = paginas.length, primeraPag = logo ? 6 : 5;
    var kids = [];
    for (var i = 0; i < nPag; i++) kids.push((primeraPag + i * 2) + ' 0 R');
    objs.push('<< /Type /Catalog /Pages 2 0 R >>');
    objs.push('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + nPag + ' >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    if (logo) {
      var bin = ''; for (var k = 0; k < logo.bytes.length; k++) bin += String.fromCharCode(logo.bytes[k]);
      objs.push('<< /Type /XObject /Subtype /Image /Width ' + logo.w + ' /Height ' + logo.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + bin.length + ' >>\nstream\n' + bin + '\nendstream');
    }
    var recursos = '<< /Font << /F1 3 0 R /F2 4 0 R >>' + (logo ? ' /XObject << /Im1 5 0 R >>' : '') + ' >>';
    paginas.forEach(function (p, i) {
      var cont = p.o.join('\n');
      objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + AN + ' ' + AL + '] /Resources ' + recursos + ' /Contents ' + (primeraPag + i * 2 + 1) + ' 0 R >>');
      objs.push('<< /Length ' + cont.length + ' >>\nstream\n' + cont + '\nendstream');
    });
    var s = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n', pos = [];
    objs.forEach(function (o, i) { pos.push(s.length); s += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = s.length;
    s += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    pos.forEach(function (p) { s += ('0000000000' + p).slice(-10) + ' 00000 n \n'; });
    s += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    var out = new Uint8Array(s.length);
    for (var j = 0; j < s.length; j++) out[j] = s.charCodeAt(j) & 255;
    return out;
  }

  // Logo → JPEG sobre fondo blanco (el PDF no necesita transparencias). Si no se puede leer, sin logo.
  function cargarLogo(url) {
    return new Promise(function (ok) {
      if (!url || !/^https?:|^blob:/.test(url)) return ok(null);
      var img = new Image(); img.crossOrigin = 'anonymous';
      var fin = setTimeout(function () { ok(null); }, 6000);
      img.onload = function () {
        clearTimeout(fin);
        try {
          var lado = 240, cv = document.createElement('canvas'); cv.width = lado; cv.height = lado;
          var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, lado, lado);
          var e = Math.min(lado / img.naturalWidth, lado / img.naturalHeight), w = img.naturalWidth * e, hh = img.naturalHeight * e;
          cx.drawImage(img, (lado - w) / 2, (lado - hh) / 2, w, hh);
          var b64 = cv.toDataURL('image/jpeg', 0.9).split(',')[1], bin = atob(b64), by = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) by[i] = bin.charCodeAt(i);
          ok({ bytes: by, w: lado, h: lado });
        } catch (er) { ok(null); }
      };
      img.onerror = function () { clearTimeout(fin); ok(null); };
      img.src = url;
    });
  }

  raiz.FichajePDF = { AN: AN, AL: AL, MAR: MAR, Pagina: Pagina, armar: armar, cargarLogo: cargarLogo, ancho: ancho, partir: partir, recorta: recorta, rgb: rgb, mezcla: mezcla };
})(this);
