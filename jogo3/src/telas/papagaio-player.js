// O player do Papagaio: a onda da fala original, a linha que corre e a sua voz desenhada por cima.
import { h } from '../ui.js';
import { bufferDoTake, picos } from '../audio.js';
const N = 150, ANTES = .15, SOBRA = .5, PASSOS = ['Escuta', 'Prepara', 'Sua vez', 'Notas'];

export function player() {
  const c = h('canvas', { 'aria-hidden': 'true' }), g = c.getContext('2d'), passos = PASSOS.map((x) => h('li', x)), msg = h('p', { role: 'status' }), dura = h('span'), el = h('div.papa-player', h('div.papa-topo', h('ol', passos), dura), c, msg);
  let l = null, orig = [], maxO = 1, voz = [], t = null, rec = null;
  const lugar = (s) => (s + ANTES) / (ANTES + (l?.dur || 1) + SOBRA);
  el.fala = (x) => { l = x; orig = picos(x.buffer.getChannelData(0), N); maxO = Math.max(.05, ...orig); voz = []; dura.textContent = x.dur.toFixed(1).replace('.', ',') + ' s'; };
  el.passo = (k, texto) => { passos.forEach((p, i) => { p.className = i === k ? 'agora' : i < k ? 'foi' : ''; }); msg.textContent = texto; el.dataset.passo = k; };
  el.agulha = (s) => { t = Number.isFinite(s) ? s : null; };
  el.gravando = (m, ini) => { rec = m && { m, ini }; if (m) voz = []; };
  el.ouvinte = (d, pico) => { if (!rec) return; const s = d.t - rec.m.noMic(rec.ini), k = Math.floor(lugar(s) * N); if (s >= -ANTES && k < N) voz[k] = Math.max(voz[k] || 0, pico); };
  el.take = (x) => { voz = []; if (!x) return; const b = bufferDoTake(x), p = picos(b.getChannelData(0), N); p.forEach((v, i) => { const k = Math.floor(lugar(x.offset + i / N * b.duration) * N); if (k >= 0 && k < N) voz[k] = Math.max(voz[k] || 0, v); }); };
  el.quadro = () => {
    if (!l || el.hidden || !c.clientWidth) return; const d = Math.min(2, devicePixelRatio || 1), W = Math.round(c.clientWidth * d), H = Math.round(c.clientHeight * d); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    const a = lugar(0) * W, b = lugar(l.dur) * W, p = t === null ? null : lugar(Math.max(rec ? 0 : -ANTES, t)) * W, passo = W / N, maxV = Math.max(.12, ...Object.values(voz)), temVoz = !!rec || voz.length > 0;
    g.clearRect(0, 0, W, H); g.fillStyle = '#1c1c21'; g.fillRect(a, 0, b - a, H);
    for (let i = 0; i < N; i++) {
      const x = i * passo, o = x >= a && x < b ? orig[Math.floor((x - a) / (b - a) * N)] / maxO : 0;
      if (o) { const y = Math.max(2 * d, o * H * .88); g.fillStyle = temVoz || p === null || x > p ? '#5d5d68' : '#fff'; g.fillRect(x, (H - y) / 2, passo * .62, y); }
      if (voz[i]) { const y = Math.max(2 * d, Math.min(1, voz[i] / maxV) * H * .88); g.fillStyle = '#ff4326'; g.fillRect(x + passo * .12, (H - y) / 2, passo * .38, y); }
    }
    if (p !== null) { g.fillStyle = '#fff'; g.fillRect(Math.min(W - 3 * d, p - 1.5 * d), 0, 3 * d, H); }
  };
  return el;
}
