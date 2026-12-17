// =====================================================================================
// VolktraEditor — ATUALIZAÇÃO (para quem já comprou). Só Node puro: funciona mesmo com node_modules quebrado.
//
//   node motor\atualizar.mjs --verificar          confere na internet se tem versão nova
//   node motor\atualizar.mjs --zip ARQ.zip        prepara e aplica um pacote .zip (VolktraEditor-x.y.z.zip)
//   node motor\atualizar.mjs --aplicar            aplica a atualização já preparada (a tela "Atualizações" prepara)
//        [--esperar PID] [--reabrir]               (a tela usa: espera o programa fechar, aplica e abre de novo)
//   node motor\atualizar.mjs --assistente         o "Atualizar VolktraEditor.bat": rodando no pacote NOVO extraído,
//                                                 pergunta onde está a instalação antiga; rodando na instalação,
//                                                 procura na internet ou pede o .zip
//
// Como não estraga o que é do usuário:
//   - nunca toca em projetos\, sons\, premium\ (Kit Premium), modelos-voz\, node_modules\, pastas trabalho\, motor\instalacao.json, ícone…
//   - cada pacote leva motor\arquivos.json (impressão digital de cada arquivo) e motor\versoes-anteriores.json
//     (a das versões vendidas antes). Com isso dá para saber se um arquivo do programa foi MUDADO neste computador
//     (ex.: estilos criados pelo usuário com o Claude mexem no motor\visuais.mjs e na skill video-animado):
//       arquivo igual ao original → troca pelo novo · mudado aqui → instala o novo e guarda o do usuário em
//       projetos\atualizacao-<versão>\seu\ (+ original\ = como veio) para o Claude trazer as mudanças de volta.
//   - arquivo que saiu do programa só é apagado se ninguém mexeu nele. fontes\fontes.json é mesclado.
//   - antes de trocar, guarda o que estava em %APPDATA%\VolktraEditor\atualizacao\backup-<de>-para-<para>\;
//     se algo falhar no meio, desfaz sozinho. package-lock.json mudou → roda "npm ci" (ou "npm.cmd ci" no Windows).
// =====================================================================================
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { obterDiretoriosUsuario } from './plataforma.mjs';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Mantém APPDATA no Windows e respeita XDG_DATA_HOME no Linux.
export const PASTA_APP = obterDiretoriosUsuario().data;
export const PASTA_ATU = path.join(PASTA_APP, 'atualizacao');
// manifesto publicado no site do VolktraEditor (o empacotar.mjs gera em pacote\site\atualizacao\)
export const URL_ATUALIZACAO = process.env.VOLKTRA_URL_ATUALIZACAO || 'https://volktra-editor-web-page.pages.dev/atualizacao/atualizacao.json';
const NOME_PACOTE = 'volktra-editor';
const MESCLAR_JSON = ['fontes/fontes.json'];
const SEMPRE_TROCAR = ['motor/arquivos.json', 'motor/versoes-anteriores.json', 'package.json', 'package-lock.json'];

const arq = {
  preparada: path.join(PASTA_ATU, 'preparada.json'),   // pacote extraído e conferido, esperando o "Atualizar agora"
  aplicar: path.join(PASTA_ATU, 'aplicar.json'),       // usuário confirmou: aplicar ao fechar/abrir
  aplicando: path.join(PASTA_ATU, 'aplicando.json'),   // diário da troca (se cair no meio, desfaz)
  ultima: path.join(PASTA_ATU, 'ultima.json'),         // resultado da última atualização (a tela mostra)
  verificacao: path.join(PASTA_ATU, 'verificacao.json'),
  novo: path.join(PASTA_ATU, 'novo'),                  // pacote novo extraído
  base: path.join(PASTA_ATU, 'base'),                  // cópia original da versão instalada (para comparar na próxima)
};

const rel = (raiz, f) => path.relative(raiz, f).split(path.sep).join('/');
const lerJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const gravarJson = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 1)); };
export const hashArquivo = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

/** o que nunca é tocado pela atualização (é do usuário ou é gerado neste computador) */
export function protegido(r) {
  const p = r.split('/');
  if (['projetos', 'sons', 'modelos-voz', 'node_modules', 'pacote', 'examples-libs', '.git', 'premium'].includes(p[0])) return true; // premium = Kit Premium (tem o instalador dele)
  if (p.includes('trabalho')) return true;
  if (/^(motor\/instalacao\.json|interface\/icone\.(ico|png)|CLAUDE\.local\.md)$/i.test(r)) return true;
  if (p[0] === '.claude' && p.length > 1 && !['skills', 'docs'].includes(p[1])) return true; // settings do Claude Code do usuário
  return false;
}

// ------------------------------------------------------------------ versões
export const versaoDe = (raiz = RAIZ) => lerJson(path.join(raiz, 'package.json'))?.version || '0.0.0';
export function compararVersoes(a, b) {
  const pa = String(a).split(/[.-]/).map((x) => parseInt(x, 10) || 0), pb = String(b).split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return Math.sign(d); }
  return 0;
}

// ------------------------------------------------------------------ .zip (leitura, sem programa externo)
export function lerZip(arquivo) {
  const buf = fs.readFileSync(arquivo);
  let fim = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) if (buf.readUInt32LE(i) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error('Esse arquivo não é um .zip válido.');
  const total = buf.readUInt16LE(fim + 10);
  let pos = buf.readUInt32LE(fim + 16);
  if (pos === 0xFFFFFFFF) throw new Error('Esse .zip usa um formato que o atualizador não lê (ZIP64). Use o pacote original do VolktraEditor.');
  const entradas = [];
  for (let i = 0; i < total; i++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error('O .zip está corrompido (baixe de novo).');
    const flags = buf.readUInt16LE(pos + 8), metodo = buf.readUInt16LE(pos + 10);
    const tamComp = buf.readUInt32LE(pos + 20), tam = buf.readUInt32LE(pos + 24);
    const n = buf.readUInt16LE(pos + 28), x = buf.readUInt16LE(pos + 30), c = buf.readUInt16LE(pos + 32);
    const off = buf.readUInt32LE(pos + 42);
    const nome = buf.subarray(pos + 46, pos + 46 + n).toString(flags & 0x800 ? 'utf8' : 'latin1').replace(/\\/g, '/');
    entradas.push({ nome, metodo, tamComp, tam, off });
    pos += 46 + n + x + c;
  }
  const dados = (e) => {
    const n = buf.readUInt16LE(e.off + 26), x = buf.readUInt16LE(e.off + 28);
    const corpo = buf.subarray(e.off + 30 + n + x, e.off + 30 + n + x + e.tamComp);
    if (e.metodo === 0) return Buffer.from(corpo);
    if (e.metodo === 8) return zlib.inflateRawSync(corpo);
    throw new Error(`O .zip usa uma compressão que o atualizador não lê (${e.nome}).`);
  };
  return { entradas, dados };
}

/** extrai o pacote em `destino`, tirando a pasta de cima (VolktraEditor-x.y.z/). Recusa caminhos que saem da pasta. */
export function extrairPacote(arquivo, destino) {
  const { entradas, dados } = lerZip(arquivo);
  const arquivos = entradas.filter((e) => !e.nome.endsWith('/'));
  const topo = arquivos.length && arquivos.every((e) => e.nome.includes('/') && e.nome.split('/')[0] === arquivos[0].nome.split('/')[0]) ? arquivos[0].nome.split('/')[0] + '/' : '';
  fs.rmSync(destino, { recursive: true, force: true });
  fs.mkdirSync(destino, { recursive: true });
  for (const e of entradas) {
    const r = e.nome.slice(topo.length);
    if (!r) continue;
    if (r.split('/').some((p) => p === '..') || path.isAbsolute(r) || /^[a-z]:/i.test(r)) throw new Error(`O .zip tem um caminho inválido (${e.nome}).`);
    const alvo = path.join(destino, r);
    if (e.nome.endsWith('/')) { fs.mkdirSync(alvo, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    fs.writeFileSync(alvo, dados(e));
  }
}

/** todos os arquivos de uma pasta → { 'motor/x.mjs': caminho } (sem os protegidos) */
function listar(raiz, pasta = raiz, saida = {}) {
  if (!fs.existsSync(pasta)) return saida;
  for (const d of fs.readdirSync(pasta, { withFileTypes: true })) {
    const f = path.join(pasta, d.name), r = rel(raiz, f);
    if (protegido(r)) continue;
    if (d.isDirectory()) listar(raiz, f, saida); else saida[r] = f;
  }
  return saida;
}

/** impressões digitais de como os arquivos vieram na versão instalada (null = desconhecido) */
function baseDaInstalacao(raiz, novoDir) {
  const local = lerJson(path.join(raiz, 'motor', 'arquivos.json'));
  if (local?.arquivos) return local.arquivos;
  const antigas = lerJson(path.join(novoDir, 'motor', 'versoes-anteriores.json')) || {};
  return antigas[versaoDe(raiz)] || null;
}

// ------------------------------------------------------------------ plano da troca
/** compara a instalação (raiz) com o pacote novo (novoDir): o que adicionar, trocar, apagar e o que o usuário mudou */
export function planejar(raiz, novoDir) {
  const novos = listar(novoDir);
  const base = baseDaInstalacao(raiz, novoDir);
  const plano = { adicionar: [], trocar: [], conflitos: [], mesclar: [], apagar: [], mantidos: [], iguais: 0, temBase: !!base };
  for (const [r, fNovo] of Object.entries(novos)) {
    const fLocal = path.join(raiz, r);
    if (!fs.existsSync(fLocal)) { plano.adicionar.push(r); continue; }
    const hLocal = hashArquivo(fLocal);
    if (hLocal === hashArquivo(fNovo)) { plano.iguais++; continue; }
    if (MESCLAR_JSON.includes(r)) plano.mesclar.push(r);
    else if (SEMPRE_TROCAR.includes(r) || (base && base[r] === hLocal)) plano.trocar.push(r);
    else plano.conflitos.push(r); // mudado neste computador (ou versão desconhecida): instala o novo e guarda o do usuário
  }
  for (const [r, h] of Object.entries(base || {})) {
    if (novos[r] || protegido(r)) continue;
    const fLocal = path.join(raiz, r);
    if (!fs.existsSync(fLocal)) continue;
    if (hashArquivo(fLocal) === h) plano.apagar.push(r); else plano.mantidos.push(r);
  }
  return plano;
}

// ------------------------------------------------------------------ preparar (extrair + conferir)
/**
 * Prepara a atualização a partir de um .zip (ou de uma pasta já extraída, com `pasta`).
 * Grava preparada.json. Não muda nada na instalação.
 */
export function preparar({ zip, pasta, raiz = RAIZ, origem = 'arquivo', forcar = false } = {}) {
  fs.mkdirSync(PASTA_ATU, { recursive: true });
  let novoDir = pasta;
  if (zip) { extrairPacote(zip, arq.novo); novoDir = arq.novo; }
  const pkg = lerJson(path.join(novoDir, 'package.json'));
  if (pkg?.name !== NOME_PACOTE || !fs.existsSync(path.join(novoDir, 'interface', 'servidor.mjs')))
    throw new Error('Esse arquivo não é um pacote do VolktraEditor (procure o VolktraEditor-x.y.z.zip que você recebeu).');
  const de = versaoDe(raiz), para = pkg.version;
  if (!forcar && compararVersoes(para, de) <= 0) throw new Error(`Esse pacote é a versão ${para}, e a instalada já é a ${de}. Nada para atualizar.`);
  const plano = planejar(raiz, novoDir);
  const info = lerJson(path.join(novoDir, 'motor', 'arquivos.json')) || {};
  const prep = { de, para, origem, novoDir, raiz, em: new Date().toISOString(), novidades: info.novidades || [], data: info.data || null,
    resumo: { adicionar: plano.adicionar.length, trocar: plano.trocar.length + plano.mesclar.length, apagar: plano.apagar.length, iguais: plano.iguais },
    conflitos: plano.conflitos,
    dependencias: plano.trocar.includes('package-lock.json') && bibliotecasMudaram(path.join(raiz, 'package-lock.json'), path.join(novoDir, 'package-lock.json')) };
  gravarJson(arq.preparada, prep);
  return prep;
}
export const preparada = () => lerJson(arq.preparada);
export function descartar() {
  for (const f of [arq.preparada, arq.aplicar]) fs.rmSync(f, { force: true });
  fs.rmSync(arq.novo, { recursive: true, force: true });
}
/** a tela confirmou: aplica quando o programa fechar (o .bat de abrir também aplica, se sobrar) */
export function marcarParaAplicar() { if (!preparada()) throw new Error('Nenhuma atualização preparada.'); gravarJson(arq.aplicar, { em: new Date().toISOString() }); }

// ------------------------------------------------------------------ aplicar
function copiar(de, para) { fs.mkdirSync(path.dirname(para), { recursive: true }); fs.copyFileSync(de, para); }

/** desfaz uma troca que parou no meio (o diário aplicando.json diz o que já foi trocado) */
export function recuperar(log = console.log) {
  const d = lerJson(arq.aplicando);
  if (!d) return false;
  log('A última atualização parou no meio. Voltando os arquivos como estavam...');
  for (const r of [...d.feitos].reverse()) {
    const salvo = path.join(d.backup, r), alvo = path.join(d.raiz, r);
    try { if (fs.existsSync(salvo)) copiar(salvo, alvo); else fs.rmSync(alvo, { force: true }); } catch (e) { log(`  não consegui voltar ${r}: ${e.message}`); }
  }
  fs.rmSync(arq.aplicando, { force: true });
  log('Pronto: o VolktraEditor voltou para a versão ' + d.de + '.');
  return true;
}

function mesclarFontes(local, novo) {
  const a = lerJson(local) || {}, b = lerJson(novo) || {};
  return JSON.stringify({ ...a, ...b, ...Object.fromEntries(Object.entries(a).filter(([, v]) => /enviada/i.test(v?.origem || ''))) }, null, 1);
}

/** as bibliotecas mudaram? (compara o package-lock sem o número de versão do próprio VolktraEditor) */
function bibliotecasMudaram(localLock, novoLock) {
  const limpar = (f) => { const j = lerJson(f); if (!j) return null; delete j.version; if (j.packages?.['']) delete j.packages[''].version; return JSON.stringify(j); };
  const a = limpar(localLock), b = limpar(novoLock);
  return !a || !b || a !== b;
}

export function comandoNpm(platform = process.platform) {
  return platform === 'win32' ? { comando: 'npm.cmd', shell: true } : { comando: 'npm', shell: false };
}

function rodarNpm(raiz, log) {
  log('As bibliotecas mudaram: instalando (npm ci). Precisa de internet, pode levar alguns minutos...');
  const { comando, shell } = comandoNpm();
  const r = spawnSync(comando, ['ci', '--no-audit', '--no-fund', '--loglevel=error'], {
    cwd: raiz, stdio: 'inherit', shell, windowsHide: process.platform === 'win32',
  });
  if (r.error) log('Não consegui iniciar npm: ' + r.error.message);
  return r.status === 0;
}

/**
 * Aplica a atualização preparada. Precisa do programa FECHADO (node_modules e arquivos abertos).
 * Devolve o resultado (também gravado em ultima.json).
 */
export function aplicar({ log = console.log, npm = true } = {}) {
  recuperar(log);
  const prep = preparada();
  if (!prep) throw new Error('Nenhuma atualização preparada.');
  const raiz = prep.raiz || RAIZ, novoDir = prep.novoDir;
  if (!fs.existsSync(path.join(novoDir, 'package.json'))) { descartar(); throw new Error('Os arquivos da atualização sumiram. Prepare de novo.'); }
  const de = versaoDe(raiz), para = prep.para;
  const plano = planejar(raiz, novoDir);
  const precisaNpm = !fs.existsSync(path.join(raiz, 'node_modules')) ||
    (plano.trocar.includes('package-lock.json') && bibliotecasMudaram(path.join(raiz, 'package-lock.json'), path.join(novoDir, 'package-lock.json')));
  const backup = path.join(PASTA_ATU, `backup-${de}-para-${para}`);
  fs.rmSync(backup, { recursive: true, force: true });
  const diario = { de, para, raiz, backup, feitos: [] };
  gravarJson(arq.aplicando, diario);
  const passo = (r, fazer) => {
    const alvo = path.join(raiz, r);
    if (fs.existsSync(alvo)) copiar(alvo, path.join(backup, r));
    diario.feitos.push(r); gravarJson(arq.aplicando, diario);
    fazer(alvo);
  };
  log(`Atualizando o VolktraEditor ${de} → ${para}...`);
  try {
    for (const r of [...plano.adicionar, ...plano.trocar, ...plano.conflitos]) passo(r, (alvo) => copiar(path.join(novoDir, r), alvo));
    for (const r of plano.mesclar) passo(r, (alvo) => fs.writeFileSync(alvo, mesclarFontes(alvo, path.join(novoDir, r))));
    for (const r of plano.apagar) passo(r, (alvo) => fs.rmSync(alvo, { force: true }));
  } catch (e) {
    log(`Erro ao trocar os arquivos: ${e.message}`);
    recuperar(log);
    throw new Error(`Não consegui atualizar (${e.message}). Nada mudou: o VolktraEditor continua na versão ${de}. Feche o programa e tente de novo.`);
  }
  fs.rmSync(arq.aplicando, { force: true });
  log(`  ${plano.adicionar.length} arquivos novos, ${plano.trocar.length + plano.mesclar.length} atualizados, ${plano.apagar.length} removidos.`);

  // arquivos que este computador tinha mudado: o novo já está no lugar; o do usuário vai para o Claude trazer de volta
  let pastaMescla = null;
  if (plano.conflitos.length) {
    pastaMescla = path.join(raiz, 'projetos', `atualizacao-${para}`);
    for (const r of plano.conflitos) {
      copiar(path.join(backup, r), path.join(pastaMescla, 'seu', r));
      const orig = path.join(arq.base, r);
      if (fs.existsSync(orig) && versaoDe(arq.base) === de) copiar(orig, path.join(pastaMescla, 'original', r));
    }
    gravarJson(path.join(pastaMescla, 'pedido.json'), { tipo: 'atualizacao', titulo: `Atualização ${de} → ${para}`, de, para, conflitos: plano.conflitos, status: 'pendente' });
    log(`  ${plano.conflitos.length} arquivo(s) tinham mudanças feitas neste computador (ex.: estilos criados por você).`);
    log('  A versão nova foi instalada e a sua foi guardada: na tela Atualizações, peça ao Claude para trazer suas mudanças de volta.');
  }

  let dependencias = null;
  if (precisaNpm) {
    dependencias = npm ? rodarNpm(raiz, log) : false;
    if (!dependencias) log(process.platform === 'linux' ? 'ATENÇÃO: as bibliotecas não foram instaladas. Rode ./instalar-linux.sh antes de abrir o programa.' : 'ATENÇÃO: as bibliotecas não foram instaladas. Rode o instalador do VolktraEditor antes de abrir o programa.');
  }

  // guarda a cópia original desta versão (para comparar na próxima atualização) e limpa o que sobrou
  try {
    fs.rmSync(arq.base, { recursive: true, force: true });
    if (path.resolve(novoDir) === path.resolve(arq.novo)) fs.renameSync(novoDir, arq.base);
    else fs.cpSync(novoDir, arq.base, { recursive: true, filter: (f) => !protegido(rel(novoDir, f) || '.') || f === novoDir });
  } catch {}
  const antigos = fs.readdirSync(PASTA_ATU).filter((n) => n.startsWith('backup-')).map((n) => ({ n, t: fs.statSync(path.join(PASTA_ATU, n)).mtimeMs })).sort((a, b) => b.t - a.t);
  for (const { n } of antigos.slice(2)) fs.rmSync(path.join(PASTA_ATU, n), { recursive: true, force: true });
  for (const f of [arq.preparada, arq.aplicar]) fs.rmSync(f, { force: true });

  const resultado = { de, para, em: new Date().toISOString(), novidades: prep.novidades || [], conflitos: plano.conflitos,
    pastaMescla: pastaMescla ? rel(raiz, pastaMescla) : null, dependencias, backup };
  gravarJson(arq.ultima, resultado);
  log(`Pronto! VolktraEditor ${para} instalado.`);
  return resultado;
}
export const ultima = () => lerJson(arq.ultima);

// ------------------------------------------------------------------ internet (manifesto no site do VolktraEditor)
/** { disponivel, versao, novidades, zip, sha256, tamanho } — o resultado fica guardado (a tela mostra sem perguntar de novo) */
export async function verificarOnline({ url = URL_ATUALIZACAO, raiz = RAIZ } = {}) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15_000);
  let m;
  try {
    const r = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(r.status === 404 ? 'ainda não há atualização publicada' : `o site respondeu ${r.status}`);
    const texto = await r.text();
    try { m = JSON.parse(texto); } catch { throw new Error('ainda não há atualização publicada'); } // o site devolve a página inicial quando o arquivo não existe
  } catch (e) { throw new Error(`Não consegui conferir as atualizações (${e.name === 'AbortError' ? 'sem resposta da internet' : e.message}).`); }
  finally { clearTimeout(t); }
  if (!m?.versao || !m?.zip || !/^[0-9a-f]{64}$/i.test(m.sha256 || '')) throw new Error('A informação de atualização do site está incompleta.');
  const zip = new URL(m.zip, url).href;
  if (!zip.startsWith('https://')) throw new Error('O endereço da atualização não é seguro (https).');
  const instalada = versaoDe(raiz);
  const v = { instalada, versao: m.versao, disponivel: compararVersoes(m.versao, instalada) > 0, novidades: m.novidades || [], data: m.data || null,
    zip, sha256: m.sha256.toLowerCase(), tamanho: m.tamanho || null, conferidoEm: new Date().toISOString() };
  gravarJson(arq.verificacao, v);
  return v;
}
export const ultimaVerificacao = () => lerJson(arq.verificacao);

/** baixa o pacote do manifesto, confere a impressão digital (sha256) e prepara */
export async function baixarEPreparar(info, aoProgresso = () => {}) {
  fs.mkdirSync(PASTA_ATU, { recursive: true });
  const destino = path.join(PASTA_ATU, `VolktraEditor-${info.versao}.zip`), temp = destino + '.parcial';
  const r = await fetch(info.zip);
  if (!r.ok || !r.body) throw new Error(`Não consegui baixar a atualização (o site respondeu ${r.status}).`);
  const total = Number(r.headers.get('content-length')) || info.tamanho || 0;
  const h = crypto.createHash('sha256'); const fd = fs.openSync(temp, 'w'); let n = 0;
  try {
    for await (const pedaco of r.body) { const b = Buffer.from(pedaco); h.update(b); fs.writeSync(fd, b); n += b.length; aoProgresso({ baixado: n, total }); }
  } finally { fs.closeSync(fd); }
  if (h.digest('hex') !== info.sha256) { fs.rmSync(temp, { force: true }); throw new Error('O arquivo baixado não confere (veio incompleto ou diferente). Tente de novo.'); }
  fs.renameSync(temp, destino);
  try { return preparar({ zip: destino, origem: 'internet' }); } finally { fs.rmSync(destino, { force: true }); }
}

// ------------------------------------------------------------------ linha de comando
const tem = (n) => process.argv.includes('--' + n);
const valor = (n) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function programaAberto() { try { return (await fetch('http://127.0.0.1:' + (process.env.PORTA || 4600) + '/api/info', { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; } }
function pergunta(texto) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((ok) => rl.question(texto, (r) => { rl.close(); ok(String(r).trim()); }));
}
const sim = async (texto) => /^s/i.test(await pergunta(`${texto} (S/N) `));
function janelaWindows(tipo) {
  const script = tipo === 'pasta'
    ? `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Escolha a pasta onde o VolktraEditor ANTIGO está instalado (a que tem a pasta projetos)'; if ($d.ShowDialog() -eq 'OK') { $d.SelectedPath }`
    : `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.OpenFileDialog; $d.Title = 'Escolha o pacote VolktraEditor-x.y.z.zip'; $d.Filter = 'Pacote do VolktraEditor|*.zip'; if ($d.ShowDialog() -eq 'OK') { $d.FileName }`;
  try { return execFileSync('powershell.exe', ['-STA', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' + script], { encoding: 'utf8' }).trim() || null; }
  catch { return null; }
}

function janelaLinux(tipo) {
  const titulo = tipo === 'pasta' ? 'Escolha a instalação antiga do VolktraEditor' : 'Escolha o pacote ZIP do VolktraEditor';
  const opcoes = tipo === 'pasta'
    ? [['kdialog', ['--title', titulo, '--getexistingdirectory', os.homedir()]], ['zenity', ['--file-selection', '--directory', '--title', titulo]]]
    : [['kdialog', ['--title', titulo, '--getopenfilename', os.homedir(), 'Pacote VolktraEditor (*.zip)']], ['zenity', ['--file-selection', '--title', titulo, '--file-filter=Pacote VolktraEditor | *.zip']]];
  for (const [comando, args] of opcoes) {
    const r = spawnSync(comando, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], shell: false });
    if (r.error) continue; // tenta o seletor alternativo apenas se o comando não existir
    if (r.status === 0) return r.stdout.trim() || null; // cancelamento do usuário não abre outro diálogo
  }
  return null;
}

async function escolherCaminho(tipo) {
  const selecionado = process.platform === 'win32' ? janelaWindows(tipo) : process.platform === 'linux' ? janelaLinux(tipo) : null;
  if (selecionado) return selecionado;
  const exemplo = tipo === 'pasta' ? '/caminho/para/VolktraEditor' : '/caminho/para/VolktraEditor-x.y.z.zip';
  const digitado = await pergunta('Não consegui abrir um seletor gráfico. Digite o caminho completo (ou Enter para cancelar):\n' + exemplo + '\n> ');
  return digitado ? path.resolve(digitado.replace(/^['\"]|['\"]$/g, '')) : null;
}
async function esperarFechar() {
  while (await programaAberto()) {
    console.log('\n O VolktraEditor está aberto. Feche a janela dele e espere uns 30 segundos.');
    await pergunta(' Depois aperte Enter para continuar... ');
  }
}
function mostrarPreparada(p) {
  console.log(`\n Versão instalada: ${p.de}  →  nova: ${p.para}`);
  if (p.novidades?.length) { console.log('\n O que mudou:'); for (const n of p.novidades) console.log('  • ' + n); }
  console.log(`\n ${p.resumo.adicionar} arquivos novos · ${p.resumo.trocar} atualizados · ${p.resumo.apagar} removidos`);
  if (p.conflitos.length) console.log(` ${p.conflitos.length} arquivo(s) foram mudados neste computador (ex.: estilos criados por você). A versão nova entra e a sua fica guardada para o Claude trazer de volta.`);
  console.log(' Seus vídeos, projetos, sons, fontes e marcas NÃO são mexidos.');
}

async function assistente() {
  console.log('\n ==========================================================\n    Atualizar o VolktraEditor\n ==========================================================');
  let raiz = RAIZ, prep;
  const ehPacoteNovo = !fs.existsSync(path.join(RAIZ, 'node_modules')) && !fs.existsSync(path.join(RAIZ, 'motor', 'instalacao.json'));
  if (ehPacoteNovo) {
    console.log(`\n Este é o pacote da versão ${versaoDe(RAIZ)}. Agora escolha a pasta onde o VolktraEditor que você já usa está instalado.`);
    await pergunta(' Aperte Enter para abrir a janela de escolher a pasta... ');
    raiz = await escolherCaminho('pasta');
    if (!raiz) { console.log(' Nenhuma pasta escolhida.'); return 1; }
    if (lerJson(path.join(raiz, 'package.json'))?.name !== NOME_PACOTE) { console.log(` A pasta ${raiz} não tem o VolktraEditor instalado (procure o arquivo de inicialização e a pasta projetos).`); return 1; }
    if (path.resolve(raiz) === path.resolve(RAIZ)) { console.log(' Essa é a pasta deste pacote. Escolha a instalação antiga.'); return 1; }
    await esperarFechar();
    prep = preparar({ pasta: RAIZ, raiz, origem: 'pacote extraído' });
  } else {
    await esperarFechar();
    recuperar();
    prep = preparada();
    if (!prep) {
      console.log('\n Conferindo se tem versão nova na internet...');
      try {
        const v = await verificarOnline();
        if (v.disponivel) {
          console.log(` Tem versão nova: ${v.versao} (você tem a ${v.instalada}).`);
          if (await sim(' Baixar agora?')) prep = await baixarEPreparar(v, ({ baixado, total }) => process.stdout.write(`\r Baixando... ${total ? Math.round(100 * baixado / total) + '%' : (baixado / 1048576).toFixed(1) + ' MB'}   `));
          console.log('');
        } else console.log(` Você já tem a versão mais nova (${v.instalada}).`);
      } catch (e) { console.log(' ' + e.message); }
      if (!prep && await sim('\n Você tem o arquivo .zip da versão nova no computador? Escolher o arquivo?')) {
        const zip = await escolherCaminho('zip');
        if (!zip) { console.log(' Nenhum arquivo escolhido.'); return 1; }
        prep = preparar({ zip, origem: 'arquivo' });
      }
      if (!prep) return 0;
    }
  }
  mostrarPreparada(prep);
  if (!await sim('\n Atualizar agora?')) { console.log(' Nada foi mudado.'); if (!ehPacoteNovo) descartar(); return 0; }
  const r = aplicar();
  if (ehPacoteNovo) {
    descartar();
    console.log(`\n Tudo certo. Pode apagar esta pasta (${RAIZ}): o VolktraEditor atualizado é o de ${raiz}.`);
  }
  if (r.conflitos.length) console.log(' Abra o programa → menu Atualizações → "Trazer minhas mudanças de volta".');
  if (r.dependencias === false) return 1;
  return 0;
}

async function principal() {
  if (tem('verificar')) { const v = await verificarOnline(); console.log(v.disponivel ? `Versão nova: ${v.versao} (instalada: ${v.instalada})` : `Já está na versão mais nova (${v.instalada}).`); return 0; }
  if (tem('assistente')) return assistente();
  if (valor('zip')) { await esperarFechar(); mostrarPreparada(preparar({ zip: path.resolve(valor('zip')), forcar: tem('forcar') })); aplicar(); return 0; }
  if (tem('aplicar')) {
    const pid = Number(valor('esperar'));
    if (pid) { console.log('Esperando o VolktraEditor fechar...'); for (let i = 0; i < 120 && vivo(pid); i++) await esperar(500); }
    for (let i = 0; i < 30 && await programaAberto(); i++) await esperar(1000);
    let codigo = 0;
    try {
      if (!preparada()) { recuperar(); fs.rmSync(arq.aplicar, { force: true }); }
      else {
        const r = aplicar();
        if (r.dependencias === false) codigo = 1;
      }
    } catch (e) { console.log('\n' + e.message); codigo = 1; }
    if (tem('reabrir')) {
      if (codigo) await pergunta('\n Aperte Enter para abrir o VolktraEditor... ');
      const p = spawn(process.execPath, [path.join(RAIZ, 'interface', 'servidor.mjs'), '--janela'], { cwd: RAIZ, detached: true, stdio: 'ignore', windowsHide: process.platform === 'win32' });
      p.unref();
      console.log('Abrindo o VolktraEditor...');
      await esperar(1500);
    }
    return codigo;
  }
  console.log('Uso: node motor/atualizar.mjs --verificar | --assistente | --zip ARQ.zip | --aplicar');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal().then((c) => { process.exitCode = c; }, async (e) => {
    console.log('\n ' + (e?.message || e));
    if (tem('assistente')) await pergunta(' Aperte Enter para fechar... ');
    process.exitCode = 1;
  });
}
