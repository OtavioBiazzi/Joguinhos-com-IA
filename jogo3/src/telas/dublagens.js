import { h, btn, put, saveFile, modal, fmtSize, icon } from '../ui.js';
import { dubs } from '../banco.js';
import { player } from '../player.js';
import { ir } from '../rotas.js';

export function dublagens() {
  const grade = h('div.grade');
  const listar = async () => {
    const l = await dubs.list();
    if (!l.length) return put(grade, h('div.vazio', h('p', 'Nada por aqui ainda. Cada cena que você assistir até o fim vem parar aqui, pronta pra baixar.'), btn('Escolher uma cena', { ic: 'library', kind: 'prim', onclick: () => ir('biblioteca') })));
    put(grade, l.map((d) => h('article.carta', h('button.capa', { 'aria-label': 'Assistir ' + d.title, onclick: () => { const p = player(d.blob, { auto: true }); modal(d.title, p, { wide: true }).addEventListener('close', () => p.fechar()); } }, d.thumb && h('img', { src: d.thumb, alt: '' }), h('span.play', icon('play', 30))),
      h('div.frente', h('strong', d.title), h('span', d.elenco, h('i', new Date(d.date).toLocaleDateString('pt-BR'), ', ', fmtSize(d.blob.size))),
      h('div.acoes', btn('Baixar', { ic: 'download', kind: 'prim mini', onclick: () => saveFile(d.blob, d.nome) }), btn('', { ic: 'trash-2', kind: 'mini ghost', title: 'Apagar', onclick: async () => { if (confirm('Apagar esta dublagem?')) { await dubs.remove(d.id); listar(); } } }))))));
  };
  listar();
  return h('main.biblioteca', h('div.bib-topo', h('h1', 'Minhas dublagens')), grade);
}
