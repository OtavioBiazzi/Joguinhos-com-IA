import { h, btn, icon, avatar, toast, put, fmtTime } from '../ui.js';
import { ajustes, salvar, contar } from '../ajustes.js';
import { mic, Mistura, acordar, bufferDoTake, picos, EFEITOS } from '../audio.js';
import { Palco } from '../palco.js';
import { sala } from '../sala.js';
import { filaDeCenas, lembreteDiscord, botaoLado } from './sala.js';

const ANTES = 1.6, FOLGA = .25, SOBRA = .55, N = 220;

export function telaGravar() {
  const cena = sala.cena, usados = new Map(), limite = sala.estado.regras.takes, linhas = sala.linhasDe(sala.pid), meus = new Map(), fx = {};
  const tela = h('main.gravar'), palco = new Palco();
  let i = 0, modo = '', mist = null, raf, vivo = [], ultimo = 0, enviado = false, morto = false, vez = 0;
  const turma = h('aside.turma'), quem = h('span.quem'), contador = h('span'), fala = h('p.fala'), onda = h('canvas.onda', { width: 880, height: 120, title: 'Clique pra ouvir daqui', onclick: (e) => { const l = linhas[i]; ouvir(meus.has(l.i) ? 'meu' : 'original', Math.max(.01, e.offsetX / onda.clientWidth * (l.dur + SOBRA))); } }), tira = h('div.tira', { role: 'tablist', 'aria-label': 'Suas falas' });
  const contagem = h('div.contagem'), osd = h('div.osd'), relogio = h('div.osd.direita'), moldura = h('div.moldura', palco.canvas, contagem, osd, relogio);
  const bOrig = btn('Original', { ic: 'play', key: 'O', onclick: () => ouvir('original') });
  const bRec = h('button.rec', { type: 'button', onclick: () => modo === 'rec' ? pararRec() : gravar() });
  const bMeu = btn('Meu take', { ic: 'headphones', key: 'P', onclick: () => ouvir('meu') });
  const selFx = h('select', { 'aria-label': 'Efeito na voz', onchange: () => { fx[i] = selFx.value; const t = meus.get(linhas[i].i); if (t) meus.set(linhas[i].i, { ...t, fx: selFx.value }); } }, EFEITOS.map(([v, n]) => h('option', { value: v }, n)));
  const nivel = h('i'), bFim = btn('Terminei', { ic: 'check', kind: 'prim grande', onclick: terminar });
  const g = onda.getContext('2d');

  function pessoas() {
    const s = sala.estado; if (!s) return;
    put(turma, botaoLado(), s.players.filter((p) => p.total || p.id === sala.pid).map((p) => h('div.pessoa', { class: (p.pronto ? 'ok' : p.on ? '' : 'fora') + (p.id === sala.pid ? ' eu' : '') }, avatar(p, 38), h('div', h('b', p.name), h('div.barra', h('i', { style: { width: (p.total ? p.feitas / p.total * 100 : 100) + '%' } }))), h('small', p.pronto ? icon('check', 18) : p.total ? `${p.feitas}/${p.total}` : 'Plateia'))),
      linhas.length && !enviado ? h('div.opcoes',
        lembreteDiscord(), h('label.chave', h('input', { type: 'checkbox', checked: ajustes.vozGuia, disabled: !ajustes.fone, onchange: (e) => salvar({ vozGuia: e.target.checked }) }), h('span', h('b', 'Voz guia'), h('small', ajustes.fone ? 'Original baixinho no fone' : 'Precisa estar de fone'))),
        h('label', 'Som de fundo', h('input', { type: 'range', min: 0, max: 1, step: .05, value: String(ajustes.fundo), oninput: (e) => salvar({ fundo: +e.target.value }) }))) : null);
    if (enviado || !linhas.length) espera();
  }
  function espera() {
    const falta = sala.estado.players.filter((p) => p.on && p.total && !p.pronto && p.id !== sala.pid);
    put(centro, h('div.espera', avatar(sala.eu, 150), h('h1', linhas.length ? 'Suas falas estão prontas' : 'Você está na plateia'),
      h('p', falta.length ? 'Ainda gravando: ' + falta.map((p) => p.name).join(', ') : 'Juntando as vozes…'),
      sala.anfitriao && falta.length ? btn('Assistir sem esperar', { ic: 'play', onclick: () => sala.irAssistir() }) : null, filaDeCenas()));
    tira.hidden = true;
  }
  function pintar() {
    if (!linhas.length || enviado) return;
    const l = linhas[i], tem = meus.has(l.i);
    quem.textContent = l.char; contador.textContent = `Fala ${i + 1} de ${linhas.length}`;
    fala.replaceChildren(h('span.cheia', l.caption || '(sem legenda, ouça o original)'), h('span.vazia', { 'aria-hidden': 'true' }, l.caption || '(sem legenda, ouça o original)'));
    moldura.className = 'moldura ' + modo;
    put(bRec, modo === 'rec' ? icon('square', 26) : tem ? icon('rotate-ccw', 26) : h('span.bola'), modo === 'rec' ? 'Parar' : tem ? (limite ? `Regravar (${Math.max(0, limite - (usados.get(l.i) || 0))})` : 'Regravar') : 'Gravar', h('kbd', 'Espaço'));
    bRec.classList.toggle('on', modo === 'rec'); bOrig.disabled = modo === 'rec'; bMeu.disabled = !tem || modo === 'rec'; selFx.disabled = modo === 'rec'; selFx.value = fx[i] || '';
    put(tira, linhas.map((x, k) => h('button', { role: 'tab', 'aria-selected': String(k === i), class: meus.has(x.i) ? 'ok' : '', title: x.caption, disabled: modo === 'rec', onclick: () => trocar(k) }, h('b', fmtTime(x.times[0])), h('span', x.caption || x.char))));
    const aba = tira.children[i]; if (aba) tira.scrollLeft = aba.offsetLeft - (tira.clientWidth - aba.offsetWidth) / 2;
    bFim.hidden = meus.size < linhas.length;
    desenhaOnda();
  }
  const pOrig = new Map();
  function desenhaOnda() {
    const l = linhas[i]; if (!l) return; if (!pOrig.has(l.i)) pOrig.set(l.i, picos(l.buffer.getChannelData(0), N));
    const W = onda.width, H = onda.height, dur = l.dur + SOBRA, px = (t) => t / dur * W, o = pOrig.get(l.i), max = Math.max(.05, ...o);
    g.clearRect(0, 0, W, H);
    const barra = (x, w, v, cor) => { g.fillStyle = cor; const a = Math.max(3, v * H * .92); g.beginPath(); g.rect(x, (H - a) / 2, w, a); g.fill(); };
    for (let k = 0; k < N; k += 2) barra(px(k / N * l.dur), W / N * 1.2 * l.dur / dur, o[k] / max, '#4a4b57');
    const t = meus.get(l.i);
    let v = vivo;
    if (modo !== 'rec' && t) { const b = bufferDoTake(t), p = picos(b.getChannelData(0), N); v = Array.from(p, (x, k) => ({ t: t.offset + k / N * b.duration, v: x })); }
    for (const p of v) if (p.t >= 0 && p.t <= dur) barra(px(p.t), 3.4, p.v, '#ff4326');
    if (mist) { g.fillStyle = '#ff2a1a'; g.fillRect(px(Math.max(0, mist.t - l.times[0])), 0, 3, H); }
  }
  function quadro() {
    if (morto) return;
    nivel.style.width = Math.min(100, mic.nivel * 130) + '%';
    if (mic.stream) turma.querySelector('.eu .avatar')?.abrir(mic.nivel * 1.6);
    osd.textContent = modo === 'rec' ? 'REC' : modo ? 'PLAY' : 'PAUSE'; relogio.textContent = fmtTime(palco.t) + ':' + String(Math.floor(Math.max(0, palco.t) % 1 * 30)).padStart(2, '0');
    if (mist) {
      const l = linhas[i], t = mist.t - l.times[0];
      fala.style.setProperty('--p', Math.max(0, Math.min(1, t / l.dur)) * 100 + '%');
      if (modo === 'rec') { contagem.textContent = t < -.05 ? Math.ceil(-t / (ANTES / 3)) : ''; moldura.classList.toggle('valendo', t >= -.05); }
      desenhaOnda();
      if (mist.t >= mist.ate) modo === 'rec' ? pararRec() : parar();
    }
    raf = requestAnimationFrame(quadro);
  }
  function parar() { vez++; mist?.parar(); mist = null; palco.parar(); modo = ''; contagem.textContent = ''; fala.style.setProperty('--p', '0%'); pintar(); }
  function trocar(k) { if (modo === 'rec') return; if (modo) parar(); i = Math.max(0, Math.min(linhas.length - 1, k)); pintar(); palco.preparar(linhas[i].times[0]); }
  async function ouvir(q, pulo = 0) {
    const era = modo; if (modo === 'rec') return; if (modo) parar(); if (era === q && !pulo) return;
    const l = linhas[i], t = meus.get(l.i); if (q === 'meu' && !t) return;
    await acordar(); modo = q; const minha = ++vez; pintar(); await palco.preparar(l.times[0] + pulo); if (minha !== vez || morto) return;
    mist = new Mistura(cena, { voz: (x) => x === l ? (q === 'meu' ? t : 'original') : null });
    mist.tocar(l.times[0] + pulo, l.times[0] + l.dur + SOBRA); palco.tocar(() => mist?.t ?? 0);
  }
  async function gravar() {
    if (modo === 'rec' || modo === 'salvando' || enviado) return; if (modo) parar();
    if (limite && (usados.get(linhas[i].i) || 0) >= limite) return toast(limite === 1 ? 'Regra da sala: um take só!' : 'Acabaram os takes dessa fala');
    const minha = ++vez;
    try { await acordar(); await mic.abrir(); } catch (e) { return toast(e.name === 'NotAllowedError' ? 'Libere o microfone no cadeado da barra de endereço pra gravar.' : e.message, 'erro'); }
    if (minha !== vez || morto) return;
    const l = linhas[i], ini = l.times[0]; modo = 'rec'; vivo = []; pintar();
    // A cena começa um pouco antes pra pessoa pegar o embalo; no começo do vídeo usa contagem negativa.
    await palco.preparar(Math.max(0, ini - ANTES)); if (minha !== vez || morto) return;
    mic.gravar();
    mist = new Mistura(cena, { fundo: ajustes.fone ? ajustes.fundo : 0, original: .5, voz: (x) => !ajustes.fone ? null : x === l ? (ajustes.vozGuia ? { guia: .25 } : null) : x.char !== l.char || x.times[0] < ini ? 'original' : null });
    mist.tocar(ini - ANTES, ini + l.dur + SOBRA); palco.tocar(() => mist?.t ?? 0);
  }
  async function pararRec() {
    const m = mist, l = linhas[i], fim = Math.min(m?.t ?? 0, l.times[0] + l.dur + SOBRA), ini = l.times[0] - FOLGA;
    if (!m || fim < l.times[0] + .15) { mic.pedacos = null; vivo = []; return parar(); }
    const a = m.noMic(ini), b = m.noMic(fim); modo = 'salvando';
    await new Promise((r) => setTimeout(r, 120)); // deixa chegar o último pedaço do microfone
    const pcm = await mic.cortar(a, b); if (morto) return; mist = m; parar();
    if (!pcm) return toast('O microfone não mandou som', 'erro');
    if (!pcm.some((v) => Math.abs(v) > 300)) toast('Esse take saiu mudo. Confira o microfone.', 'erro');
    usados.set(l.i, (usados.get(l.i) || 0) + 1); meus.set(l.i, { i: l.i, pcm: pcm.buffer, rate: 24000, offset: -FOLGA, fx: fx[i] || '' });
    vivo = []; sala.agir({ t: 'feitas', n: meus.size }); pintar();
  }
  function terminar() {
    if (enviado || meus.size < linhas.length) return; if (modo) parar(); enviado = true; contar('falas', meus.size);
    for (const t of meus.values()) { const x = { pid: sala.pid, ...t }; if (!sala.anfitriao) sala.takes.set(sala.pid + ':' + t.i, x); sala.agir({ t: 'take', ...t }); }
    espera(); sala.agir({ t: 'pronto' });
  }
  const ouvinte = (d, pico) => { if (modo === 'rec' && mist) { const t = mist.t - linhas[i].times[0]; vivo.push({ t: t - ajustes.sincronia / 1000, v: Math.min(1, pico * 1.6) }); } };
  const tecla = (e) => {
    if (!linhas.length || enviado || e.target.matches('input,select,textarea') || document.querySelector('dialog[open]') || e.repeat) return;
    const k = e.key.toLowerCase(), f = { ' ': () => modo === 'rec' ? pararRec() : gravar(), o: () => ouvir('original'), p: () => ouvir('meu'), arrowleft: () => trocar(i - 1), arrowright: () => trocar(i + 1) }[k];
    if (f) { e.preventDefault(); f(); }
  };
  const centro = h('section.cabine', h('div.rotulo', quem, contador), moldura, fala, onda,
    h('div.controles', bOrig, bRec, bMeu), h('div.controles2', h('div.medidor', { title: 'Seu microfone' }, 'Mic', h('span', nivel)), h('label', 'Efeito', selFx),
      btn('', { ic: 'arrow-left', title: 'Fala anterior', onclick: () => trocar(i - 1) }), btn('', { ic: 'arrow-right', title: 'Próxima fala', onclick: () => trocar(i + 1) }), bFim));
  tela.append(turma, centro, tira);
  sala.addEventListener('mudou', pessoas); mic.ouvintes.add(ouvinte); addEventListener('keydown', tecla);
  tela.sair = () => { morto = true; cancelAnimationFrame(raf); mist?.parar(); palco.fechar(); mic.ouvintes.delete(ouvinte); mic.fechar(); removeEventListener('keydown', tecla); sala.removeEventListener('mudou', pessoas); };
  pessoas(); pintar(); quadro();
  if (linhas.length) palco.abrir(cena).then(() => !morto && palco.preparar(linhas[0].times[0])).catch((e) => toast(e.message, 'erro'));
  return tela;
}
