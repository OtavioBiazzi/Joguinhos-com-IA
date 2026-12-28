import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ehRar5, crc32 } from '../src/rar.js';
test('rar: reconhece a versão 5 e soma certo, inteiro ou em partes', () => {
  assert.equal(ehRar5([0x52, 0x61, 0x72, 0x21, 0x1a, 7, 1, 0]), true); assert.equal(ehRar5([0x52, 0x61, 0x72, 0x21, 0x1a, 7, 0, 0]), false);
  const b = new TextEncoder().encode('123456789'); assert.equal(crc32(b), 0xcbf43926); assert.equal(crc32(b.subarray(5), crc32(b.subarray(0, 5))), 0xcbf43926);
});
