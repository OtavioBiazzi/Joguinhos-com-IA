import { h, btn, icon, avatar, toast, put, fmtTime, perguntar } from '../ui.js';
import { ajustes, salvar, contar } from '../ajustes.js';
import { mic, Mistura, acordar, bufferDoTake, picos, EFEITOS, AJUSTE, limparAjuste, permissaoMic } from '../audio.js';
import { Palco } from '../palco.js';
import { sala } from '../sala.js';
import { legendaDe, traduzirCena, temTradutor } from '../traduzir.js';
import { rostoDe } from './perfil.js';
import { ligarMic } from './microfone.js';
import { abrirConfig } from './config.js';
import { filaDeCenas, lembreteDiscord, botaoLado } from './sala.js';

const ANTES = 1.6, FOLGA = .25, SOBRA = .55, N = 220;

/** `volta`: regravação avulsa, por cima da tela de assistir. Só mexe nas falas de quem abriu. */
export function telaGravar({ volta } = {}) {
  const cena = sala.cena, usados = new Map(), limite = sala.estado.regras.takes, linhas = sala.linhasDe(sala.pid), meus = new Map(), fx = {}, ajs = {};
  const tela = h('main.gravar'), palco = new Palco();
  let i = 0, modo = '', mist = null, raf, vivo = [], ultimo = 0, enviado = false, morto = false, vez = 0;
  const turma = h('aside.turma'), quem = h('span.quem'), contador = h('span'), fala = h('p.fala'), onda = h('canvas.onda', { width: 880, height: 120, title: 'Clique pra ouvir daqui', onclick: (e) => { const l = linhas[i]; ouvir(meus.has(l.i) ? 'meu' : 'original', Math.max(.01, Math.min(l.dur, e.offsetX / onda.clientWidth * (ANTES + l.dur + SOBRA) - ANTES))); } }), tira = h('div.tira', { role: 'tablist', 'aria-label': 'Suas falas' });
  const contagem = h('div.contagem'), osd = h('div.osd'), relogio = h('div.osd.direita'), moldura = h('div.moldura', palco.canvas, contagem, osd, relogio);
  const bOrig = btn('Original', { ic: 'play', key: 'O', onclick: () => ouvir('original') });
  const bRec = h('button.rec', { type: 'button', onclick: () => modo === 'rec' ? pararRec() : gravar() });
  const bMeu = btn('Meu take', { ic: 'headphones', key: 'P', onclick: () => ouvir('meu') });
  const selFx = h('select', { 'aria-label': 'Efeito na voz', onchange: () => { fx[i] = selFx.value; guardarVoz(); const t = meus.get(linhas[i].i); if (t) { meus.set(linhas[i].i, { ...t, fx: selFx.value }); if (!volta) mandar(linhas[i].i); selFx.blur(); if (modo) parar(); ouvir('meu'); } } }, EFEITOS.map(([v, n]) => h('option', { value: v }, n)));
  const nivel = h('i'), bFim = btn(volta ? 'Pronto, usar essas' : 'Terminei', { ic: 'check', kind: 'prim grande', onclick: terminar });
  // Mesa de som da fala: mexeu, soltou, ouve na hora por cima do take.
  const faixas = AJUSTE.map(([k, nome, min, max, un]) => { const v = h('output'), r = h('input', { type: 'range', min, max, step: 1, 'aria-label': nome, oninput: () => { mostra(); ajs[i] = limparAjuste({ ...ajs[i], [k]: +r.value }); }, onchange: () => aplicarAj() }), mostra = () => { v.textContent = (+r.value > 0 && min < 0 ? '+' : '') + r.value + (un ? ' ' + un : ''); }; return { k, r, mostra, el: h('label', h('span', nome), r, v) }; });
  const mesa = h('div.mesa-voz', { hidden: true }, faixas.map((f) => f.el), btn('Zerar', { kind: 'mini', onclick: () => { ajs[i] = null; aplicarAj(); } })), bMesa = btn('Ajustar voz', { onclick: () => { mesa.hidden = !mesa.hidden; bMesa.setAttribute('aria-expanded', String(!mesa.hidden)); } });
  // Manter: o efeito e o ajuste valem pras falas que ainda não gravou, aqui e nas próximas cenas.
  const cMantem = h('input', { type: 'checkbox', checked: !!ajustes.manter, onchange: () => { if (cMantem.checked) guardarVoz(); else { salvar({ manter: null }); toast('As próximas cenas voltam a começar no normal'); } cMantem.blur(); } });
  function guardarVoz() { if (!cMantem.checked) return; salvar({ manter: { fx: fx[i] || '', aj: ajs[i] || null } }); espalharVoz(); }
  function espalharVoz() { const m = ajustes.manter; if (m) linhas.forEach((l, k) => { if (!meus.has(l.i)) { fx[k] = EFEITOS.some(([v]) => v === m.fx) ? m.fx : ''; ajs[k] = limparAjuste(m.aj); } }); }
  function aplicarAj() { guardarVoz(); const t = meus.get(linhas[i].i); if (t) { meus.set(linhas[i].i, { ...t, aj: ajs[i] || null }); if (!volta) mandar(linhas[i].i); if (modo) parar(); ouvir('meu'); } else pintar(); }
  const bTodas = btn('Em todas', { kind: 'mini', title: 'Usar esse efeito e ajuste em todas as suas falas', onclick: () => { const aj = ajs[i] || null; linhas.forEach((l, k) => { fx[k] = selFx.value; ajs[k] = aj; const t = meus.get(l.i); if (t) meus.set(l.i, { ...t, fx: selFx.value, aj }); }); toast('Efeito e ajuste em todas as suas falas'); pintar(); } });
  const g = onda.getContext('2d'), avisoMic = h('div.aviso-mic', { hidden: true }), mandados = new Map(), antes = new Map(); let trad = '';
  // Voltou pra regravar, ou caiu e entrou de novo: os takes continuam aqui.
  linhas.forEach((l, k) => { const t = sala.takes.get(sala.pid + ':' + l.i); if (t) { meus.set(l.i, t); mandados.set(l.i, t); antes.set(l.i, t); fx[k] = t.fx || ''; ajs[k] = t.aj || null; } }); espalharVoz();
  async function abrirMic() {
    if (!linhas.length || morto) return false; const erro = await ligarMic(); if (morto) { if (!document.querySelector('.gravar')) mic.fechar(); return false; }
    avisoMic.hidden = !erro; if (erro) put(avisoMic, h('p', erro), btn('Tentar de novo', { kind: 'mini prim', onclick: abrirMic }), btn('Escolher microfone', { kind: 'mini', onclick: () => abrirConfig({ aba: 'Som' }) })); return !erro;
  }
  // Botão embaixo da legenda. Ligou uma vez, as próximas cenas em outro idioma já vêm traduzidas.
  let emPt = false; const bTrad = btn('', { kind: 'mini', onclick: () => {
    if (!temTradutor) return toast('A tradução só funciona no Chrome do PC, atualizado.', 'erro');
    if (ajustes.traduzir && !trad) salvar({ traduzir: false }); else { salvar({ traduzir: true }); trad = 'Traduzindo…'; traduzir(); } pessoas(); botaoTrad(); pintar();
  } });
  function botaoTrad() { bTrad.hidden = emPt || !linhas.some((l) => l.caption); bTrad.disabled = /^(Traduzindo|Baixando)/.test(trad); put(bTrad, h('span', trad || (ajustes.traduzir && temTradutor ? 'Ver no idioma original' : 'Traduzir pro português'))); }
  async function traduzir() { trad = 'Traduzindo…'; botaoTrad(); try { emPt = await traduzirCena(cena, (x) => { trad = x; pessoas(); botaoTrad(); }) === 'ja'; trad = ''; } catch (e) { trad = e.message; } botaoTrad(); if (!morto) { pessoas(); pintar(); } }

  function pessoas() {
    const s = sala.estado; if (!s) return;
    put(turma, botaoLado(), s.players.filter((p) => volta ? p.id === sala.pid : p.total || p.id === sala.pid).map((p) => h('div.pessoa', { class: (p.pronto ? 'ok' : p.on ? '' : 'fora') + (p.id === sala.pid ? ' eu' : '') }, rostoDe(p, 38), h('div', h('b', p.name), h('div.barra', h('i', { style: { width: (p.total ? p.feitas / p.total * 100 : 100) + '%' } }))), h('small', p.pronto ? icon('check', 18) : p.total ? `${p.feitas}/${p.total}` : 'Plateia'))),
      linhas.length && !enviado ? h('div.opcoes',
        lembreteDiscord(), h('label.chave', h('input', { type: 'checkbox', checked: ajustes.vozGuia, disabled: !ajustes.fone, onchange: (e) => salvar({ vozGuia: e.target.checked }) }), h('span', h('b', 'Voz guia'), h('small', ajustes.fone ? 'Original baixinho no fone' : 'Precisa estar de fone'))),
        temTradutor && h('label.chave', h('input', { type: 'checkbox', checked: ajustes.traduzir, onchange: (e) => { salvar({ traduzir: e.target.checked }); if (e.target.checked) { trad = 'Traduzindo…'; traduzir(); } else trad = ''; botaoTrad(); pessoas(); pintar(); } }), h('span', h('b', 'Traduzir legenda'), h('small', trad || 'Liga em todas as cenas'))),
        h('label', 'Som de fundo', h('input', { type: 'range', min: 0, max: 1, step: .05, value: String(ajustes.fundo), oninput: (e) => salvar({ fundo: +e.target.value }) }))) : null);
    if (enviado || !linhas.length) espera();
  }
  function espera() {
    const falta = sala.estado.players.filter((p) => p.on && p.total && !p.pronto && p.id !== sala.pid);
    put(centro, h('div.espera', avatar(sala.eu, 150), h('h1', linhas.length ? 'Suas falas estão prontas' : 'Partida em andamento'),
      h('p', linhas.length ? (falta.length ? 'Esperando o resto da galera terminar.' : 'Juntando as vozes…') : 'Você entra na próxima. Enquanto isso, dá pra assistir com eles e já pedir uma cena.'),
      h('div.faltam', falta.map((p) => h('div', h('b', p.name), h('div.barra', h('i', { style: { width: p.feitas / p.total * 100 + '%' } })), h('small', `${p.feitas} de ${p.total}`)))),
      sala.anfitriao && falta.length ? btn('Encerrar a gravação', { onclick: async () => { const n = falta.reduce((s, p) => s + p.total - p.feitas, 0); if (await perguntar('Encerrar sem esperar?', `${falta.map((p) => p.name).join(', ')} ainda não terminou. O que já foi gravado entra na cena, e ${n === 1 ? 'a fala que falta fica' : `as ${n} falas que faltam ficam`} com a voz original.`, 'Encerrar e assistir', 'Continuar esperando') && sala.estado?.fase === 'gravar') sala.irAssistir(); } }) : null, filaDeCenas()));
    tira.hidden = true;
  }
  function pintar() {
    if (!linhas.length || enviado) return;
    const l = linhas[i], tem = meus.has(l.i);
    quem.textContent = l.char; contador.textContent = `Fala ${i + 1} de ${linhas.length}`;
    const texto = legendaDe(cena, l) || '(sem legenda, ouça o original)'; if (fala.texto !== texto) { fala.texto = texto; fala.classList.toggle('longa', texto.length > 64); let n = 0; put(fala, texto.split(/\s+/).map((p) => { const x = h('span.pal', p); x.de = n; n += x.tam = p.length + 1; return [x, ' ']; })); fala.total = n; }
    moldura.className = 'moldura ' + modo;
    put(bRec, modo === 'rec' ? icon('square', 26) : tem ? icon('rotate-ccw', 26) : h('span.bola'), modo === 'rec' ? 'Parar' : tem ? (limite ? `Regravar (${Math.max(0, limite - (usados.get(l.i) || 0))})` : 'Regravar') : 'Gravar', h('kbd', 'Espaço'));
    bRec.classList.toggle('on', modo === 'rec'); bOrig.disabled = modo === 'rec'; bMeu.disabled = !tem || modo === 'rec'; selFx.disabled = modo === 'rec'; selFx.value = fx[i] || ''; for (const f of faixas) { f.r.value = String(ajs[i]?.[f.k] || 0); f.r.disabled = modo === 'rec'; f.mostra(); } bMesa.classList.toggle('mexido', !!ajs[i]);
    put(tira, linhas.map((x, k) => h('button', { role: 'tab', 'aria-selected': String(k === i), class: meus.has(x.i) ? 'ok' : '', title: legendaDe(cena, x), disabled: modo === 'rec', onclick: () => trocar(k) }, h('b', fmtTime(x.times[0])), h('span', legendaDe(cena, x) || x.char))));
    const aba = tira.children[i]; if (aba) tira.scrollLeft = aba.offsetLeft - (tira.clientWidth - aba.offsetWidth) / 2;
    bFim.hidden = !volta && meus.size < linhas.length; bTodas.hidden = linhas.length < 2 || !(selFx.value || ajs[i]);
    desenhaOnda();
  }
  const pOrig = new Map(), curva = new Map();
  // A legenda acende palavra por palavra, linha por linha, e só anda quando o personagem está falando.
  function acender(l, f) {
    if (!curva.has(l.i)) { const o = pOrig.get(l.i), m = Math.max(.02, ...o); let s = 0; const c = Array.from(o, (v) => s += v > m * .08 ? 1 : .06); curva.set(l.i, c.map((v) => v / s)); }
    const c = curva.get(l.i), a = f <= 0 ? 0 : f >= 1 ? 1 : c[Math.min(N - 1, f * N | 0)], q = a * (fala.total || 0); for (const x of fala.children) x.style.setProperty('--p', Math.max(0, Math.min(1, (q - x.de) / (x.tam - 1))) * 100 + '%');
  }
  function desenhaOnda() {
    const l = linhas[i]; if (!l) return; if (!pOrig.has(l.i)) pOrig.set(l.i, picos(l.buffer.getChannelData(0), N));
    const dpr = devicePixelRatio || 1, lw = Math.round((onda.clientWidth || 880) * dpr), lh = Math.round((onda.clientHeight || 58) * dpr); if (onda.width !== lw || onda.height !== lh) { onda.width = lw; onda.height = lh; }
    const W = onda.width, H = onda.height, dur = l.dur + SOBRA, px = (t) => (t + ANTES) / (ANTES + dur) * W, esc = dur / (ANTES + dur), o = pOrig.get(l.i), max = Math.max(.05, ...o);
    g.clearRect(0, 0, W, H);
    // Zona de preparação: a agulha passa por aqui antes da fala valer.
    g.fillStyle = '#26262b'; g.fillRect(0, 0, px(0), H); g.fillStyle = '#8d8d98'; g.font = `700 ${14 * dpr}px Anybody, sans-serif`; g.textAlign = 'center'; g.fillText('prepara', px(0) / 2, H / 2 + 5 * dpr); g.fillStyle = '#fff'; g.fillRect(px(0) - 2, 0, 4, H);
    const barra = (x, w, v, cor) => { g.fillStyle = cor; const a = Math.max(3, v * H * .92); g.beginPath(); g.rect(x, (H - a) / 2, w, a); g.fill(); };
    for (let k = 0; k < N; k += 2) barra(px(k / N * l.dur), W / N * 1.2 * l.dur / dur * esc, o[k] / max, '#4a4b57');
    const t = meus.get(l.i);
    let v = vivo;
    if (modo !== 'rec' && t) { const b = bufferDoTake(t), p = picos(b.getChannelData(0), N); v = Array.from(p, (x, k) => ({ t: t.offset + k / N * b.duration, v: x })); }
    for (const p of v) if (p.t >= 0 && p.t <= dur) barra(px(p.t), 3.4, p.v, '#ff4326');
    if (mist) { g.fillStyle = '#ff4326'; g.fillRect(px(Math.max(-ANTES, mist.t - l.times[0])) - 2, 0, 5, H); }
  }
  function quadro() {
    if (morto) return;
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
    raf = requestAnimationFrame(quadro);
  }
  function parar() { vez++; mist?.parar(); mist = null; palco.parar(); modo = ''; contagem.textContent = ''; for (const x of fala.children) x.style.setProperty('--p', '0%'); pintar(); }
  function trocar(k) { if (modo === 'rec') return; if (modo) parar(); i = Math.max(0, Math.min(linhas.length - 1, k)); pintar(); palco.mostrar(linhas[i].times[0]); }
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
    await acordar(); if (!mic.vivo && !await abrirMic()) return;
    if (minha !== vez || morto) return;
    const l = linhas[i], ini = l.times[0]; modo = 'rec'; vivo = []; pintar();
    // A cena começa um pouco antes pra pessoa pegar o embalo; no começo do vídeo usa contagem negativa.
    await palco.preparar(Math.max(0, ini - ANTES)); if (minha !== vez || morto) return;
    mic.gravar();
    // Só a fala da vez pode tocar (e só com a voz guia ligada): nada de pedaço de outra fala no fone.
    mist = new Mistura(cena, { fundo: ajustes.fone ? ajustes.fundo : 0, fundoDe: ini, voz: (x) => ajustes.fone && ajustes.vozGuia && x === l ? { guia: .25 } : null });
    mist.tocar(ini - ANTES, ini + l.dur + SOBRA); palco.tocar(() => mist?.t ?? 0);
  }
  async function pararRec() {
    const m = mist, l = linhas[i], fim = Math.min(m?.t ?? 0, l.times[0] + l.dur + SOBRA), ini = l.times[0] - FOLGA;
    if (!m || fim < l.times[0] + .15) { mic.pedacos = null; vivo = []; return parar(); }
    const a = m.noMic(ini), b = m.noMic(fim), k = i; modo = 'salvando';
    await new Promise((r) => setTimeout(r, 120)); // deixa chegar o último pedaço do microfone
    const pcm = await mic.cortar(a, b); if (morto) return; mist = m; parar();
    if (!pcm) { mic.fechar(); abrirMic(); return toast('O microfone não mandou som. Já religuei, tente de novo.', 'erro'); }
    if (!pcm.some((v) => Math.abs(v) > 300)) toast('Esse take saiu mudo.', 'erro', ['Ver microfone', () => abrirConfig({ aba: 'Som' })]);
    usados.set(l.i, (usados.get(l.i) || 0) + 1); meus.set(l.i, { i: l.i, pcm: pcm.buffer, rate: 24000, offset: -FOLGA, fx: fx[k] || '', aj: ajs[k] || null });
    if (!volta) mandar(l.i); vivo = []; sala.agir({ t: 'feitas', n: meus.size }); pintar();
  }
  // Cada take já vai pra sala na hora: se alguém encerrar antes, nada se perde.
  function mandar(i) { const t = meus.get(i); if (!t || mandados.get(i) === t) return; mandados.set(i, t); const x = { ...t, pid: sala.pid }; if (!sala.anfitriao) sala.takes.set(sala.pid + ':' + i, x); sala.agir({ ...x, t: 'take' }); }
  const mudadas = () => [...meus].filter(([i, t]) => t !== antes.get(i)).map(([i]) => i);
  tela.mudadas = () => volta ? mudadas().length : 0;
  tela.usar = () => { const l = mudadas(); if (!l.length) return; for (const i of l) { mandar(i); antes.set(i, meus.get(i)); } sala.agir({ t: 'regravei' }); };
  function terminar() {
    if (volta) { if (modo) parar(); tela.usar(); return volta(); }
    if (enviado || meus.size < linhas.length) return; if (modo) parar(); enviado = true; contar('falas', meus.size);
    for (const i of meus.keys()) mandar(i);
    espera(); sala.agir({ t: 'pronto' });
  }
  const ouvinte = (d, pico) => { if (modo === 'rec' && mist) { const t = mist.t - linhas[i].times[0]; vivo.push({ t: t - ajustes.sincronia / 1000, v: Math.min(1, pico * 1.6) }); } };
  const tecla = (e) => {
    if (!linhas.length || enviado || e.target.matches('input:not([type=range]):not([type=checkbox]),select,textarea') || e.target.type === 'range' && e.key.startsWith('Arrow') || [...document.querySelectorAll('dialog[open]')].some((d) => !d.contains(tela)) || e.repeat) return;
    const k = e.key.toLowerCase(), f = { ' ': () => modo === 'rec' ? pararRec() : gravar(), o: () => ouvir('original'), p: () => ouvir('meu'), arrowleft: () => trocar(i - 1), arrowright: () => trocar(i + 1) }[k];
    if (f) { e.preventDefault(); f(); }
  };
  const centro = h('section.cabine', h('div.rotulo', quem, contador), moldura, fala, bTrad, avisoMic, onda,
    h('div.controles', bOrig, bRec, bMeu), h('div.controles2', h('div.medidor', { title: 'Seu microfone' }, 'Mic', h('span', nivel)), h('label', 'Efeito', selFx), h('label.chave.manter', { title: 'Usa esse efeito e ajuste nas próximas falas e nas próximas cenas' }, cMantem, h('span', 'Manter')), bMesa, bTodas,
      btn('', { ic: 'arrow-left', title: 'Fala anterior', onclick: () => trocar(i - 1) }), btn('', { ic: 'arrow-right', title: 'Próxima fala', onclick: () => trocar(i + 1) }), bFim), mesa);
  tela.append(turma, centro, tira);
  const permitiu = () => abrirMic(); addEventListener('mic-caiu', permitiu); let perm; permissaoMic().then((p) => { perm = p; p.onchange = () => { if (p.state === 'granted') abrirMic(); }; });
  sala.addEventListener('mudou', pessoas); mic.ouvintes.add(ouvinte); addEventListener('keydown', tecla);
  tela.sair = () => { morto = true; removeEventListener('mic-caiu', permitiu); if (perm) perm.onchange = null; cancelAnimationFrame(raf); mist?.parar(); palco.fechar(); mic.ouvintes.delete(ouvinte); mic.fechar(); removeEventListener('keydown', tecla); sala.removeEventListener('mudou', pessoas); };
  pessoas(); botaoTrad(); pintar(); quadro(); abrirMic(); if (ajustes.traduzir && temTradutor) traduzir();
  if (linhas.length) palco.abrir(cena).then(() => !morto && !modo && palco.mostrar(linhas[0].times[0])).catch((e) => toast(e.message, 'erro'));
  return tela;
}
