// Camada central de informações e diretórios da plataforma.
// Este módulo não cria pastas nem executa comandos ao ser importado.
// Cada consumidor decide quando materializar os diretórios necessários.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const plataforma = process.platform;
export const ehWindows = plataforma === 'win32';
export const ehLinux = plataforma === 'linux';
export const ehMacOS = plataforma === 'darwin';

function absolutoOuFallback(valor, fallback) {
  return typeof valor === 'string' && valor.length > 0 && path.isAbsolute(valor)
    ? path.normalize(valor)
    : fallback;
}

/**
 * Retorna os diretórios de usuário do VolktraEditor sem criá-los.
 * Aceita dependências injetadas para permitir testes sem alterar o sistema.
 */
export function obterDiretoriosUsuario({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
  nomeApp = 'VolktraEditor',
} = {}) {
  if (!home || typeof home !== 'string') {
    throw new Error('Não foi possível determinar a pasta pessoal do usuário.');
  }
  if (!nomeApp || typeof nomeApp !== 'string' || nomeApp === '.' || nomeApp === '..') {
    throw new Error('Nome de aplicativo inválido para criar diretórios de usuário.');
  }

  if (platform === 'win32') {
    const roaming = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const local = env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
    const base = path.join(roaming, nomeApp);
    return {
      config: base,
      data: base,
      cache: path.join(local, nomeApp, 'Cache'),
      state: path.join(local, nomeApp, 'State'),
    };
  }

  if (platform === 'darwin') {
    const suporte = path.join(home, 'Library', 'Application Support', nomeApp);
    return {
      config: suporte,
      data: suporte,
      cache: path.join(home, 'Library', 'Caches', nomeApp),
      state: path.join(suporte, 'State'),
    };
  }

  if (platform === 'linux') {
    const configBase = absolutoOuFallback(env.XDG_CONFIG_HOME, path.join(home, '.config'));
    const dataBase = absolutoOuFallback(env.XDG_DATA_HOME, path.join(home, '.local', 'share'));
    const cacheBase = absolutoOuFallback(env.XDG_CACHE_HOME, path.join(home, '.cache'));
    const stateBase = absolutoOuFallback(env.XDG_STATE_HOME, path.join(home, '.local', 'state'));
    return {
      config: path.join(configBase, nomeApp),
      data: path.join(dataBase, nomeApp),
      cache: path.join(cacheBase, nomeApp),
      state: path.join(stateBase, nomeApp),
    };
  }

  throw new Error(`Sistema operacional não suportado: ${platform}`);
}

/** Cria explicitamente os diretórios retornados por obterDiretoriosUsuario(). */
export function garantirDiretoriosUsuario(diretorios, { mode = 0o700 } = {}) {
  for (const diretorio of Object.values(diretorios)) {
    fs.mkdirSync(diretorio, { recursive: true, mode });
  }
  return diretorios;
}
