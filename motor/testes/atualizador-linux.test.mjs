import test from 'node:test';
import assert from 'node:assert/strict';
import { comandoNpm } from '../atualizar.mjs';
import { obterDiretoriosUsuario } from '../plataforma.mjs';

test('o atualizador escolhe npm nativo no Linux', () => {
  assert.deepEqual(comandoNpm('linux'), { comando: 'npm', shell: false });
});

test('o atualizador preserva npm.cmd no Windows', () => {
  assert.deepEqual(comandoNpm('win32'), { comando: 'npm.cmd', shell: true });
});

test('o diretório de atualização usa XDG_DATA_HOME no Linux', () => {
  const dirs = obterDiretoriosUsuario({
    platform: 'linux',
    home: '/home/teste',
    env: { XDG_DATA_HOME: '/dados/teste' },
  });
  assert.equal(dirs.data, '/dados/teste/VolktraEditor');
  assert.equal(dirs.state, '/home/teste/.local/state/VolktraEditor');
});
