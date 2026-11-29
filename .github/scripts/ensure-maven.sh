#!/usr/bin/env bash
# El Maven Wrapper descarga Maven de Maven Central la primera vez. Esa descarga a veces falla en
# GitHub Actions: reintentamos con esperas crecientes y, si no hay caso, fallamos ACÁ con un
# mensaje claro (antes el error aparecía después, al arrancar el servidor, y confundía).
set -u
cd "$(dirname "$0")/../../server"
for i in 1 2 3 4 5; do
  if ./mvnw -q -v >/dev/null 2>&1; then
    ./mvnw -q -v | head -1
    exit 0
  fi
  echo "No se pudo descargar Maven (intento $i de 5)."
  if [ "$i" -lt 5 ]; then
    echo "Reintento en $((i * 10))s…"
    sleep $((i * 10))
  fi
done
echo "::error title=No se pudo descargar Maven::Maven Central no respondió en 5 intentos. Volvé a correr el job en un rato."
exit 1
