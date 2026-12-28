// Palco 3D do Papagaio: um estúdio de TV escuro onde cada jogador é uma TV de tubo com pernas.
import * as T from '../vendor/three.min.js';
import { rostoSVG } from './ui.js';

const LISTRAS = ['#ff4326', '#f2efe9'], NB = 84, calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
const mat = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .5, ...o });
const imagem = (src) => new Promise((ok) => { const i = new Image(280, 280); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'data:image/svg+xml,' + encodeURIComponent(src); });
const textura = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const tela = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const chega = (a, b, k) => a + (b - a) * k;

// Vidro de tubo: quadrado com cantos macios e barriga pra frente.
function tubo(w, h, barriga) {
  const g = new T.PlaneGeometry(2, 2, 28, 28), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i); p.setXYZ(i, u * Math.sqrt(1 - v * v * .2) * w / 2, v * Math.sqrt(1 - u * u * .2) * h / 2, barriga * (1 - u * u) * (1 - v * v)); }
  g.computeVertexNormals(); return g;
}
const G = {
  corpo: new T.RoundedBoxGeometry(1.56, 1.24, .82, 6, .17), costas: new T.RoundedBoxGeometry(1.12, .9, .5, 5, .15), moldura: new T.RoundedBoxGeometry(1.4, 1.08, .1, 5, .05),
  vidro: tubo(1.02, .9, .1), aro: tubo(1.12, 1, .03), chapa: new T.RoundedBoxGeometry(.2, .88, .05, 4, .024), botao: new T.CylinderGeometry(.075, .085, .08, 32), risco: new T.BoxGeometry(.014, .11, .02), fresta: new T.BoxGeometry(.12, .016, .02),
  base: new T.SphereGeometry(.13, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), haste: new T.CylinderGeometry(.012, .018, .72, 12), bola: new T.SphereGeometry(.045, 20, 14), perna: new T.CapsuleGeometry(.062, .3, 6, 16), tenis: new T.RoundedBoxGeometry(.25, .15, .4, 5, .072), sola: new T.RoundedBoxGeometry(.27, .05, .43, 4, .024),
  caixa: new T.RoundedBoxGeometry(1.96, 3, 1.5, 5, .06), faixa: new T.BoxGeometry(1.965, .035, 1.505), placa: new T.PlaneGeometry(1.7, .62),
};
const M = { preto: mat('#14151b', { roughness: .32 }), creme: mat('#efe6d0', { roughness: .42 }), metal: mat('#c9ccd6', { roughness: .22, metalness: .95 }), branco: mat('#f6f6f2', { roughness: .55 }), breu: mat('#050508', { roughness: .25 }), podio: mat('#181924', { roughness: .28 }), vidro: new T.MeshPhysicalMaterial({ color: '#fff', roughness: .06, transparent: true, opacity: .1, clearcoat: 1, clearcoatRoughness: .05, depthWrite: false }) };
const peca = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };

class TV {
  constructor(p) {
    this.id = p.id; this.raiz = new T.Group(); this.tv = new T.Group(); this.x = 0; this.alto = .5; this.altoAgora = .5; this.escala = 1; this.abre = 0; this.passo = -1; this.pulo = 0; this.murcha = 0; this.murchaAgora = 0; this.fase = Math.random() * 6; this.sai = 0; this.pontos = '';
    this.c = tela(300, 264); this.t = textura(this.c); this.cor = new T.MeshPhysicalMaterial({ color: p.color, roughness: .36, clearcoat: .7, clearcoatRoughness: .25 });
    const corpo = this.corpo = new T.Group(); corpo.position.y = 1.08;
    const aro = peca(G.aro, M.breu, -.13, 0, .452), tubo = new T.Mesh(G.vidro, new T.MeshBasicMaterial({ map: this.t, toneMapped: false })), vidro = new T.Mesh(G.vidro, M.vidro); tubo.position.set(-.13, 0, .458); vidro.position.set(-.13, 0, .468);
    corpo.add(peca(G.corpo, this.cor), peca(G.costas, M.preto, 0, -.02, -.55), peca(G.moldura, M.preto, 0, 0, .4), aro, tubo, vidro, peca(G.chapa, M.creme, .555, 0, .45));
    for (const y of [.32, .1]) { const b = peca(G.botao, M.preto, .555, y, .5); b.rotation.x = Math.PI / 2; const r = peca(G.risco, M.creme, .555, y, .545); r.rotation.z = y * 4; corpo.add(b, r); }
    for (let i = 0; i < 6; i++) corpo.add(peca(G.fresta, M.preto, .555, -.1 - i * .052, .475));
    corpo.add(peca(G.base, M.preto, 0, .61, -.05));
    this.antenas = [-1, 1].map((l) => { const g = new T.Group(); g.position.set(l * .04, .69, -.05); g.add(peca(G.haste, M.metal, 0, .36, 0), peca(G.bola, this.cor, 0, .73, 0)); g.lado = l; corpo.add(g); return g; });
    this.pernas = [-1, 1].map((l) => { const g = new T.Group(); g.position.set(l * .34, .5, 0); g.add(peca(G.perna, M.preto, 0, -.2, 0), peca(G.tenis, M.branco, 0, -.41, .07), peca(G.sola, this.cor, 0, -.475, .07)); g.lado = l; this.tv.add(g); return g; });
    this.tv.add(corpo);
    this.podio = new T.Group(); this.podio.add(peca(G.caixa, M.podio, 0, -1.5, 0)); LISTRAS.forEach((c, i) => this.podio.add(peca(G.faixa, mat(c, { roughness: .4 }), 0, -.12 - i * .036, 0)));
    this.pc = tela(544, 198); this.pt = textura(this.pc); const placa = new T.Mesh(G.placa, new T.MeshBasicMaterial({ map: this.pt })); placa.position.set(0, -.62, .753); this.podio.add(placa);
    this.raiz.add(this.tv, this.podio); this.atualizar(p, '');
  }
  async atualizar(p, pontos) {
    const k = [p.name, pontos].join('|'); if (k !== this.kp) { this.kp = k; const g = this.pc.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 544, 198); g.fillStyle = '#ff4326'; g.fillRect(0, 184, 544, 14); g.fillStyle = '#111'; g.textBaseline = 'middle'; g.font = '800 66px Anybody'; g.fillText(p.name, 26, 88, pontos === '' ? 490 : 330); if (pontos !== '') { g.textAlign = 'right'; g.font = '900 92px Anybody'; g.fillText(pontos, 522, 92, 170); g.textAlign = 'left'; } this.pt.needsUpdate = true; }
    const svg = [0, .3, .6, 1].map((a) => rostoSVG(p, a)), r = svg[1]; if (r === this.kr) return; this.kr = r; this.cor.color.set(p.color); this.im = await Promise.all(svg.map(imagem)); this.passo = -1;
  }
  pintar(t) {
    const n = Math.min(3, Math.round(this.abre * 3)), ruim = this.murcha > .5; if (n === this.passo && !ruim && !this.rec && !this.sujo) return; this.passo = n; this.sujo = this.rec || ruim;
    const g = this.c.getContext('2d'), W = 300, H = 264; if (!this.im?.[n]) { g.fillStyle = '#222'; g.fillRect(0, 0, W, H); } else g.drawImage(this.im[n], 0, (H - W) / 2, W, W);
    if (ruim) for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${Math.random() * .5})`; g.fillRect(0, Math.random() * H, W, 2 + Math.random() * 9); }
    if (this.rec) { g.strokeStyle = '#ff2a1a'; g.lineWidth = 16; g.strokeRect(0, 0, W, H); if (t % 1 < .6) { g.beginPath(); g.arc(48, 46, 13, 0, 7); g.fillStyle = '#ff2a1a'; g.fill(); } }
    g.fillStyle = 'rgba(0,0,0,.13)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.5); this.t.needsUpdate = true;
  }
  mover(t, dt, foco) {
    const k = 1 - Math.exp(-dt * 6), r = this.raiz; r.position.x = chega(r.position.x, this.x + this.sai, k); this.altoAgora = chega(this.altoAgora, this.alto, 1 - Math.exp(-dt * 3)); r.position.y = this.altoAgora; r.scale.setScalar(chega(r.scale.x, this.escala, k)); this.murchaAgora = chega(this.murchaAgora, this.murcha, k);
    if (this.pulo > 0) this.pulo = Math.max(0, this.pulo - dt); const m = this.murchaAgora, ritmo = calmo ? 0 : 1, q = t * 2.6 + this.fase, salto = this.pulo > 0 ? Math.abs(Math.sin(this.pulo * 6.3)) : 0, bate = Math.sin(q) * .018 * ritmo;
    this.tv.position.y = salto * .55; const am = 1 + this.abre * .05 + bate - (salto && salto < .22 ? .08 : 0) - m * .06; this.corpo.scale.set(2 - am, am, 1); this.corpo.position.y = 1.08 + bate * .6 - m * .1;
    this.corpo.rotation.set(m * .24 - this.abre * .05, foco ? -.12 : Math.sin(q * .31) * .1 * ritmo, Math.sin(q * .5) * .035 * ritmo + (salto ? Math.sin(this.pulo * 12) * .1 : 0));
    for (const a of this.antenas) { a.rotation.z = -a.lado * (.42 + m * 1.35 + Math.sin(q * 1.4 + a.lado) * .035 * ritmo + this.abre * .1 - salto * .2); a.rotation.x = m * .4; }
    for (const p of this.pernas) { p.rotation.z = p.lado * (.06 + salto * .5); p.rotation.x = -salto * .25; }
    this.pintar(t);
  }
}

export class Estudio {
  constructor(video) {
    const r = this.r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); this.canvas = r.domElement; this.canvas.className = 'estudio3d'; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = .95; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
    const s = this.s = new T.Scene(); s.background = new T.Color('#09090b'); s.fog = new T.Fog('#09090b', 17, 34); const pm = new T.PMREMGenerator(r); s.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; s.environmentIntensity = .3; pm.dispose();
    this.cam = new T.PerspectiveCamera(34, 16 / 9, .1, 60); this.alvo = new T.Vector3(0, 3.2, -1); this.cam.position.set(0, 5, 17); this.tvs = new Map(); this.modoAtual = 'plateia'; this.niveis = [Math.min(devicePixelRatio, 1.75), 1, .75, .55]; this.q = 0; this.tempos = []; this.confetes = [];
    const chao = new T.Mesh(new T.CircleGeometry(30, 72), mat('#17171b', { roughness: .32 })); chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; s.add(chao);
    LISTRAS.forEach((c, i) => { const f = new T.Mesh(new T.RingGeometry(6.1 + i * .42, 6.34 + i * .32, 96), mat(c, { roughness: .42 })); f.rotation.x = -Math.PI / 2; f.position.set(0, .006, 1.2); f.receiveShadow = true; s.add(f); });
    // a onda da voz em 3D, em volta do telão: sobe junto com quem fala
    this.barras = new T.InstancedMesh(new T.RoundedBoxGeometry(.36, 1, .36, 3, .1), mat('#ffffff', { roughness: .4 }), NB); this.barras.castShadow = true; this.barras.frustumCulled = false; for (let i = 0; i < NB; i++) this.barras.setColorAt(i, new T.Color(Math.abs(i - (NB - 1) / 2) < NB * .25 ? '#ff4326' : '#8c2413')); s.add(this.barras); this.nivel = 0;
    // telão com lâmpadas
    this.telao = new T.Group(); this.telao.position.set(0, 5.3, -3.8); this.telao.add(peca(new T.RoundedBoxGeometry(9.7, 5.8, .5, 6, .18), M.preto)); this.tv = textura(video); this.fim = tela(1024, 576); this.tf = textura(this.fim); this.vidro = new T.MeshBasicMaterial({ map: this.tv, toneMapped: false }); const v = new T.Mesh(tubo(8.9, 5.05, .12), this.vidro); v.geometry.attributes.position.needsUpdate = true; v.position.z = .27; this.telao.add(v);
    const N = 60, l = this.lampadas = new T.InstancedMesh(new T.SphereGeometry(.075, 16, 12), new T.MeshBasicMaterial({ color: '#fff', toneMapped: false }), N), o = new T.Object3D(); for (let i = 0; i < N; i++) { const [x, y] = this.contorno(i / N); o.position.set(x, y, .27); o.updateMatrix(); l.setMatrixAt(i, o.matrix); l.setColorAt(i, new T.Color('#ff4326')); } this.telao.add(l);
    for (const x of [-3.6, 3.6]) this.telao.add(peca(new T.CylinderGeometry(.13, .2, 3, 24), M.preto, x, -3.95, -.1)); s.add(this.telao);
    // luz
    s.add(new T.HemisphereLight('#ffffff', '#2a1410', .35)); const luz = (c, i, x, y, z, ang, sombra) => { const q = new T.SpotLight(c, i, 40, ang, .55, 1.4); q.position.set(x, y, z); q.target.position.set(0, 1, 1); s.add(q, q.target); if (sombra) { q.castShadow = true; q.shadow.mapSize.set(1024, 1024); q.shadow.bias = -.0004; q.shadow.normalBias = .03; q.shadow.radius = 5; } return q; };
    luz('#fff1dc', 125, -5, 9, 11, .62, true); luz('#ff6a50', 80, 9, 6, -1.5, .7); luz('#dfe6ff', 80, -9, 6, -1.5, .7); this.foco = luz('#fff', 0, 0, 9, 8, .16); luz('#ffe9c0', 60, 0, 2, 7, .9).target.position.set(0, 6, -6);
    this.conf = new T.InstancedMesh(new T.PlaneGeometry(.13, .2), new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: .6 }), 170); this.conf.frustumCulled = false; for (let i = 0; i < 170; i++) this.conf.setColorAt(i, new T.Color(LISTRAS[i % 4])); this.conf.visible = false; s.add(this.conf);
    this.obs = new ResizeObserver(() => this.medir());
  }
  contorno(k) { const w = 9.3, h = 5.42, p = k * 2 * (w + h); return p < w ? [p - w / 2, h / 2] : p < w + h ? [w / 2, h / 2 - (p - w)] : p < 2 * w + h ? [w / 2 - (p - w - h), -h / 2] : [-w / 2, -h / 2 + (p - 2 * w - h)]; }
  medir() { const e = this.canvas.parentElement; if (!e?.clientWidth) return; const w = e.clientWidth, h = e.clientHeight; this.r.setPixelRatio(Math.min(this.niveis[this.q], Math.sqrt(2.6e6 / (w * h)))); // em ultrawide, resolução cheia custa caro e quase não se nota
    this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  por(pai) { pai.prepend(this.canvas); this.obs.observe(pai); this.medir(); }
  jogadores(ps, soma = {}) {
    for (const [id, t] of this.tvs) if (!ps.some((p) => p.id === id)) { this.s.remove(t.raiz); this.tvs.delete(id); }
    for (const p of ps) { let t = this.tvs.get(p.id); if (!t) { t = new TV(p); t.raiz.position.z = 1.6; this.tvs.set(p.id, t); this.s.add(t.raiz); } t.atualizar(p, soma[p.id] ?? 0); }
    this.arrumar(ps, soma);
  }
  arrumar(ps, soma) {
    const n = ps.length, podio = this.modoAtual === 'podio', vao = Math.min(2.35, 9.6 / n), ordem = podio ? [...ps].sort((a, b) => (soma[b.id] || 0) - (soma[a.id] || 0)) : ps;
    ordem.forEach((p, i) => { const t = this.tvs.get(p.id); t.escala = Math.min(1, vao / 2.1); t.lugar = i; const lado = podio ? (i % 2 ? -1 : 1) * Math.ceil(i / 2) : i - (n - 1) / 2; t.x = (lado + (podio && n % 2 === 0 ? .5 : 0)) * vao; t.alto = podio ? [1.95, 1.4, 1.1][i] ?? .95 : 1; });
  }
  modo(m, id = null) {
    if (m === 'podio' && this.modoAtual !== m) { const w = [...this.tvs.values()].sort((a, b) => a.lugar - b.lugar)[0]; if (w) setTimeout(() => this.festa(w.id, 3), 900); }
    this.modoAtual = m; this.alvoId = id; for (const t of this.tvs.values()) { t.rec = false; t.abre = 0; if (m !== 'foco' || t.id !== id) t.murcha = 0; t.sujo = true; }
  }
  gravando(id, sim) { const t = this.tvs.get(id); if (t) { t.rec = sim; t.sujo = true; } }
  boca(id, a) { const t = this.tvs.get(id); if (t) t.abre = Math.max(0, Math.min(1, a)); }
  nota(id, n) { const t = this.tvs.get(id); if (!t) return; if (n >= 60) this.festa(id, n >= 80 ? 2 : 1); else if (n < 35) t.murcha = 1; }
  festa(id, vezes) { const t = this.tvs.get(id); if (!t) return; t.pulo = .5 * vezes * 2; if (calmo) return; this.conf.visible = true; this.confetes = Array.from({ length: 170 }, () => { const a = Math.random() * 6.3, f = 1 + Math.random() * 2.6; return { p: new T.Vector3(t.raiz.position.x, t.alto + 1.5, 1.6), v: new T.Vector3(Math.cos(a) * f, 4 + Math.random() * 4.5, Math.sin(a) * f * .7 + .6), r: Math.random() * 6, w: 3 + Math.random() * 9 }; }); }
  letreiro(l1, l2) { const g = this.fim.getContext('2d'); g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, 1024, 576); g.fillStyle = '#ff4326'; for (let i = 0; i < 64; i++) { const a = 14 + 96 * Math.abs(Math.sin(i * .37) * Math.sin(i * .113 + 1)); g.fillRect(i * 16 + 3, 500 - a / 2, 9, a); } g.textAlign = 'center'; g.textBaseline = 'middle'; const cabe = (s, y, max, cor) => { let f = max; g.fillStyle = cor; do { g.font = `900 ${f}px Anybody`; f -= 6; } while (g.measureText(s).width > 900 && f > 20); g.fillText(s, 512, y); }; cabe(l1, 150, 120, '#fff'); cabe(l2, 320, 210, '#ff4326'); this.tf.needsUpdate = true; }
  quadro(agora, passando) {
    const t = agora / 1000, bruto = t - (this.antes ?? t), dt = Math.min(.05, bruto); this.antes = t; if (!this.canvas.isConnected) return;
    if (bruto > 0 && bruto < .5) this.tempos.push(bruto); if (this.tempos.length >= (this.q || bruto > .08 ? 20 : 45)) { const m = this.tempos.sort((a, b) => a - b)[this.tempos.length >> 1]; this.tempos = []; this.ruim = m > .05 && this.q >= 3 ? (this.ruim || 0) + 1 : 0; if (this.ruim >= 8 && this.desistir) return this.desistir(); // só desiste se ficar lento direto, não numa travadinha
      if (m > .027 && this.q < 3) { this.q = m > .06 ? 3 : this.q + 1; if (this.q > 1) this.r.shadowMap.autoUpdate = false; this.medir(); } }
    const fim = this.modoAtual === 'podio', f = this.modoAtual === 'foco' && this.tvs.get(this.alvoId), a = this.cam.aspect, abre = Math.max(.345, .4 / a), pos = new T.Vector3(), olha = new T.Vector3(), sw = calmo ? 0 : Math.sin(t * .35);
    if (f) { const k = f.escala, x = f.x, y = f.alto + 1.15 * k, longe = 4.6 * k * Math.max(1, .95 / a) + 1.2, d = a > 1 ? .95 * k : 0; pos.set(x + d + .9 + sw * .15, y + .55, 1.6 + longe); olha.set(x + d, y + (a > 1 ? .02 : -.5), 1.4); } else if (fim) { pos.set(sw * 1.6, 3.4, 12.2); olha.set(0, 3, -1); } else { pos.set(sw * .35, 3.2, 11.8); olha.set(0, 2.9, -1); }
    const k = calmo ? 1 : 1 - Math.exp(-dt * (f ? 4.2 : 2.6)); this.cam.position.lerp(pos, k); this.alvo.lerp(olha, k); this.cam.lookAt(this.alvo); const fov = 2 * Math.atan(f ? .32 : abre) * 180 / Math.PI; if (Math.abs(fov - this.cam.fov) > .05) { this.cam.fov = chega(this.cam.fov, fov, k); this.cam.updateProjectionMatrix(); }
    const alvo = fim ? [...this.tvs.values()].find((x) => !x.lugar) : f; this.foco.intensity = chega(this.foco.intensity, alvo ? 170 : 0, k); if (alvo) this.foco.target.position.set(alvo.raiz.position.x, alvo.alto + 1, 1.6);
    if (passando && t - (this.subiu || 0) > .03) { this.subiu = t; this.tv.needsUpdate = true; } const mapa = fim ? this.tf : this.tv; if (this.vidro.map !== mapa) this.vidro.map = mapa;
    let voz = 0; for (const x of this.tvs.values()) voz = Math.max(voz, x.abre); if (passando) voz = Math.max(voz, .35); this.nivel = chega(this.nivel, voz, 1 - Math.exp(-dt * 9));
    const ob = this.ob ??= new T.Object3D(); for (let i = 0; i < NB; i++) { const u = i - (NB - 1) / 2, x = u * .52, forma = .3 + .7 * Math.abs(Math.sin(i * .57) * Math.sin(i * .21 + 1)), alto = .5 + forma * (2.6 + 3.4 * this.nivel + (calmo ? 0 : Math.sin(t * 2.3 + i * .8) * (.35 + this.nivel))); ob.position.set(x, alto / 2, -5.4 + x * x * .016); ob.scale.set(1, Math.max(.4, alto), 1); ob.updateMatrix(); this.barras.setMatrixAt(i, ob.matrix); } this.barras.instanceMatrix.needsUpdate = true;
    const passo = t * 7 | 0; if (passo !== this.passo) { this.passo = passo; const c = new T.Color(); for (let i = 0; i < 60; i++) this.lampadas.setColorAt(i, c.set((i + passo) % 4 && !calmo ? '#4a3028' : '#fff4e8')); this.lampadas.instanceColor.needsUpdate = true; }
    const luzTela = f ? .32 : 1; this.vidro.color.setScalar(chega(this.vidro.color.r, luzTela, k));
    for (const x of this.tvs.values()) { x.sai = f && x !== f ? (x.x > f.x ? 7 : -7) : 0; x.mover(t, dt, x === f); }
    if (this.conf.visible) { const o = this.o ??= new T.Object3D(); let vivos = 0; this.confetes.forEach((c, i) => { if (c.p.y > .02) { vivos++; c.v.y -= 7.5 * dt; c.v.multiplyScalar(1 - 1.1 * dt); c.p.addScaledVector(c.v, dt); c.r += c.w * dt; } else c.p.y = .015; o.position.copy(c.p); o.rotation.set(c.p.y > .02 ? c.r : -Math.PI / 2, c.p.y > .02 ? c.r * .7 : 0, c.w); o.updateMatrix(); this.conf.setMatrixAt(i, o.matrix); }); if (vivos || !this.pousou) this.conf.instanceMatrix.needsUpdate = true; this.pousou = !vivos; }
    this.r.render(this.s, this.cam);
  }
  fechar() {
    // As peças e tintas são compartilhadas entre partidas: sem soltar todas, elas seguram este estúdio inteiro na memória.
    this.obs.disconnect(); const soltar = new Set([...Object.values(G), ...Object.values(M), this.tv, this.tf, this.s.environment]);
    this.s.traverse((o) => { if (o.geometry) soltar.add(o.geometry); for (const m of [o.material].flat()) if (m) { soltar.add(m); if (m.map) soltar.add(m.map); } if (o.isInstancedMesh || o.isLight) soltar.add(o); });
    for (const x of soltar) x?.dispose?.(); this.tvs.clear(); this.s.clear(); this.r.dispose(); this.r.forceContextLoss(); this.canvas.remove();
  }
}
