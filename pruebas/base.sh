#!/usr/bin/env bash
# Prueba la base de Fichaje en un Postgres local vacío (PGHOST, PGPORT, PGUSER…). Nunca contra Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${PGHOST:-}" in *supabase*) echo "Esto no se pasa nunca en Supabase."; exit 1;; esac
BD="fichaje_prueba_$$"; createdb "$BD"; O=$(mktemp -d); trap 'dropdb --force "$BD"; rm -r "$O"' EXIT
sql() { psql -qX -v ON_ERROR_STOP=1 -d "$BD" "$@"; }
sql -f pruebas/base-simulada.sql
# Cada cambio, dos veces: la segunda no debe romper nada.
for f in datos/cambios/*.sql; do for v in 1 2; do PGOPTIONS='-c client_min_messages=warning' sql -f "$f"; done; done
sql -tA -f pruebas/fichaje.test.sql 2>&1 | grep -v '^$' | sed 's/^psql:[^ ]* NOTICE:  //' | tee "$O/salida"
# El mismo fichaje 20 veces a la vez (el móvil reintenta): uno solo.
MIA=$(sql -tA -c "select auth_id from comun.usuarios where email='mia@prueba.test'")
for i in $(seq 20); do sql -tA -c "set role authenticated" -c "set prueba.uid='$MIA'" -c "select public.fichar_fichaje(prueba.f(900,'entrada','1 minute',true))->>'id'" > "$O/r$i" 2>&1 & done; wait
[ "$(cat "$O"/r* | sort -u | wc -l)" = 1 ] && [ "$(sql -tA -c "select count(*) from fichaje.fichajes_fichaje where id=prueba.u(900)::uuid")" = 1 ] || { echo "FALLA: fichaje repetido"; cat "$O"/r*; exit 1; }
echo "bien: 20 envíos iguales a la vez, un solo fichaje"
echo "TODO BIEN: $(( $(grep -c '^bien' "$O/salida") + 1 )) comprobaciones"
