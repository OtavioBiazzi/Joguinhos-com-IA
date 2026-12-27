// Jogador automático pro navegador: TESTE.robo = robo
window.robo = d => {
  const p = d.p, m = d.m, N = m.nav; let a = d.vozes.find(v => !v.achada); if (!a) a = m.poco ? (Math.hypot(p.x - m.poco.x, p.z - m.poco.z) < 5 ? { x: m.poco.x, z: m.poco.z, reto: true } : m.beira) : m.centro;
  if (d.fim) return { fx: 0, fz: 0 }; const k = a.x + ',' + a.z; if (window.robo.k !== k) { window.robo.k = k; window.robo.L = a.reto ? null : N.campo(a.x, a.z); }
  let dx = a.x - p.x, dz = a.z - p.z; if (!a.reto) { const q = N.descer(window.robo.L, p.x, p.z); if (q && q.dist > 1.2) { dx = q.x - p.x; dz = q.z - p.z; } } const y = Math.atan2(-dx, -dz); let g = y - p.yaw; g = Math.atan2(Math.sin(g), Math.cos(g)); p.yaw += g * .25; return { fx: 0, fz: Math.abs(g) < 1 ? 1 : .2, corre: !d.d.fundo };
};
