// =====================================================================================
// VolktraEditor — diagnóstico de dependências e preparação da instalação.
// Uso: node motor/instalar.mjs
//   --sem-modelos      apenas verifica se os modelos Whisper já existem
//   --baixar-modelos   permite baixar e testar os modelos Whisper (pode consumir centenas de MB)
// No Windows, o comportamento histórico de baixar modelos por padrão é preservado.
// No Linux, o download é sempre explícito para evitar consumo de dados inesperado.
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
const [maior, menor] = process.versions.node.split('.').map(Number);
const minimoNode = process.platform === 'win32' ? 20 : 22;
const nodeAceito = maior > minimoNode || (maior === minimoNode && (process.platform === 'win32' || menor >= 13));
if (nodeAceito) ok(`Node ${process.versions.node}`);
else falha(`Node ${process.versions.node} é antigo. ${process.platform === 'win32' ? 'Instale Node.js 20 ou mais novo.' : 'Este port exige Node.js 22.13 ou mais novo.'}`);
try { await import('node:sqlite'); ok('SQLite do Node (área YouTube)'); }
catch {
  const msg = `A área YouTube precisa do Node 22.13 ou mais novo (detectado: ${process.versions.node}).`;
  if (process.platform === 'win32') aviso(`${msg} No Windows, atualize pelo instalador oficial do Node.js ou pelo winget.`);
  else falha(msg);
}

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

// ------------------------------------------------------------------ 3. navegador para renderização e vídeos tutorial
etapa('3. Navegador (Playwright / vídeo tutorial)');
{
  const pw = playwright();
  let aberto = null;
  try {
    const b = await pw.chromium.launch({ headless: true });
    await b.close();
    aberto = 'Chromium gerenciado pelo Playwright';
  } catch {}
  if (!aberto) {
    const { acharNavegador } = await import('../interface/janela.mjs');
    const exe = acharNavegador();
    if (exe) {
      try {
        const b = await pw.chromium.launch({ executablePath: exe, headless: true });
        await b.close();
        aberto = exe;
      } catch {}
    }
  }
  if (!aberto && process.platform === 'win32') {
    for (const channel of ['msedge', 'chrome']) {
      try { const b = await pw.chromium.launch({ channel, headless: true }); await b.close(); aberto = channel; break; } catch {}
    }
  }
  if (aberto) ok(`Navegador validado: ${aberto}`);
  else aviso('Não consegui iniciar Chromium, Chrome ou Edge pelo Playwright. Recursos que renderizam/gravam páginas podem falhar; instale o Chromium do Playwright ou um navegador compatível.');
  if (fs.existsSync(path.join(RAIZ, 'node_modules', 'three', 'build', 'three.module.js'))) ok('three.js (elementos 3D)');
  else aviso('Falta o three.js: os vídeos animados com 3D não vão funcionar. Reinstale as dependências com npm ci.');
}

// ------------------------------------------------------------------ 4. fontes
etapa('4. Fontes');
fs.mkdirSync(PASTA_FONTES, { recursive: true });
if (process.platform === 'win32') {
  const WIN_FONTES = path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts');
  for (const [arq, nome] of [['ariblk.ttf', 'Arial Black'], ['impact.ttf', 'Impact']]) {
    const destino = path.join(PASTA_FONTES, arq);
    if (fs.existsSync(destino)) { ok(`${nome} na biblioteca`); continue; }
    const origem = path.join(WIN_FONTES, arq);
    if (fs.existsSync(origem)) { fs.copyFileSync(origem, destino); ok(`${nome} copiada do Windows`); }
    else if (arq === FONTE_PADRAO) falha(`Falta a fonte padrão ${nome} (${arq}). Confira a pasta de fontes do Windows.`);
    else aviso(`Falta a fonte ${nome} (${arq}). Não é obrigatória.`);
  }
} else {
  const destino = path.join(PASTA_FONTES, FONTE_PADRAO);
  if (fs.existsSync(destino)) ok(`Fonte padrão licenciada incluída: ${FONTE_PADRAO}`);
  else falha(`Falta a fonte padrão ${FONTE_PADRAO}. Reponha o arquivo licenciado na pasta fontes/.`);
  if (!fs.existsSync(path.join(PASTA_FONTES, 'impact.ttf'))) aviso('Impact não está incluída. Use uma fonte da biblioteca com licença compatível.');
}
const doKit = sincronizarFontes();
if (doKit) ok(`${doKit} fontes do Kit Premium copiadas`);
const qtd = fs.readdirSync(PASTA_FONTES).filter((f) => /\\.(ttf|otf)$/i.test(f)).length;
ok(`${qtd} fontes na biblioteca`);


// ------------------------------------------------------------------ 5. modelos do Whisper (legenda automática)
etapa('5. Reconhecimento de fala (Whisper local)');
const MODELOS = ['Xenova/whisper-small', 'Xenova/whisper-base'];
const temModelo = (m) => fs.existsSync(path.join(PASTA_MODELOS_VOZ, ...m.split('/'), 'onnx', 'decoder_model_merged_quantized.onnx'));
const somenteConferir = process.argv.includes('--sem-modelos') || (process.platform !== 'win32' && !process.argv.includes('--baixar-modelos'));
if (somenteConferir) MODELOS.forEach((m) => (temModelo(m) ? ok(m) : aviso(`${m} ainda não baixado; será obtido no primeiro uso. Para baixar agora, execute com --baixar-modelos.`)));
else {
  const tr = await transformers();
  for (const m of MODELOS) {
    const ja = temModelo(m);
    if (!ja) console.log(`  Baixando ${m} (só na primeira vez; ${m.endsWith('small') ? '~240' : '~75'} MB)...`);
    try {
      const asr = await tr.pipeline('automatic-speech-recognition', m, { dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' } });
      await asr(new Float32Array(16000), { language: 'portuguese', task: 'transcribe' });
      await asr.dispose?.();
      ok(`${m}${ja ? '' : ' (baixado)'}`);
    } catch (e) { falha(`${m}: ${e.message}. Confira a internet e rode o instalador de novo.`); }
  }
}

// ------------------------------------------------------------------ 6. Claude Code (é ele quem monta a edição)
etapa('6. Claude Code');
const cl = spawnSync('claude', ['--version'], { shell: process.platform === 'win32', encoding: 'utf8' });
if (cl.status === 0 && /\d+\.\d+/.test(cl.stdout || '')) ok(`Claude Code ${cl.stdout.trim()}`);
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
  em: new Date().toISOString(), node: process.versions.node, plataforma: process.platform, sistema: `${os.type()} ${os.release()}`, erros, avisos,
}, null, 1));
process.exit(erros.length ? 1 : 0);
