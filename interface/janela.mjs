// VolktraEditor — abertura da interface como janela de aplicativo.
// Windows: Edge/Chrome, perfil próprio e atalho .lnk.
// Linux: Chromium/Chrome/Edge, perfil em XDG_CONFIG_HOME e atalho .desktop no menu de aplicativos.
// macOS: Chrome/Edge e abertura pelo navegador padrão quando não houver navegador compatível.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync, execFile } from 'node:child_process';
import { obterDiretoriosUsuario } from '../motor/plataforma.mjs';

const diretorios = obterDiretoriosUsuario();
export const PASTA_APP = process.platform === 'win32' && !process.env.APPDATA
  ? path.join(os.homedir(), '.config', 'VolktraEditor')
  : diretorios.config;

function executavelNoPath(nomes, { env = process.env, platform = process.platform, existsSync = fs.existsSync } = {}) {
  const extensoes = platform === 'win32'
    ? (env.PATHEXT || '.EXE;.CMD;.BAT').split(';')
    : [''];
  for (const pasta of String(env.PATH || '').split(path.delimiter).filter(Boolean)) {
    for (const nome of nomes) {
      for (const ext of extensoes) {
        const candidato = path.join(pasta, nome + ext);
        if (!existsSync(candidato)) continue;
        if (platform === 'win32') return candidato;
        try { fs.accessSync(candidato, fs.constants.X_OK); return candidato; } catch {}
      }
    }
  }
  return null;
}

/** Edge/Chrome no Windows; Chromium, Chrome ou Edge no Linux/macOS. */
export function acharNavegador({ platform = process.platform, env = process.env, existsSync = fs.existsSync } = {}) {
  if (platform === 'win32') {
    const bases = [env['ProgramFiles(x86)'], env.ProgramFiles, env.LOCALAPPDATA].filter(Boolean);
    const candidatos = [];
    for (const b of bases) candidatos.push(path.join(b, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    for (const b of bases) candidatos.push(path.join(b, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    return candidatos.find(existsSync) || executavelNoPath(['msedge', 'chrome'], { env, platform, existsSync });
  }

  const nomes = platform === 'darwin'
    ? ['Google Chrome', 'Microsoft Edge', 'Chromium', 'google-chrome', 'microsoft-edge', 'chromium']
    : ['chromium', 'chromium-browser', 'google-chrome-stable', 'google-chrome', 'microsoft-edge-stable', 'microsoft-edge'];
  const candidatos = platform === 'darwin'
    ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ...nomes.slice(3).map((n) => n),
      ]
    : [];
  for (const candidato of candidatos) if (path.isAbsolute(candidato) && existsSync(candidato)) return candidato;
  return executavelNoPath(nomes, { env, platform, existsSync });
}

/** Abre a URL no navegador padrão do sistema. */
export function abrirNoNavegadorPadrao(url, { platform = process.platform } = {}) {
  const comando = platform === 'win32' ? 'rundll32'
    : platform === 'darwin' ? 'open' : 'xdg-open';
  const args = platform === 'win32' ? ['url.dll,FileProtocolHandler', url] : [url];
  const processo = execFile(comando, args, { windowsHide: true });
  processo.on('error', () => {});
  return processo;
}

/** Abre a interface em modo aplicativo, sem abas nem barra de endereço. */
export function abrirJanela(url, { log = () => {}, platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const exe = acharNavegador({ platform, env });
  if (!exe) {
    abrirNoNavegadorPadrao(url, { platform });
    log('Chromium/Chrome/Edge não encontrado: abri no navegador padrão.');
    return false;
  }
  const pastaApp = platform === 'win32' && !env.APPDATA
    ? path.join(home, '.config', 'VolktraEditor')
    : obterDiretoriosUsuario({ platform, env, home }).config;
  const perfil = path.join(pastaApp, 'janela');
  const primeira = !fs.existsSync(perfil);
  fs.mkdirSync(perfil, { recursive: true, mode: 0o700 });
  // Desativa execução em segundo plano para o perfil dedicado do aplicativo.
  const estado = path.join(perfil, 'Local State');
  try {
    const j = fs.existsSync(estado) ? JSON.parse(fs.readFileSync(estado, 'utf8')) : {};
    if (j.background_mode?.enabled !== false) {
      j.background_mode = { enabled: false };
      fs.writeFileSync(estado, JSON.stringify(j), { mode: 0o600 });
    }
  } catch {}
  const args = [
    `--app=${url}`, `--user-data-dir=${perfil}`, '--no-first-run', '--no-default-browser-check',
    '--disable-features=Translate,msEdgeStartupBoost',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
  ];
  if (primeira) args.push('--window-size=1500,930');
  const p = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: platform === 'win32' });
  p.on('error', () => abrirNoNavegadorPadrao(url, { platform }));
  p.unref();
  return true;
}

/**
 * Vigia da janela: o programa fecha quando nenhuma janela manda sinal por `tolerancia` ms e não há trabalho rodando
 * (edição do Claude, upload, voz...). ocupado() → texto do que está rodando, ou null.
 */
export function criarVigia({ ocupado = () => null, aoFechar, log = () => {}, tolerancia = 90_000, espera = 90_000 }) {
  const inicio = Date.now();
  let ultimo = 0, avisado = null;
  const timer = setInterval(() => {
    const semSinal = ultimo ? Date.now() - ultimo : Date.now() - inicio;
    if (semSinal < (ultimo ? tolerancia : espera)) { avisado = null; return; }
    const trabalho = ocupado();
    if (trabalho) { if (avisado !== trabalho) { log(`Janela fechada, mas ainda ${trabalho}: termino em segundo plano antes de fechar.`); avisado = trabalho; } return; }
    clearInterval(timer);
    log('Janela fechada: encerrando o VolktraEditor.');
    aoFechar();
  }, 3000);
  timer.unref?.();
  return {
    sinal() { ultimo = Date.now(); },
    saiu() { ultimo = Date.now() - tolerancia + 8000; },
  };
}

/** Gera o ícone PNG; o ICO é mantido para o atalho do Windows. */
export function garantirIcone({ RAIZ, ffmpeg, platform = process.platform }) {
  const ico = path.join(RAIZ, 'interface', 'icone.ico');
  const png = path.join(RAIZ, 'interface', 'icone.png');
  if (platform === 'win32' && fs.existsSync(ico) && fs.existsSync(png)) return { ico, png };
  if (platform !== 'win32' && fs.existsSync(png)) return { ico: null, png };
  const fonte = ['exo-2-900.ttf', 'russo-one-400.ttf', 'ariblk.ttf']
    .map((f) => path.join(RAIZ, 'fontes', f)).find((f) => fs.existsSync(f));
  if (!fonte) return null;
  const f = fonte.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const filtro = `color=c=0x050605:s=256x256,format=rgba,drawbox=x=10:y=10:w=236:h=236:color=0x22F23C@0.16:t=fill,`
    + `drawbox=x=10:y=10:w=236:h=236:color=0x22F23C@0.85:t=6,`
    + `drawtext=fontfile='${f}':text='V':fontsize=190:fontcolor=0x22F23C:x=(w-tw)/2:y=(h-th)/2+6:shadowcolor=0x22F23C@0.5:shadowx=0:shadowy=0`;
  const r1 = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', filtro, '-frames:v', '1', png], { windowsHide: platform === 'win32' });
  if (r1.status !== 0) return null;
  if (platform !== 'win32') return { ico: null, png };
  const r2 = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', png, '-vf', 'scale=256:256', ico], { windowsHide: true });
  return r2.status === 0 ? { ico, png } : null;
}

function escaparArgumentoExec(valor) {
  return String(valor).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/%/g, '%%');
}

function escaparValorDesktop(valor) {
  return String(valor).replace(/\\/g, '\\\\').replace(/[\r\n]/g, '');
}

/** Cria atalho no menu do Linux ou na Área de Trabalho do Windows. */
export function criarAtalho({
  RAIZ, ico, platform = process.platform, env = process.env, home = os.homedir(),
  execPath = process.execPath,
} = {}) {
  if (platform === 'linux') {
    const dirs = obterDiretoriosUsuario({ platform, env, home });
    const pasta = path.join(path.dirname(dirs.data), 'applications');
    fs.mkdirSync(pasta, { recursive: true, mode: 0o755 });
    const arquivo = path.join(pasta, 'volktra-editor.desktop');
    const script = path.join(RAIZ, 'interface', 'servidor.mjs');
    const icone = ico || path.join(RAIZ, 'interface', 'icone.png');
    const linhas = [
      '[Desktop Entry]',
      'Version=1.0',
      'Type=Application',
      'Name=VolktraEditor',
      'Comment=Editor de vídeos local',
      `Exec="${escaparArgumentoExec(execPath)}" "${escaparArgumentoExec(script)}" --janela`,
      `Path=${escaparValorDesktop(RAIZ)}`,
      ...(fs.existsSync(icone) ? [`Icon=${icone}`] : []),
      'Terminal=false',
      'Categories=AudioVideo;Video;AudioVideoEditing;',
      'StartupNotify=true',
      '',
    ];
    fs.writeFileSync(arquivo, linhas.join('\n'), { encoding: 'utf8', mode: 0o644 });
    fs.chmodSync(arquivo, 0o644);
    return arquivo;
  }
  if (platform !== 'win32') return null;
  const bat = path.join(RAIZ, 'Abrir VolktraEditor.bat');
  const ps = `$d=[Environment]::GetFolderPath('Desktop'); $l=Join-Path $d 'VolktraEditor.lnk';
$s=(New-Object -ComObject WScript.Shell).CreateShortcut($l); $s.TargetPath=$env:VE_BAT; $s.WorkingDirectory=$env:VE_RAIZ;
$s.WindowStyle=7; $s.Description='VolktraEditor'; if ($env:VE_ICO) { $s.IconLocation=$env:VE_ICO + ',0' }; $s.Save(); Write-Output $l`;
  const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', ps],
    { encoding: 'utf8', windowsHide: true, env: { ...env, VE_BAT: bat, VE_RAIZ: RAIZ, VE_ICO: ico || '' } });
  return r.status === 0 ? r.stdout.trim() : null;
}
