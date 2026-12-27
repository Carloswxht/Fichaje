#!/bin/sh
# Las cinco partes de la prueba de la app, a la vez. Uso: como pruebas/app.test.js.
cd "$(dirname "$0")/.."
S=$(mktemp -d); PIDS=""
for p in entrar red panel plataforma movil; do node pruebas/app.test.js $p > "$S/$p" 2>&1 & PIDS="$PIDS $!"; done
MAL=0; for n in $PIDS; do wait "$n" || MAL=1; done
cat "$S"/*; exit $MAL
