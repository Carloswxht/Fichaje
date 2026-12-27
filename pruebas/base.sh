#!/bin/sh
# Prueba la carpeta fichaje en un Postgres local (base vacía cada vez). Nunca contra Supabase.
# Uso: PGHOST=localhost PGUSER=postgres PGPASSWORD=x sh pruebas/base.sh
set -e
export PGOPTIONS="-c client_min_messages=warning"
cd "$(dirname "$0")/.."
case "$PGHOST" in *supabase*) echo "Nunca contra Supabase."; exit 1 ;; esac
dropdb --if-exists fichaje_prueba && createdb fichaje_prueba
P="psql -q -X -v ON_ERROR_STOP=1 -d fichaje_prueba"
$P -f pruebas/base-simulada.sql
for f in datos/cambios/*.sql; do $P -f "$f"; $P -f "$f"; done   # dos veces: no rompe
SALIDA=$(mktemp -d)
PGOPTIONS="" $P -tA -f pruebas/fichaje.test.sql > "$SALIDA/todo" 2>&1 || { cat "$SALIDA/todo" | tail -5; exit 1; }
echo "FICHAJE_BASE_OK: $(grep -c 'bien:' "$SALIDA/todo") comprobaciones"

# El móvil reintenta el mismo fichaje 20 veces a la vez: se guarda uno solo.
MIA=$($P -tA -c "select auth_id from comun.usuarios where email = 'mia@prueba.test'")
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
  $P -tA -c "set role authenticated" -c "set prueba.uid = '$MIA'" -c "select public.fichar_fichaje(prueba.f(900, 'entrada', '1 minute', true))->>'id'" > "$SALIDA/r$i" 2>&1 &
done; wait
test "$(cat "$SALIDA"/r* | sort -u | wc -l)" = 1
test "$($P -tA -c "select count(*) from fichaje.fichajes_fichaje where id = prueba.u(900)::uuid")" = 1
echo "UN_SOLO_FICHAJE_OK"
