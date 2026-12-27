// Som sintetizado e posicionado em 3D (use fone). O eco da caverna é um impulso gerado na hora.
(function () {
  let C, seco, molhado, ana, dados, ruido, ar, grave, vol = 1, mudo = false, coracao = 0;
  function ligar() {
    if (C) { C.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; C = new A();
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; ana = C.createAnalyser(); ana.fftSize = 1024; dados = new Float32Array(1024);
    vol = C.createGain(); vol.gain.value = mudo ? 0 : .95; comp.connect(vol); vol.connect(ana); vol.connect(C.destination);
    seco = C.createGain(); seco.connect(comp); const rev = C.createConvolver(), n = C.sampleRate * 5, b = C.createBuffer(2, n, C.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let f = 0; for (let i = 0; i < n; i++) { const t = i / C.sampleRate, k = .55 * Math.exp(-t * .55) + .02; f += (Math.random() * 2 - 1 - f) * k; d[i] = f * Math.exp(-t * 1.25) * (t < .03 ? t / .03 : 1); } for (const [q, g] of [[.09, .5], [.21, .38], [.37, .3], [.62, .2]]) d[Math.floor((q + c * .013) * C.sampleRate)] += g; }
    rev.buffer = b; molhado = C.createGain(); molhado.gain.value = .85; molhado.connect(rev); rev.connect(comp);
    ruido = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // o ar parado lá de baixo
    ar = C.createGain(); ar.gain.value = 0; ar.connect(comp); const s = C.createBufferSource(); s.buffer = ruido; s.loop = true; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 170; s.connect(f); f.connect(ar); s.start();
    grave = [41, 61.7, 41.4].map((h, i) => { const o = C.createOscillator(), g = C.createGain(); o.type = i === 1 ? 'sine' : 'triangle'; o.frequency.value = h; g.gain.value = 0; const q = C.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = 130; o.connect(q); q.connect(g); g.connect(comp); g.connect(molhado); o.start(); return { o, g }; });
  }
  function ambiente(n) { if (!C) return; const t = C.currentTime; ar.gain.setTargetAtTime(.05 + n * .02, t, 2); grave.forEach((g, i) => { g.g.gain.setTargetAtTime([.10, .03 + n * .012, .09][i], t, 3); g.o.frequency.setTargetAtTime([41, 61.7 - n * 1.7, 41.4 + n * .5][i], t, 3); }); }
  function calar(s = .05) { if (!C) return; const t = C.currentTime; ar.gain.setTargetAtTime(0, t, s); grave.forEach(g => g.g.gain.setTargetAtTime(0, t, s)); }
  function ponto(x, y, z, ganho = 1, rev = .6, alc = 5) {   // entrada com posição
    const g = C.createGain(); g.gain.value = ganho; if (x == null) { g.connect(seco); const w = C.createGain(); w.gain.value = rev; g.connect(w); w.connect(molhado); return g; }
    const p = C.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = alc; p.rolloffFactor = 1.25; if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; } else p.setPosition(x, y, z);
    g.connect(p); p.connect(seco); const w = C.createGain(); w.gain.value = rev; p.connect(w); w.connect(molhado); return g;
  }
  function ouvido(c) { if (!C) return; const L = C.listener, e = c.matrixWorld.elements, p = [e[12], e[13], e[14]], f = [-e[8], -e[9], -e[10]], u = [e[4], e[5], e[6]]; if (L.positionX) { const t = C.currentTime + .02; [['positionX', p[0]], ['positionY', p[1]], ['positionZ', p[2]], ['forwardX', f[0]], ['forwardY', f[1]], ['forwardZ', f[2]], ['upX', u[0]], ['upY', u[1]], ['upZ', u[2]]].forEach(([k, v]) => { if (isFinite(v)) L[k].linearRampToValueAtTime(v, t); }); } else { L.setPosition(...p); L.setOrientation(...f, ...u); } }
  const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  function osc(s, t, tipo, f, f2, a, d, v) { const o = C.createOscillator(), g = C.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d); env(g, t, a, v, d); o.connect(g); g.connect(s); o.start(t); o.stop(t + a + d + .05); return o; }
  function chi(s, t, tipo, f, f2, q, a, d, v) { const n = C.createBufferSource(), k = C.createBiquadFilter(), g = C.createGain(); n.buffer = ruido; n.loop = true; k.type = tipo; k.Q.value = q; k.frequency.setValueAtTime(f, t); if (f2) k.frequency.exponentialRampToValueAtTime(f2, t + a + d); env(g, t, a, v, d); n.connect(k); k.connect(g); g.connect(s); n.start(t, Math.random()); n.stop(t + a + d + .05); }
  // voz humana: serra + ruído passando por três formantes
  function garganta(s, t, f0, f1, dur, forma, v, o = {}) {
    const m = C.createGain(); env(m, t, o.a || .06, v, dur); m.connect(s); const src = C.createOscillator(); src.type = 'sawtooth'; src.frequency.setValueAtTime(f0 * .93, t); src.frequency.linearRampToValueAtTime(f0, t + .09); src.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const vib = C.createOscillator(), vg = C.createGain(); vib.frequency.value = o.vib || 5.2; vg.gain.value = f0 * (o.vibA || .012); vib.connect(vg); vg.connect(src.frequency); vib.start(t); vib.stop(t + dur + .3);
    const n = C.createBufferSource(), ng = C.createGain(); n.buffer = ruido; n.loop = true; ng.gain.value = o.ar || .06; n.connect(ng); n.start(t); n.stop(t + dur + .3);
    forma.forEach(([f, q, g]) => { const b = C.createBiquadFilter(), bg = C.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; bg.gain.value = g; src.connect(b); ng.connect(b); b.connect(bg); bg.connect(m); }); src.start(t); src.stop(t + dur + .3);
  }
  const O = [[430, 7, 3.2], [820, 8, 2], [2500, 9, .5]], A = [[760, 7, 3], [1180, 8, 2], [2700, 9, .6]], E = [[480, 7, 2.6], [1750, 9, 1.3], [2600, 9, .6]], NOTAS = [196, 233.1, 261.6, 293.7, 174.6, 220];
  function tocar(s) {
    if (!C || C.state !== 'running') return; const t = C.currentTime + .005, em = (g, r, a) => ponto(s.meu ? null : s.x, s.y, s.z, g, r, a); let p;
    switch (s.tipo) {
      case 'estalo': p = em(.9, .9); osc(p, t, 'sine', 2100, 780, .001, .035, .9); chi(p, t, 'bandpass', 2600, 1200, 3, .001, .03, .8); break;
      case 'grito': p = em(1, 1); garganta(p, t, 205, 158, 1.05, O, .85, { ar: .12 }); break;
      case 'eco': p = em(s.R > 20 ? 1.5 : 1, 1.3, 9); if (s.R > 20 || s.tumulo) garganta(p, t, 198, 146, 1.3, [[400, 8, 3], [760, 9, 1.4]], s.tumulo ? .35 : .7, { a: .12, ar: .2 }); else { osc(p, t, 'sine', 1700, 640, .002, .06, .7); osc(p, t + .13, 'sine', 1500, 600, .002, .06, .3); } break;
      case 'passo': p = em(s.corre ? .6 : .32, .35); osc(p, t, 'sine', 95, 48, .003, .09, .8); chi(p, t, 'lowpass', 1300, 300, .7, .002, .08, .5); chi(p, t + .03, 'bandpass', 3800, 0, 2, .002, .03, .08); break;
      case 'furtivo': p = em(.13, .2); chi(p, t, 'lowpass', 700, 200, .7, .02, .1, .6); break;
      case 'folego': p = em(s.perto ? .22 : .09, .15); chi(p, t, 'bandpass', 900, 1500, 1.4, .3, .35, .7); chi(p, t + (s.perto ? .65 : 1.1), 'bandpass', 1100, 520, 1.4, .15, .5, .6); break;
      case 'pedra': p = em([1.5, 1, .6][Math.min(s.q, 2)], 1, 7); osc(p, t, 'triangle', 1250 - s.q * 130, 500, .001, .05, .9); chi(p, t, 'bandpass', 2300, 900, 2, .001, .05, .9); break;
      case 'gota': p = em(.55, 1.4, 4); osc(p, t, 'sine', 1150, 2300, .002, .07, .5); break;
      case 'voz': case 'falsa': { p = em(1.5, 1.1, 10); const f = NOTAS[s.n % 6] * (s.tipo === 'falsa' ? 1.031 : 1); garganta(p, t, f, f * (s.tipo === 'falsa' ? .985 : 1), 2.3, A, .75, s.tipo === 'falsa' ? { a: .25, vib: 11.5, vibA: .045, ar: .16 } : { a: .25, vibA: .014 }); break; }
      case 'achou': { p = em(1.1, 1.4, 8); const f = NOTAS[s.n % 6]; [1, 1.5, 2].forEach((k, i) => garganta(p, t + i * .22, f * k, f * k, 3.2 - i * .3, i % 2 ? O : A, .5, { a: .4 })); break; }
      case 'poco': p = em(1.5, 1, 14); osc(p, t, 'sine', 52, 40, .5, 2.4, .9); osc(p, t, 'triangle', 104, 78, .7, 1.8, .3); chi(p, t, 'lowpass', 260, 90, 1, .6, 2, .4); break;
      case 'pisada': p = em(s.leve ? .9 : s.duplo ? 1.1 : 1.7, .7, 5); osc(p, t, 'sine', s.duplo ? 92 : 62, 30, .004, .2, 1); chi(p, t, 'lowpass', s.duplo ? 1100 : 480, 120, 1, .004, .16, .7); if (!s.duplo) chi(p, t + .12, 'bandpass', 520, 260, 5, .08, .22, .25); break;
      case 'clique': p = em(1.3, .6, 4); for (let i = 0; i < 9; i++) osc(p, t + i * .045 + i * i * .004, 'square', 900 + i * 40, 300, .001, .012, .28); break;
      case 'ronco': p = em(1.6, 1, 7); garganta(p, t, s.raiva ? 74 : 52, s.raiva ? 41 : 44, s.raiva ? 1.3 : .8, [[300, 5, 3], [640, 6, 2], [1500, 5, .8]], 1, { vib: 27, vibA: .22, ar: .5 }); if (s.raiva) for (let i = 0; i < 14; i++) osc(p, t + i * .03, 'square', 1500, 420, .001, .012, .25); break;
      case 'guincho': p = em(1.7, 1.2, 8); garganta(p, t, 480, 870, 1.2, E, .9, { a: .02, vib: 31, vibA: .12, ar: .5 }); garganta(p, t, 509, 690, 1.2, A, .7, { a: .02, vib: 23, vibA: .1 }); break;
      case 'nome': p = em(1.3, .5, 4); garganta(p, t, 150, 128, .5, E, .7, { a: .08, ar: .55 }); garganta(p, t + .42, 158, 118, .9, A, .7, { a: .06, ar: .55 }); break;
      case 'arremesso': p = ponto(null, 0, 0, .3, .1); chi(p, t, 'bandpass', 500, 1500, 1.5, .05, .1, .6); break;
      case 'pegou': p = ponto(null, 0, 0, .3, .1); osc(p, t, 'triangle', 900, 700, .001, .04, .6); break;
      case 'morreu': p = ponto(null, 0, 0, 1.2, 0); chi(p, t, 'lowpass', 5000, 90, 1, .01, .8, 1); osc(p, t, 'sawtooth', 190, 28, .01, .8, .6); garganta(p, t, 310, 90, .5, A, .8, { a: .01, vib: 30, vibA: .1 }); break;
      case 'vento': p = ponto(null, 0, 0, s.g, .4); chi(p, t, 'bandpass', 260, 1400, .7, s.d * .8, s.d * .2, 1); break;
      case 'baque': p = ponto(null, 0, 0, 1.1, 1); osc(p, t, 'sine', 80, 26, .004, .7, 1); chi(p, t, 'lowpass', 900, 80, 1, .004, .5, .8); break;
      case 'tunel': p = ponto(null, 0, 0, .35, 1.4); garganta(p, t, 98 * (s.k || 1), 92 * (s.k || 1), 2, O, .5, { a: .5 }); break;
    }
  }
  function pulso(dt, perto) { if (!C || perto > 11) return; coracao -= dt; if (coracao <= 0) { const k = 1 - perto / 11; coracao = 1.05 - k * .5; const p = ponto(null, 0, 0, .25 + k * .6, 0), t = C.currentTime; osc(p, t, 'sine', 62, 38, .008, .12, .9); osc(p, t + .16, 'sine', 54, 34, .008, .12, .6); } }
  window.AUDIO = { ligar, tocar, ouvido, ambiente, calar, pulso, pausa: p => C && (p ? C.suspend() : C.resume()), onda: () => { if (!ana) return null; ana.getFloatTimeDomainData(dados); return dados; }, mudar() { mudo = !mudo; if (C) vol.gain.setTargetAtTime(mudo ? 0 : .95, C.currentTime, .03); return mudo; } };
})();
