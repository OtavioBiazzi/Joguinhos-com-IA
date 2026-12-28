// Escolha do modo de jogo: na sala e no fim de cada cena.
import { h, btn, icon, modal, toast } from '../ui.js';
import { MODOS, impede } from '../modos.js';
import { sala } from '../sala.js';
import { pedirPapagaio } from './sala.js';

/** Por que o modo escolhido não dá pra jogar agora, ou vazio. */
export const travaModo = (k = sala.estado.modo) => impede(k, sala.estado.players.filter((p) => p.on).length, sala.cena);
export const rotuloComecar = (k = sala.estado.modo) => ({ telefone: 'Começar', papagaio: 'Escolher falas' })[k] || 'Escolher papéis';
export function comecar(k = sala.estado.modo) {
  const nao = travaModo(k); if (nao) return toast(nao);
  if (k !== sala.estado.modo) sala.agir({ t: 'modo', v: k });
  if (k === 'papagaio') pedirPapagaio(); else if (k === 'telefone') sala.irTelefone(); else sala.irPapeis();
}
const ICONE = { normal: 'microfone', improviso: 'balao', trocado: 'embaralhar', telefone: 'telefone', papagaio: 'repetir' };
/** O menu de modos. Convidado só vê qual está valendo. */
export function seletorModos({ atual = sala.estado.modo, muda = (k) => sala.agir({ t: 'modo', v: k }) } = {}) {
  const dono = sala.anfitriao, l = MODOS.filter(([k]) => dono || k === atual);
  return h('div.modos', { class: dono ? '' : 'um', role: 'group', 'aria-label': 'Modo de jogo' }, l.map(([k, nome, dica]) => { const nao = travaModo(k), dentro = [icon(ICONE[k], 22), h('b', nome), h('small', nao || dica)];
    return dono ? h('button', { type: 'button', class: nao ? 'trava' : '', 'aria-pressed': String(k === atual), onclick: () => muda(k) }, dentro) : h('div', dentro); }));
}
/** Jogar a mesma cena em outro modo, sem passar pela sala. */
export function abrirModos() {
  let k = sala.estado.modo; const corpo = h('div.escolhe-modo'), d = modal('Jogar essa cena de novo', corpo, { wide: true });
  const pintar = () => corpo.replaceChildren(seletorModos({ atual: k, muda: (x) => { k = x; pintar(); } }), h('div.acoes', btn(rotuloComecar(k), { ic: 'play', kind: 'prim grande', disabled: !!travaModo(k), onclick: () => { d.close(); if (sala.ativa) comecar(k); } })));
  pintar();
}
