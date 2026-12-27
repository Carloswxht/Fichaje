@PLATAFORMA.md

# CLAUDE.md — Fichaje (de autonomIA Lab)

Las bases comunes están en `PLATAFORMA.md` (copia tal cual de la maestra de `Carloswxht/AutonomIA-Lab`; **nunca se edita aquí**). Si este archivo la contradice, gana `PLATAFORMA.md`.

- **Al empezar cada sesión:** comparar la versión de `PLATAFORMA.md` (hoy **v29**, 26 dic 2026) con la maestra y leer `docs/fallos-aprendidos.md` de `AutonomIA-Lab`.
- **Al terminar:** actualizar «Estado», «Pendiente» y «Para llevar a las bases».
- **Referencias (Carlos, 26 dic):** QUÉ hace Fichaje sale solo de `docs/ficha.md` y de su maqueta. Las piezas técnicas comunes (entrar con Google, botón de atrás, versión nueva, imagen de cada empresa, carpetas y pruebas) siguen a **Turnos**, sin copiar su diseño ni sus pantallas. Lo que piden las bases y Turnos no tiene (funcionar sin internet) se hizo según las bases. **Nunca copiar nada de una app que no esté en el registro de productos.**

## Lo que no se puede romper
- **Un fichaje no se cambia ni se borra nunca**, ni por SQL: la base lo impide. Lo que está mal se arregla con una corrección, y el informe enseña los dos.
- **No se dice que un fichaje llegó hasta que la base lo confirma.** Si no llega, se dice «guardado en el móvil» y se envía después, con el mismo identificador: aunque se mande 20 veces, se guarda uno.
- **Una salida olvidada nunca se inventa:** se marca «Falta la salida» y no suma horas.
- **La ubicación nunca impide fichar** (sin permiso o sin señal se ficha igual y queda dicho).
- **La app no se actualiza sola en mitad de un fichaje** ni con algo a medio escribir.
- La cola de pendientes es **de cada persona**: en un móvil compartido, nadie manda ni ve lo de otro.
- **No decir en ningún sitio que la app «cumple la ley»** ni poner precio.
- Repositorio público: sin nombres, correos ni teléfonos reales, ni claves secretas.

## Decisiones (Carlos, 26 dic: «Sí, constrúyelo así»)
- «Su turno de hoy» es un horario semanal opcional que pone el encargado (admite partido y noche). Festivos y ausencias, fuera.
- Se puede pedir «añadir un fichaje olvidado», con motivo y aprobación.
- Nadie aprueba lo suyo, salvo el dueño, y queda apuntado que lo aprobó él mismo.
- «Fichar solo desde el local» sin red: se guarda «sin comprobar» y sale marcado.
- Con red manda la hora de la base; sin red, la del móvil. Si el reloj del móvil va mal, se guarda y se marca para revisar.
- Trato de «tú», como la maqueta. `/plataforma/` con el estilo de autonomIA Lab.

## Cómo está hecho
- **Base:** `datos/cambios/2026-12-26-fichaje-base.sql` (carpeta `fichaje` cerrada; todo por funciones `*_fichaje`). Sin sesión solo se pueden llamar `marca_publica_fichaje` y `manifiesto_fichaje`.
- **Web:** `index.html` (app), `panel/`, `plataforma/`. `js/conexion.js` habla con Supabase; `js/cola.js` es la cola sin red; `js/jornada.js` calcula las horas (lo mismo en app, panel e informe); `js/ui.js`, pantallas y botón de atrás; `js/entrar.js`, la entrada; `js/informe.js`, `pdf.js` y `excel.js`, los informes, hechos en el propio móvil (funcionan sin red).
- **Logo:** Edge Function `subir-logo-fichaje` y bucket `logos-fichaje`.
- **Versión:** se cambia con `node herramientas/version.js <nueva>`; la prueba falla si no es la misma en todas partes.
- **Pruebas:** ver `README.md`; GitHub las pasa en cada cambio.

## Fallos de la lista común, revisados (26 dic)
| Fallo | Cómo queda aquí |
|---|---|
| F1 datos o borradores de otro momento | no hay valores de ejemplo; lo guardado dice su hora |
| F2 correo dictado | casilla de texto; se quitan espacios y el punto final (con prueba) |
| F3 base antes que web | orden escrito en «Pendiente» |
| F4 versión vieja | mira si hay versión nueva al volver a la app (con prueba) |
| F5, F8, F9, F12 barra de abajo | se mide; se prueba que lo último se ve entero al 100 % y al 150 % de letra |
| F6 versión en un solo sitio | `herramientas/version.js` |
| F7 atrás | cierra la pregunta, la hoja o la pantalla; con algo a medias, pregunta (con pruebas) |
| F10 deslizamiento | no hay gestos de deslizar |
| F11 recordar el sitio | al recargar sigue en su pestaña (con prueba) |
| F13 nombre inventado | el nombre sale solo de la ficha de la persona |

## Encargos de las bases
- **v22 calidad**, **v24 «Tu logo»**, **v27 atrás**, **v28 sin internet** y **v29 Google**: hechos y con pruebas **en local** (`pruebas/`). Falta probarlos en un móvil de verdad y con Google y Supabase de verdad.

## Estado
- v0.1.0 publicada el 27 dic 2026 en `https://fichaje.autonomialab.es`. v0.1.1: la pantalla de entrar ya no parpadea (salía el formulario medio segundo antes que Google). v0.1.2: la plataforma dice «Fichaje» en grande arriba (Carlos no sabía de qué app era).
- **Base aplicada en Supabase el 27 dic 2026** con el «sí» de Carlos (`execute_sql`, en cuatro tramos): 40 funciones, 6 tablas, reglas, índices, seguros y permisos con la misma huella md5 que la copia probada. Edge Function `subir-logo-fichaje` desplegada (v1, `verify_jwt` = false): rechaza lo que no es imagen y a quien no ha entrado; falta probar una subida de verdad. Aún no hay ninguna empresa dada de alta.

## Pendiente
1. «Fusiona» de Carlos → publicar en `main`.
2. Carlos, de uno en uno: CNAME `fichaje` → `carloswxht.github.io` en DonDominio; GitHub Pages con HTTPS; `https://fichaje.autonomialab.es/**` en las Redirect URLs de Supabase.
3. Empresa de prueba y repaso en su móvil (subir el logo, Google, sin red, atrás, app instalada).

**Con el asesor, antes de clientes de pago:** pausas obligatorias o no, quién corrige y si el trabajador acepta, formato del informe para la Inspección, validez de la hora del móvil sin red, ubicación, encargo del tratamiento y textos de privacidad.

## Para llevar a las bases (cuando esté en marcha; Carlos lo dice en la sesión `autonomialab`)
- **Fila del registro:** `| Fichaje (registro de jornada) | Fichaje | fichaje | fichaje.autonomialab.es | _fichaje | (estado al registrarla); precio sin decidir |`
- **Ficha para la web:** «Fichaje: tu equipo ficha la entrada y la salida desde el móvil, también sin internet. Tú ves quién está trabajando, revisas las correcciones y sacas el registro de jornada en PDF y en hoja de cálculo.» Sustituye al «Control de horario (por hacer)» de `docs/servicios.md`. Sin precio y sin decir que cumple la ley.

## Fallos para las bases
- **Plataforma sin nombre a la vista (27 dic 2026):** Carlos entró en `/plataforma/` y no sabía de qué app era: todas llevan el mismo estilo y «Fichaje» salía solo en letra pequeña. Regla: el nombre de la app, en grande y con su icono, arriba en todas las pantallas de su `/plataforma/`. Prueba: que se lea y mida al menos 22 px.
