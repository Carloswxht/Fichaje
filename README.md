# Fichaje

App para que cada trabajador fiche su entrada y su salida desde el móvil y la empresa tenga su registro diario de jornada. Un producto de [autonomIA Lab](https://autonomialab.es).

Web de páginas fijas (GitHub Pages) con la base en Supabase. Las reglas comunes están en `PLATAFORMA.md` y las de este producto en `CLAUDE.md`.

Pruebas (con un Postgres local, nunca contra Supabase):

```
node herramientas/version.js
sh pruebas/sin-borrados.sh
node pruebas/jornada.test.js
PGHOST=localhost PGUSER=postgres PGPASSWORD=x sh pruebas/base.sh
PGHOST=localhost PGUSER=postgres PGPASSWORD=x NODE_PATH=<carpeta con pg y playwright> sh pruebas/app.sh
```
