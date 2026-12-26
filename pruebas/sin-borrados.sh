#!/bin/sh
# Ningún archivo de datos/cambios/ puede borrar datos ni tablas (bases). Se miran las órdenes, no los comentarios
# ni los seguros que impiden vaciar una tabla («before truncate on»).
cd "$(dirname "$0")/.."
if sed 's/--.*//' ${1:-datos/cambios/*.sql} | sed 's/before truncate on//' | grep -n -i -E '\bdelete[[:space:]]+from\b|\btruncate[[:space:]]+(table[[:space:]]+)?[a-z]|\bdrop[[:space:]]+(table|schema|function|column|view|policy|trigger|type|index)\b'; then echo "HAY BORRADOS"; exit 1; fi
echo "SIN_BORRADOS_OK"
