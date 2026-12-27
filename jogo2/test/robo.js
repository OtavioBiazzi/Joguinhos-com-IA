// Jogador automático usado nos testes (node e navegador).
(function (root) {
const J = typeof module !== 'undefined' && module.exports ? require('../src/sim.js') : root.JOGO;
const { B_FIRE, B_DASH, B_ESP } = J;
function robo(sim, e, plano, reflexo) {
  const r = Math.hypot(e.x, e.z), tx = -e.z / r, tz = e.x / r;
  let mx = 0, mz = 0, b = B_FIRE;
  const s = Math.floor(sim.t / 170 + e.id) % 2 ? 1 : -1;
  if (plano.trava != null) { const p = sim.travas[plano.trava]; mx = p.x - e.x; mz = p.z - e.z; if (Math.hypot(mx, mz) < 1.2) { mx = tx * s * .4; mz = tz * s * .4; } }
  else { const q = e.cls === 'marreta' ? 6.5 : 14; mx = tx * s * .8 + e.x / r * (q - r) * .4; mz = tz * s * .8 + e.z / r * (q - r) * .4; }
  if (J.rnd(sim.t >> 5, e.id + 50) < reflexo) for (const p of sim.perigos) {
    if (p.k === 's') { const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz); if (d < p.r + .6 && sim.t < p.fim) { mx = dx / (d || 1) + .1; mz = dz / (d || 1); if (p.fim - sim.t < 10) b |= B_DASH; } }
    if (p.k === 'w' && sim.t >= p.ini) { const d = Math.hypot(e.x - p.x, e.z - p.z) - p.r; if (d > 0 && d < 1.6) { b |= B_DASH; mx = (p.x - e.x); mz = (p.z - e.z); } }
    if (p.k === 'b' && sim.t >= p.ini) { let d = (Math.atan2(e.x, e.z) - p.ang) * p.s; if (d > 0 && d * r < 4) { b |= B_DASH; mx = -tx * -p.s; mz = -tz * -p.s; } }
  }
  for (const o of sim.orbes) { const d = Math.hypot(o.x + o.vx * 8 - e.x, o.z + o.vz * 8 - e.z); if (o.y < 4 && d < 1.8 && J.rnd(sim.t >> 4, e.id) < reflexo) { mx = -o.vz * 9; mz = o.vx * 9; if (d < 1) b |= B_DASH; } }
  if (e.espCd === 0) b |= B_ESP;
  const a = sim.miraAuto(e);
  return [mx, mz, a.x + Math.sin(sim.t * .21) * 1.7, a.y + Math.sin(sim.t * .13) * 1.4, a.z, b];
}

if (typeof module !== 'undefined' && module.exports) module.exports = robo; else root.robo = robo;
})(this);
