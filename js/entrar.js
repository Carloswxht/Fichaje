/* Fichaje · entrar (Google o correo y contraseña), instalar y avisar de fallos. Lo usan la app, el panel y la plataforma.
   La forma de entrar con Google es la de Turnos (bases v29); la pantalla es de Fichaje. */
(function (raiz) {
  'use strict';
  var U = raiz.FichajeUI, B = raiz.FichajeBase, M = raiz.FichajeMarca, h = U.h;
  // La «G» de Google en sus colores (logotipo oficial, sin cambiarlo).
  var G_LOGO = '<svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.38 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  var SIN_ACCESO = 'Este correo no tiene acceso. Pide a tu empresa que te dé de alta con él, o entra con otro.';
  function aqui() { return M.conEnlace(location.origin + location.pathname); }

  // ---------- ida y vuelta de Google ----------
  // Se apunta dónde estaba la app en el historial y, al volver, se retrocede hasta ahí: las páginas de Google no quedan
  // detrás del botón «Atrás» (fallo F7).
  var IDA = 'fichaje-google';
  function irAGoogle() {
    return B.cliente.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: aqui(), queryParams: { prompt: 'select_account' }, skipBrowserRedirect: true } }).then(function (r) {
      if (r.error || !r.data || !r.data.url) throw r.error || new Error('google');
      history.pushState(null, '');
      try { sessionStorage.setItem(IDA, String(history.length)); } catch (e) { /* nada */ }
      location.replace(r.data.url);
    });
  }
  function borrarIda() {
    var n = 0; try { n = Number(sessionStorage.getItem(IDA)) || 0; sessionStorage.removeItem(IDA); } catch (e) { /* nada */ }
    return n && history.length < 50 ? history.length - n + 1 : 0;
  }
  // Si el navegador devuelve la página guardada tal cual (al volver atrás), se vuelve a abrir entera.
  raiz.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });

  // Lo que trae la dirección al abrir. Devuelve true si ya se ocupa de la pantalla; { motivo } si hay que decir algo.
  async function alAbrir(o) {
    var hs = new URLSearchParams((location.hash || '').replace(/^#/, '')), q = new URLSearchParams(location.search);
    if (hs.get('access_token') || hs.get('error') || hs.get('error_description')) {
      history.replaceState(null, '', aqui());
      var pasos = borrarIda(), motivo = null;
      if (!hs.get('access_token')) motivo = 'No se ha podido entrar con Google. Vuelve a intentarlo o usa otro método.';
      else {
        var r = await B.cliente.auth.setSession({ access_token: hs.get('access_token'), refresh_token: hs.get('refresh_token') || '' }).catch(function (e) { return { error: e }; });
        if (r.error) motivo = 'No se ha podido entrar con Google. Vuelve a intentarlo.';
      }
      if (pasos > 0) { try { if (motivo) sessionStorage.setItem('fichaje-motivo', motivo); } catch (e) { /* nada */ } history.go(-pasos); return true; }
      return motivo ? { motivo: motivo } : false;
    }
    try { var m = sessionStorage.getItem('fichaje-motivo'); if (m) { sessionStorage.removeItem('fichaje-motivo'); return { motivo: m }; } sessionStorage.removeItem(IDA); } catch (e) { /* nada */ }
    if (q.get('token_hash')) {
      var v = await B.cliente.auth.verifyOtp({ token_hash: q.get('token_hash'), type: q.get('type') || 'recovery' }).catch(function (e) { return { error: e }; });
      if (v.error && B.sinRed(v.error)) return { motivo: 'No hay conexión. Vuelve a abrir el enlace del correo cuando la tengas.' };
      history.replaceState(null, '', aqui());
      if (v.error) return { motivo: 'El enlace ha caducado o ya se usó. Pide otro con «He olvidado mi contraseña».' };
      claveNueva(o); return true;
    }
    return false;
  }

  function marco(marca, titulo, partes) {
    var v = U.$('vista'); v.textContent = ''; U.$('barra').hidden = true;
    v.appendChild(h('main', { clase: 'entrar' }, M.avatar(marca, 'grande'), h('h1', { texto: titulo }), partes, h('p', { clase: 'pie', texto: 'Fichaje, de autonomIA Lab · v' + document.documentElement.dataset.version })));
  }
  function marcaDeAhora(o) { return Promise.resolve(o.marca ? o.marca() : null).then(function (m) { return m || { nombre: 'Fichaje', color: M.AZUL }; }); }

  function claveNueva(o) {
    marcaDeAhora(o).then(function (m) {
      var clave = U.entrada('clave', '', 'password', { autocomplete: 'new-password', id: 'clave-nueva' });
      marco(m, 'Tu contraseña', [h('p', { clase: 'nota', texto: 'Elige una contraseña para entrar.' }),
        U.formulario({ suelto: true, boton: 'Guardar y entrar', campos: [U.campo('Contraseña nueva', clave, 'Al menos 8 caracteres.')], guardar: async function () {
          if (clave.value.length < 8) throw U.claro('La contraseña debe tener al menos 8 caracteres.');
          var u = await B.cliente.auth.updateUser({ password: clave.value }); if (u.error) throw u.error;
          o.dentro();
        } })]);
    });
  }

  // o = { marca: promesa con el aspecto, dentro: qué hacer al entrar, volver: si se puede seguir sin entrar }
  function pantalla(o, motivo) {
    return marcaDeAhora(o).then(function (m) {
      M.instalable(m);
      var correo = U.correo('correo'), clave = U.entrada('clave', '', 'password', { id: 'entrar-clave', autocomplete: 'current-password' });
      correo.id = 'entrar-correo';
      var f = U.formulario({ suelto: true, boton: 'Entrar', campos: [U.campo('Correo', correo), U.campo('Contraseña', clave)], guardar: async function () {
        var c = B.limpiarCorreo(correo.value); if (!c || !clave.value) throw U.claro('Escribe tu correo y tu contraseña.');
        var r = await B.cliente.auth.signInWithPassword({ email: c, password: clave.value }); if (r.error) throw r.error;
        clave.value = ''; await o.dentro();
      } });
      var olvido = h('button', { type: 'button', clase: 'enlace', texto: 'He olvidado mi contraseña', onclick: async function () {
        var c = B.limpiarCorreo(correo.value); if (!c) { f.fallo('Escribe primero tu correo arriba.'); correo.focus(); return; }
        olvido.disabled = true;
        try { await B.correoClave(c, aqui()); f.fallo(''); U.avisar('Si ese correo tiene cuenta, te llegará un mensaje para poner una contraseña nueva.'); } catch (e) { f.fallo(B.mensaje(e)); }
        olvido.disabled = false;
      } });
      var conClave = h('div', { id: 'con-clave' }, f, olvido), google = h('div', { id: 'con-google', hidden: true });
      var err = h('p', { clase: 'error', role: 'alert', hidden: !motivo, texto: motivo || '' });
      marco(m, m.nombre || 'Fichaje', [err, google, conClave, o.volver ? h('button', { type: 'button', clase: 'enlace', texto: 'Seguir sin entrar', onclick: o.volver }) : null]);
      var g = h('span', { clase: 'g' }); g.innerHTML = G_LOGO;
      function soloFormulario() { google.hidden = true; conClave.hidden = false; }
      var b = h('button', { type: 'button', clase: 'btn-google', id: 'entrar-google', onclick: function () {
        b.disabled = true; err.hidden = true;
        B.hayGoogle().then(function (si) { if (!si) { soloFormulario(); throw U.claro('Ahora no se puede entrar con Google. Usa este otro método.'); } return irAGoogle(); })
          .catch(function (e) { b.disabled = false; err.textContent = e.claro || B.mensaje(e); err.hidden = false; });
      } }, g, h('span', { texto: 'Acceder con Google' }));
      var otro = h('button', { type: 'button', clase: 'enlace', id: 'entrar-otro', texto: 'Otro método de ingreso', onclick: function () { otro.hidden = true; conClave.hidden = false; correo.focus(); } });
      google.append(b, otro);
      function conGoogle() { google.hidden = false; conClave.hidden = true; }
      if (B.pareceGoogle()) conGoogle();
      return B.hayGoogle().then(function (si) {
        if (!google.isConnected) return;
        if (!si) soloFormulario(); else if (google.hidden && !correo.value && !clave.value) conGoogle();
      });
    });
  }

  // ---------- instalar en la pantalla de inicio (bases v28, punto 6) ----------
  var pregunta = null, LUEGO = 'fichaje-instalar-luego', alPoder = null;
  raiz.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); pregunta = e; if (alPoder) alPoder(); });
  raiz.addEventListener('appinstalled', function () { pregunta = null; if (alPoder) alPoder(); });
  function instalada() { return raiz.matchMedia('(display-mode: standalone)').matches || raiz.navigator.standalone === true; }
  function pasos() {
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    return ios ? ['Abre esta página en Safari.', 'Toca el botón Compartir (el cuadrado con la flecha hacia arriba).', 'Elige «Añadir a pantalla de inicio» y toca «Añadir».']
      : ['Abre el menú del navegador (los tres puntos de arriba a la derecha).', 'Toca «Añadir a pantalla de inicio» o «Instalar aplicación».', 'Confirma con «Instalar».'];
  }
  function instalar() {
    if (pregunta) { var p = pregunta; pregunta = null; p.prompt(); return; }
    U.abrirHoja('Ponla en tu pantalla de inicio', h('div', {}, h('ol', { clase: 'pasos' }, pasos().map(function (t) { return h('li', { texto: t }); })),
      h('p', { clase: 'nota', texto: 'Así se abre como una app más y el móvil no borra lo que guardas sin conexión.' }), h('button', { type: 'button', clase: 'btn', texto: 'Entendido', onclick: U.cerrarHoja })));
  }
  function tarjetaInstalar(alQuitar) {
    if (instalada()) return null;
    var t = 0; try { t = Number(localStorage.getItem(LUEGO)) || 0; } catch (e) { /* nada */ }
    if (Date.now() < t) return null;
    return h('section', { clase: 'tarjeta instalar' }, U.ic('movil', 24), h('div', {}, h('b', { texto: 'Pon Fichaje en tu pantalla de inicio' }), h('small', { texto: 'Se abre más rápido y funciona sin conexión.' }),
      h('div', { clase: 'dos' }, h('button', { type: 'button', clase: 'btn sec', texto: 'Ahora no', onclick: function () { try { localStorage.setItem(LUEGO, String(Date.now() + 7 * 86400000)); } catch (e) { /* nada */ } alQuitar(); } }),
        h('button', { type: 'button', clase: 'btn', texto: 'Cómo se hace', onclick: instalar }))));
  }

  // ---------- fallos de la app, sin datos de nadie ----------
  var dichos = 0;
  function vigilarErrores(tambien) {
    function apunta(m) { if (dichos++ >= 5 || !B.haySesion()) return; B.llamar('apuntar_error_fichaje', { p_version: document.documentElement.dataset.version, p_pantalla: (raiz.FICHAJE_PANEL ? 'panel/' : '') + (U.donde().p || 'entrar'), p_mensaje: String(m).slice(0, 300) }).catch(function () { /* nada */ }); if (tambien) tambien(); }
    raiz.addEventListener('error', function (e) { if (e.message) apunta(e.message + ' (' + String(e.filename || '').split('/').pop().split('?')[0] + ':' + e.lineno + ')'); });
    raiz.addEventListener('unhandledrejection', function (e) { if (!B.sinRed(e.reason)) apunta(e.reason && e.reason.message || e.reason); });
  }
  function servicio(ruta) { if ('serviceWorker' in navigator) navigator.serviceWorker.register(ruta).catch(function () { /* sin él, funciona con red */ }); }
  // La barra de abajo nunca tapa lo último de la pantalla: se mide y se deja ese hueco (fallos F5 y F12).
  function medirBarra() {
    var b = U.$('barra'), pon = function () { document.documentElement.style.setProperty('--barra', (b.hidden ? 0 : b.offsetHeight) + 'px'); };
    if (raiz.ResizeObserver) new ResizeObserver(pon).observe(b); raiz.addEventListener('resize', pon); pon();
  }
  // Lo que la app guarda, dicho claro. No es el texto legal: ese lo revisa el asesor antes del primer cliente de pago.
  function privacidad(ubicacion) {
    var p = function (t) { return h('p', { texto: t }); };
    return [p('Para el registro de jornada se guarda, en cada fichaje: quién ficha, su empresa, si es entrada, salida o pausa, la hora de tu móvil, la hora a la que llegó y si se hizo sin conexión.'),
      p(ubicacion ? 'Tu empresa ha activado la ubicación: se guarda solo en el momento de fichar. Entre un fichaje y otro no se mira dónde estás. Si no das permiso, fichas igual.' : 'No se guarda tu ubicación.'),
      p('No se usan huellas ni reconocimiento de cara.'),
      p('Ningún fichaje se cambia ni se borra. Si algo está mal, se pide una corrección con su motivo y se guardan las dos cosas. Los registros se guardan 4 años y puedes verlos y descargarlos cuando quieras.'),
      p('Los ven tú, el dueño y los encargados de tu empresa. autonomIA Lab los guarda por encargo de tu empresa.'),
      p('Puedes entrar con tu cuenta de Google. En ese caso, Google nos da tu nombre y tu correo, y nada más.'),
      p('Lo que haces sin conexión se queda en este móvil hasta que se envía.')];
  }
  raiz.FichajeEntrar = { privacidad: privacidad, SIN_ACCESO: SIN_ACCESO, alAbrir: alAbrir, pantalla: pantalla, instalada: instalada, instalar: instalar, tarjetaInstalar: tarjetaInstalar, alPoderInstalar: function (fn) { alPoder = fn; },
    vigilarErrores: vigilarErrores, servicio: servicio, medirBarra: medirBarra, aqui: aqui };
})(this);
