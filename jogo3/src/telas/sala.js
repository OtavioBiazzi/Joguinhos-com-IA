import { carregador } from '../onda.js';
import { temCapa, fundoDaCapa, h, btn, icon, avatar, toast, put, plural, justa, quebrar, modal, perguntar } from '../ui.js';
import { ajustes, salvar, vozDe, guardarVozDe } from '../ajustes.js';
import { nomeFx } from '../audio.js';
import { painelVoz } from './voz.js';
import { abrirCatalogo } from './biblioteca.js';
import { abrirConfig } from './config.js';
import { espiar, baixarMod } from '../mods.js';
import { rostoDe } from './perfil.js';
import { sortear } from '../gamebanana.js';
import { sala } from '../sala.js';
import { seletorModos, comecar, travaModo, rotuloComecar } from './modos.js';
import { nomeModo } from '../modos.js';

// Fila de próximas cenas: qualquer um pede, o dono comanda, e ela baixa sozinha pra todo mundo.
export function filaDeCenas() {
  const s = sala.estado, on = s.players.filter((p) => p.on);
  return h('section.fila', h('header', h('h2', 'Próximas cenas'), btn(sala.anfitriao || s.regras.filaLivre ? 'Escolher' : 'Pedir cena', { ic: 'plus', kind: 'mini', onclick: () => abrirCatalogo() })),
    s.fila.length ? h('ol', s.fila.map((k, i) => { const n = on.filter((p) => p.tem?.includes(k.key)).length;
      const mover = (sobe) => btn('', { ic: 'arrow-left', kind: sobe ? 'sobe' : 'desce', disabled: sobe ? !i : i === s.fila.length - 1, title: sobe ? 'Subir na fila' : 'Descer na fila', onclick: () => sala.agir({ t: 'mover-fila', key: k.key, sceneId: k.sceneId, sobe }) });
      return h('li', sala.anfitriao && s.fila.length > 1 && h('span.ordem', mover(true), mover(false)), k.thumb && h('img', { src: k.thumb, alt: '' }), h('div', h('b', k.title), h('small', `${k.de} pediu`, k.gb && (n === on.length ? ', já baixou pra todos' : `, baixando: ${n} de ${on.length} prontos`)), k.gb && n < on.length && h('div.vindo', on.map((p) => { const v = p.tem?.includes(k.key) ? 1 : p.vindo?.[k.key] || 0; return h('span', { title: `${p.name}: ${Math.round(v * 100)}%` }, h('i', p.name), h('div.barra', h('i', { style: { width: v * 100 + '%' } }))); }))), sala.anfitriao && s.fase === 'sala' && btn('Jogar', { kind: 'mini joga', title: 'Joga essa agora. A outra vai pra fila e continua baixando.', onclick: () => sala.trocarPela(k.key, k.sceneId) }), sala.anfitriao && btn('', { ic: 'x', kind: 'mini ghost', title: 'Tirar da fila', onclick: () => sala.agir({ t: 'tirar-fila', key: k.key, sceneId: k.sceneId }) })); })) : h('p.nota', sala.anfitriao || s.regras.filaLivre ? 'Escolha a próxima agora que ela já vai baixando.' : 'Peça uma cena. Se o dono aceitar, ela já vai baixando.'));
}

// Alguém caiu e deixou falas: qualquer um assume, com o que já estava gravado. Quem voltou pega de volta.
export function quemCaiu({ antes = () => true } = {}) {
  const s = sala.estado; if (!s || !['gravar', 'assistir'].includes(s.fase)) return null; const mandar = (m) => () => { if (antes(m) && !sala.agir(m)) toast('Sem conexão com a sala agora. Tente de novo.', 'erro'); };
  const l = [sala.tomadas().length > 0 && h('div.orfa', h('p', 'Outra pessoa assumiu falas suas.'), btn('Pegar de volta', { kind: 'mini prim', onclick: mandar({ t: 'retomar' }) })),
    ...sala.orfas().map(({ p, faltam }) => h('div.orfa', h('p', h('b', p.name), !faltam ? ' caiu, mas já tinha gravado tudo.' : ` caiu e ${faltam === 1 ? 'falta 1 fala' : `faltam ${faltam} falas`}.`), btn(faltam ? 'Fazer as falas' : 'Regravar no lugar', { kind: 'mini', title: 'O que já foi gravado continua. Você grava o que falta ou regrava por cima.', onclick: mandar({ t: 'cobrir', de: p.id }) })))].filter(Boolean);
  return l.length ? l : null;
}

// Barra lateral recolhível: fica só com os rostos.
export const botaoLado = () => btn('', { ic: 'arrow-left', kind: 'mini lado', title: ajustes.ladoMin ? 'Abrir barra lateral' : 'Minimizar barra lateral', onclick: (e) => { salvar({ ladoMin: !ajustes.ladoMin }); document.body.classList.toggle('lado-min', ajustes.ladoMin); e.currentTarget.title = ajustes.ladoMin ? 'Abrir barra lateral' : 'Minimizar barra lateral'; } });
// Papagaio: o dono escolhe quantas falas quer jogar.
export function pedirPapagaio() {
  const tem = sala.cena.lines.filter((l) => l.dur > .5 && l.dur < 7).length || sala.cena.lines.length, ops = [3, 5, 10, 15].filter((n) => n < tem); ops.push(tem); let n = ops.includes(ajustes.falasPapagaio) ? ajustes.falasPapagaio : ops.findLast((x) => x <= ajustes.falasPapagaio) || ops[0];
  const tempo = h('p.nota'), dizer = () => { const t = Math.round(n * (27 + 7 * sala.estado.players.filter((p) => p.on).length) / 60); tempo.textContent = t < 1 ? 'Menos de um minuto.' : `Uns ${plural(t, 'minuto', 'minutos')} de jogo.`; }; dizer();
  const d = modal('Quantas falas?', [h('p', 'Todo mundo ouve a mesma fala, imita e ganha nota.'), h('fieldset.opc', ops.map((x) => h('label', h('input', { type: 'radio', name: 'falas', checked: x === n, onchange: () => { n = x; dizer(); } }), x === tem ? `Todas (${tem})` : String(x)))), tempo, h('div.acoes', btn('Começar', { ic: 'play', kind: 'prim grande', onclick: () => { salvar({ falasPapagaio: n }); d.close(); sala.irPapagaio(n); } }))]);
}

export const lembreteDiscord = () => sala.modo !== 'solo' && !sala.estado.regras.conversa && h('p.discord', 'Tá no Discord? Se mute lá antes de gravar.');

export function telaSala() {
  const tela = h('main.lobby'), cargas = new Map(); let sorteando = false;
  // Papagaio e cena surpresa: sorteia, baixa e passa pra turma.
  const surpresa = async () => {
    sorteando = true; desenhar();
    try { const { mod, file } = await sortear(); toast('Saiu: ' + mod.title); const m = await espiar(mod, file).catch(() => baixarMod(mod, file)); if (sala.anfitriao) sala.escolherCena(m, m.scenes[Math.random() * m.scenes.length | 0]); }
    catch (e) { toast(e.message, 'erro'); } finally { sorteando = false; if (sala.ativa) desenhar(); }
  };
  const desenhar = () => {
    const s = sala.estado; if (!s) return;
    const p = s.pack, on = s.players.filter((x) => x.on), todos = on.every((x) => x.prog >= 1), pronta = s.fila.find((k) => on.every((x) => x.tem?.includes(k.key)));
    const eu = sala.eu;
    put(tela,
      h('section.galera', botaoLado(),
        sala.modo === 'solo' ? h('h2', 'Só você e o microfone') : h('div.convite', h('span', 'Código da sala'), justa([sala.codigo]),
          btn('Copiar convite', { ic: 'link', kind: 'preto', onclick: async () => { try { await navigator.clipboard.writeText(sala.link()); toast('Link copiado, manda no grupo!'); } catch { toast(sala.link()); } } })),
        h('ul', s.players.map((x) => h('li', { class: (x.on ? '' : 'fora') + (temCapa(x) ? ' com-capa' : ''), style: temCapa(x) ? { '--capa': fundoDaCapa(x) } : null }, rostoDe(x, 56), h('div', h('b', x.name), h('small', x.mic === 'bloqueado' || x.mic === 'erro' ? 'Microfone com problema' : x.id === sala.pid ? x.host ? 'Você manda aqui' : 'Você' : x.host ? 'Dono da sala' : 'Na sala'), x.id === sala.pid && !ajustes.foto && h('button.link', { onclick: () => abrirConfig() }, 'Pôr minha foto'), x.bordao && h('q', x.bordao), sala.anfitriao && !x.host && x.on && h('button.link', { onclick: async () => { if (await perguntar(`Passar a sala pra ${x.name}?`, 'Essa pessoa passa a escolher as cenas e mandar na sala. Você continua aqui.', 'Passar a sala')) sala.passarDono(x.id); } }, 'Tornar dono')),
          p && h('span.prog', { class: x.erro ? 'erro' : x.prog >= 1 ? 'ok' : '' }, x.erro ? 'Erro' : x.prog >= 1 ? icon('check') : Math.round(x.prog * 100) + '%'),
          sala.anfitriao && !x.host && btn('', { ic: 'x', kind: 'mini ghost', title: 'Tirar ' + x.name, onclick: () => sala.tirar(x.id) }))),
          sala.modo !== 'solo' && s.players.length < 8 && h('li.vago', 'Esperando mais gente…')), btn('Meu microfone', { onclick: () => abrirConfig({ aba: 'Som' }) }), sala.anfitriao && btn('Regras da sala', { onclick: () => abrirConfig({ aba: 'Regras da sala' }) })),
      h('section.cartaz', { class: p ? '' : 'vazio' },
        p ? [p.thumb && h('img', { src: p.thumb.replace(/\/530-90_(?=[^/]+$)/, '/'), alt: '' }), h('div.cartaz-info', h('h2', { 'aria-label': p.title }, justa(quebrar(p.title, 16))), h('p', `${plural(p.papeis, 'papel', 'papéis')} e ${plural(p.falas, 'fala', 'falas')}`, p.author && `. Mod de ${p.author}`), eu?.erro && h('p.erro', eu.erro, ' ', btn('Tentar de novo', { kind: 'mini', onclick: () => sala.carregar() })),
          !todos && h('div.rebobina', on.map((x) => { let f = cargas.get(x.id); if (!f) cargas.set(x.id, f = carregador({ nome: x.name})); f.prog(x.prog, x.erro ? 'Travou' : undefined); return f; })), !todos && socorro(),
          seletorModos(),
          h('div.acoes', sala.anfitriao ? [
            h('button.btn.prim.grande', { disabled: !todos || !sala.cena || !!travaModo(), onclick: () => comecar() }, todos ? rotuloComecar() : 'Baixando…'),
            !todos && pronta && btn('Jogar ' + (pronta.title.length > 24 ? pronta.title.slice(0, 23) + '…' : pronta.title) + ' enquanto baixa', { ic: 'ff', kind: 'grande', title: 'Essa já baixou pra todo mundo. A de agora continua baixando na fila.', onclick: () => sala.trocarPela(pronta.key, pronta.sceneId) }),
            !todos && btn('Cancelar', { ic: 'x', title: 'Para de baixar pra todo mundo e volta a escolher a cena', onclick: () => { sala.cancelarCena(); toast('Download cancelado'); } }), btn('Trocar', { onclick: () => abrirCatalogo({ ja: true }) }), todos && btn(sorteando ? 'Sorteando…' : 'Surpresa', { disabled: sorteando, onclick: surpresa })] : [h('p.nota', todos ? 'Tudo pronto, o dono da sala já pode começar.' : 'A cena está baixando pra todo mundo…'), btn('Pedir pra trocar', { onclick: () => abrirCatalogo({ ja: true }) })]))]
          : [h('h2', justa(sala.anfitriao ? ['Qual vai ser', 'a de hoje?'] : ['Escolhendo', 'a cena…'])), seletorModos(), !sala.anfitriao ? h('div.acoes', btn('Pedir uma cena', { kind: 'prim grande', onclick: () => abrirCatalogo() })) : h('div.acoes', btn('Escolher cena', { kind: 'prim grande', onclick: () => abrirCatalogo({ ja: true }) }), btn(sorteando ? 'Sorteando…' : 'Cena surpresa', { kind: 'grande', disabled: sorteando, onclick: surpresa }))]), filaDeCenas());
  };
  sala.addEventListener('mudou', desenhar); tela.sair = () => sala.removeEventListener('mudou', desenhar);
  desenhar(); return tela;
}

// Cada um clica nos papéis que quer. Ninguém escolhe por ninguém.
const vozDoPapel = (nome) => vozDe(sala.chave(), nome) || (ajustes.manter && { ...ajustes.manter, aj: { ...ajustes.manter.aj, ganho: 0 } });
export function telaPapeis() {
  const tela = h('main.papeis');
  const desenhar = () => {
    const s = sala.estado; if (!s) return; if (!sala.cena) return put(tela, h('p.nota', 'Carregando a cena…'));
    const quem = Object.fromEntries(s.players.map((p) => [p.id, p])), falas = (id) => sala.linhasDe(id).length, A = sala.anfitriao, sem = s.players.filter((p) => p.on && !falas(p.id));
    put(tela,
      h('div.titulo', h('h1', 'Quem faz quem?'), h('p', s.modo !== 'normal' && h('b', nomeModo(s.modo) + '. '), 'Clique nos papéis que você quer. Cada um é de uma pessoa só, e papel vazio fica com a voz original.'),
        A && h('div.acoes', btn('Distribuir', { title: 'Completa os papéis vazios e dá um papel pra quem chegou depois', onclick: () => { const sem = sala.distribuir(); if (sem.length) toast(`Não tem papel pra todo mundo. ${sem.join(', ')} só assiste.`); } }), btn('Aleatório', { title: 'Sorteia todos os papéis de novo', onclick: () => sala.distribuir(true) }))),
      h('div.elenco', sala.cena.chars.map((c) => { const l = s.cast[c.name] || [], meu = l.includes(sala.pid), ocupado = !meu && quem[l[0]]?.on;
        return h('button.papel', { disabled: ocupado, title: ocupado ? `${quem[l[0]].name} já pegou` : '', 'aria-pressed': String(meu), style: { '--c': meu ? quem[sala.pid]?.color : '' }, onclick: () => sala.agir({ t: 'papel', char: c.name }) },
          h('div.foto', c.image ? h('img', { src: c.image, alt: '' }) : h('span.osd', 'SEM FOTO')), h('div.etiqueta', h('strong', c.name), h('small', plural(c.falas, 'fala', 'falas'))),
          h('div.atores', l.length ? l.map((id) => quem[id] && h('span', avatar(quem[id], 26), quem[id].name)) : h('span.orig', 'Voz original'))); })),
      h('aside', s.players.length > 1 && h('div.pessoas', s.players.map((p) => h('div.pessoa', { class: p.on ? '' : 'fora' }, rostoDe(p, 40), h('div', h('b', p.name), h('small', falas(p.id) ? plural(falas(p.id), 'fala', 'falas') : 'Ainda não escolheu'))))),
        falas(sala.pid) > 0 && h('div.voz-papel', h('h3', 'Sua voz'), sala.cena.chars.filter((c) => s.cast[c.name]?.includes(sala.pid)).map((c) => btn(`${c.name}: ${nomeFx(vozDoPapel(c.name)?.fx)}`, { title: 'Escolher a voz desse personagem', onclick: () => modal('Voz de ' + c.name, [painelVoz({ valor: vozDoPapel(c.name), mudou: (v) => { guardarVozDe(sala.chave(), c.name, v); desenhar(); } }), h('p.nota', 'Vale pras falas desse personagem. Dá pra ouvir e mudar na hora de gravar.')]) }))),
        A ? [sem.length && s.players.length > 1 ? h('p.nota', `${sem.map((p) => p.name).join(', ')} sem papel. Se começar agora, só assiste.`) : null, h('button.btn.prim.grande.largo', { disabled: !Object.values(s.cast).flat().length, onclick: () => sala.irGravar() }, h('span.bola'), 'Começar a gravar'), btn('Voltar pra sala', { ic: 'arrow-left', kind: 'ghost largo', onclick: () => sala.voltarSala() })] : h('p.nota', 'O dono da sala começa quando todo mundo escolher.')));
  };
  sala.addEventListener('mudou', desenhar); tela.sair = () => sala.removeEventListener('mudou', desenhar);
  desenhar(); return tela;
}

// Entrou com a partida rolando: mostra o que está acontecendo e quanto falta baixar.
// Travou no download: troca de servidor, pega direto do dono, ou o dono manda.
function socorro() {
  const s = sala.estado, eu = sala.eu, dono = s.players.find((p) => p.host), faltam = s.players.filter((p) => p.on && p.prog < 1), eles = sala.anfitriao && eu.prog >= 1 ? faltam.filter((p) => p.id !== sala.pid) : [];
  if (!eles.length && !(eu.prog < 1)) return null;
  return h('div.socorro', eu.prog < 1 && s.pack?.gb && btn('Trocar servidor', { kind: 'mini', title: 'Tenta outro servidor sem perder o que já baixou', onclick: () => { sala.trocarServidor(); toast('Tentando outros servidores'); } }),
    eu.prog < 1 && sala.modo === 'convidado' && dono?.prog >= 1 && btn('Pegar do dono da sala', { kind: 'mini', title: 'A cena vem direto do PC dele', onclick: async () => { const v = sala.eu?.prog || 0; if (v >= .02 && !await perguntar(`Você já está em ${Math.round(v * 100)}%`, 'Pegar do dono divide a sua internet e pode até demorar mais. Só vale a pena se o seu download travou.', 'Pegar mesmo assim', 'Deixar baixando')) return; if (!sala.ativa) return; if (sala.cena) return toast('Já terminou de baixar'); sala.pegarDoDono(); toast('Pedi a cena pro dono da sala'); } }),
    eles.map((p) => btn('Mandar a cena pra ' + p.name, { kind: 'mini', title: 'Se o download dessa pessoa travou, a cena vai direto do seu PC', onclick: async () => { const q = () => sala.estado?.players.find((x) => x.id === p.id), v = q()?.prog || 0; if (v >= .02 && !await perguntar(`${p.name} já está em ${Math.round(v * 100)}%`, 'Mandar agora divide a internet dessa pessoa e pode até demorar mais. Só vale a pena se o download travou.', 'Mandar mesmo assim', 'Deixar baixando')) return; if (!q()) return; if (q().prog >= 1) return toast(p.name + ' já terminou de baixar'); sala.mandarPara(p.id); toast(`Perguntei pra ${p.name} se quer receber a cena`); } })));
}
export function telaEspera() {
  const tela = h('main.espera-tela'), carga = carregador({ nome: 'Baixando a cena' });
  const desenhar = () => {
    const s = sala.estado, eu = sala.eu; if (!s || !eu) return; carga.prog(eu.prog || 0, eu.erro ? 'Parou' : undefined); const O = { gravar: 'gravando', assistir: 'assistindo', papagaio: 'jogando Papagaio', telefone: 'jogando Telefone sem fio' };
    put(tela, h('h1', 'Partida em andamento'), h('p', `A galera está ${O[s.fase] || 'jogando'}${s.pack ? ` ${s.pack.title}` : ''}. Assim que a cena baixar, você acompanha com eles.`), carga, eu.erro && h('p.erro', eu.erro, ' ', btn('Tentar de novo', { kind: 'mini', onclick: () => sala.carregar() })), socorro(),
      h('div.faltam', s.players.filter((p) => p.on && p.id !== sala.pid).map((p) => h('div', h('b', p.name), h('div.barra', h('i', { style: { width: (p.total ? p.feitas / p.total * 100 : 100) + '%' } })), h('small', s.fase !== 'gravar' ? 'Na partida' : p.total ? `${p.feitas} de ${p.total}` : 'Plateia')))), filaDeCenas());
  };
  sala.addEventListener('mudou', desenhar); tela.sair = () => sala.removeEventListener('mudou', desenhar); desenhar(); return tela;
}
