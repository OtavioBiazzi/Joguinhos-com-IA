// Tudo de som: microfone, efeitos de voz e a mistura sincronizada da cena.
import { ajustes } from './ajustes.js';

let _ctx;
export const ctx = () => _ctx ||= new AudioContext({ latencyHint: 'interactive' });
export const acordar = () => ctx().resume();
export const decodificar = (ab) => ctx().decodeAudioData(ab);
const atrasoSaida = () => ctx().outputLatency || ctx().baseLatency || 0;
const RATE = 24000;

export class Mic {
  constructor() { this.nivel = 0; this.pedacos = null; this.ouvintes = new Set(); }
  async abrir() {
    if (this.stream) return;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador só libera o microfone em https ou localhost');
    const semFone = !ajustes.fone, audio = { echoCancellation: semFone, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: ajustes.mic ? { exact: ajustes.mic } : undefined } }); }
    catch (e) {
      if (!ajustes.mic || e.name === 'NotAllowedError') throw e;
      this.stream = await navigator.mediaDevices.getUserMedia({ audio });
    }
    const c = ctx();
    await c.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url));
    this.src = c.createMediaStreamSource(this.stream);
    this.no = new AudioWorkletNode(c, 'captura', { numberOfOutputs: 1 });
    const mudo = c.createGain(); mudo.gain.value = 0;
    this.src.connect(this.no).connect(mudo).connect(c.destination);
    this.no.port.onmessage = ({ data }) => {
      let pico = 0; for (const v of data.pcm) pico = Math.max(pico, Math.abs(v));
      this.nivel = Math.max(pico, this.nivel * .85);
      this.pedacos?.push(data);
      for (const f of this.ouvintes) f(data, pico);
    };
  }
  gravar() { this.pedacos = []; }
  // Recorta exatamente o trecho [ini, fim] do relógio do áudio e reduz para 24 kHz.
  async cortar(ini, fim) {
    const ps = this.pedacos || []; this.pedacos = null;
    if (!ps.length) return null;
    const sr = ctx().sampleRate, n = Math.max(1, Math.round((fim - ini) * sr)), cheio = new Float32Array(n);
    for (const p of ps) {
      const at = Math.round((p.t - ini) * sr), de = Math.max(0, -at), ate = Math.min(p.pcm.length, n - at);
      if (ate > de) cheio.set(p.pcm.subarray(de, ate), at + de);
    }
    const off = new OfflineAudioContext(1, Math.max(1, Math.round(n * RATE / sr)), RATE), b = off.createBuffer(1, n, sr);
    b.copyToChannel(cheio, 0);
    const s = off.createBufferSource(); s.buffer = b; s.connect(off.destination); s.start();
    const out = (await off.startRendering()).getChannelData(0);
    return Int16Array.from(out, (v) => Math.max(-1, Math.min(1, v)) * 32767);
  }
  fechar() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.src?.disconnect(); this.no?.disconnect();
    this.stream = this.src = this.no = this.pedacos = null; this.nivel = 0;
  }
}
export const mic = new Mic();
export const listarMics = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId);

const bufs = new WeakMap();
export function bufferDoTake(take) {
  if (!bufs.has(take)) {
    const pcm = new Int16Array(take.pcm.buffer || take.pcm, take.pcm.byteOffset || 0, take.pcm.byteLength >> 1);
    const b = ctx().createBuffer(1, Math.max(1, pcm.length), take.rate), d = b.getChannelData(0);
    let pico = 0;
    for (let i = 0; i < pcm.length; i++) { d[i] = pcm[i] / 32768; pico = Math.max(pico, Math.abs(d[i])); }
    // Nivela o volume entre os amigos, sem estourar ruído de quem ficou calado.
    const g = pico > .015 ? Math.min(8, .85 / pico) : 1;
    for (let i = 0; i < d.length; i++) d[i] *= g;
    bufs.set(take, b);
  }
  return bufs.get(take);
}

export const EFEITOS = [['', 'Normal'], ['radio', 'Rádio'], ['robo', 'Robô'], ['eco', 'Eco'], ['caverna', 'Caverna'], ['megafone', 'Megafone']];
function efeito(fx, saida) {
  const c = ctx(), ent = c.createGain(), osc = [];
  const filtro = (type, f, q = .7) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const sujeira = (k) => { const n = c.createWaveShaper(); n.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * k)); return n; };
  if (fx === 'radio') ent.connect(filtro('highpass', 500)).connect(filtro('lowpass', 2600)).connect(sujeira(2)).connect(saida);
  else if (fx === 'megafone') ent.connect(filtro('bandpass', 1300, 1.1)).connect(sujeira(6)).connect(saida);
  else if (fx === 'robo') {
    const am = c.createGain(), o = c.createOscillator(); am.gain.value = 0; o.frequency.value = 55; o.type = 'square';
    o.connect(am.gain); o.start(); osc.push(o); ent.connect(am).connect(filtro('lowpass', 4500)).connect(saida);
  } else if (fx === 'eco') {
    const d = c.createDelay(1), fb = c.createGain(), w = c.createGain(); d.delayTime.value = .24; fb.gain.value = .4; w.gain.value = .5;
    ent.connect(saida); ent.connect(d).connect(fb).connect(d); d.connect(w).connect(saida);
  } else if (fx === 'caverna') {
    const n = c.sampleRate * 1.8 | 0, ir = c.createBuffer(2, n, c.sampleRate), v = c.createConvolver(), w = c.createGain();
    for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    v.buffer = ir; w.gain.value = .7; ent.connect(saida); ent.connect(v).connect(w).connect(saida);
  } else ent.connect(saida);
  return { ent, parar: () => osc.forEach((o) => o.stop()) };
}

/** Toca um trecho da cena. `voz(linha)` devolve um take, 'original' ou null (silêncio). */
export class Mistura {
  constructor(cena, { voz, fundo = ajustes.fundo, original = 1, gravarEm = null }) {
    this.cena = cena; this.nos = []; this.limpezas = [];
    const c = ctx();
    this.saida = c.createGain(); this.alto = c.createGain(); this.alto.gain.value = ajustes.volume; this.saida.connect(this.alto).connect(c.destination);
    this.vozes = c.createGain(); this.vozes.connect(this.saida); this.ouvido = c.createAnalyser(); this.ouvido.fftSize = 512; this.vozes.connect(this.ouvido); this.onda = new Float32Array(512);
    if (gravarEm) { const at = c.createDelay(1); at.delayTime.value = Math.min(1, atrasoSaida()); this.saida.connect(at).connect(gravarEm); }
    this.op = { voz, fundo, original };
  }
  tocar(de = 0, ate = this.cena.fim) {
    const c = ctx(); this.de = de; this.ate = ate; this.zero = c.currentTime + .12; this.tocando = true;
    const por = (buf, t, ganho, destino = this.saida) => {
      const pulo = Math.max(0, de - t);
      if (pulo >= buf.duration || t >= ate) return;
      const s = c.createBufferSource(), g = c.createGain(), quando = this.zero + Math.max(0, t - de);
      s.buffer = buf; g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(ganho, quando + .012);
      s.connect(g).connect(destino); s.start(quando, pulo);
      s.stop(this.zero + Math.min(ate - de, t - de + buf.duration)); this.nos.push(s);
    };
    if (this.cena.backing && this.op.fundo > 0) por(this.cena.backing, 0, this.op.fundo);
    for (const l of this.cena.lines) {
      const v = this.op.voz(l);
      if (!v) continue;
      if (v === 'original' || v.guia) { for (const t of l.times) por(l.buffer, t, v.guia || this.op.original, this.vozes); continue; }
      const e = efeito(v.fx, this.vozes); this.limpezas.push(e.parar);
      for (const t of l.times) por(bufferDoTake(v), t + v.offset, 1, e.ent);
    }
  }
  volume(v) { this.alto.gain.value = v; }
  // Volume das vozes agora (0 a 1), pra boca mexer junto.
  nivel() { this.ouvido.getFloatTimeDomainData(this.onda); let s = 0; for (const v of this.onda) s += v * v; return Math.min(1, Math.sqrt(s / 512) * 5); }
  // Tempo da cena que a pessoa está ouvindo neste instante.
  get t() { return this.tocando ? Math.max(this.de, this.de + ctx().currentTime - this.zero - atrasoSaida()) : this.de || 0; }
  // Converte tempo da cena em instante do microfone (saída + ajuste de sincronia).
  noMic(t) { return this.zero + (t - this.de) + atrasoSaida() + ajustes.sincronia / 1000; }
  parar() {
    this.tocando = false;
    for (const n of this.nos) { try { n.stop(); } catch { /* já parou */ } }
    const { saida, alto } = this; setTimeout(() => { saida.disconnect(); alto.disconnect(); }, 60);
    this.limpezas.forEach((f) => f()); this.nos = []; this.limpezas = [];
  }
}

// Nota do Papagaio: compara ritmo (desenho do volume) e tom (melodia da fala, sem ligar se a voz é grave ou aguda).
function analisar(d, sr) {
  const passo = Math.round(sr * .02), jan = Math.round(sr * .04), vol = [], tom = [];
  for (let i = 0; i + jan < d.length; i += passo) {
    let e = 0; for (let j = 0; j < jan; j++) e += d[i + j] ** 2; const rms = Math.sqrt(e / jan); vol.push(rms);
    let melhor = 0, lag = 0; const a = Math.floor(sr / 420), b = Math.min(jan - 1, Math.floor(sr / 75));
    if (rms > .008) for (let L = a; L <= b; L++) { let s = 0, x = 0, y = 0; for (let j = 0; j + L < jan; j += 2) { s += d[i + j] * d[i + j + L]; x += d[i + j] ** 2; y += d[i + j + L] ** 2; } const c = s / (Math.sqrt(x * y) + 1e-9); if (c > melhor + .02) { melhor = c; lag = L; } }
    tom.push(melhor > .6 ? 12 * Math.log2(sr / lag) : null);
  }
  const max = Math.max(...vol, 1e-6), limpo = max < .012 ? vol.map(() => 0) : vol.map((v) => v / max < .06 ? 0 : (v / max) ** .5);
  return { vol: limpo, tom };
}
const mediana = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
export async function darNota(original, take) {
  const sr = 8000, para = async (buf, ini = 0) => { const n = Math.max(1, Math.round(buf.duration * sr)), o = new OfflineAudioContext(1, n, sr), s = o.createBufferSource(); s.buffer = buf; s.connect(o.destination); s.start(0, ini); return (await o.startRendering()).getChannelData(0); };
  const A = analisar(await para(original), sr), B = analisar(await para(bufferDoTake(take), Math.max(0, -take.offset)), sr), n = A.vol.length;
  if (!B.vol.some((v) => v > 0)) return { total: 0, ritmo: 0, tom: 0 };
  let ritmo = 0, lag = 0;
  for (let L = -8; L <= 15; L++) {
    let ab = 0, aa = 0, bb = 0; const ma = A.vol.reduce((s, v) => s + v, 0) / n; let mb = 0; for (let i = 0; i < n; i++) mb += B.vol[i + L] || 0; mb /= n;
    for (let i = 0; i < n; i++) { const a = A.vol[i] - ma, b = (B.vol[i + L] || 0) - mb; ab += a * b; aa += a * a; bb += b * b; }
    const c = ab / (Math.sqrt(aa * bb) + 1e-9) - Math.max(0, Math.abs(L) - 5) * .015; if (c > ritmo) { ritmo = c; lag = L; }
  }
  let cobre = 0, uniao = 0; const pares = [];
  for (let i = 0; i < n; i++) { const a = A.vol[i] > 0, b = (B.vol[i + lag] || 0) > 0; if (a || b) uniao++; if (a && b) cobre++; if (A.tom[i] != null && B.tom[i + lag] != null) pares.push([A.tom[i], B.tom[i + lag]]); }
  ritmo = .6 * ritmo + .4 * (uniao ? cobre / uniao : 0);
  let tom = 0;
  if (pares.length > 4) { const a = mediana(pares.map((p) => p[0])), b = mediana(pares.map((p) => p[1])), dif = pares.reduce((s, [x, y]) => s + Math.min(8, Math.abs((x - a) - (y - b))), 0) / pares.length, voz = A.tom.filter((x) => x != null).length; tom = Math.max(0, 1 - dif / 5) * Math.min(1, pares.length / Math.max(5, voz * .5)); }
  const total = 100 * Math.min(1, (.62 * ritmo + .38 * tom) ** .75); return { total, ritmo: ritmo * 100, tom: tom * 100 };
}

export function picos(data, n) {
  const out = new Float32Array(n), k = data.length / n;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * k | 0, f = (i + 1) * k; j < f; j += 4) m = Math.max(m, Math.abs(data[j])); out[i] = m; }
  return out;
}
