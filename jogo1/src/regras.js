// As regras: quem anda, quem faz barulho e quem escuta. Sem tela.
// Uma lei só vale pra tudo: SOM É LUZ. Todo som ilumina em volta dele, e todo som pode ser ouvido.
(function (root) {
  const M = typeof module !== 'undefined' && module.exports ? require('./mundo.js') : root.MUNDO;
  const { amostra, normal } = M, hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const OLHO = 1.6, V_SOM = 26;        // o som anda devagar aqui, pra dar pra ver ele andar
  const R = { estalo: 15, grito: 44, passo: 5.5, corrida: 13, furtivo: 1.6 };

  class Descida {
    constructor(mundo) {
      this.m = mundo; this.d = mundo.def; this.t = 0; this.ev = []; this.ecos = []; this.vozes = mundo.vozes.map((p, i) => ({ ...p, i, achada: false, resp: 0 }));
      this.falsas = mundo.falsas.map((p, i) => ({ ...p, i, casa: { ...p }, estado: 'finge', yaw: 0, ate: 0, resp: 0, passo: 0, fase: 0 }));
      this.pedras = []; this.seixos = this.d.seixos; this.tumulos = []; this.vivo = true; this.saiu = false; this.fim = null; this.pocoT = 0;
      this.rastro = []; this.nascer(); this.soltarOuvintes();
    }
    nascer() {
      const i = this.m.inicio; this.p = { x: i.x, y: i.y + .05, z: i.z, vy: 0, yaw: 0, pitch: 0, chao: true, passo: 0, balanco: 0, respira: 2 };
      const L = this.m.salas[1] || this.m.salas[0]; const c = this.m.nav.campo((this.m.vozes[0] || this.m.centro || L).x, (this.m.vozes[0] || this.m.centro || L).z), q = this.m.nav.descer(c, i.x, i.z); if (q) this.p.yaw = Math.atan2(-(q.x - i.x), -(q.z - i.z));
      this.vivo = true; this.ecos = []; this.rastro = []; this.duplo = null; this.seixos = Math.max(this.seixos, this.d.seixos); this.tNasc = this.t;
    }
    soltarOuvintes() {
      const L = [...this.m.salas].sort((a, b) => hyp(b.x - this.p.x, b.z - this.p.z) - hyp(a.x - this.p.x, a.z - this.p.z));
      this.ouvintes = Array.from({ length: this.d.ouvintes }, (_, i) => { const s = L[Math.min(L.length - 1, i * 2)]; return { x: s.x, y: s.y, z: s.z, yaw: 0, estado: 'vaga', campo: null, espera: 2 + i * 3, passo: 0, fase: 0, vel: 0, clique: 3, i, rnd: M.sorteio(77 + i + this.d.prof) }; });
    }
    // tipo decide cor e timbre; R é até onde ilumina e até onde se ouve
    som(tipo, x, y, z, raio, o = {}) {
      const s = { tipo, x, y, z, R: raio, t: this.t, ...o }; this.ev.push(s);
      if (o.bicho) return s;
      for (const b of this.ouvintes) this.escutar(b, s); return s;
    }
    escutar(b, s) {
      const d = hyp(s.x - b.x, s.y - b.y, s.z - b.z); if (d > s.R * 1.05 || s.tipo === 'gota') return;
      if (s.tipo === 'furtivo' && d > 1.7) return;
      const forte = s.R / (d + 4); if (b.estado === 'caca' && forte < .5) return;
      const ano = b.estado; b.campo = this.m.nav.campo(s.x, s.z); b.alvo = { x: s.x, z: s.z }; b.espera = 0; b.ouviu = this.t;
      b.estado = d < 9 && s.R >= 5 ? 'caca' : ano === 'caca' ? 'caca' : 'vai';
      if (ano === 'vaga' || (b.estado === 'caca' && ano !== 'caca')) this.som('ronco', b.x, b.y + 2.6, b.z, b.estado === 'caca' ? 16 : 9, { bicho: true, raiva: b.estado === 'caca' });
    }

    chamar(forte) {     // a sua voz
      const p = this.p, y = p.y + OLHO, raio = forte ? R.grito : R.estalo; this.som(forte ? 'grito' : 'estalo', p.x, y, p.z, raio, { meu: true });
      if (this.d.eco) this.ecos.push({ em: this.t + this.d.eco, x: p.x, y, z: p.z, R: raio * .85, forte });
      // as vozes perdidas respondem a quem chama. As falsas também.
      for (const v of [...this.vozes.filter(v => !v.achada), ...this.falsas.filter(f => f.estado === 'finge')]) { const d = hyp(v.x - p.x, v.z - p.z); if (d < raio * 1.5 && this.t > v.resp) { v.resp = this.t + 2.5; this.ecos.push({ em: this.t + .5 + d / V_SOM * 1.6, voz: v, falsa: v.estado === 'finge' }); } }
    }
    jogar() {
      if (this.seixos <= 0) return false; this.seixos--; const p = this.p, c = Math.cos(p.pitch + .16), v = 15;
      this.pedras.push({ x: p.x, y: p.y + 1.5, z: p.z, vx: -Math.sin(p.yaw) * c * v, vy: Math.sin(p.pitch + .16) * v, vz: -Math.cos(p.yaw) * c * v, q: 0, parada: false }); this.ev.push({ tipo: 'arremesso' }); return true;
    }

    // e: {fx, fz (-1..1 locais), corre, agacha}
    passo(dt, e) {
      this.t += dt; const p = this.p, m = this.m, D = m.D;
      if (!this.vivo || this.saiu) return;
      // --- andar
      let l = hyp(e.fx, e.fz); const k = l > 1 ? 1 / l : 1; l = Math.min(1, l); const v = (e.agacha ? 1.5 : e.corre ? 5.3 : 3) * k, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      const mx = (e.fx * c - e.fz * s) * v, mz = (-e.fx * s - e.fz * c) * v; const x0 = p.x, z0 = p.z; p.vy -= 17 * dt;
      for (let q = 0; q < 2; q++) { p.x += mx * dt / 2; p.z += mz * dt / 2; p.y += p.vy * dt / 2; this.colidir(p); }
      const poco = m.poco, rp = poco ? hyp(p.x - poco.x, p.z - poco.z) : 99;
      if (poco && this.faltam() > 0 && rp < poco.r + .8 && p.y > poco.y - 2) { const w = (poco.r + .8) / (rp || 1); p.x = poco.x + (p.x - poco.x) * w; p.z = poco.z + (p.z - poco.z) * w; if (this.t > (this.avisoP || 0)) { this.avisoP = this.t + 6; this.ev.push({ tipo: 'aviso', txt: this.faltam() > 1 ? `Ainda faltam ${this.faltam()} vozes.` : 'Ainda falta uma voz.' }); } }
      if (poco && rp < poco.r + 1.5 && p.y < poco.y - 3.5) { this.saiu = true; this.ev.push({ tipo: 'caiu' }); return; }
      const and = hyp(p.x - x0, p.z - z0); p.vel = and / dt; p.balanco += and; p.passo += and;
      const pas = e.agacha ? 1.1 : e.corre ? 2.1 : 1.55; if (p.passo > pas && p.chao) { p.passo = 0; this.som(e.agacha ? 'furtivo' : 'passo', p.x, p.y + .1, p.z, e.agacha ? R.furtivo : e.corre ? R.corrida : R.passo, { meu: true, corre: e.corre }); }
      if ((p.respira -= dt) <= 0) { p.respira = this.perigo() < 9 ? 1.6 : 3.4; this.ev.push({ tipo: 'folego', x: p.x, y: p.y + 1.4, z: p.z, R: 2.8, t: this.t, perto: this.perigo() < 9 }); }

      // --- ecos: o abismo devolve o que você disse, de onde você disse
      for (const q of this.ecos.filter(q => q.em <= this.t)) {
        if (q.voz) { if (!q.voz.achada && (!q.falsa || q.voz.estado === 'finge')) this.som(q.falsa ? 'falsa' : 'voz', q.voz.x, q.voz.y + 1.15, q.voz.z, 17, { n: q.voz.i, bicho: true }); }
        else this.som('eco', q.x, q.y, q.z, q.R, { forte: q.forte });
      }
      this.ecos = this.ecos.filter(q => q.em > this.t);
      for (const g of m.gotas) { const n = Math.floor((this.t + g.fase) / g.cada); if (g.n !== undefined && n !== g.n) this.som('gota', g.x, g.y, g.z, 7); g.n = n; }
      for (const u of this.tumulos) if (this.t > u.em) { u.em = this.t + 11; this.som('eco', u.x, u.y, u.z, 15, { tumulo: true }); }
      if (poco && this.faltam() === 0 && this.t > this.pocoT) { this.pocoT = this.t + 3.2; this.som('poco', poco.x, poco.y - .5, poco.z, 34, { bicho: true }); }

      // --- achar uma voz
      for (const v of this.vozes) if (!v.achada && hyp(v.x - p.x, v.z - p.z) < 1.75 && Math.abs(v.y - p.y) < 2) { v.achada = true; v.quando = this.t; this.som('achou', v.x, v.y + 1.1, v.z, 26, { n: v.i }); this.pocoT = this.t + 5; }
      this.moverPedras(dt); for (const b of this.ouvintes) this.ouvinte(b, dt); for (const f of this.falsas) this.falsa(f, dt);
      if (this.d.fundo) this.fundo(dt, and, e);
    }
    faltam() { return this.vozes.filter(v => !v.achada).length; }
    perigo() { let d = 99; for (const b of [...this.ouvintes, ...this.falsas.filter(f => f.estado !== 'finge'), ...(this.duplo ? [this.duplo] : [])]) d = Math.min(d, hyp(b.x - this.p.x, b.z - this.p.z)); return d; }
    colidir(p) {
      const D = this.m.D; p.chao = false;
      for (const [h, r] of [[1, .42], [1.4, .38]]) { const v = amostra(D, p.x, p.y + h, p.z); if (v > -r) { const n = normal(D, p.x, p.y + h, p.z), q = Math.min(.4, v + r), l = hyp(n[0], n[2]); if (n[1] < .5 && l > .25) { p.x += n[0] / l * q; p.z += n[2] / l * q; } else if (v > -.12) { p.x += n[0] * (v + .14); p.z += n[2] * (v + .14); } if (n[1] < -.4) p.vy = Math.min(p.vy, 0); } }
      // chão: sobe degraus de até 75 cm, acompanha descidas curtas
      let y = p.y + .75; if (amostra(D, p.x, y, p.z) < 0) { let a = 0; for (; y > p.y - .35; y -= .12) { a = amostra(D, p.x, y - .12, p.z); if (a > 0) break; } if (a > 0) { const b = amostra(D, p.x, y, p.z), f = y - .12 * (-b / (a - b)); if (f >= p.y - .02 || p.vy <= 0 && p.y - f < .3) { p.y = f > p.y ? Math.min(f, p.y + .09) : f; p.vy = 0; p.chao = true; } } } else { p.y += .06; p.vy = 0; }
      if (p.vy < -14) p.vy = -14;
    }
    moverPedras(dt) {
      for (const o of this.pedras) {
        if (o.parada) { if (hyp(o.x - this.p.x, o.z - this.p.z) < 1.2 && Math.abs(o.y - this.p.y) < 1.5) { o.fora = true; this.seixos++; this.ev.push({ tipo: 'pegou' }); } continue; }
        o.vy -= 14 * dt; for (let i = 0; i < 3; i++) { o.x += o.vx * dt / 3; o.y += o.vy * dt / 3; o.z += o.vz * dt / 3; if (amostra(this.m.D, o.x, o.y, o.z) > -.08) { const n = normal(this.m.D, o.x, o.y, o.z), d = o.vx * n[0] + o.vy * n[1] + o.vz * n[2]; if (d < 0) { o.vx = (o.vx - 1.45 * d * n[0]) * .62; o.vy = (o.vy - 1.45 * d * n[1]) * .62; o.vz = (o.vz - 1.45 * d * n[2]) * .62; if (d < -1.2) { this.som('pedra', o.x, o.y + .1, o.z, [17, 11, 7][Math.min(o.q, 2)], { q: o.q }); o.q++; } } o.x += n[0] * .1; o.y += n[1] * .1; o.z += n[2] * .1; if (hyp(o.vx, o.vy, o.vz) < 1.1 || o.q > 6) o.parada = true; } }
        if (o.y < -3) o.fora = true;
      }
      this.pedras = this.pedras.filter(o => !o.fora);
    }
    andarAte(b, campo, vel, dt) {
      const q = this.m.nav.descer(campo, b.x, b.z); if (!q || q.dist < .9) return true; const dx = q.x - b.x, dz = q.z - b.z, l = hyp(dx, dz); if (l < .05) return true;
      const a = Math.atan2(dx, dz); let g = a - b.yaw; g = Math.atan2(Math.sin(g), Math.cos(g)); b.yaw += g * Math.min(1, dt * 7); b.x += dx / l * vel * dt; b.z += dz / l * vel * dt; const f = this.m.nav.perto(b.x, b.z, 2); if (f) b.y += (f.y - b.y) * Math.min(1, dt * 8);
      b.fase += vel * dt; b.passo += vel * dt; return false;
    }
    ouvinte(b, dt) {
      const p = this.p, d = hyp(p.x - b.x, p.z - b.z), dy = Math.abs(p.y - b.y); b.vel = 0;
      if (b.estado === 'caca' && this.t - b.ouviu > 6) b.estado = 'vai';
      if (b.estado === 'espera') { if ((b.espera -= dt) <= 0) b.estado = 'vaga'; if ((b.clique -= dt) <= 0) { b.clique = 1.1 + b.rnd(); this.som('clique', b.x, b.y + 2.7, b.z, 6.5, { bicho: true }); } }
      else {
        if (!b.campo) { const L = this.m.salas, s = L[Math.floor(b.rnd() * L.length)]; b.campo = this.m.nav.campo(s.x, s.z); }
        b.vel = b.estado === 'caca' ? 4.7 : b.estado === 'vai' ? 3.1 : 1.35;
        if (b.espera > 0) { b.espera -= dt; b.vel = 0; } else if (this.andarAte(b, b.campo, b.vel, dt)) { b.campo = null; b.estado = 'espera'; b.espera = 2.5 + b.rnd() * 2.5; b.clique = .4; }
        if (b.passo > (b.estado === 'caca' ? 1.7 : 1.25)) { b.passo = 0; this.som('pisada', b.x, b.y + .1, b.z, b.estado === 'caca' ? 10 : 7, { bicho: true, raiva: b.estado === 'caca' }); }
      }
      if (d < 1.05 && dy < 2.2) this.morrer('ouvinte');
    }
    falsa(f, dt) {
      const p = this.p, d = hyp(p.x - f.x, p.z - f.z);
      if (f.estado === 'finge') { f.yaw = Math.atan2(p.x - f.x, p.z - f.z); if (d < 3.4 && Math.abs(p.y - f.y) < 2.5) { f.estado = 'ataca'; f.ate = this.t + 5.5; f.espera = .55; this.som('guincho', f.x, f.y + 1.2, f.z, 38, { n: f.i }); } }
      else if (f.estado === 'ataca') { if ((f.espera -= dt) > 0) return; if (!f.campo || this.t > f.recalc) { f.campo = this.m.nav.campo(p.x, p.z); f.recalc = this.t + .3; } this.andarAte(f, f.campo, 3.9, dt); if (f.passo > .7) { f.passo = 0; this.som('pisada', f.x, f.y + .1, f.z, 6, { bicho: true, leve: true }); } if (d < 1) this.morrer('falsa'); if (this.t > f.ate) { f.estado = 'volta'; f.campo = this.m.nav.campo(f.casa.x, f.casa.z); } }
      else if (this.andarAte(f, f.campo, 2, dt)) { f.estado = 'finge'; f.campo = null; }
    }
    // Última profundidade: o seu eco refaz os seus passos, dez segundos atrás.
    fundo(dt, and, e) {
      const p = this.p, T = 10, tv = this.t - this.tNasc, C = this.m.centro; this.rastro.push({ t: tv, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
      const dc = hyp(p.x - C.x, p.z - C.z);
      if (!this.fim) {
        while (this.rastro.length > 1 && this.rastro[1].t < tv - T) this.rastro.shift();
        if (tv > T) { const r = this.rastro[0], b = this.duplo || (this.duplo = { x: r.x, y: r.y, z: r.z, yaw: 0, passo: 0, fase: 0, vel: 0 }); const w = hyp(r.x - b.x, r.z - b.z); if (w > .001) b.yaw = Math.atan2(r.x - b.x, r.z - b.z); b.x = r.x; b.y = r.y; b.z = r.z; b.vel = w / dt; b.fase += w; b.passo += w; if (b.passo > 1.5) { b.passo = 0; this.som('pisada', b.x, b.y + .1, b.z, 8, { bicho: true, duplo: true }); } if (hyp(p.x - b.x, p.z - b.z) < 1) return this.morrer('eco'); }
        if (dc < 2.6) { this.fim = { t: 0, x: p.x, z: p.z, yaw: p.yaw, folga: 2.2, fila: this.rastro.slice(), fala: 0 }; this.ev.push({ tipo: 'cale' }); }
        return;
      }
      const f = this.fim; f.t += dt; const b = this.duplo || (this.duplo = { ...this.rastro[0], passo: 0, fase: 0, vel: 0 });
      if (f.t > f.folga && !f.foi && (hyp(p.x - f.x, p.z - f.z) > .5 || f.falou)) return this.morrer('eco'); f.falou = false; if (f.t <= f.folga) { f.x = p.x; f.z = p.z; }
      const ang = Math.atan2(b.x - p.x, b.z - p.z), dist = hyp(b.x - p.x, b.z - p.z); const x0 = b.x, z0 = b.z;
      if (!f.rodando) { if (dist > 3.2 && f.fila.length > 1) { let n = Math.max(1, Math.round(dt * 60 * 1.15)); while (n-- && f.fila.length > 1) f.fila.shift(); const r = f.fila[0]; b.x = r.x; b.y = r.y; b.z = r.z; } else { f.rodando = f.t; f.ang = ang; f.raio = dist; } }
      else if (!f.foi) { const q = f.t - f.rodando; f.ang += dt * .62; f.raio += ((q < 9 ? 2.1 : 1.25) - f.raio) * dt * .7; b.x = p.x + Math.sin(f.ang) * f.raio; b.z = p.z + Math.cos(f.ang) * f.raio; const g = this.m.nav.perto(b.x, b.z, 2); if (g) b.y += (g.y - b.y) * dt * 5; if (q > [3, 7, 11][f.fala]) { f.fala++; this.som('nome', b.x, b.y + 1.65, b.z, 12, { bicho: true, vez: f.fala }); } if (q > 15) { f.foi = f.t; this.ev.push({ tipo: 'silencio' }); } }
      const w = hyp(b.x - x0, b.z - z0); b.vel = w / dt; if (w > 1e-4) b.yaw = f.rodando ? Math.atan2(p.x - b.x, p.z - b.z) : Math.atan2(b.x - x0, b.z - z0); b.fase += w; b.passo += w; if (b.passo > 1.2) { b.passo = 0; this.som('pisada', b.x, b.y + .1, b.z, 8, { bicho: true, duplo: true }); }
    }
    morrer(por) { if (!this.vivo) return; this.vivo = false; this.ev.push({ tipo: 'morreu', por }); if (!this.d.fundo) { this.tumulos.push({ x: this.p.x, y: this.p.y + 1.4, z: this.p.z, em: this.t + 6 }); if (this.tumulos.length > 2) this.tumulos.shift(); } }
    renascer() { this.fim = null; this.soltarOuvintes(); this.nascer(); this.soltarOuvintes(); for (const f of this.falsas) Object.assign(f, f.casa, { estado: 'finge', campo: null }); }
  }
  const api = { Descida, OLHO, V_SOM, RAIOS: R };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.REGRAS = api;
})(this);
