/* Fichaje · la cola de lo hecho sin conexión (bases v28). Todo lo que se ficha se escribe PRIMERO en el móvil y luego se manda.
   · Cada cosa lleva un identificador único puesto aquí: aunque se mande diez veces, la base la guarda una.
   · Se manda en orden, sola, al volver la red, al abrir la app y cada medio minuto mientras quede algo.
   · Va por persona: si en el móvil entra otra, la cola de la primera espera a que ella vuelva.
   · Lo que la base rechaza no se tira: queda en «No se ha podido guardar», a la vista. */
(function (raiz) {
  'use strict';
  var B = raiz.FichajeBase, persona = null, enviando = null, avisa = function () {}, caducada = function () {};
  var FUNCION = { fichar: 'fichar_fichaje', corregir: 'pedir_correccion_fichaje', resolver: 'resolver_correccion_fichaje' };
  function llave(que) { return 'fichaje-' + que + '-' + persona; }
  function leer(que) { try { return JSON.parse(localStorage.getItem(llave(que)) || '[]'); } catch (e) { return []; } }
  function poner(que, l) { if (l.length) localStorage.setItem(llave(que), JSON.stringify(l)); else localStorage.removeItem(llave(que)); }
  function uuid() {
    if (raiz.crypto.randomUUID) return raiz.crypto.randomUUID();
    var b = raiz.crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    var x = Array.from(b, function (n) { return n.toString(16).padStart(2, '0'); }).join('');
    return [x.slice(0, 8), x.slice(8, 12), x.slice(12, 16), x.slice(16, 20), x.slice(20)].join('-');
  }
  function quitar(id) { poner('cola', leer('cola').filter(function (x) { return x.id !== id; })); }
  function cambiar(id, fn) { poner('cola', leer('cola').map(function (x) { if (x.id === id) fn(x); return x; })); }

  // «sin_red» nace a true y solo el primer envío, hecho en el momento, dice que no: si la app se cierra a medias, al mandarlo
  // más tarde cuenta la hora del móvil y no la de llegada.
  async function mandarUno(x, alMomento) {
    var args;
    if (x.k === 'fichar') args = { p: Object.assign({}, x.p, { sin_red: !alMomento, enviado: new Date().toISOString() }) };
    else if (x.k === 'corregir') args = { p: x.p };
    else args = x.p;
    return B.llamar(FUNCION[x.k], args);
  }
  function definitivo(e) { return !B.sinRed(e) && /^[A-Z_]{4,}$/.test(e.message || '') && e.message !== 'SESION_CADUCADA'; }

  // Un turno cada vez: nunca dos envíos a la vez desde esta página.
  function enFila(fn) { var antes = enviando || Promise.resolve(); var p = antes.then(fn, fn); enviando = p; p.finally(function () { if (enviando === p) enviando = null; }).catch(function () {}); return p; }

  // Apunta algo y lo intenta mandar ya. Devuelve { guardado: respuesta } o { espera: true }; si la base lo rechaza en el momento, el error.
  // esperar: promesa con datos que aún pueden llegar (la ubicación), como mucho unos segundos.
  function apuntar(k, p, esperar) {
    var x = { id: p.id || p.p_id || uuid(), k: k, p: p, t: Date.now() }, enMovil = true;
    try { poner('cola', leer('cola').concat([x])); } catch (e) { enMovil = false; }   // móvil sin sitio: solo vale si llega a la base
    avisa();
    return enFila(async function () {
      if (esperar) { var mas = await esperar; if (mas) { Object.assign(x.p, mas); if (enMovil) try { cambiar(x.id, function (y) { Object.assign(y.p, mas); }); } catch (e) { /* nada */ } } }
      if (leer('cola').some(function (y) { return y.id !== x.id; })) await vaciar();   // primero lo que ya esperaba, en orden
      if (enMovil && !leer('cola').some(function (y) { return y.id === x.id; })) return { guardado: true };
      if (enMovil && leer('cola')[0].id !== x.id) return { espera: true };
      try { var r = await mandarUno(x, Date.now() - x.t < 20000); quitar(x.id); avisa(r, x); return { guardado: r }; }
      catch (e) {
        if (definitivo(e)) { quitar(x.id); avisa(); throw e; }
        if (!enMovil) throw new Error('SIN_SITIO');
        if (e.message === 'SESION_CADUCADA') caducada();
        avisa(); return { espera: true };
      }
    });
  }
  async function vaciar() {
    var hechos = 0;
    while (persona) {
      var x = leer('cola')[0]; if (!x) break;
      var de = persona;
      try { var r = await mandarUno(x, false); if (persona !== de) return hechos; quitar(x.id); hechos++; avisa(r, x); }
      catch (e) {
        if (!definitivo(e)) { if (e.message === 'SESION_CADUCADA') caducada(); break; }
        poner('rechazados', leer('rechazados').concat([Object.assign(x, { error: e.message })])); quitar(x.id); avisa();
      }
    }
    return hechos;
  }
  // Manda lo que espera. Entre dos pestañas, una sola (y si no, da igual: el identificador evita repetidos).
  function mandar() {
    if (!persona || !leer('cola').length) return Promise.resolve(0);
    return enFila(function () { return navigator.locks ? navigator.locks.request('fichaje-cola', vaciar) : vaciar(); });
  }
  raiz.addEventListener('online', mandar);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) mandar(); });
  setInterval(function () { if (!document.hidden && !enviando) mandar(); }, 30000);

  raiz.FichajeCola = { uuid: uuid, apuntar: apuntar, mandar: mandar, ocupada: function () { return !!enviando; },
    de: function (id, alCambiar, alCaducar) { persona = id; avisa = alCambiar || function () {}; caducada = alCaducar || function () {}; },
    pendientes: function () { return persona ? leer('cola') : []; }, rechazados: function () { return persona ? leer('rechazados') : []; },
    quitarRechazado: function (id) { poner('rechazados', leer('rechazados').filter(function (x) { return x.id !== id; })); avisa(); } };
})(this);
