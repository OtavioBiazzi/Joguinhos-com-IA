// Pequeno kit de interface: cria elementos sem innerHTML (texto de fora nunca vira HTML).
import { ICONS } from './icons.js';
import { BOCAS, desenharBoca } from './bocas.js';

export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k instanceof Node ? k : String(k));
}
export const put = (el, ...kids) => { el.replaceChildren(); add(el, kids); return el; };

export function icon(name, size = 16) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  s.innerHTML = ICONS[name] || '';
  return s;
}

export function btn(label, { ic, kind = '', onclick, disabled, title, key } = {}) {
  return h('button.btn', { class: kind, type: 'button', onclick, disabled: !!disabled, title, 'aria-label': label ? null : title }, ICONS[ic] && icon(ic), label && h('span', label), key && h('kbd', key));
}

let toasts;
/** Chama `fn` uma vez quando o elemento chega perto da tela: a lista continua sozinha. */
export function aoChegar(el, fn) { const o = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { o.disconnect(); if (el.isConnected) fn(); } }, { rootMargin: '300px' }); o.observe(el); return el; }
// Canto da tela (avisos e downloads). É um popover pra ficar por cima até das janelas abertas.
let _canto;
export const canto = () => _canto ||= document.body.appendChild(h('div.toasts', { popover: 'manual' }, toasts = h('div.avisos', { role: 'status' })));
export function trazer() {
  // Com uma janela aberta, o navegador ignora cliques em tudo que está fora dela. Por isso o canto mora dentro da janela da frente.
  const c = canto(), casa = [...document.querySelectorAll('dialog:modal')].at(-1) || document.body;
  try { if (c.matches(':popover-open')) c.hidePopover(); if (c.parentNode !== casa) casa.append(c); c.showPopover(); } catch { /* navegador sem popover: fica no fluxo normal */ }
}
document.addEventListener('close', (e) => { if (e.target.contains?.(_canto)) trazer(); }, true); // antes de a janela sair da página
export function toast(msg, kind = '', acao) {
  canto(); const t = h('div.toast', { class: kind }, msg, acao && h('button', { onclick: () => { t.remove(); acao[1](); } }, acao[0]));
  toasts.append(t); trazer(); setTimeout(() => t.remove(), acao ? 9000 : 5000);
}

export function modal(title, body, { wide } = {}) {
  const d = h('dialog.modal', { class: wide ? 'wide' : '' },
    h('header', h('h2', title), btn('', { ic: 'x', kind: 'ghost', title: 'Fechar', onclick: () => d.close() })),
    h('div.modal-body', body));
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal(); trazer();
  return d;
}

export const COLORS = ['#ff4326', '#f2efe9', '#d8a47f', '#a9a9b2', '#ffb199', '#c9b28f', '#a34a38', '#6d7682'];
export const FACES = BOCAS.length;
// Fotos ficam fora do estado da sala para não pesar em cada atualização.
export const fotos = new Map();
export const fotoValida = (f) => typeof f === 'string' && f.length < 60000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f);
// Banner do perfil: imagem (viaja separada, como a foto) ou duas cores escolhidas. Sem nada, puxa a cor da pessoa.
export const capas = new Map();
export const MOLDURAS = [['', 'Sem'], ['lisa', 'Lisa'], ['neon', 'Neon'], ['ouro', 'Ouro'], ['arco', 'Arco-íris'], ['fita', 'Listrada']];
const cor6 = (c) => /^#[0-9a-f]{6}$/i.test(c) ? c : '';
export function fundoDaCapa(p) {
  const f = p?.capa ?? capas.get(p?.id); if (fotoValida(f)) return `url("${f}") center/cover`;
  const a = cor6(p?.capaA) || cor6(p?.color) || COLORS[0]; return `linear-gradient(120deg, ${a}, ${cor6(p?.capaB) || `color-mix(in srgb, ${a} 35%, #0c0c0e)`})`;
}
export const temCapa = (p) => !!(cor6(p?.capaA) || fotoValida(p?.capa ?? capas.get(p?.id)));
const fotoDe = (p) => { const f = p?.foto ?? fotos.get(p?.id); return fotoValida(f) ? f : ''; };
const num = (v, d) => Number.isFinite(+v) ? +v : d;
function fundoDoRosto(p) {
  const f = fotoDe(p);
  return `<rect width="100" height="100" fill="${/^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : COLORS[0]}"/>` + (f ? `<image href="${f}" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>` : '');
}
function bocaDoRosto(p, a) {
  if (!fotoDe(p)) return desenharBoca(p?.face, a);
  return p.bocaFoto === false ? '' : `<g transform="translate(${num(p.bx, 50)} ${num(p.by, 70)}) scale(${num(p.bs, .5)}) translate(-50 -52)">${desenharBoca(p?.face, a)}</g>`;
}
export const rostoSVG = (p, a) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="240" height="240">${fundoDoRosto(p)}${bocaDoRosto(p, a)}</svg>`;

export function avatar(p, size = 40, abertura = .55) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('width', size); s.setAttribute('height', size);
  const m = MOLDURAS.some(([k]) => k && k === p?.moldura) ? p.moldura : ''; s.setAttribute('class', 'avatar' + (m ? ' com-moldura m-' + m : '')); if (m) { s.style.setProperty('--m', Math.max(2, Math.round(size * .055)) + 'px'); s.style.setProperty('--c', cor6(p.color) || COLORS[0]); } s.setAttribute('aria-hidden', 'true');
  // abrir(0..1) faz a boca acompanhar a voz; a foto fica parada e só a boca é redesenhada
  s.innerHTML = fundoDoRosto(p) + '<g></g>'; const g = s.lastChild;
  let antes = -1; s.abrir = (a) => { a = Math.round(Math.max(0, Math.min(1, a || 0)) * 32) / 32; const k = [a, p?.face, p?.bx, p?.by, p?.bs, p?.bocaFoto].join(); if (k === antes) return; antes = k; g.innerHTML = bocaDoRosto(p, a); };
  s.abrir(abertura);
  return s;
}

// Título de capa: cada linha estica ou comprime (eixo de largura da fonte) até preencher a etiqueta.
const largura = new WeakMap(), obs = new ResizeObserver((l) => l.forEach(({ target: e }) => { if (largura.get(e) !== e.clientWidth) esticar(e); }));
function esticar(el) {
  const w = el.clientWidth; if (!w) return; largura.set(el, w);
  const alvo = parseFloat(getComputedStyle(el).getPropertyValue('--alt')) || 60;
  for (const l of el.children) {
    const medir = (st, fs) => { l.style.fontStretch = st + '%'; l.style.fontSize = fs + 'px'; return l.getBoundingClientRect().width / escala; };
    const escala = el.getBoundingClientRect().width / w || 1;
    const a = medir(50, alvo), b = medir(150, alvo);
    let st = 50 + (w - a) / (b - a) * 100, fs = alvo;
    st = Math.max(50, Math.min(150, st));
    fs = Math.min(alvo * 1.5, fs * w / medir(st, fs)); medir(st, fs * .995);
  }
}
document.fonts?.load('900 20px Anybody').then(() => document.querySelectorAll('.justa').forEach(esticar));
export function quebrar(txt, max = 13) {
  const ps = txt.split(/\s+/), total = txt.length, n = Math.min(4, Math.max(1, Math.round(total / max))), out = []; let at = '';
  for (const p of ps) { if (at && out.length < n - 1 && (at + ' ' + p).length > total / n + 2) { out.push(at); at = p; } else at = at ? at + ' ' + p : p; }
  out.push(at); return out;
}
export function justa(linhas) { const el = h('span.justa', linhas.map((l) => h('span', l, ' '))); obs.observe(el); return el; }

export function perguntar(titulo, texto, sim, nao = 'Cancelar') {
  return new Promise((ok) => {
    let r = false; const d = modal(titulo, [h('p', texto), h('div.acoes', btn(sim, { kind: 'prim', onclick: () => { r = true; d.close(); } }), btn(nao, { onclick: () => d.close() }))]);
    d.addEventListener('close', () => ok(r));
  });
}
export const fmtSize = (b) => b > 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' GB' : b > 1e6 ? Math.round(b / 1e6) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
export const fmtTime = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
/** Todo vídeo é gravado em tempo real: escondeu a aba, o navegador para de desenhar. */
export const avisoAba = () => h('p.aviso-aba', { role: 'note' }, h('b', 'Fique nesta aba até acabar.'), ' Trocar de aba ou minimizar a janela estraga o vídeo.');
export function saveFile(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name.replace(/[\\/:*?"<>|]+/g, ' ').trim() });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
