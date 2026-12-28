import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encaixar } from '../src/papeis.js';
const chars = [{ name: 'A', falas: 6 }, { name: 'B', falas: 4 }, { name: 'C', falas: 3 }, { name: 'D', falas: 1 }];
test('quem chegou ganha um papel de quem tem mais falas, e o resto não muda', () => {
  const cast = { A: ['ana'], B: ['bia'], C: ['bia'], D: ['caio'] }; encaixar(cast, chars, ['ana', 'bia', 'caio', 'novo']);
  assert.deepEqual(cast, { A: ['ana'], B: ['novo'], C: ['bia'], D: ['caio'] });
});
test('entraram dois: os dois ganham papel e ninguém fica sem', () => {
  const cast = { A: ['ana'], B: ['ana'], C: ['ana'], D: ['bia'] }; encaixar(cast, chars, ['ana', 'bia', 'x', 'y']);
  assert.equal(new Set(Object.values(cast).flat()).size, 4);
});
test('mais gente que papel, ou todo mundo já com papel: não tira de ninguém', () => {
  const um = { A: ['ana'], B: ['bia'], C: ['caio'], D: ['duda'] }, antes = structuredClone(um); encaixar(um, chars, ['ana', 'bia', 'caio', 'duda', 'novo']); assert.deepEqual(um, antes);
  const dois = { A: ['ana'], B: ['ana'], C: ['bia'], D: ['bia'] }, d = structuredClone(dois); encaixar(dois, chars, ['ana', 'bia']); assert.deepEqual(dois, d);
});
