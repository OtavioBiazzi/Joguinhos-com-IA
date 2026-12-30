// Painel de voz: o mesmo na gravação, nos papéis e no editor. Um efeito de cada grupo, e eles se somam.
import { h, btn } from '../ui.js';
import { AJUSTE, GRUPOS, limparAjuste, limparFx, temFx } from '../audio.js';

let finoAberto = false;
/** `semVoz`: pra música e som de fundo, sem os efeitos que só fazem sentido em fala. `mudou({ fx, aj })` a cada escolha. `alem`: o que mais vai no rodapé (onde vale, manter). */
export function painelVoz({ valor, mudou, volume = true, alem = null, semVoz = false }) {
  let v = { fx: limparFx(valor?.fx), aj: limparAjuste(valor?.aj) };
  const mandar = () => { pintar(); mudou(v); };
  const chips = GRUPOS.flatMap(([, l], g) => l.map(([k, nome]) => ({ k, g, el: h('button', { type: 'button', onclick: () => {
    const outros = GRUPOS[g][1].map(([x]) => x), resto = v.fx.split('+').filter((x) => x && !outros.includes(x)); v = { ...v, fx: limparFx([...resto, temFx(v.fx, k) ? '' : k].join('+')) }; mandar();
  } }, nome) })));
  const faixas = AJUSTE.filter(([k]) => (volume || k !== 'ganho') && !(semVoz && k === 'tom')).map(([k, nome, min, max, un]) => {
    const o = h('output'), r = h('input', { type: 'range', min, max, step: 1, 'aria-label': nome, oninput: () => mostra(), onpointerup: () => setTimeout(() => r.blur()), onchange: () => { v = { ...v, aj: limparAjuste({ ...v.aj, [k]: +r.value }) }; mandar(); } }), mostra = () => { o.textContent = (+r.value > 0 && min < 0 ? '+' : '') + r.value + (un ? ' ' + un : ''); };
    return { por: () => { r.value = String(v.aj?.[k] || 0); mostra(); }, el: h('label', h('span', nome), o, r) };
  });
  const zerar = btn(semVoz ? 'Som normal' : 'Voz normal', { kind: 'mini', title: 'Tira todos os efeitos e ajustes', onclick: () => { v = { fx: '', aj: volume || !v.aj?.ganho ? null : { ganho: v.aj.ganho } }; mandar(); } });
  const fino = h('details.fino', { open: finoAberto, ontoggle: (e) => { finoAberto = e.target.open; } }, h('summary', 'Ajuste fino'), faixas.map((f) => f.el));
  const el = h('div.painel-voz', GRUPOS.map(([nome], g) => !(semVoz && !g) && h('div.grupo-voz', h('h3', nome), h('div.chips', chips.filter((c) => c.g === g).map((c) => c.el)))), fino, zerar, alem);
  function pintar() { for (const c of chips) c.el.setAttribute('aria-pressed', String(temFx(v.fx, c.k))); for (const f of faixas) f.por(); zerar.disabled = !v.fx && !v.aj; fino.classList.toggle('mexido', !!v.aj); }
  el.por = (x) => { v = { fx: limparFx(x?.fx), aj: limparAjuste(x?.aj) }; pintar(); }; pintar(); return el;
}
/** Botões de escolher um: [[valor, nome]]. */
export function escolha(nome, ops, atual, ao) {
  const bs = ops.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === atual), onclick: () => { for (const [n, b] of bs.entries()) b.setAttribute('aria-pressed', String(ops[n][0] === k)); ao(k); } }, t));
  return h('div.grupo-voz', h('h3', nome), h('div.chips', bs));
}
