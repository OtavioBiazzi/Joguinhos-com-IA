// Player do Dublaí: painel de videocassete com a onda da voz como barra de tempo.
import { h, btn, fmtTime, icon, put } from './ui.js';
import { ajustes, salvar } from './ajustes.js';
import { ctx, picos } from './audio.js';

export const telaCheia = (el) => document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.().catch(() => {});
export function volume(muda) {
  return h('label.volume', { title: 'Volume' }, 'Vol', h('input', { type: 'range', min: 0, max: 1, step: .02, value: String(ajustes.volume), 'aria-label': 'Volume', oninput: (e) => { salvar({ volume: +e.target.value }); muda(+e.target.value); } }));
}
/** Barra de onda: `ir(0..1)` ao clicar, arrastar ou usar as setas. */
export function onda({ ir, altura = 64 }) {
  const c = h('canvas.trilha', { width: 1200, height: altura * 2, tabIndex: 0, role: 'slider', 'aria-label': 'Posição', 'aria-valuemin': 0, 'aria-valuemax': 100, style: { height: altura + 'px' } }), g = c.getContext('2d'); let ps = null, pos = 0, max = 1;
  const pintar = () => {
    const W = c.width, H = c.height, n = 200, l = W / n; g.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i++) { const a = Math.max(5, ps ? ps[i] / max * H * .94 : 5); g.fillStyle = i / n < pos ? '#ff4326' : '#4a4a52'; g.fillRect(i * l, (H - a) / 2, l * .62, a); }
    g.fillStyle = '#fff'; g.fillRect(Math.min(W - 6, pos * W), 0, 6, H);
  };
  const por = (e) => { const r = c.getBoundingClientRect(); ir(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); };
  c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); por(e); c.onpointermove = por; }; c.onpointerup = c.onpointercancel = () => { c.onpointermove = null; };
  c.onkeydown = (e) => { const d = { ArrowLeft: -.03, ArrowRight: .03 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); ir(Math.max(0, Math.min(1, pos + d))); } };
  c.dados = (buffer) => { ps = picos(buffer.getChannelData(0), 200); max = Math.max(.02, ...ps); pintar(); };
  c.pos = (p) => { if (Math.abs(p - pos) < .0008) return; pos = p; c.setAttribute('aria-valuenow', Math.round(p * 100)); pintar(); };
  pintar(); return c;
}
export function player(blob, { auto = false, comOnda = blob.size < 9e7 } = {}) {
  const url = URL.createObjectURL(blob), v = h('video', { src: url, playsInline: true, preload: 'auto' }), osd = h('div.osd'), tempo = h('span.osd'); v.volume = ajustes.volume;
  const dur = () => Number.isFinite(v.duration) ? v.duration : el.dur || 0, barra = onda({ ir: (p) => { v.currentTime = p * dur(); } });
  const tocar = () => v.paused ? v.play().catch(() => {}) : v.pause(), bPlay = btn('Play', { ic: 'play', kind: 'prim', onclick: tocar }), quadro = h('div.moldura', v, osd);
  const el = h('div.player', quadro, barra, h('div.teclas', btn('', { ic: 'rotate-ccw', title: 'Voltar 5 segundos', onclick: () => { v.currentTime = Math.max(0, v.currentTime - 5); } }), bPlay, btn('', { ic: 'ff', title: 'Avançar 5 segundos', onclick: () => { v.currentTime = Math.min(dur(), v.currentTime + 5); } }), tempo, volume((x) => { v.volume = x; }), btn('Tela cheia', { onclick: () => telaCheia(quadro) })));
  v.onclick = tocar; v.ondblclick = () => telaCheia(quadro);
  const estado = () => { put(bPlay, icon(v.paused ? 'play' : 'pause'), h('span', v.paused ? 'Play' : 'Pausa')); osd.textContent = v.paused ? (v.ended ? 'FIM' : 'PAUSE') : 'PLAY'; };
  v.onplay = v.onpause = v.onended = estado; estado();
  if (comOnda) blob.arrayBuffer().then((b) => ctx().decodeAudioData(b)).then((b) => { el.dur = b.duration; barra.dados(b); }).catch(() => {});
  const passo = () => { if (!el.vivo) return; barra.pos(dur() ? v.currentTime / dur() : 0); tempo.textContent = `${fmtTime(v.currentTime)} / ${fmtTime(dur())}`; requestAnimationFrame(passo); };
  Object.assign(el, { vivo: true, video: v, fechar: () => { el.vivo = false; v.pause(); v.removeAttribute('src'); URL.revokeObjectURL(url); } }); passo();
  if (auto) v.play().catch(() => {});
  return el;
}
