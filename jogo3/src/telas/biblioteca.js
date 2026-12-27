import { h, btn, aoChegar, icon, toast, modal, put, fmtSize, plural, saveFile, perguntar, trazer } from '../ui.js';
import { CATEGORIAS, ORDENS, IDIOMAS, listar, arquivos, sortear } from '../gamebanana.js';
import { baixarMod, importarArquivo, espiar } from '../mods.js';
import { packs } from '../banco.js';
import { acordar } from '../audio.js';
import { sala } from '../sala.js';
import { ir } from '../rotas.js';
import { comNome, criarSala } from './inicio.js';

const est = { aba: 'gb', cat: CATEGORIAS[0], busca: '', idioma: '', ordem: ORDENS[0][0] };
const GRANDE = 2.5e8;
const num = (n) => n > 999 ? (n / 1000).toFixed(n > 9999 ? 0 : 1).replace('.', ',') + ' mil' : String(n);

// Com sala aberta, o catálogo abre por cima da tela atual: ninguém perde o que está gravando.
let aberta = null;
export function abrirCatalogo() {
  if (aberta) return;
  const d = aberta = h('dialog.catalogo'); d.append(btn('Voltar pra sala', { ic: 'arrow-left', kind: 'preto fecha', onclick: () => d.close() }), biblioteca());
  d.addEventListener('close', () => { d.remove(); aberta = null; }); document.body.append(d); d.showModal(); trazer();
}
export const fecharCatalogo = () => aberta?.close();

let pendente = null; // cena clicada na tela inicial
export const verMod = (m) => { pendente = m; ir('biblioteca'); };

const vozes = (c) => `${plural(c.papeis, 'voz', 'vozes')}, ${plural(c.falas, 'fala', 'falas')}${c.tipo === 'falas' ? ', sem vídeo' : ''}`;
const avisoGrande = (t) => perguntar('Essa cena é das grandes', `São ${fmtSize(t)}. Vai demorar mais, e quem estiver na sala também precisa baixar e ter esse espaço livre no PC. Dá pra ir fazendo outra coisa enquanto baixa.`, 'Baixar mesmo assim', 'Escolher outra');
// Lista de cenas de um mod. Funciona até antes de baixar: a sala baixa pra todo mundo ao mesmo tempo.
function cenas(meta, ao) {
  let escolhida = meta.scenes[0]; const s = sala.estado, livre = s && !['gravar', 'papagaio'].includes(s.fase), elenco = h('div.vozes'), direto = sala.anfitriao || s?.regras.filaLivre;
  const usar = (fn) => async () => { if (meta.previa && meta.size > GRANDE && !await avisoGrande(meta.size)) return; ao(); await fn(); };
  const contar = () => put(elenco, escolhida.elenco?.length ? escolhida.elenco.map(([n, q]) => h('span', h('b', n), ' ', plural(q, 'fala', 'falas'))) : null); contar();
  const lista = h('div.cenas', meta.scenes.map((c, i) => h('label', h('input', { type: 'radio', name: 'cena', checked: !i, onchange: () => { escolhida = c; contar(); } }), c.thumb || meta.scenes.length === 1 && meta.thumb ? h('img', { src: c.thumb || meta.thumb, alt: '', loading: 'lazy' }) : h('span.sem-capa', c.tipo === 'falas' ? 'só voz' : 'vídeo'), h('span', h('b', c.title), h('small', vozes(c))))));
  const pedir = usar(() => { sala.agir({ t: 'pedir', pack: sala.itemDe(meta, escolhida) }); toast(direto ? 'Entrou na fila' : 'Pedido enviado pro dono da sala'); });
  return h('div', lista, elenco, h('div.acoes', sala.ativa
    ? [sala.anfitriao && livre && btn('Dublar essa agora', { ic: 'play', kind: 'prim', onclick: usar(() => { sala.escolherCena(meta, escolhida); fecharCatalogo(); }) }),
      sala.anfitriao || meta.gb ? btn(direto ? 'Pôr na fila' : 'Pedir essa cena', { ic: 'plus', kind: sala.anfitriao && livre ? '' : 'prim', onclick: pedir }) : h('p.nota', 'Só dá pra pedir cena do GameBanana.')]
    : [btn('Dublar em grupo', { ic: 'play', kind: 'prim', onclick: usar(() => comNome(async () => { await criarSala(); if (sala.ativa && sala.codigo) sala.escolherCena(meta, escolhida); })) }),
      btn('Dublar sozinho', { onclick: usar(() => comNome(async () => { await acordar(); sala.solo(); sala.escolherCena(meta, escolhida); ir('sala'); })) })],
    meta.previa && btn('Só baixar', { ic: 'download', kind: 'ghost', onclick: usar(() => { baixarMod(meta.gb.mod, meta.gb.file, () => {}, { avulso: true }).catch((e) => e.name !== 'AbortError' && toast(e.message, 'erro')); toast('Baixando. Pode continuar usando o site.'); }) })));
}
export function abrirMeu(m, mudou = () => {}) {
  const d = modal(m.title, h('div.detalhe', cenas(m, () => d.close()),
    h('footer', !m.gb && btn('Salvar .zip', { ic: 'download', kind: 'mini', onclick: async () => saveFile(await packs.file(m.key), m.title + '.zip') }), m.url && h('a', { href: m.url, target: '_blank', rel: 'noopener' }, 'Página no GameBanana'), btn('Apagar do navegador', { ic: 'trash-2', kind: 'mini ghost', onclick: async () => { if (sala.estado?.pack?.key === m.key) return toast('Essa cena está em uso na sala'); await packs.remove(m.key); d.close(); toast('Cena apagada'); mudou(); } }))), { wide: true });
}

export function biblioteca() {
  const grade = h('div.grade'), pe = h('div.pe'), filtros = h('div.filtros');
  let pagina = 1, vez = 0;
  const abas = h('div.abas', { role: 'tablist' });
  const busca = h('input', { type: 'search', placeholder: 'Buscar série, filme, personagem…', 'aria-label': 'Buscar no GameBanana', value: est.busca });
  const campo = h('form.busca', { onsubmit: (e) => { e.preventDefault(); est.busca = busca.value.trim(); est.aba = 'gb'; tudo(); } }, icon('search'), busca);
  busca.addEventListener('search', () => { if (!busca.value && est.busca) { est.busca = ''; tudo(); } });
  const arq = h('input', { type: 'file', accept: '.zip,.rar,.7z', hidden: true, onchange: () => { receber(arq.files[0]); arq.value = ''; } });

  async function receber(f) {
    if (!f) return; toast('Lendo ' + f.name + '…');
    try { await acordar(); const m = await importarArquivo(f); est.aba = 'meus'; tudo(); abrirMeu(m, tudo); } catch (e) { toast(e.message, 'erro'); }
  }
  function tudo() {
    put(abas, [['gb', 'GameBanana'], ['meus', 'Baixadas']].map(([k, n]) => h('button', { role: 'tab', 'aria-selected': String(est.aba === k), onclick: () => { est.aba = k; tudo(); } }, n)));
    filtros.hidden = est.aba !== 'gb';
    put(filtros, h('div.chips', CATEGORIAS.map((c) => h('button', { 'aria-pressed': String(!est.busca && !est.idioma && est.cat === c), onclick: () => { est.cat = c; est.idioma = est.busca = busca.value = ''; tudo(); } }, c.nome))),
      h('select', { 'aria-label': 'Idioma', onchange: (e) => { est.idioma = e.target.value; tudo(); } }, IDIOMAS.map(([v, n]) => h('option', { value: v, selected: v === est.idioma }, n))),
      !est.busca && !est.idioma && h('select', { 'aria-label': 'Ordenar', onchange: (e) => { est.ordem = e.target.value; tudo(); } }, ORDENS.map(([v, n]) => h('option', { value: v, selected: v === est.ordem }, n))));
    pagina = 1; put(grade); put(pe);
    est.aba === 'gb' ? mais() : meus();
  }
  async function mais() {
    const minha = ++vez, ossos = Array.from({ length: 8 }, () => h('div.carta.osso')); grade.append(...ossos); put(pe);
    try {
      const [{ mods, fim }, tenho] = await Promise.all([listar({ categoria: est.cat.id, busca: [est.busca, est.idioma].filter(Boolean).join(' '), ordem: est.ordem, pagina }), packs.list()]);
      if (minha !== vez) return;
      const ids = new Set(tenho.map((p) => p.gb?.mod.id));
      grade.append(...mods.map((m) => carta(m, ids.has(m.id))));
      if (!grade.querySelector('.carta:not(.osso)')) put(pe, h('p', 'Nada encontrado. Tente outra palavra, em inglês costuma ter mais.'));
      else if (!fim) { pagina++; put(pe, aoChegar(btn('Carregar mais', { ic: 'plus', onclick: mais }), mais)); }
    } catch (e) { if (minha === vez) put(pe, h('p', 'O GameBanana não respondeu.'), btn('Tentar de novo', { ic: 'rotate-ccw', onclick: mais })); }
    finally { ossos.forEach((o) => o.remove()); }
  }
  const carta = (m, tem) => h('button.carta', { onclick: () => abrirMod(m) },
    h('div.capa', { class: m.adult ? 'aviso' : '' }, m.thumb && h('img', { src: m.thumb, alt: '', loading: 'lazy' }), m.adult && h('em', 'Conteúdo sensível'), tem && h('b.tem', 'Já tem')),
    h('div.frente', h('strong', m.title), h('span', m.author, h('i', num(m.views), ' views'))));
  async function meus() {
    const minha = ++vez, l = await packs.list(); if (minha !== vez) return;
    put(grade, l.map((m) => h('button.carta', { onclick: () => abrirMeu(m, tudo) }, h('div.capa', m.thumb && h('img', { src: m.thumb, alt: '' })), h('div.frente', h('strong', m.title), h('span', plural(m.scenes.length, 'cena', 'cenas'), h('i', fmtSize(m.size)))))));
    const uso = l.reduce((t, m) => t + m.size, 0);
    put(pe, l.length ? [h('p', `${plural(l.length, 'cena guardada', 'cenas guardadas')} neste navegador, ocupando ${fmtSize(uso)}.`), btn('Liberar espaço', { onclick: async () => { if (sala.ativa) return toast('Saia da sala antes, a turma pode estar usando uma cena.'); if (await perguntar('Apagar todas as cenas?', `Apaga ${plural(l.length, 'cena', 'cenas')} e libera ${fmtSize(uso)}. Suas dublagens prontas continuam em Minhas dublagens. As do GameBanana dá pra baixar de novo; as que você criou ou importou somem de vez.`, 'Apagar todas')) { for (const m of l) await packs.remove(m.key); tudo(); } } })] : h('p', 'Nenhum mod baixado ainda. Escolha um na aba GameBanana ou arraste um .zip pra cá.'));
  }

  async function surpresa(e) {
    const b = e.currentTarget; b.disabled = true;
    try { const { mod } = await sortear({ idioma: est.idioma }); await abrirMod(mod); } catch (x) { toast(x.message, 'erro'); } finally { b.disabled = false; }
  }
  async function abrirMod(m) {
    const corpo = h('div.arquivos', h('p.nota', 'Vendo quantas vozes tem…'));
    const d = modal(m.title, h('div.detalhe', h('p.autor', 'Mod de ', h('b', m.author), ' ', h('a', { href: m.url, target: '_blank', rel: 'noopener' }, 'ver no GameBanana')), corpo), { wide: true });
    const pronto = (meta) => put(corpo, meta.previa && h('p.nota', `${fmtSize(meta.size)}. Ainda não está no seu PC, baixa quando você escolher.`), cenas(meta, () => d.close()));
    try {
      const fs = await arquivos(m.id), tenho = await packs.list();
      if (!fs.length) return put(corpo, h('p.nota', 'Esse mod não tem arquivo que dê pra usar aqui.'));
      if (fs.length === 1) { const ja = tenho.find((p) => p.key === 'gb:' + fs[0].id) || await espiar(m, fs[0]).catch(() => null); if (ja) return pronto(ja); }
      put(corpo, fs.map((f) => {
        const ja = tenho.find((p) => p.key === 'gb:' + f.id), txt = h('small', fmtSize(f.size) + (f.seguro ? '' : ', o GameBanana marcou este arquivo como suspeito')); let meta = ja;
        const b = btn(ja ? 'Abrir' : 'Baixar', { ic: ja ? 'play' : 'download', kind: 'prim', onclick: async () => {
          if (meta) return pronto(meta); if (f.size > GRANDE && !await avisoGrande(f.size)) return; b.disabled = true;
          try { acordar(); const x = await baixarMod(m, f, (v) => { txt.textContent = v >= 1 ? 'Abrindo a cena…' : `Baixando ${Math.round(v * 100)}% de ${fmtSize(f.size)}. Pode fechar, continua sozinho.`; }, { avulso: true }); if (d.isConnected) pronto(x); }
          catch (e) { b.disabled = false; txt.textContent = fmtSize(f.size); if (e.name !== 'AbortError') toast(e.message + '. Dá pra baixar na página do mod e arrastar o arquivo aqui.', 'erro'); }
        } });
        b.disabled = !f.seguro && !ja; const l = h('div.arquivo', h('div', h('b', f.desc || f.name), txt), b);
        if (ja) txt.textContent = resumo(ja) + ', já baixada';
        else if (fs.length > 1) espiar(m, f).then((x) => { meta = x; txt.textContent = `${fmtSize(f.size)}, ${resumo(x)}`; put(b, h('span', 'Escolher')); }, () => {});
        return l;
      }));
    } catch { put(corpo, h('p.nota', 'Não consegui ver os arquivos desse mod agora.')); }
  }
  const resumo = (x) => x.scenes.length === 1 ? vozes(x.scenes[0]) : plural(x.scenes.length, 'cena', 'cenas');

  const tela = h('main.biblioteca',
    h('div.bib-topo', h('h1', 'Cenas'), abas, campo, btn('Cena surpresa', { kind: 'prim', onclick: surpresa }), btn('Criar cena', { ic: 'plus', onclick: () => { if (sala.ativa) return toast('Saia da sala pra criar uma cena'); ir('criar'); } }), btn('Importar', { ic: 'upload', title: 'Importar .zip, .rar ou .7z', onclick: () => arq.click() }), arq), filtros, grade, pe);
  tela.addEventListener('dragover', (e) => { e.preventDefault(); tela.classList.add('solta'); });
  tela.addEventListener('dragleave', (e) => { if (!tela.contains(e.relatedTarget)) tela.classList.remove('solta'); });
  tela.addEventListener('drop', (e) => { e.preventDefault(); tela.classList.remove('solta'); receber(e.dataTransfer.files[0]); });
  tudo();
  if (pendente) { const m = pendente; pendente = null; queueMicrotask(() => abrirMod(m)); }
  return tela;
}
