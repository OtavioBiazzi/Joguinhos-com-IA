import { test } from 'node:test';
import assert from 'node:assert/strict';
let falha = () => false, abertos = 0, vistos = [], detectou = '';
globalThis.self = globalThis;
globalThis.LanguageDetector = { create: async () => ({ detect: async (t) => { detectou = t; return [{ detectedLanguage: 'ru' }]; } }) };
globalThis.Translator = { availability: async () => 'available', create: async () => { abertos++; let quebrou = false; return { translate: async (t) => { vistos.push(t); if (quebrou || falha(t)) { quebrou = true; throw new Error('Other generic failures occurred.'); } return 'pt:' + t; } }; } };
const { traduzirCena, legendaDe } = await import('../src/traduzir.js');
const cena = (...t) => ({ lines: t.map((caption, i) => ({ i, caption })) }), zera = (f) => { falha = f; abertos = 0; vistos = []; };

test('o nome entre colchetes não vai pro tradutor', async () => {
  zera(() => false); const c = cena('[Souichirou Yagami] “Резаки”', '[риса]'); assert.equal(await traduzirCena(c), 'pronta');
  assert.equal(legendaDe(c, c.lines[0], true), '[Souichirou Yagami] pt:“Резаки”'); assert.equal(legendaDe(c, c.lines[0], false), '[Souichirou Yagami] “Резаки”'); assert.ok(!detectou.includes('Yagami'));
});
test('falhou uma vez: abre outro tradutor e consegue', async () => {
  let n = 0; zera((t) => t === 'b1' && !n++); const c = cena('a1', 'b1', 'c1'); await traduzirCena(c); assert.equal(abertos, 2); assert.deepEqual(c.lines.map((l) => legendaDe(c, l, true)), ['pt:a1', 'pt:b1', 'pt:c1']);
});
test('fala que não vai de jeito nenhum fica no original e as outras seguem', async () => {
  zera((t) => t === 'b2'); const c = cena('a2', 'b2', 'c2'); assert.equal(await traduzirCena(c), 'pronta'); assert.deepEqual(c.lines.map((l) => legendaDe(c, l, true)), ['pt:a2', 'b2', 'pt:c2']);
});
test('tudo falhando: mensagem em português, e tentar de novo funciona', async () => {
  zera(() => true); const c = cena('a3', 'b3', 'c3', 'd3'); await assert.rejects(traduzirCena(c), /tradução do Chrome falhou/); zera(() => false); assert.equal(await traduzirCena(c), 'pronta'); assert.equal(legendaDe(c, c.lines[3], true), 'pt:d3');
});
