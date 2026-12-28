import { APARELHO } from '../celular.js';
import { h, btn, aoChegar, icon, toast, modal, put, fmtSize, plural, saveFile, perguntar, trazer } from '../ui.js';
import { CATEGORIAS, ORDENS, IDIOMAS, listar, pesquisar, arquivos, sortear } from '../gamebanana.js';
import { baixarMod, importarArquivo, espiar, semEspiar } from '../mods.js';
import { vozesDe, vozesSabidas, anotarVozes } from '../vozes.js';
import { packs } from '../banco.js';
import { ordenar } from '../busca.js';
import { acordar } from '../audio.js';
import { OCUPADA } from '../modos.js';
import { sala } from '../sala.js';
import { ir } from '../rotas.js';
import { comNome, criarSala } from './inicio.js';

const est = { aba: 'gb', cat: CATEGORIAS[0], busca: '', idioma: '', ordem: ORDENS[0][0], pessoas: null };
const SEM_SALA = 'O pedido não foi: a conexão com a sala caiu. Espere voltar e peça de novo.';
// Quantas pessoas a cena pede. Com 4 ou mais na sala, liga sozinho em "4 ou mais", até alguém mexer.
const PESSOAS = [['', 'Qualquer nº de pessoas'], ['1', '1 pessoa'], ['2', '2 pessoas'], ['3', '3 pessoas'], ['4', '4 pessoas'], ['5', '5 pessoas'], ['2+', '2 ou mais'], ['3+', '3 ou mais'], ['4+', '4 ou mais'], ['5+', '5 ou mais'], ['6+', '6 ou mais'], ['8+', '8 ou mais']];
const filtroPessoas = () => est.pessoas ?? (sala.ativa && sala.estado.players.filter((p) => p.on).length >= 4 ? '4+' : ''), serve = (f, v) => f.endsWith('+') ? v >= +f.slice(0, -1) : v === +f;
const GRANDE = 2.5e8;
const num = (n) => n > 999 ? (n / 1000).toFixed(n > 9999 ? 0 : 1).replace('.', ',') + ' mil' : String(n);

// Com sala aberta, o catálogo abre por cima da tela atual: ninguém perde o que está gravando.
let aberta = null, jaVale = false;
/** `ja`: a cena clicada vira a atual. Sem isso, ela entra como a próxima. */
export function abrirCatalogo({ ja } = {}) {
  if (aberta) return; jaVale = !!ja;
  const d = aberta = h('dialog.catalogo'); d.append(jaVale && sala.estado?.pack ? h('p.trocando', sala.anfitriao ? 'Clique na cena que vai entrar no lugar de agora' : 'Escolha a cena que você quer no lugar. O dono da sala precisa aceitar', `: ${sala.estado.pack.title}`) : '', btn('Voltar pra sala', { ic: 'arrow-left', kind: 'preto fecha', onclick: () => d.close() }), biblioteca());
  d.addEventListener('close', () => { d.remove(); aberta = null; }); document.body.append(d); d.showModal(); trazer();
}
export const fecharCatalogo = () => aberta?.close();

let pendente = null; // cena clicada na tela inicial
export const verMod = (m) => { pendente = m; ir('biblioteca'); };

const vozes = (c) => !c.papeis ? 'As vozes aparecem depois de baixar' : `${plural(c.papeis, 'voz', 'vozes')}, ${plural(c.falas, 'fala', 'falas')}${c.tipo === 'falas' ? ', sem vídeo' : ''}`;
const avisoGrande = (t) => perguntar('Essa cena é das grandes', `São ${fmtSize(t)}. Vai demorar mais, e quem estiver na sala também precisa baixar e ter esse espaço livre no ${APARELHO}. Dá pra ir fazendo outra coisa enquanto baixa.`, 'Baixar mesmo assim', 'Escolher outra');
// Lista de cenas de um mod. Funciona até antes de baixar: a sala baixa pra todo mundo ao mesmo tempo.
function cenas(meta, ao) {
  let escolhida = meta.scenes[0]; const s = sala.estado, livre = s && (jaVale || !OCUPADA.includes(s.fase)), elenco = h('div.vozes'), direto = sala.anfitriao || s?.regras.filaLivre;
  const usar = (fn) => async () => { if (meta.previa && meta.size > GRANDE && !await avisoGrande(meta.size)) return; ao(); await fn(); };
  const contar = () => put(elenco, escolhida.elenco?.length ? escolhida.elenco.map(([n, q]) => h('span', h('b', n), ' ', plural(q, 'fala', 'falas'))) : null); contar();
  const lista = h('div.cenas', meta.scenes.map((c, i) => h('label', h('input', { type: 'radio', name: 'cena', checked: !i, onchange: () => { escolhida = c; contar(); } }), c.thumb || meta.scenes.length === 1 && meta.thumb ? h('img', { src: c.thumb || meta.thumb, alt: '', loading: 'lazy' }) : h('span.sem-capa', c.tipo === 'falas' ? 'só voz' : 'vídeo'), h('span', h('b', c.title), h('small', vozes(c))))));
  const trocar = jaVale && !!s?.pack && !sala.anfitriao, pedir = usar(() => { if (!sala.agir({ t: 'pedir', pack: sala.itemDe(meta, escolhida), troca: trocar })) return toast(SEM_SALA, 'erro'); toast(trocar ? 'Pedido de troca enviado pro dono da sala' : direto ? 'Entrou na fila' : 'Pedido enviado pro dono da sala'); });
  return h('div', lista, elenco, h('div.acoes', sala.ativa
    ? [sala.anfitriao && livre && btn('Dublar essa agora', { ic: 'play', kind: 'prim', onclick: usar(() => { sala.escolherCena(meta, escolhida); fecharCatalogo(); }) }),
      sala.anfitriao || meta.gb ? btn(trocar ? 'Pedir pra trocar' : direto ? 'Pôr na fila' : 'Pedir essa cena', { ic: 'plus', kind: sala.anfitriao && livre ? '' : 'prim', onclick: pedir }) : h('p.nota', 'Só dá pra pedir cena do GameBanana.')]
    : [btn('Dublar em grupo', { ic: 'play', kind: 'prim', onclick: usar(() => comNome(async () => { await criarSala(); if (sala.ativa && sala.codigo) sala.escolherCena(meta, escolhida); })) }),
      btn('Dublar sozinho', { onclick: usar(() => comNome(async () => { await acordar(); sala.solo(); sala.escolherCena(meta, escolhida); ir('sala'); })) })],
    meta.previa && !sala.ativa && btn('Só baixar', { ic: 'download', kind: 'ghost', onclick: usar(() => { baixarMod(meta.gb.mod, meta.gb.file, () => {}, { avulso: true }).catch((e) => e.name !== 'AbortError' && toast(e.message, 'erro')); toast('Baixando. Pode continuar usando o site.'); }) })));
}
export function abrirMeu(m, mudou = () => {}) {
  const d = modal(m.title, h('div.detalhe', cenas(m, () => d.close()),
    h('footer', !m.gb && btn('Salvar .zip', { ic: 'download', kind: 'mini', onclick: async () => saveFile(await packs.file(m.key), m.title + '.zip') }), m.url && h('a', { href: m.url, target: '_blank', rel: 'noopener' }, 'Página no GameBanana'), btn('Apagar do navegador', { ic: 'trash-2', kind: 'mini ghost', onclick: async () => { if (sala.estado?.pack?.key === m.key) return toast('Essa cena está em uso na sala'); await packs.remove(m.key); d.close(); toast('Cena apagada'); mudou(); } }))), { wide: true });
}

export function biblioteca() {
  const grade = h('div.grade'), pe = h('div.pe'), filtros = h('div.filtros');
  let pagina = 1, vez = 0, vistos = new Set();
  const abas = h('div.abas', { role: 'tablist' });
  const busca = h('input', { type: 'search', placeholder: 'Buscar série, filme, personagem…', 'aria-label': 'Buscar no GameBanana', value: est.busca });
  const campo = h('form.busca', { onsubmit: (e) => { e.preventDefault(); est.busca = busca.value.trim(); est.aba = 'gb'; tudo(); } }, icon('search'), busca);
  // Nome copiado em várias linhas: o campo juntaria as palavras ("Acrossthe").
  busca.addEventListener('paste', (e) => { const x = e.clipboardData?.getData('text') || ''; if (!/[\r\n]/.test(x)) return; e.preventDefault(); busca.setRangeText(x.replace(/\s+/g, ' ').trim(), busca.selectionStart, busca.selectionEnd, 'end'); });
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
      h('select', { class: filtroPessoas() ? 'ligado' : '', 'aria-label': 'Quantas pessoas na dublagem', onchange: (e) => { est.pessoas = e.target.value; tudo(); } }, PESSOAS.map(([v, n]) => h('option', { value: v, selected: v === filtroPessoas() }, n))),
      h('select', { 'aria-label': 'Idioma', onchange: (e) => { est.idioma = e.target.value; tudo(); } }, IDIOMAS.map(([v, n]) => h('option', { value: v, selected: v === est.idioma }, n))),
      !est.busca && !est.idioma && h('select', { 'aria-label': 'Ordenar', onchange: (e) => { est.ordem = e.target.value; tudo(); } }, ORDENS.map(([v, n]) => h('option', { value: v, selected: v === est.ordem }, n))));
    pagina = 1; vistos = new Set(); put(grade); put(pe);
    est.aba === 'gb' ? mais() : meus();
  }
  // Uma leva da lista, sem repetir o que já apareceu. Com nome digitado, vem do mais parecido pro menos.
  async function leva() {
    const r = est.busca && !est.idioma ? await pesquisar(est.busca, pagina) : await listar({ categoria: est.cat.id, busca: [est.busca, est.idioma].filter(Boolean).join(' '), ordem: est.ordem, pagina });
    return { ...r, certos: r.certos || 0 };
  }
  const novos = (l) => l.filter((m) => !vistos.has(m.id) && vistos.add(m.id));
  /** Cenas já baixadas que batem com a busca, também pelo título da cena, que às vezes é outro no GameBanana. */
  const baixadas = (tenho) => ordenar(est.busca, tenho.flatMap((p) => p.scenes.map((c) => ({ p, c }))), (x) => x.p.title + ' ' + x.c.title).filter((r) => r.nota >= .85).map((r) => r.x);
  async function mais() {
    const minha = ++vez, ossos = Array.from({ length: 8 }, () => h('div.carta.osso')); grade.append(...ossos); put(pe);
    if (filtroPessoas() && !(est.busca && pagina === 1)) return maisComVozes(minha, ossos);
    try {
      const [{ mods, fim, certos }, tenho] = await Promise.all([leva(), packs.list()]);
      if (minha !== vez) return;
      const ids = new Set(tenho.map((p) => p.gb?.mod.id)), por = (l) => grade.append(...novos(l).map((m) => carta(m, ids.has(m.id))));
      if (est.busca && pagina === 1) for (const { p, c } of baixadas(tenho)) { const id = p.gb?.mod.id || p.key; if (!vistos.has(id)) { vistos.add(id); grade.append(cartaMinha(p, c, mods.find((m) => m.id === id))); } }
      // Achou pelo nome: mostra só o que bate. O resto fica atrás de um botão, sem se misturar.
      if (certos || vistos.size && est.busca && pagina === 1 && !filtroPessoas()) {
        por(mods.slice(0, certos)); const resto = mods.slice(certos).filter((m) => !vistos.has(m.id)); pagina++;
        if (resto.length || !fim) put(pe, h('p', vistos.size === 1 ? 'Achei essa.' : `Achei essas ${vistos.size}.`), btn('Ver parecidas', { ic: 'plus', onclick: () => { put(pe); por(resto); if (!fim) mais(); } })); return;
      }
      if (filtroPessoas()) return await maisComVozes(minha, ossos, { mods, fim });
      por(mods);
      if (!grade.querySelector('.carta:not(.osso)')) put(pe, h('p', 'Nada encontrado. Tente outra palavra, em inglês costuma ter mais.'));
      else if (!fim) { pagina++; put(pe, aoChegar(btn('Carregar mais', { ic: 'plus', onclick: mais }), mais)); }
    } catch (e) { if (minha === vez) put(pe, h('p', 'O GameBanana não respondeu.'), btn('Tentar de novo', { ic: 'rotate-ccw', onclick: mais })); }
    finally { ossos.forEach((o) => o.remove()); }
  }
  // Filtro de vozes: passa página por página, espiando o que ainda não se sabe, até juntar uma leva.
  async function maisComVozes(minha, ossos, primeira) {
    const f = filtroPessoas(), nome = PESSOAS.find(([v]) => v === f)[1]; let achou = 0, olhei = 0, fim = false; const conta = h('p.nota'), dizer = () => { conta.textContent = `Procurando cenas pra ${nome}. Vi ${olhei}, ${achou === 1 ? 'serve 1' : `servem ${achou}`}.`; };
    try {
      const ids = new Set((await packs.list()).map((p) => p.gb?.mod.id));
      for (let n = 0; n < 6 && achou < 12 && !fim; n++) {
        const r = n || !primeira ? await leva() : primeira; if (minha !== vez) return; pagina++; fim = r.fim; const l = novos(r.mods); dizer(); put(pe, conta);
        await Promise.all(Array.from({ length: 4 }, async () => { for (let m; minha === vez && (m = l.shift());) { const v = await vozesDe(m); if (minha !== vez) return; olhei++; if (v && serve(f, v)) { achou++; ossos.shift()?.remove(); grade.insertBefore(carta(m, ids.has(m.id), v), ossos[0] || null); } dizer(); } })); if (minha !== vez) return;
      }
      if (fim) put(pe, h('p', grade.querySelector('.carta:not(.osso)') ? 'Essas são todas.' : `Nenhuma pra ${nome} por aqui.`), !grade.querySelector('.carta:not(.osso)') && btn('Ver todas', { onclick: () => { est.pessoas = ''; tudo(); } }));
      else put(pe, aoChegar(btn('Procurar mais', { ic: 'plus', onclick: mais }), mais));
    } catch { if (minha === vez) put(pe, h('p', 'O GameBanana não respondeu.'), btn('Tentar de novo', { ic: 'rotate-ccw', onclick: mais })); }
    finally { ossos.forEach((o) => o.remove()); }
  }
  // Na sala, o clique pergunta antes: confirmou, a cena vira a próxima e começa a baixar pra todo mundo.
  async function pegar(m, el) {
    if (el.classList.contains('pegando')) return; el.classList.add('pegando');
    try {
      const fs = await arquivos(m.id); if (fs.length !== 1) return await abrirMod(m);
      const meta = (await packs.get('gb:' + fs[0].id)) || semEspiar(m, fs[0]) || await espiar(m, fs[0]).catch(() => null); if (!meta || meta.scenes.length !== 1) return await abrirMod(m);
      const s = sala.estado, A = sala.anfitriao, c = meta.scenes[0];
      const gravando = OCUPADA.includes(s.fase);
      const agora = A && (jaVale || (!s.pack && !gravando)), quanto = [c.papeis && plural(c.papeis, 'voz', 'vozes'), c.falas && plural(c.falas, 'fala', 'falas'), meta.size && fmtSize(meta.size)].filter(Boolean).join(', ');
      const conf = (titulo, sim, mais = '') => perguntar(titulo, `${c.title}${quanto ? ': ' + quanto : ''}. ${meta.previa && meta.size > GRANDE ? 'É das grandes, vai demorar pra baixar. ' : ''}${mais}`, sim);
      if (agora) { if (!await conf(s.pack ? 'Trocar pra essa cena?' : 'Dublar essa cena?', s.pack ? 'Trocar agora' : 'Dublar essa', gravando ? 'O que a galera já gravou na cena de agora se perde.' : 'Começa a baixar pra todo mundo da sala.')) return; if (!sala.ativa) return; sala.escolherCena(meta, c); return fecharCatalogo(); }
      const item = sala.itemDe(meta, c); const troca = !A && jaVale && !!s.pack; const jaTa = s.fila.findIndex((k) => k.key === item.key && k.sceneId === item.sceneId); if (!troca && (jaTa === 0 || (jaTa > 0 && !A))) return toast('Essa já está na fila');
      if (!troca && jaTa < 0 && s.fila.length >= 12) return toast('A fila está cheia');
      if (!await conf(A ? 'Pôr como próxima?' : troca ? 'Pedir pra trocar a cena?' : s.regras.filaLivre ? 'Pôr na fila?' : 'Pedir essa cena?', A ? 'Pôr como próxima' : troca || !s.regras.filaLivre ? 'Pedir' : 'Pôr na fila', A || s.regras.filaLivre && !troca ? 'Já vai baixando pra todo mundo da sala.' : 'O dono da sala decide.')) return; if (!sala.ativa) return;
      if (!sala.agir({ t: 'pedir', pack: item, frente: true, troca })) return toast(SEM_SALA, 'erro'); if (troca) { toast('Pedido de troca enviado pro dono da sala'); return fecharCatalogo(); }
      A ? toast('Próxima: ' + c.title, '', ['Desfazer', () => { if (sala.ativa) sala.agir({ t: 'tirar-fila', key: item.key, sceneId: item.sceneId }); }]) : toast(s.regras.filaLivre ? 'Entrou na fila' : 'Pedido enviado pro dono da sala');
    } catch { toast('O GameBanana não respondeu. Tente de novo.', 'erro'); } finally { el.classList.remove('pegando'); }
  }
  function carta(m, tem, v) {
    const n = h('b.vz', { hidden: true }), por = (x) => { if (x) { n.hidden = false; n.textContent = plural(x, 'voz', 'vozes'); } }; v ? por(v) : vozesSabidas(m.id).then(por);
    const b = cartaDe(m, tem, n); return sala.ativa ? h('div.carta-caixa', b, btn('Detalhes', { kind: 'mini', onclick: () => abrirMod(m) })) : b;
  }
  // Já baixada: abre na hora, sem perguntar nada pro GameBanana.
  function cartaMinha(p, c, m) {
    const x = { views: 0, ...p.gb?.mod, ...m, title: c.title, thumb: c.thumb || m?.thumb || p.thumb, author: p.author }, n = h('b.vz', plural(c.papeis, 'voz', 'vozes')), b = cartaDe(x, true, n);
    if (sala.ativa && p.gb) { x.title = p.title; return h('div.carta-caixa', b, btn('Detalhes', { kind: 'mini', onclick: () => abrirMeu(p, tudo) })); }
    return h('button.carta', { onclick: () => abrirMeu(p, tudo) }, ...b.childNodes);
  }
  const cartaDe = (m, tem, n) => h('button.carta', { title: sala.ativa ? 'Clique pra pôr como próxima' : '', onclick: (e) => sala.ativa ? pegar(m, e.currentTarget) : abrirMod(m) },
    h('div.capa', { class: m.adult ? 'aviso' : '' }, m.thumb && h('img', { src: m.thumb, alt: '', loading: 'lazy' }), m.adult && h('em', 'Conteúdo sensível'), tem && h('b.tem', 'Já tem'), n),
    h('div.frente', h('strong', m.title), h('span', m.author, m.views ? h('i', num(m.views), ' views') : null)));
  async function meus() {
    const minha = ++vez, l = await packs.list(); if (minha !== vez) return;
    put(grade, l.map((m) => h('button.carta', { onclick: () => abrirMeu(m, tudo) }, h('div.capa', m.thumb && h('img', { src: m.thumb, alt: '' })), h('div.frente', h('strong', m.title), h('span', plural(m.scenes.length, 'cena', 'cenas'), h('i', fmtSize(m.size)))))));
    const uso = l.reduce((t, m) => t + m.size, 0);
    put(pe, l.length ? [h('p', `${plural(l.length, 'cena guardada', 'cenas guardadas')} neste navegador, ocupando ${fmtSize(uso)}.`), btn('Liberar espaço', { onclick: async (e) => {
      // Na sala, só ficam a cena de agora e as da fila: o resto pode ir.
      const b = e.currentTarget, usando = new Set(sala.ativa ? [sala.estado.pack?.key, ...sala.estado.fila.map((k) => k.key)] : []), vai = l.filter((m) => !usando.has(m.key)), tam = vai.reduce((t, m) => t + m.size, 0), resto = l.length - vai.length;
      if (!vai.length) return modal('Nada pra apagar agora', h('p', 'As cenas guardadas aqui são as que a sala está usando. Saia da sala pra apagar elas também.'));
      if (!await perguntar(resto ? 'Apagar as que não estão em uso?' : 'Apagar todas as cenas?', `Apaga ${plural(vai.length, 'cena', 'cenas')} e libera ${fmtSize(tam)}.${resto ? ` ${resto === 1 ? 'A que a sala está usando fica.' : `As ${resto} que a sala está usando ficam.`}` : ''} Suas dublagens prontas continuam em Minhas dublagens. As do GameBanana dá pra baixar de novo; as que você criou ou importou somem de vez.`, resto ? 'Apagar essas' : 'Apagar todas')) return;
      b.disabled = true; let n = 0, livre = 0; for (const m of vai) { b.textContent = `Apagando ${n + 1} de ${vai.length}…`; try { await packs.remove(m.key); n++; livre += m.size; } catch { /* essa ficou: a conta mostra */ } }
      tudo(); n === vai.length ? toast(`Pronto, ${fmtSize(livre)} livres`) : toast(`Apaguei ${n} de ${vai.length}. Feche as outras abas do Dublaí e tente de novo.`, 'erro');
    } })] : h('p', 'Nenhum mod baixado ainda. Escolha um na aba GameBanana ou arraste um .zip pra cá.'));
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
      if (fs.length === 1) { const ja = tenho.find((p) => p.key === 'gb:' + fs[0].id) || semEspiar(m, fs[0]) || await espiar(m, fs[0]).catch(() => null); if (ja) { if (!ja.cega) anotarVozes(m.id, ja); return pronto(ja); } }
      put(corpo, fs.map((f) => {
        const ja = tenho.find((p) => p.key === 'gb:' + f.id), txt = h('small', fmtSize(f.size) + (f.seguro ? '' : ', o GameBanana marcou este arquivo como suspeito')); let meta = ja || semEspiar(m, f);
        const pede = sala.ativa && !sala.anfitriao, b = btn(pede ? 'Pedir essa' : ja ? 'Abrir' : meta ? 'Escolher' : 'Baixar', { ic: ja || meta ? 'play' : 'download', kind: 'prim', onclick: async () => {
          if (meta) return pronto(meta); if (f.size > GRANDE && !await avisoGrande(f.size)) return; b.disabled = true;
          try { acordar(); const x = await baixarMod(m, f, (v) => { txt.textContent = v >= .9 && !/\.zip$/i.test(f.name) || v >= 1 ? 'Abrindo a cena…' : `Baixando ${Math.round(v * 100)}% de ${fmtSize(f.size)}. Pode fechar, continua sozinho.`; }, { avulso: true }); if (pede && sala.ativa && x.scenes.length === 1) { toast(...sala.agir({ t: 'pedir', pack: sala.itemDe(x, x.scenes[0]) }) ? ['Pedido enviado pro dono da sala'] : [SEM_SALA, 'erro']); d.close(); } else if (d.isConnected) pronto(x); }
          catch (e) { b.disabled = false; txt.textContent = fmtSize(f.size); if (e.name !== 'AbortError') toast(e.message + '. Dá pra baixar na página do mod e arrastar o arquivo aqui.', 'erro'); }
        } });
        b.disabled = !f.seguro && !ja; const l = h('div.arquivo', h('div', h('b', f.desc || f.name), txt), b);
        if (ja) txt.textContent = resumo(ja) + ', já baixada';
        else if (fs.length > 1 && !meta) espiar(m, f).then((x) => { meta = x; txt.textContent = `${fmtSize(f.size)}, ${resumo(x)}`; put(b, h('span', 'Escolher')); }, () => {});
        return l;
      }));
    } catch { put(corpo, h('p.nota', 'Não consegui ver os arquivos desse mod agora.')); }
  }
  const resumo = (x) => x.scenes.length === 1 ? vozes(x.scenes[0]) : plural(x.scenes.length, 'cena', 'cenas');

  const tela = h('main.biblioteca',
    h('div.bib-topo', h('h1', 'Cenas'), abas, campo, btn('Cena surpresa', { kind: 'prim', onclick: surpresa }), btn('Criar cena', { ic: 'plus', kind: 'so-pc', onclick: () => { if (sala.ativa) return toast('Saia da sala pra criar uma cena'); ir('criar'); } }), btn('Importar', { ic: 'upload', title: 'Importar .zip, .rar ou .7z', onclick: () => arq.click() }), arq), filtros, grade, pe);
  tela.addEventListener('dragover', (e) => { e.preventDefault(); tela.classList.add('solta'); });
  tela.addEventListener('dragleave', (e) => { if (!tela.contains(e.relatedTarget)) tela.classList.remove('solta'); });
  tela.addEventListener('drop', (e) => { e.preventDefault(); tela.classList.remove('solta'); receber(e.dataTransfer.files[0]); });
  tudo();
  if (pendente) { const m = pendente; pendente = null; queueMicrotask(() => abrirMod(m)); }
  return tela;
}
