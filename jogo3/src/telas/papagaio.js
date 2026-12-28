// Modo Papagaio: ouve, imita e leva nota. Todo mundo grava a mesma fala ao mesmo tempo.
import { h, btn, avatar, toast, put, justa, modal } from '../ui.js';
import { player } from './papagaio-player.js';
import { ajustes, salvar, contar } from '../ajustes.js';
import { ctx, mic, Mistura, acordar, darNota } from '../audio.js';
import { Palco } from '../palco.js';
import { sala } from '../sala.js';
import { abrirModos } from './modos.js';
import { botaoFilme } from '../filme.js';
import { laco, leve, pesou, marcar, semPlaca } from '../leve.js';
import { lembreteDiscord, pedirPapagaio } from './sala.js';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
export function telaPapagaio() {
  const cena = sala.cena, tela = h('main.papagaio'), palco = new Palco();
  let est = null, visto = '', dono = null, passo = '', vez = 0, morto = false, mist = null, raf, boca = null, contou = false, filme = null; const trechos = [];
  const placar = h('aside.turma'), aviso = h('div.grito'), osd = h('div.osd'), fala = h('p.fala'), quem = h('div.vez'), trilho = player(), acoes = h('div.acoes');
  const P = (id) => sala.estado?.players.find((p) => p.id === id), G = () => sala.estado.pg;
  const vivo = (n) => n === vez && !morto;
  function pontos() {
    if (!sala.estado?.pg) return; est?.jogadores(sala.estado.players.filter((p) => p.on || G().soma[p.id]), G().soma);
    put(placar, [...sala.estado.players].sort((a, b) => (G().soma[b.id] || 0) - (G().soma[a.id] || 0)).map((p) => h('div.pessoa', { class: p.on ? '' : 'fora' }, avatar(p, 46), h('div', h('b', p.name), h('small', G().etapa === 'ouvir' ? (G().notas[p.id] ? 'Já imitou' : 'Imitando…') : '')), h('strong.pts', G().soma[p.id] || 0))), G().etapa === 'ouvir' && lembreteDiscord());
  }
  const tocar = (de, ate, voz, fundo, comVideo = true) => new Promise((ok) => { mist = new Mistura(cena, { voz, fundo }); mist.tocar(de, ate); if (comVideo) palco.tocar(() => mist?.t ?? 0); mist.fim = ok; });
  function calar() { trilho.agulha(null); const m = mist; mist = null; m?.parar(); palco.parar(); m?.fim?.(); }
  async function rodada() {
    const n = ++vez, l = cena.lines[G().falas[G().r]], ini = l.times[0], fim = ini + l.dur; calar(); enviei = false; aviso.textContent = ''; est?.modo('plateia');
    put(acoes); put(quem, h('span', `Fala ${G().r + 1} de ${G().falas.length}`)); fala.textContent = l.caption || 'Só no ouvido, sem legenda';
    try { await acordar(); await mic.abrir(); } catch { toast('Sem microfone não tem como imitar. Libere no cadeado da barra de endereço.', 'erro'); }
    if (!vivo(n)) return;
    trilho.hidden = false; tela.classList.remove('acabou'); trilho.fala(l);
    for (let k = 0; k < 2; k++) { trilho.passo(0, k ? 'De novo, pra decorar' : 'Só escuta, ainda não fala'); osd.textContent = 'PLAY'; await palco.preparar(ini); if (!vivo(n)) return; await tocar(ini, fim + .25, (x) => x === l ? 'original' : null, .4); if (!vivo(n)) return; await pausa(k ? 200 : 900); if (!vivo(n)) return; }
    if (!await pensar(n, l, ini, fim)) return;
    // A contagem anda no mesmo relógio do som: o 3, 2, 1 cai sempre certinho no começo da fala.
    trilho.passo(1, 'Fala quando a linha começar a andar'); osd.textContent = ''; await palco.preparar(ini); if (!vivo(n)) return;
    mic.gravar(); const toque = tocar(ini - 3, fim + .5, () => null, 0, false), m = mist; let valendo = false; for (let k = 0; k < 4; k++) bipe(m.zero + k, k === 3 ? 0 : 520);
    trilho.gravando(m, ini); vigia = () => {
      const f = m.t - ini; if (f < 0) { const c = String(Math.min(3, Math.ceil(-f))); if (aviso.textContent !== c) { aviso.textContent = c; aviso.classList.remove('pulsa'); void aviso.offsetWidth; aviso.classList.add('pulsa'); } }
      else if (!valendo) { valendo = true; aviso.textContent = ''; trilho.passo(2, 'Fala agora!'); osd.textContent = 'REC'; est?.gravando(sala.pid, true); dono = 'mic'; palco.tocar(() => m.t); }
    };
    await toque; vigia = null; trilho.gravando(null); aviso.textContent = ''; osd.textContent = ''; est?.gravando(sala.pid, false); est?.boca(sala.pid, 0); dono = null; if (!vivo(n)) return;
    trilho.passo(3, 'Calculando sua nota');
    const pcm = mic.stream ? await mic.cortar(ultimo.noMic(ini - .1), ultimo.noMic(fim + .4)).catch(() => null) : null; let nota = { total: 0, ritmo: 0, tom: 0 };
    if (pcm) { const t = { i: l.i, pcm: pcm.buffer, rate: 24000, offset: -.1, fx: '', cru: !ajustes.limpaMic }; nota = await darNota(l.buffer, t); if (!vivo(n)) return; if (!sala.anfitriao) sala.takes.set(sala.pid + ':' + l.i, { pid: sala.pid, ...t }); sala.agir({ t: 'take', ...t }); }
    enviei = true; esperando(); sala.agir({ t: 'nota', r: G().r, ...nota }); contar('falas');
    if (sala.anfitriao) setTimeout(() => { if (vivo(n)) sala.conferirPapagaio(true); }, 45000); // quem ouviu de novo três vezes ainda chega a tempo
  }
  // Tempo pra decorar: até 10 s, dá pra ouvir de novo (a contagem espera) ou ir antes. Só depois vem o 3, 2, 1.
  let atalho = null;
  const pensar = (n, l, ini, fim) => new Promise((ok) => {
    let falta = 10, ouvindo = false, vezes = 0, id = 0; const dizer = () => trilho.passo(1, ouvindo ? 'Ouvindo de novo, a contagem espera' : `Pensa em como vai fazer. Começa em ${falta} s`);
    const acabar = () => { if (!id) return; clearInterval(id); id = 0; atalho = null; if (vivo(n)) put(acoes); ok(vivo(n)); };
    const bVai = btn('Já sei, valendo!', { ic: 'play', kind: 'prim grande', key: 'Espaço', onclick: () => !ouvindo && acabar() });
    const bOuvir = btn('Ouvir de novo', { ic: 'repetir', key: 'O', onclick: async () => {
      if (ouvindo || vezes >= 3) return; vezes++; ouvindo = true; bVai.disabled = bOuvir.disabled = true; dizer(); await palco.preparar(ini); if (vivo(n)) await tocar(ini, fim + .25, (x) => x === l ? 'original' : null, .4);
      if (!vivo(n)) return acabar(); ouvindo = false; falta = Math.max(falta, 5); bVai.disabled = false; bOuvir.disabled = vezes >= 3; dizer();
    } });
    osd.textContent = ''; put(acoes, bVai, bOuvir); dizer(); atalho = { ' ': bVai, o: bOuvir };
    id = setInterval(() => { if (!vivo(n)) return acabar(); if (ouvindo) return; if (--falta <= 0) acabar(); else dizer(); }, 1000);
  });
  const tecla = (e) => { const b = atalho?.[e.key.toLowerCase()]; if (!b || e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.target.matches?.('input,select,textarea') || document.querySelector('dialog[open]')) return; e.preventDefault(); if (!b.disabled) b.click(); }; addEventListener('keydown', tecla);
  let ultimo = null, vigia = null, enviei = false;
  const bipe = (quando, hz) => { if (!hz) return; const c = ctx(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(.0001, quando); g.gain.exponentialRampToValueAtTime(.16 * ajustes.volume + .0001, quando + .01); g.gain.exponentialRampToValueAtTime(.0001, quando + .13); o.connect(g).connect(c.destination); o.start(quando); o.stop(quando + .15); };
  function esperando() { if (!enviei || G()?.etapa !== 'ouvir') return; const f = sala.estado.players.filter((p) => p.on && !G().notas[p.id] && p.id !== sala.pid).map((p) => p.name); trilho.passo(3, f.length ? 'Gravado. Falta ' + (f.length > 2 ? f.length + ' pessoas' : f.join(' e ')) : 'Gravado. Lá vêm as notas'); }
  const parar = btn('Parar o Papagaio', { kind: 'mini', onclick: () => { const m = modal('Parar o Papagaio?', h('div', h('p', 'Para pra todo mundo da sala.'), h('div.acoes', btn('Voltar pra sala', { kind: 'prim', onclick: () => { m.close(); sala.voltarSala(); } }), btn('Ver o pódio', { onclick: () => { m.close(); sala.acabarPapagaio(); } }), btn('Continuar jogando', { onclick: () => m.close() })))); } });
  async function mostrar() {
    const n = ++vez, l = cena.lines[G().falas[G().r]], ini = l.times[0]; calar(); vigia = null; aviso.textContent = ''; trilho.fala(l); fala.textContent = l.caption || '';
    for (const [id, nota] of Object.entries(G().notas).sort((a, b) => a[1].total - b[1].total)) {
      const p = P(id); if (!p) continue; const t = sala.takes.get(id + ':' + l.i); if (t) guardar(l, p, t, nota.total); boca = avatar(p, 130, 0); est?.modo('foco', id); dono = id; trilho.passo(3, t ? 'Como ficou: ' + p.name : p.name + ' ficou mudo'); trilho.take(t);
      const num = h('strong.nota-g', '…'); put(quem, boca, h('div', h('b', p.name), h('small', p.bordao)), num); await palco.preparar(ini); if (!vivo(n)) return;
      if (t) await tocar(ini - .1, ini + l.dur + .4, (x) => x === l ? t : null, .4); else await pausa(700); if (!vivo(n)) return;
      dono = null; est?.boca(id, 0); est?.nota(id, nota.total); num.textContent = nota.total; num.classList.add('bate'); boca.abrir(nota.total / 100); num.after(h('small.det', t ? `Ritmo ${nota.ritmo}, tom ${nota.tom}` : 'Ficou mudo')); await pausa(2100); if (!vivo(n)) return;
    }
    boca = null; dono = null; est?.modo('plateia'); put(quem); puxar();
  }
  // Os takes somem a cada fala nova, então o vídeo da partida junta os trechos conforme eles aparecem.
  function guardar(linha, p, voz, nota) { if (!trechos.some((x) => x.linha === linha)) trechos.push({ linha, voz: 'original', p: null, nome: 'Original', papel: `Fala ${G().r + 1}`, dur: linha.dur + .4 }); trechos.push({ linha, voz, p, nome: p.name, papel: `Nota ${nota}`, dur: linha.dur + .6 }); }
  const baixar = () => trechos.length ? filme ||= botaoFilme(() => ({ cena, trechos, modo: 'Papagaio', item: sala.estado.pack })) : null;
  const puxar = () => { puxou = true; put(acoes, sala.anfitriao ? btn(G().r + 1 < G().falas.length ? 'Próxima fala' : 'Ver o pódio', { ic: 'play', kind: 'prim grande', onclick: () => sala.seguirPapagaio() }) : h('p.nota', 'O dono da sala puxa a próxima.')); };
  let puxou = false, eraDono = sala.anfitriao;
  function fim() { enviei = false; vigia = null; trilho.hidden = true; parar.hidden = true;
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
  const fimAcoes = () => sala.anfitriao ? h('div.acoes', btn('Jogar de novo', { ic: 'rotate-ccw', kind: 'prim grande', onclick: pedirPapagaio }), btn('Outro modo', { onclick: abrirModos }), baixar(), btn('Voltar pra sala', { onclick: () => sala.voltarSala() })) : h('div.acoes', baixar(), h('p.nota', 'O dono da sala escolhe o que vem agora.'));
  function mudou() { if (!sala.estado?.pg) return; pontos(); esperando(); parar.hidden = !sala.anfitriao || G().etapa === 'fim'; const c = G().etapa + G().r; if (c === passo) { if (eraDono !== sala.anfitriao) { eraDono = sala.anfitriao; if (G().etapa === 'fim') { if (est) put(acoes, fimAcoes()); } else if (puxou) puxar(); } return; } passo = c; puxou = false; eraDono = sala.anfitriao; if (G().etapa === 'fim') fim(); else pronto.then(() => !morto && passo === c && (G().etapa === 'ouvir' ? rodada() : mostrar())); }
  function quadro() {
    if (mist) { ultimo = mist; vigia?.(); trilho.agulha(mist.t - cena.lines[G()?.falas[G().r]]?.times[0]); const a = mist.nivel(); if (boca) boca.abrir(a); if (dono) est?.boca(dono === 'mic' ? sala.pid : dono, dono === 'mic' ? Math.min(1, mic.nivel * 2.2) : a); if (mist.t >= mist.ate) calar(); }
    trilho.quadro(); est?.quadro(performance.now(), !!mist || !visto || performance.now() - visto < 400); if (mist) visto = performance.now();
  }
  const b3d = btn('Ligar o 3D', { kind: 'mini liga-3d', title: 'O 3D está desligado neste PC', onclick: () => { salvar({ desempenho: 'cheio' }); marcar(); ligar3d(); } });
  const estudio = h('div.estudio'), cenario = h('div.cenario'), pe = h('div.pe-estudio', trilho, fala, h('div.linha-pe', acoes, b3d, parar)); tela.append(estudio); estudio.append(cenario, pe); cenario.append(quem, osd, aviso, placar); mic.ouvintes.add(trilho.ouvinte);
  // O 3D só é baixado aqui. Se a placa de vídeo não aguentar, fica a versão plana.
  const plano = () => { est = null; tela.classList.remove('tres'); cenario.prepend(palco.canvas); b3d.hidden = false; };
  async function ligar3d() {
    if (est) return; b3d.hidden = true;
    try {
      await document.fonts.load('900 20px Anybody'); const { Estudio } = await import('../estudio3d.js'); if (morto || est) return;
      const e = new Estudio(palco.canvas); est = e; palco.canvas.remove(); e.por(cenario); tela.classList.add('tres'); pontos();
      const cair = (motivo) => { if (est !== e || morto) return; e.fechar(); plano(); toast(motivo); };
      // Quem marcou "Completo" escolheu ficar com o 3D, mesmo lento.
      if (ajustes.desempenho !== 'cheio') e.desistir = () => { pesou(); cair('Tirei o 3D porque o PC não estava dando conta. Dá pra ligar de novo no botão.'); };
      e.canvas.addEventListener('webglcontextlost', () => cair('A placa de vídeo soltou o 3D. Dá pra ligar de novo no botão.'));
    } catch (e) { console.info('Papagaio sem 3D:', e.message); if (morto) return; est = null; plano(); if (ajustes.desempenho === 'cheio') toast(semPlaca() ? 'Seu navegador está sem aceleração de hardware. Ligue em Configurações do navegador, Sistema, e reinicie ele.' : 'O 3D não abriu neste navegador.', 'erro'); }
  }
  const tres = leve() ? Promise.resolve(plano()) : ligar3d();
  const pronto = Promise.all([palco.abrir(cena).catch((e) => toast(e.message, 'erro')), tres]);
  sala.addEventListener('mudou', mudou); tela.sair = () => { removeEventListener('keydown', tecla); mic.ouvintes.delete(trilho.ouvinte); morto = true; vez++; filme?.parar(); raf?.(); calar(); est?.fechar(); palco.fechar(); mic.fechar(); sala.removeEventListener('mudou', mudou); };
  raf = laco(() => leve() ? 30 : 60, quadro); mudou(); return tela;
}
