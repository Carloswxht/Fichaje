/* Fichaje · conexión con la base (autonomIA Lab, Supabase).
   Solo la clave publicable, que es pública por diseño: la seguridad está en las funciones
   *_fichaje de la base, que comprueban la cuenta, su empresa y su permiso. */
(function (raiz) {
  'use strict';
  var URL_BASE = 'https://dorunbacwnkwdatfscri.supabase.co';
  var CLAVE_PUBLICABLE = 'sb_publishable_PK12CcvGBEZsFT9lsLpSIA_IsP-v8iS';
  var cliente = raiz.supabase.createClient(URL_BASE, CLAVE_PUBLICABLE, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: raiz.FICHAJE_SESION || 'fichaje-sesion' }
  });

  // Mensajes claros para los errores de la base.
  var MENSAJES = {
    SESION_CADUCADA: 'Tu sesión ha caducado. Vuelve a entrar.',
    CUENTA_DESACTIVADA: 'Tu cuenta está de baja. Habla con tu empresa.',
    SIN_PERMISO: 'Tu cuenta no tiene permiso para hacer esto.',
    NO_FICHA: 'Tu cuenta no tiene que fichar. Si es un error, díselo a tu encargado.',
    FUERA_DEL_LOCAL: 'Tu empresa solo deja fichar desde la conexión del local. Conéctate a su wifi y vuelve a tocar el botón.',
    CONEXION_DESCONOCIDA: 'No se ha podido saber desde qué conexión entras. Vuelve a intentarlo.',
    HORA_FUTURA: 'Esa hora aún no ha llegado. Revisa el día y la hora.',
    FECHA_NO_VALIDA: 'Esas fechas no valen. Revísalas.',
    HORARIO_NO_VALIDO: 'El horario no está bien. Revisa las horas de cada día.',
    YA_HAY_PENDIENTE: 'Ese fichaje ya tiene una corrección esperando respuesta.',
    ES_SUYA: 'No puedes decidir sobre lo que has pedido tú o sobre tus fichajes: tiene que hacerlo otra persona.',
    CAMBIADO_POR_OTRO: 'Otra persona ya ha respondido a esa corrección.',
    FALTAN_DATOS: 'Faltan datos: revisa el formulario.',
    DATOS_NO_VALIDOS: 'Algún dato no es válido: revisa el formulario.',
    EMAIL_NO_VALIDO: 'El correo no es válido.',
    EMAIL_EN_USO: 'Ese correo ya tiene una cuenta en autonomIA Lab. Usa otro.',
    LOGO_NO_VALIDO: 'Ese logo no vale. Sube la imagen otra vez.',
    ARCHIVO_NO_VALIDO: 'Esa imagen no vale. Elige otra (una foto o un PNG).',
    ARCHIVO_GRANDE: 'La imagen es demasiado grande. Elige otra más pequeña.',
    DEMASIADOS_INTENTOS: 'Demasiados cambios seguidos. Espera un rato y vuelve a intentarlo.',
    DEMASIADOS: 'Se ha llegado al máximo permitido.',
    SLUG_NO_VALIDO: 'La dirección corta solo admite minúsculas, números y guiones (de 2 a 40).',
    SLUG_EN_USO: 'Esa dirección corta ya la usa otra empresa. Elige otra.',
    NO_EXISTE: 'Eso ya no existe.',
    SIN_SITIO: 'El móvil no tiene sitio libre y no hay conexión: el fichaje NO se ha guardado. Libera espacio y vuelve a tocar el botón.'
  };
  function mensaje(error) {
    var m = String((error && (error.message || error.error_description)) || error || '');
    for (var k in MENSAJES) if (m.indexOf(k) >= 0) return MENSAJES[k];
    if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/different from the old/i.test(m)) return 'Esa es la contraseña que ya tenías. Escribe otra.';
    if (/security purposes|rate limit|after \d+ seconds/i.test(m)) return 'Espera un minuto antes de pedir otro correo.';
    if (sinRed(error)) return 'No hay conexión. Comprueba internet y vuelve a intentarlo.';
    return 'Algo ha fallado. Vuelve a intentarlo.';
  }
  // ¿Ha fallado la red (o el servidor no responde), y no los datos? Entonces se puede reintentar sin perder nada.
  function sinRed(e) {
    if (!e) return false;
    return e.sinRed === true || e.name === 'AuthRetryableFetchError' || /failed to fetch|networkerror|load failed|fetch failed|network request|plazo|aborted/i.test(String(e.message || e));
  }
  function sinConexion() { var e = new Error('plazo'); e.sinRed = true; return e; }
  // Como mucho 12 segundos: con una señal mala es mejor guardar en el móvil que dejar a la persona esperando.
  async function llamar(funcion, args) {
    if (navigator.onLine === false) throw sinConexion();
    var corte = new AbortController(), t = setTimeout(function () { corte.abort(); }, 12000), r;
    // La carrera es por si lo que tarda no es la petición, sino renovar la sesión sin red.
    try { r = await Promise.race([cliente.rpc(funcion, args || {}).abortSignal(corte.signal), new Promise(function (_, mal) { corte.signal.addEventListener('abort', function () { setTimeout(function () { mal(sinConexion()); }, 50); }); })]); }
    finally { clearTimeout(t); }
    if (r.error) {
      var e = new Error(corte.signal.aborted ? 'plazo' : r.error.message);
      e.sinRed = corte.signal.aborted || r.status === 0 || r.status === 429 || r.status >= 500;
      // Sin permiso de entrada (no es una respuesta de Fichaje): si la sesión sigue en el móvil es que no se pudo renovar, y se
      // reintenta; si ya no está, hay que volver a entrar.
      if (!e.sinRed && r.error.code !== 'P0001' && (r.status === 401 || r.status === 403 || /JWT|permission denied/i.test(e.message))) { if (haySesion()) e.sinRed = true; else e.message = 'SESION_CADUCADA'; }
      throw e;
    }
    return r.data;
  }
  // El dictado añade a veces espacios o un punto al final del correo.
  function limpiarCorreo(c) { return String(c || '').replace(/\s+/g, '').replace(/[.,]+$/, '').toLowerCase(); }

  // ¿Está encendida la entrada con Google en Supabase? Si no lo está, o no hay conexión, sale el formulario de siempre.
  // ENTRAR_GOOGLE: interruptor para apagarla en Fichaje sin borrar nada (bases v29, punto 6).
  var ENTRAR_GOOGLE = true, googleListo = null;
  function hayGoogle() {
    if (!ENTRAR_GOOGLE || navigator.onLine === false) return Promise.resolve(false);
    if (!googleListo) {
      var corte = new AbortController(), t = setTimeout(function () { corte.abort(); }, 6000);
      googleListo = fetch(URL_BASE + '/auth/v1/settings', { headers: { apikey: CLAVE_PUBLICABLE }, signal: corte.signal })
        .then(function (r) { if (!r.ok) throw new Error('google'); return r.json(); })
        .then(function (j) { var si = !!(j && j.external && j.external.google); try { localStorage.setItem('fichaje-google', si ? 'si' : 'no'); } catch (e) { /* nada */ } return si; })
        .catch(function () { googleListo = null; return false; }).finally(function () { clearTimeout(t); });
    }
    return googleListo;
  }
  // Lo que se enseña mientras llega la respuesta: lo de la última vez; la primera, que sí. Así no parpadea la pantalla de entrar.
  function pareceGoogle() { var g = null; try { g = localStorage.getItem('fichaje-google'); } catch (e) { /* nada */ } return ENTRAR_GOOGLE && navigator.onLine !== false && g !== 'no'; }

  // Sube el logo ya preparado y devuelve su dirección. negocio: solo desde la plataforma.
  async function subirLogo(blob, negocio) {
    var s = await cliente.auth.getSession(), t = s && s.data && s.data.session && s.data.session.access_token;
    if (!t) throw new Error('SESION_CADUCADA');
    var cab = { apikey: CLAVE_PUBLICABLE, Authorization: 'Bearer ' + t, 'Content-Type': blob.type };
    if (negocio) cab['x-negocio'] = String(negocio);
    var r = await fetch(URL_BASE + '/functions/v1/subir-logo-fichaje', { method: 'POST', body: blob, headers: cab });
    var j = {}; try { j = await r.json(); } catch (x) { /* sin JSON */ }
    if (!r.ok || !j.url) throw new Error(j.codigo || 'ERROR_SERVIDOR');
    return j.url;
  }
  async function correoClave(correo, vuelta) {
    var r = await cliente.auth.resetPasswordForEmail(limpiarCorreo(correo), { redirectTo: vuelta });
    if (r.error) throw r.error;
  }
  var SESION = raiz.FICHAJE_SESION || 'fichaje-sesion';
  function haySesion() { try { return !!localStorage.getItem(SESION); } catch (e) { return false; } }

  // Cierra la sesión en este móvil, también sin red (sin conexión, Supabase la dejaría puesta).
  async function cerrarSesion() {
    await Promise.race([cliente.auth.signOut({ scope: 'local' }), new Promise(function (r) { setTimeout(r, 4000); })]).catch(function () { /* nada */ });
    try { localStorage.removeItem(SESION); } catch (e) { /* nada */ }
  }

  raiz.FichajeBase = { url: URL_BASE, clave: CLAVE_PUBLICABLE, cliente: cliente, llamar: llamar, mensaje: mensaje, limpiarCorreo: limpiarCorreo, hayGoogle: hayGoogle, pareceGoogle: pareceGoogle,
    sinRed: sinRed, subirLogo: subirLogo, correoClave: correoClave, haySesion: haySesion, cerrarSesion: cerrarSesion };
})(this);
