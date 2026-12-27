// Conversa com o GameBanana: listar, buscar e baixar mods do The Choicer Voicer.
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
export async function listar({ categoria = DUB, busca = '', ordem = 'Generic_MostDownloaded', pagina = 1 }) {
  if (busca) {
    const r = await api(`Util/Search/Results?_sModelName=Mod&_sOrder=best_match&_idGameRow=${GAME}&_sSearchString=${encodeURIComponent(busca)}&_nPage=${pagina}`);
    // A busca traz o jogo todo; só interessam os mods que têm cenas ou falas.
    return { mods: (r._aRecords || []).filter((m) => ['Dub Mode', 'Compilation Packs'].includes(m._aRootCategory?._sName)).map(toMod), fim: r._aMetadata?._bIsComplete !== false };
  }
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
// então o jogo fala direto com os espelhos públicos do GameBanana.
const ESPELHOS = [40, 41, 54, 45, 38, 44, 52, 36, 47, 42, 20, 39, 53, 46, 31, 37];
let bom = 0;
export async function baixar(file, onProgress = () => {}, signal) {
  const nome = encodeURIComponent(file.name);
  for (let i = 0; i < ESPELHOS.length; i++) {
    const k = (bom + i) % ESPELHOS.length;
    const ctl = new AbortController(), abort = () => ctl.abort();
    signal?.addEventListener('abort', abort);
    // Só troca de espelho se ele ficar 15 s sem mandar nada.
    let timer = setTimeout(abort, 15000);
    try {
      const r = await fetch(`https://filecache${ESPELHOS[k]}.gamebanana.com/mods/${nome}`, { signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const total = Number(r.headers.get('content-length')) || file.size, partes = [];
      let got = 0, parts = [], solto = 0;
      for (const rd = r.body.getReader(); ;) {
        const { done, value } = await rd.read();
        if (done) break;
        clearTimeout(timer); timer = setTimeout(abort, 15000);
        parts.push(value); got += value.length; solto += value.length; onProgress(got / total);
        // A cada 32 MB vira Blob, que o navegador pode jogar pro disco: arquivo grande não enche a memória.
        if (solto > 32e6) { partes.push(new Blob(parts)); parts = []; solto = 0; }
      }
      if (file.size && got !== file.size) throw new Error('arquivo incompleto');
      bom = k;
      return new Blob([...partes, ...parts]);
    } catch (e) {
      if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
      console.warn('espelho', ESPELHOS[k], e.message);
      onProgress(0);
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', abort); }
  }
  throw new Error('Nenhum espelho do GameBanana respondeu');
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
