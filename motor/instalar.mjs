// =====================================================================================
// VolktraEditor — CONFERE A INSTALAÇÃO (roda no fim do "Instalar VolktraEditor.bat")
// Também serve para diagnosticar: node motor\instalar.mjs
//   --sem-modelos   não baixa os modelos do Whisper (só confere)
// Confere: Node, bibliotecas, ffmpeg, placa de vídeo (codificador), navegador, fontes do Windows,
// modelos do Whisper (baixa se faltar) e o Claude Code. Sai com erro se faltar algo obrigatório.
// =====================================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { RAIZ, PASTA_MODELOS_VOZ, ffmpeg, playwright, transformers } from './dependencias.mjs';
import { PASTA_FONTES, FONTE_PADRAO } from './fontes.mjs';
import { sincronizarFontes } from './premium.mjs';

const ok = (t) => console.log(`  [OK]    ${t}`);
const aviso = (t) => { console.log(`  [AVISO] ${t}`); avisos.push(t); };
const falha = (t) => { console.log(`  [ERRO]  ${t}`); erros.push(t); };
const erros = [], avisos = [];
const etapa = (t) => console.log(`\n${t}`);

// ------------------------------------------------------------------ 1. Node
etapa('1. Node.js');
const maior = +process.versions.node.split('.')[0];
if (maior >= 20) ok(`Node ${process.versions.node}`); else falha(`Node ${process.versions.node} é antigo: instale o Node.js LTS (20 ou mais novo) em nodejs.org`);
// área YouTube: banco local no SQLite que vem dentro do Node (node:sqlite, Node 22.13+)
try { await import('node:sqlite'); ok('SQLite do Node (área YouTube)'); }
catch { aviso(`A área YouTube precisa do Node 22.13 ou mais novo (este é o ${process.versions.node}). O resto funciona. Para atualizar: winget upgrade OpenJS.NodeJS.LTS`); }
if (process.platform !== 'win32') aviso('O VolktraEditor foi feito para Windows 10/11. Em outro sistema algumas partes podem não funcionar.');

// ------------------------------------------------------------------ 2. ffmpeg + codificador da placa de vídeo
etapa('2. ffmpeg e placa de vídeo');
let FF = null;
try {
  FF = ffmpeg();
  const v = spawnSync(FF, ['-version']);
  if (v.status === 0) ok(`ffmpeg ${String(v.stdout).match(/version (\S+?)(-|\s)/)?.[1] || ''}`.trim()); else { falha('O ffmpeg não abriu.'); FF = null; }
} catch (e) { falha(e.message); }
if (FF) {
  const nomes = { h264_nvenc: 'NVIDIA (NVENC)', h264_qsv: 'Intel (Quick Sync)', h264_amf: 'AMD (AMF)' };
  const achou = Object.keys(nomes).find((c) => spawnSync(FF, ['-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=black:s=1080x1920:d=0.2:r=30', '-c:v', c, '-f', 'null', '-']).status === 0);
  if (achou) ok(`Vídeo será codificado pela placa: ${nomes[achou]}`);
  else aviso('Nenhuma placa de vídeo compatível: os vídeos saem pelo processador (x264). Funciona, mas é mais lento.');
}

// ------------------------------------------------------------------ 3. navegador (Edge ou Chrome) para os vídeos tutorial
etapa('3. Navegador (para o vídeo tutorial)');
{
  const pw = playwright();
  let aberto = null;
  for (const channel of ['msedge', 'chrome']) {
    try { const b = await pw.chromium.launch({ channel, headless: true }); await b.close(); aberto = channel; break; } catch {}
  }
  if (aberto) ok(aberto === 'msedge' ? 'Microsoft Edge' : 'Google Chrome');
  else aviso('Não achei o Edge nem o Chrome. O formato "vídeo tutorial" precisa de um deles (o Edge já vem no Windows).');
  // three.js (elementos 3D do vídeo animado)
  if (fs.existsSync(path.join(RAIZ, 'node_modules', 'three', 'build', 'three.module.js'))) ok('three.js (elementos 3D)');
  else aviso('Falta o three.js: os vídeos animados com 3D não vão funcionar. Rode de novo o "Instalar VolktraEditor.bat".');
}

// ------------------------------------------------------------------ 4. fontes do Windows (não vêm no pacote: são da Microsoft)
etapa('4. Fontes');
fs.mkdirSync(PASTA_FONTES, { recursive: true });
const WIN_FONTES = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts');
for (const [arq, nome] of [['ariblk.ttf', 'Arial Black'], ['impact.ttf', 'Impact']]) {
  const destino = path.join(PASTA_FONTES, arq);
  if (fs.existsSync(destino)) { ok(`${nome} na biblioteca`); continue; }
  const origem = path.join(WIN_FONTES, arq);
  if (fs.existsSync(origem)) { fs.copyFileSync(origem, destino); ok(`${nome} copiada do Windows`); }
  else if (arq === FONTE_PADRAO) falha(`Falta a fonte ${nome} (${arq}), que é a padrão da legenda. Ela vem com o Windows: confira C:\\Windows\\Fonts.`);
  else aviso(`Falta a fonte ${nome} (${arq}). Não é obrigatória.`);
}
const doKit = sincronizarFontes(); // Kit Premium instalado: as fontes dele vão para fontes\\
if (doKit) ok(`${doKit} fontes do Kit Premium copiadas`);
const qtd = fs.readdirSync(PASTA_FONTES).filter((f) => /\.(ttf|otf)$/i.test(f)).length;
ok(`${qtd} fontes na biblioteca`);

// ------------------------------------------------------------------ 5. modelos do Whisper (legenda automática)
etapa('5. Reconhecimento de fala (Whisper local)');
const MODELOS = ['Xenova/whisper-small', 'Xenova/whisper-base'];
const temModelo = (m) => fs.existsSync(path.join(PASTA_MODELOS_VOZ, ...m.split('/'), 'onnx', 'decoder_model_merged_quantized.onnx'));
if (process.argv.includes('--sem-modelos')) MODELOS.forEach((m) => (temModelo(m) ? ok(m) : aviso(`${m} ainda não baixado (baixa no primeiro uso)`)));
else {
  const tr = await transformers();
  for (const m of MODELOS) {
    const ja = temModelo(m);
    if (!ja) console.log(`  Baixando ${m} (só na primeira vez; ${m.endsWith('small') ? '~240' : '~75'} MB)...`);
    try {
      const asr = await tr.pipeline('automatic-speech-recognition', m, { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' } });
      await asr(new Float32Array(16000), { language: 'portuguese', task: 'transcribe' }); // 1 s de silêncio: confere se roda
      await asr.dispose?.();
      ok(`${m}${ja ? '' : ' (baixado)'}`);
    } catch (e) { falha(`${m}: ${e.message}. Confira a internet e rode o instalador de novo.`); }
  }
}

// ------------------------------------------------------------------ 6. Claude Code (é ele quem monta a edição)
etapa('6. Claude Code');
const cl = spawnSync('claude', ['--version'], { shell: true, encoding: 'utf8' });
if (cl.status === 0 && /\d+\.\d+/.test(cl.stdout)) ok(`Claude Code ${cl.stdout.trim()}`);
else aviso('Claude Code não encontrado. Sem ele dá para usar a interface e o aprimorador de voz, mas não editar os vídeos.');

// ------------------------------------------------------------------ 7. Atalho (abre como programa, em janela própria)
etapa('7. Atalho do aplicativo');
try {
  const { garantirIcone, criarAtalho, acharNavegador } = await import('../interface/janela.mjs');
  const icone = garantirIcone({ RAIZ, ffmpeg: ffmpeg() });
  const lnk = criarAtalho({ RAIZ, ico: icone?.ico });
  if (lnk && process.platform === 'linux') ok(`Entrada "VolktraEditor" criada no menu de aplicativos (${lnk})`);
  else if (lnk) ok('Atalho "VolktraEditor" criado na Área de Trabalho (abre em janela própria, como programa)');
  else if (process.platform === 'linux') aviso('Não consegui criar a entrada .desktop no menu de aplicativos. Inicie com: node interface/servidor.mjs --janela');
  else aviso('Não consegui criar o atalho na Área de Trabalho. Use o "Abrir VolktraEditor.bat".');
  if (!acharNavegador()) aviso('Chromium/Chrome/Edge não encontrado: o VolktraEditor vai abrir no navegador padrão.');
} catch (e) { aviso('Atalho: ' + e.message); }

// ------------------------------------------------------------------ resumo
console.log('\n' + '='.repeat(60));
if (erros.length) {
  console.log(`  Faltou ${erros.length} coisa(s) obrigatória(s):`);
  erros.forEach((e) => console.log('   - ' + e));
} else console.log('  Tudo certo! O VolktraEditor está pronto para usar.');
if (avisos.length) { console.log('  Avisos:'); avisos.forEach((a) => console.log('   - ' + a)); }
console.log('='.repeat(60));
fs.writeFileSync(path.join(RAIZ, 'motor', 'instalacao.json'), JSON.stringify({
  em: new Date().toISOString(), node: process.versions.node, sistema: `${os.type()} ${os.release()}`, erros, avisos,
}, null, 1));
process.exit(erros.length ? 1 : 0);
