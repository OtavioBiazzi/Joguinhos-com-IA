// Simulação pura do jogo: sem tela, sem som, sem Math.random().
// Mesmas entradas => mesmo resultado, sempre. É isso que faz a viagem no tempo funcionar:
// um "eu do passado" é só a lista de teclas dele sendo tocada de novo.
(function (root) {
  const TPS = 60, LOOP = 30 * TPS;      // 30 s
  const BEAT = LOOP / 64;               // 128 bpm: a luta tem exatos 64 tempos
  const ARENA = 20, BODY = 5.4;         // raio da arena e do corpo do titã
  const SPEED = 8.6 / TPS, DASH_T = 14, DASH_V = 27 / TPS, DASH_CD = 42;
  const MAX_EUS = 12;
  const B_FIRE = 1, B_DASH = 2, B_ESP = 4;

  const CLASSES = {
    fuzil:   { nome: 'Fuzil',   desc: 'Tiro rápido. Mire na cabeça: dano dobrado.', esp: 'Sobrecarga: cadência tripla', espCd: 540, cd: 6,  dmg: 1 },
    marreta: { nome: 'Marreta', desc: 'Só bate colado no titã. Rebate tiros.',       esp: 'Pião: gira invencível',       espCd: 420, cd: 32, dmg: 13 },
    domo:    { nome: 'Domo',    desc: 'Tiro fraco, mas protege todos os seus eus.',  esp: 'Cúpula que bloqueia tudo',    espCd: 510, cd: 10, dmg: 1.1 },
    canhao:  { nome: 'Canhão',  desc: 'Segure pra carregar. Atravessa tudo.',        esp: 'Próximo tiro vale o triplo',  espCd: 480, cd: 72, dmg: 15 },
  };

  // Ataques: letra + tempo da música em que ele ACERTA.
  // v leque  s soco  r explosão em anel  w onda de choque  b laser  m míssil  c chuva  d drone
  const NIVEIS = [
    { nome: 'O Porteiro', frase: 'Ele guarda a porta há mil anos. Você tem 30 segundos.',
      dica: 'Sozinho não dá. Lute, perca, volte. O próximo você luta junto.',
      hp: 1900, par: 4, libera: ['fuzil', 'marreta'],
      ataques: 'v3 s6 v10 r13 s16 s18 v21 w24 v27 s30 r32 v35 s37 s39 w42 v45 r48 s50 b53 v57 s59 r61' },
    { nome: 'O Cadeado', frase: 'Três travas. Um de você.',
      dica: 'O escudo só abre com um eu em cada uma das 3 travas ao mesmo tempo.',
      hp: 900, par: 5, libera: ['fuzil', 'marreta', 'domo'], travas: true, novo: 'domo',
      ataques: 'v3 d5 s8 m11 v14 w17 s20 d22 v25 s28 b31 m36 s39 v42 w45 d47 s50 v53 b56 s61' },
    { nome: 'O Carrossel', frase: 'Três corações que batem juntos têm que parar juntos.',
      dica: 'Quebre os 3 corações com menos de 5 segundos entre eles, ou eles voltam.',
      hp: 1000, par: 5, libera: ['fuzil', 'marreta', 'domo', 'canhao'], coracoes: true, novo: 'canhao',
      ataques: 'r3 v6 s9 c12 b16 v21 w24 s27 m30 r33 c37 b41 v46 s49 w52 c55 r59 v61' },
    { nome: 'O Último Eu', frase: 'Você conhece esse capuz.',
      dica: 'Cada eu seu que volta traz uma sombra pro lado dele. Use poucos.',
      hp: 2700, par: 6, libera: ['fuzil', 'marreta', 'domo', 'canhao'], sombras: true,
      ataques: 'v2 s5 w8 m10 v13 b16 c21 s24 r27 v30 d32 w35 s38 b41 m46 c49 v52 s54 s56 r58 b61' },
  ];

  function rnd(a, b) {
    let h = Math.imul(a + 101, 374761393) ^ Math.imul(b + 7, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const hyp = Math.hypot;
  const angDif = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
  const AVISO = { s: 2, b: 2, w: 2, c: 2.4 };   // tempos de aviso antes do golpe

  function cabeca(t) {
    return { x: Math.sin(t * 0.013) * 1.7, y: 11 + Math.sin(t * 0.03) * 0.4, z: Math.cos(t * 0.017) * 1.3 };
  }
  function coracaoPos(t, i) {
    const a = t * 0.011 + i * Math.PI * 2 / 3;
    return { x: Math.sin(a) * 8.6, y: 3.2 + Math.sin(t * 0.05 + i) * 0.4, z: Math.cos(a) * 8.6 };
  }
  const TRAVAS = [0, 1, 2].map(i => { const a = i * Math.PI * 2 / 3; return { x: Math.sin(a) * 13, z: Math.cos(a) * 13, r: 2.8 }; });

  function nascer(id) {
    const a = (id % 2 ? 1 : -1) * Math.ceil(id / 2) * 0.32;
    return { x: Math.sin(a) * 16, z: Math.cos(a) * 16 };
  }

  class Sim {
    // recs: gravações dos eus anteriores [{id, cls, inp:[], morreu}]
    // vivo: {id, cls} do eu controlado agora (null = replay)
    constructor(nivel, recs, vivo) {
      this.nivel = nivel; this.def = NIVEIS[nivel];
      this.t = 0; this.hp = this.hpMax = this.def.hp;
      this.eus = recs.map(r => this.novoEu(r.id, r.cls, r));
      this.vivo = null;
      if (vivo) { this.vivo = this.novoEu(vivo.id, vivo.cls, null); this.eus.push(this.vivo); }
      this.balas = []; this.orbes = []; this.perigos = []; this.domos = []; this.drones = []; this.eventos = [];
      this.gravacao = [];
      this.ganhou = false; this.aberto = !(this.def.travas || this.def.coracoes);
      this.abertoAte = 0;
      this.travas = this.def.travas ? TRAVAS.map(p => ({ ...p, ult: -999, on: false })) : [];
      this.coracoes = this.def.coracoes ? [0, 1, 2].map(i => ({ i, hp: 55, vivo: true, morreuEm: -9999, ...coracaoPos(0, i) })) : [];
      this.sombras = this.def.sombras ? this.eus.slice(0, -1).map((e, i) => ({ i, hp: 34, vivo: true, x: -e.x, z: -e.z, yaw: 0 })) : [];
      this.agenda = this.def.ataques.split(' ').map((s, k) => {
        const tipo = s[0], hit = +s.slice(1);
        return { k, tipo, em: Math.round((hit - (AVISO[tipo] || 0)) * BEAT), hit: Math.round(hit * BEAT) };
      }).sort((a, b) => a.em - b.em || a.k - b.k);
      this.prox = 0;
    }
    novoEu(id, cls, rec) {
      const p = nascer(id);
      return { id, cls, rec, x: p.x, z: p.z, px: p.x, pz: p.z, yaw: Math.atan2(-p.x, -p.z), hp: 3, alive: true, sumiu: false, livre: false,
        inv: 0, dash: 0, dashCd: 0, dx: 0, dz: 0, cd: 0, espCd: 0, esp: 0, carga: 0, triplo: false, golpe: 0, mov: 0, dano: 0 };
    }
    ev(tipo, o) { this.eventos.push({ tipo, ...o }); }

    // Quem o ataque k mira. Quem chegou por último "rouba" metade dos ataques dos mais velhos,
    // então um eu do passado só recebe ataques que ele já viveu (e já desviou).
    alvoDoAtaque(k) {
      let a = this.eus[0];
      for (let j = 1; j < this.eus.length; j++) if (rnd(k, this.eus[j].id) < 0.5) a = this.eus[j];
      return this.vivoOuUltimo(a, k);
    }
    vivoOuUltimo(a, k) {
      if (a && a.alive && !a.sumiu) return a;
      for (let j = this.eus.length - 1; j >= 0; j--) { const e = this.eus[j]; if (e.alive && !e.sumiu) return e; }
      const g = rnd(k, 99) * 6.28; return { x: Math.sin(g) * 14, z: Math.cos(g) * 14, nulo: true };
    }

    // Alvos que uma bala pode acertar (a tela também usa pra mirar)
    alvos() {
      const c = cabeca(this.t), L = [{ q: 'cabeca', ...c, r: 2.3 }, { q: 'corpo', x: 0, y: 5, z: 0, r: 4 }];
      for (const d of this.drones) L.push({ q: 'drone', o: d, x: d.x, y: d.y, z: d.z, r: 1.1 });
      for (const h of this.coracoes) if (h.vivo) L.push({ q: 'coracao', o: h, x: h.x, y: h.y, z: h.z, r: 1.4 });
      for (const s of this.sombras) if (s.vivo) L.push({ q: 'sombra', o: s, x: s.x, y: 1.2, z: s.z, r: 1.1 });
      for (const o of this.orbes) if (o.missil) L.push({ q: 'missil', o, x: o.x, y: o.y, z: o.z, r: 1 });
      return L;
    }
    // Mira automática (celular e eus "livres")
    miraAuto(e) {
      let best = null, bd = 1e9;
      for (const a of this.alvos()) {
        if (a.q === 'corpo') continue;
        let d = hyp(a.x - e.x, a.z - e.z);
        if (a.q === 'cabeca') d = this.aberto ? 9 : 60;
        if (a.q === 'coracao') d -= 14;
        if (a.q === 'missil' && d > 8) continue;
        if (d < bd) { bd = d; best = a; }
      }
      return best;
    }

    step(inp) {
      if (this.ganhou) { this.t++; return; }
      this.t++;
      const t = this.t;
      while (this.prox < this.agenda.length && this.agenda[this.prox].em <= t) this.atacar(this.agenda[this.prox++]);
      for (const e of this.eus) { e.px = e.x; e.pz = e.z; }
      for (const e of this.eus) {
        if (!e.alive || e.sumiu) continue;
        if (e === this.vivo) {
          const i = inp || [0, 0, 0, 5, 0, 0];
          this.gravacao.push(i[0], i[1], i[2], i[3], i[4], i[5]);
          this.mover(e, i[0], i[1], i[2], i[3], i[4], i[5]);
        } else {
          const n = (t - 1) * 6, r = e.rec.inp;
          if (n < r.length) this.mover(e, r[n], r[n + 1], r[n + 2], r[n + 3], r[n + 4], r[n + 5]);
          else if (e.rec.morreu) {
            // Ele devia ter morrido aqui, e não morreu. Agora pensa sozinho.
            if (!e.livre) { e.livre = true; this.ev('salvo', { x: e.x, z: e.z, id: e.id }); }
            this.pensar(e);
          } else { e.sumiu = true; this.ev('sumiu', { x: e.x, z: e.z, id: e.id }); }
        }
      }
      this.mecanicas();
      this.moverBalas();
      this.moverOrbes();
      this.resolverPerigos();
      this.domos = this.domos.filter(d => d.ate > t);
      if (this.hp <= 0) { this.hp = 0; this.ganhou = true; this.ev('vitoria', {}); }
    }

    pensar(e) {
      const r = hyp(e.x, e.z) || 1, s = e.id % 2 ? 1 : -1;
      let mx = (-e.z / r) * s * 0.7, mz = (e.x / r) * s * 0.7, dash = 0;
      const quer = e.cls === 'marreta' ? BODY + 1.4 : 14;
      mx += (e.x / r) * (quer - r) * 0.25; mz += (e.z / r) * (quer - r) * 0.25;
      for (const p of this.perigos) if (p.k === 's' && hyp(p.x - e.x, p.z - e.z) < p.r + 1) {
        const d = hyp(p.x - e.x, p.z - e.z) || 1; mx = (e.x - p.x) / d + 0.01; mz = (e.z - p.z) / d; if (p.fim - this.t < 12) dash = B_DASH;
      }
      const a = this.miraAuto(e);
      this.mover(e, mx, mz, a.x, a.y, a.z, B_FIRE | dash);
    }

    mover(e, mx, mz, ax, ay, az, b) {
      const m = hyp(mx, mz); if (m > 1) { mx /= m; mz /= m; }
      if (e.inv > 0) e.inv--; if (e.cd > 0) e.cd--; if (e.dashCd > 0) e.dashCd--; if (e.espCd > 0) e.espCd--; if (e.golpe > 0) e.golpe--;
      if (e.esp > 0) e.esp--;
      if ((b & B_DASH) && e.dashCd <= 0) {
        const n = m > 0.1 ? hyp(mx, mz) : 0;
        if (n) { e.dx = mx / n; e.dz = mz / n; } else { const r = hyp(e.x, e.z) || 1; e.dx = e.x / r; e.dz = e.z / r; }
        e.dash = DASH_T; e.dashCd = DASH_CD; e.inv = Math.max(e.inv, DASH_T + 5); this.ev('dash', { x: e.x, z: e.z, id: e.id });
      }
      const pesado = e.cls === 'canhao' && (b & B_FIRE) ? 0.72 : 1;
      if (e.dash > 0) { e.dash--; e.x += e.dx * DASH_V; e.z += e.dz * DASH_V; }
      else { e.x += mx * SPEED * pesado; e.z += mz * SPEED * pesado; }
      e.mov = e.dash > 0 ? 1 : m;
      let r = hyp(e.x, e.z) || 0.001;
      if (r > ARENA - 0.6) { e.x *= (ARENA - 0.6) / r; e.z *= (ARENA - 0.6) / r; }
      if (r < BODY + 0.6) { e.x *= (BODY + 0.6) / r; e.z *= (BODY + 0.6) / r; }
      e.yaw = Math.atan2(ax - e.x, az - e.z);
      const C = CLASSES[e.cls];
      if ((b & B_ESP) && e.espCd <= 0) {
        e.espCd = C.espCd; this.ev('especial', { x: e.x, z: e.z, id: e.id, cls: e.cls, vivo: e === this.vivo });
        if (e.cls === 'fuzil') e.esp = 150;
        if (e.cls === 'marreta') { e.esp = 75; e.inv = Math.max(e.inv, 80); }
        if (e.cls === 'domo') this.domos.push({ x: e.x, z: e.z, r: 4.6, de: this.t, ate: this.t + 330, id: e.id });
        if (e.cls === 'canhao') e.triplo = true;
      }
      if (e.cls === 'marreta') {
        if (e.esp > 0 && e.esp % 12 === 0) this.martelar(e, 8, 4.4);
        else if ((b & B_FIRE) && e.cd <= 0 && e.esp <= 0) { e.cd = C.cd; e.golpe = 16; this.martelar(e, C.dmg, 3.6); }
      } else if (e.cls === 'canhao') {
        if (b & B_FIRE) { if (++e.carga >= C.cd) { e.carga = 0; this.atirar(e, ax, ay, az, C.dmg * (e.triplo ? 3 : 1), 1.5, true); e.triplo = false; } }
        else e.carga = Math.max(0, e.carga - 3);
      } else if ((b & B_FIRE) && e.cd <= 0) {
        e.cd = e.esp > 0 ? 2 : C.cd; this.atirar(e, ax, ay, az, C.dmg, 1.1, false);
      }
    }
    atirar(e, ax, ay, az, dmg, v, fura) {
      const x = e.x + Math.sin(e.yaw) * 0.7, z = e.z + Math.cos(e.yaw) * 0.7, y = 1.3;
      const dx = ax - x, dy = ay - y, dz = az - z, d = hyp(dx, dy, dz) || 1;
      this.balas.push({ x, y, z, vx: dx / d * v, vy: dy / d * v, vz: dz / d * v, dmg, fura, e, vida: 60, ja: null });
      this.ev('tiro', { x, y, z, cls: e.cls, id: e.id, vivo: e === this.vivo });
    }
    martelar(e, dmg, alc) {
      let acertou = false;
      if (hyp(e.x, e.z) < BODY + alc) { this.ferirTita(dmg, e, false, Math.sin(e.yaw) * 1.5 + e.x, 2, Math.cos(e.yaw) * 1.5 + e.z); acertou = true; }
      for (const a of this.alvos()) if (a.o && hyp(a.x - e.x, a.z - e.z) < alc + 0.6) { this.ferirCoisa(a, dmg, e); acertou = true; }
      this.orbes = this.orbes.filter(o => {
        if (o.missil || o.y > 3.5 || hyp(o.x - e.x, o.z - e.z) > alc) return true;
        this.ev('poft', { x: o.x, y: o.y, z: o.z }); return false;
      });
      this.ev('marreta', { x: e.x, z: e.z, id: e.id, acertou, vivo: e === this.vivo });
    }
    ferirTita(d, e, critico, x, y, z) {
      if (!this.aberto) { this.ev('tink', { x, y, z, vivo: e === this.vivo }); return; }
      if (critico) d *= 2;
      d = Math.min(d, this.hp); this.hp -= d; e.dano += d;
      this.ev('dano', { x, y, z, d, critico, id: e.id, vivo: e === this.vivo });
    }
    ferirCoisa(a, d, e) {
      const o = a.o; if (o.hp <= 0) return;
      o.hp -= d; this.ev('dano', { x: a.x, y: a.y, z: a.z, d, id: e.id, vivo: e === this.vivo });
      if (o.hp > 0) return;
      this.ev('quebrou', { x: a.x, y: a.y, z: a.z, q: a.q });
      if (a.q === 'coracao') { o.vivo = false; o.morreuEm = this.t; }
      if (a.q === 'sombra') o.vivo = false;
      if (a.q === 'drone') this.drones = this.drones.filter(x => x !== o);
      if (a.q === 'missil') this.orbes = this.orbes.filter(x => x !== o);
    }

    atacar(a) {
      const t = this.t, al = this.alvoDoAtaque(a.k), ang = Math.atan2(al.x, al.z), c = cabeca(t), n = this.nivel;
      if (a.tipo === 'v') {
        const q = 5 + (n > 1 ? 2 : 0);
        for (let w = 0; w < 2; w++) for (let i = 0; i < q; i++) {
          const g = ang + (i - (q - 1) / 2) * 0.17 + (w ? 0.085 : 0), r = hyp(al.x, al.z);
          const tx = Math.sin(g) * r, tz = Math.cos(g) * r, dx = tx - c.x, dy = 0.9 - c.y, dz = tz - c.z, d = hyp(dx, dy, dz), v = 0.24 - w * 0.05;
          this.orbes.push({ x: c.x, y: c.y, z: c.z, vx: dx / d * v, vy: dy / d * v, vz: dz / d * v, vida: 400, chao: true });
        }
        this.ev('disparo', { x: c.x, y: c.y, z: c.z });
      } else if (a.tipo === 'r') {
        const q = 22 + n * 2, off = rnd(a.k, 5);
        for (let i = 0; i < q; i++) { const g = (i + off) / q * Math.PI * 2; this.orbes.push({ x: Math.sin(g) * 5, y: 1, z: Math.cos(g) * 5, vx: Math.sin(g) * 0.13, vy: 0, vz: Math.cos(g) * 0.13, vida: 130 }); }
        this.ev('disparo', { x: 0, y: 2, z: 0 });
      } else if (a.tipo === 'm') {
        for (let i = -1; i <= 1; i += 2) this.orbes.push({ missil: true, hp: 5, x: c.x + i * 2, y: c.y, z: c.z, vx: i * 0.1, vy: 0.12, vz: 0, vida: 420, k: a.k });
        this.ev('disparo', { x: c.x, y: c.y, z: c.z });
      } else if (a.tipo === 's') this.perigos.push({ k: 's', x: al.x, z: al.z, r: 4.2, de: t, fim: a.hit, mao: a.k % 2, onda: n >= 2 });
      else if (a.tipo === 'c') {
        for (let i = 0; i < 9; i++) { const g = rnd(a.k, i) * 6.283, r = 7 + rnd(a.k, i + 20) * 11; this.perigos.push({ k: 's', x: Math.sin(g) * r, z: Math.cos(g) * r, r: 2.6, de: t, fim: a.hit + i * 5, mao: -1 }); }
        this.perigos.push({ k: 's', x: al.x, z: al.z, r: 2.6, de: t, fim: a.hit, mao: -1 });
      } else if (a.tipo === 'w') this.perigos.push({ k: 'w', x: 0, z: 0, de: t, ini: a.hit, r: 4, v: 0.2, max: ARENA + 1 });
      else if (a.tipo === 'b') { const s = a.k % 2 ? 1 : -1; this.perigos.push({ k: 'b', a0: ang - s * 1.2, s, ang: ang - s * 1.2, de: t, ini: a.hit, fim: a.hit + Math.round(BEAT * 3.4) }); }
      else if (a.tipo === 'd') {
        for (let i = 0; i < 2; i++) { const g = ang + Math.PI * 0.5 * (i ? 1 : -1); this.drones.push({ hp: 11, k: a.k * 7 + i, g, x: Math.sin(g) * 9, y: 4, z: Math.cos(g) * 9, nasc: t }); }
        this.ev('drone', { x: 0, y: 5, z: 0 });
      }
    }

    noDomo(x, z) { for (const d of this.domos) if (hyp(x - d.x, z - d.z) < d.r) return true; return false; }
    acertar(e) {
      if (!e.alive || e.sumiu || e.inv > 0) return false;
      if (this.noDomo(e.x, e.z)) { this.ev('bloqueio', { x: e.x, y: 1.5, z: e.z }); return false; }
      e.hp--; e.inv = 66;
      if (e.hp <= 0) { e.alive = false; this.ev('morte', { x: e.x, z: e.z, id: e.id, vivo: e === this.vivo }); }
      else this.ev('ferido', { x: e.x, z: e.z, id: e.id, vivo: e === this.vivo });
      return true;
    }

    mecanicas() {
      const t = this.t;
      if (this.travas.length) {
        for (const p of this.travas) {
          p.on = this.eus.some(e => e.alive && !e.sumiu && hyp(e.x - p.x, e.z - p.z) < p.r);
          if (p.on) p.ult = t;
        }
        this.definirAberto(this.travas.every(p => t - p.ult < 80));
      }
      if (this.coracoes.length) {
        for (const h of this.coracoes) Object.assign(h, coracaoPos(t, h.i));
        if (this.aberto) {
          if (t >= this.abertoAte) { this.definirAberto(false); for (const h of this.coracoes) { h.vivo = true; h.hp = 55; } }
        } else if (this.coracoes.every(h => !h.vivo)) { this.abertoAte = t + 11 * TPS; this.definirAberto(true); }
        else for (const h of this.coracoes) if (!h.vivo && t - h.morreuEm > 5 * TPS) { h.vivo = true; h.hp = 55; this.ev('voltou', { x: h.x, y: h.y, z: h.z }); }
      }
      this.sombras.forEach((s, i) => {
        const e = this.eus[i]; if (!s.vivo) return;
        s.px = s.x; s.pz = s.z; s.x = -e.x; s.z = -e.z; s.cls = e.cls;
        const al = this.vivoOuUltimo(this.eus[i + 1], i); s.yaw = Math.atan2(al.x - s.x, al.z - s.z);
        if (e.sumiu) { s.vivo = false; return; }
        if ((t + i * 37) % 130 === 0) this.orbeEm(s.x, 1.2, s.z, al, 0.17);
      });
      for (const d of this.drones) {
        d.g += 0.006; d.x = Math.sin(d.g) * 9; d.z = Math.cos(d.g) * 9; d.y = 3.6 + Math.sin((t - d.nasc) * 0.06) * 0.5;
        if ((t - d.nasc) % 100 === 70) this.orbeEm(d.x, d.y, d.z, this.alvoDoAtaque(d.k), 0.18);
      }
    }
    definirAberto(v) { if (v !== this.aberto) { this.aberto = v; this.ev(v ? 'abriu' : 'fechou', { x: 0, y: 6, z: 0 }); } }
    orbeEm(x, y, z, al, v) {
      const dx = al.x - x, dy = 1 - y, dz = al.z - z, d = hyp(dx, dy, dz) || 1;
      this.orbes.push({ x, y, z, vx: dx / d * v, vy: dy / d * v, vz: dz / d * v, vida: 240, chao: y > 2 });
      this.ev('disparinho', { x, y, z });
    }

    moverBalas() {
      const alvos = this.alvos(), fica = [];
      for (const b of this.balas) {
        // dois sub-passos: bala rápida não atravessa alvo pequeno
        let morta = --b.vida <= 0;
        for (let s = 0; s < 2 && !morta; s++) {
          b.x += b.vx / 2; b.y += b.vy / 2; b.z += b.vz / 2;
          if (b.y < 0 || hyp(b.x, b.z) > 40) { morta = true; break; }
          for (const a of alvos) {
            if (b.ja && b.ja.includes(a.o || a.q)) continue;
            if (a.o && a.o.hp <= 0) continue;
            const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
            if (dx * dx + dy * dy + dz * dz > a.r * a.r) continue;
            if (a.o) this.ferirCoisa(a, b.dmg, b.e); else this.ferirTita(b.dmg, b.e, a.q === 'cabeca', b.x, b.y, b.z);
            if (b.fura && a.o) (b.ja = b.ja || []).push(a.o); else { morta = true; break; }
          }
        }
        if (!morta) fica.push(b);
      }
      this.balas = fica;
    }

    moverOrbes() {
      const fica = [], t = this.t;
      for (const o of this.orbes) {
        if (o.missil) {
          const al = this.alvoDoAtaque(o.k), dx = al.x - o.x, dy = 1.1 - o.y, dz = al.z - o.z, d = hyp(dx, dy, dz) || 1;
          o.vx += (dx / d * 0.125 - o.vx) * 0.045; o.vy += (dy / d * 0.125 - o.vy) * 0.045; o.vz += (dz / d * 0.125 - o.vz) * 0.045;
        }
        o.x += o.vx; o.y += o.vy; o.z += o.vz;
        let morto = --o.vida <= 0 || o.y < 0.1 || hyp(o.x, o.z) > ARENA + 6;
        if (!morto) for (const d of this.domos) if (hyp(o.x - d.x, o.y, o.z - d.z) < d.r) { morto = true; this.ev('bloqueio', { x: o.x, y: o.y, z: o.z }); break; }
        if (!morto && o.y < 2.3) for (const e of this.eus) {
          if (!e.alive || e.sumiu) continue;
          if (hyp(o.x - e.x, o.z - e.z) < (o.missil ? 1.2 : 0.8) && this.acertar(e)) { morto = true; break; }
        }
        if (morto) { if (o.missil) this.ev('poft', { x: o.x, y: o.y, z: o.z, grande: true }); } else fica.push(o);
      }
      this.orbes = fica;
    }

    resolverPerigos() {
      const t = this.t, fica = [], novos = [];
      for (const p of this.perigos) {
        if (p.k === 's') {
          if (t < p.fim) { fica.push(p); continue; }
          if (t === p.fim) {
            this.ev('soco', { x: p.x, z: p.z, r: p.r });
            for (const e of this.eus) if (hyp(e.x - p.x, e.z - p.z) < p.r + 0.2) this.acertar(e);
            if (p.onda) novos.push({ k: 'w', x: p.x, z: p.z, de: t, ini: t, r: 1, v: 0.15, max: 8 });
          }
          if (t < p.fim + 26) fica.push(p);
        } else if (p.k === 'w') {
          if (t === p.ini) this.ev('onda', { x: p.x, z: p.z });
          if (t >= p.ini) {
            p.r += p.v;
            for (const e of this.eus) if (Math.abs(hyp(e.x - p.x, e.z - p.z) - p.r) < 0.6) this.acertar(e);
          }
          if (p.r < p.max) fica.push(p);
        } else if (p.k === 'b') {
          if (t === p.ini) this.ev('laser', { x: 0, z: 0 });
          if (t >= p.ini) {
            p.ang = p.a0 + p.s * 2.5 * (t - p.ini) / (p.fim - p.ini);
            for (const e of this.eus) {
              const r = hyp(e.x, e.z), d = angDif(Math.atan2(e.x, e.z), p.ang);
              if (Math.abs(d) < 1 && Math.abs(Math.sin(d) * r) < 0.95) this.acertar(e);
            }
          }
          if (t < p.fim) fica.push(p);
        }
      }
      this.perigos = fica.concat(novos);
    }

    // Foto leve do estado, usada pra rebobinar na tela
    foto() {
      const c = L => L.map(o => ({ ...o }));
      return { def: this.def, nivel: this.nivel, t: this.t, hp: this.hp, hpMax: this.hpMax, aberto: this.aberto, ganhou: false,
        eus: this.eus.map(e => ({ ...e, rec: null, px: e.x, pz: e.z })), balas: [], orbes: c(this.orbes), perigos: c(this.perigos),
        domos: c(this.domos), drones: c(this.drones), coracoes: c(this.coracoes), sombras: c(this.sombras), travas: c(this.travas) };
    }
  }

  const api = { Sim, NIVEIS, CLASSES, TPS, LOOP, BEAT, ARENA, BODY, MAX_EUS, cabeca, rnd, B_FIRE, B_DASH, B_ESP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.JOGO = api;
})(this);
