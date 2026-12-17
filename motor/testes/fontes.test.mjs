import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { FONTE_PADRAO, PASTA_FONTES } from '../fontes.mjs';

test('a fonte padrão respeita a plataforma sem redistribuir fontes proprietárias', () => {
  if (process.platform === 'win32') {
    assert.equal(FONTE_PADRAO, 'ariblk.ttf');
  } else {
    assert.equal(FONTE_PADRAO, 'montserrat-900.ttf');
    assert.equal(fs.existsSync(path.join(PASTA_FONTES, FONTE_PADRAO)), true);
  }
});
