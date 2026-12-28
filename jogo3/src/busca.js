// Pesquisa da biblioteca. O GameBanana procura QUALQUER palavra e traz centenas de mods: aqui o jogo faz perguntas melhores e põe o nome certo na frente.
const FRACAS = new Set('a o e as os um uma de do da dos das em no na para pra com the of for to in on and an is it at by with part parte pt vs scene cena dub dublagem mode'.split(' '));
// Nome em português → como os mods costumam se chamar lá.
const NOMES = [['homem aranha', 'spider-man'], ['aranhaverso', 'spider-verse'], ['spiderman', 'spider-man'], ['spiderverse', 'spider-verse'], ['bob esponja', 'spongebob'], ['homem de ferro', 'iron man'], ['vingadores', 'avengers'], ['os simpsons', 'simpsons'], ['uma familia da pesada', 'family guy'], ['procurando nemo', 'finding nemo'], ['rei leao', 'lion king'], ['como treinar o seu dragao', 'how to train your dragon'], ['todo mundo odeia o chris', 'everybody hates chris'], ['um maluco no pedaco', 'fresh prince'], ['senhor dos aneis', 'lord of the rings'], ['guerra nas estrelas', 'star wars'], ['de volta para o futuro', 'back to the future'], ['cavaleiros do zodiaco', 'saint seiya'], ['ataque dos titas', 'attack on titan'], ['meu malvado favorito', 'despicable me'], ['era do gelo', 'ice age'], ['os incriveis', 'incredibles'], ['hora de aventura', 'adventure time'], ['apenas um show', 'regular show'], ['pica pau', 'woody woodpecker'], ['demolidor', 'daredevil'], ['coringa', 'joker']];
export const plano = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const traduzNome = (s) => { let x = ` ${plano(s)} `; for (const [de, para] of NOMES) x = x.replace(` ${de} `, ` ${para} `); return x.trim() === plano(s) ? String(s).trim() : x.trim(); };
const todas = (s) => plano(s).split(' ').filter(Boolean);
/** As palavras que dizem alguma coisa. Se só tem palavra fraca, vale todas. */
export const palavras = (s) => { const t = [...new Set(todas(s))], f = t.filter((x) => !FRACAS.has(x)); return f.length ? f : t; };
/** O que perguntar pro GameBanana, só no nome dos mods: a frase toda e cada pedaço entre traços e dois-pontos. */
export function perguntas(s) {
  const x = traduzNome(s), partes = x.split(/\s[-–—|]\s*|\s*[:|–—]\s+/).map((p) => palavras(p)).filter((p) => p.length);
  return [...new Set([palavras(x), ...partes.reverse()].map((p) => p.join(' ')))].slice(0, 4);
}
// "ATSV" vale por "Across the Spider-Verse", dos dois lados.
function siglas(frase, soltas) {
  const p = todas(frase), pegou = new Set();
  for (const g of soltas) if (/^\p{L}{3,6}$/u.test(g)) for (let i = 0; i + g.length <= p.length; i++) if ([...g].every((c, k) => p[i + k][0] === c)) { pegou.add(g); for (let k = 0; k < g.length; k++) pegou.add(p[i + k]); }
  return pegou;
}
/** Quais palavras da busca aparecem no nome. */
function tem(busca, nome) {
  const t = todas(nome), junto = t.join(''), sig = new Set([...siglas(busca, t), ...siglas(nome, todas(busca))]);
  return (w) => sig.has(w) || t.includes(w) || (/^\d+$/.test(w) ? false : w.length > 3 ? junto.includes(w) : t.some((x) => w.length > 2 && x.startsWith(w)));
}
/** Ordena do mais parecido pro menos. `nota` vai de 0 a 1, e palavra rara pesa mais que palavra que todo mod tem. */
export function ordenar(busca, itens, nomeDe = (x) => x.title) {
  const alvo = traduzNome(busca), ws = palavras(alvo), acha = itens.map((x) => tem(alvo, nomeDe(x))), peso = new Map(ws.map((w) => { const n = acha.filter((f) => f(w)).length; return [w, Math.log(1 + (itens.length + 1) / (n + 1)) * (/^\d+$/.test(w) ? .6 : 1)]; }));
  const total = [...peso.values()].reduce((a, b) => a + b, 0) || 1, inteiro = plano(alvo);
  return itens.map((x, k) => { const nome = nomeDe(x); return { x, nota: ws.reduce((s, w) => s + (acha[k](w) ? peso.get(w) : 0), 0) / total, extra: (plano(nome).includes(inteiro) ? 1 : 0) - todas(nome).length / 100 }; })
    .sort((a, b) => b.nota - a.nota || b.extra - a.extra);
}
/** Quantos do começo da lista são mesmo o que a pessoa pediu. Busca curta é aberta de propósito: aí vale quem tem todas as palavras. */
export function certeiros(busca, lista) { const n = palavras(traduzNome(busca)).length, corte = n < 3 ? .999 : Math.max(.6, (lista[0]?.nota || 0) * .85); return lista.filter((r) => r.nota >= corte).length; }
