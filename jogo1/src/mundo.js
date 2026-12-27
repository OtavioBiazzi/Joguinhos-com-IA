// Gera as cavernas (campo de densidade: positivo = rocha, negativo = ar), a malha e o mapa de caminhos.
// Sem tela e sem Math.random(): cada profundidade nasce sempre igual da sua semente.
(function (root) {
  const NX = 104, NY = 40, NZ = 104, C = 0.8;      // 83 x 32 x 83 metros
  const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const NIVEIS = [
    { nome: 'A Boca', prof: 40, semente: 11, salas: 5, vozes: 2, ouvintes: 0, falsas: 0, eco: 5, seixos: 3,
      texto: 'Onze pessoas desceram aqui em 1974. Nenhuma subiu. As vozes delas ainda estão lá embaixo.' },
    { nome: 'O Ouvinte', prof: 180, semente: 23, salas: 8, vozes: 3, ouvintes: 1, falsas: 0, eco: 5, seixos: 4,
      texto: 'Tem alguma coisa andando. Ela não tem olhos.' },
    { nome: 'As Falsas', prof: 420, semente: 37, salas: 9, vozes: 3, ouvintes: 1, falsas: 2, eco: 6, seixos: 4,
      texto: 'Nem tudo que responde é gente. A voz falsa treme.' },
    { nome: 'O Coro', prof: 900, semente: 58, salas: 11, vozes: 3, ouvintes: 2, falsas: 3, eco: 7, seixos: 5,
      texto: 'Aqui o abismo já aprendeu a falar.' },
    { nome: 'O Fundo', prof: 1974, semente: 71, salas: 8, vozes: 0, ouvintes: 0, falsas: 0, eco: 0, seixos: 0, fundo: true,
      texto: 'O seu eco desceu junto. Ele está dez segundos atrás. Não pare e não volte.' },
  ];

  function sorteio(s) { let t = s >>> 0; return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }
  function h3(x, y, z) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 & 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function ruido(x, y, z) {   // -1..1
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let u = x - X, v = y - Y, w = z - Z; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const l = (a, b, k) => a + (b - a) * k, c = (i, j, k) => h3(X + i, Y + j, Z + k);
    return 2 * l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) - 1;
  }

  function planta(n, tent) {
    const d = NIVEIS[n], r = sorteio(d.semente * 1000 + tent), S = [], T = [];
    if (d.fundo) {            // corredor único em espiral, sempre descendo, até o salão final
      for (let i = 0; i < d.salas; i++) {
        const k = i / (d.salas - 1), a = i * 1.02 + .6, fim = i === d.salas - 1, R = fim ? 0 : 34 - i * 2.2;
        S.push({ x: 41.6 + Math.sin(a) * R, z: 41.6 + Math.cos(a) * R, y: fim ? 5.4 : 22 - i * 2.6, r: fim ? 9.5 : 4 + r() * 1.6, h: fim ? 13 : 5 + r() * 2 });
        if (i) T.push([i - 1, i]);
      }
    } else {
      let g = 0; while (S.length < d.salas && g++ < 4000) {
        const s = { x: 13 + r() * 57, z: 13 + r() * 57, y: 6 + r() * 9, r: 4.8 + r() * 3.2, h: 4.5 + r() * 5 };
        if (S.every(o => hyp(o.x - s.x, o.z - s.z) > (d.salas > 9 ? 15 : 18))) S.push(s);
      }
      const dentro = [0], falta = S.map((_, i) => i).slice(1), dist = (a, b) => hyp(S[a].x - S[b].x, S[a].z - S[b].z) + Math.abs(S[a].y - S[b].y) * 2;
      while (falta.length) { let b = null; for (const i of dentro) for (const j of falta) { const q = dist(i, j); if (!b || q < b[2]) b = [i, j, q]; } T.push([b[0], b[1]]); dentro.push(b[1]); falta.splice(falta.indexOf(b[1]), 1); }
      const extras = []; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (!T.some(t => (t[0] === i && t[1] === j) || (t[0] === j && t[1] === i))) extras.push([i, j, dist(i, j)]);
      extras.sort((a, b) => a[2] - b[2]); T.push(...extras.slice(0, Math.max(1, Math.floor(S.length / 3))).map(e => [e[0], e[1]]));   // laços, pra sempre ter rota de fuga
    }
    // passos entre salas a partir da entrada
    const passo = S.map(() => 99); passo[0] = 0; for (let k = 0; k < S.length; k++) for (const [a, b] of T) { const w = hyp(S[a].x - S[b].x, S[a].z - S[b].z); if (k === 0) { if (passo[0] === 0) passo[0] = 1e-6; } passo[a] = Math.min(passo[a] === 99 ? 1e9 : passo[a], passo[b] === 99 ? 1e9 : passo[b] + w); passo[b] = Math.min(passo[b] === 99 ? 1e9 : passo[b], passo[a] + w); }
    const ordem = S.map((_, i) => i).slice(1).sort((a, b) => passo[b] - passo[a]), saida = d.fundo ? S.length - 1 : ordem[0];
    // vozes: as mais espalhadas entre si
    const vozes = []; const cand = ordem.filter(i => i !== saida);
    while (!d.fundo && vozes.length < d.vozes) { let b = null; for (const i of cand) if (!vozes.includes(i)) { const q = Math.min(passo[i] * .7, ...[...vozes, saida].map(v => hyp(S[v].x - S[i].x, S[v].z - S[i].z))); if (!b || q > b[1]) b = [i, q]; } vozes.push(b[0]); }
    const falsas = d.fundo ? [] : cand.filter(i => !vozes.includes(i)).slice(0, d.falsas);
    const tun = T.map(([a, b]) => { const A = S[a], B = S[b], w = hyp(A.x - B.x, A.z - B.z), k = (r() - .5) * Math.min(9, w * .4), mx = clamp((A.x + B.x) / 2 - (B.z - A.z) / w * k, 6, 77), mz = clamp((A.z + B.z) / 2 + (B.x - A.x) / w * k, 6, 77); return { P: [[A.x, A.y, A.z], [mx, (A.y + B.y) / 2, mz], [B.x, B.y, B.z]], r: 1.75 + r() * .7 }; });
    const cones = []; S.forEach((s, i) => { const q = 2 + Math.floor(r() * 4); for (let k = 0; k < q; k++) { const a = r() * 6.283, w = s.r * (.45 + r() * .4), cima = r() < .45; if (d.fundo && i === saida && w < 5) continue; cones.push({ x: s.x + Math.sin(a) * w, z: s.z + Math.cos(a) * w, y: s.y, h: s.h, r: .7 + r() * .9, cima, alt: cima ? s.h * (.5 + r() * .5) : 1.8 + r() * 3.5, coluna: r() < .25 }); } });
    return { S, T, tun, cones, saida, vozes, falsas };
  }

  function gerar(n) {
    for (let t = 0; t < 40; t++) { const m = tentar(n, t); if (m) return m; }
    throw new Error('caverna impossível no nível ' + n);
  }
  function tentar(n, t) {
    const d = NIVEIS[n], P = planta(n, t), D = new Float32Array(NX * NY * NZ); if (P.S.length < d.salas) return null;
    const pit = d.fundo ? null : { x: P.S[P.saida].x, z: P.S[P.saida].z, y: P.S[P.saida].y, r: 2.5 };
    const seg = []; for (const u of P.tun) for (let i = 0; i < 2; i++) { const [a, b] = [u.P[i], u.P[i + 1]], v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; seg.push({ a, v, l: v[0] * v[0] + v[2] * v[2], r: u.r }); }
    for (let k = 0; k < NZ; k++) for (let i = 0; i < NX; i++) {
      const x = i * C, z = k * C;
      const perto = P.S.filter(s => hyp(x - s.x, z - s.z) < s.r + 3), segs = []; for (const s of seg) { const q = clamp(((x - s.a[0]) * s.v[0] + (z - s.a[2]) * s.v[2]) / s.l, 0, 1), dx = x - s.a[0] - s.v[0] * q, dz = z - s.a[2] - s.v[2] * q, w = hyp(dx, dz); if (w < s.r + 3) segs.push([w, s.a[1] + s.v[1] * q, s.r]); }
      const cs = P.cones.filter(c => hyp(x - c.x, z - c.z) < c.r + 1.5), rp = pit ? hyp(x - pit.x, z - pit.z) : 99;
      for (let j = 0; j < NY; j++) {
        const y = j * C; let v = 3;
        if (perto.length || segs.length) {
          const n1 = ruido(x * .21, y * .27, z * .21) * 1.1 + ruido(x * .55, y * .6, z * .55) * .45, n2 = ruido(x * .33, 3, z * .33) * .28;
          for (const s of perto) { const e = hyp((x - s.x) / s.r, (y - s.y - s.h * .25) / (s.h * .8), (z - s.z) / s.r); v = Math.min(v, Math.max((e - 1) * Math.min(s.r, s.h) * .8 + n1, s.y - y + n2)); }
          for (const [w, fy, r] of segs) v = Math.min(v, Math.max(hyp(w, (y - fy - r * .75) * .85) - r + n1 * .55, fy - y + n2));
          for (const c of cs) { const w = hyp(x - c.x, z - c.z); const f = c.coluna ? c.r * .8 : c.cima ? c.r * clamp(1 - (c.y + c.h * 1.05 - y) / c.alt, -1, 1) : c.r * clamp(1 - (y - c.y) / c.alt, -1, 1); v = Math.max(v, f - w + n1 * .12); }
        }
        if (rp < 6) { const poco = rp - pit.r + ruido(x * .5, y * .4, z * .5) * .25; if (y < pit.y + 1.5) v = Math.min(v, poco); }
        const borda = Math.min(i, k, NX - 1 - i, NZ - 1 - k, NY - 1 - j); if (borda < 2) v = Math.max(v, 1.5);
        D[i + NX * (j + NY * k)] = clamp(v, -3, 3);
      }
    }
    const m = { nivel: n, def: d, D, planta: P, poco: pit }; m.nav = mapear(m);
    const S0 = P.S[0], ini = m.nav.perto(S0.x, S0.z); if (!ini) return null;
    m.inicio = ini; const alc = m.nav.campo(ini.x, ini.z), pos = i => { const s = P.S[i]; let b = null; for (let a = 0; a < 40; a++) { const q = a * 2.4, w = 1.2 + a * .07 * s.r * .4, c = m.nav.perto(s.x + Math.sin(q) * w, s.z + Math.cos(q) * w, 1); if (c && alc[c.i] < 1e8 && hyp(c.x - s.x, c.z - s.z) < s.r) { b = c; if (a > 5) break; } } return b; };
    m.vozes = P.vozes.map(pos); m.falsas = P.falsas.map(pos);
    if (m.vozes.some(v => !v) || m.falsas.some(v => !v)) return null;
    if (d.fundo) { m.centro = m.nav.perto(P.S[P.saida].x, P.S[P.saida].z); if (!m.centro || alc[m.centro.i] > 1e8) return null; }
    else { m.beira = null; let bd = 1e9; for (let i = 0; i < NX * NZ; i++) if (alc[i] < 1e8) { const x = (i % NX) * C, z = Math.floor(i / NX) * C, q = Math.abs(hyp(x - pit.x, z - pit.z) - pit.r - 1); if (q < bd) { bd = q; m.beira = { x, z, i, y: m.nav.F[i] }; } } if (bd > 1) return null; }
    m.salas = P.S.map(s => m.nav.perto(s.x, s.z)).filter(c => c && alc[c.i] < 1e8);
    const r = sorteio(n + 900); m.gotas = P.S.map((s, i) => ({ x: s.x + (r() - .5) * s.r, z: s.z + (r() - .5) * s.r, y: s.y + .1, cada: 5 + r() * 8, fase: r() * 9 }));
    return m;
  }

  function amostra(D, x, y, z) {
    x /= C; y /= C; z /= C; if (y < 0) y = 0; if (x < 0 || z < 0 || x >= NX - 1 || z >= NZ - 1 || y >= NY - 1) return 3;
    const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, q = i + NX * (j + NY * k), Y = NX, Z = NX * NY;
    const a = D[q] + (D[q + 1] - D[q]) * u, b = D[q + Y] + (D[q + Y + 1] - D[q + Y]) * u, c = D[q + Z] + (D[q + Z + 1] - D[q + Z]) * u, d = D[q + Y + Z] + (D[q + Y + Z + 1] - D[q + Y + Z]) * u;
    const e = a + (b - a) * v, f = c + (d - c) * v; return e + (f - e) * w;
  }
  function normal(D, x, y, z, e = .35) {   // aponta pro ar
    const a = amostra(D, x - e, y, z) - amostra(D, x + e, y, z), b = amostra(D, x, y - e, z) - amostra(D, x, y + e, z), c = amostra(D, x, y, z - e) - amostra(D, x, y, z + e), l = hyp(a, b, c) || 1; return [a / l, b / l, c / l];
  }

  function mapear(m) {
    const F = new Float32Array(NX * NZ).fill(-1), D = m.D, id = (x, z) => Math.round(x / C) + NX * Math.round(z / C);
    for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) for (let j = 1; j < NY - 3; j++) { const q = i + NX * (j + NY * k), a = D[q], b = D[q + NX]; if (a > 0 && b <= 0 && D[q + 2 * NX] < 0 && D[q + 3 * NX] < .1) { F[i + NX * k] = (j + a / (a - b)) * C; break; } }
    // encostado na parede ninguém passa
    const G = Float32Array.from(F); for (let k = 1; k < NZ - 1; k++) for (let i = 1; i < NX - 1; i++) { const q = i + NX * k; if (F[q] < 0) continue; const y = F[q] + 1.1, x = i * C, z = k * C; if (amostra(D, x, y, z) > -.38) G[q] = -1; }
    const V = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    function campo(x, z) {
      const L = new Float32Array(NX * NZ).fill(1e9), a = perto(x, z); if (!a) return L; let f = [a.i]; L[a.i] = 0;
      while (f.length) { const g = []; for (const q of f) for (const [dx, dz, w] of V) { const p = q + dx + dz * NX; if (G[p] < 0 || Math.abs(G[p] - G[q]) > .75 * w || L[p] <= L[q] + w * C + 1e-4) continue; if (dx && dz && (G[q + dx] < 0 || G[q + dz * NX] < 0)) continue; L[p] = L[q] + w * C; g.push(p); } f = g; }
      return L;
    }
    function perto(x, z, raio = 5) { const I = Math.round(x / C), K = Math.round(z / C); let b = null, bd = 1e9; for (let k = -raio; k <= raio; k++) for (let i = -raio; i <= raio; i++) { const a = I + i, c = K + k; if (a < 1 || c < 1 || a > NX - 2 || c > NZ - 2) continue; const q = a + NX * c; if (G[q] < 0) continue; const d = hyp(a * C - x, c * C - z); if (d < bd) { bd = d; b = { x: a * C, z: c * C, y: G[q], i: q }; } } return b; }
    function descer(L, x, z) {   // próximo ponto do caminho de volta à origem do campo L
      const a = perto(x, z, 2); if (!a) return null; let q = a.i; for (let s = 0; s < 2; s++) { let b = q; for (const [dx, dz] of V) { const p = q + dx + dz * NX; if (G[p] < 0 || L[p] >= L[b] || Math.abs(G[p] - G[q]) > 1.1) continue; if (dx && dz && (G[q + dx] < 0 || G[q + dz * NX] < 0)) continue; b = p; } q = b; } return { x: (q % NX) * C, z: Math.floor(q / NX) * C, i: q, dist: L[a.i] };
    }
    return { F: G, campo, perto, descer, id };
  }

  // Surface nets: um vértice por célula cruzada, sem tabela mágica
  function malha(D, nx, ny, nz, c, ox = 0, oy = 0, oz = 0) {
    const V = [], I = [], ix = new Int32Array(nx * ny * nz).fill(-1), Y = nx, Z = nx * ny;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const q = i + Y * j + Z * k; let n = 0, x = 0, y = 0, z = 0; const p = D[q] > 0;
      if ((D[q + 1] > 0) === p && (D[q + Y] > 0) === p && (D[q + Z] > 0) === p && (D[q + 1 + Y] > 0) === p && (D[q + 1 + Z] > 0) === p && (D[q + Y + Z] > 0) === p && (D[q + 1 + Y + Z] > 0) === p) continue;
      for (let e = 0; e < 3; e++) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { const o = e === 0 ? [0, a, b] : e === 1 ? [a, 0, b] : [a, b, 0], s = q + o[0] + Y * o[1] + Z * o[2], f = D[s], g = D[s + (e === 0 ? 1 : e === 1 ? Y : Z)]; if (f > 0 === g > 0) continue; const t = f / (f - g); n++; x += o[0] + (e === 0 ? t : 0); y += o[1] + (e === 1 ? t : 0); z += o[2] + (e === 2 ? t : 0); }
      ix[q] = V.length / 3; V.push((i + x / n) * c + ox, (j + y / n) * c + oy, (k + z / n) * c + oz);
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const q = i + Y * j + Z * k, p = D[q] > 0; const f = (a, b, c2, d) => { if (a >= 0 && b >= 0 && c2 >= 0 && d >= 0) I.push(a, b, c2, a, c2, d); }; if (D[q + 1] > 0 !== p) f(ix[q], ix[q - Y], ix[q - Y - Z], ix[q - Z]); if (D[q + Y] > 0 !== p) f(ix[q], ix[q - 1], ix[q - 1 - Z], ix[q - Z]); if (D[q + Z] > 0 !== p) f(ix[q], ix[q - 1], ix[q - 1 - Y], ix[q - Y]); }
    return { V: new Float32Array(V), I: new Uint32Array(I) };
  }
  function malhaCaverna(m) { const g = malha(m.D, NX, NY, NZ, C), N = new Float32Array(g.V.length); for (let i = 0; i < N.length; i += 3) { const n = normal(m.D, g.V[i], g.V[i + 1], g.V[i + 2]); N[i] = n[0]; N[i + 1] = n[1]; N[i + 2] = n[2]; } g.N = N; g.O = new Float32Array(N.length / 3); for (let i = 0, k = 0; i < N.length; i += 3, k++) { let o = 0; for (const [e, w] of [[.5, .4], [1.1, .35], [2, .25]]) o += w * clamp(-amostra(m.D, g.V[i] + N[i] * e, g.V[i + 1] + N[i + 1] * e, g.V[i + 2] + N[i + 2] * e) / (e * .85), 0, 1); g.O[k] = o; } return g; }

  // Corpos: cápsulas derretidas umas nas outras. b = [x1,y1,z1, x2,y2,z2, r1, r2]; r negativo cava.
  const espelha = L => [...L, ...L.map(b => [-b[0], b[1], b[2], -b[3], b[4], b[5], b[6], b[7]])];
  const CORPOS = {
    // vítima ajoelhada, mãos em concha na boca, gritando pra cima
    voz: { h: 1.5, partes: [[0, .32, 0, 0, .75, .02, .2, .17], [0, .75, .02, 0, .98, .03, .17, .1], [0, 1.12, .08, 0, 1.2, .1, .135, .13], ...espelha([[.13, .28, 0, .17, .12, .36, .12, .09], [.17, .12, .36, .18, .07, -.12, .08, .06], [.2, .88, .02, .33, .72, .24, .075, .055], [.33, .72, .24, .1, 1.07, .33, .05, .045]])], cava: [[0, 1.12, .2, 0, 1.15, .4, .062, .05]] },
    // o Ouvinte: alto, magro, sem rosto; a cabeça inteira é uma orelha
    ouvinte: { h: 2.9, partes: [[0, 1.5, -.12, 0, 1.95, -.06, .1, .15], [0, 1.95, -.06, 0, 2.38, .1, .15, .19], [0, 2.38, .1, 0, 2.5, .36, .1, .06], [0, 2.5, .36, 0, 2.42, .56, .06, .1], [0, 2.42, .56, 0, 2.5, .78, .13, .24],
      ...espelha([[.08, 1.5, -.12, .17, .82, .16, .085, .055], [.17, .82, .16, .15, .06, -.16, .055, .035], [.15, .05, -.16, .16, .03, .14, .035, .02], [.17, 2.36, .08, .4, 1.62, -.08, .065, .04], [.4, 1.62, -.08, .33, .78, .3, .04, .028], [.33, .78, .3, .42, .22, .44, .022, .008], [.33, .78, .3, .33, .18, .5, .022, .008], [.33, .78, .3, .24, .24, .44, .022, .008],
        [.13, 2.12, .04, .1, 1.92, .1, .05, .04], [.14, 2.24, .06, .11, 2.06, .16, .045, .035]])],
      cava: [[0, 2.5, .74, 0, 2.54, 1.2, .15, .36], [0, 2.42, .5, 0, 2.5, .74, .05, .15]] },
    // a Falsa: quase uma vítima, com a boca errada e braços demais
    falsa: { h: 1.7, partes: [[0, .3, 0, 0, .8, .05, .24, .19], [0, .8, .05, 0, 1.06, .1, .16, .11], [0, 1.2, .14, 0, 1.36, .12, .16, .15], ...espelha([[.15, .3, 0, .42, .5, .3, .1, .06], [.42, .5, .3, .55, .04, .5, .055, .03], [.18, .55, 0, .55, .75, -.1, .08, .05], [.55, .75, -.1, .72, .04, -.25, .05, .025], [.2, .92, .03, .36, .74, .28, .07, .05], [.36, .74, .28, .12, 1.1, .4, .045, .04]])], cava: [[0, .98, .32, 0, 1.38, .34, .07, .085]] },
    // o seu eco: uma pessoa em pé, sem nada de errado
    eco: { h: 1.85, partes: [[0, .95, 0, 0, 1.38, .02, .15, .19], [0, 1.38, .02, 0, 1.54, .03, .12, .065], [0, 1.66, .05, 0, 1.73, .04, .115, .115], ...espelha([[.1, .92, 0, .12, .5, .03, .105, .075], [.12, .5, .03, .12, .07, -.02, .07, .05], [.12, .05, -.02, .13, .05, .15, .05, .045], [.21, 1.38, .02, .27, 1.08, 0, .075, .055], [.27, 1.08, 0, .27, .8, .08, .05, .04]])], cava: [] },
  };
  function malhaCorpo(nome) {
    const K = CORPOS[nome], c = K.h / 62, nx = Math.ceil(1.9 / c), ny = Math.ceil((K.h + .35) / c), nz = Math.ceil(1.9 / c), D = new Float32Array(nx * ny * nz), ox = -.95, oy = -.08, oz = -.75;
    const cap = (b, x, y, z) => { const vx = b[3] - b[0], vy = b[4] - b[1], vz = b[5] - b[2], t = clamp(((x - b[0]) * vx + (y - b[1]) * vy + (z - b[2]) * vz) / (vx * vx + vy * vy + vz * vz), 0, 1); return hyp(x - b[0] - vx * t, y - b[1] - vy * t, z - b[2] - vz * t) - b[6] - (b[7] - b[6]) * t; };
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = i * c + ox, y = j * c + oy, z = k * c + oz; let v = 1; for (const b of K.partes) { const d = cap(b, x, y, z), h = clamp(.5 + .5 * (v - d) / .07, 0, 1); v = v * (1 - h) + d * h - .07 * h * (1 - h); }
      for (const b of K.cava) v = Math.max(v, -cap(b, x, y, z)); v += ruido(x * 11, y * 9, z * 11) * .012; D[i + nx * (j + ny * k)] = -v;
    }
    const g = malha(D, nx, ny, nz, c, ox, oy, oz), at = (i, j, k) => D[clamp(i, 0, nx - 1) + nx * (clamp(j, 0, ny - 1) + ny * clamp(k, 0, nz - 1))]; g.N = new Float32Array(g.V.length);
    for (let i = 0; i < g.V.length; i += 3) { const a = Math.round((g.V[i] - ox) / c), b = Math.round((g.V[i + 1] - oy) / c), d = Math.round((g.V[i + 2] - oz) / c), X = at(a - 1, b, d) - at(a + 1, b, d), Y = at(a, b - 1, d) - at(a, b + 1, d), Z = at(a, b, d - 1) - at(a, b, d + 1), l = hyp(X, Y, Z) || 1; g.N[i] = X / l; g.N[i + 1] = Y / l; g.N[i + 2] = Z / l; let o = 0; for (const e of [.07, .16, .28]) { const v = -at(Math.round((g.V[i] + X / l * e - ox) / c), Math.round((g.V[i + 1] + Y / l * e - oy) / c), Math.round((g.V[i + 2] + Z / l * e - oz) / c)); o += clamp(v / (e * .8), 0, 1) / 3; } (g.O = g.O || new Float32Array(g.V.length / 3))[i / 3] = o; }
    return g;
  }

  const api = { NIVEIS, gerar, amostra, normal, malhaCaverna, malhaCorpo, ruido, sorteio, NX, NY, NZ, C };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MUNDO = api;
})(this);
