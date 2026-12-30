// Tudo de som: microfone, efeitos de voz e a mistura sincronizada da cena.
import { trocarVoz } from './genero.js';
import { ajustes, salvar } from './ajustes.js';

let _ctx;
export const ctx = () => _ctx ||= new AudioContext({ latencyHint: 'interactive' });
export const acordar = () => ctx().resume();
export const decodificar = (ab) => ctx().decodeAudioData(ab);
export const atrasoSaida = () => ctx().outputLatency || ctx().baseLatency || 0;
const RATE = 24000;

// Volume que a pessoa escolheu pro microfone. Perto do limite a onda dobra em vez de bater no teto, pra não rasgar.
export const MIC_ALTO = 30;
export const ganhoMic = () => ajustes.limpaMic ? 1 : 10 ** (Math.max(-12, Math.min(MIC_ALTO, +ajustes.micVolume || 0)) / 20); // limpando, o jogo já nivela sozinho
export const reforcar = (v, g) => { v *= g; const a = Math.abs(v); return a <= .8 ? v : Math.sign(v) * (.8 + .2 * Math.tanh((a - .8) / .2)); };

export class Mic {
  constructor() { this.nivel = 0; this.pedacos = null; this.ouvintes = new Set(); }
  get vivo() { return this.stream?.getAudioTracks()[0]?.readyState === 'live'; }
  // Várias telas pedem o microfone ao mesmo tempo: todas esperam a mesma abertura.
  abrir() {
    if (this.abrindo) return this.abrindo;
    const p = this.abrindo = this.ligar().finally(() => { if (this.abrindo === p) this.abrindo = null; }); return p;
  }
  async ligar(deNovo) {
    if (this.vivo) return; this.desmontar(); const ger = this.ger, valer = (s) => { if (ger === this.ger) return s; s?.getTracks().forEach((t) => t.stop()); throw Object.assign(new Error('O microfone foi trocado'), { name: 'Trocado' }); };
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador só libera o microfone em https ou localhost');
    const semFone = !ajustes.fone, audio = { echoCancellation: semFone, noiseSuppression: ajustes.limpaMic, autoGainControl: ajustes.limpaMic, channelCount: 1 };
    const pedir = (id) => navigator.mediaDevices.getUserMedia({ audio: { ...audio, ...(id ? { deviceId: { exact: id } } : {}) } });
    let s;
    try { s = valer(await pedir(ajustes.mic)); }
    catch (e) {
      if (!ajustes.mic || ['NotAllowedError', 'Trocado'].includes(e.name)) throw e;
      // O navegador às vezes troca o código do aparelho: procura o mesmo microfone pelo nome.
      s = valer(await pedir()); const igual = ajustes.micNome && (await listarMics()).find((d) => d.label === ajustes.micNome);
      if (igual) { s.getTracks().forEach((t) => t.stop()); s = valer(await pedir(igual.deviceId)); salvar({ mic: igual.deviceId }); }
    }
    this.stream = s; const faixa = s.getAudioTracks()[0]; faixa.onended = () => { this.fechar(); dispatchEvent(new Event('mic-caiu')); };
    const c = ctx();
    await c.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url)); valer(s);
    this.src = c.createMediaStreamSource(this.stream);
    this.no = new AudioWorkletNode(c, 'captura', { numberOfOutputs: 1 });
    const mudo = this.mudo = c.createGain(); mudo.gain.value = 0;
    this.src.connect(this.no).connect(mudo).connect(c.destination); this.retorno = c.createGain(); this.retorno.gain.value = 0; this.src.connect(this.retorno).connect(c.destination);
    this.no.port.onmessage = ({ data }) => {
      const x = data.pcm, g = ganhoMic(); let pico = 0; for (const v of x) pico = Math.max(pico, Math.abs(v));
      if (pico) this.chegou = true; this.medindo?.push(pico);
      if (g !== 1) { for (let i = 0; i < x.length; i++) x[i] = reforcar(x[i], g); pico = Math.abs(reforcar(pico, g)); }
      this.nivel = Math.max(pico, this.nivel * .85);
      this.pedacos?.push(data);
      for (const f of this.ouvintes) f(data, pico);
    };
    this.chegou = false; this.ouvir(ajustes.ouvirMic && ajustes.fone);
    // Alguns aparelhos abrem sem mandar som na primeira vez. Se vier só vazio, fecha e abre de novo, sozinho.
    for (let i = 0; i < 24 && !this.chegou && c.state === 'running'; i++) await new Promise((r) => setTimeout(r, 50));
    valer(s); if (!this.chegou && c.state === 'running' && !deNovo) { this.desmontar(); return this.ligar(true); }
  }
  // Ouvir a própria voz: só com fone, senão dá microfonia.
  ouvir(v) { this.retorno?.gain.setTargetAtTime(v ? .9 * ganhoMic() : 0, ctx().currentTime, .02); }
  // Som abaixo disso é silêncio. Sobe junto com o volume, senão o chiado passaria por voz.
  get silencio() { return 150 * Math.max(1, ganhoMic()); }
  /** Escuta `ms` e acha o volume que deixa a voz num nível bom. Devolve null se não ouviu ninguém falando. */
  async medir(ms = 4000) {
    const l = this.medindo = []; await new Promise((r) => setTimeout(r, ms)); if (this.medindo === l) this.medindo = null;
    const v = l.sort((a, b) => a - b)[Math.floor(l.length * .95)] || 0; return v < .004 ? null : Math.round(Math.max(-12, Math.min(MIC_ALTO, 20 * Math.log10(.6 / v))));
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
  // Fechar também cancela uma abertura que ainda está no meio.
  fechar() { this.ger = (this.ger || 0) + 1; this.abrindo = null; this.desmontar(); }
  desmontar() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.src?.disconnect(); if (this.no) { this.no.port.postMessage('fim'); this.no.port.onmessage = null; this.no.disconnect(); this.mudo?.disconnect(); } this.retorno?.disconnect();
    this.retorno = this.stream = this.src = this.no = this.pedacos = null; this.nivel = 0;
  }
}
export const mic = new Mic();
/** Explica o problema do microfone em português de gente. */
export const erroMic = (e) => ({ NotAllowedError: 'O navegador bloqueou o microfone. Clique no cadeado ao lado do endereço, libere o Microfone e volte aqui.', NotFoundError: 'Não achei nenhum microfone ligado neste PC.', NotReadableError: 'Outro programa está segurando o microfone. Feche ele, ou escolha outro microfone.', NotSupportedError: 'O microfone está numa taxa diferente do som do PC. Deixe os dois em 48000 Hz nas configurações de som do Windows.' })[e?.name] || e?.message || 'O microfone não abriu';
export const permissaoMic = async () => { try { return await navigator.permissions.query({ name: 'microphone' }); } catch { return { state: 'prompt' }; } };
export const listarMics = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId);

const bufs = new WeakMap(), vozeados = new WeakMap(), TOM = { cinema: .91, esquilo: 1.55, monstro: .68, crianca: 1.25 };
// Muda o tom sem mudar a duração: estica por pedaços que se encaixam e depois acelera.
function afinar(b, k) {
  const x = b.getChannelData(0), sr = b.sampleRate, J = Math.round(sr * .05), H = J >> 1, busca = Math.round(sr * .009), n = Math.ceil(x.length * k), y = new Float32Array(n + J * 2);
  const jan = Float32Array.from({ length: J }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / J)); let ant = 0;
  for (let s = 0; s < n; s += H) {
    const alvo = Math.round(s / k); let at = alvo, top = -Infinity;
    if (s) for (let d = -busca; d <= busca; d += 2) { let c = 0; for (let i = 0; i < H; i += 4) c += (x[ant + H + i] || 0) * (x[alvo + d + i] || 0); if (c > top) { top = c; at = alvo + d; } }
    for (let i = 0; i < J; i++) y[s + i] += (x[at + i] || 0) * jan[i]; ant = at;
  }
  const o = ctx().createBuffer(1, x.length, sr), z = o.getChannelData(0); for (let i = 0; i < z.length; i++) { const p = i * k, a = p | 0; z[i] = y[a] + (y[a + 1] - y[a]) * (p - a); } return o;
}
/** Voz e tom num som que já está aberto (a fala original da cena). Devolve o próprio som se não muda nada. */
export function bufferComVoz(b, fx, tom = 0) {
  const partes = limparFx(fx).split('+'), genero = partes.find((x) => x === 'mulher' || x === 'homem'), k = partes.reduce((m, x) => m * (TOM[x] || 1), 1) * 2 ** (tom / 12); if (!genero && Math.abs(k - 1) <= .004) return b;
  let m = vozeados.get(b); if (!m) vozeados.set(b, m = new Map()); const chave = (genero || '') + k.toFixed(4); if (m.has(chave)) return m.get(chave);
  const o = ctx().createBuffer(1, b.length, b.sampleRate), d = o.getChannelData(0); for (let c = 0; c < b.numberOfChannels; c++) { const x = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] += x[i] / b.numberOfChannels; }
  if (genero) o.copyToChannel(trocarVoz(d, b.sampleRate, genero), 0); const r = Math.abs(k - 1) > .004 ? afinar(o, k) : o; m.set(chave, r); return r;
}
export function bufferDoTake(take) {
  if (!bufs.has(take)) {
    const pcm = new Int16Array(take.pcm.buffer || take.pcm, take.pcm.byteOffset || 0, take.pcm.byteLength >> 1);
    const b = ctx().createBuffer(1, Math.max(1, pcm.length), take.rate), d = b.getChannelData(0);
    let pico = 0;
    for (let i = 0; i < pcm.length; i++) { d[i] = pcm[i] / 32768; pico = Math.max(pico, Math.abs(d[i])); }
    // `cru`: toca do jeito que o microfone pegou. Sem ele (gravação antiga, ou quem pediu), nivela o volume entre os amigos.
    const g = !take.cru && pico > .015 ? Math.min(8, .85 / pico) : 1;
    for (let i = 0; i < d.length; i++) d[i] *= g;
    const partes = limparFx(take.fx).split('+'), genero = partes.find((x) => x === 'mulher' || x === 'homem'); if (genero) b.copyToChannel(trocarVoz(d, take.rate, genero), 0);
    const k = partes.reduce((m, x) => m * (TOM[x] || 1), 1) * 2 ** ((take.aj?.tom || 0) / 12); bufs.set(take, Math.abs(k - 1) > .004 ? afinar(b, k) : b);
  }
  return bufs.get(take);
}

// Os efeitos se juntam: um de cada grupo, gravados como 'esquilo+robo+eco', nessa ordem.
export const GRUPOS = [
  ['Voz', [['mulher', 'Feminina'], ['homem', 'Masculina'], ['crianca', 'Criança'], ['esquilo', 'Esquilo'], ['monstro', 'Monstro']]],
  ['Estilo', [['cinema', 'Cinema'], ['robo', 'Robô'], ['alien', 'Alien'], ['coro', 'Coro']]],
  ['Lugar', [['eco', 'Eco'], ['caverna', 'Caverna'], ['banheiro', 'Banheiro'], ['estadio', 'Estádio'], ['telefone', 'Telefone'], ['radio', 'Rádio'], ['megafone', 'Megafone'], ['agua', 'Debaixo d’água'], ['parede', 'Atrás da parede']]],
];
export const EFEITOS = [['', 'Normal'], ...GRUPOS.flatMap(([, l]) => l)];
export const temFx = (fx, k) => (fx || '').split('+').includes(k);
export const limparFx = (fx) => { const l = String(fx || '').slice(0, 80).split('+'); return GRUPOS.map(([, g]) => g.find(([k]) => l.includes(k))?.[0]).filter(Boolean).join('+'); };
/** A voz em palavras: "Telefone, volume -6 dB". Vazio quando é a voz normal. */
export const dizerVoz = (fx, aj) => [limparFx(fx) && nomeFx(fx), ...AJUSTE.filter(([k]) => aj?.[k]).map(([k, nome, , , un]) => `${nome.toLowerCase()} ${aj[k] > 0 ? '+' : ''}${aj[k]}${un ? ' ' + un : ''}`)].filter(Boolean).join(', ');
export const nomeFx = (fx) => limparFx(fx).split('+').filter(Boolean).map((k) => EFEITOS.find(([x]) => x === k)[1]).join(' + ') || 'Normal';
/** Volume máximo, em dB: 40 dB é 100 vezes mais alto. */
export const ALTO = 40;
// Ajuste fino da voz: [chave, nome, mínimo, máximo, unidade]
export const AJUSTE = [['ganho', 'Volume', -18, ALTO, 'dB'], ['grave', 'Grave', -14, 14, 'dB'], ['agudo', 'Agudo', -14, 14, 'dB'], ['tom', 'Tom', -10, 10, ''], ['eco', 'Eco', 0, 100, '%']];
export const limparAjuste = (a) => { const o = {}; for (const [k, , min, max] of AJUSTE) { const v = Math.max(min, Math.min(max, Number(a?.[k]) || 0)); if (v) o[k] = v; } return Object.keys(o).length ? o : null; };
// O eco de cada lugar é sempre o mesmo: monta uma vez e todas as falas usam.
const ecos = new Map();
function ecoDe(c, s, curva) { const k = s + '|' + curva; if (ecos.has(k)) return ecos.get(k); const n = c.sampleRate * s | 0, ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** curva; } ecos.set(k, ir); return ir; }
function salao(c, s, curva = 3) { const v = c.createConvolver(); v.buffer = ecoDe(c, s, curva); return v; }
/** Volume com trava: até 0 dB passa reto; acima disso segura os picos, pra ficar alto sem rasgar. `por(dB)` muda na hora. */
export function volumeForte(dB, destino, trava = false) {
  const c = ctx(), g = c.createGain(), lim = c.createDynamicsCompressor(), post = c.createGain(); lim.threshold.value = -3; lim.knee.value = 0; lim.attack.value = .001; lim.release.value = .12; g.connect(lim).connect(post).connect(destino);
  // O compressor do navegador já devolve volume sozinho (1,71 dB com esses números): `post` desconta.
  const por = (v, ja) => { const alvo = [[g.gain, v === -Infinity ? 0 : 10 ** (Math.min(ALTO, v) / 20)], [lim.ratio, trava || v > 0 ? 20 : 1], [post.gain, trava || v > 0 ? 10 ** (-1.71 / 20) : 1]]; for (const [p, x] of alvo) if (ja) p.value = x; else p.setTargetAtTime(x, c.currentTime, .015); };
  por(dB, true); return { ent: g, por, soltar: () => post.disconnect() };
}
export function efeito({ fx, aj }, destino) {
  const c = ctx(), osc = []; let saida = destino, fim = null;
  if (aj) { // vem depois do efeito: grave, agudo, eco e volume, com trava pra não estourar
    fim = volumeForte(aj.ganho || 0, destino, aj.grave > 0 || aj.agudo > 0 || aj.eco > 0); const g = fim.ent, b = c.createBiquadFilter(), t = c.createBiquadFilter(); b.type = 'lowshelf'; b.frequency.value = 220; b.gain.value = aj.grave || 0; t.type = 'highshelf'; t.frequency.value = 3200; t.gain.value = aj.agudo || 0;
    b.connect(t).connect(g);
    if (aj.eco) { const d = c.createDelay(1), fb = c.createGain(), w = c.createGain(); d.delayTime.value = .22; fb.gain.value = aj.eco / 100 * .6; w.gain.value = aj.eco / 100 * .8; t.connect(d).connect(fb).connect(d); d.connect(w).connect(g); }
    saida = b;
  }
  const filtro = (type, f, q = .7) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const sujeira = (k) => { const n = c.createWaveShaper(); n.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * k)); return n; };
  const estagio = (fx, saida) => { const ent = c.createGain();
  if (fx === 'cinema') { // trailer: peito, presença, volume firme e uma sala grande bem de leve
    const ganho = (n, g) => { n.gain.value = g; return n; }, comp = c.createDynamicsCompressor(), alto = c.createGain(), w = c.createGain(); comp.threshold.value = -26; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16; alto.gain.value = 1.8; w.gain.value = .16;
    ent.connect(filtro('highpass', 55)).connect(ganho(filtro('lowshelf', 170), 7)).connect(ganho(filtro('peaking', 420, 1), -3)).connect(ganho(filtro('peaking', 3400, .9), 4)).connect(sujeira(1.15)).connect(comp).connect(alto).connect(saida); alto.connect(salao(c, 1.6, 4)).connect(w).connect(saida);
  } else if (fx === 'radio') ent.connect(filtro('highpass', 500)).connect(filtro('lowpass', 2600)).connect(sujeira(2)).connect(saida);
  else if (fx === 'megafone') ent.connect(filtro('bandpass', 1300, 1.1)).connect(sujeira(6)).connect(saida);
  else if (fx === 'telefone') { const meio = filtro('peaking', 1700, 1.1), alto = c.createGain(); meio.gain.value = 9; alto.gain.value = .6; // corte duplo dos dois lados, senão no fone parece voz normal
    ent.connect(filtro('highpass', 520)).connect(filtro('highpass', 480)).connect(filtro('lowpass', 2700)).connect(filtro('lowpass', 2900)).connect(meio).connect(sujeira(2.2)).connect(alto).connect(saida); }
  else if (fx === 'parede') ent.connect(filtro('lowpass', 480)).connect(filtro('lowpass', 700)).connect(saida);
  else if (fx === 'agua' || fx === 'coro') {
    const vs = fx === 'agua' ? [[.012, .006, 3.2, 1]] : [[.018, .004, .9, .7], [.027, .005, 1.3, .7], [.036, .004, .6, .6]], fim = fx === 'agua' ? filtro('lowpass', 750) : c.createGain(); fim.gain.value = fx === 'coro' ? .42 : 0; fim.connect(saida); if (fx === 'coro') { const seco = c.createGain(); seco.gain.value = .55; ent.connect(seco).connect(saida); }
    for (const [base, fundo, hz, g] of vs) { const d = c.createDelay(.1), o = c.createOscillator(), q = c.createGain(), w = c.createGain(); d.delayTime.value = base; q.gain.value = fundo; o.frequency.value = hz; w.gain.value = g; o.connect(q).connect(d.delayTime); o.start(); osc.push(o); ent.connect(d).connect(w).connect(fim); }
  } else if (fx === 'robo' || fx === 'alien') {
    const am = c.createGain(), o = c.createOscillator(); am.gain.value = 0; o.frequency.value = fx === 'robo' ? 55 : 190; o.type = fx === 'robo' ? 'square' : 'sine';
    o.connect(am.gain); o.start(); osc.push(o); ent.connect(am).connect(filtro('lowpass', 4500)).connect(saida);
  } else if (fx === 'eco' || fx === 'estadio') {
    const d = c.createDelay(1), fb = c.createGain(), w = c.createGain(); d.delayTime.value = fx === 'eco' ? .24 : .42; fb.gain.value = fx === 'eco' ? .4 : .5; w.gain.value = .5;
    ent.connect(saida); ent.connect(d).connect(fb).connect(d); d.connect(w).connect(saida);
  } else if (fx === 'caverna' || fx === 'banheiro') {
    const v = salao(c, fx === 'caverna' ? 1.8 : .45), w = c.createGain(); w.gain.value = .7; ent.connect(saida); ent.connect(v).connect(w).connect(saida);
  } else ent.connect(saida);
  return ent; };
  const ent = limparFx(fx).split('+').reduceRight((s, x) => estagio(x, s), saida);
  return { ent, parar: () => osc.forEach((o) => o.stop()) };
}

/** Toca um trecho da cena. `voz(linha)` devolve um take, 'original' ou null (silêncio). */
export class Mistura {
  constructor(cena, { voz, fundo = ajustes.fundo, original = 1, gravarEm = null, fundoDe = 0 }) {
    this.cena = cena; this.nos = []; this.limpezas = [];
    const c = ctx();
    this.saida = c.createGain(); this.alto = c.createGain(); this.alto.gain.value = ajustes.volume; this.saida.connect(this.alto).connect(c.destination);
    this.vozes = c.createGain(); this.vozes.connect(this.saida); this.ouvido = c.createAnalyser(); this.ouvido.fftSize = 512; this.vozes.connect(this.ouvido); this.onda = new Float32Array(512);
    if (gravarEm) { const at = c.createDelay(1); at.delayTime.value = Math.min(1, atrasoSaida()); this.saida.connect(at).connect(gravarEm); }
    this.op = { voz, fundo, original }; this.fundoDe = fundoDe;
  }
  tocar(de = 0, ate = this.cena.fim) {
    const c = ctx();
    // Mudar o tom de uma voz pode levar um tempo. Tudo fica pronto antes de marcar a hora de começar, senão as falas entram atrasadas.
    const vozes = []; for (const l of this.cena.lines) { const v = this.op.voz(l); if (v && l.times.some((t) => t < ate)) vozes.push([l, v, v === 'original' || v.guia ? null : bufferDoTake(v)]); }
    this.de = de; this.ate = ate; this.zero = c.currentTime + .12; this.tocando = true;
    const por = (buf, t, ganho, destino = this.saida) => {
      const pulo = Math.max(0, de - t);
      if (pulo >= buf.duration || t >= ate) return;
      const s = c.createBufferSource(), g = c.createGain(), quando = this.zero + Math.max(0, t - de);
      s.buffer = buf; g.gain.setValueAtTime(0, quando); g.gain.linearRampToValueAtTime(ganho, quando + .012);
      s.connect(g).connect(destino); s.start(quando, pulo);
      s.stop(this.zero + Math.min(ate - de, t - de + buf.duration)); this.nos.push(s);
    };
    if (this.cena.backing && this.op.fundo > 0) {
      // Na hora de gravar, o som de fundo só entra junto com a fala: antes dela é silêncio.
      const g = c.createGain(); g.connect(this.saida); if (this.fundoDe > de) { g.gain.value = 0; g.gain.setValueAtTime(0, this.zero + this.fundoDe - de); g.gain.linearRampToValueAtTime(1, this.zero + this.fundoDe - de + .08); }
      por(this.cena.backing, 0, this.op.fundo, g);
    }
    for (const [l, v, pronto] of vozes) {
      if (!pronto) { for (const t of l.times) por(l.buffer, t, v.guia || this.op.original, this.vozes); continue; }
      const e = efeito(v, this.vozes); this.limpezas.push(e.parar);
      for (const t of l.times) por(pronto, t + v.offset, 1, e.ent);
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
  const A = analisar(await para(original), sr), B = analisar(await para(bufferDoTake({ ...take, cru: false }), Math.max(0, -take.offset)), sr), n = A.vol.length;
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

const desenhos = new WeakMap();
/** Desenho da onda de um som, calculado uma vez só por tamanho. */
export function picosDe(buffer, n) { let m = desenhos.get(buffer); if (!m) desenhos.set(buffer, m = new Map()); if (!m.has(n)) m.set(n, picos(buffer.getChannelData(0), n)); return m.get(n); }
export function picos(data, n) {
  const out = new Float32Array(n), k = data.length / n;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * k | 0, f = (i + 1) * k; j < f; j += 4) m = Math.max(m, Math.abs(data[j])); out[i] = m; }
  return out;
}
