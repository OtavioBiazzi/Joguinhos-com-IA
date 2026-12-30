// Modos de jogo: só as regras, sem tela e sem rede. Testado em test/modos.test.js.
export const MODOS = [
  ['normal', 'Dublagem', 'Ouça a fala original, leia a legenda e duble por cima.'],
  ['improviso', 'Improviso', 'Sem fala original e sem legenda. Veja a cena e invente o que eles dizem.'],
  ['trocado', 'Roteiro trocado', 'As legendas vêm embaralhadas. Leia a que caiu pra você.'],
  ['telefone', 'Telefone sem fio', 'Cada um imita só o que ouviu da pessoa anterior. No fim todos ouvem no que deu.'],
  ['papagaio', 'Papagaio', 'Todo mundo imita a mesma fala e ganha nota.'],
];
export const nomeModo = (k) => MODOS.find(([x]) => x === k)?.[1] || MODOS[0][1];
/** Modos que são dublagem de verdade: papéis, gravar, assistir. */
export const dubla = (k) => k !== 'telefone' && k !== 'papagaio';
/** Fases em que existem gravações que não podem se perder. */
export const COM_TAKES = ['gravar', 'assistir', 'papagaio', 'telefone'];
/** Fases em que trocar de cena joga fora o que a galera está fazendo. */
export const OCUPADA = ['gravar', 'papagaio', 'telefone'];

const textos = (lines) => new Set(lines.map((l) => l.caption?.trim()).filter(Boolean)).size;
/** Por que esse modo não dá pra jogar agora, ou vazio se dá. */
export function impede(modo, pessoas, cena) {
  if (modo === 'telefone' && pessoas < 3) return pessoas === 1 ? 'Precisa de 3 pessoas. Só tem você na sala.' : `Precisa de 3 pessoas. Tem ${pessoas} na sala.`;
  if (modo === 'trocado' && cena && textos(cena.lines) < 2) return 'Essa cena quase não tem legenda pra embaralhar.';
  return '';
}

export function misturar(l, sorte = Math.random) { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = sorte() * (i + 1) | 0; [o[i], o[j]] = [o[j], o[i]]; } return o; }

/** Roteiro trocado: { fala: de qual fala vem o texto }. Entre vários sorteios, fica o que cabe melhor no tempo de cada fala. */
export function embaralhar(lines, sorte = Math.random) {
  const ls = lines.filter((l) => l.caption?.trim()), n = ls.length; if (n < 2) return {};
  let melhor = null, menor = Infinity;
  for (let vez = 0; vez < 80; vez++) {
    const de = misturar(ls, sorte); let custo = 0;
    for (let k = 0; k < n; k++) custo += (de[k].caption.trim() === ls[k].caption.trim() ? 1000 : 0) + Math.max(0, de[k].caption.length / Math.max(.4, ls[k].dur) - 18) / 18;
    if (custo < menor) { menor = custo; melhor = de; }
  }
  return Object.fromEntries(ls.map((l, k) => [l.i, melhor[k].i]));
}
/** O que cada fala mostra neste modo. -1 esconde a legenda; null é o roteiro normal. */
export function roteiroDe(modo, lines, dublada, sorte) {
  if (modo !== 'improviso' && modo !== 'trocado') return null;
  const troca = modo === 'trocado' ? embaralhar(lines, sorte) : null;
  return Object.fromEntries(lines.filter((l) => dublada(l) && (!troca || l.i in troca)).map((l) => [l.i, troca ? troca[l.i] : -1]));
}
/** A fala de onde sai o texto, ou undefined se a legenda está escondida. */
export const falaDoTexto = (cena, l) => { const i = cena.roteiro?.[l.i]; return i == null ? l : cena.lines[i]; };

// ---------- Telefone sem fio ----------
// Uma corrente por pessoa. A cada rodada todas andam um lugar, então ninguém espera a vez.
export function montarTelefone(ids, lines, sorte = Math.random) {
  const ordem = misturar(ids, sorte), boas = lines.filter((l) => l.dur > .5 && l.dur < 7), fonte = misturar(boas.length ? boas : lines, sorte);
  return { ordem, falas: ordem.map((_, k) => fonte[k % fonte.length].i), r: 0, c: 0, etapa: 'gravar', feitos: {} };
}
/** Quem grava a corrente `c` na rodada `r`. */
export const quemGrava = (g, c, r) => g.ordem[(c + r) % g.ordem.length];
/** Em qual corrente a pessoa está na rodada `r`, ou -1 se ela só assiste. */
export const correnteDe = (g, pid, r = g.r) => { const k = g.ordem.indexOf(pid), n = g.ordem.length; return k < 0 ? -1 : ((k - r) % n + n) % n; };
/** Número da gravação, fora da faixa das falas da cena. */
export const numeroDo = (c, r) => 100000 + r * 100 + c;
export const chaveDo = (g, c, r) => quemGrava(g, c, r) + ':' + numeroDo(c, r);
/** A última gravação que existe antes da rodada `r`. Quem saiu da sala é pulado; null é a fala original. */
export function anterior(g, c, r) { for (let q = r - 1; q >= 0; q--) if (g.feitos[c + ':' + q]) return q; return null; }
/** Rodadas gravadas de uma corrente, em ordem. */
export const elosDe = (g, c) => g.ordem.map((_, r) => r).filter((r) => g.feitos[c + ':' + r]);

/** Tira o silêncio do começo e do fim, senão a corrente vai ficando cada vez mais longa. Devolve null se só tem silêncio. */
export function aparar(pcm, rate, silencio = 150) {
  let pico = 0; for (const v of pcm) pico = Math.max(pico, Math.abs(v)); if (pico < silencio) return null;
  const corte = pico * .06, folga = Math.round(rate * .12); let a = 0, b = pcm.length - 1;
  while (Math.abs(pcm[a]) < corte) a++; while (Math.abs(pcm[b]) < corte) b--;
  return pcm.slice(Math.max(0, a - folga), Math.min(pcm.length, b + folga));
}
