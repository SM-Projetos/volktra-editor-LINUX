#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

erro() { printf '\n[ERRO] %s\n' "$*" >&2; exit 1; }
aviso() { printf '[AVISO] %s\n' "$*"; }
ok() { printf '[OK] %s\n' "$*"; }

[[ "$(uname -s)" == "Linux" ]] || erro "Este instalador é exclusivo para Linux."
command -v node >/dev/null 2>&1 || erro "Node.js não encontrado. Instale Node.js 22.13+ e npm usando a fonte oficial ou o gerenciador de pacotes da sua distribuição."
command -v npm >/dev/null 2>&1 || erro "npm não encontrado. Instale o npm compatível com seu Node.js."

NODE_VERSION="$(node -p 'process.versions.node')"
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
NODE_MINOR="$(node -p 'Number(process.versions.node.split(".")[1])')"
if (( NODE_MAJOR < 22 || (NODE_MAJOR == 22 && NODE_MINOR < 13) )); then
  erro "Node.js 22.13+ é necessário. Detectado: $NODE_VERSION"
fi
ok "Node.js $NODE_VERSION e npm $(npm --version)"

if [[ ! -f package-lock.json ]]; then
  erro "package-lock.json não encontrado. Não vou gerar lockfile nem alterar versões de dependências automaticamente."
fi

echo
echo "Instalando dependências fixadas no package-lock.json (npm ci)..."
npm ci || erro "npm ci falhou. Confira a conexão, a versão do Node e os logs acima."
ok "Dependências instaladas conforme o lockfile."

echo
echo "Instalando o Chromium gerenciado pelo Playwright para renderização de tutoriais..."
if npx playwright install chromium; then
  ok "Chromium do Playwright instalado."
else
  aviso "Não consegui baixar o Chromium do Playwright. A interface pode abrir com o navegador do sistema, mas recursos que gravam via Playwright podem falhar."
fi

echo
echo "Executando testes automatizados..."
if npm test; then
  ok "A suíte npm test passou nesta execução."
else
  erro "A suíte npm test falhou. Corrija os erros antes de tentar iniciar o aplicativo."
fi

echo
echo "Criando entrada .desktop no menu de aplicativos do usuário..."
if node --input-type=module <<'NODE'
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarAtalho, garantirIcone } from './interface/janela.mjs';
import { ffmpeg } from './motor/dependencias.mjs';

const raiz = path.dirname(fileURLToPath(import.meta.url));
let icone = null;
try { icone = garantirIcone({ RAIZ: raiz, ffmpeg: ffmpeg(), platform: 'linux' }); }
catch (e) { console.warn('[AVISO] Não foi possível gerar o ícone PNG:', e.message); }
const atalho = criarAtalho({ RAIZ: raiz, ico: icone?.png, platform: 'linux' });
if (!atalho) process.exitCode = 1;
else console.log('[OK] Entrada criada:', atalho);
NODE
then
  ok "Atalho de menu criado."
else
  aviso "Não consegui criar o atalho. Você ainda pode iniciar com ./abrir-volktraeditor.sh"
fi

echo
echo "Instalação básica concluída, mas o port Linux ainda não está validado."
echo "Para iniciar: ./abrir-volktraeditor.sh"
echo "Registro do servidor: ${XDG_CONFIG_HOME:-$HOME/.config}/VolktraEditor/servidor.log"
echo
echo "Nota: este script não instala pacotes do sistema, não usa sudo e não baixa modelos Whisper."
echo "FFmpeg, fontes, codecs/GPU, Claude Code e funções específicas ainda podem exigir configuração ou adaptação adicional."
