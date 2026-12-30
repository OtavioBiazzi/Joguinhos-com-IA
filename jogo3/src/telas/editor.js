// Editor de vídeo: linha do tempo com a imagem, a voz de cada pessoa, a voz original e o som de fundo separados.
import { h, btn, put, toast, trazer, modal, perguntar, fmtTime, fotos, avisoAba } from '../ui.js';
import { ajustes, salvar } from '../ajustes.js';
import { painelVoz, escolha } from './voz.js';
import { ALTO, GRUPOS, acordar, ctx, picos } from '../audio.js';
import { Montagem, FPS, FUNDO, ORIG, criarEdicao, acertar, duracao, inicios, achar, dividirParte, dividirClipe, tirarTrecho, porMusica, faixaDaMusica } from '../edicao.js';
import { baixarMod, carregarCena } from '../mods.js';
import { dubs, packs } from '../banco.js';
import { sala } from '../sala.js';
import { telaCheia, volume } from '../player.js';
import { baixarVideo } from '../comprimir.js';
import { legendaDe } from '../traduzir.js';

const CAB = matchMedia('(max-width:760px)').matches ? 112 : 190, MIN = 2 / FPS, QUADRO = 1 / FPS;
const relogio = (t) => { const q = Math.round(t * FPS); return `${fmtTime(Math.floor(q / FPS))}:${String(q % FPS).padStart(2, '0')}`; };
const ondas = new WeakMap(), onda = (b) => { let p = ondas.get(b); if (!p) ondas.set(b, p = picos(b.getChannelData(0), Math.max(1, Math.ceil(b.duration * 100)))); return p; };
const dizDb = (v) => (v > 0 ? '+' : '') + String(Math.round(v * 10) / 10).replace('.', ',') + ' dB' + (v > 0 ? ` (${String(Math.round(10 ** (v / 20) * (v < 20 ? 10 : 1)) / (v < 20 ? 10 : 1)).replace('.', ',')}x)` : '');

/** O que precisa ficar guardado pra editar depois: as vozes separadas e quem gravou. */
export function projetoDa(cena, v) {
  const takes = [], ids = new Set();
  for (const l of cena.lines) { const pid = sala.quemFala(l, v), t = pid && sala.take(l, v); if (!t) continue; ids.add(pid); takes.push({ i: l.i, pid, pcm: t.pcm, rate: t.rate, offset: t.offset, fx: t.fx || '', aj: t.aj || null, cru: !!t.cru }); }
  const gente = sala.estado.players.filter((p) => ids.has(p.id)).map(({ id, name, color, face, bx, by, bs, bocaFoto, foto }) => ({ id, name, color, face, bx, by, bs, bocaFoto, foto: foto ?? fotos.get(id) }));
  return { takes, gente, roteiro: cena.roteiro || null };
}
// Dublagem antiga não tem as vozes separadas: dá pra cortar e mexer no volume do vídeo pronto.
async function cenaDoVideo(d) {
  const url = URL.createObjectURL(d.blob); let backing = null; try { backing = await ctx().decodeAudioData(await d.blob.arrayBuffer()); } catch { /* vídeo sem som */ }
  return { title: d.title, lines: [], chars: [], backing, videos: [{ ext: d.blob.type.includes('mp4') ? 'mp4' : 'webm', url }], fim: backing?.duration || 0, liberar: () => URL.revokeObjectURL(url) };
}
/** Abre o editor a partir de Minhas dublagens. */
export async function editarDublagem(d, aoFechar) {
  const aviso = h('p', 'Abrindo a cena…'), abort = { fim: false }, j = modal('Editar ' + d.title, [aviso]); j.addEventListener('close', () => { abort.fim = true; });
  try {
    await acordar(); let cena, projeto = d.projeto; const it = d.item;
    if (projeto?.takes?.length && it) {
      if (!await packs.get(it.key) && it.gb) await baixarMod(it.gb.mod, it.gb.file, (v) => { aviso.textContent = v >= 1 ? 'Abrindo a cena…' : `A cena não está mais no navegador. Baixando de novo, ${Math.round(v * 100)}%.`; }, { avulso: true });
      if (await packs.get(it.key)) { cena = await carregarCena(it.key, it.sceneId); cena.roteiro = projeto.roteiro || null; }
    }
    if (!cena) { cena = await cenaDoVideo(d); projeto = { ...projeto, takes: [], gente: [], ed: projeto?.solto ? projeto.ed : null, solto: true }; }
    if (abort.fim) return cena.liberar?.(); j.close(); return abrirEditor({ cena, projeto, d, aoFechar: () => { cena.liberar?.(); aoFechar?.(); } });
  } catch (e) { j.close(); if (e.name !== 'AbortError') toast('Não consegui abrir pra editar. ' + e.message, 'erro'); }
}

let aberto = null;
export const editorAberto = () => aberto;
export function abrirEditor({ cena, projeto, d, aoFechar, enviar }) {
  aberto?.close();
  const { takes, gente } = projeto, M = new Montagem(cena, takes, gente), nomes = new Map(gente.map((p) => [p.id, p.name]));
  let ed, sel = null, varios = new Set(), ouvindo = true, zoom = 0, cabe = true, rodando = false, gerando = null, morto = false, raf, marca = [null, null], feitos = [], refeitos = [], guarda, mudouAlgo = false; const minis = [];

  // ---------- música do PC ----------
  const musicas = () => projeto.musicas ||= [], escolhe = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.ogg,.m4a,.flac', hidden: true, onchange: () => { const f = escolhe.files[0]; escolhe.value = ''; if (f) importar(f); } });
  const abrirMusica = async (m) => { const b = await ctx().decodeAudioData(await m.blob.arrayBuffer()); M.musicas.set(m.id, b); return b; };
  async function importar(f) {
    if (!ed || gerando) return; if (f.size > 6e7) return toast('Esse áudio é grande demais. O limite é 60 MB.', 'erro'); if (rodando) pausar(); toast('Abrindo ' + f.name + '…');
    const m = { id: Date.now().toString(36), nome: f.name.replace(/\.\w+$/, '').slice(0, 40), blob: f }; let b;
    try { await acordar(); b = await abrirMusica(m); } catch { return toast('Não consegui ler esse arquivo. Tente um .mp3 ou .wav.', 'erro'); } if (morto) return;
    musicas().push(m); let id; mudar(() => { id = porMusica(ed, m.id, b.duration, achar(ed, tempo()).src); }); escolher('clipe', id);
  }
  // Reabrindo: some da edição só a música que não deu pra ler, ou que ninguém usa mais.
  async function voltarMusicas() {
    for (const m of musicas()) try { if (ed.clipes.some((c) => c.m === m.id)) await abrirMusica(m); } catch { toast(`Não consegui abrir a música ${m.nome}`, 'erro'); }
    ed.clipes = ed.clipes.filter((c) => c.k !== 'musica' || M.musicas.has(c.m)); projeto.musicas = musicas().filter((m) => M.musicas.has(m.id));
  }

  // ---------- pedaços da tela ----------
  const agora = h('b.ed-tempo'), total = h('span'), bPlay = btn('', { ic: 'play', kind: 'prim', title: 'Play ou pausa', key: 'K', onclick: () => alternar() });
  const bVolta = btn('Desfazer', { kind: 'mini', title: 'Ctrl+Z', onclick: () => desfazer() }), bRefaz = btn('Refazer', { kind: 'mini', title: 'Ctrl+Y', onclick: () => refazer() }), bGerar = btn('Gerar vídeo', { ic: 'download', kind: 'prim', onclick: () => gerar() });
  const quadro = h('div.moldura', M.tela), lado = h('aside.ed-lado'), regua = h('div.ed-regua'), pistas = h('div.ed-pistas'), agulha = h('div.ed-agulha', h('i')), trecho = h('div.ed-trecho', { hidden: true }), alvo = h('div.ed-alvo', { hidden: true }), corpo = h('div.ed-corpo', h('div.ed-linha.ed-topo-regua', h('div.ed-cab', 'Tempo'), regua), pistas, trecho, alvo, agulha), linha = h('div.ed-tempoz', corpo), cobre = h('div.ed-cobre', { hidden: true });
  const zoomer = h('input', { type: 'range', min: 0, max: 1, step: .01, 'aria-label': 'Zoom', oninput: (e) => { daZoom(minZoom() * (400 / minZoom()) ** +e.target.value); } });
  const teclas = h('div.ed-teclas', h('div', bPlay, agora, total),
    h('div', btn('', { ic: 'arrow-left', kind: 'mini', title: 'Um quadro pra trás', key: ',', onclick: () => ir(tempo() - QUADRO) }), btn('', { ic: 'arrow-right', kind: 'mini', title: 'Um quadro pra frente', key: '.', onclick: () => ir(tempo() + QUADRO) })),
    h('div', btn('Dividir', { kind: 'mini', key: 'S', onclick: () => dividir() }), btn('Início do trecho', { kind: 'mini', key: 'I', onclick: () => marcar(0) }), btn('Fim do trecho', { kind: 'mini', key: 'O', onclick: () => marcar(1) }), btn('Apagar', { kind: 'mini', key: 'Del', onclick: () => apagar() })),
    h('div', btn('Pôr música', { ic: 'plus', kind: 'mini', title: 'Um áudio do seu PC, a partir da agulha', onclick: () => escolhe.click() }), escolhe),
    h('div.ed-fim', volume((v) => { if (M.alto && (!gerando || ouvindo)) M.alto.gain.value = v; }), h('label.volume', 'Zoom', zoomer), btn('Tela cheia', { kind: 'mini', key: 'F', onclick: () => telaCheia(quadro) })));
  const el = h('dialog.catalogo.editor', { 'aria-label': 'Editor de vídeo' },
    h('header.ed-topo', btn('Voltar', { ic: 'arrow-left', kind: 'preto', onclick: () => el.close() }), h('h1', d.title), h('span.ed-salvo'), h('div', bVolta, bRefaz, btn('Atalhos', { kind: 'mini so-pc', key: '?', onclick: () => atalhos() }), enviar && btn('Mandar pra sala', { ic: 'upload', title: 'A galera recebe seus cortes e volumes e pode baixar o vídeo editado', onclick: () => enviar(ed) }), bGerar)),
    h('div.ed-meio', h('div.ed-visor', quadro), lado), teclas, linha, cobre);

  // ---------- tempo ----------
  const tempo = () => Math.min(M.t, duracao(ed));
  const prende = (t) => Math.max(0, Math.min(duracao(ed), t));
  function ir(t) { if (gerando) return; t = prende(t); if (rodando) return tocar(t >= duracao(ed) - .02 ? 0 : t); M.mostrar(ed, Math.min(t, Math.max(0, duracao(ed) - .02))); seguir(true); }
  async function tocar(t = tempo()) { if (gerando) return; if (t >= duracao(ed) - .06) t = 0; rodando = true; botao(); try { await M.tocar(ed, t); } catch (e) { rodando = false; botao(); toast(e.message, 'erro'); } }
  function pausar() { rodando = false; M.parar(); botao(); M.mostrar(ed, prende(M.pos)); }
  const alternar = () => rodando ? pausar() : tocar();
  const botao = () => { bPlay.replaceChildren(...btn('', { ic: rodando ? 'pause' : 'play', key: 'K' }).childNodes); };
  const cortes = () => [0, ...inicios(ed).slice(1).map((x) => x.o), duracao(ed)];

  // ---------- desfazer e guardar ----------
  const foto = () => JSON.stringify(ed);
  function mudar(fn) { const antes = foto(); if (fn(ed) === false) return false; if (foto() === antes) return false; feitos.push(antes); if (feitos.length > 200) feitos.shift(); refeitos = []; depois(); return true; }
  function depois() {
    mudouAlgo = true; for (const id of varios) if (!ed.clipes.some((c) => c.id === id)) varios.delete(id); if (varios.size === 1) { sel = { k: 'clipe', id: [...varios][0] }; varios.clear(); } if (sel && !achado()) sel = varios.size ? { k: 'clipe', id: [...varios][0] } : null; tudo(); clearTimeout(guarda); guarda = setTimeout(gravar, 700);
    if (rodando) tocar(prende(tempo())); else M.mostrar(ed, Math.min(prende(M.pos), Math.max(0, duracao(ed) - .02)));
  }
  function desfazer() { if (!feitos.length || gerando) return; refeitos.push(foto()); ed = JSON.parse(feitos.pop()); depois(); }
  function refazer() { if (!refeitos.length || gerando) return; feitos.push(foto()); ed = JSON.parse(refeitos.pop()); depois(); }
  async function gravar() {
    clearTimeout(guarda); projeto.ed = ed; if (!mudouAlgo) return; mudouAlgo = false; const s = el.querySelector('.ed-salvo');
    try { const x = await dubs.get(d.id); if (!x) return; await dubs.save({ ...x, projeto: { ...x.projeto, ...projeto, ed: JSON.parse(foto()) } }); s.textContent = 'Edição guardada'; } catch { s.textContent = 'Sem espaço pra guardar a edição'; }
  }

  // ---------- seleção e comandos ----------
  const achado = () => !sel ? null : sel.k === 'parte' ? ed.partes.find((p) => p.id === sel.id) : sel.k === 'clipe' ? ed.clipes.find((c) => c.id === sel.id) : null;
  const marcado = (k, id) => k === 'clipe' && varios.has(id) || sel?.k === k && sel.id === id;
  const pintarEscolha = () => { pistas.querySelectorAll('.ed-peca').forEach((e) => e.classList.toggle('escolhida', !!marcado(e.dataset.k, +e.dataset.id))); inspetor(); };
  function escolher(k, id) { varios.clear(); sel = k ? { k, id } : null; pintarEscolha(); }
  /** Os sons escolhidos: um só, ou vários (Ctrl + clique). */
  const escolhidos = () => varios.size ? ed.clipes.filter((c) => varios.has(c.id)) : sel?.k === 'clipe' && achado() ? [achado()] : [];
  function escolherVarios(ids) { const l = [...new Set(ids)]; if (l.length < 2) return escolher(l.length ? 'clipe' : null, l[0]); varios = new Set(l); sel = { k: 'clipe', id: l.at(-1) }; marca = [null, null]; pintarTrecho(); pintarEscolha(); }
  /** Ctrl + clique: põe ou tira um som da escolha. */
  function juntar(id) { const l = new Set(escolhidos().map((c) => c.id)); l.has(id) ? l.delete(id) : l.add(id); escolherVarios([...l]); }
  function dividir() {
    if (varios.size) return toast('Pra dividir, escolha um som só');
    const t = tempo(), src = achar(ed, t).src; let novo = 0;
    mudar(() => { novo = sel?.k === 'clipe' ? dividirClipe(ed, sel.id, src) : dividirParte(ed, t); return !!novo; });
    if (!novo) return toast(sel?.k === 'clipe' ? 'Leve a agulha pra dentro desse som pra dividir' : 'Leve a agulha pra dentro da cena pra dividir'); escolher(sel?.k === 'clipe' ? 'clipe' : 'parte', novo);
  }
  function apagar() {
    if (marca[0] != null && marca[1] != null) return tirarMarcado();
    if (varios.size) { const ids = new Set(varios); return mudar(() => { ed.clipes = ed.clipes.filter((c) => !ids.has(c.id)); }); }
    if (!sel) return toast('Clique num pedaço da linha do tempo pra apagar');
    if (sel.k === 'parte') { if (ed.partes.length < 2) return toast('Essa é a única parte do vídeo. Divida com S pra tirar só um pedaço.'); const t = inicios(ed).find((x) => x.p.id === sel.id).o; mudar(() => { ed.partes = ed.partes.filter((p) => p.id !== sel.id); }); if (!rodando) ir(t); }
    else mudar(() => { ed.clipes = ed.clipes.filter((c) => c.id !== sel.id); });
  }
  function marcar(n) { marca[n] = tempo(); if (marca[0] != null && marca[1] != null && marca[1] - marca[0] < MIN) marca[1 - n] = null; escolher(null); pintarTrecho(); }
  function tirarMarcado() { const [a, b] = marca; marca = [null, null]; if (!mudar(() => tirarTrecho(ed, a, b))) toast('Não dá pra tirar o vídeo inteiro'); pintarTrecho(); inspetor(); if (!rodando) ir(a); }
  function calar() { const l = escolhidos(), v = l.some((c) => !c.mudo); if (l.length) mudar(() => { for (const c of l) c.mudo = v; }); }
  function mover(id, para) { mudar(() => { const k = ed.partes.findIndex((p) => p.id === id), [p] = ed.partes.splice(k, 1); ed.partes.splice(para > k ? para - 1 : para, 0, p); }); }

  // ---------- linha do tempo ----------
  const larguraUtil = () => Math.max(200, linha.clientWidth - CAB - 24), minZoom = () => Math.min(400, larguraUtil() / Math.max(.5, duracao(ed)));
  function daZoom(z, xTela) { const t = xTela == null ? tempo() : (linha.scrollLeft + xTela - CAB) / zoom, x = xTela ?? CAB + t * zoom - linha.scrollLeft; const min = minZoom(); cabe = z <= min * 1.001; zoom = Math.max(min, Math.min(400, z)); linhaDoTempo(); linha.scrollLeft = t * zoom + CAB - x; }
  const nomeFaixa = (k) => k.startsWith('#m:') ? musicas().find((m) => faixaDaMusica(m.id) === k)?.nome || 'Música' : k === ORIG ? 'Voz original' : k === FUNDO ? takes.length || cena.lines.length ? 'Som de fundo' : 'Som' : nomes.get(k.slice(2)) || 'Alguém';
  const listaFaixas = () => { const vozes = [...new Set(takes.map((t) => 'p:' + t.pid))]; return [...vozes, ...[ORIG, FUNDO].filter((k) => k === FUNDO ? cena.backing : cena.lines.length), ...new Set(ed.clipes.filter((c) => c.k === 'musica').map((c) => c.faixa))]; };
  function peca(k, id, a, b, cls) { return h('div.ed-peca', { class: cls + (marcado(k, id) ? ' escolhida' : ''), 'data-k': k, 'data-id': id, style: { left: a * zoom + 'px', width: Math.max(3, (b - a) * zoom - 1) + 'px' } }); }
  function tela(w, alt, pinta) { const c = h('canvas', { width: Math.max(1, Math.min(4000, Math.round(w))), height: alt }); pinta(c.getContext('2d'), c.width, alt); return c; }
  function pistaVideo(pista) {
    put(pista, inicios(ed).map(({ p, o }, n) => {
      const len = p.b - p.a, e = peca('parte', p.id, o, o + len, 'parte'); if (len * zoom > 4) e.append(tela(len * zoom, 54, (g, w, alt) => {
        const lw = alt * 16 / 9; for (let x = 0; x < w; x += lw) { const src = p.a + (x + lw / 2) / w * len, m = minis.length ? minis[Math.min(minis.length - 1, Math.max(0, src / cena.fim * minis.length | 0))] : null; if (m) g.drawImage(m, x, 0, lw, alt); }
      }));
      if (ed.partes.length > 1) e.append(h('b', String(n + 1))); e.append(h('i.alca.a'), h('i.alca.b'));
      e.onpointerdown = (ev) => pegarParte(ev, p, o); return e;
    }));
  }
  function pistaSom(pista, k) {
    const out = []; for (const c of ed.clipes) {
      if (c.faixa !== k) continue; const b = M.buffer(c), ps = onda(b), fim = c.t + Math.min(c.ate, b.duration) - c.de, l = cena.lines[c.i];
      for (const { p, o } of inicios(ed)) {
        const s0 = Math.max(p.a, c.t), s1 = Math.min(p.b, fim); if (s1 - s0 < .005) continue; const w = (s1 - s0) * zoom, e = peca('clipe', c.id, o + s0 - p.a, o + s1 - p.a, (k === FUNDO ? 'fundo' : k === ORIG ? 'orig' : c.k === 'musica' ? 'musica' : 'voz') + (c.mudo ? ' calada' : ''));
        if (w > 3) e.append(tela(w, 40, (g, W, H) => { const f = 10 ** ((c.vol || 0) / 20), n = ps.length / b.duration; g.fillStyle = '#ffffffc4'; for (let x = 0; x < W; x += 2) { const s = s0 + (x / W) * (s1 - s0), i = (c.de + s - c.t) * n | 0, j = Math.max(i + 1, (c.de + s - c.t + 2 / W * (s1 - s0)) * n | 0); let m = 0; for (let q = i; q < j; q++) m = Math.max(m, ps[q] || 0); const env = Math.min(1, c.fi ? (s - c.t) / c.fi : 1, c.fo ? (fim - s) / c.fo : 1), a = Math.max(1, Math.min(H, m * f * env * H * .95)); g.fillRect(x, (H - a) / 2, 1.4, a); } }));
        if (w > 46 && l) e.append(h('small', l.char)); if (s0 === c.t) e.append(h('i.alca.a')); if (s1 === fim) e.append(h('i.alca.b'));
        e.onpointerdown = (ev) => pegarClipe(ev, c, k); out.push(e);
      }
    } put(pista, out);
  }
  function linhaDoTempo() {
    const dur = duracao(ed); if (cabe || !zoom) zoom = minZoom(); zoom = Math.max(minZoom(), zoom); zoomer.value = Math.log(zoom / minZoom()) / Math.log(400 / minZoom()) || 0;
    corpo.style.width = CAB + dur * zoom + 24 + 'px'; const passo = [QUADRO, .1, .25, .5, 1, 2, 5, 10, 15, 30, 60, 120, 300].find((x) => x * zoom >= 74) || 600, marcas = []; for (let n = 0; n * passo <= dur + 1e-6; n++) marcas.push(h('span', { style: { left: n * passo * zoom + 'px' } }, passo < 1 ? relogio(n * passo) : fmtTime(n * passo))); put(regua, marcas);
    const v = h('div.ed-pista.video'); pistaVideo(v); put(pistas, h('div.ed-linha', h('div.ed-cab', h('b', 'Vídeo'), h('small', fmtTime(dur))), v), listaFaixas().map((k) => {
      const f = ed.faixas[k] || {}, p = h('div.ed-pista', { 'data-f': k }), muda = (o) => mudar(() => { ed.faixas[k] = { ...ed.faixas[k], ...o }; }); pistaSom(p, k); let antes;
      return h('div.ed-linha', { class: f.mudo ? 'muda' : '' }, h('div.ed-cab', h('b', { title: nomeFaixa(k) }, nomeFaixa(k)), h('div', ed.clipes.filter((c) => c.faixa === k).length > 1 && h('button', { title: 'Escolher todos os sons dessa faixa', onclick: () => escolherVarios(ed.clipes.filter((c) => c.faixa === k).map((c) => c.id)) }, 'Todos'), h('button', { 'aria-pressed': String(!!f.mudo), title: 'Deixar essa faixa muda', onclick: () => muda({ mudo: !f.mudo }) }, 'Mudo'), h('button', { 'aria-pressed': String(!!f.solo), title: 'Ouvir só essa faixa', onclick: () => muda({ solo: !f.solo }) }, 'Só essa')),
        h('input', { type: 'range', 'data-vol': k, min: -30, max: ALTO, step: .5, value: String(f.vol || 0), title: 'Volume da faixa: ' + dizDb(f.vol || 0), 'aria-label': 'Volume de ' + nomeFaixa(k), onpointerdown: () => { antes = foto(); }, oninput: (e) => { antes ||= foto(); ed.faixas[k] = { ...ed.faixas[k], vol: +e.target.value }; e.target.title = 'Volume da faixa: ' + dizDb(+e.target.value); M.ganhos(); }, onchange: (e) => { fecharAjuste(antes); antes = null; e.target.blur(); if (k === FUNDO && !sel) inspetor(); } })), p);
    }));
    pintarTrecho();
  }
  // Volumes mudam ao vivo; ao soltar, viram um passo só do desfazer.
  function fecharAjuste(antes, refaz) { if (!antes || antes === foto()) return; feitos.push(antes); refeitos = []; mudouAlgo = true; clearTimeout(guarda); guarda = setTimeout(gravar, 700); estado(); if (refaz) { linhaDoTempo(); if (rodando) tocar(tempo()); } }
  function pintarTrecho() { const [a, b] = marca, m = a ?? b; trecho.hidden = m == null; if (m != null) { trecho.style.left = CAB + m * zoom + 'px'; trecho.style.width = (a != null && b != null ? (b - a) * zoom : 2) + 'px'; } }
  const estado = () => { bVolta.disabled = !feitos.length; bRefaz.disabled = !refeitos.length; total.textContent = '/ ' + relogio(duracao(ed)); };
  function tudo() { linhaDoTempo(); inspetor(); estado(); }

  // ---------- arrastar ----------
  function arrastar(ev, move, fim) {
    ev.preventDefault(); const x0 = ev.clientX, r0 = linha.scrollLeft; let andou = false; const antes = foto();
    const m = (e) => { const dx = e.clientX - x0 + linha.scrollLeft - r0; if (!andou && Math.abs(dx) < 4) return; andou = true; move(dx / zoom, e); };
    const u = (e) => { removeEventListener('pointermove', m); removeEventListener('pointerup', u); removeEventListener('pointercancel', u); fim?.(andou, e); if (antes !== foto()) { feitos.push(antes); refeitos = []; depois(); } };
    addEventListener('pointermove', m); addEventListener('pointerup', u); addEventListener('pointercancel', u);
  }
  // Gruda na agulha, no lugar original e nas pontas das falas vizinhas.
  const grudar = (v, alvos) => { let m = v, d0 = 7 / zoom; for (const a of alvos) if (Math.abs(a - v) < d0) { d0 = Math.abs(a - v); m = a; } return m; };
  function pegarClipe(ev, c, k) {
    if (ev.button || gerando) return; ev.stopPropagation(); if (ev.ctrlKey || ev.metaKey) { ev.preventDefault(); return juntar(c.id); }
    if (varios.has(c.id) && !ev.target.classList.contains('alca')) return pegarVarios(ev, c.id);
    escolher('clipe', c.id); c = ed.clipes.find((x) => x.id === c.id); const b = M.buffer(c), o = { ...c }, lado = ev.target.classList.contains('alca') ? ev.target.classList.contains('a') ? 'a' : 'b' : '', pista = pistas.querySelector(`[data-f="${CSS.escape(k)}"]`), src = achar(ed, tempo()).src, len = o.ate - o.de;
    const alvos = [src, 0, o.t, o.t + len, ...ed.clipes.filter((x) => x.faixa === k && x.id !== c.id).flatMap((x) => [x.t, x.t + x.ate - x.de])];
    arrastar(ev, (dt) => {
      if (lado === 'a') { const t = Math.max(o.t - o.de, Math.min(o.t + len - MIN, grudar(o.t + dt, alvos))); c.t = t; c.de = o.de + t - o.t; }
      else if (lado === 'b') c.ate = Math.max(o.de + MIN, Math.min(b.duration, o.de + grudar(o.t + len + dt, alvos) - o.t));
      else { const i = grudar(o.t + dt, alvos), f = grudar(o.t + len + dt, alvos) - len; c.t = Math.max(-len + MIN, Math.min(cena.fim - MIN, Math.abs(i - o.t - dt) > 1e-9 ? i : f)); }
      pistaSom(pista, k);
    });
  }
  // Vários escolhidos andam juntos, sem perder a distância entre eles. Um clique sem arrastar volta a escolher só aquele.
  function pegarVarios(ev, id) {
    const l = escolhidos().map((c) => ({ c, t: c.t, len: c.ate - c.de })), min = Math.max(...l.map((x) => MIN - x.len - x.t)), max = Math.min(...l.map((x) => cena.fim - MIN - x.t)), faixas = new Set(l.map((x) => x.c.faixa));
    arrastar(ev, (dt) => { const d = Math.max(min, Math.min(max, dt)); for (const x of l) x.c.t = x.t + d; for (const k of faixas) pistaSom(pistas.querySelector(`[data-f="${CSS.escape(k)}"]`), k); }, (andou) => { if (!andou) escolher('clipe', id); });
  }
  function pegarParte(ev, p, o) {
    if (ev.button || gerando) return; ev.stopPropagation(); escolher('parte', p.id); p = ed.partes.find((x) => x.id === p.id); const v = { ...p }, lado = ev.target.classList.contains('alca') ? ev.target.classList.contains('a') ? 'a' : 'b' : ''; let para = -1;
    arrastar(ev, (dt, e) => {
      if (lado) { if (rodando) pausar(); if (lado === 'a') p.a = Math.max(0, Math.min(v.b - MIN, v.a + dt)); else p.b = Math.min(cena.fim, Math.max(v.a + MIN, v.b + dt)); pistaVideo(pistas.querySelector('.video')); M.ed = ed; M.pos = lado === 'a' ? o : Math.max(0, o + p.b - p.a - QUADRO); M.mostrar(ed, M.pos); return; }
      const x = (e.clientX - linha.getBoundingClientRect().left + linha.scrollLeft - CAB) / zoom, l = inicios(ed); para = l.findIndex((q) => x < q.o + (q.p.b - q.p.a) / 2); if (para < 0) para = l.length; alvo.hidden = ed.partes.length < 2; alvo.style.left = CAB + (l[para]?.o ?? duracao(ed)) * zoom + 'px';
    }, (andou) => { alvo.hidden = true; if (!lado && !andou) irPara(ev); else if (!lado && para >= 0) { const k = ed.partes.indexOf(p); if (para !== k && para !== k + 1) { ed.partes.splice(k, 1); ed.partes.splice(para > k ? para - 1 : para, 0, p); } } });
  }
  const noTempo = (e) => (e.clientX - linha.getBoundingClientRect().left + linha.scrollLeft - CAB) / zoom, irPara = (e) => ir(noTempo(e));
  corpo.addEventListener('pointerdown', (ev) => {
    if (ev.button || gerando || ev.target.closest('.ed-cab')) return; const naRegua = !!ev.target.closest('.ed-regua,.ed-agulha'), volta = rodando; if (!naRegua && !(ev.ctrlKey || ev.metaKey)) escolher(null);
    if (ev.shiftKey) { const a = prende(noTempo(ev)); marca = [a, null]; return arrastar(ev, (_, e) => { const b = prende(noTempo(e)); marca = b > a ? [a, b] : [b, a]; pintarTrecho(); }, (andou) => { if (!andou || marca[1] - marca[0] < MIN) marca = [null, null]; pintarTrecho(); inspetor(); }); }
    if (volta && naRegua) pausar(); irPara(ev); arrastar(ev, (_, e) => { if (rodando) pausar(); irPara(e); }, () => { if (volta && naRegua) tocar(); });
  });
  linha.addEventListener('wheel', (e) => { if (e.ctrlKey || e.altKey) { e.preventDefault(); daZoom(zoom * 1.0018 ** -e.deltaY, e.clientX - linha.getBoundingClientRect().left); } else if (e.shiftKey || linha.scrollHeight <= linha.clientHeight + 2) { e.preventDefault(); linha.scrollLeft += e.deltaY || e.deltaX; } }, { passive: false });
  function seguir(forca) { const x = CAB + tempo() * zoom - linha.scrollLeft; if (x < CAB + 4 || x > linha.clientWidth - 30) if (forca || rodando || gerando) linha.scrollLeft = Math.max(0, tempo() * zoom - (forca ? larguraUtil() / 2 : 40)); }

  // ---------- painel da direita ----------
  function regulador(nome, min, max, passo, v, diz, muda, { vivo, cheio = true } = {}) {
    let antes; const val = h('output', diz(v)); return h('label.ed-reg', h('span', nome, val), h('input', { type: 'range', min, max, step: passo, value: String(v), onpointerdown: () => { antes = foto(); }, oninput: (e) => { antes ||= foto(); muda(+e.target.value); val.textContent = diz(+e.target.value); vivo?.(); }, onchange: (e) => { fecharAjuste(antes, cheio); antes = null; e.target.blur(); }, ondblclick: (e) => { antes = foto(); e.target.value = 0; muda(+e.target.value); val.textContent = diz(+e.target.value); vivo?.(); fecharAjuste(antes, cheio); antes = null; } }));
  }
  const seg = (v) => v ? String(v.toFixed(1)).replace('.', ',') + ' s' : 'sem';
  const chave = (nome, k) => h('label.chave', h('input', { type: 'checkbox', checked: ed[k], onchange: (e) => mudar(() => { ed[k] = e.target.checked; }) }), h('span', nome));
  let vozEm = 'fala';
  const ehFala = (c) => c.k === 'take' || c.k === 'orig', VOZES = new Set(GRUPOS[0][1].map(([k]) => k));
  // Música e som de fundo ficam sem os efeitos e o tom que só servem pra fala.
  function vestir(c, v) { let { fx, aj } = v; if (!ehFala(c)) { fx = fx.split('+').filter((x) => !VOZES.has(x)).join('+'); if (aj?.tom) { aj = { ...aj }; delete aj.tom; if (!Object.keys(aj).length) aj = null; } } c.fx = fx; c.aj = aj && { ...aj }; }
  function porVoz(v) {
    const x = achado(), l = new Set(escolhidos()); if (!l.size) return; const p = cena.lines[x.i]?.char;
    if (!varios.size && ehFala(x) && vozEm !== 'fala') for (const c of ed.clipes) if (c.k === x.k && c.faixa === x.faixa && (vozEm === 'geral' || cena.lines[c.i]?.char === p)) l.add(c);
    mudar(() => { for (const c of l) vestir(c, v); });
  }
  /** Todos os sons de um personagem. Quem foi dublado: só a dublagem, a voz original dele está muda. */
  function clipesDo(papel) { const l = ed.clipes.filter((c) => ehFala(c) && cena.lines[c.i]?.char === papel), vivos = l.filter((c) => !c.mudo); return (vivos.length ? vivos : l).map((c) => c.id); }
  const efeitoDe = (papel) => btn('Editar voz', { kind: 'mini', title: 'Escolhe todas as falas de ' + papel + ' pra pôr efeito, mudar o tom, o volume', onclick: () => escolherVarios(clipesDo(papel)) });
  /** Volume de cada personagem e do som de fundo, num lugar só. Mexe ao vivo, com o vídeo tocando. */
  function mesa() {
    const papeis = [...new Set(cena.lines.map((l) => l.char))], vivo = { vivo: () => M.ganhos(), cheio: false }; if (!papeis.length) return null;
    const volta = { ...vivo, vivo: () => { M.ganhos(); const f = pistas.querySelector(`[data-vol="${FUNDO}"]`); if (f) { f.value = ed.faixas[FUNDO].vol; f.title = 'Volume da faixa: ' + dizDb(+f.value); } } };
    return h('div.ed-mesa', h('h3', 'Personagens'), papeis.map((c) => h('div.ed-papel', regulador(c, -30, ALTO, .5, ed.papeis?.[c] || 0, dizDb, (v) => { ed.papeis = { ...ed.papeis, [c]: v }; }, vivo), efeitoDe(c))),
      cena.backing && [h('h3', 'Som do vídeo'), regulador('Som de fundo', -30, ALTO, .5, ed.faixas[FUNDO]?.vol || 0, dizDb, (v) => { ed.faixas[FUNDO] = { ...ed.faixas[FUNDO], vol: v }; }, volta)]);
  }
  function inspetor() {
    const x = achado();
    if (marca[0] != null && marca[1] != null && !x) return put(lado, h('h2', 'Trecho marcado'), h('p.nota', `De ${relogio(marca[0])} a ${relogio(marca[1])}.`), h('div.acoes', btn('Tirar esse trecho', { kind: 'prim', key: 'Del', onclick: tirarMarcado }), btn('Desmarcar', { key: 'Esc', onclick: () => { marca = [null, null]; pintarTrecho(); inspetor(); } })));
    if (sel?.k === 'parte' && x) {
      const k = ed.partes.indexOf(x), n = ed.partes.length; return put(lado, h('h2', n > 1 ? `Parte ${k + 1} de ${n}` : 'Vídeo'), h('p.nota', `Dura ${relogio(x.b - x.a)}. Puxe as pontas pra encurtar${n > 1 ? ', ou arraste pra mudar a ordem' : ''}.`),
        h('div.acoes', btn('Dividir na agulha', { key: 'S', onclick: dividir }), n > 1 && btn('Apagar parte', { key: 'Del', onclick: apagar })), n > 1 && h('div.acoes', btn('Trazer pra antes', { kind: 'mini', disabled: !k, onclick: () => mover(x.id, k - 1) }), btn('Levar pra depois', { kind: 'mini', disabled: k === n - 1, onclick: () => mover(x.id, k + 2) })));
    }
    if (varios.size) {
      const l = escolhidos(), so = [...new Set(l.map((c) => cena.lines[c.i]?.char || nomeFaixa(c.faixa)))], curto = Math.min(5, Math.max(.1, Math.min(...l.map((c) => c.ate - c.de)))), igual = (k) => l.every((c) => JSON.stringify(c[k] || null) === JSON.stringify(l[0][k] || null)) ? l[0][k] : null;
      return put(lado, h('h2', `${l.length} sons escolhidos`), h('p.nota', so.slice(0, 6).join(', ') + (so.length > 6 ? ` e mais ${so.length - 6}` : '') + '. O que mudar aqui vale pra todos.'),
        h('div.acoes', btn(l.some((c) => !c.mudo) ? 'Deixar mudos' : 'Ligar som', { key: 'M', onclick: calar }), btn('Apagar', { key: 'Del', onclick: apagar }), btn('Desmarcar', { key: 'Esc', onclick: () => escolher(null) })),
        regulador('Volume de todos', -30, ALTO, .5, igual('vol') || 0, dizDb, (v) => { for (const c of escolhidos()) c.vol = v; }), regulador('Entrada suave', 0, curto, .1, igual('fi') || 0, seg, (v) => { for (const c of escolhidos()) c.fi = v; }), regulador('Saída suave', 0, curto, .1, igual('fo') || 0, seg, (v) => { for (const c of escolhidos()) c.fo = v; }),
        painelVoz({ valor: { fx: igual('fx'), aj: igual('aj') }, volume: false, semVoz: !l.some(ehFala), mudou: porVoz }));
    }
    if (sel?.k === 'clipe' && x) {
      const l = cena.lines[x.i], len = x.ate - x.de, voz = x.k === 'take';
      return put(lado, h('h2', l ? l.char : nomeFaixa(x.faixa)), h('p.nota', voz ? nomeFaixa(x.faixa) : x.k === 'orig' ? 'Voz original' : x.k === 'musica' ? 'Arraste pra mudar onde começa e puxe as pontas pra cortar.' : '', l && legendaDe(cena, l) && h('q', legendaDe(cena, l))),
        h('div.acoes', btn(x.mudo ? 'Ligar som' : 'Deixar mudo', { key: 'M', onclick: calar }), btn('Dividir', { key: 'S', onclick: dividir }), btn('Apagar', { key: 'Del', onclick: apagar })),
        regulador('Volume', -30, ALTO, .5, x.vol || 0, dizDb, (v) => { x.vol = v; }), regulador('Entrada suave', 0, Math.min(5, Math.max(.1, len)), .1, x.fi || 0, seg, (v) => { x.fi = v; }), regulador('Saída suave', 0, Math.min(5, Math.max(.1, len)), .1, x.fo || 0, seg, (v) => { x.fo = v; }),
        painelVoz({ valor: { fx: x.fx, aj: x.aj }, volume: false, semVoz: !ehFala(x), mudou: (v) => porVoz(v), alem: l && escolha('Vale pra', [['fala', 'Só este pedaço'], ['papel', 'Todas de ' + l.char], ['geral', voz ? 'Todas de ' + nomeFaixa(x.faixa) : 'Todas as originais']].filter(([k]) => k !== 'papel' || new Set(ed.clipes.filter((c) => c.faixa === x.faixa).map((c) => cena.lines[c.i]?.char)).size > 1), vozEm, (k) => { vozEm = k; if (k !== 'fala') porVoz({ fx: x.fx, aj: x.aj }); }) }));
    }
    put(lado, h('h2', 'Vídeo todo'), regulador('Volume geral', -30, ALTO, .5, ed.vol || 0, dizDb, (v) => { ed.vol = v; }, { vivo: () => M.ganhos(), cheio: false }), mesa(), regulador('Começar escuro', 0, 5, .1, ed.abre || 0, seg, (v) => { ed.abre = v; }), regulador('Terminar escuro', 0, 5, .1, ed.fecha || 0, seg, (v) => { ed.fecha = v; }),
      cena.lines.length > 0 && h('div.ed-chaves', chave('Legenda no vídeo', 'legenda'), takes.length > 0 && chave('Nome de quem dubla', 'nome')), h('p.nota', 'Clique num som da linha do tempo pra mexer só nele, ou segure Ctrl e clique pra escolher vários. Segure Shift e arraste pra marcar um trecho e tirar.'),
      feitos.length > 0 && h('div.acoes', btn('Voltar ao original', { kind: 'mini', onclick: async () => { if (await perguntar('Voltar ao original?', 'Tira todos os cortes e ajustes desta edição. Dá pra desfazer depois.', 'Voltar ao original')) mudar(() => { ed = criarEdicao(cena, takes); sel = null; }); } })));
  }
  function atalhos() { modal('Atalhos', h('dl.ed-atalhos', [['K ou espaço', 'Play e pausa'], ['← e →', 'Pula 1 segundo'], ['Shift + ← e →', 'Pula 5 segundos'], ['J e L', 'Volta e avança 5 segundos'], [', e .', 'Um quadro pra trás e pra frente'], ['↑ e ↓', 'Vai pro corte de antes ou de depois'], ['Home e End', 'Começo e fim'], ['S', 'Divide na agulha'], ['I e O', 'Marca o começo e o fim de um trecho'], ['Del', 'Apaga o escolhido ou o trecho marcado'], ['M', 'Liga e desliga o som escolhido'], ['Ctrl + clique', 'Escolhe vários sons'], ['Ctrl+A', 'Escolhe todos os sons da faixa'], ['Ctrl+Z e Ctrl+Y', 'Desfaz e refaz'], ['+ e −', 'Zoom, também com Ctrl e a roda do mouse'], ['F', 'Tela cheia']].map(([k, n]) => [h('dt', k), h('dd', n)]))); }

  // ---------- gerar ----------
  async function gerar() {
    if (gerando) return; if (rodando) pausar(); const c = gerando = new AbortController(), barra = h('i'), diz = h('b', '0%'); let blob;
    put(cobre, h('div', h('h2', 'Gerando o vídeo'), h('div.barra', barra), h('p', diz, ` Leva ${fmtTime(duracao(ed))}, o tempo do vídeo. Vai assistindo.`), h('label.chave', h('input', { type: 'checkbox', checked: ouvindo, onchange: (e) => { ouvindo = e.target.checked; if (M.alto) M.alto.gain.value = ouvindo ? ajustes.volume : 0; } }), h('span', h('b', 'Ouvir enquanto gera'), h('small', 'Não muda nada no arquivo.'))), avisoAba(), btn('Cancelar', { onclick: () => c.abort() }))); cobre.hidden = false; cobre.classList.add('assistindo'); el.classList.add('gerando');
    try { blob = await M.gerar(ed, (p) => { barra.style.width = p * 100 + '%'; diz.textContent = Math.floor(p * 100) + '%'; }, c.signal, ouvindo); } catch (e) { if (e.name !== 'AbortError') toast(e.message, 'erro'); }
    gerando = null; cobre.hidden = true; cobre.classList.remove('assistindo'); el.classList.remove('gerando'); if (morto) return; M.mostrar(ed, 0); if (!blob) return;
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm', nome = d.title.replace(/ \(editado\)$/, '') + ' (editado).' + ext; baixarVideo(blob, nome); toast('Pronto. Também está em Minhas dublagens.');
    try { await dubs.save({ id: `${String(d.id).split('~')[0]}~${Date.now()}`, title: d.title.replace(/ \(editado\)$/, '') + ' (editado)', elenco: d.elenco || gente.map((p) => p.name).join(', '), nome, blob, thumb: d.thumb || '', date: Date.now(), item: d.item || null, ...(projeto.solto ? {} : { projeto: { takes, gente, musicas: musicas(), roteiro: cena.roteiro || null, ed: JSON.parse(foto()) } }) }); }
    catch { toast('O vídeo não coube em Minhas dublagens. Baixe agora.', 'erro'); }
  }

  // ---------- teclado e laço ----------
  function tecla(e) {
    if (document.querySelector('dialog.modal[open]') || !el.open) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key, alvo = e.target; if (gerando) return;
    if (alvo.matches?.('select,input[type=text],textarea')) return; const ctrl = e.ctrlKey || e.metaKey; let f;
    if (ctrl) f = { a: () => { const c = achado(), k = sel?.k === 'clipe' && c?.faixa; escolherVarios(ed.clipes.filter((x) => k ? x.faixa === k : x.k !== 'fundo' && x.k !== 'orig' || x.k === 'orig' && !x.mudo).map((x) => x.id)); }, z: () => e.shiftKey ? refazer() : desfazer(), y: refazer }[k];
    else if (!e.altKey) f = { ' ': () => !e.repeat && alternar(), k: () => !e.repeat && alternar(), ArrowLeft: () => ir(tempo() - (e.shiftKey ? 5 : 1)), ArrowRight: () => ir(tempo() + (e.shiftKey ? 5 : 1)), j: () => ir(tempo() - 5), l: () => ir(tempo() + 5), ',': () => { if (rodando) pausar(); ir(tempo() - QUADRO); }, '.': () => { if (rodando) pausar(); ir(tempo() + QUADRO); }, '<': () => ir(tempo() - QUADRO), '>': () => ir(tempo() + QUADRO), ArrowUp: () => ir(cortes().findLast((x) => x < tempo() - .03) ?? 0), ArrowDown: () => ir(cortes().find((x) => x > tempo() + .03) ?? duracao(ed)), Home: () => ir(0), End: () => { if (rodando) pausar(); ir(duracao(ed)); }, s: () => !e.repeat && dividir(), i: () => marcar(0), o: () => marcar(1), Delete: apagar, Backspace: apagar, m: calar, '+': () => daZoom(zoom * 1.4), '=': () => daZoom(zoom * 1.4), '-': () => daZoom(zoom / 1.4), f: () => telaCheia(quadro), '?': atalhos }[k];
    if (f) { e.preventDefault(); e.stopPropagation(); f(); }
  }
  function laco() {
    if (morto) return; if (ed) { if (rodando && M.tocando && M.t >= duracao(ed)) { pausar(); } M.desenhar(); const t = tempo(); agulha.style.transform = `translateX(${CAB + t * zoom}px)`; agora.textContent = relogio(t); if (rodando || gerando) seguir(); if (gerando && document.hidden) agora.textContent = ''; }
    raf = requestAnimationFrame(laco);
  }
  const medir = new ResizeObserver(() => { if (ed) linhaDoTempo(); });
  el.addEventListener('cancel', (e) => { if (e.target !== el) return; if (gerando) e.preventDefault(); else if (marca[0] != null || marca[1] != null || sel) { e.preventDefault(); marca = [null, null]; pintarTrecho(); escolher(null); } });
  el.addEventListener('close', (e) => { if (e.target !== el || morto) return; morto = true; aberto = null; gerando?.abort(); cancelAnimationFrame(raf); medir.disconnect(); removeEventListener('keydown', tecla, true); if (ed) gravar(); M.fechar(); el.remove(); aoFechar?.(); });
  aberto = el; document.body.append(el); el.tabIndex = -1; el.showModal(); el.focus(); trazer(); addEventListener('keydown', tecla, true);
  put(cobre, h('div', h('h2', 'Abrindo o editor'))); cobre.hidden = false;
  M.abrir().then(async () => {
    if (morto) return; ed = projeto.ed?.v === 1 ? acertar(JSON.parse(JSON.stringify(projeto.ed)), cena, takes) : criarEdicao(cena, takes); await voltarMusicas(); if (morto) return; cobre.hidden = true; medir.observe(linha); tudo(); botao(); laco(); await M.mostrar(ed, 0);
    await M.miniaturas(Math.min(40, Math.max(8, Math.ceil(cena.fim / 3))), (i, c) => { minis[i] = c; }); if (!morto && minis.length) pistaVideo(pistas.querySelector('.video'));
  }).catch((e) => { toast('Não consegui abrir o editor. ' + e.message, 'erro'); el.close(); });
  return el;
}
