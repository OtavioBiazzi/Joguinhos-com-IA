// Player do Dublaí: painel de videocassete com a onda da voz como barra de tempo.
import { h, btn, fmtTime, icon, put } from './ui.js';
import { ajustes, salvar } from './ajustes.js';
import { ctx, picos } from './audio.js';

export const telaCheia = (el) => document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.().catch(() => {});
/** Em tela cheia os controles ficam por cima do vídeo e somem quando o mouse para. */
export function sumirParado(el) {
  let t; const mexeu = () => { el.classList.remove('parado'); clearTimeout(t); t = setTimeout(() => el.classList.add('parado'), 2400); };
  for (const e of ['pointermove', 'pointerdown', 'fullscreenchange']) el.addEventListener(e, mexeu); el.mexeu = mexeu; return el;
}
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
const CORES = ['#ff4326', '#ffc53d', '#3ec7a2', '#5aa9ff', '#ff8fb8', '#c8e05a', '#f2efe9', '#c49bff'];
/** Quem fala em cada pedaço, na mesma escala da barra. `falas`: [{ de, ate, quem, texto }]. Clicou, pula pra fala. */
export function mapaVozes(falas, dur, ir) {
  const nomes = [...new Set(falas.map((f) => f.quem))], cor = (n) => CORES[nomes.indexOf(n) % CORES.length];
  const el = h('div.mapa-vozes', h('div.mapa-faixa', falas.map((f) => h(ir ? 'button' : 'i', { type: ir && 'button', tabIndex: ir ? -1 : null, title: f.quem + (f.texto ? ': ' + f.texto : ''), style: { left: f.de / dur * 100 + '%', width: Math.max(.4, (f.ate - f.de) / dur * 100) + '%', background: cor(f.quem) }, onclick: ir ? () => ir(f.de) : null }))),
    h('div.mapa-nomes', nomes.map((n) => h('span', h('i', { style: { background: cor(n) } }), n)))); return el;
}
export function player(blob, { auto = false, comOnda = blob.size < 9e7, falas = null, editar = null, simples = false } = {}) {
  const url = URL.createObjectURL(blob), v = h('video', { src: url, playsInline: true, preload: 'auto' }), osd = h('div.osd'), tempo = h('span.osd'); v.volume = ajustes.volume;
  const dur = () => Number.isFinite(v.duration) ? v.duration : el.dur || 0, barra = onda({ ir: (p) => { v.currentTime = p * dur(); } });
  const pular = (s) => { v.currentTime = Math.max(0, Math.min(dur(), v.currentTime + s)); };
  const veloc = h('select', { 'aria-label': 'Velocidade', title: 'Velocidade', onchange: (e) => { v.playbackRate = +e.target.value; e.target.blur(); } }, [.25, .5, 1, 1.5, 2].map((x) => h('option', { value: x, selected: x === 1 }, String(x).replace('.', ',') + 'x')));
  const tocar = () => v.paused ? v.play().catch(() => {}) : v.pause(), bPlay = btn('Play', { ic: 'play', kind: 'prim', onclick: tocar }), quadro = h('div.moldura', v, osd);
  const el = h('div.player', quadro, barra, h('div.teclas', btn('', { ic: 'rotate-ccw', title: 'Voltar 5 segundos (J)', onclick: () => pular(-5) }), bPlay, btn('', { ic: 'ff', title: 'Avançar 5 segundos (L)', onclick: () => pular(5) }), tempo, !simples && veloc, volume((x) => { v.volume = x; }), editar && btn('Editar', { ic: 'scissors', title: 'Cortes, volume e faixas de cada voz (E)', onclick: () => { v.pause(); if (document.fullscreenElement) document.exitFullscreen(); editar(); } }), btn('Tela cheia', { key: simples ? null : 'F', onclick: () => telaCheia(simples ? quadro : el) })));
  let mapa = null; const porMapa = () => { if (!falas?.length || !dur() || mapa) return; mapa = mapaVozes(falas, dur(), (t) => { v.currentTime = t; v.play().catch(() => {}); }); barra.after(mapa); }; v.addEventListener('loadedmetadata', porMapa);
  // K e espaço tocam, J e L pulam 5 s, setas pulam 1 s, vírgula e ponto andam um quadro.
  const tecla = (e) => {
    if (!el.isConnected || e.ctrlKey || e.altKey || e.metaKey || e.target.matches?.('input,select,textarea') || [...document.querySelectorAll('dialog[open]')].some((d) => !d.contains(el))) return;
    const f = { k: tocar, ' ': tocar, j: () => pular(-5), l: () => pular(5), arrowleft: () => pular(-1), arrowright: () => pular(1), ',': () => { v.pause(); pular(-1 / 30); }, '.': () => { v.pause(); pular(1 / 30); }, home: () => pular(-1e6), f: () => telaCheia(el), e: editar && (() => { v.pause(); if (document.fullscreenElement) document.exitFullscreen(); editar(); }) }[e.key.toLowerCase()];
    if (f && !(e.key === ' ' && e.target.matches?.('button'))) { e.preventDefault(); el.mexeu(); f(); }
  };
  if (!simples) addEventListener('keydown', tecla); v.onclick = tocar; v.ondblclick = () => telaCheia(simples ? quadro : el);
  const estado = () => { put(bPlay, icon(v.paused ? 'play' : 'pause'), h('span', v.paused ? 'Play' : 'Pausa')); osd.textContent = v.paused ? (v.ended ? 'FIM' : 'PAUSE') : 'PLAY'; };
  v.onplay = v.onpause = v.onended = estado; estado();
  if (comOnda) blob.arrayBuffer().then((b) => ctx().decodeAudioData(b)).then((b) => { el.dur = b.duration; barra.dados(b); porMapa(); }).catch(() => {});
  let ult = 0; const passo = (q = 0) => { if (!el.vivo) return; if (q && q - ult < 30) { requestAnimationFrame(passo); return; } ult = q; barra.pos(dur() ? v.currentTime / dur() : 0); tempo.textContent = `${fmtTime(v.currentTime)} / ${fmtTime(dur())}`; requestAnimationFrame(passo); };
  if (!simples) sumirParado(el); Object.assign(el, { vivo: true, video: v, fechar: () => { el.vivo = false; removeEventListener('keydown', tecla); v.pause(); v.removeAttribute('src'); URL.revokeObjectURL(url); } }); passo();
  if (auto) v.play().catch(() => {});
  return el;
}
