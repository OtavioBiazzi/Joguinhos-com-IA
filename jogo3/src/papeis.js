/** Dá um papel pra quem ficou sem nenhum, tirando de quem tem mais falas e pelo menos dois papéis.
 *  `cast`: { personagem: [ids] }, `chars`: [{ name, falas }], `ids`: quem está na sala. Muda o `cast`. */
export function encaixar(cast, chars, ids) {
  const deles = (id) => chars.filter((c) => c.falas && cast[c.name]?.includes(id)), soma = (l) => l.reduce((n, c) => n + c.falas, 0);
  for (const id of ids) {
    if (deles(id).length) continue;
    const doador = ids.map((x) => ({ tem: deles(x), meus: deles(x).filter((c) => cast[c.name].length === 1) })).filter((x) => x.tem.length > 1 && x.meus.length).sort((a, b) => soma(b.tem) - soma(a.tem))[0]; if (!doador) return;
    // Passa o papel que deixa os dois com a quantidade de falas mais parecida.
    const total = soma(doador.tem), dif = (c) => Math.abs(total - 2 * c.falas), c = doador.meus.reduce((a, b) => dif(b) < dif(a) ? b : a); cast[c.name] = [id];
  }
}
