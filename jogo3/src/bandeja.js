// O canto da tela: downloads em segundo plano, progresso da turma e pedidos de cena. Aparece em qualquer tela.
import { h, btn, put, canto, trazer, toast, modal, perguntar } from './ui.js';
import { OCUPADA } from './modos.js';
import { ajustes } from './ajustes.js';
import { downloads } from './mods.js';
import { sala } from './sala.js';
import { abrirMeu } from './telas/biblioteca.js';

const caixa = h('details.bandeja', { open: true }), titulo = h('summary'), corpo = h('div'); caixa.append(titulo, corpo); let sig = '', marca = 0, barras = new Map();
// Pedido de cena abre no meio da tela do dono, em qualquer fase. Só espera se ele estiver gravando uma fala.
let pergunta = null; const vistos = new Set(), qual = (k) => k.pid + k.key + k.sceneId;
function perguntarPedido() {
  const s = sala.ativa && sala.anfitriao && sala.estado; if (pergunta && !s?.pedidos?.some((k) => qual(k) === pergunta.id)) pergunta.d.close();
  if (!s) return vistos.clear(); for (const id of vistos) if (!s.pedidos.some((k) => qual(k) === id)) vistos.delete(id);
  const k = !pergunta && s.pedidos.find((x) => !vistos.has(qual(x))); if (!k) return; if (document.querySelector('.moldura.rec, .editor.gerando')) { setTimeout(pedir, 1000); return; }
  vistos.add(qual(k)); const responder = async (sim) => { if (sim === 'agora' && !livre && !await perguntar('Trocar de cena agora?', 'O que a galera já gravou nesta cena se perde.', 'Trocar agora')) return; d.close(); sala.agir({ t: 'resposta', key: k.key, sceneId: k.sceneId, sim }); }, livre = !OCUPADA.includes(s.fase);
  const d = modal(k.de + (k.troca ? ' quer trocar a cena de agora' : ' escolheu uma cena'), h('div.pede', k.thumb && h('img', { src: k.thumb, alt: '' }), h('div', h('b', k.title), k.papeis ? h('p', `${k.papeis} ${k.papeis === 1 ? 'voz' : 'vozes'}, ${k.falas} falas`) : null, h('p.nota', 'Só baixa pra galera se você aceitar.')), h('div.acoes', (livre || k.troca) && btn(s.pack ? 'Trocar pra essa agora' : 'Dublar essa', { kind: 'prim', onclick: () => responder('agora') }), (s.pack || !livre) && btn('Deixar como próxima', { kind: livre || k.troca ? '' : 'prim', onclick: () => responder('fila') }), btn('Recusar', { kind: 'ghost', onclick: () => responder(false) }))));
  d.tabIndex = -1; d.focus(); pergunta = { d, id: qual(k) }; pedir(); d.addEventListener('close', () => { pergunta = null; pedir(); });
}
const pct = (v) => v >= 1 ? 'Pronto' : Math.round((v || 0) * 100) + '%';
const barra = (id, nome) => { const i = h('i'), t = h('small'); barras.set(id, (v) => { i.style.width = Math.max(2, Math.min(1, v || 0) * 100) + '%'; t.textContent = pct(v); }); return h('div.linha-baixa', h('span', nome), h('div.barra', i), t); };
const trocarSv = (d) => btn('Trocar servidor', { kind: 'mini', title: 'Se travou ou ficou lento, tenta outro sem perder o que já baixou', onclick: () => { d.trocar(); toast('Tentando outros servidores'); } });
function juntar() {
  const s = sala.ativa && sala.estado, l = [], vs = new Map(), on = s ? s.players.filter((p) => p.on) : [];
  if (s) {
    s.pedidos?.forEach((k, i) => { if (sala.anfitriao) pergunta?.id !== qual(k) && l.push({ id: 'p' + k.key + k.sceneId, tipo: 'pedido', k, i, livre: !OCUPADA.includes(s.fase) }); else if (k.pid === sala.pid) l.push({ id: 'm' + k.key + k.sceneId, tipo: 'meu', k }); });
    const turma = (id, nome, de, larga) => { if (!on.every((p) => de(p) >= 1)) { l.push({ id, tipo: 'turma', nome, larga: sala.anfitriao && larga, gente: on.map((p) => [p.id, p.name]) }); on.forEach((p) => vs.set(id + p.id, de(p))); } };
    if (s.pack && !document.querySelector('.espera-tela') && !(document.querySelector('.lobby') && !document.querySelector('dialog[open]'))) turma('a' + s.pack.key, s.pack.title, (p) => p.prog, s.fase === 'sala' && (() => sala.cancelarCena()));
    for (const k of s.fila.slice(0, 3)) if (k.gb) turma('f' + k.key, k.title, (p) => p.tem?.includes(k.key) ? 1 : p.vindo?.[k.key] || 0, () => { sala.agir({ t: 'tirar-fila', key: k.key, sceneId: k.sceneId }); toast('Cancelei: ' + k.title); });
  }
  for (const a of downloads.lista) if (a.avulso) { l.push({ id: 'd' + a.id, tipo: 'baixa', a }); vs.set('d' + a.id, Math.min(.99, a.v)); }
  return { l, vs };
}
function pintar() {
  marca = 0; perguntarPedido(); const { l, vs } = juntar(); for (const x of l) x.meu = x.tipo === 'baixa' ? x.a : x.tipo === 'turma' && downloads.lista.find((d) => d.key === x.id.slice(1)); const nova = JSON.stringify(l.map((x) => [x.id, x.i, x.livre, x.gente, !!x.meu, !!x.larga])); caixa.hidden = !l.length;
  if (nova !== sig) {
    sig = nova; barras = new Map(); const ped = l.filter((x) => x.tipo === 'pedido').length; if (ped) caixa.open = true;
    titulo.textContent = ped ? (ped === 1 ? '1 pedido de cena' : ped + ' pedidos de cena') : l.some((x) => x.tipo !== 'meu') ? 'Baixando' : 'Seu pedido';
    put(corpo, l.map((x) => x.tipo === 'pedido' ? h('div.item-baixa.pedido', x.k.thumb && h('img', { src: x.k.thumb, alt: '' }), h('div', h('small', x.k.de + ' quer dublar'), h('b', x.k.title), x.k.papeis ? h('small', `${x.k.papeis} vozes, ${x.k.falas} falas`) : null), h('div.acoes', x.livre && btn('Dublar agora', { kind: 'mini prim', onclick: async () => { if (sala.estado.pack && !await perguntar('Trocar pra essa cena agora?', `${x.k.title} entra no lugar da cena de agora e começa a baixar pra todo mundo.`, 'Trocar agora')) return; if (sala.ativa) sala.agir({ t: 'resposta', key: x.k.key, sceneId: x.k.sceneId, sim: 'agora' }); } }), btn('Pôr na fila', { kind: 'mini', onclick: () => sala.agir({ t: 'resposta', key: x.k.key, sceneId: x.k.sceneId, sim: 'fila' }) }), btn('Recusar', { kind: 'mini ghost', onclick: () => sala.agir({ t: 'resposta', key: x.k.key, sceneId: x.k.sceneId, sim: false }) })))
      : x.tipo === 'meu' ? h('div.item-baixa', h('small', 'Esperando o dono da sala responder'), h('b', x.k.title))
      : x.tipo === 'turma' ? h('div.item-baixa', h('b', x.nome), x.gente.map(([id, n]) => barra(x.id + id, n)), (x.meu || x.larga) && h('div.acoes', x.meu && trocarSv(x.meu), x.larga && btn('Cancelar', { kind: 'mini ghost', title: 'Para de baixar pra todo mundo', onclick: x.larga })))
      : h('div.item-baixa', h('b', x.a.nome), h('div.com-x', barra('d' + x.a.id, 'Você'), btn('', { ic: 'x', kind: 'mini ghost', title: 'Cancelar', onclick: x.a.cancelar })), trocarSv(x.a)))); trazer();
  }
  for (const [id, por] of barras) por(vs.get(id));
}
const pedir = () => { marca ||= setTimeout(pintar, 150); };
export function ligarBandeja() {
  canto().append(caixa); pedir(); downloads.addEventListener('mudou', pedir); for (const e of ['mudou', 'fim']) sala.addEventListener(e, pedir); document.addEventListener('close', pedir, true); addEventListener('tela', pedir);
  downloads.addEventListener('pronto', ({ detail: m }) => toast('Baixou: ' + m.title, '', ['Abrir', () => abrirMeu(m)]));
}
