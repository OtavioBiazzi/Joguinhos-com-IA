// node jogo1/test/regras.test.js
// Percorre todas as profundidades a pé e confere as regras que sustentam o jogo.
const assert = require('assert'), M = require('../src/mundo.js'), { Descida } = require('../src/regras.js');
const DT = 1 / 60, hyp = Math.hypot;
function ir(d, alvo, corre, para, max = 9000) {
  const L = d.m.nav.campo(alvo.x, alvo.z); let n = 0, preso = 0;
  while (n++ < max && !para(d)) {
    const p = d.p, q = d.m.nav.descer(L, p.x, p.z); let dx = alvo.x - p.x, dz = alvo.z - p.z; if (q && q.dist > 1.2) { dx = q.x - p.x; dz = q.z - p.z; }
    p.yaw = Math.atan2(-dx, -dz); if (preso > 40) p.yaw += Math.sin(n * .1) * 1.4; d.passo(DT, { fx: 0, fz: 1, corre, agacha: false }); d.ev.length = 0; preso = p.vel < .4 ? preso + 1 : Math.max(0, preso - 2);
  }
  return para(d);
}
const mundos = M.NIVEIS.map((_, i) => { const t = Date.now(), m = M.gerar(i), g = M.malhaCaverna(m); console.log(M.NIVEIS[i].nome.padEnd(10), `${Date.now() - t} ms, ${g.V.length / 3 | 0} vértices, ${m.salas.length} salas`); return m; });
// 1. toda voz e toda saída são alcançáveis andando de verdade (sem criaturas)
for (const m of mundos.slice(0, 4)) {
  const d = new Descida(m); d.ouvintes = []; d.falsas = [];
  for (const v of d.vozes) assert(ir(d, v, true, () => v.achada), `voz ${v.i} inalcançável em ${m.def.nome}`);
  assert(ir(d, m.beira, true, x => hyp(x.p.x - m.poco.x, x.p.z - m.poco.z) < m.poco.r + 2.2), 'beira inalcançável em ' + m.def.nome);
  let n = 0; while (!d.saiu && n++ < 600) { d.p.yaw = Math.atan2(-(m.poco.x - d.p.x), -(m.poco.z - d.p.z)); d.passo(DT, { fx: 0, fz: 1 }); } assert(d.saiu, 'não caiu em ' + m.def.nome); console.log(m.def.nome.padEnd(10), 'terminou em', Math.round(d.t), 's correndo');
}
// 2. o poço não deixa descer sem as vozes
{ const d = new Descida(mundos[0]); ir(d, mundos[0].beira, true, x => hyp(x.p.x - x.m.poco.x, x.p.z - x.m.poco.z) < 4.5); for (let i = 0; i < 400; i++) { d.p.yaw = Math.atan2(-(d.m.poco.x - d.p.x), -(d.m.poco.z - d.p.z)); d.passo(DT, { fx: 0, fz: 1 }); } assert(!d.saiu); }
// 3. o Ouvinte vai até o ECO, não até você
{ const d = new Descida(mundos[1]), b = d.ouvintes[0]; const L = d.m.nav.campo(b.x, b.z); let s = null; for (const q of d.m.salas) { const k = L[q.i]; if (k > 14 && k < 34 && (!s || k < s.k)) s = { ...q, k }; } b.espera = 99; Object.assign(d.p, { x: s.x, y: s.y + .1, z: s.z }); d.chamar(true); const onde = { x: d.p.x, z: d.p.z }; assert(b.alvo && hyp(b.alvo.x - onde.x, b.alvo.z - onde.z) < .1, 'não ouviu o grito');
  Object.assign(d.p, { x: d.m.inicio.x, y: d.m.inicio.y + .1, z: d.m.inicio.z }); let min = 99; for (let i = 0; i < 60 * 25; i++) { d.passo(DT, { fx: 0, fz: 0 }); min = Math.min(min, hyp(b.x - onde.x, b.z - onde.z)); } assert(min < 2.5, 'não foi investigar: ' + min); assert(d.vivo); }
// 4. parado e quieto ao lado dele, você vive; correndo, ele te caça
{ const d = new Descida(mundos[1]), b = d.ouvintes[0]; Object.assign(d.p, { x: d.m.inicio.x, z: d.m.inicio.z }); const q = d.m.nav.perto(d.p.x + 3, d.p.z + 1); Object.assign(b, { x: q.x, y: q.y, z: q.z, estado: 'espera', espera: 6 }); for (let i = 0; i < 300; i++) d.passo(DT, { fx: 0, fz: 0 }); assert(d.vivo && b.estado === 'espera', 'te achou parado'); d.som('passo', d.p.x, d.p.y, d.p.z, 13, { meu: true }); assert.equal(b.estado, 'caca'); }
// 5. no Fundo: parar mata, chegar ao centro e calar vence, falar no fim mata
for (const caso of ['parado', 'cala', 'fala']) { const d = new Descida(mundos[4]); if (caso === 'parado') { for (let i = 0; i < 60 * 12; i++) d.passo(DT, { fx: 0, fz: 0 }); assert(!d.vivo); continue; }
  assert(ir(d, d.m.centro, false, x => x.fim || !x.vivo) && d.vivo, 'não chegou ao centro'); let foi = false; for (let i = 0; i < 60 * 45 && !foi && d.vivo; i++) { if (caso === 'fala' && i === 400) d.fim.falou = true; d.passo(DT, { fx: 0, fz: 0 }); foi = d.ev.some(e => e.tipo === 'silencio'); } assert.equal(foi, caso === 'cala', caso); if (caso === 'cala') console.log('O Fundo', 'terminou em', Math.round(d.t), 's andando'); }
console.log('ok');
