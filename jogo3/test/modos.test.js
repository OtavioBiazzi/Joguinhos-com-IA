// node --test jogo3/test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embaralhar, roteiroDe, falaDoTexto, montarTelefone, quemGrava, correnteDe, chaveDo, anterior, elosDe, aparar, impede } from '../src/modos.js';

const falas = (...t) => t.map((caption, i) => ({ i, caption, dur: 2, char: i % 2 ? 'B' : 'A' }));

test('roteiro trocado usa cada texto uma vez e nunca deixa a fala com o próprio texto', () => {
  const ls = falas('oi', 'tchau', 'cadê?', 'ali', 'nunca');
  for (let k = 0; k < 200; k++) { const r = embaralhar(ls); assert.deepEqual(Object.values(r).sort(), [0, 1, 2, 3, 4]); for (const l of ls) assert.notEqual(r[l.i], l.i); }
});
test('roteiro trocado ignora fala sem legenda', () => {
  const r = embaralhar(falas('oi', '', 'tchau')); assert.deepEqual(r, { 0: 2, 2: 0 });
});
test('improviso esconde só as falas que alguém dubla', () => {
  const lines = falas('a', 'b', 'c'), cena = { lines, roteiro: roteiroDe('improviso', lines, (l) => l.char === 'A') };
  assert.equal(falaDoTexto(cena, lines[0]), undefined); assert.equal(falaDoTexto(cena, lines[1]), lines[1]);
  assert.equal(roteiroDe('normal', lines, () => true), null);
});
test('telefone: em toda rodada cada pessoa tem uma corrente só, e cada corrente passa por todos', () => {
  for (const n of [3, 4, 8]) {
    const ids = Array.from({ length: n }, (_, k) => 'p' + k), g = montarTelefone(ids, falas('a', 'b')); assert.equal(g.falas.length, n);
    for (let r = 0; r < n; r++) { assert.equal(new Set(ids.map((p) => correnteDe(g, p, r))).size, n); for (const p of ids) assert.equal(quemGrava(g, correnteDe(g, p, r), r), p); }
    for (let c = 0; c < n; c++) assert.equal(new Set(ids.map((_, r) => quemGrava(g, c, r))).size, n);
    const chaves = ids.flatMap((_, c) => ids.map((_, r) => chaveDo(g, c, r))); assert.equal(new Set(chaves).size, n * n);
  }
});
test('telefone: quem saiu é pulado, e quem não estava só assiste', () => {
  const g = montarTelefone(['a', 'b', 'c'], falas('x')); g.feitos = { '0:0': true, '0:2': true };
  assert.equal(anterior(g, 0, 2), 0); assert.equal(anterior(g, 0, 0), null); assert.equal(anterior(g, 1, 2), null);
  assert.deepEqual(elosDe(g, 0), [0, 2]); assert.equal(correnteDe(g, 'z'), -1);
});
test('aparar tira o silêncio das pontas e recusa gravação muda', () => {
  const p = new Int16Array(3000); p.fill(9000, 1000, 2000); assert.equal(aparar(p, 1000).length, 1239); assert.equal(aparar(new Int16Array(500), 1000), null);
});
test('avisa por que o modo não dá', () => {
  assert.match(impede('telefone', 2), /3 pessoas/); assert.equal(impede('telefone', 3), ''); assert.match(impede('trocado', 2, { lines: falas('a', '') }), /legenda/); assert.equal(impede('improviso', 1), '');
});
