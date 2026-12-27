// Som 100% sintetizado. A trilha é um baião de 16 compassos (30 s) que cabe exato na luta:
// cada eu vivo na arena toca um instrumento.
(function () {
  const LOOP = JOGO.LOOP, PASSO = LOOP / 256;   // semicolcheias
  let C, mestre, mus, fx, ruido, prox = 0, mudo = false;
  function ligar() {
    if (C) { C.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    C = new A(); const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(C.destination);
    mestre = C.createGain(); mestre.gain.value = mudo ? 0 : .8; mestre.connect(comp); mus = C.createGain(); mus.gain.value = .5; mus.connect(mestre); fx = C.createGain(); fx.gain.value = .6; fx.connect(mestre);
    ruido = C.createBuffer(1, C.sampleRate, C.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function env(g, t, v, d, a = .003) { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  function nota(f, t, d, v, tipo, saida, f2, corte) {
    const o = C.createOscillator(), g = C.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    env(g, t, v, d); let n = o; if (corte) { const q = C.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = corte; o.connect(q); n = q; } n.connect(g); g.connect(saida); o.start(t); o.stop(t + d + .05);
  }
  function chiado(t, d, v, tipo, f, saida, f2) {
    const s = C.createBufferSource(), q = C.createBiquadFilter(), g = C.createGain(); s.buffer = ruido; s.loop = true; q.type = tipo; q.frequency.setValueAtTime(f, t); if (f2) q.frequency.exponentialRampToValueAtTime(f2, t + d); q.Q.value = 1.2;
    env(g, t, v, d); s.connect(q); q.connect(g); g.connect(saida); s.start(t, Math.random() * .5); s.stop(t + d + .05);
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  // mixolídio nordestino: I  bVII  IV  I
  const ACORDES = [0, 0, -2, 0, 5, 5, 0, 0, 0, 0, -2, -2, 5, -2, 0, 0];
  const PIFANO = [0, , 4, , 7, , 9, 10, , 9, 7, , 4, , 7, , 12, , 10, 9, , 7, 9, , 7, , 4, 2, , 0, , ,
    0, , 4, , 7, , 10, 12, , 10, 9, , 7, , 9, , 7, , 4, 7, , 4, 2, , 4, , 2, -2, , 0, , ,];
  const RABECA = [7, , , 6, 7, , , , 4, , , 2, 4, , , ,];
  function passo(i, t, n, nivel) {
    const tom = [50, 48, 52, 45][nivel], c = i >> 4, r = tom + ACORDES[c % 16], b = i % 8, fim = i >= 224;
    if (b === 0 || b === 3 || (b === 6 && i % 16 > 8)) { nota(b ? 74 : 96, t, .28, b === 6 ? .35 : .85, 'sine', mus, 42); }       // zabumba
    if (b === 4 || (fim && i % 2 === 0)) chiado(t, .06, .22, 'bandpass', 1700, mus);
    if (n >= 2) { const ab = i % 4 === 2; chiado(t, ab ? .17 : .03, ab ? .13 : .06, 'highpass', 7600, mus); if (ab) nota(5230, t, .15, .025, 'triangle', mus); }   // triângulo
    if (n >= 3 && (b === 0 || b === 3 || b === 6)) nota(hz(r - 12 + (b === 6 ? 7 : 0)), t, .22, .34, 'triangle', mus);                // baixo
    if (n >= 4 && (b === 2 || b === 5 || b === 6)) for (const k of [0, 4, 7, 10]) { nota(hz(r + 12 + k), t, .13, .05, 'sawtooth', mus, 0, 2300); nota(hz(r + 12.12 + k), t, .13, .04, 'square', mus, 0, 1800); }  // sanfona
    if (n >= 5) { const p = PIFANO[i % 64]; if (p != null) { nota(hz(tom + 24 + p), t, .17, .13, 'sine', mus); nota(hz(tom + 36 + p), t, .1, .025, 'triangle', mus); chiado(t, .04, .03, 'bandpass', 3000, mus); } }  // pífano
    if (n >= 6) { const p = RABECA[i % 16]; if (p != null) nota(hz(r + 12 + p), t, .3, .07, 'sawtooth', mus, 0, 1500); }                // rabeca
    if (n >= 7 && (i % 16 === 4 || i % 16 === 12)) for (let k = 0; k < 3; k++) chiado(t + k * .012, .09, .2, 'bandpass', 1200 + k * 300, mus);  // palmas
    if (fim && i % 16 === 0) chiado(t, 1.7, .05 + (i - 224) / 500, 'bandpass', 500, mus, 5000);
  }
  // chamada a cada quadro; agenda um tiquinho à frente pra não tremer
  function tocar(tick, n, nivel) {
    if (!C || C.state !== 'running') return;
    if (prox * PASSO < tick - 12) prox = Math.ceil(tick / PASSO);
    while (prox < 256 && prox * PASSO < tick + 7) { passo(prox, C.currentTime + Math.max(0, (prox * PASSO - tick) / 60), n, nivel); prox++; }
  }
  const ult = {};
  const F = {
    tiro: (t, c) => { if (c === 'canhao') { nota(170, t, .35, .7, 'sawtooth', fx, 38, 900); chiado(t, .3, .5, 'lowpass', 2400, fx, 200); } else { chiado(t, .045, c === 'domo' ? .1 : .2, 'bandpass', 2300, fx); nota(520, t, .05, .12, 'square', fx, 150, 1800); } },
    acerto: (t, crit) => nota(crit ? 1250 : 640, t, .045, crit ? .16 : .08, 'square', fx, crit ? 900 : 380, 3000),
    tink: t => nota(2600, t, .06, .07, 'triangle', fx, 2100),
    marreta: (t, a) => { chiado(t, .12, .2, 'bandpass', 700, fx, 2200); if (a) { nota(150, t + .03, .22, .8, 'triangle', fx, 48); chiado(t + .03, .1, .4, 'lowpass', 1500, fx); } },
    soco: t => { nota(82, t, .55, .95, 'sine', fx, 28); chiado(t, .4, .55, 'lowpass', 900, fx, 90); },
    onda: t => { nota(60, t, .7, .8, 'sine', fx, 25); chiado(t, .7, .3, 'bandpass', 300, fx, 1500); },
    laser: t => { nota(110, t, 1.5, .28, 'sawtooth', fx, 82, 1300); nota(113, t, 1.5, .24, 'square', fx, 84, 900); },
    disparo: t => { nota(300, t, .2, .3, 'square', fx, 90, 1200); },
    dash: t => chiado(t, .2, .28, 'bandpass', 500, fx, 2600),
    ferido: t => { nota(320, t, .3, .5, 'sawtooth', fx, 70, 1500); chiado(t, .16, .5, 'lowpass', 2500, fx); },
    morte: t => { nota(260, t, 1.1, .5, 'sawtooth', fx, 38, 1100); },
    especial: t => { [0, 4, 7, 12].forEach((k, i) => nota(hz(62 + k), t + i * .035, .16, .2, 'square', fx, 0, 2600)); },
    quebrou: t => { chiado(t, .25, .5, 'lowpass', 3500, fx, 300); nota(420, t, .2, .4, 'triangle', fx, 110); },
    abriu: t => [0, 7, 12, 16].forEach((k, i) => nota(hz(62 + k), t + i * .06, .5, .24, 'triangle', fx)),
    fechou: t => [7, 0].forEach((k, i) => nota(hz(50 + k), t + i * .09, .3, .28, 'square', fx, 0, 1200)),
    salvo: t => [0, 4, 7, 12, 16, 19].forEach((k, i) => nota(hz(74 + k), t + i * .055, .3, .2, 'triangle', fx)),
    bloqueio: t => nota(900, t, .08, .14, 'sine', fx, 1500),
    rebobina: t => { chiado(t, 1.5, .4, 'bandpass', 300, fx, 5200); nota(70, t, 1.5, .4, 'sawtooth', fx, 900, 1900); for (let i = 0; i < 14; i++) nota(1200 - i * 60, t + i * i * .007 + .1, .03, .12, 'square', fx, 0, 3000); },
    fim: t => { nota(55, t, 1.4, 1, 'sine', fx, 22); chiado(t, 1.2, .8, 'lowpass', 5000, fx, 80); },
    vitoria: t => { F.fim(t); [0, 4, 7, 10, 12, 16, 19, 24].forEach((k, i) => { nota(hz(62 + k), t + .5 + i * .1, .7, .2, 'triangle', fx); nota(hz(50 + k), t + .5 + i * .1, .5, .1, 'sawtooth', fx, 0, 1500); }); },
    clique: t => { nota(180, t, .06, .4, 'triangle', fx, 90); chiado(t, .03, .2, 'bandpass', 1500, fx); },
  };
  const MIN = { tiro: .035, acerto: .04, tink: .07, bloqueio: .06, disparo: .06, dash: .05, marreta: .06, quebrou: .05, soco: .05 };
  function som(q, a) { if (!C || C.state !== 'running' || !F[q]) return; const t = C.currentTime; if (ult[q] && t - ult[q] < (MIN[q] || .02)) return; ult[q] = t; F[q](t, a); }
  window.SOM = { ligar, tocar, som, volta: () => { prox = 0; }, pausa: p => C && (p ? C.suspend() : C.resume()), get mudo() { return mudo; }, mudar() { mudo = !mudo; if (C) mestre.gain.setTargetAtTime(mudo ? 0 : .8, C.currentTime, .03); return mudo; } };
})();
