// node jogo2/test/sim.test.js
// Um robô joga os 4 titãs. Confere: determinismo, "eu do passado repete o que viveu", e se dá pra ganhar.
const J = require('../src/sim.js');
const { Sim, NIVEIS, LOOP } = J;
const robo = require('./robo.js');
const assert = require('assert');

let falhou = false;
for (const reflexo of [0.5, 0.9]) for (let n = 0; n < NIVEIS.length; n++) {
  const recs = [], log = []; let ganhou = 0;
  for (let v = 0; v < 11; v++) {
    const pool = NIVEIS[n].libera, cls = pool[[0, 0, 1, 2, 0, 3, 0, 1][v % 8] % pool.length];
    const sim = new Sim(n, recs, { id: v, cls });
    const plano = { trava: NIVEIS[n].travas ? v % 3 : null };
    const mortes = {};
    while (sim.t < LOOP && !sim.ganhou) { sim.step(sim.vivo.alive ? robo(sim, sim.vivo, plano, reflexo) : null); for (const x of sim.eventos) if (x.tipo === 'morte') mortes[x.id] = sim.t; sim.eventos.length = 0; }
    recs.push({ id: v, cls, inp: sim.gravacao, morreu: !sim.vivo.alive });
    log.push(Math.round((1 - sim.hp / sim.hpMax) * 100) + '%' + (sim.vivo.alive ? '' : '†' + (mortes[v] / 60 | 0)));
    if (sim.ganhou) { ganhou = v + 1;
      // replay só com gravações tem que dar exatamente o mesmo resultado
      const r1 = new Sim(n, recs, null); while (r1.t < sim.t) r1.step(null);
      assert(r1.ganhou, 'replay divergiu no nível ' + n); break; }
  }
  console.log(`reflexo ${reflexo} ${NIVEIS[n].nome.padEnd(12)} ${ganhou ? 'venceu em ' + ganhou : 'NAO VENCEU'}  ${log.join(' ')}`);
  if (!ganhou && reflexo > .6) falhou = true;
}
if (falhou) process.exit(1);
console.log('ok');
