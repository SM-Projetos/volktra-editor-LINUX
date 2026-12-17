import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pastaDados } from '../armazem.mjs';

test('Linux usa XDG_DATA_HOME para armazenar os dados do YouTube', () => {
  const temporario = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-xdg-'));
  try {
    const base = path.join(temporario, 'dados');
    const obtido = pastaDados({
      platform: 'linux',
      home: path.join(temporario, 'home'),
      env: { XDG_DATA_HOME: base },
    });
    assert.equal(obtido, path.join(base, 'VolktraEditor', 'youtube'));
    assert.equal(fs.statSync(obtido).isDirectory(), true);
  } finally {
    fs.rmSync(temporario, { recursive: true, force: true });
  }
});

test('Linux usa ~/.local/share quando XDG_DATA_HOME não está definido', () => {
  const temporario = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-home-'));
  try {
    const home = path.join(temporario, 'home');
    const obtido = pastaDados({ platform: 'linux', home, env: {} });
    assert.equal(obtido, path.join(home, '.local', 'share', 'VolktraEditor', 'youtube'));
    assert.equal(fs.statSync(obtido).isDirectory(), true);
  } finally {
    fs.rmSync(temporario, { recursive: true, force: true });
  }
});

test('VOLKTRA_YT_DADOS mantém precedência sobre os diretórios padrão', () => {
  const temporario = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-custom-'));
  try {
    const destino = path.join(temporario, 'banco-personalizado');
    const obtido = pastaDados({
      platform: 'linux',
      home: temporario,
      env: { VOLKTRA_YT_DADOS: destino, XDG_DATA_HOME: path.join(temporario, 'xdg') },
    });
    assert.equal(obtido, destino);
    assert.equal(fs.statSync(destino).isDirectory(), true);
  } finally {
    fs.rmSync(temporario, { recursive: true, force: true });
  }
});

test('Windows preserva APPDATA/VolktraEditor/youtube quando APPDATA existe', { skip: process.platform !== 'win32' }, () => {
  const temporario = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-win-'));
  try {
    const appData = path.join(temporario, 'Roaming');
    const obtido = pastaDados({ platform: 'win32', home: temporario, env: { APPDATA: appData } });
    assert.equal(obtido, path.join(appData, 'VolktraEditor', 'youtube'));
  } finally {
    fs.rmSync(temporario, { recursive: true, force: true });
  }
});
