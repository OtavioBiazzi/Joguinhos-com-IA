// A onda da voz: marca do site. Barras vivas de ponta a ponta, que crescem perto de quem está falando.
import { h } from './ui.js';
import { leve } from './leve.js';
const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
export const ACENTO = '#ff4326';
const forma = (i) => .3 + .7 * Math.abs(Math.sin(i * .37) * Math.sin(i * .113 + 1) + .35 * Math.sin(i * 1.7));

/** `foco()` devolve { x: 0..1, nivel: 0..1 }: de onde a voz está vindo agora. */
export function ondaViva(foco) {
  const c = h('canvas.onda-viva', { 'aria-hidden': 'true' }), g = c.getContext('2d'); let x = .2, n = 0, ligou = false;
  let ult = 0; const quadro = (t) => {
    if (ligou && t - ult < (leve() ? 60 : 30)) return requestAnimationFrame(quadro); ult = t;
    if (c.isConnected) ligou = true; else if (ligou) return;
    const W = Math.round(c.clientWidth * Math.min(2, devicePixelRatio)), H = Math.round(c.clientHeight * Math.min(2, devicePixelRatio));
    if (W && H) {
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      const f = foco(), passo = 9 * W / c.clientWidth, N = Math.ceil(W / passo); x += (f.x - x) * .08; n += (f.nivel - n) * .35; g.clearRect(0, 0, W, H);
      for (let i = 0; i < N; i++) {
        const p = i / N, perto = Math.exp(-(((p - x) * 7) ** 2)), mexe = calmo ? .5 : .5 + .5 * Math.sin(t * .0021 + i * .9) * Math.sin(t * .0013 + i * .31), a = Math.max(3, H * Math.min(1, forma(i) * (.14 + .16 * mexe + perto * (.2 + .75 * n))));
        g.fillStyle = p < x ? ACENTO : '#4a4a52'; g.fillRect(i * passo, (H - a) / 2, passo * .5, a);
      }
    }
    if (!calmo || !ligou || !W) requestAnimationFrame(quadro);
  };
  requestAnimationFrame(quadro); return c;
}

/** Download em forma de onda: as barras acendem conforme o arquivo chega. */
export function carregador({ nome = '', v = 0 } = {}) {
  const c = h('canvas', { width: 480, height: 96, 'aria-hidden': 'true' }), g = c.getContext('2d'), pct = h('strong'), el = h('div.carrega', { role: 'progressbar', 'aria-label': nome, 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('div', h('b', nome), pct), c);
  const semente = [...nome].reduce((a, x) => a + x.charCodeAt(), 0);
  el.prog = (p, msg) => {
    p = Math.max(0, Math.min(1, p || 0)); g.clearRect(0, 0, 480, 96);
    for (let i = 0; i < 48; i++) { const a = 10 + 82 * Math.min(1, forma(i + semente % 90)); g.fillStyle = i / 48 < p ? ACENTO : '#3a3a41'; g.fillRect(i * 10, (96 - a) / 2, 5.5, a); }
    pct.textContent = msg ?? (p >= 1 ? 'Pronto' : Math.round(p * 100) + '%'); el.setAttribute('aria-valuenow', Math.round(p * 100)); el.classList.toggle('indo', p > 0 && p < 1);
  };
  el.prog(v); return el;
}
