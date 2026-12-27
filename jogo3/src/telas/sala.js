import { carregador } from '../onda.js';
import { h, btn, icon, avatar, toast, put, plural, justa, quebrar, modal } from '../ui.js';
import { ajustes, salvar } from '../ajustes.js';
import { abrirCatalogo } from './biblioteca.js';
import { abrirConfig } from './config.js';
import { baixarMod } from '../mods.js';
import { sortear } from '../gamebanana.js';
import { sala } from '../sala.js';

// Fila de próximas cenas: qualquer um pede, o dono comanda, e ela baixa sozinha pra todo mundo.
export function filaDeCenas() {
  const s = sala.estado, on = s.players.filter((p) => p.on);
  return h('section.fila', h('header', h('h2', 'Próximas cenas'), btn(sala.anfitriao ? 'Escolher' : 'Pedir', { ic: 'plus', kind: 'mini', onclick: abrirCatalogo })),
    s.fila.length ? h('ol', s.fila.map((k, i) => { const n = on.filter((p) => p.tem?.includes(k.key)).length;
      return h('li', k.thumb && h('img', { src: k.thumb, alt: '' }), h('div', h('b', k.title), h('small', `${k.de} pediu`, k.gb && (n === on.length ? ', já baixou pra todos' : `, ${n} de ${on.length} já baixaram`))), sala.anfitriao && btn('', { ic: 'x', kind: 'mini ghost', title: 'Tirar da fila', onclick: () => sala.agir({ t: 'tirar-fila', i }) })); })) : h('p.nota', 'Peça a próxima agora que ela já vai baixando.'));
}

// Barra lateral recolhível: fica só com os rostos.
export const botaoLado = () => btn('', { ic: 'arrow-left', kind: 'mini lado', title: ajustes.ladoMin ? 'Abrir barra lateral' : 'Minimizar barra lateral', onclick: (e) => { salvar({ ladoMin: !ajustes.ladoMin }); document.body.classList.toggle('lado-min', ajustes.ladoMin); e.currentTarget.title = ajustes.ladoMin ? 'Abrir barra lateral' : 'Minimizar barra lateral'; } });
// Papagaio: o dono escolhe quantas falas quer jogar.
export function pedirPapagaio() {
  const tem = sala.cena.lines.filter((l) => l.dur > .5 && l.dur < 7).length || sala.cena.lines.length, ops = [3, 5, 10, 15].filter((n) => n < tem); ops.push(tem); let n = ops.includes(ajustes.falasPapagaio) ? ajustes.falasPapagaio : ops.findLast((x) => x <= ajustes.falasPapagaio) || ops[0];
  const tempo = h('p.nota'), dizer = () => { const t = Math.round(n * (18 + 7 * sala.estado.players.filter((p) => p.on).length) / 60); tempo.textContent = t < 1 ? 'Menos de um minuto.' : `Uns ${plural(t, 'minuto', 'minutos')} de jogo.`; }; dizer();
  const d = modal('Quantas falas?', [h('p', 'Todo mundo ouve a mesma fala, imita e ganha nota.'), h('fieldset.opc', ops.map((x) => h('label', h('input', { type: 'radio', name: 'falas', checked: x === n, onchange: () => { n = x; dizer(); } }), x === tem ? `Todas (${tem})` : String(x)))), tempo, h('div.acoes', btn('Começar', { ic: 'play', kind: 'prim grande', onclick: () => { salvar({ falasPapagaio: n }); d.close(); sala.irPapagaio(n); } }))]);
}

export const lembreteDiscord = () => sala.modo !== 'solo' && !sala.estado.regras.conversa && h('p.discord', 'Tá no Discord? Se mute lá antes de gravar.');

export function telaSala() {
  const tela = h('main.lobby'), cargas = new Map(); let sorteando = false;
  // Papagaio e cena surpresa: sorteia, baixa e passa pra turma.
  const surpresa = async () => {
    sorteando = true; desenhar();
    try { const { mod, file } = await sortear(); toast('Saiu: ' + mod.title); const m = await baixarMod(mod, file, () => {}); if (sala.anfitriao) sala.escolherCena(m, m.scenes[Math.random() * m.scenes.length | 0]); }
    catch (e) { toast(e.message, 'erro'); } finally { sorteando = false; if (sala.ativa) desenhar(); }
  };
  const desenhar = () => {
    const s = sala.estado; if (!s) return;
    const p = s.pack, on = s.players.filter((x) => x.on), todos = on.every((x) => x.prog >= 1);
    const eu = sala.eu;
    put(tela,
      h('section.galera', botaoLado(),
        sala.modo === 'solo' ? h('h1', 'Só você e o microfone') : h('div.convite', h('span', 'Código da sala'), justa([sala.codigo]),
          btn('Copiar convite', { ic: 'link', kind: 'preto', onclick: async () => { try { await navigator.clipboard.writeText(sala.link()); toast('Link copiado, manda no grupo!'); } catch { toast(sala.link()); } } })),
        h('ul', s.players.map((x) => h('li', { class: x.on ? '' : 'fora' }, avatar(x, 56), h('div', h('b', x.name), h('small', x.id === sala.pid ? x.host ? 'Você manda aqui' : 'Você' : x.host ? 'Dono da sala' : 'Na sala')),
          x.bordao && h('q', x.bordao),
          p && h('span.prog', { class: x.erro ? 'erro' : x.prog >= 1 ? 'ok' : '' }, x.erro ? 'Erro' : x.prog >= 1 ? icon('check') : Math.round(x.prog * 100) + '%'),
          sala.anfitriao && !x.host && btn('', { ic: 'x', kind: 'mini ghost', title: 'Tirar ' + x.name, onclick: () => sala.tirar(x.id) }))),
          sala.modo !== 'solo' && s.players.length < 8 && h('li.vago', 'Esperando mais gente…')), sala.anfitriao && btn('Regras da sala', { onclick: () => abrirConfig({ aba: 'Regras da sala' }) })),
      h('section.cartaz', { class: p ? '' : 'vazio' },
        p ? [p.thumb && h('img', { src: p.thumb.replace(/\/530-90_(?=[^/]+$)/, '/'), alt: '' }), h('div.cartaz-info', h('h2', { 'aria-label': p.title }, justa(quebrar(p.title, 16))), h('p', `${plural(p.papeis, 'papel', 'papéis')} e ${plural(p.falas, 'fala', 'falas')}`, p.author && `. Mod de ${p.author}`), eu?.erro && h('p.erro', eu.erro),
          !todos && h('div.rebobina', on.map((x) => { let f = cargas.get(x.id); if (!f) cargas.set(x.id, f = carregador({ nome: x.name})); f.prog(x.prog, x.erro ? 'Travou' : undefined); return f; })),
          h('div.acoes', sala.anfitriao ? [
            h('button.btn.prim.grande', { disabled: !todos || !sala.cena, onclick: () => sala.irPapeis() }, todos ? 'Escolher papéis' : 'Baixando…'),
            btn('Jogar Papagaio', { kind: 'grande', disabled: !todos || !sala.cena, title: 'Todo mundo imita a mesma fala e ganha nota', onclick: pedirPapagaio }),
            btn('Trocar', { onclick: abrirCatalogo }), btn(sorteando ? 'Sorteando…' : 'Surpresa', { disabled: sorteando, onclick: surpresa })] : h('p.nota', todos ? 'Tudo pronto, o anfitrião já pode começar.' : 'A cena está baixando pra todo mundo…')))]
          : [h('h2', justa(sala.anfitriao ? ['Qual vai ser', 'a de hoje?'] : ['Escolhendo', 'a cena…'])), sala.anfitriao && h('div.acoes', btn('Escolher cena', { kind: 'prim grande', onclick: abrirCatalogo }), btn(sorteando ? 'Sorteando…' : 'Cena surpresa', { kind: 'grande', disabled: sorteando, onclick: surpresa }))]), filaDeCenas());
  };
  sala.addEventListener('mudou', desenhar); tela.sair = () => sala.removeEventListener('mudou', desenhar);
  desenhar(); return tela;
}

export function telaPapeis() {
  const tela = h('main.papeis'); let alvo = sala.pid;
  const desenhar = () => {
    const s = sala.estado; if (!s) return;
    if (!sala.cena) return put(tela, h('p.nota', 'Carregando a cena…'));
    if (!s.players.some((p) => p.id === alvo)) alvo = sala.pid;
    const quem = Object.fromEntries(s.players.map((p) => [p.id, p])), falas = (id) => sala.linhasDe(id).length, A = sala.anfitriao;
    const total = Object.values(s.cast).flat().length;
    put(tela,
      h('div.titulo', h('h1', 'Quem faz quem?'), h('p', A && s.players.length > 1 ? 'Escolha a pessoa ao lado e clique nos papéis dela.' : 'Clique nos papéis que você quer.', ' Papel vazio fica com a voz original.'),
        A && h('div.acoes', btn('Distribuir', { ic: 'wand-sparkles', onclick: () => sala.distribuir() }), btn('Embaralhar', { ic: 'shuffle', onclick: () => sala.distribuir(true) }))),
      h('div.elenco', sala.cena.chars.map((c) => { const l = s.cast[c.name] || [], meu = l.includes(alvo);
        return h('button.papel', { 'aria-pressed': String(meu), style: { '--c': meu ? quem[alvo]?.color : '' }, onclick: () => sala.agir({ t: 'papel', char: c.name, pid: alvo }) },
          h('div.foto', c.image ? h('img', { src: c.image, alt: '' }) : h('span.osd', 'SEM FOTO'), l.length > 1 && h('em', `${l.length} versões`)), h('div.etiqueta', h('strong', c.name), h('small', plural(c.falas, 'fala', 'falas'))),
          h('div.atores', l.length ? l.map((id) => quem[id] && h('span', avatar(quem[id], 26), quem[id].name)) : h('span.orig', 'Voz original'))); })),
      h('aside', s.players.length > 1 && h('div.pessoas', s.players.map((p) => h('button', { disabled: !A && p.id !== sala.pid, 'aria-pressed': String(alvo === p.id), onclick: () => { alvo = p.id; desenhar(); } }, avatar(p, 40), h('span', h('b', p.name), h('small', falas(p.id) ? plural(falas(p.id), 'fala', 'falas') : 'Só assistindo'))))),
        sala.versoes > 1 && h('p.nota', `Tem papel repetido, então a cena vai ter ${sala.versoes} versões.`),
        A ? [h('button.btn.prim.grande.largo', { disabled: !total, onclick: () => sala.irGravar() }, h('span.bola'), 'Começar a gravar'), btn('Voltar pra sala', { ic: 'arrow-left', kind: 'ghost largo', onclick: () => sala.voltarSala() })] : h('p.nota', 'O anfitrião começa quando todo mundo escolher.')));
  };
  sala.addEventListener('mudou', desenhar); tela.sair = () => sala.removeEventListener('mudou', desenhar);
  desenhar(); return tela;
}
