import { celular } from '../celular.js';
import { h, btn, icon, avatar, toast, put, fmtTime, perguntar } from '../ui.js';
import { VERSAO, ajustes, salvar, contar, vozDe, guardarVozDe } from '../ajustes.js';
import { mic, Mistura, acordar, bufferDoTake, picosDe, limparAjuste, limparFx, dizerVoz, permissaoMic } from '../audio.js';
import { Palco } from '../palco.js';
import { sala } from '../sala.js';
import { legendaDe, traduzirCena, temTradutor } from '../traduzir.js';
import { rostoDe } from './perfil.js';
import { painelVoz, escolha } from './voz.js';
import { laco, leve } from '../leve.js';
import { nomeModo } from '../modos.js';
import { ligarMic } from './microfone.js';
import { abrirConfig } from './config.js';
import { filaDeCenas, lembreteDiscord, botaoLado, quemCaiu } from './sala.js';

const ANTES = 1.6, FOLGA = .25, SOBRA = .55, N = 220;

/** O take que vale e o anterior de cada fala, pra voltar atrás se regravou sem querer: { l: [{pcm, offset}], n: qual está valendo }.
 *  Mora fora da tela pra continuar valendo quando a pessoa sai e volta pra regravar. */
const historia = new Map();
const igual = (a, b) => { if (a === b) return true; if (a.byteLength !== b.byteLength) return false; const x = new Int16Array(a), y = new Int16Array(b); return x.every((v, k) => v === y[k]); };
function anotar(i, { pcm, offset, de, cru }) { const x = historia.get(i), l = [...(x ? [x.l[x.n]] : []), { pcm, offset, cru, ...(de && { de }) }]; historia.set(i, { l, n: l.length - 1 }); }

/** `volta`: regravação avulsa, por cima da tela de assistir. Só mexe nas falas de quem abriu. */
export function telaGravar({ volta } = {}) {
  sala.cena.roteiro = sala.estado.roteiro; const cena = sala.cena, inventa = !!volta && cena.lines.some((l) => cena.roteiro?.[l.i] === -1) || !volta && sala.estado.modo === 'improviso', modoDaSala = sala.estado.modo, usados = new Map(), limite = sala.estado.regras.takes, linhas = sala.linhasDe(sala.pid), meus = new Map(), fx = {}, ajs = {};
  const tela = h('main.gravar'), palco = new Palco();
  let i = 0, modo = '', mist = null, raf, vivo = [], ultimo = 0, enviado = false, contei = false, partes = [], morto = false, vez = 0;
  const turma = h('aside.turma'), quem = h('span.quem'), contador = h('span'), fala = h('p.fala'), onda = h('canvas.onda', { width: 880, height: 120, title: 'Clique pra ouvir daqui', onclick: (e) => { const l = linhas[i]; ouvir(meus.has(l.i) ? 'meu' : guia, Math.max(.01, Math.min(l.dur, e.offsetX / onda.clientWidth * (ANTES + l.dur + SOBRA) - ANTES))); } }), tira = h('div.tira', { role: 'tablist', 'aria-label': 'Suas falas' });
  const contagem = h('div.contagem'), osd = h('div.osd'), relogio = h('div.osd.direita'), moldura = h('div.moldura', palco.canvas, contagem, osd, relogio);
  // No Improviso a fala original não toca em lugar nenhum: no lugar dela dá pra ver a cena com o som de fundo.
  const guia = inventa ? 'cena' : 'original', bOrig = btn(inventa ? 'Ver a cena' : 'Original', { ic: 'play', title: 'Ouvir como é na cena (tecla O)', onclick: () => ouvir(guia) }), ocupado = () => modo === 'rec' || modo === 'salvando';
  const bProx = btn('Próxima', { ic: 'arrow-right', kind: 'prim segue', key: 'Enter', title: 'Pula pra próxima fala sem gravação', onclick: () => proxima() });
  const bRec = h('button.rec', { type: 'button', onclick: () => modo === 'rec' ? pararRec() : gravar() });
  const bMeu = btn('Meu take', { ic: 'headphones', title: 'Ouvir o que você gravou (tecla P)', onclick: () => ouvir('meu') });
  const bAntes = btn('Voltar take', { ic: 'rotate-ccw', kind: 'mini ghost volta-take', title: '(Tecla Z) Regravou sem querer? Volta pra gravação anterior desta fala. Clique de novo pra desfazer', onclick: () => voltarTake() });
  const nivel = h('i'), bFim = btn(volta ? 'Pronto, usar essas' : 'Terminei', { ic: 'check', kind: 'prim segue', onclick: terminar });
  // Voz: um painel só, do lado do vídeo. A escolha vale pra uma fala, pro personagem ou pra tudo.
  const papeis = [...new Set(linhas.map((l) => l.char))], rVale = h('div');
  const painel = painelVoz({ mudou: aplicarVoz, alem: h('div.vale-voz', rVale) });
  const lado = h('aside.lado-voz', { hidden: true }, h('header', h('h2', 'Voz'), btn('', { ic: 'x', kind: 'mini ghost', title: 'Fechar', onclick: () => abrirVoz(false) })), painel);
  const bVoz = btn('', { ic: 'microfone', kind: 'mini', title: 'Efeitos e ajustes da sua voz', onclick: () => abrirVoz(lado.hidden) }), bNormal = btn('', { ic: 'x', kind: 'mini', title: 'Voltar pra voz normal', onclick: () => vozNormal() }), voz = h('div.voz-chip', bVoz, bNormal);
  function vozNormal() {
    if (ocupado()) return; const era = { fx: fx[i] || '', aj: ajs[i] || null }, k = i, onde = vale(); aplicarVoz({ fx: '', aj: null });
    toast('Voz normal em ' + (onde === 'fala' ? 'uma fala' : onde === 'geral' ? 'todas as suas falas' : 'todas as falas de ' + linhas[k].char), '', ['Desfazer', () => { if (morto || ocupado() || enviado) return; if (modo) parar(); i = k; aplicarVoz(era); }]);
  }
  function abrirVoz(sim) { lado.hidden = !sim; tela.classList.toggle('com-voz', sim); bVoz.setAttribute('aria-expanded', String(sim)); desenhaOnda(); }
  const vale = () => ajustes.vozEm === 'geral' && papeis.length < 2 ? 'papel' : ajustes.vozEm;
  // Um personagem por vez: todas as falas de um, depois as do outro, na ordem em que eles aparecem. Desligado, segue a cena.
  const naCena = [...linhas], porPapel = () => !!ajustes.porPapel && papeis.length > 1, faltaDe = (c) => linhas.filter((l) => l.char === c && !meus.has(l.i)).length;
  function arrumarOrdem() {
    const agora = linhas[i], voz = new Map(linhas.map((l, k) => [l, [fx[k], ajs[k]]])); linhas.splice(0, linhas.length, ...(porPapel() ? papeis.flatMap((c) => naCena.filter((l) => l.char === c)) : naCena));
    linhas.forEach((l, k) => { [fx[k], ajs[k]] = voz.get(l); }); i = Math.max(0, linhas.indexOf(agora));
  }
  /** Vai pra primeira fala que falta desse personagem, ou pra primeira dele se já gravou todas. */
  const irPapel = (c) => { const k = linhas.findIndex((l) => l.char === c && !meus.has(l.i)); trocar(k < 0 ? linhas.findIndex((l) => l.char === c) : k); };
  let valeDe = '';
  function pintarVale() {
    const c = linhas[i].char, k = c + ajustes.vozEm; if (k === valeDe) return; valeDe = k;
    put(rVale, linhas.length > 1 && escolha('Vale pra', [['fala', 'Só esta fala'], ['papel', papeis.length > 1 ? 'Todas de ' + c : 'Todas as falas'], papeis.length > 1 && ['geral', 'Todas as minhas']].filter(Boolean), vale(), (x) => { salvar({ vozEm: x }); valeDe = ''; if (x !== 'fala') aplicarVoz({ fx: fx[i] || '', aj: ajs[i] || null }); else pintar(); }));
  }
  function aplicarVoz(v) {
    const onde = vale(), c = linhas[i].char, meu = meus.has(linhas[i].i);
    if (onde !== 'fala') { for (const p of onde === 'geral' ? papeis : [c]) guardarVozDe(sala.chave(), p, v); }
    linhas.forEach((l, k) => { if (k !== i && (onde === 'fala' || onde === 'papel' && l.char !== c)) return; fx[k] = v.fx; ajs[k] = v.aj; const t = meus.get(l.i); if (t) { meus.set(l.i, { ...t, fx: v.fx, aj: v.aj }); if (!volta) mandar(l.i); } });
    if (modo) parar(); if (meu) ouvir('meu'); else pintar();
  }
  // Fala que ainda não gravou começa com a voz que a pessoa escolheu pro personagem nesta partida. Sem escolha, é a voz normal.
  function vozesDeInicio() { linhas.forEach((l, k) => { const v = vozDe(sala.chave(), l.char); if (v && !meus.has(l.i)) { fx[k] = limparFx(v.fx); ajs[k] = limparAjuste(v.aj); } }); }
  const g = onda.getContext('2d'), avisoMic = h('div.aviso-mic', { hidden: true }), mandados = new Map(), antes = new Map(); let trad = '';
  // Voltou pra regravar, ou caiu e entrou de novo: os takes continuam aqui.
  linhas.forEach((l, k) => { const t = sala.takes.get(sala.pid + ':' + l.i); if (t) { meus.set(l.i, t); mandados.set(l.i, t); antes.set(l.i, t); fx[k] = t.fx || ''; ajs[k] = t.aj || null; } });
  // Fala sem take é partida nova: o que sobrou da outra não vale. Take que veio de outra pessoa entra na conta.
  for (const k of [...historia.keys()]) if (!meus.has(k)) historia.delete(k);
  for (const [k, t] of meus) { const x = historia.get(k), n = x ? x.l.findIndex((y) => igual(y.pcm, t.pcm)) : -1; if (n < 0) anotar(k, t); else { x.n = n; x.l[n].pcm = t.pcm; } }
  vozesDeInicio(); if (porPapel()) { arrumarOrdem(); i = 0; } if (meus.size && meus.size < linhas.length) i = linhas.findIndex((l) => !meus.has(l.i)); tela.ocupada = () => ocupado() || perguntando;
  // Chegou na última fala e deixou alguma pra trás: mostra quais, por cima do vídeo parado, pra nada sair do lugar.
  let viuFim = false; const pulos = h('div.pulou', { hidden: true }), puladas = () => linhas.filter((l) => !meus.has(l.i)), nFalas = (n) => n === 1 ? '1 fala' : `${n} falas`;
  function pintarPulos() {
    if (i === linhas.length - 1) viuFim = true; const l = puladas().filter((x) => x !== linhas[i]); pulos.hidden = !!volta || !!modo || !viuFim || !meus.size || !l.length; if (pulos.hidden) return;
    put(pulos, h('p', h('b', `Você pulou ${nFalas(l.length)}.`), ' Clique pra gravar:'), h('div.chips', l.slice(0, 8).map((x) => h('button', { type: 'button', disabled: ocupado(), title: legendaDe(cena, x), onclick: () => trocar(linhas.indexOf(x)) }, fmtTime(x.times[0]))), l.length > 8 && h('span', `e mais ${l.length - 8}`)), btn('Terminar assim', { kind: 'mini', disabled: ocupado(), onclick: terminar }));
  }
  const caiu = () => !volta && quemCaiu({ antes: () => { if (ocupado()) toast('Termine essa gravação primeiro'); return !ocupado(); } });
  async function abrirMic() {
    if (!linhas.length || morto) return false; const erro = await ligarMic(); if (morto) { if (!document.querySelector('.gravar')) mic.fechar(); return false; }
    avisoMic.hidden = !erro; if (erro) put(avisoMic, h('p', erro), btn('Tentar de novo', { kind: 'mini prim', onclick: abrirMic }), btn('Escolher microfone', { kind: 'mini', onclick: () => abrirConfig({ aba: 'Som' }) })); return !erro;
  }
  // Botão embaixo da legenda. Ligou uma vez, as próximas cenas em outro idioma já vêm traduzidas.
  let emPt = false; const bTrad = btn('', { kind: 'mini ghost traduz', onclick: () => {
    if (!temTradutor) return toast('A tradução só funciona no Chrome do PC, atualizado.', 'erro');
    if (ajustes.traduzir && !trad) salvar({ traduzir: false }); else { salvar({ traduzir: true }); trad = 'Traduzindo…'; traduzir(); } pessoas(); botaoTrad(); pintar();
  } });
  function botaoTrad() { bTrad.hidden = inventa || celular && !temTradutor || emPt || !linhas.some((l) => l.caption); bTrad.disabled = /^(Traduzindo|Baixando)/.test(trad); put(bTrad, h('span', trad || (ajustes.traduzir && temTradutor ? 'Ver no original' : 'Traduzir'))); }
  async function traduzir() { trad = 'Traduzindo…'; botaoTrad(); try { emPt = await traduzirCena(cena, (x) => { trad = x; pessoas(); botaoTrad(); }) === 'ja'; trad = ''; } catch (e) { trad = e.message; } botaoTrad(); if (!morto) { pessoas(); pintar(); } }

  // Uma vez só: recriar a cada novidade da sala soltaria a barra da mão de quem está arrastando.
  const opcoes = h('details.opcoes', { open: !ajustes.opcoesFechadas, ontoggle: () => { if (opcoes.open === !!ajustes.opcoesFechadas) salvar({ opcoesFechadas: !opcoes.open }); } }, h('summary', { title: 'Abrir ou minimizar', onclick: (e) => e.currentTarget.blur() }, 'Opções'), h('div', papeis.length > 1 && h('label.chave', h('input', { type: 'checkbox', checked: !!ajustes.porPapel, onchange: (e) => { if (ocupado()) { e.target.checked = !e.target.checked; return; } if (modo) parar(); salvar({ porPapel: e.target.checked }); arrumarOrdem(); viuFim = false; e.target.blur(); pintar(); } }), h('span', h('b', 'Um personagem por vez'), h('small', 'Grava todas as falas de um, depois do outro'))), !inventa && h('label.chave', h('input', { type: 'checkbox', checked: ajustes.vozGuia, disabled: !ajustes.fone, onchange: (e) => salvar({ vozGuia: e.target.checked }) }), h('span', h('b', 'Voz guia'), h('small', ajustes.fone ? 'Original baixinho no fone' : 'Precisa estar de fone'))),
    h('label', 'Som de fundo', h('input', { type: 'range', min: 0, max: 1, step: .05, value: String(ajustes.fundo), onpointerup: (e) => { const x = e.currentTarget; setTimeout(() => x.blur()); }, oninput: (e) => salvar({ fundo: +e.target.value }) }))));
  const lista = h('div.lista-turma'); const mute = lembreteDiscord(); turma.append(botaoLado(), lista, mute || '', opcoes);
  function pessoas() {
    const s = sala.estado; if (!s) return;
    put(lista, s.players.filter((p) => volta ? p.id === sala.pid : p.total || p.on).sort((a, b) => !a.total - !b.total).map((p) => h('div.pessoa', { class: (p.pronto ? 'ok' : p.on ? '' : 'fora') + (p.id === sala.pid ? ' eu' : '') }, rostoDe(p, 38), h('div', h('b', p.name), p.total > 0 && h('small.faz', { title: sala.papeisDe(p.id) }, sala.papeisDe(p.id)), p.total > 0 ? h('div.barra', h('i', { style: { width: p.feitas / p.total * 100 + '%' } })) : h('small.faz', p.prog < 1 ? `Baixando a cena, ${Math.round(p.prog * 100)}%` : 'Plateia')), p.total > 0 && h('small', p.pronto ? icon('check', 18) : `${p.feitas}/${p.total}`))), !enviado && linhas.length > 0 && caiu());
    opcoes.hidden = !linhas.length || enviado; if (mute) mute.hidden = opcoes.hidden;
    if (enviado || !linhas.length) espera();
  }
  async function noLugar(p) {
    const n = sala.faltamDe(p.id).length; if (!n) return toast(p.name + ' já gravou tudo, só falta terminar.');
    if (await perguntar(`Gravar no lugar de ${p.name}?`, `Você grava ${n === 1 ? 'a fala que falta' : `as ${n} falas que faltam`}. O que ${p.name} já gravou continua valendo.`, 'Gravar no lugar', 'Esperar mais') && !morto) sala.agir({ t: 'cobrir', de: p.id });
  }
  // Só aparece pra quem está há um tempo sem gravar nada: com a pessoa na ativa, o botão atrapalha.
  const PARADO = 90, lugares = new Map();
  function botaoLugar(p) { const b = btn('Gravar no lugar', { kind: 'mini', title: 'Faz um tempo que essa pessoa não grava. Você grava as falas que faltam, e o que já foi gravado continua valendo', onclick: () => noLugar(p) }); b.hidden = sala.paradoHa(p.id) < PARADO; lugares.set(p.id, b); return b; }
  const olhar = setInterval(() => { if (morto) return clearInterval(olhar); for (const [id, b] of lugares) b.hidden = sala.paradoHa(id) < PARADO; }, 3000);
  function espera() {
    const s = sala.estado, abre = s.fim && s.players.find((p) => p.id === s.fim), posso = abre && (s.fim === sala.pid || sala.anfitriao);
    const falta = s.players.filter((p) => p.on && p.total && !p.pronto && p.id !== sala.pid);
    put(centro, h('div.espera', avatar(sala.eu, 150), h('h1', abre ? 'Todo mundo terminou' : linhas.length ? 'Suas falas estão prontas' : 'Partida em andamento'),
      h('p', abre ? (posso ? (linhas.length ? 'Quer mudar alguma fala antes? Se estiver tudo certo, abra a dublagem final pra galera.' : 'As vozes chegaram. É só abrir a dublagem final pra galera.') : `${abre.on ? abre.name + ' ou o dono da sala' : 'O dono da sala'} já pode abrir a dublagem final.`) : linhas.length ? (falta.length ? 'Esperando o resto da galera terminar.' : 'Juntando as vozes…') : 'Você entra na próxima. Enquanto isso, dá pra assistir com eles e já pedir uma cena.'),
      h('div.faltam', falta.map((p) => h('div', h('b', p.name), h('small.faz', 'Dublando ' + sala.papeisDe(p.id)), h('div.barra', h('i', { style: { width: p.feitas / p.total * 100 + '%' } })), h('small', `${p.feitas} de ${p.total}`), sala.anfitriao && botaoLugar(p)))),
      caiu(), h('div.acoes', posso ? btn('Ver a dublagem final', { ic: 'play', kind: 'prim', onclick: () => sala.anfitriao && s.fim !== sala.pid ? sala.irAssistir() : sala.agir({ t: 'ver-final' }) }) : null, linhas.length && enviado && (falta.length || abre) ? btn('Rever minhas falas', { kind: abre ? '' : 'prim', title: 'Ouvir e regravar suas falas', onclick: rever }) : null, sala.anfitriao && falta.length ? btn('Encerrar a gravação', { onclick: async () => { const n = falta.reduce((s, p) => s + p.total - p.feitas, 0); if (await perguntar('Encerrar sem esperar?', `${falta.map((p) => p.name).join(', ')} ainda não ${falta.length === 1 ? 'terminou' : 'terminaram'}. O que já foi gravado entra na cena, e ${n === 1 ? 'a fala que falta fica' : `as ${n} falas que faltam ficam`} com a voz original.`, 'Encerrar e assistir', 'Continuar esperando') && sala.estado?.fase === 'gravar') sala.irAssistir(); } }) : null), filaDeCenas()));
    tira.hidden = true; abrirVoz(false);
  }
  function pintar() {
    if (!linhas.length || enviado) return;
    const l = linhas[i], tem = meus.has(l.i), sobra = limite ? Math.max(0, limite - (usados.get(l.i) || 0)) : 1;
    quem.textContent = l.char; contador.textContent = `${modoDaSala !== 'normal' ? nomeModo(modoDaSala) + ', fala' : 'Fala'} ${i + 1} de ${linhas.length}`;
    const texto = legendaDe(cena, l) || (inventa ? 'Invente essa fala' : '(sem legenda, ouça o original)'); if (fala.texto !== texto) { fala.texto = texto; fala.classList.toggle('longa', texto.length > 64); let n = 0; put(fala, texto.split(/\s+/).map((p) => { const x = h('span.pal', p); x.de = n; n += x.tam = p.length + 1; return [x, ' ']; })); fala.total = n; }
    moldura.className = 'moldura ' + modo;
    put(bRec, modo === 'rec' ? icon('square', 26) : tem ? icon('rotate-ccw', 26) : h('span.bola'), modo === 'rec' ? 'Parar' : modo === 'salvando' ? 'Guardando…' : !sobra ? 'Acabaram os takes' : tem ? (limite ? `Regravar (${sobra})` : 'Regravar') : 'Gravar', h('kbd', 'Espaço'));
    bRec.classList.toggle('on', modo === 'rec'); bRec.disabled = modo === 'salvando' || !sobra && modo !== 'rec'; bOrig.disabled = ocupado(); bMeu.disabled = !tem || ocupado(); bAntes.disabled = ocupado() || !(historia.get(l.i)?.l.length > 1); lado.inert = ocupado(); painel.por({ fx: fx[i], aj: ajs[i] }); pintarVale(); const dita = dizerVoz(fx[i], ajs[i]); bVoz.lastChild.textContent = dita ? 'Voz: ' + dita : 'Voz normal'; voz.classList.toggle('mudada', !!dita); bNormal.hidden = !dita; bVoz.disabled = bNormal.disabled = ocupado();
    put(tira, linhas.map((x, k) => [porPapel() && x.char !== linhas[k - 1]?.char && h('button.tira-papel', { type: 'button', disabled: ocupado(), title: 'Ir pras falas de ' + x.char, onclick: () => irPapel(x.char) }, h('b', x.char), h('span', faltaDe(x.char) ? 'falta ' + faltaDe(x.char) : 'pronto')), h('button', { role: 'tab', 'aria-selected': String(k === i), class: meus.has(x.i) ? 'ok' : '', title: legendaDe(cena, x), disabled: ocupado(), onclick: () => trocar(k) }, h('b', fmtTime(x.times[0])), h('span', legendaDe(cena, x) || x.char))]));
    const aba = tira.querySelectorAll('[role=tab]')[i]; if (aba) { tira.scrollLeft = aba.offsetLeft - (tira.clientWidth - aba.offsetWidth) / 2; tira.scrollTop = aba.offsetTop - (tira.clientHeight - aba.offsetHeight) / 2; }
    bFim.hidden = !volta && meus.size < linhas.length; bFim.disabled = ocupado(); bProx.hidden = !bFim.hidden; bProx.disabled = !tem || ocupado(); // sempre um dos dois no mesmo lugar, pra mesa não pular
    pintarPulos();
    desenhaOnda();
  }
  const pOrig = new Map(), curva = new Map();
  // A legenda acende palavra por palavra, linha por linha, e só anda quando o personagem está falando.
  function acender(l, f) {
    if (!curva.has(l.i)) { const o = pOrig.get(l.i), m = Math.max(.02, ...o); let s = 0; const c = Array.from(o, (v) => s += v > m * .08 ? 1 : .06); curva.set(l.i, c.map((v) => v / s)); }
    const c = curva.get(l.i), a = f <= 0 ? 0 : f >= 1 ? 1 : c[Math.min(N - 1, f * N | 0)], q = a * (fala.total || 0); for (const x of fala.children) x.style.setProperty('--p', Math.max(0, Math.min(1, (q - x.de) / (x.tam - 1))) * 100 + '%');
  }
  function desenhaOnda() {
    const l = linhas[i]; if (!l) return; if (!pOrig.has(l.i)) pOrig.set(l.i, picosDe(l.buffer, N));
    const dpr = devicePixelRatio || 1, lw = Math.round((onda.clientWidth || 880) * dpr), lh = Math.round((onda.clientHeight || 58) * dpr); if (onda.width !== lw || onda.height !== lh) { onda.width = lw; onda.height = lh; }
    const W = onda.width, H = onda.height, dur = l.dur + SOBRA, px = (t) => (t + ANTES) / (ANTES + dur) * W, esc = dur / (ANTES + dur), o = pOrig.get(l.i), max = Math.max(.05, ...o);
    g.clearRect(0, 0, W, H);
    // Zona de preparação: a agulha passa por aqui antes da fala valer.
    g.fillStyle = '#26262b'; g.fillRect(0, 0, px(0), H); g.fillStyle = '#8d8d98'; g.font = `700 ${14 * dpr}px Anybody, sans-serif`; g.textAlign = 'center'; g.fillText('prepara', px(0) / 2, H / 2 + 5 * dpr); g.fillStyle = '#fff'; g.fillRect(px(0) - 2, 0, 4, H);
    const barra = (x, w, v, cor) => { g.fillStyle = cor; const a = Math.max(3, v * H * .92); g.beginPath(); g.rect(x, (H - a) / 2, w, a); g.fill(); };
    for (let k = 0; k < N; k += 2) barra(px(k / N * l.dur), W / N * 1.2 * l.dur / dur * esc, o[k] / max, '#4a4b57');
    const t = meus.get(l.i);
    let v = vivo;
    if (modo !== 'rec' && t) { const b = bufferDoTake(t), p = picosDe(b, N); v = Array.from(p, (x, k) => ({ t: t.offset + k / N * b.duration, v: x })); }
    for (const p of v) if (p.t >= 0 && p.t <= dur) barra(px(p.t), 3.4, p.v, '#ff4326');
    if (mist) { g.fillStyle = '#ff4326'; g.fillRect(px(Math.max(-ANTES, mist.t - l.times[0])) - 2, 0, 5, H); }
  }
  function quadro() {
    nivel.style.width = Math.min(100, mic.nivel * 130) + '%';
    if (mic.stream) turma.querySelector('.eu .avatar')?.abrir(mic.nivel * 1.6);
    osd.textContent = modo === 'rec' ? 'REC' : modo ? 'PLAY' : 'PAUSE'; relogio.textContent = fmtTime(palco.t) + ':' + String(Math.floor(Math.max(0, palco.t) % 1 * 30)).padStart(2, '0');
    if (mist) {
      const l = linhas[i], t = mist.t - l.times[0];
      acender(l, t / l.dur);
      if (modo === 'rec') { contagem.textContent = t < -.05 ? Math.ceil(-t / (ANTES / 3)) : ''; moldura.classList.toggle('valendo', t >= -.05); }
      desenhaOnda();
      if (mist.t >= mist.ate) modo === 'rec' ? pararRec() : parar();
    }
  }
  function parar() { vez++; mist?.parar(); mist = null; palco.parar(); modo = ''; contagem.textContent = ''; for (const x of fala.children) x.style.setProperty('--p', '0%'); pintar(); }
  /** Pula pra próxima fala sem gravação, dando a volta se precisar. */
  function proxima() { if (ocupado()) return; for (let n = 1; n <= linhas.length; n++) { const k = (i + n) % linhas.length; if (!meus.has(linhas[k].i)) { const era = linhas[i].char, vai = linhas[k].char; if (porPapel() && vai !== era && !faltaDe(era)) toast(`${era} pronto! Agora é ${vai}.`); return trocar(k); } } }
  function trocar(k) { if (ocupado()) return; if (modo) parar(); i = Math.max(0, Math.min(linhas.length - 1, k)); pintar(); palco.mostrar(linhas[i].times[0]); }
  async function ouvir(q, pulo = 0) {
    const era = modo; if (ocupado()) return; if (modo) parar(); if (era === q && !pulo) return;
    const l = linhas[i], t = meus.get(l.i); if (q === 'meu' && !t) return;
    await acordar(); modo = q; const minha = ++vez; pintar(); await palco.preparar(l.times[0] + pulo); if (minha !== vez || morto) return;
    mist = new Mistura(cena, { voz: (x) => x !== l || q === 'cena' ? null : q === 'meu' ? t : 'original' });
    mist.tocar(l.times[0] + pulo, l.times[0] + l.dur + SOBRA); palco.tocar(() => mist?.t ?? 0);
  }
  async function gravar() {
    if (modo === 'rec' || modo === 'salvando' || enviado) return; if (modo) parar();
    if (limite && (usados.get(linhas[i].i) || 0) >= limite) return toast(limite === 1 ? 'Regra da sala: um take só!' : 'Acabaram os takes dessa fala');
    const minha = ++vez;
    await acordar(); if (!mic.vivo && !await abrirMic()) return;
    if (minha !== vez || morto) return;
    const l = linhas[i], ini = l.times[0]; modo = 'rec'; vivo = []; pintar();
    // A cena começa um pouco antes pra pessoa pegar o embalo; no começo do vídeo usa contagem negativa.
    await palco.preparar(Math.max(0, ini - ANTES)); if (minha !== vez || morto) return;
    mic.gravar();
    // Só a fala da vez pode tocar (e só com a voz guia ligada): nada de pedaço de outra fala no fone.
    mist = new Mistura(cena, { fundo: ajustes.fone ? ajustes.fundo : 0, fundoDe: ini, voz: (x) => !inventa && ajustes.fone && ajustes.vozGuia && x === l ? { guia: .25 } : null });
    mist.tocar(ini - ANTES, ini + l.dur + SOBRA); palco.tocar(() => mist?.t ?? 0);
  }
  async function pararRec() {
    const m = mist, l = linhas[i], fim = Math.min(m?.t ?? 0, l.times[0] + l.dur + SOBRA), ini = l.times[0] - FOLGA;
    if (!m || fim < l.times[0] + .15) { mic.pedacos = null; vivo = []; return parar(); }
    const a = m.noMic(ini), b = m.noMic(fim), k = i;
    // Até o take ficar guardado nada mais começa, senão a gravação seguinte apaga esta.
    modo = 'salvando'; vez++; m.parar(); mist = null; palco.parar(); contagem.textContent = ''; pintar();
    await new Promise((r) => setTimeout(r, 120)); // deixa chegar o último pedaço do microfone
    const pcm = await mic.cortar(a, b).catch(() => null); if (morto) return; parar();
    if (!pcm) { mic.fechar(); abrirMic(); return toast('O microfone não mandou som. Já religuei, tente de novo.', 'erro'); }
    if (!pcm.some((v) => Math.abs(v) > mic.silencio)) toast('Esse take saiu mudo.', 'erro', ['Ver microfone', () => abrirConfig({ aba: 'Som' })]);
    usados.set(l.i, (usados.get(l.i) || 0) + 1); meus.set(l.i, { i: l.i, pcm: pcm.buffer, rate: 24000, offset: -FOLGA, fx: fx[k] || '', aj: ajs[k] || null, cru: !ajustes.limpaMic }); anotar(l.i, meus.get(l.i));
    if (!volta) mandar(l.i); vivo = []; sala.agir({ t: 'feitas', n: meus.size }); pintar();
  }
  /** Volta pro take anterior. De novo, desfaz e volta pro mais novo. A voz escolhida continua a mesma. */
  function voltarTake() {
    const l = linhas[i], x = historia.get(l.i); if (ocupado() || enviado || !(x?.l.length > 1)) return; if (modo) parar();
    x.n = 1 - x.n; const t = { i: l.i, rate: 24000, ...x.l[x.n], fx: fx[i] || '', aj: ajs[i] || null }, a = antes.get(l.i);
    meus.set(l.i, volta && a?.pcm === t.pcm && (a.fx || '') === t.fx && JSON.stringify(a.aj || null) === JSON.stringify(t.aj) ? a : t); if (!volta) mandar(l.i);
    ouvir('meu');
  }
  // Cada take já vai pra sala na hora: se alguém encerrar antes, nada se perde.
  function mandar(i) { const t = meus.get(i); if (!t || mandados.get(i) === t) return; const era = mandados.get(i), x = { ...t, pid: sala.pid }; mandados.set(i, t); if (!sala.anfitriao) sala.takes.set(sala.pid + ':' + i, x);
    // Mudou só o efeito: manda só o efeito. Reenviar o áudio de cem falas a cada clique entupia a conexão, e a dublagem abria com a voz velha.
    if (era?.pcm === t.pcm && era.offset === t.offset && sala.estado.versao === VERSAO) sala.agir({ t: 'voz', i, fx: t.fx, aj: t.aj }); else sala.agir({ ...x, t: 'take' }); }
  const mudadas = () => [...meus].filter(([i, t]) => t !== antes.get(i)).map(([i]) => i);
  tela.mudadas = () => volta ? mudadas().length : 0;
  tela.usar = () => { const l = mudadas(); if (!l.length) return; for (const i of l) { mandar(i); antes.set(i, meus.get(i)); } sala.agir({ t: 'regravei' }); };
  let perguntando = false;
  async function terminar() {
    if (ocupado()) return; if (volta) { if (modo) parar(); tela.usar(); return volta(); }
    if (enviado || !meus.size || perguntando) return; if (modo) parar(); const pulou = puladas().length;
    const s = sala.estado, on = s.players.filter((p) => p.on), so = on.length < 2, orfa = sala.orfas().some((x) => x.faltam), resto = on.some((p) => p.id !== sala.pid && p.total && !p.pronto); perguntando = true;
    const sim = await perguntar(pulou ? `Você pulou ${nFalas(pulou)}` : 'Terminou suas falas?', pulou ? `Se terminar assim, ${pulou === 1 ? 'ela fica' : 'elas ficam'} com a voz original na dublagem final.` : orfa ? 'Quem caiu deixou fala sem gravar. Na próxima tela você escolhe se grava no lugar ou se vai assim mesmo.' : so ? 'Vamos juntar as vozes e abrir a dublagem final.' : resto ? 'A galera ainda está gravando. Enquanto isso, você pode rever e regravar.' : 'Você é o último. Depois daqui ainda dá pra rever suas falas antes de abrir a dublagem final.', pulou ? 'Terminar assim' : so && !orfa ? 'Ver a dublagem final' : 'Terminei', pulou ? 'Gravar o que falta' : 'Continuar gravando');
    perguntando = false; if (!sim && pulou && !morto && meus.has(linhas[i].i)) proxima(); if (!sim || morto || enviado || sala.estado?.fase !== 'gravar') return; if (modo) parar(); enviado = true; if (!contei) contar('falas', meus.size); contei = true;
    for (const i of meus.keys()) mandar(i);
    espera(); sala.agir({ t: 'pronto' });
  }
  const voltou = () => { if (volta || !linhas.length) return; sala.agir({ t: 'feitas', n: meus.size }); sala.agir({ t: 'pronto', v: enviado }); };
  // Terminou, mas quer conferir ou regravar: a sala volta a esperar por essa pessoa até ela terminar de novo.
  function rever() { if (!enviado || morto) return; enviado = false; sala.agir({ t: 'pronto', v: false }); put(centro, ...partes); tira.hidden = false; pessoas(); botaoTrad(); pintar(); }
  const ouvinte = (d, pico) => { if (modo === 'rec' && mist) { const t = mist.t - linhas[i].times[0]; vivo.push({ t: t - ajustes.sincronia / 1000, v: Math.min(1, pico * 1.6) }); } };
  const tecla = (e) => {
    const desfaz = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z';
    if (!linhas.length || enviado || !desfaz && (e.ctrlKey || e.altKey || e.metaKey) || e.target.matches('input:not([type=range]):not([type=checkbox]),select,textarea') || e.target.type === 'range' && e.key.startsWith('Arrow') || [...document.querySelectorAll('dialog[open]')].some((d) => !d.contains(tela)) || e.repeat) return;
    const k = e.key.toLowerCase(), f = { ' ': () => modo === 'rec' ? pararRec() : gravar(), o: () => ouvir(guia), enter: !bProx.hidden && !bProx.disabled && !e.target.matches('button') && proxima, p: () => ouvir('meu'), z: voltarTake, arrowleft: () => trocar(i - 1), arrowright: () => trocar(i + 1) }[k];
    if (f) { e.preventDefault(); f(); }
  };
  const centro = h('section.cabine', h('div.rotulo', quem, voz, bTrad, h('div.pagina', btn('', { ic: 'arrow-left', kind: 'mini ghost', title: 'Fala anterior (seta ←)', onclick: () => trocar(i - 1) }), contador, btn('', { ic: 'arrow-right', kind: 'mini ghost', title: 'Próxima fala (seta →)', onclick: () => trocar(i + 1) }))), moldura, fala, avisoMic, onda,
    h('div.controles', bOrig, bRec, bMeu, bProx, bFim), h('div.controles2', h('div.medidor', { title: 'Seu microfone' }, 'Mic', h('span', nivel)), bAntes)); moldura.append(pulos); partes = [...centro.childNodes];
  tela.append(turma, centro, lado, tira);
  const permitiu = () => abrirMic(); addEventListener('mic-caiu', permitiu); let perm; permissaoMic().then((p) => { perm = p; p.onchange = () => { if (p.state === 'granted') abrirMic(); }; });
  sala.addEventListener('mudou', pessoas); mic.ouvintes.add(ouvinte); addEventListener('keydown', tecla); sala.addEventListener('voltou', voltou);
  tela.sair = () => { morto = true; sala.removeEventListener('voltou', voltou); removeEventListener('mic-caiu', permitiu); if (perm) perm.onchange = null; raf?.(); mist?.parar(); palco.fechar(); mic.ouvintes.delete(ouvinte); mic.fechar(); removeEventListener('keydown', tecla); sala.removeEventListener('mudou', pessoas); };
  // Foi dar uma volta no site e voltou: quem já tinha terminado continua terminado.
  if (!volta && linhas.length && sala.eu?.pronto) enviado = contei = true;
  pessoas(); botaoTrad(); pintar(); raf = laco(() => leve() ? 30 : 60, quadro); abrirMic(); if (ajustes.traduzir && temTradutor) traduzir();
  if (linhas.length) palco.abrir(cena).then(() => !morto && !modo && palco.mostrar(linhas[i].times[0])).catch((e) => toast(e.message, 'erro'));
  return tela;
}
