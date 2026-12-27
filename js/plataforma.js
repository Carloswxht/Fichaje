/* Fichaje · panel de plataforma de autonomIA Lab (solo la cuenta de plataforma): empresas, opciones y enlaces. Sesión aparte. */
(function (raiz) {
  'use strict';
  var U = raiz.FichajeUI, B = raiz.FichajeBase, M = raiz.FichajeMarca, E = raiz.FichajeEntrar, R = raiz.FichajeRegistro, h = U.h, $ = U.$, vista = $('vista'), LLAVE = 'fichaje-plataforma';
  var MARCA = { nombre: 'Fichaje · plataforma', color: '#3B82F6' }, yo = null, lista = null, t = 0, sinRed = false, caducada = false;
  function leer() { try { return JSON.parse(localStorage.getItem(LLAVE) || 'null'); } catch (e) { return null; } }
  function guardar() { try { localStorage.setItem(LLAVE, JSON.stringify({ yo: yo, lista: lista, t: t })); } catch (e) { /* nada */ } }
  function una(id) { return (lista || []).filter(function (e) { return e.id === id; })[0]; }
  function poner(e) { lista = (lista || []).filter(function (x) { return x.id !== e.id; }).concat([e]).sort(function (a, b) { return b.activo - a.activo || a.nombre.localeCompare(b.nombre, 'es'); }); guardar(); }
  var ZONA = Intl.DateTimeFormat().resolvedOptions().timeZone;
  async function alDia() {
    if (!yo) return;
    try { lista = await B.llamar('plataforma_empresas_fichaje'); t = Date.now(); sinRed = caducada = false; guardar(); }
    catch (e) { if (e.message === 'SESION_CADUCADA') caducada = true; else if (B.sinRed(e)) sinRed = true; else U.avisar(B.mensaje(e)); }
    U.repintar();
  }
  function enlaces(e) { return [['App del equipo', location.origin + '/?e=' + e.slug], ['Panel del dueño', location.origin + '/panel/?e=' + e.slug]]; }
  function cab() {
    return h('header', { clase: 'cab-lab' }, h('img', { src: '/icons/icono-192.png', alt: '', width: 44, height: 44 }),
      h('span', { clase: 'cab-app' }, h('b', { texto: 'Fichaje' }), h('small', { texto: 'Tu plataforma' })),
      h('span', { clase: 'cab-marca' }, h('span', { clase: 'corchetes', 'aria-label': 'autonomIA Lab', texto: '[autonomIA Lab]' }), h('span', { clase: 'mono', texto: 'v' + document.documentElement.dataset.version })));
  }
  function banda() {
    if (caducada) return h('div', { clase: 'banda', role: 'status' }, h('span', {}, h('b', { texto: 'Tu sesión ha caducado. ' }), h('button', { type: 'button', clase: 'enlace', texto: 'Entrar', onclick: function () { yo = null; U.aRaiz(); entrar(); } })));
    return sinRed || navigator.onLine === false ? h('div', { clase: 'banda', role: 'status' }, U.ic('sinred', 18), h('span', {}, h('b', { texto: 'Sin conexión' + (t ? ' · datos ' + R.cuando(t, ZONA) : '') + '.' }), ' Para cambiar algo hace falta red.')) : null;
  }
  function pLista() {
    var l = lista || [], act = l.filter(function (e) { return e.activo; }), dato = function (x, n) { return h('div', { clase: 'dato' }, h('span', { texto: x }), h('b', { clase: 'num', texto: String(n) })); };
    vista.append(h('main', { clase: 'cuerpo' }, h('h1', { texto: 'Empresas que usan Fichaje' }), h('p', { clase: 'nota', texto: 'Aquí das de alta a las empresas cuyo personal ficha la entrada y la salida. Tus otras apps tienen su propia plataforma.' }), h('div', { clase: 'datos' }, dato('De alta', act.length), dato('Personas que fichan', act.reduce(function (s, e) { return s + e.personas; }, 0)), dato('Fallos (7 días)', l.reduce(function (s, e) { return s + e.errores_semana; }, 0))),
      h('button', { type: 'button', clase: 'btn', id: 'alta', onclick: function () { U.ir('alta'); } }, U.ic('mas', 18), 'Dar de alta una empresa'),
      lista ? l.length ? h('section', { clase: 'tarjeta lista' }, l.map(function (e) { return h('button', { type: 'button', clase: 'fila', 'data-slug': e.slug, onclick: function () { U.ir('empresa', { id: e.id }); } }, M.avatar(e.marca), h('span', { clase: 'fila-izq' }, h('b', { texto: e.nombre }), h('small', { texto: e.slug + ' · ' + (e.personas === 1 ? '1 persona' : e.personas + ' personas') })), R.pildora(e.activo ? 'verde' : 'rojo', e.activo ? 'De alta' : 'De baja')); })) : h('p', { clase: 'vacio', texto: 'Aún no hay ninguna empresa.' }) : h('p', { clase: 'vacio', texto: sinRed ? 'Aún no hay nada guardado aquí.' : 'Cargando…' }),
      h('button', { type: 'button', clase: 'enlace', id: 'salir', texto: 'Cerrar sesión', onclick: async function () { if (await U.preguntar({ titulo: '¿Cerrar la sesión?', si: 'Cerrar sesión' })) fuera(null); } })));
  }
  function aSlug(n) { return String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, ''); }
  function pAlta() {
    var nombre = U.entrada('nombre', '', 'text', { maxlength: 60 }), slug = U.entrada('slug', '', 'text', { maxlength: 40, autocapitalize: 'none', spellcheck: 'false' }), tocado = false;
    var f = U.formulario({ boton: 'Dar de alta', borrador: 'empresa', campos: [U.campo('Nombre de la empresa', nombre), U.campo('Dirección corta', slug, 'Va en sus enlaces. No se podrá cambiar.'), U.campo('Nombre del dueño', U.entrada('dueno', '', 'text', { maxlength: 60 })), U.campo('Correo del dueño', U.correo('email'), 'Para entrar con Google, su Gmail de verdad (sin «+»).')],
      guardar: async function (v, f) {
        if (!v.nombre || !v.slug || !v.dueno || !B.limpiarCorreo(v.email)) throw U.claro('Rellena los cuatro datos.');
        var e = await B.llamar('plataforma_alta_empresa_fichaje', { p_datos: { nombre: v.nombre, slug: v.slug.toLowerCase(), dueno: v.dueno, email: B.limpiarCorreo(v.email) } });
        poner(e); f.descartar(); U.cerrar('Empresa dada de alta.'); setTimeout(function () { U.ir('empresa', { id: e.id }); }, 60);
      } });
    tocado = !!slug.value; slug.addEventListener('input', function () { tocado = true; }); nombre.addEventListener('input', function () { if (!tocado) slug.value = aSlug(nombre.value); });
    vista.append(R.cabecera('Nueva empresa', 'En Fichaje'), h('main', { clase: 'cuerpo' }, f));
  }
  function pEmpresa(o) {
    var e = una(o.id); if (!e) { vista.append(R.cabecera('Empresa'), h('main', { clase: 'cuerpo' }, h('p', { clase: 'vacio', texto: 'No encontrada.' }))); return; }
    var op = [['pausas', 'Pausas', 'Fichar el principio y el final de cada pausa.'], ['ubicacion', 'Guardar la ubicación al fichar', 'Solo en ese momento. Quien no da permiso, ficha igual.'], ['solo_local', 'Fichar solo desde la conexión del local', 'El dueño la añade en su panel, estando en el local.']];
    var enviar = async function (q, bien) { try { poner(await B.llamar('plataforma_guardar_empresa_fichaje', { p_id: e.id, p: q })); U.repintar(); U.avisar(bien); } catch (x) { U.repintar(); U.avisar(B.mensaje(x)); } };
    vista.append(R.cabecera(e.nombre, e.activo ? 'De alta' : 'De baja'), h('main', { clase: 'cuerpo' },
      h('section', { clase: 'tarjeta' }, h('h2', { texto: 'Enlaces' }), enlaces(e).map(function (x) { return h('div', { clase: 'enlace-empresa' }, h('span', {}, h('b', { texto: x[0] }), h('code', { texto: x[1] }))); }),
        h('button', { type: 'button', clase: 'btn', id: 'copiar', texto: 'Copiar enlaces', onclick: function () { U.copiar(enlaces(e).map(function (x) { return x[0] + ': ' + x[1]; }).join('\n'), 'Enlaces copiados.'); } })),
      h('section', { clase: 'tarjeta' }, h('h2', { texto: 'Opciones' }), op.map(function (x) { var m = U.marcar(x[0], x[1], e.opciones[x[0]], x[2]); m.firstChild.addEventListener('change', function (ev) { var q = {}; q[x[0]] = ev.target.checked; enviar({ opciones: q }, x[1] + (ev.target.checked ? ': encendida.' : ': apagada.')); }); return m; }),
        e.opciones.solo_local && !e.conexiones ? h('p', { clase: 'nota', texto: 'Aún no hay ninguna conexión añadida: se puede fichar desde cualquier sitio.' }) : null),
      h('section', { clase: 'tarjeta' }, h('h2', { texto: 'Dueño' }), h('p', { texto: e.dueno ? e.dueno.nombre + ' · ' + e.dueno.email : 'Sin dueño' }), e.dueno ? h('button', { type: 'button', clase: 'btn sec', texto: 'Mandarle el correo para su contraseña', onclick: async function () { try { await B.correoClave(e.dueno.email, enlaces(e)[1][1]); U.avisar('Correo enviado.'); } catch (x) { U.avisar(B.mensaje(x)); } } }) : null),
      h('button', { type: 'button', clase: 'btn sec', id: 'datos', texto: 'Datos, logo y color', onclick: function () { U.ir('datos', { id: e.id }); } }),
      h('button', { type: 'button', clase: 'btn ' + (e.activo ? 'rojo' : 'sec'), id: 'baja', texto: e.activo ? 'Dar de baja la empresa' : 'Volver a dar de alta', onclick: async function () {
        if (!await U.preguntar(e.activo ? { titulo: '¿Dar de baja a ' + e.nombre + '?', texto: 'Nadie de la empresa podrá entrar ni fichar. No se borra nada: se puede volver a dar de alta.', si: 'Dar de baja', peligro: true } : { titulo: '¿Volver a dar de alta a ' + e.nombre + '?', si: 'Dar de alta' })) return;
        try { poner(await B.llamar('plataforma_estado_empresa_fichaje', { p_id: e.id, p_activo: !e.activo })); U.repintar(); U.avisar('Hecho.'); } catch (x) { U.avisar(B.mensaje(x)); }
      } })));
  }
  function pDatos(o) {
    var e = una(o.id); if (!e) return pEmpresa(o);
    var a = U.aspecto(e.marca, e.nombre, e.id), f = U.formulario({ boton: 'Guardar', campos: [U.campo('Nombre de la empresa', U.entrada('nombre', e.nombre, 'text', { maxlength: 60 })), U.campo('Razón social', U.entrada('titular', e.titular || '', 'text', { maxlength: 120 }), 'Sale en el informe.'), U.campo('NIF', U.entrada('nif', e.nif || '', 'text', { maxlength: 20, autocapitalize: 'characters' })), U.campo('Correo de la empresa', U.correo('correo', e.correo || ''), 'Donde llegan las respuestas a los correos.')].concat(a.campos),
      guardar: async function (v, f) { if (!v.nombre) throw U.claro('Escribe el nombre.'); poner(await B.llamar('plataforma_guardar_empresa_fichaje', { p_id: e.id, p: { nombre: v.nombre, titular: v.titular, nif: v.nif, correo: B.limpiarCorreo(v.correo), marca: await a.valor() } })); f.descartar(); U.cerrar('Guardado.'); } });
    a.unir(f); vista.append(R.cabecera('Datos, logo y color', e.nombre), h('main', { clase: 'cuerpo' }, f));
  }
  var P = { lista: pLista, alta: pAlta, empresa: pEmpresa, datos: pDatos };
  function pintar(o) { if (!yo) return; vista.textContent = ''; vista.append(cab()); var b = banda(); if (b) vista.append(b); (P[o.p] || pLista)(o); }
  function entrar(motivo) { return E.pantalla({ marca: function () { return Promise.resolve(MARCA); }, dentro: dentro }, motivo); }
  async function fuera(motivo) { yo = lista = null; try { localStorage.removeItem(LLAVE); } catch (e) { /* nada */ } await B.cerrarSesion(); U.aRaiz(); return entrar(motivo); }
  async function dentro() {
    try { yo = await B.llamar('plataforma_yo_fichaje'); } catch (e) { if (e.message === 'SIN_PERMISO') return fuera('Esta entrada es solo para la cuenta de plataforma de autonomIA Lab.'); throw e; }
    if (!yo) return fuera(E.SIN_ACCESO); caducada = sinRed = false; guardar(); arrancar();
  }
  function arrancar() { U.empezar('lista', pintar); U.reabrir(); U.dibujar(U.donde().y); alDia(); }
  U.empezar('lista', pintar);
  raiz.addEventListener('online', alDia); raiz.addEventListener('offline', function () { sinRed = true; U.repintar(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) alDia(); });
  E.medirBarra(); E.servicio('/sw.js'); U.vigilarVersion(function () { return true; });
  E.alAbrir({ marca: function () { return Promise.resolve(MARCA); }, dentro: dentro }).then(function (r) {
    if (r === true) return; if (r && r.motivo) return entrar(r.motivo);
    var g = leer(); if (g && g.yo) { yo = g.yo; lista = g.lista; t = g.t; if (!B.haySesion()) caducada = true; arrancar(); return; }
    if (!B.haySesion()) return entrar();
    return dentro().catch(function (e) { return entrar(B.mensaje(e)); });
  });
})(this);
