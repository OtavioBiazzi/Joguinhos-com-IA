// Modo Papagaio: ouve, imita e leva nota. Todo mundo grava a mesma fala ao mesmo tempo.
import { h, btn, avatar, toast, put, justa } from '../ui.js';
import { ajustes, contar } from '../ajustes.js';
import { mic, Mistura, acordar, darNota } from '../audio.js';
import { Palco } from '../palco.js';
import { sala } from '../sala.js';
import { lembreteDiscord, pedirPapagaio } from './sala.js';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
export function telaPapagaio() {
  const cena = sala.cena, tela = h('main.papagaio'), palco = new Palco();
  let est = null, visto = '', dono = null, passo = '', vez = 0, morto = false, mist = null, raf, boca = null, contou = false;
  const placar = h('aside.turma'), aviso = h('div.grito'), osd = h('div.osd'), fala = h('p.fala'), quem = h('div.vez'), acoes = h('div.acoes');
  const P = (id) => sala.estado?.players.find((p) => p.id === id), G = () => sala.estado.pg;
  const vivo = (n) => n === vez && !morto;
  function pontos() {
    if (!sala.estado?.pg) return; est?.jogadores(sala.estado.players.filter((p) => p.on || G().soma[p.id]), G().soma);
    put(placar, [...sala.estado.players].sort((a, b) => (G().soma[b.id] || 0) - (G().soma[a.id] || 0)).map((p) => h('div.pessoa', { class: p.on ? '' : 'fora' }, avatar(p, 46), h('div', h('b', p.name), h('small', G().etapa === 'ouvir' ? (G().notas[p.id] ? 'Já imitou' : 'Imitando…') : '')), h('strong.pts', G().soma[p.id] || 0))), G().etapa === 'ouvir' && lembreteDiscord());
  }
  const tocar = (de, ate, voz, fundo) => new Promise((ok) => { mist = new Mistura(cena, { voz, fundo }); mist.tocar(de, ate); palco.tocar(() => mist?.t ?? 0); mist.fim = ok; });
  function calar() { const m = mist; mist = null; m?.parar(); palco.parar(); m?.fim?.(); }
  async function rodada() {
    const n = ++vez, l = cena.lines[G().falas[G().r]], ini = l.times[0], fim = ini + l.dur; calar(); est?.modo('plateia');
    put(acoes); put(quem, h('span', `Fala ${G().r + 1} de ${G().falas.length}`)); fala.textContent = l.caption || 'Só no ouvido, sem legenda';
    try { await acordar(); await mic.abrir(); } catch { toast('Sem microfone não tem como imitar. Libere no cadeado da barra de endereço.', 'erro'); }
    if (!vivo(n)) return;
    for (let k = 0; k < 2; k++) { aviso.textContent = k ? 'De novo' : 'Escuta'; osd.textContent = 'PLAY'; await palco.preparar(ini); if (!vivo(n)) return; setTimeout(() => { if (vivo(n)) aviso.textContent = ''; }, 700); await tocar(ini, fim + .25, (x) => x === l ? 'original' : null, .4); if (!vivo(n)) return; }
    for (const c of ['3', '2', '1']) { aviso.textContent = c; await pausa(600); if (!vivo(n)) return; }
    aviso.textContent = 'Imita!'; osd.textContent = 'REC'; tela.classList.add('rec', 'valendo'); await palco.preparar(ini); if (!vivo(n)) return;
    mic.gravar(); est?.gravando(sala.pid, true); dono = 'mic'; setTimeout(() => { if (vivo(n)) aviso.textContent = ''; }, 500);
    await tocar(ini - .15, fim + .5, () => null, 0); tela.classList.remove('rec', 'valendo'); osd.textContent = ''; est?.gravando(sala.pid, false); est?.boca(sala.pid, 0); dono = null; if (!vivo(n)) return;
    aviso.textContent = 'Calculando…';
    const pcm = mic.stream ? await mic.cortar(ultimo.noMic(ini - .1), ultimo.noMic(fim + .4)).catch(() => null) : null; let nota = { total: 0, ritmo: 0, tom: 0 };
    if (pcm) { const t = { i: l.i, pcm: pcm.buffer, rate: 24000, offset: -.1, fx: '' }; nota = await darNota(l.buffer, t); if (!vivo(n)) return; if (!sala.anfitriao) sala.takes.set(sala.pid + ':' + l.i, { pid: sala.pid, ...t }); sala.agir({ t: 'take', ...t }); }
    aviso.textContent = 'Foi!'; sala.agir({ t: 'nota', r: G().r, ...nota }); contar('falas');
    if (sala.anfitriao) setTimeout(() => { if (vivo(n)) sala.conferirPapagaio(true); }, 20000);
  }
  let ultimo = null;
  async function mostrar() {
    const n = ++vez, l = cena.lines[G().falas[G().r]], ini = l.times[0]; calar(); aviso.textContent = '';
    for (const [id, nota] of Object.entries(G().notas).sort((a, b) => a[1].total - b[1].total)) {
      const p = P(id); if (!p) continue; const t = sala.takes.get(id + ':' + l.i); boca = avatar(p, 130, 0); est?.modo('foco', id); dono = id;
      const num = h('strong.nota-g', '…'); put(quem, boca, h('div', h('b', p.name), h('small', p.bordao)), num); await palco.preparar(ini); if (!vivo(n)) return;
      if (t) await tocar(ini - .1, ini + l.dur + .4, (x) => x === l ? t : null, .4); else await pausa(700); if (!vivo(n)) return;
      dono = null; est?.boca(id, 0); est?.nota(id, nota.total); num.textContent = nota.total; num.classList.add('bate'); boca.abrir(nota.total / 100); num.after(h('small.det', t ? `Ritmo ${nota.ritmo}, tom ${nota.tom}` : 'Ficou mudo')); await pausa(2100); if (!vivo(n)) return;
    }
    boca = null; dono = null; est?.modo('plateia'); put(quem); put(acoes, sala.anfitriao ? btn(G().r + 1 < G().falas.length ? 'Próxima fala' : 'Ver o pódio', { ic: 'play', kind: 'prim grande', onclick: () => sala.seguirPapagaio() }) : h('p.nota', 'O dono da sala puxa a próxima.'));
  }
  function fim() {
    ++vez; calar(); aviso.textContent = osd.textContent = fala.textContent = ''; const l = [...sala.estado.players].map((p) => [p, G().soma[p.id] || 0]).sort((a, b) => b[1] - a[1]);
    if (!contou && l.length > 1 && l[0][0].id === sala.pid && l[0][1]) contar('trofeus'); contou = true;
    if (est) {
      est.letreiro(l.length > 1 ? 'MAIOR PAPAGAIO' : 'VOCÊ FEZ', l.length > 1 ? l[0][0].name.toUpperCase() : l[0][1] + ' PONTOS'); est.modo('podio'); pontos(); put(quem); tela.classList.add('acabou');
      return put(acoes, fimAcoes());
    }
    put(tela, h('section.podio', h('h1', justa(l.length > 1 ? ['O maior papagaio', 'é ' + l[0][0].name] : ['Você fez', l[0][1] + ' pontos'])),
      h('div.degraus', [1, 0, 2].filter((i) => l[i]).map((i) => h('div', { class: 'd' + (i + 1) }, avatar(l[i][0], i ? 110 : 160, i ? .3 : 1), h('b', l[i][0].name), h('strong', l[i][1])))),
      fimAcoes(true)));
  }
  const fimAcoes = () => sala.anfitriao ? h('div.acoes', btn('Jogar de novo', { ic: 'rotate-ccw', kind: 'prim grande', onclick: pedirPapagaio }), btn('Dublar essa cena', { onclick: () => sala.irPapeis() }), btn('Voltar pra sala', { onclick: () => sala.voltarSala() })) : h('p.nota', 'O dono da sala escolhe o que vem agora.');
  function mudou() { if (!sala.estado?.pg) return; pontos(); const c = G().etapa + G().r; if (c === passo) return; passo = c; if (G().etapa === 'fim') fim(); else pronto.then(() => !morto && passo === c && (G().etapa === 'ouvir' ? rodada() : mostrar())); }
  function quadro() {
    if (morto) return; if (mist) { ultimo = mist; const a = mist.nivel(); if (boca) boca.abrir(a); if (dono) est?.boca(dono === 'mic' ? sala.pid : dono, dono === 'mic' ? Math.min(1, mic.nivel * 2.2) : a); if (mist.t >= mist.ate) calar(); }
    est?.quadro(performance.now(), !!mist || !visto || performance.now() - visto < 400); if (mist) visto = performance.now();
    raf = requestAnimationFrame(quadro);
  }
  const estudio = h('div.estudio'), pe = h('div.pe-estudio', fala, acoes); tela.append(estudio); estudio.append(quem, osd, aviso, pe, placar);
  // O 3D só é baixado aqui. Se a placa de vídeo não aguentar, fica a versão plana.
  const tres = document.fonts.load('900 20px Anybody').then(() => import('../estudio3d.js')).then(({ Estudio }) => { if (morto) return; est = new Estudio(palco.canvas); est.por(estudio); tela.classList.add('tres'); pontos(); }).catch((e) => { console.info('Papagaio sem 3D:', e.message); if (!morto) { est = null; estudio.prepend(palco.canvas); } });
  const pronto = Promise.all([palco.abrir(cena).catch((e) => toast(e.message, 'erro')), tres]);
  sala.addEventListener('mudou', mudou); tela.sair = () => { morto = true; vez++; cancelAnimationFrame(raf); calar(); est?.fechar(); palco.fechar(); mic.fechar(); sala.removeEventListener('mudou', mudou); };
  quadro(); mudou(); return tela;
}
