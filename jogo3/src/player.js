// Player do Dublaí: painel de videocassete com a onda da voz como barra de tempo.
import { celular } from './celular.js';
import { h, btn, fmtTime, icon, put } from './ui.js';
import { ajustes, salvar } from './ajustes.js';
import { ctx, picos } from './audio.js';
import { laco } from './leve.js';

export const telaCheia = (el) => document.fullscreenElement ? document.exitFullscreen() : el.requestFullscreen?.().then(() => celular && screen.orientation?.lock?.('landscape')).catch(() => {});
/** Em tela cheia os controles ficam por cima do vídeo e somem quando o mouse para. */
export function sumirParado(el) {
  let t; const mexeu = () => { el.classList.remove('parado'); clearTimeout(t); t = setTimeout(() => el.classList.add('parado'), 2400); };
  for (const e of ['pointermove', 'pointerdown', 'fullscreenchange']) el.addEventListener(e, mexeu); el.mexeu = mexeu; return el;
}
/** Volume com botão de mudo, que lembra onde estava. */
export function volume(muda) {
  let antes = ajustes.volume || .8;
  const barra = h('input', { type: 'range', min: 0, max: 1, step: .02, value: String(ajustes.volume), 'aria-label': 'Volume', oninput: () => por(+barra.value) }), b = btn('', { ic: 'som', kind: 'mini ghost', title: 'Mudo', onclick: () => por(ajustes.volume ? 0 : antes) });
  const pintar = (v) => { put(b, icon(v ? 'som' : 'mudo', 18)); b.title = v ? 'Mudo' : 'Voltar o som'; b.setAttribute('aria-label', b.title); };
  function por(v) { if (v) antes = v; salvar({ volume: v }); barra.value = v; pintar(v); muda(v); }
  pintar(ajustes.volume); return h('div.volume', b, barra);
}
const CORES = ['#ff4326', '#ffc53d', '#3ec7a2', '#5aa9ff', '#ff8fb8', '#c8e05a', '#f2efe9', '#c49bff'], N = 200;
/** Barra de onda: `ir(0..1)` ao clicar, arrastar ou usar as setas. `passou(0..1 | null)` conta onde o mouse está. */
export function onda({ ir, altura = 64, passou }) {
  const c = h('canvas.trilha', { width: 1200, height: altura * 2, tabIndex: 0, role: 'slider', 'aria-label': 'Posição', 'aria-valuemin': 0, 'aria-valuemax': 100, style: { height: altura + 'px' } }), g = c.getContext('2d'); let ps = null, pos = 0, max = 1, mouse = null, corDe = () => null;
  const pintar = () => {
    const W = c.width, H = c.height, l = W / N; g.clearRect(0, 0, W, H);
    for (let i = 0; i < N; i++) { const a = Math.max(5, ps ? ps[i] / max * H * .94 : 5), p = i / N, cor = corDe(p + .5 / N), foi = p < pos; g.globalAlpha = foi || !cor ? 1 : .42; g.fillStyle = cor || (foi ? '#ff4326' : '#4a4a52'); g.fillRect(i * l, (H - a) / 2, l * .62, a); }
    g.globalAlpha = 1; g.fillStyle = '#fff'; g.fillRect(Math.min(W - 6, pos * W), 0, 6, H); if (mouse != null) { g.fillStyle = '#ffffff80'; g.fillRect(mouse * W - 1, 0, 3, H); }
  };
  const onde = (e) => { const r = c.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  let arrasta = false; const solta = () => { arrasta = false; };
  c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); arrasta = true; ir(onde(e)); }); c.addEventListener('pointerup', solta); c.addEventListener('pointercancel', solta);
  c.addEventListener('pointermove', (e) => { const p = onde(e); if (arrasta) ir(p); if (passou) { mouse = p; passou(p); pintar(); } }); c.addEventListener('pointerleave', () => { if (passou) { mouse = null; passou(null); pintar(); } });
  c.onkeydown = (e) => { const d = { ArrowLeft: -.03, ArrowRight: .03 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); ir(Math.max(0, Math.min(1, pos + d))); } };
  c.dados = (buffer) => { ps = picos(buffer.getChannelData(0), N); max = Math.max(.02, ...ps); pintar(); };
  c.desenho = (l) => { ps = l; max = Math.max(.02, ...l); pintar(); };
  c.cores = (f) => { corDe = f; pintar(); };
  c.pos = (p) => { if (Math.abs(p - pos) < .0008) return; pos = p; c.setAttribute('aria-valuenow', Math.round(p * 100)); pintar(); };
  pintar(); return c;
}
/** `falas`: [{ de, ate, quem, texto }] pinta a onda com a cor de quem fala. `simples`: sem velocidade, e o F fica com a tela de fora. */
export function player(blob, { auto = false, comOnda = blob.size < 9e7, falas = null, editar = null, simples = false } = {}) {
  const url = URL.createObjectURL(blob), v = h('video', { src: url, playsInline: true, preload: 'auto' }), tempo = h('span.osd'), dica = h('div.dica-tempo', { hidden: true }); v.volume = ajustes.volume;
  const dur = () => Number.isFinite(v.duration) ? v.duration : el.dur || 0, ir = (t) => { v.currentTime = Math.max(0, Math.min(dur(), t)); }, pular = (s) => ir(v.currentTime + s);
  const nomes = [...new Set((falas || []).map((f) => f.quem))], cor = (n) => CORES[nomes.indexOf(n) % CORES.length], falaEm = (t) => falas?.findLast((f) => t >= f.de && t <= f.ate);
  const barra = onda({ ir: (p) => ir(p * dur()), passou: (p) => {
    dica.hidden = p == null || !dur(); if (dica.hidden) return; const t = p * dur(), f = falaEm(t);
    put(dica, h('b', fmtTime(t)), f && h('span', f.quem), f?.texto && h('small', f.texto)); const m = dica.offsetWidth / 2, W = barra.clientWidth; dica.style.left = Math.max(m, Math.min(W - m, p * W)) + 'px';
  } });
  // Clicar no nome pula pra próxima fala daquela pessoa, dando a volta no fim.
  const gente = nomes.length ? h('div.quem-fala', nomes.map((n) => h('button', { type: 'button', title: 'Próxima fala de ' + n, onclick: () => { const l = falas.filter((f) => f.quem === n), f = l.find((x) => x.de > v.currentTime + .05) || l[0]; ir(f.de); v.play().catch(() => {}); } }, h('i', { style: { background: cor(n) } }), n))) : null;
  const veloc = h('select', { 'aria-label': 'Velocidade', title: 'Velocidade', onchange: (e) => { v.playbackRate = +e.target.value; e.target.blur(); } }, [.25, .5, 1, 1.5, 2].map((x) => h('option', { value: x, selected: x === 1 }, String(x).replace('.', ',') + 'x')));
  const tocar = () => v.paused ? v.play().catch(() => {}) : v.pause(), cheia = () => telaCheia(el), bPlay = btn('', { kind: 'prim', onclick: tocar }), grande = h('span.play-grande', icon('play', 44)), quadro = h('div.moldura', v, grande);
  const abrirEdicao = editar && (() => { v.pause(); if (document.fullscreenElement) document.exitFullscreen(); editar(); });
  const teclas = h('div.teclas', btn('', { ic: 'rotate-ccw', title: 'Voltar 5 segundos (J)', onclick: () => pular(-5) }), bPlay, btn('', { ic: 'ff', title: 'Avançar 5 segundos (L)', onclick: () => pular(5) }), tempo, volume((x) => { v.volume = x; }), !simples && veloc, editar && btn('Editar', { ic: 'scissors', title: 'Cortes, volume e faixas de cada voz (E)', onclick: abrirEdicao }), btn('', { ic: 'cheia', title: 'Tela cheia (F)', onclick: cheia }));
  const el = h('div.player', quadro, h('div.tempo-onda', barra, dica, gente), teclas);
  const pintarOnda = () => { if (nomes.length && dur()) barra.cores((p) => { const f = falaEm(p * dur()); return f && cor(f.quem); }); }; v.addEventListener('loadedmetadata', pintarOnda);
  // K e espaço tocam, J e L pulam 5 s, setas pulam 1 s, vírgula e ponto andam um quadro.
  const tecla = (e) => {
    if (!el.isConnected || e.ctrlKey || e.altKey || e.metaKey || e.target.matches?.('input,select,textarea') || [...document.querySelectorAll('dialog[open]')].some((d) => !d.contains(el))) return;
    const f = { k: tocar, ' ': tocar, j: () => pular(-5), l: () => pular(5), arrowleft: () => pular(-1), arrowright: () => pular(1), ',': () => { v.pause(); pular(-1 / 30); }, '.': () => { v.pause(); pular(1 / 30); }, home: () => ir(0), f: !simples && cheia, e: abrirEdicao }[e.key.toLowerCase()];
    if (f && !(e.key === ' ' && e.target.matches?.('button,summary'))) { e.preventDefault(); el.mexeu(); f(); }
  };
  addEventListener('keydown', tecla); quadro.onclick = tocar; quadro.ondblclick = cheia;
  const estado = () => { put(bPlay, icon(v.paused ? 'play' : 'pause', 18)); bPlay.title = v.paused ? 'Tocar (K)' : 'Pausar (K)'; bPlay.setAttribute('aria-label', bPlay.title); put(grande, icon(v.ended ? 'repetir' : 'play', 44)); el.classList.toggle('tocando', !v.paused); };
  v.onplay = v.onpause = v.onended = estado; estado();
  if (comOnda) blob.arrayBuffer().then((b) => ctx().decodeAudioData(b)).then((b) => { el.dur = b.duration; barra.dados(b); pintarOnda(); }).catch(() => {});
  const passo = () => { barra.pos(dur() ? v.currentTime / dur() : 0); const x = `${fmtTime(v.currentTime)} / ${fmtTime(dur())}`; if (tempo.textContent !== x) tempo.textContent = x; }, solta = laco(30, passo);
  sumirParado(el); Object.assign(el, { video: v, fechar: () => { solta(); removeEventListener('keydown', tecla); v.pause(); v.removeAttribute('src'); URL.revokeObjectURL(url); } }); passo();
  if (auto) v.play().catch(() => {});
  return el;
}
