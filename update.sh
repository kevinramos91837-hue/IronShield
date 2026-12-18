#!/usr/bin/env bash
set -Eeuo pipefail

BOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PID_FILE="${PREFIX:-$HOME}/tmp/ironshield.pid"
LOG_DIR="$BOT_DIR/logs"
LOG_FILE="$LOG_DIR/ironshield.log"

cd "$BOT_DIR"

for cmd in git node npm; do
  command -v "$cmd" >/dev/null 2>&1 || {
    echo "ERROR: No encuentro $cmd. Instálalo antes de continuar."
    exit 1
  }
done

if [[ ! -d .git ]]; then
  echo "ERROR: Esta carpeta no es un repositorio Git."
  exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo "ERROR: Hay cambios locales sin guardar. No actualizaré para evitar perderlos."
  git status --short
  exit 1
fi

OLD_LOCK="$(git rev-parse HEAD:package-lock.json 2>/dev/null || true)"

echo "1/5 - Descargando cambios de GitHub..."
GIT_TERMINAL_PROMPT=0 git pull --ff-only origin main

NEW_LOCK="$(git rev-parse HEAD:package-lock.json 2>/dev/null || true)"
if [[ "$OLD_LOCK" != "$NEW_LOCK" ]]; then
  echo "2/5 - Cambió package-lock.json; instalando dependencias..."
  npm ci
else
  echo "2/5 - Dependencias sin cambios."
fi

echo "3/5 - Validando archivos JavaScript..."
while IFS= read -r -d '' file; do
  node --check "$file"
done < <(find . -type f -name '*.js' -not -path './node_modules/*' -print0)

echo "4/5 - Deteniendo la instancia anterior, si fue iniciada por este actualizador..."
mkdir -p "$(dirname "$PID_FILE")" "$LOG_DIR"
if [[ -f "$PID_FILE" ]]; then
  OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
  if [[ "$OLD_PID" =~ ^[0-9]+$ ]] && kill -0 "$OLD_PID" 2>/dev/null; then
    kill "$OLD_PID"
    for _ in {1..10}; do
      kill -0 "$OLD_PID" 2>/dev/null || break
      sleep 1
    done
    if kill -0 "$OLD_PID" 2>/dev/null; then
      kill -9 "$OLD_PID" 2>/dev/null || true
    fi
  fi
  rm -f "$PID_FILE"
fi

echo "5/5 - Iniciando IRONSHIELD..."
nohup node index.js >> "$LOG_FILE" 2>&1 < /dev/null &
NEW_PID=$!
echo "$NEW_PID" > "$PID_FILE"
sleep 2

if ! kill -0 "$NEW_PID" 2>/dev/null; then
  rm -f "$PID_FILE"
  echo "ERROR: El bot no quedó ejecutándose. Últimas líneas del registro:"
  tail -n 40 "$LOG_FILE" || true
  exit 1
fi

echo "IRONSHIELD se inició. PID: $NEW_PID"
echo "Registro: $LOG_FILE"
echo "Para ver el registro: tail -f \"$LOG_FILE\""
