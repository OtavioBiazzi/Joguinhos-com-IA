// Conversa com o GameBanana: listar, buscar e baixar mods do The Choicer Voicer.
import { perguntas, palavras, ordenar, certeiros, traduzNome } from './busca.js';
const API = 'https://gamebanana.com/apiv11/';
const GAME = 20674;
export const DUB = 44064, PACOTES = 31833;
export const CATEGORIAS = [
  { id: DUB, nome: 'Tudo' }, { id: 48025, nome: 'Séries e TV' }, { id: 48023, nome: 'Filmes' },
  { id: 48430, nome: 'Memes' }, { id: 48024, nome: 'Games' }, { id: 48401, nome: 'Músicas' }, { id: 48429, nome: 'Criadores' },
  { id: 48296, nome: 'Comerciais' }, { id: PACOTES, nome: 'Pacotes' },
];
export const ORDENS = [['Generic_MostDownloaded', 'Mais baixados'], ['Generic_MostLiked', 'Mais curtidos'], ['Generic_Newest', 'Mais novos'], ['Generic_MostViewed', 'Mais vistos']];

async function api(path) {
  const r = await fetch(API + path, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('GameBanana respondeu ' + r.status);
  return r.json();
}
function toMod(m) {
  const img = m._aPreviewMedia?._aImages?.[0];
  return {
    id: m._idRow, title: m._sName, author: m._aSubmitter?._sName || '?', url: `https://gamebanana.com/mods/${m._idRow | 0}`,
    grande: (img?._wFile800 || 0) >= 800, capa: img ? `${img._sBaseUrl}/${img._sFile}` : '', thumb: img ? `${img._sBaseUrl}/${img._sFile530 || img._sFile}` : '', views: m._nViewCount || 0, likes: m._nLikeCount || 0,
    adult: m._sInitialVisibility !== 'show',
  };
}
async function perguntar(busca, pagina, soNome) {
  const r = await api(`Util/Search/Results?_sModelName=Mod&_sOrder=best_match&_idGameRow=${GAME}&_sSearchString=${encodeURIComponent(busca)}${soNome ? '&_csvFields=name' : ''}&_nPage=${pagina}`);
  // A busca traz o jogo todo; só interessam os mods que têm cenas ou falas.
  return { mods: (r._aRecords || []).filter((m) => ['Dub Mode', 'Compilation Packs'].includes(m._aRootCategory?._sName)).map(toMod), fim: r._aMetadata?._bIsComplete !== false };
}
/** Pesquisa por nome: os mais parecidos na frente. `certos`: quantos do começo são mesmo o que a pessoa pediu, ou 0 se a busca é aberta (só "shrek", por exemplo, pode ter muito mais). */
export async function pesquisar(busca, pagina = 1) {
  const ps = pagina === 1 ? perguntas(busca) : perguntas(busca).slice(0, 1), VAZIO = { mods: [], fim: true };
  // A busca geral também olha a descrição. Uma pergunta que falha não derruba as outras.
  const l = await Promise.allSettled([...ps.map((p) => perguntar(p, pagina, true)), perguntar(traduzNome(busca), pagina)]); if (l.every((x) => x.status === 'rejected')) throw l[0].reason;
  const rs = l.map((x) => x.value || VAZIO), unicos = new Map(rs.flatMap((r) => r.mods).map((m) => [m.id, m])), ordem = ordenar(busca, [...unicos.values()]);
  const certos = pagina === 1 && (rs[0].fim || palavras(busca).length > 2) ? certeiros(busca, ordem) : 0;
  return { mods: ordem.map((r) => r.x), certos, fim: rs[0].fim && rs.at(-1).fim };
}
export async function listar({ categoria = DUB, busca = '', ordem = 'Generic_MostDownloaded', pagina = 1 }) {
  if (busca) return perguntar(busca, pagina);
  const r = await api(`Mod/Index?_nPerpage=20&_nPage=${pagina}&_sSort=${ordem}&_aFilters%5BGeneric_Category%5D=${categoria}`);
  return { total: r._aMetadata?._nRecordCount, mods: (r._aRecords || []).map(toMod), fim: r._aMetadata?._bIsComplete !== false };
}
export async function arquivos(modId) {
  const r = await api(`Mod/${modId | 0}/DownloadPage`);
  return (r._aFiles || []).filter((f) => /\.(zip|rar|7z)$/i.test(f._sFile)).map((f) => ({
    id: f._idRow, name: f._sFile, size: f._nFilesize, desc: f._sDescription || '', seguro: (f._sAvResult || 'clean') === 'clean' && (f._sAnalysisResult || 'ok') === 'ok',
  }));
}

// O link normal (/dl/123) passa por um redirecionamento que o navegador bloqueia,
// então o jogo fala direto com os espelhos públicos do GameBanana. Uns são dezenas de vezes
// mais rápidos que outros, então o arquivo vem em pedaços, de vários ao mesmo tempo.
const ESPELHOS = [31, 37, 44, 45, 53, 52, 54, 38, 36, 46, 40, 39, 47, 20, 41, 42], JUNTOS = 4;
let nota = {}; try { nota = JSON.parse(localStorage.getItem('espelhos') || '{}'); } catch { /* sem histórico */ }
const anotar = (k, v) => { nota[k] = Math.round(nota[k] == null ? v : nota[k] * .6 + v * .4); try { localStorage.setItem('espelhos', JSON.stringify(nota)); } catch { /* tudo bem */ } };
// Quem nunca foi medido fica no meio, na ordem da lista.
const ordem = () => [...ESPELHOS].sort((a, b) => (nota[b] ?? 300) - (nota[a] ?? 300));
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lê [v.pos, v.fim) de um espelho. `v` pode encolher no meio do caminho, quando outro assume o final. */
async function trecho(k, nome, v, chegou, signal, cansou) {
  const ctl = new AbortController(), parar = () => ctl.abort(); v.largar = parar; signal?.addEventListener('abort', parar); let timer = setTimeout(parar, 8000);
  const t0 = performance.now(), de = v.pos; let jt = t0, jb = 0;
  try {
    const r = await fetch(`https://filecache${k}.gamebanana.com/mods/${nome}`, { headers: { Range: `bytes=${v.pos}-${v.fim - 1}` }, signal: ctl.signal });
    if (r.status !== 206) throw new Error('HTTP ' + r.status);
    for (const rd = r.body.getReader(); v.pos < v.fim;) {
      const { done, value } = await rd.read(); if (done) break;
      clearTimeout(timer); timer = setTimeout(parar, 5000);
      const b = value.subarray(0, v.fim - v.pos); v.partes.push(b); v.pos += b.length; chegou(b.length);
      // Mede só os últimos 2 segundos: quem era rápido e travou também é trocado.
      const agora = performance.now(), s = (agora - jt) / 1000; jb += b.length;
      if (s >= 2) { v.vel = jb / 1000 / s; v.medido = true; jt = agora; jb = 0; if (cansou(v)) throw new Error('lento'); } else if (!v.medido) v.vel = jb / 1000 / Math.max(.3, s);
    }
    if (v.pos < v.fim) throw new Error('cortado');
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', parar); ctl.abort(); if (!signal?.aborted) anotar(k, (v.pos - de) / Math.max(1, performance.now() - t0)); }
}
/** `controle.trocar()` larga os servidores de agora sem perder o que já chegou. */
export async function baixar(file, onProgress = () => {}, signal, controle = {}) {
  const nome = encodeURIComponent(file.name), total = file.size; if (!total) throw new Error('Arquivo vazio');
  const bloco = Math.max(1 << 20, Math.ceil(total / 200)), fila = [], voando = new Set(), prontos = [], livres = ordem(); let got = 0, falhas = 0;
  for (let a = 0; a < total; a += bloco) fila.push([a, Math.min(total, a + bloco)]);
  const chegou = (n) => { got += n; falhas = 0; onProgress(got / total); }, soma = () => [...voando].reduce((s, v) => s + (v.vel || 0), 0), visto = new Map(); let ultima = performance.now(), teto = 0, semGanho = 0;
  // Trocar de servidor: um muito pior que os outros sai na hora. Se o conjunto todo está devagar, o pior dá a vez
  // pra um que ainda não foi testado, até parar de compensar (aí o limite é a internet da pessoa).
  const cansou = (v) => {
    visto.set(v.k, v.vel); const outros = [...voando].filter((x) => x !== v && x.medido), topo = Math.max(0, ...outros.map((x) => x.vel)), agora = performance.now(); if (v.fim - v.pos < 1.5e5) return false;
    if (v.vel < topo / 4) return true;
    if (semGanho >= 12 || agora - ultima < 800 || !livres.some((k) => !visto.has(k)) || (total - got) / 1000 / Math.max(1, soma()) < 10 || outros.some((x) => x.vel < v.vel)) return false;
    const s = soma(); if (s > teto * 1.15) { teto = s; semGanho = 0; } else semGanho++; ultima = agora; return true;
  };
  const proximo = () => { const novo = semGanho < 12 ? livres.findIndex((k) => !visto.has(k)) : -1; let i = novo; if (i < 0) i = livres.reduce((m, k, n) => (visto.get(k) ?? 0) > (visto.get(livres[m]) ?? 0) ? n : m, 0); return livres.splice(i, 1)[0]; };
  controle.trocar = () => { semGanho = 0; teto = 0; falhas = 0; const usando = new Set([...voando].map((v) => v.k)); for (const k of [...visto.keys()]) if (!usando.has(k)) visto.delete(k); for (const v of voando) { visto.set(v.k, 0); v.medido = true; v.largar?.(); } };
  const trabalhar = async () => {
    let k = livres.shift();
    while (got < total) {
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      if (falhas > ESPELHOS.length * 2) throw new Error('O GameBanana não está respondendo');
      let t = fila.shift();
      if (!t) { // acabaram os pedaços: divide o maior que ainda está vindo
        const a = [...voando].sort((x, y) => (y.fim - y.pos) - (x.fim - x.pos))[0];
        if (!a || a.fim - a.pos < 2e5) { await pausa(120); continue; }
        const meio = a.pos + (a.fim - a.pos >> 1); t = [meio, a.fim]; a.fim = meio;
      }
      const v = { k, ini: t[0], pos: t[0], fim: t[1], partes: [], vel: 0 }; voando.add(v);
      try { await trecho(k, nome, v, chegou, signal, cansou); }
      catch { falhas++; if (!v.medido) visto.set(k, 0); if (v.pos < v.fim) fila.unshift([v.pos, v.fim]); livres.push(k); k = proximo(); if (!signal?.aborted) await pausa(Math.min(2000, falhas * 60)); }
      finally { voando.delete(v); if (v.partes.length) prontos.push([v.ini, new Blob(v.partes)]); } // Blob pode ir pro disco: arquivo grande não enche a memória
    }
  };
  await Promise.all(Array.from({ length: Math.min(JUNTOS, Math.ceil(total / 3e5)) }, trabalhar));
  const blob = new Blob(prontos.sort((a, b) => a[0] - b[0]).map((x) => x[1])); if (blob.size !== total) throw new Error('O arquivo veio incompleto');
  return blob;
}
/** Lê só um pedacinho do arquivo, sem baixar o resto (serve pra espiar o índice do zip).
 *  Se um espelho demora, outro entra na corrida e vale o primeiro que chegar. */
const demora = {}; let vaga = 0;
export function pedaco(file, a, b, signal) {
  const url = (k) => `https://filecache${k}.gamebanana.com/mods/${encodeURIComponent(file.name)}`, n = vaga++;
  // Entre os mais ágeis, reveza; os ainda não medidos entram no meio.
  const l = ordem().sort((x, y) => (demora[x] ?? 500) - (demora[y] ?? 500)), topo = l.splice(0, 4); for (let i = 0; i < n % 4; i++) topo.push(topo.shift()); l.unshift(...topo);
  return new Promise((ok, ruim) => {
    const ctl = new AbortController(); let i = 0, vivos = 0, timer;
    const fim = (fn, v) => { clearTimeout(timer); signal?.removeEventListener('abort', cancelar); fn(v); ctl.abort(); }, cancelar = () => fim(ruim, new DOMException('Cancelado', 'AbortError'));
    const largar = async () => {
      clearTimeout(timer); if (i >= 8) { if (!vivos) fim(ruim, new Error('Não deu pra espiar o arquivo')); return; }
      const k = l[i++], t0 = performance.now(); vivos++; timer = setTimeout(() => { demora[k] = Math.max(demora[k] ?? 0, 900); largar(); }, 600);
      try {
        const r = await fetch(url(k), { headers: { Range: `bytes=${a}-${b - 1}` }, signal: ctl.signal }); if (r.status !== 206) throw new Error('HTTP ' + r.status);
        const x = new Uint8Array(await r.arrayBuffer()); if (x.length !== b - a) throw new Error('cortado');
        const d = performance.now() - t0; demora[k] = demora[k] == null ? d : demora[k] * .6 + d * .4; fim(ok, x);
      } catch { vivos--; if (!ctl.signal.aborted) { demora[k] = 5000; largar(); } }
    };
    if (signal?.aborted) return cancelar(); signal?.addEventListener('abort', cancelar); largar();
  });
}

export const IDIOMAS = [['', 'Qualquer idioma'], ['PT-BR', 'Português'], ['LATINO', 'Espanhol latino'], ['ENG', 'Inglês'], ['RUS', 'Russo'], ['GERMAN', 'Alemão'], ['JAPANESE', 'Japonês'], ['FRENCH', 'Francês']];
// Cena surpresa: sorteia entre as mais baixadas, sem conteúdo sensível e que baixe rápido.
export async function sortear({ idioma = '' } = {}) {
  for (let i = 0; i < 4; i++) {
    const { mods } = await listar(idioma ? { busca: idioma, pagina: 1 + Math.random() * 6 | 0 } : { pagina: 1 + Math.random() * 40 | 0 });
    for (const mod of mods.filter((m) => !m.adult).sort(() => Math.random() - .5).slice(0, 4)) {
      const file = (await arquivos(mod.id)).find((f) => f.seguro && f.size < 45e6 && /\.zip$/i.test(f.name));
      if (file) return { mod, file };
    }
  }
  throw new Error('Não achei uma cena boa agora, tente de novo');
}
