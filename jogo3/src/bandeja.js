// O canto da tela: downloads em segundo plano, progresso da turma e pedidos de cena. Aparece em qualquer tela.
import { h, btn, put, canto, trazer, toast } from './ui.js';
import { ajustes } from './ajustes.js';
import { downloads } from './mods.js';
import { sala } from './sala.js';
import { abrirMeu } from './telas/biblioteca.js';

const caixa = h('details.bandeja', { open: true }), titulo = h('summary'), corpo = h('div'); caixa.append(titulo, corpo); let sig = '', marca = 0, barras = new Map();
const pct = (v) => v >= 1 ? 'Pronto' : Math.round((v || 0) * 100) + '%';
const barra = (id, nome) => { const i = h('i'), t = h('small'); barras.set(id, (v) => { i.style.width = Math.max(2, Math.min(1, v || 0) * 100) + '%'; t.textContent = pct(v); }); return h('div.linha-baixa', h('span', nome), h('div.barra', i), t); };
function juntar() {
  const s = sala.ativa && sala.estado, l = [], vs = new Map(), on = s ? s.players.filter((p) => p.on) : [];
  if (s) {
    s.pedidos?.forEach((k, i) => { if (sala.anfitriao) l.push({ id: 'p' + k.key + k.sceneId, tipo: 'pedido', k, i, livre: !['gravar', 'papagaio'].includes(s.fase) }); else if (k.pid === sala.pid) l.push({ id: 'm' + k.key + k.sceneId, tipo: 'meu', k }); });
    const turma = (id, nome, de) => { if (!on.every((p) => de(p) >= 1)) { l.push({ id, tipo: 'turma', nome, gente: on.map((p) => [p.id, p.name]) }); on.forEach((p) => vs.set(id + p.id, de(p))); } };
    if (s.pack && !document.querySelector('.espera-tela') && !(document.querySelector('.lobby') && !document.querySelector('dialog[open]'))) turma('a' + s.pack.key, s.pack.title, (p) => p.prog);
    for (const k of s.fila.slice(0, 3)) if (k.gb) turma('f' + k.key, k.title, (p) => p.tem?.includes(k.key) ? 1 : p.vindo?.[k.key] || 0);
  }
  for (const a of downloads.lista) if (a.avulso) { l.push({ id: 'd' + a.id, tipo: 'baixa', a }); vs.set('d' + a.id, Math.min(.99, a.v)); }
  return { l, vs };
}
function pintar() {
  marca = 0; const { l, vs } = juntar(), nova = JSON.stringify(l.map((x) => [x.id, x.i, x.livre, x.gente])); caixa.hidden = !l.length;
  if (nova !== sig) {
    sig = nova; barras = new Map(); const ped = l.filter((x) => x.tipo === 'pedido').length; if (ped) caixa.open = true;
    titulo.textContent = ped ? (ped === 1 ? '1 pedido de cena' : ped + ' pedidos de cena') : l.some((x) => x.tipo !== 'meu') ? 'Baixando' : 'Seu pedido';
    put(corpo, l.map((x) => x.tipo === 'pedido' ? h('div.item-baixa.pedido', x.k.thumb && h('img', { src: x.k.thumb, alt: '' }), h('div', h('small', x.k.de + ' quer dublar'), h('b', x.k.title), x.k.papeis ? h('small', `${x.k.papeis} vozes, ${x.k.falas} falas`) : null), h('div.acoes', x.livre && btn('Dublar agora', { kind: 'mini prim', onclick: () => sala.agir({ t: 'resposta', i: x.i, sim: 'agora' }) }), btn('Pôr na fila', { kind: 'mini', onclick: () => sala.agir({ t: 'resposta', i: x.i, sim: 'fila' }) }), btn('Recusar', { kind: 'mini ghost', onclick: () => sala.agir({ t: 'resposta', i: x.i }) })))
      : x.tipo === 'meu' ? h('div.item-baixa', h('small', 'Esperando o dono da sala responder'), h('b', x.k.title))
      : x.tipo === 'turma' ? h('div.item-baixa', h('b', x.nome), x.gente.map(([id, n]) => barra(x.id + id, n)))
      : h('div.item-baixa', h('b', x.a.nome), h('div.com-x', barra('d' + x.a.id, 'Você'), btn('', { ic: 'x', kind: 'mini ghost', title: 'Cancelar', onclick: x.a.cancelar }))))); trazer();
  }
  for (const [id, por] of barras) por(vs.get(id));
}
const pedir = () => { marca ||= setTimeout(pintar, 150); };
export function ligarBandeja() {
  canto().append(caixa); pedir(); downloads.addEventListener('mudou', pedir); for (const e of ['mudou', 'fim']) sala.addEventListener(e, pedir); document.addEventListener('close', pedir, true); addEventListener('tela', pedir);
  downloads.addEventListener('pronto', ({ detail: m }) => toast('Baixou: ' + m.title, '', ['Abrir', () => abrirMeu(m)]));
}
