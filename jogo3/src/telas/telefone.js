// Telefone sem fio: ouve quem veio antes, imita e passa pra frente. No fim a sala ouve cada corrente inteira.
import { h, btn, put, toast, perguntar, avatar, icon, plural } from '../ui.js';
import { ctx, mic, Mistura, acordar, bufferDoTake } from '../audio.js';
import { ajustes, contar } from '../ajustes.js';
import { onda } from '../player.js';
import { Palco } from '../palco.js';
import { sala } from '../sala.js';
import { laco, leve } from '../leve.js';
import { quemGrava, correnteDe, chaveDo, numeroDo, anterior, elosDe, aparar } from '../modos.js';
import { ligarMic } from './microfone.js';
import { abrirConfig } from './config.js';
import { lembreteDiscord } from './sala.js';
import { abrirModos } from './modos.js';
import { rostoDe } from './perfil.js';
import { botaoFilme } from '../filme.js';

const ESCUTAS = 2, pausa = (ms) => new Promise((r) => setTimeout(r, ms));

export function telaTelefone() {
  const cena = sala.cena, tela = h('main.telefone'), turma = h('aside.turma'), centro = h('section.linha-fone'), palco = new Palco(), G = () => sala.estado?.tel, P = (id) => sala.estado?.players.find((p) => p.id === id);
  let morto = false, vez = 0, passo = '', filme = null, raf, boca = null, som = null, mist = null, parte = null;
  const vivo = (n) => n === vez && !morto;

  function lateral() {
    const g = G(), s = sala.estado; if (!g) return;
    put(turma, s.players.map((p) => { const c = correnteDe(g, p.id), fez = c >= 0 && g.feitos[c + ':' + g.r];
      return h('div.pessoa', { class: (p.on ? '' : 'fora') + (g.etapa === 'gravar' && fez ? ' ok' : ''), 'data-pid': p.id }, rostoDe(p, 38), h('div', h('b', p.name), h('small', g.etapa !== 'gravar' ? '' : c < 0 ? 'Entra na próxima' : fez ? 'Já passou' : 'Na linha…')), g.etapa === 'gravar' && fez ? icon('check', 18) : null); }), g.etapa === 'gravar' && lembreteDiscord());
  }
  // ---------- som ----------
  /** Toca um som solto e espera acabar. Devolve falso se foi interrompido. */
  function soar(buffer, anda = () => {}) {
    calar(); const c = ctx(), s = c.createBufferSource(), g = c.createGain(), a = c.createAnalyser(), d = new Float32Array(512); a.fftSize = 512; g.gain.value = ajustes.volume; s.buffer = buffer; s.connect(a).connect(g).connect(c.destination); const t0 = c.currentTime; s.start();
    return new Promise((ok) => { som = { fim: (certo) => { som = null; try { s.stop(); } catch { /* já parou */ } g.disconnect(); anda(0); ok(!!certo); }, quadro: () => { a.getFloatTimeDomainData(d); let x = 0; for (const v of d) x += v * v; boca?.abrir(Math.min(1, Math.sqrt(x / 512) * 5)); anda(Math.min(1, (c.currentTime - t0) / buffer.duration)); } }; const este = som; s.onended = () => { if (som === este) este.fim(true); }; });
  }
  function calar() { som?.fim(false); const m = mist; mist = null; if (m) { m.parar(); palco.parar(); m.acabou?.(false); } boca?.abrir(0); }

  // ---------- gravar ----------
  function rodada() {
    const n = ++vez, g = G(), r = g.r, c = correnteDe(g, sala.pid); calar(); parte = null; boca = null;
    const espera = () => {
      const devendo = sala.estado.players.filter((p) => correnteDe(g, p.id) >= 0 && !G().feitos[correnteDe(g, p.id) + ':' + r]), falta = devendo.filter((p) => p.on), caiu = devendo.filter((p) => !p.on);
      put(centro, h('div.espera', avatar(sala.eu, 130), h('h1', c < 0 ? 'O telefone já está tocando' : 'Passou pra frente'), h('p', c < 0 ? 'Você entra na próxima. Daqui a pouco dá pra ouvir com eles no que deu.' : falta.length ? 'Falta ' + falta.map((p) => p.name).join(', ') + '.' : caiu.length ? caiu.map((p) => p.name).join(', ') + ' caiu. Se não voltar em alguns segundos, a corrente segue sem.' : 'Todo mundo gravou.'),
        sala.anfitriao && falta.length ? btn('Seguir sem esperar', { onclick: async () => { if (await perguntar('Seguir sem esperar?', `${falta.map((p) => p.name).join(', ')} fica de fora desta rodada, e a corrente pula pra próxima pessoa.`, 'Seguir', 'Esperar mais') && sala.estado?.tel?.r === r) sala.conferirTelefone(true); } }) : null));
    };
    if (c < 0 || g.feitos[c + ':' + r]) { parte = { espera, chega: true }; return espera(); }

    const q = anterior(g, c, r), de = q == null ? null : P(quemGrava(g, c, q)), linha = cena.lines[g.falas[c]], chave = q == null ? '' : chaveDo(g, c, q);
    let fase = 'abrindo', restam = ESCUTAS, meu = null, ini = 0, limite = 0;
    const tela1 = onda({ ir: () => {}, altura: 72 }), titulo = h('h1'), texto = h('p'), erro = h('div.aviso-mic', { hidden: true }), nivel = h('i'); tela1.tabIndex = -1; tela1.setAttribute('aria-hidden', 'true'); boca = de ? avatar(de, 150, 0) : null;
    const bOuvir = btn('Ouvir', { ic: 'play', key: 'O', onclick: () => ouvir() }), bRec = h('button.rec', { type: 'button', onclick: () => fase === 'rec' ? parar() : gravar() }), bMeu = btn('Minha gravação', { ic: 'headphones', key: 'P', onclick: () => minha() }), bVai = btn('Passar pra frente', { ic: 'arrow-right', kind: 'prim grande', key: 'Enter', onclick: () => mandar() });
    const original = () => { if (q == null) return linha.buffer; const t = sala.takes.get(chave); return t && bufferDoTake(t); };
    function pintar() {
      const ocupado = fase === 'rec' || fase === 'salvando' || fase === 'abrindo';
      titulo.textContent = fase === 'rec' ? 'Sua vez, imita!' : meu ? 'Ficou bom?' : de ? `${de.name} te ligou` : 'Você começa a corrente';
      texto.textContent = fase === 'abrindo' ? 'Esperando a gravação chegar…' : fase === 'rec' ? 'Aperte de novo quando terminar.' : meu ? 'Ouça, grave de novo ou passe pra frente.' : de ? 'Imite o que você entendeu, do jeito que entendeu.' : 'Essa é a fala original. Só você ouve ela agora.';
      put(bRec, fase === 'rec' ? icon('square', 26) : meu ? icon('rotate-ccw', 26) : h('span.bola'), fase === 'rec' ? 'Parar' : meu ? 'Regravar' : 'Gravar', h('kbd', 'Espaço')); bRec.classList.toggle('on', fase === 'rec'); bRec.disabled = fase === 'abrindo' || fase === 'salvando';
      bOuvir.querySelector('span').textContent = restam ? `Ouvir (${restam})` : 'Acabaram as escutas'; bOuvir.disabled = ocupado || !restam; bMeu.disabled = ocupado || !meu; bVai.hidden = !meu; bVai.disabled = ocupado;
    }
    async function ouvir() {
      if (fase !== 'livre' || !restam || som) return; const b = original(); if (!b) return; await acordar(); if (!vivo(n) || fase !== 'livre' || som) return;
      restam--; tela1.dados(b); pintar(); await soar(b, (x) => tela1.pos(x));
    }
    async function minha() { if (fase !== 'livre' || !meu) return; const b = bufferDoTake(meu); tela1.dados(b); await soar(b, (x) => tela1.pos(x)); }
    async function abrirMic() { const e = await ligarMic(); if (!vivo(n)) return false; erro.hidden = !e; if (e) put(erro, h('p', e), btn('Tentar de novo', { kind: 'mini prim', onclick: abrirMic }), btn('Escolher microfone', { kind: 'mini', onclick: () => abrirConfig({ aba: 'Som' }) })); return !e; }
    async function gravar() {
      if (fase !== 'livre') return; calar(); fase = 'salvando'; pintar(); await acordar(); const ok = mic.vivo || await abrirMic(); if (!vivo(n)) return; if (!ok) { fase = 'livre'; return pintar(); }
      mic.gravar(); ini = ctx().currentTime + .03; limite = Math.min(12, (original()?.duration || 3) * 1.5 + 2); fase = 'rec'; pintar();
    }
    async function parar() {
      if (fase !== 'rec') return; const fim = ctx().currentTime; fase = 'salvando'; pintar(); await pausa(120);
      const cru = await mic.cortar(ini, Math.max(ini + .05, fim)).catch(() => null); if (!vivo(n)) return; const pcm = cru && aparar(cru, 24000, mic.silencio); fase = 'livre';
      if (!pcm) toast('Não ouvi nada. Tente mais perto do microfone.', 'erro', ['Ver microfone', () => abrirConfig({ aba: 'Som' })]); else { meu = { pid: sala.pid, i: numeroDo(c, r), pcm: pcm.buffer, rate: 24000, offset: 0, fx: '', aj: null, cru: !ajustes.limpaMic }; tela1.dados(bufferDoTake(meu)); }
      pintar();
    }
    function mandar() {
      if (fase !== 'livre' || !meu) return; calar(); sala.takes.set(chaveDo(g, c, r), meu);
      if (!parte.avisar()) return toast('A conexão caiu. Assim que voltar eu mando.', 'erro'); contar('falas');
    }
    parte = { espera, chega: false, avisar: () => { if (!sala.takes.has(chaveDo(g, c, r))) return false; const { ...t } = sala.takes.get(chaveDo(g, c, r)); return sala.agir({ ...t, t: 'take' }) && sala.agir({ t: 'tel-pronto', r }); },
      quadro: () => { nivel.style.width = Math.min(100, mic.nivel * 130) + '%'; if (fase === 'rec') { const t = ctx().currentTime - ini; tela1.pos(Math.min(1, Math.max(0, t / limite))); if (t >= limite) parar(); } },
      tecla: (k) => ({ ' ': () => fase === 'rec' ? parar() : gravar(), o: ouvir, p: minha, enter: mandar })[k] };
    put(centro, h('div.rotulo', h('span', `Rodada ${r + 1} de ${g.ordem.length}`), h('div.medidor', { title: 'Seu microfone' }, 'Mic', h('span', nivel))), boca || h('div.fone', icon('telefone', 54)), titulo, texto, erro, tela1, h('div.controles', bOuvir, bRec, bMeu), bVai);
    pintar();
    (async () => {
      const pronto = abrirMic(); // a gravação da pessoa anterior pode chegar um pouco depois do aviso de rodada nova
      for (let i = 0; i < 100 && vivo(n) && !original(); i++) await pausa(100); if (!vivo(n)) return;
      if (!original()) toast('A gravação anterior não chegou. Peça pro dono seguir sem esperar.', 'erro'); await pronto; if (!vivo(n) || !original()) return;
      fase = 'livre'; tela1.dados(original()); pintar(); await pausa(500); if (vivo(n) && ctx().state === 'running' && !meu && fase === 'livre' && restam === ESCUTAS) ouvir();
    })();
  }

  // ---------- ouvir no que deu ----------
  function revelar() {
    const n = ++vez, g = G(), c = g.c, l = cena.lines[g.falas[c]], ini = l.times[0], A = sala.anfitriao; calar(); boca = null; mic.fechar(); let agora = -1, fim = false;
    const elos = [{ nome: 'Original', voz: 'original', dur: l.dur }, ...elosDe(g, c).map((r) => { const id = quemGrava(g, c, r), t = sala.takes.get(chaveDo(g, c, r)), p = P(id); return { p, nome: p?.name || 'Quem saiu', voz: t, dur: t ? bufferDoTake(t).duration : 0 }; })];
    const cartoes = elos.map((e, k) => { e.cara = e.p ? avatar(e.p, 76, 0) : h('div.fone', icon('play', 30)); return h('button.elo', { type: 'button', disabled: !e.voz, title: 'Ouvir ' + e.nome, onclick: () => tocarDe(k, true) }, e.cara, h('b', e.nome)); }), era = h('p.era'), acoes = h('div.acoes');
    const pinta = () => { cartoes.forEach((b, k) => { b.classList.toggle('toca', k === agora); b.classList.toggle('foi', fim || k < agora); }); era.textContent = fim && l.caption ? `Era pra ser: ${l.caption}` : ''; };
    async function tocarDe(k0, so) {
      const v = ++vez; calar(); await acordar(); if (!vivo(v)) return;
      for (let k = k0; k < (so ? k0 + 1 : elos.length); k++) {
        const e = elos[k]; if (!e.voz) continue; agora = k; pinta(); await palco.preparar(ini); if (!vivo(v)) return; boca = e.p ? e.cara : null;
        const certo = await new Promise((ok) => { const m = mist = new Mistura(cena, { voz: (x) => x === l ? e.voz : null, fundo: .25 }); m.acabou = ok; m.tocar(ini, ini + e.dur + .15); palco.tocar(() => m.t); }); boca?.abrir(0); boca = null; if (!certo || !vivo(v)) return; await pausa(so ? 0 : 450); if (!vivo(v)) return;
      }
      if (!so) fim = true; agora = -1; pinta();
    }
    const botoes = () => put(acoes, btn('Ouvir de novo', { ic: 'rotate-ccw', onclick: () => { fim = false; tocarDe(0); } }), c + 1 === g.falas.length && (filme ||= botaoFilme(partida)), sala.anfitriao ? c + 1 < g.falas.length ? btn('Próxima corrente', { ic: 'ff', kind: 'prim', onclick: () => sala.irCorrente(c + 1) }) : [btn('Jogar de novo', { ic: 'play', kind: 'prim', onclick: () => sala.estado.players.filter((p) => p.on).length < 3 ? toast('Precisa de 3 pessoas na sala.') : sala.irTelefone() }), btn('Outro modo', { onclick: abrirModos }), btn('Voltar pra sala', { onclick: () => sala.voltarSala() })] : h('p.nota', c + 1 < g.falas.length ? 'O dono da sala puxa a próxima.' : 'O dono da sala escolhe o que vem agora.'));
    parte = { botoes }; botoes();
    put(centro, h('div.rotulo', h('h1', `Corrente ${c + 1} de ${g.falas.length}`), h('span', plural(elos.length - 1, 'pessoa', 'pessoas'))), h('div.moldura', palco.canvas), h('div.elos', cartoes.flatMap((b, k) => k ? [icon('arrow-right', 18), b] : [b])), era, acoes); pinta();
    pronto.then(async () => { if (!vivo(n)) return; for (let i = 0; i < 50 && vivo(n) && elos.some((e) => !e.voz); i++) { if (i === 0) await pausa(300); else await pausa(100); elos.forEach((e, k) => { if (!e.voz) { const r = elosDe(g, c)[k - 1], t = sala.takes.get(chaveDo(g, c, r)); if (t) { e.voz = t; e.dur = bufferDoTake(t).duration; cartoes[k].disabled = false; } } }); } if (vivo(n)) tocarDe(0); });
  }

  /** A partida inteira pro vídeo: cada corrente do original até a última pessoa. */
  function partida() {
    const g = G(), trechos = g.falas.flatMap((f, c) => { const linha = cena.lines[f], onde = `Corrente ${c + 1}`;
      return [{ linha, voz: 'original', p: null, nome: 'Original', papel: onde, dur: linha.dur + .4 }, ...elosDe(g, c).flatMap((r) => { const id = quemGrava(g, c, r), p = P(id), voz = sala.takes.get(chaveDo(g, c, r)); return voz ? [{ linha, voz, p, nome: p?.name || 'Quem saiu', papel: onde, dur: bufferDoTake(voz).duration + .4 }] : []; })]; });
    return { cena, trechos, modo: 'Telefone sem fio', item: sala.estado.pack };
  }
  function mudou() {
    const g = G(); if (!g || sala.estado.fase !== 'telefone') return; lateral(); const k = g.etapa === 'gravar' ? 'g' + g.r : 'o' + g.c;
    if (k !== passo) { passo = k; return g.etapa === 'gravar' ? rodada() : revelar(); }
    if (g.etapa === 'ouvir') return parte?.botoes?.();
    const c = correnteDe(g, sala.pid); if (parte?.chega || (c >= 0 && g.feitos[c + ':' + g.r])) { if (!parte.chega) { calar(); parte.chega = true; } parte.espera(); }
  }
  const quadro = () => { som?.quadro(); parte?.quadro?.(); if (mist) { boca?.abrir(mist.nivel()); if (mist.t >= mist.ate) { const m = mist; mist = null; m.parar(); palco.parar(); m.acabou(true); } } };
  const tecla = (e) => { if (e.ctrlKey || e.altKey || e.metaKey || e.repeat || !parte?.tecla || parte.chega || e.target.matches('input,select,textarea') || document.querySelector('dialog[open]')) return; const f = parte.tecla(e.key.toLowerCase()); if (f) { e.preventDefault(); f(); } };
  const voltou = () => { if (parte?.avisar && !parte.chega) parte.avisar(); };
  tela.append(turma, centro); const pronto = palco.abrir(cena).catch((e) => toast(e.message, 'erro'));
  sala.addEventListener('mudou', mudou); sala.addEventListener('voltou', voltou); addEventListener('keydown', tecla); raf = laco(() => leve() ? 30 : 60, quadro);
  tela.sair = () => { morto = true; vez++; filme?.parar(); raf(); calar(); palco.fechar(); mic.fechar(); sala.removeEventListener('mudou', mudou); sala.removeEventListener('voltou', voltou); removeEventListener('keydown', tecla); };
  mudou(); return tela;
}
