#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

if ! command -v node >/dev/null 2>&1; then
  echo "[ERRO] Node.js não encontrado. Instale Node.js 22.13+ e tente novamente." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
NODE_MINOR="$(node -p 'Number(process.versions.node.split(".")[1])')"
if (( NODE_MAJOR < 22 || (NODE_MAJOR == 22 && NODE_MINOR < 13) )); then
  echo "[ERRO] O VolktraEditor precisa de Node.js 22.13 ou superior para o módulo SQLite." >&2
  echo "Versão detectada: $(node --version)" >&2
  exit 1
fi

if [[ ! -d node_modules ]]; then
  echo "[ERRO] Dependências não instaladas. Execute ./instalar-linux.sh primeiro." >&2
  exit 1
fi

exec node interface/servidor.mjs --janela "$@"
