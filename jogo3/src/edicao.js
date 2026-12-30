// Motor do editor: a edição é um objeto simples (dá pra guardar e desfazer) e a Montagem toca e gera o vídeo.
// Tudo é medido no tempo da cena original; as partes dizem quais trechos aparecem e em que ordem.
import { ALTO, volumeForte, bufferComVoz, ctx, acordar, atrasoSaida, bufferDoTake, efeito, limparFx, limparAjuste } from './audio.js';
import { ajustes } from './ajustes.js';
import { Palco } from './palco.js';
import { legendaDe } from './traduzir.js';
import { rostoSVG } from './ui.js';

export const FORMATOS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const FPS = 30, FUNDO = '#fundo', ORIG = '#orig';
const novo = (ed) => ++ed.ult, db = (v) => 10 ** ((v || 0) / 20);

export function criarEdicao(cena, takes) {
  const ed = { v: 1, ult: 0, partes: [], clipes: [], faixas: {}, legenda: false, nome: false, abre: 0, fecha: 0, vol: 0, tinha: [] };
  ed.partes.push({ id: novo(ed), a: 0, b: cena.fim });
  if (cena.backing) ed.clipes.push({ id: novo(ed), k: 'fundo', faixa: FUNDO, t: 0, de: 0, ate: Math.min(cena.backing.duration, cena.fim) });
  for (const l of cena.lines) for (const t of l.times) ed.clipes.push({ id: novo(ed), k: 'orig', i: l.i, faixa: ORIG, t, de: 0, ate: l.dur });
  return acertar(ed, cena, takes);
}
const vozDoTake = (t) => ({ fx: t.fx || '', aj: t.aj ? { ...t.aj, ganho: 0 } : null, vol: t.aj?.ganho || 0 });
/** Encaixa takes que ainda não estavam na edição (cena nova, ou alguém regravou depois). */
export function acertar(ed, cena, takes) {
  // Trocou o efeito na gravação depois de já ter aberto o editor: os clipes acompanham. O que foi mudado só aqui dentro fica.
  const cara = (t) => JSON.stringify([t.pid, limparFx(t.fx), limparAjuste(t.aj)]), antes = ed.vozes || {}; ed.vozes = {};
  for (const t of takes) { const k = ed.vozes[t.i] = cara(t); if (antes[t.i] && antes[t.i] !== k) for (const c of ed.clipes) if (c.k === 'take' && c.i === t.i) Object.assign(c, vozDoTake(t), { faixa: 'p:' + t.pid }); }
  // Regravou uma fala que já estava na edição: o clipe inteiro acompanha a gravação nova; o que foi cortado só não passa do fim dela.
  for (const t of takes) if (ed.tinha.includes(t.i)) {
    const total = bufferDoTake(t).duration; for (const c of ed.clipes) if (c.k === 'take' && c.i === t.i && c.total && Math.abs(c.total - total) > .005) { if (!c.de && c.ate >= c.total - .02) c.ate = total; else { c.ate = Math.min(c.ate, total); c.de = Math.min(c.de, Math.max(0, c.ate - .02)); } c.total = total; }
  }
  for (const t of takes) if (!ed.tinha.includes(t.i)) {
    const l = cena.lines[t.i]; if (!l) continue; ed.tinha.push(t.i); const b = bufferDoTake(t);
    for (const x of l.times) ed.clipes.push({ id: novo(ed), k: 'take', i: t.i, faixa: 'p:' + t.pid, t: x + t.offset, de: 0, ate: b.duration, total: b.duration, ...vozDoTake(t) });
    for (const c of ed.clipes) if (c.k === 'orig' && c.i === t.i) c.mudo = true;
  }
  return ed;
}
/** Edição que veio de outra pessoa da sala: só passa o que o editor entende, com números que fazem sentido. */
export function limparEdicao(x, cena, takes) {
  const n = (v, a, b, p = 0) => Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : p, tk = new Map(takes.map((t) => [t.i, t])), fim = cena.fim, ed = { v: 1, ult: 0, partes: [], clipes: [], faixas: {}, legenda: !!x?.legenda, nome: !!x?.nome, abre: n(x?.abre, 0, 5), fecha: n(x?.fecha, 0, 5), vol: n(x?.vol, -30, ALTO), tinha: takes.map((t) => t.i) };
  if (x?.v !== 1 || !Array.isArray(x.partes) || !Array.isArray(x.clipes)) return null;
  for (const p of x.partes.slice(0, 500)) { const a = n(p?.a, 0, fim), b = n(p?.b, 0, fim); if (b - a >= .01) ed.partes.push({ id: novo(ed), a, b }); } if (!ed.partes.length) return null;
  for (const c of x.clipes.slice(0, 2000)) {
    const t = tk.get(c?.i), l = cena.lines[c?.i], dono = { fundo: cena.backing && FUNDO, orig: l && ORIG, take: t && 'p:' + t.pid }[c?.k]; if (!dono) continue;
    const max = c.k === 'fundo' ? cena.backing.duration : c.k === 'orig' ? l.buffer.duration : bufferDoTake(t).duration, de = n(c.de, 0, max), ate = n(c.ate, 0, max, max); if (ate - de < .01) continue;
    ed.clipes.push({ id: novo(ed), k: c.k, ...(c.k === 'fundo' ? {} : { i: c.i }), faixa: dono, t: n(c.t, -max, fim), de, ate, vol: n(c.vol, -30, ALTO), fi: n(c.fi, 0, 5), fo: n(c.fo, 0, 5), mudo: !!c.mudo, fx: limparFx(c.fx), aj: limparAjuste(c.aj), ...(c.k === 'take' ? { total: max } : {}) });
  }
  for (const k of new Set(ed.clipes.map((c) => c.faixa))) { const f = x.faixas?.[k]; if (f) ed.faixas[k] = { vol: n(f.vol, -30, ALTO), mudo: !!f.mudo, solo: !!f.solo }; }
  ed.papeis = {}; for (const l of cena.lines) { const v = n(x.papeis?.[l.char], -30, ALTO); if (v) ed.papeis[l.char] = v; }
  return ed;
}
/** Música do PC da pessoa: uma faixa pra cada, começando em `t` (tempo da cena). */
export const faixaDaMusica = (m) => '#m:' + m;
export function porMusica(ed, m, dur, t) { const c = { id: novo(ed), k: 'musica', m, faixa: faixaDaMusica(m), t, de: 0, ate: dur, vol: -8, fi: 0, fo: 0 }; ed.clipes.push(c); return c.id; }
export const duracao = (ed) => ed.partes.reduce((s, p) => s + p.b - p.a, 0);
/** Onde cada parte começa no vídeo final. */
export function inicios(ed) { let o = 0; return ed.partes.map((p) => { const r = { p, o }; o += p.b - p.a; return r; }); }
/** Tempo do vídeo final → parte e tempo da cena. */
export function achar(ed, t) { const l = inicios(ed); const k = Math.max(0, l.findLastIndex((x) => t >= x.o - 1e-6)), x = l[k]; return { k, p: x.p, src: Math.max(x.p.a, Math.min(x.p.b, x.p.a + t - x.o)) }; }

// ---------- operações ----------
const MIN = 2 / FPS;
export function dividirParte(ed, t) { const { k, p, src } = achar(ed, t); if (src - p.a < MIN || p.b - src < MIN) return 0; const n = { id: novo(ed), a: src, b: p.b }; p.b = src; ed.partes.splice(k + 1, 0, n); return n.id; }
export function dividirClipe(ed, id, src) {
  const k = ed.clipes.findIndex((c) => c.id === id), c = ed.clipes[k]; if (!c || src - c.t < MIN || c.t + c.ate - c.de - src < MIN) return 0;
  const m = c.de + src - c.t, n = { ...c, id: novo(ed), t: src, de: m, fi: 0 }; c.ate = m; c.fo = 0; ed.clipes.splice(k + 1, 0, n); return n.id;
}
export function tirarTrecho(ed, a, b) {
  if (b - a < MIN || duracao(ed) - (b - a) < MIN) return false; const fica = [];
  for (const { p, o } of inicios(ed)) { const x = Math.max(o, Math.min(o + p.b - p.a, a)), y = Math.max(o, Math.min(o + p.b - p.a, b)); if (y <= x) { fica.push(p); continue; } if (x - o > .001) fica.push({ ...p, b: p.a + x - o }); if (o + p.b - p.a - y > .001) fica.push({ id: novo(ed), a: p.a + y - o, b: p.b }); }
  ed.partes = fica; return true;
}

// ---------- tocar e gerar ----------
export class Montagem {
  constructor(cena, takes, gente = []) {
    this.cena = cena; this.takes = new Map(takes.map((t) => [t.i, t])); this.gente = new Map(gente.map((p) => [p.id, p])); this.caras = new Map(); this.prontos = new Map(); this.musicas = new Map(); this.nos = []; this.fins = []; this.pos = 0; this.vez = 0;
    const q = ajustes.qualidade; this.tela = Object.assign(document.createElement('canvas'), { width: 1280 * q, height: 720 * q, className: 'palco' }); this.g = this.tela.getContext('2d'); this.g.scale(q, q);
    this.palcos = [new Palco('', q)]; this.ativo = this.palcos[0];
  }
  async abrir() {
    await this.palcos[0].abrir(this.cena);
    for (const p of this.gente.values()) { const im = new Image(200, 200); im.src = 'data:image/svg+xml,' + encodeURIComponent(rostoSVG(p, .6)); im.decode().then(() => this.caras.set(p.id, im), () => {}); }
  }
  /** Som de um clipe, já com o tom do ajuste. */
  buffer(c) {
    if (c.k === 'fundo') return this.cena.backing; if (c.k === 'musica') return this.musicas.get(c.m); const tom = c.aj?.tom || 0; if (c.k === 'orig') return bufferComVoz(this.cena.lines[c.i].buffer, c.fx, tom);
    const chave = c.i + '|' + (c.fx || '') + '|' + tom; let t = this.prontos.get(chave); if (!t) this.prontos.set(chave, t = { ...this.takes.get(c.i), fx: c.fx || '', aj: tom ? { tom } : null }); return bufferDoTake(t);
  }
  // Partes que continuam uma na outra tocam direto, sem salto no vídeo.
  trechos(ed) { const l = []; for (const { p, o } of inicios(ed)) { const u = l.at(-1); if (u && Math.abs(u.b - p.a) < .002) u.b = p.b; else l.push({ a: p.a, b: p.b, o }); } return l; }
  get t() { return this.tocando ? Math.max(this.de, this.de + ctx().currentTime - this.zero - atrasoSaida()) : this.pos; }
  /** Volume da faixa somado ao do personagem (`ed.papeis`), em dB. */
  forcaDe(ed, k, papel) { const f = ed.faixas[k] || {}, solo = Object.values(ed.faixas).some((x) => x.solo); return f.mudo || (solo && !f.solo) ? -Infinity : (f.vol || 0) + (ed.papeis?.[papel] || 0); }
  ganhos() {
    if (!this.faixas) return; const ed = this.ed;
    for (const { v, k, papel } of this.faixas.values()) v.por(this.forcaDe(ed, k, papel));
    this.saida.por(ed.vol || 0);
  }
  async tocar(ed, de, { gravarEm, mudo } = {}) {
    this.parar(); const vez = ++this.vez, c = ctx(), dur = duracao(ed); this.ed = ed; this.l = this.trechos(ed); this.pos = de; await acordar();
    if (this.l.length > 1 && !this.palcos[1]) { const p = new Palco('', ajustes.qualidade); this.palcos[1] = p; await p.abrir(this.cena); }
    if (vez !== this.vez) return false; const k = Math.max(0, this.l.findLastIndex((x) => de >= x.o - 1e-6)), x = this.l[k];
    await this.ativo.preparar(x.a + de - x.o); if (vez !== this.vez) return false;
    this.k = k; this.dur = dur; this.adiante();
    // Saída: faixas → volume geral → escurecer → alto-falante (e o arquivo, atrasado pra casar com a imagem).
    this.fade = c.createGain(); this.saida = volumeForte(ed.vol || 0, this.fade); this.alto = c.createGain(); this.alto.gain.value = mudo ? 0 : ajustes.volume; this.fade.connect(this.alto).connect(c.destination);
    if (gravarEm) { const at = c.createDelay(1); at.delayTime.value = Math.min(1, atrasoSaida()); this.fade.connect(at).connect(gravarEm); }
    for (const cl of ed.clipes) if (!cl.mudo) this.buffer(cl); // vozes prontas antes de marcar a hora de começar
    this.de = de; this.zero = c.currentTime + .12; this.faixas = new Map();
    const faixa = ({ faixa: k, i }) => { const papel = this.cena.lines[i]?.char, id = JSON.stringify([k, papel]); let x = this.faixas.get(id); if (!x) { x = { v: volumeForte(this.forcaDe(ed, k, papel), this.saida.ent), k, papel }; this.faixas.set(id, x); } return x.v.ent; };
    for (const cl of ed.clipes) {
      if (cl.mudo) continue; const b = this.buffer(cl), len = Math.min(cl.ate, b.duration) - cl.de, fim = cl.t + len; if (len <= .005) continue; let ent = null;
      const forca = (s) => Math.max(0, Math.min(1, cl.fi ? (s - cl.t) / cl.fi : 1, cl.fo ? (fim - s) / cl.fo : 1)) * db(Math.min(0, cl.vol || 0));
      for (const tr of this.l) {
        const s0 = Math.max(tr.a + Math.max(0, de - tr.o), cl.t), s1 = Math.min(tr.b, fim); if (s1 - s0 < .005) continue;
        if (!ent) { const e = efeito({ fx: cl.fx, aj: cl.vol > 0 ? { ...cl.aj, ganho: cl.vol } : cl.aj }, faixa(cl)); this.fins.push(e.parar); ent = e.ent; }
        const s = c.createBufferSource(), g = c.createGain(), em = (x) => this.zero + tr.o + x - tr.a - de, borda = Math.min(.008, (s1 - s0) / 3); s.buffer = b;
        g.gain.setValueAtTime(0, em(s0)); const pts = [s0 + borda, cl.t + (cl.fi || 0), fim - (cl.fo || 0), s1 - borda].filter((p) => p >= s0 + borda - 1e-6 && p <= s1 - borda + 1e-6).sort((m, n) => m - n); for (const p of pts) g.gain.linearRampToValueAtTime(forca(p), em(p)); g.gain.linearRampToValueAtTime(0, em(s1));
        s.connect(g).connect(ent); s.start(em(s0), cl.de + s0 - cl.t, s1 - s0); this.nos.push(s);
      }
    }
    const luz = (t) => Math.max(0, Math.min(1, ed.abre ? t / ed.abre : 1, ed.fecha ? (dur - t) / ed.fecha : 1)); this.fade.gain.setValueAtTime(luz(de), this.zero); for (const p of [ed.abre, dur - ed.fecha, dur]) if (p > de) this.fade.gain.linearRampToValueAtTime(luz(p), this.zero + p - de);
    this.tocando = true; this.ativo.tocar(() => this.src()); return true;
  }
  src() { const x = this.l[this.k]; return Math.min(x.b, x.a + this.t - x.o); }
  adiante() { const x = this.l[this.k + 1], r = this.palcos.find((p) => p !== this.ativo); this.reserva = null; if (x && r) { r.parar(); const m = { p: r, k: this.k + 1, ok: false }; this.reserva = m; r.preparar(x.a).then(() => { m.ok = true; }); } }
  // Virou a parte: entra o palco que já estava esperando no ponto certo. Se ele ainda não chegou, o relógio espera.
  async virar() {
    if (this.virando) return; this.virando = true; const m = this.reserva, vez = this.vez;
    try {
      if (!m.ok) { this.aoParar?.(true); await ctx().suspend(); for (let i = 0; i < 400 && !m.ok && vez === this.vez; i++) await new Promise((r) => setTimeout(r, 15)); await ctx().resume(); this.aoParar?.(false); }
      if (vez !== this.vez) return; const velho = this.ativo; this.k = m.k; this.ativo = m.p; m.p.tocar(() => this.src()); velho.parar(); this.adiante();
    } finally { this.virando = false; }
  }
  parar() {
    if (this.tocando) this.pos = Math.min(this.dur, this.t); this.vez++; this.tocando = false; this.reserva = null; for (const n of this.nos) try { n.stop(); } catch { /* já parou */ }
    this.fins.forEach((f) => f()); this.nos = []; this.fins = []; this.faixas?.forEach((x) => x.v.soltar()); this.saida?.soltar(); this.alto?.disconnect(); this.fade?.disconnect(); this.faixas = null; this.palcos.forEach((p) => p.parar());
  }
  /** Parado: mostra o quadro de `t`. Arrastando rápido, só o último pedido importa. */
  async mostrar(ed, t) {
    this.ed = ed; this.pos = t; this.quer = t; if (this.buscando || this.tocando) return; this.buscando = true;
    try { while (this.quer != null && !this.tocando) { const q = this.quer; this.quer = null; await this.ativo.exato(achar(this.ed, q).src); } } finally { this.buscando = false; }
  }
  /** Chamado a cada quadro da tela. */
  desenhar() {
    const { g, ed } = this; if (!ed) return; const t = this.t;
    if (this.tocando && this.reserva && t >= this.l[this.reserva.k].o - .004) this.virar();
    g.globalAlpha = 1; g.drawImage(this.ativo.canvas, 0, 0, 1280, 720); const src = this.tocando ? this.src() : achar(ed, t).src;
    if (ed.legenda || ed.nome) {
      const c = ed.clipes.findLast((x) => x.k !== 'fundo' && x.k !== 'musica' && !x.mudo && !ed.faixas[x.faixa]?.mudo && src >= x.t && src <= x.t + x.ate - x.de);
      if (c) { const l = this.cena.lines[c.i], p = this.gente.get(c.faixa.slice(2)); this.ativo.tamanho = ajustes.tamanhoLegenda; if (ed.legenda) this.ativo.legendar(g, legendaDe(this.cena, l, ajustes.traduzirFinal)); if (ed.nome && p) this.ativo.etiqueta(g, { nome: p.name, papel: l.char, im: this.caras.get(p.id) }); }
    }
    const dur = duracao(ed), luz = Math.min(1, ed.abre ? t / ed.abre : 1, ed.fecha ? (dur - t) / ed.fecha : 1); if (luz < 1) { g.globalAlpha = 1 - Math.max(0, luz); g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720); g.globalAlpha = 1; }
  }
  /** Gera o arquivo tocando a edição, no tempo dela. `ouvir`: com som pra quem está assistindo. */
  async gerar(ed, avisar, signal, ouvir = false) {
    const mime = FORMATOS.find((f) => window.MediaRecorder?.isTypeSupported(f)); if (!mime) throw new Error('Este navegador não consegue gerar vídeo. Use o Chrome ou o Edge.');
    const dest = ctx().createMediaStreamDestination(), fluxo = new MediaStream([...this.tela.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]), partes = [], r = new MediaRecorder(fluxo, { mimeType: mime, videoBitsPerSecond: 6e6 * ajustes.qualidade ** 2, audioBitsPerSecond: 192000 });
    r.ondataavailable = (e) => e.data.size && partes.push(e.data); let furou = document.hidden; const sumiu = () => { if (document.hidden) furou = true; }; document.addEventListener('visibilitychange', sumiu);
    this.aoParar = (p) => { if (p && r.state === 'recording') r.pause(); else if (!p && r.state === 'paused') r.resume(); };
    try {
      if (!await this.tocar(ed, 0, { gravarEm: dest, mudo: !ouvir })) throw new DOMException('Cancelado', 'AbortError'); const vez = this.vez, dur = this.dur; r.start(1000);
      while (this.t < dur) { if (signal.aborted || vez !== this.vez) throw new DOMException('Cancelado', 'AbortError'); if (furou) throw new Error('A aba ficou escondida e o vídeo ia sair falhado. Tente de novo com ela aberta.'); avisar(this.t / dur); await new Promise((k) => setTimeout(k, 30)); }
      const acabou = new Promise((k) => { r.onstop = k; }); r.stop(); await acabou; return new Blob(partes, { type: mime.split(';')[0] });
    } finally { if (r.state !== 'inactive') r.stop(); this.aoParar = null; document.removeEventListener('visibilitychange', sumiu); this.parar(); fluxo.getTracks().forEach((t) => t.stop()); }
  }
  /** Miniaturas da cena, pra linha do tempo. */
  async miniaturas(n, cada) {
    const p = new Palco('', .1); try { await p.abrir(this.cena); for (let i = 0; i < n && !this.morto; i++) { const t = (i + .5) / n * this.cena.fim; await p.preparar(t); await new Promise((r) => setTimeout(r, 20)); p.quadro(); const c = document.createElement('canvas'); c.width = 128; c.height = 72; c.getContext('2d').drawImage(p.canvas, 0, 0); cada(i, c); } } catch { /* sem miniatura, a parte fica lisa */ } finally { p.fechar(); }
  }
  fechar() { this.morto = true; this.parar(); this.palcos.forEach((p) => p.fechar()); }
}
