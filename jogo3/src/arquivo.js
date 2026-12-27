// Internet Archive: desenhos e filmes antigos para recortar na ilha de edição.
export const COLECOES = [['classic_cartoons', 'Desenhos clássicos'], ['animationandcartoons', 'Mais desenhos'], ['Comedy_Films', 'Comédia'], ['SciFi_Horror', 'Terror e ficção'], ['silent_films', 'Cinema mudo'], ['classic_tv_commercials', 'Comerciais antigos']];
export async function procurar({ prateleira = 'classic_cartoons', busca = '', pagina = 1 }) {
  const limpa = busca.replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  const q = `mediatype:movies AND collection:(${limpa ? COLECOES.map((p) => p[0]).join(' OR ') : prateleira})${limpa ? ` AND title:(${limpa})` : ''}`;
  const u = new URLSearchParams({ q, rows: 20, page: pagina, output: 'json' }); ['identifier', 'title', 'year'].forEach((f) => u.append('fl[]', f)); u.append('sort[]', 'downloads desc');
  const r = await fetch('https://archive.org/advancedsearch.php?' + u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('O Internet Archive não respondeu');
  const j = await r.json(); return { itens: j.response.docs.map((d) => ({ id: d.identifier, title: String(d.title), year: d.year || '', thumb: 'https://archive.org/services/img/' + encodeURIComponent(d.identifier) })), fim: pagina * 20 >= j.response.numFound };
}
export async function abrirItem(id, andou = () => {}) {
  const r = await fetch('https://archive.org/metadata/' + encodeURIComponent(id), { signal: AbortSignal.timeout(20000) }), m = await r.json();
  const v = (m.files || []).filter((f) => /\.mp4$/i.test(f.name)).sort((a, b) => a.size - b.size)[0]; if (!v) throw new Error('Esse item não tem vídeo que o navegador abra');
  if (v.size > 6e8) throw new Error('Esse filme é grande demais pra trazer inteiro. Escolha um mais curto.');
  // Essa rota não deixa pular pro meio do vídeo, então ele vem inteiro antes do corte.
  const url = `https://archive.org/cors/${encodeURIComponent(id)}/${v.name.split('/').map(encodeURIComponent).join('/')}`, c = await fetch(url); if (!c.ok) throw new Error('O Internet Archive não entregou esse vídeo');
  const ler = c.body.getReader(), partes = []; let tem = 0; for (;;) { const { done, value } = await ler.read(); if (done) break; partes.push(value); tem += value.length; andou(Math.min(1, tem / v.size), Number(v.size)); }
  return new Blob(partes, { type: 'video/mp4' });
}
