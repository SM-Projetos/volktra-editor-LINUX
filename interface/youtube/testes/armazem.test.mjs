import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pastaDados } from '../armazem.mjs';

test('YouTube usa XDG_DATA_HOME no Linux e cria a pasta youtube', (t) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-xdg-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const baseDados = path.join(raiz, 'dados');
  const resultado = pastaDados({
    platform: 'linux',
    home: raiz,
    env: { XDG_DATA_HOME: baseDados },
  });
  assert.equal(resultado, path.join(baseDados, 'VolktraEditor', 'youtube'));
  assert.equal(fs.statSync(resultado).isDirectory(), true);
});

test('YouTube mantém o override VOLKTRA_YT_DADOS', (t) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-override-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const personalizado = path.join(raiz, 'banco-personalizado');
  const resultado = pastaDados({
    platform: 'linux',
    home: raiz,
    env: { VOLKTRA_YT_DADOS: personalizado, XDG_DATA_HOME: path.join(raiz, 'xdg') },
  });
  assert.equal(resultado, personalizado);
  assert.equal(fs.statSync(resultado).isDirectory(), true);
});

test('YouTube usa o diretório de dados padrão quando XDG_DATA_HOME não existe', (t) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-home-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const resultado = pastaDados({
    platform: 'linux',
    home: raiz,
    env: {},
  });
  assert.equal(resultado, path.join(raiz, '.local', 'share', 'VolktraEditor', 'youtube'));
  assert.equal(fs.statSync(resultado).isDirectory(), true);
});

test('YouTube preserva APPDATA no Windows', { skip: process.platform !== 'win32' }, (t) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-win-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const appData = path.join(raiz, 'Roaming');
  const resultado = pastaDados({
    platform: 'win32',
    home: raiz,
    env: { APPDATA: appData },
  });
  assert.equal(resultado, path.join(appData, 'VolktraEditor', 'youtube'));
  assert.equal(fs.statSync(resultado).isDirectory(), true);
});
