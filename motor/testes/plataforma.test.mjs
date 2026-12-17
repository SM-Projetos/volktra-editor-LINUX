import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import {
  ehLinux,
  ehMacOS,
  ehWindows,
  obterDiretoriosUsuario,
} from '../plataforma.mjs';

test('a plataforma exportada corresponde ao Node em execução', () => {
  assert.equal(ehWindows, process.platform === 'win32');
  assert.equal(ehLinux, process.platform === 'linux');
  assert.equal(ehMacOS, process.platform === 'darwin');
});

test('Linux usa os diretórios XDG informados pelo usuário', () => {
  const dirs = obterDiretoriosUsuario({
    platform: 'linux',
    home: '/home/teste',
    env: {
      XDG_CONFIG_HOME: '/dados/config',
      XDG_DATA_HOME: '/dados/share',
      XDG_CACHE_HOME: '/temporarios/cache',
      XDG_STATE_HOME: '/dados/state',
    },
  });
  assert.deepEqual(dirs, {
    config: '/dados/config/VolktraEditor',
    data: '/dados/share/VolktraEditor',
    cache: '/temporarios/cache/VolktraEditor',
    state: '/dados/state/VolktraEditor',
  });
});

test('Linux ignora valores XDG relativos e usa os padrões da especificação', () => {
  const dirs = obterDiretoriosUsuario({
    platform: 'linux',
    home: '/home/teste',
    env: {
      XDG_CONFIG_HOME: 'config-relativa',
      XDG_DATA_HOME: '',
      XDG_CACHE_HOME: '../cache',
      XDG_STATE_HOME: 'state-relativo',
    },
  });
  assert.deepEqual(dirs, {
    config: '/home/teste/.config/VolktraEditor',
    data: '/home/teste/.local/share/VolktraEditor',
    cache: '/home/teste/.cache/VolktraEditor',
    state: '/home/teste/.local/state/VolktraEditor',
  });
});

test('Windows mantém dados de configuração no perfil roaming e cache no perfil local', () => {
  const dirs = obterDiretoriosUsuario({
    platform: 'win32',
    home: 'C:\\Users\\teste',
    env: {
      APPDATA: 'C:\\Users\\teste\\Roaming',
      LOCALAPPDATA: 'C:\\Users\\teste\\Local',
    },
  });
  assert.equal(dirs.config, path.join('C:\\Users\\teste\\Roaming', 'VolktraEditor'));
  assert.equal(dirs.data, dirs.config);
  assert.equal(dirs.cache, path.join('C:\\Users\\teste\\Local', 'VolktraEditor', 'Cache'));
});

test('macOS usa Application Support e Caches', () => {
  const dirs = obterDiretoriosUsuario({
    platform: 'darwin',
    home: '/Users/teste',
    env: {},
  });
  assert.equal(dirs.config, path.join('/Users/teste', 'Library', 'Application Support', 'VolktraEditor'));
  assert.equal(dirs.cache, path.join('/Users/teste', 'Library', 'Caches', 'VolktraEditor'));
});

test('rejeita plataforma desconhecida e nome de aplicativo inválido', () => {
  assert.throws(() => obterDiretoriosUsuario({ platform: 'freebsd', home: '/home/teste' }), /não suportado/);
  assert.throws(() => obterDiretoriosUsuario({ platform: 'linux', home: '/home/teste', nomeApp: '..' }), /inválido/);
});
