import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { acharNavegador, criarAtalho } from '../../interface/janela.mjs';

test('acharNavegador encontra Chromium executável pelo PATH no Linux', (t) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-browser-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const chromium = path.join(raiz, 'chromium');
  fs.writeFileSync(chromium, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  fs.chmodSync(chromium, 0o755);
  assert.equal(acharNavegador({
    platform: 'linux',
    env: { PATH: raiz },
  }), chromium);
});

test('acharNavegador retorna null quando nenhum navegador compatível existe', () => {
  assert.equal(acharNavegador({
    platform: 'linux',
    env: { PATH: '' },
    existsSync: () => false,
  }), null);
});

test('criarAtalho Linux cria entrada .desktop no diretório XDG applications', (t) => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'volktra-desktop-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const dados = path.join(raiz, 'dados do usuário');
  const app = path.join(raiz, 'Volktra Editor');
  const icone = path.join(app, 'interface', 'icone.png');
  fs.mkdirSync(path.dirname(icone), { recursive: true });
  fs.writeFileSync(icone, 'png-de-teste');
  const arquivo = criarAtalho({
    RAIZ: app,
    ico: icone,
    platform: 'linux',
    env: { XDG_DATA_HOME: dados },
    home: raiz,
    execPath: '/usr/bin/node',
  });
  assert.equal(arquivo, path.join(dados, 'applications', 'volktra-editor.desktop'));
  const texto = fs.readFileSync(arquivo, 'utf8');
  assert.match(texto, /^\[Desktop Entry\]$/m);
  assert.match(texto, /^Type=Application$/m);
  assert.match(texto, /^Name=VolktraEditor$/m);
  assert.match(texto, /^Exec="\/usr\/bin\/node" ".+interface\/servidor\.mjs" --janela$/m);
  assert.match(texto, /^Path=.+Volktra Editor$/m);
  assert.match(texto, /^Icon=.+interface\\/icone\\.png$/m);
  assert.match(texto, /^Terminal=false$/m);
  assert.equal(fs.statSync(arquivo).mode & 0o777, 0o644);
});
