import { APARELHO } from '../celular.js';
import { baixarVideo } from '../comprimir.js';
import { h, btn, put, toast, modal, perguntar, fmtSize, icon } from '../ui.js';
import { dubs, packs } from '../banco.js';
import { sala } from '../sala.js';
import { acordar } from '../audio.js';
import { comNome, criarSala } from './inicio.js';
import { player } from '../player.js';
import { ir } from '../rotas.js';
import { editarDublagem } from './editor.js';

/** Abre de novo a cena de uma dublagem pronta. Se ainda está no navegador, nem baixa. */
async function regravar(d) {
  if (sala.ativa) return toast('Saia da sala pra regravar uma cena antiga');
  const l = await packs.list(); let item = d.item;
  if (!item) for (const m of l) { const c = m.scenes.find((x) => x.title === d.title); if (c) { item = sala.itemDe(m, c); break; } }
  const tem = item && l.some((m) => m.key === item.key); if (!item || (!tem && !item.gb)) return toast('Essa cena não está mais no seu navegador. Baixe ela de novo em Cenas.', 'erro');
  const j = modal('Regravar ' + d.title, [h('p', tem ? `A cena já está no seu ${APARELHO}, é só começar. O vídeo antigo continua guardado.` : 'A cena foi apagada do navegador, então vai baixar de novo.'), h('div.acoes',
    btn('Com a galera', { ic: 'play', kind: 'prim', onclick: () => { j.close(); comNome(async () => { await criarSala(); if (sala.ativa && sala.codigo) sala.passar(item); }); } }), btn('Sozinho', { onclick: () => { j.close(); comNome(async () => { await acordar(); sala.solo(); sala.passar(item); ir('sala'); }); } }))]);
}
export function dublagens() {
  const grade = h('div.grade');
  const listar = async () => {
    const l = await dubs.list();
    if (!l.length) return put(grade, h('div.vazio', h('p', 'Nada por aqui ainda. Cada cena que você assistir até o fim vem parar aqui, pronta pra baixar.'), btn('Escolher uma cena', { ic: 'library', kind: 'prim', onclick: () => ir('biblioteca') })));
    put(grade, l.map((d) => h('article.carta', h('button.capa', { 'aria-label': 'Assistir ' + d.title, onclick: () => { const p = player(d.blob, { auto: true, falas: d.falas, editar: () => { j.close(); editarDublagem(d, listar); } }), j = modal(d.title, p, { wide: true }); j.addEventListener('close', () => p.fechar()); } }, d.thumb && h('img', { src: d.thumb, alt: '' }), h('span.play', icon('play', 30))),
      h('div.frente', h('strong', d.title), h('span', d.elenco, h('i', new Date(d.date).toLocaleDateString('pt-BR'), ', ', fmtSize(d.blob.size))),
      h('div.acoes', btn('Editar', { ic: 'scissors', kind: 'prim mini', onclick: () => editarDublagem(d, listar) }), btn('Baixar', { ic: 'download', kind: 'mini', onclick: () => baixarVideo(d.blob, d.nome) }), btn('Regravar', { kind: 'mini', onclick: () => regravar(d) }), btn('Apagar', { kind: 'mini ghost', title: 'Apagar', onclick: async () => { if (await perguntar('Apagar essa dublagem?', d.title + ' some deste navegador e não dá pra desfazer. Se quiser guardar, baixe antes.', 'Apagar')) { await dubs.remove(d.id); listar(); } } }))))));
  };
  listar();
  return h('main.biblioteca', h('div.bib-topo', h('h1', 'Minhas dublagens')), grade);
}
