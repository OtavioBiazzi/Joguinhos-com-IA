import { APARELHO } from '../celular.js';
import { h, btn, put, toast, justa, avatar } from '../ui.js';
import { ondaViva } from '../onda.js';
import { ajustes } from '../ajustes.js';
import { listar } from '../gamebanana.js';
import { verMod } from './biblioteca.js';
import { acordar } from '../audio.js';
import { sala } from '../sala.js';
import { ir } from '../rotas.js';
import { abrirConfig } from './config.js';

export function comNome(fn) {
  if (ajustes.nome) return fn();
  abrirConfig({ depois: fn });
}
const tentar = (fn, b) => async () => {
  if (b?.disabled) return; if (b) b.disabled = true;
  try { await acordar(); await fn(); } catch (e) { toast(e.message || 'Não deu certo', 'erro'); } finally { if (b) b.disabled = false; }
};
export const criarSala = (b) => comNome(tentar(async () => { await sala.criar(); ir('sala'); }, b));
export const entrarSala = (cod, b, vezes) => comNome(tentar(async () => { if (cod.trim().length !== 5) throw new Error('O código tem 5 letras'); await sala.entrar(cod, vezes); ir('sala'); }, b));

// Quem já jogou com você aparece na tela inicial, em cima da onda.
const EXTRAS = [{ color: '#f2efe9', face: 3 }, { color: '#d8a47f', face: 2 }, { color: '#a9a9b2', face: 6 }, { color: '#ffb199', face: 1 }];
function elenco() {
  const gente = [{ ...ajustes, name: ajustes.nome }, ...ajustes.turma].slice(0, 5); const n = innerWidth < 700 ? 3 : 5;
  while (gente.length < n) gente.push(EXTRAS[gente.length - 1]); return gente.slice(0, n);
}

export function inicio() {
  const cod = h('input.codigo', { maxlength: 5, placeholder: 'Código', 'aria-label': 'Código da sala', autocomplete: 'off', spellcheck: 'false' }), bEntrar = h('button.btn.grande', { type: 'submit' }, 'Entrar');
  const fundo = h('div.fundo'), credito = h('button.credito'), total = h('span', 'Ver todas'), alta = h('div.alta-lista', Array.from({ length: 5 }, () => h('div.osso')));
  const gente = elenco(), rostos = gente.map((p) => avatar(p, 112, 0)); let quem = 0, nivel = 0, alvo = 0, troca = 0;
  const palco = h('div.gente', gente.map((p, i) => h('div', rostos[i], p.name && h('span', p.name))));
  // Um fala de cada vez, e a onda vai atrás de quem está falando.
  const conversa = setInterval(() => {
    if (!palco.isConnected) return; const agora = performance.now(); if (agora > troca) { rostos[quem].abrir(0); palco.children[quem].classList.remove('fala'); quem = (quem + 1 + (Math.random() * (gente.length - 1) | 0)) % gente.length; troca = agora + 1800 + Math.random() * 1500; palco.children[quem].classList.add('fala'); }
    if (Math.abs(alvo - nivel) < .12) alvo = Math.random() < .35 ? .05 : .4 + Math.random() * .6; nivel += (alvo - nivel) * .5; rostos[quem].abrir(nivel);
  }, 70);
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { clearInterval(conversa); nivel = .5; }
  let cenas = [], qual = -1;
  const passar = () => {
    if (!cenas.length) return; const m = cenas[qual = (qual + 1) % cenas.length], im = new Image(); im.alt = '';
    im.onload = () => { if (cenas[qual] !== m) return; fundo.append(im); requestAnimationFrame(() => im.classList.add('on')); setTimeout(() => { while (fundo.children.length > 1) fundo.firstChild.remove(); }, 1300); put(credito, h('small', 'Dublar esta cena'), h('b', m.title)); credito.onclick = () => verMod(m); };
    im.src = m.capa || m.thumb;
  };
  listar({}).then(({ total: n, mods }) => {
    const boas = mods.filter((m) => !m.adult && m.thumb); cenas = boas.filter((m) => m.grande).slice(0, 9).sort(() => Math.random() - .5); if (!cenas.length) cenas = boas.slice(0, 5); passar();
    put(alta, boas.slice(0, 14).map((m) => h('button', { onclick: () => verMod(m) }, h('span.quadro', h('img', { src: m.thumb, alt: '', loading: 'lazy' })), h('strong', m.title), h('small', m.author)))); if (n) total.textContent = `Ver as ${n.toLocaleString('pt-BR')}`;
  }).catch(() => alta.parentElement?.remove());
  const giro = setInterval(passar, 9000);
  const tela = h('main.casa',
    h('section.heroi', fundo, h('div.chamada', h('h1', justa(['Quem dubla', 'quem?'])), h('p', 'Chame os amigos, escolha uma cena famosa e façam as vozes.'),
      sala.ativa ? h('div.acoes', btn('Voltar pra sala', { ic: 'arrow-left', kind: 'prim grande', onclick: () => ir('sala') })) : h('div.acoes', h('button.btn.prim.grande', { onclick: (e) => criarSala(e.currentTarget) }, 'Criar sala'), h('form', { onsubmit: (e) => { e.preventDefault(); entrarSala(cod.value, bEntrar); } }, cod, bEntrar), btn('Dublar sozinho', { kind: 'ghost grande', onclick: () => comNome(async () => { await acordar(); sala.solo(); ir('sala'); }) }))), credito),
    h('section.voz-viva', ondaViva(() => ({ x: (quem + .5) / gente.length, nivel })), palco),
    h('section.alta', h('header', h('h2', 'Em alta'), h('button', { onclick: () => ir('biblioteca') }, total)), alta),
    h('section.faixa-criar', h('div', h('h2', 'Traga a sua própria cena'), h('p', `Corte um vídeo do seu ${APARELHO} ou um desenho antigo do Internet Archive, marque quem fala e chame a galera.`)), btn('Criar cena', { kind: 'grande', onclick: () => ir('criar') })));
  tela.sair = () => { clearInterval(conversa); clearInterval(giro); };
  return tela;
}
