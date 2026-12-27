import { h, btn, icon, avatar, toast, put, fmtTime, saveFile, rostoSVG } from '../ui.js';
import { ajustes, salvar, contar } from '../ajustes.js';
import { Mistura, acordar, ctx } from '../audio.js';
import { Palco } from '../palco.js';
import { dubs } from '../banco.js';
import { sala } from '../sala.js';
import { player, volume, telaCheia } from '../player.js';
import { filaDeCenas, botaoLado, pedirPapagaio } from './sala.js';
import { abrirCatalogo } from './biblioteca.js';

const ABERTURA = 2.8;
const FORMATOS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export function telaAssistir() {
  const cena = sala.cena, tela = h('main.assistir'), palco = new Palco('palco', ajustes.qualidade), inicio = Date.now(), prontos = {};
  let versao = 0, mist = null, raf, morto = false, vez = 0, rec = null, tocou = false, abriu, boca = null, falando = null, video = null, rostos = new Map(), contou = false, votei = false;
  const placa = h('div.placa'), barra = h('i'), tempo = h('span.osd'), legenda = h('p.legenda'), controles = h('div.acoes'), abas = h('div.abas'), turma = h('aside.turma'), urna = h('div.urna');
  const quem = (id) => sala.estado?.players.find((p) => p.id === id), linhaEm = (t) => cena.lines.findLast((l) => l.times.some((x) => t >= x && t <= x + l.dur + .3));
  const aoVivo = h('div.moldura', palco.canvas, placa), sob = h('div.sob'), palanque = h('div.palanque', aoVivo, h('div.trilho', barra), legenda, sob);
  const opcao = (k, nome) => h('label.chave', h('input', { type: 'checkbox', checked: ajustes[k], onchange: (e) => { salvar({ [k]: e.target.checked }); if (tocou && !mist) painel(); } }), h('span', nome));
  put(sob, tempo, abas, volume((v) => mist?.volume(v)), btn('Tela cheia', { kind: 'mini', key: 'F', onclick: () => telaCheia(aoVivo) }));

  function lateral() {
    const s = sala.estado; if (!s) return;
    put(turma, botaoLado(), s.players.map((p) => h('div.pessoa', { 'data-pid': p.id, class: p.on ? '' : 'fora' }, avatar(p, 46, .3), h('div', h('b', p.name), h('small', Object.entries(s.cast).filter(([, l]) => l.includes(p.id)).map(([c]) => c).join(', ') || 'Plateia')))), filaDeCenas());
  }
  function votar() {
    const v = sala.estado?.votacao; if (!v) return put(urna); if (!urna.firstChild) setTimeout(() => urna.scrollIntoView({ block: 'end', behavior: 'smooth' }), 350);
    if (v.fim && !contou) { contou = true; if (v.venceu.includes(sala.pid)) contar('trofeus'); }
    put(urna, v.fim ? [h('h2', v.venceu.length ? 'Melhor voz da noite' : 'Ninguém votou'), h('div.cedulas', v.venceu.map((id) => quem(id) && h('div.venceu', avatar(quem(id), 130, 1), h('b', quem(id).name))))]
      : [h('h2', v.votos[sala.pid] ? 'Voto na urna! Esperando a galera' : 'Quem mandou melhor?'), h('div.cedulas', v.quem.filter((id) => id !== sala.pid && quem(id)).map((id) => h('button', { 'aria-pressed': String(v.votos[sala.pid] === id), onclick: () => sala.agir({ t: 'voto', em: id }) }, avatar(quem(id), 96), h('b', quem(id).name)))), sala.anfitriao && btn('Encerrar votação', { kind: 'mini', onclick: () => sala.contarVotos(true) })]);
  }
  function painel() {
    const s = sala.estado; if (!s) return;
    const A = sala.anfitriao, n = sala.versoes, f = prontos[versao], prox = s.fila[0];
    put(abas, n > 1 && Array.from({ length: n }, (_, k) => h('button', { 'aria-selected': String(k === versao), role: 'tab', disabled: !!mist || (!A && !prontos[k]), onclick: () => { versao = k; mostrarPlayer(); painel(); } }, `Versão ${k + 1}`)));
    if (mist) return put(controles, A && btn('Parar', { ic: 'square', onclick: () => sala.play(-1) }));
    const mudou = f && f.opc !== opcoes();
    put(controles,
      !tocou && (A ? h('button.btn.prim.grande', { onclick: () => sala.play(versao) }, icon('play'), 'Dar o play pra todos') : h('p.nota', 'Tudo pronto. O dono da sala dá o play.')),
      f && !mudou && btn('Baixar vídeo', { ic: 'download', kind: 'prim grande', onclick: () => saveFile(f.blob, f.nome) }),
      tocou && (!f || mudou) && btn(f ? 'Refazer vídeo com essas opções' : 'Gerar o vídeo', { ic: 'rotate-ccw', kind: 'prim grande', title: 'Toca a cena de novo só pra você e grava', onclick: () => tocar(versao) }),
      A && tocou && [prox ? btn('Próxima: ' + (prox.title.length > 26 ? prox.title.slice(0, 25) + '…' : prox.title), { ic: 'ff', kind: 'grande', onclick: () => sala.passarDaFila() }) : btn('Escolher a próxima', { ic: 'ff', kind: 'grande', onclick: abrirCatalogo }),
        btn('Ver juntos de novo', { onclick: () => sala.play(versao) }), btn('Trocar papéis', { onclick: () => sala.irPapeis() }), btn('Papagaio', { onclick: () => pedirPapagaio() })],
      tocou && h('fieldset.opc.exporta', h('legend', 'No vídeo'), opcao('nomeNoVideo', 'Quem dubla'), opcao('legendaNoVideo', 'Legenda')));
  }
  const opcoes = () => [ajustes.nomeNoVideo, ajustes.legendaNoVideo, ajustes.tamanhoLegenda].join();
  function mostrarPlayer() {
    video?.fechar(); video = null; const f = prontos[versao]; if (!f || mist) return palanque.isConnected || cine.children[1].replaceWith(palanque);
    video = player(f.blob); if (f.thumb) video.video.poster = f.thumb; (palanque.isConnected ? palanque : cine.children[1]).replaceWith(video);
  }
  async function preparaRostos() {
    rostos = new Map(await Promise.all(sala.estado.players.map(async (p) => [p.id, { p, im: await Promise.all([0, .35, .7, 1].map(async (a) => { const im = new Image(240, 240); im.src = 'data:image/svg+xml,' + encodeURIComponent(rostoSVG(p, a)); await im.decode().catch(() => {}); return im; })) }])));
  }
  async function tocar(v) {
    parar(); if (v < 0) return;
    video?.fechar(); if (video) { video.replaceWith(palanque); video = null; }
    versao = v; const minha = ++vez; painel();
    try { await abriu; await acordar(); await preparaRostos(); } catch { return; }
    await palco.preparar(0); if (minha !== vez || morto) return;
    const dest = ctx().createMediaStreamDestination(), mime = FORMATOS.find((f) => window.MediaRecorder?.isTypeSupported(f)), abertura = sala.estado.regras.abertura && Object.values(sala.estado.cast).flat().length;
    palco.legenda = (t) => ajustes.legendaNoVideo ? linhaEm(t)?.caption : ''; palco.tamanho = ajustes.tamanhoLegenda;
    palco.nome = (t) => { const l = ajustes.nomeNoVideo && linhaEm(t), r = l && rostos.get(sala.ator(l.char, v)); return r && { nome: r.p.name, papel: l.char, im: r.im[Math.min(3, mist.nivel() * 4 | 0)] }; };
    palco.abertura = abertura ? [...new Set(cena.chars.map((c) => sala.ator(c.name, v)))].map((id) => rostos.get(id)).filter(Boolean).map((r) => ({ nome: r.p.name, im: r.im[2] })) : null;
    mist = new Mistura(cena, { voz: (l) => sala.ator(l.char, v) ? sala.take(l, v) || 'original' : 'original', fundo: 1, gravarEm: dest });
    if (mime) {
      const fluxo = new MediaStream([...palco.canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]), r = new MediaRecorder(fluxo, { mimeType: mime, videoBitsPerSecond: 5e6 * ajustes.qualidade ** 2, audioBitsPerSecond: 160000 }), partes = [];
      const este = rec = { r, valeu: false, furou: document.hidden, opc: opcoes() };
      r.ondataavailable = (e) => e.data.size && partes.push(e.data);
      r.onstop = () => { fluxo.getTracks().forEach((t) => t.stop()); if (este.valeu && !este.furou) guardar(v, new Blob(partes, { type: mime.split(';')[0] }), este.opc); };
      r.start(1000);
    }
    mist.tocar(abertura ? -ABERTURA : 0, cena.fim); palco.tocar(() => mist?.t ?? 0); painel(); tela.classList.add('rodando');
  }
  function parar(fim) {
    if (!mist) return; vez++; mist.parar(); mist = null; palco.parar(); tocou = true; tela.classList.remove('rodando'); falando = boca = null;
    if (rec) { rec.valeu = !!fim; if (rec.r.state !== 'inactive') rec.r.stop(); rec = null; }
    legenda.textContent = ''; put(placa); turma.querySelectorAll('.falando').forEach((e) => e.classList.remove('falando')); if (!morto) painel();
    if (fim && sala.anfitriao) sala.abrirVotacao();
  }
  async function guardar(v, blob, opc) {
    const s = sala.estado, titulo = cena.title, c = document.createElement('canvas'); c.width = 320; c.height = 240;
    if (!Object.keys(prontos).length) contar('cenas');
    const im = palco.imgs.get(cena.lines[0].image); if (im) { const k = Math.max(320 / im.width, 240 / im.height); c.getContext('2d').drawImage(im, (320 - im.width * k) / 2, (240 - im.height * k) / 2, im.width * k, im.height * k); }
    const thumb = im ? c.toDataURL('image/jpeg', .8) : '';
    const nome = `${titulo}${s && sala.versoes > 1 ? ' - versão ' + (v + 1) : ''} (dublado).${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    prontos[v] = { blob, nome, opc, thumb }; if (!morto && !mist) { mostrarPlayer(); painel(); }
    try { await dubs.save({ id: `${inicio}-${v}`, title: titulo, elenco: [...rostos.values()].filter((r) => r.p.total).map((r) => r.p.name).join(', '), nome, blob, thumb: thumb || s?.pack?.thumb || '', date: Date.now() }); }
    catch { toast('Sem espaço pra guardar em Minhas dublagens, mas dá pra baixar agora.', 'erro'); }
  }
  function quadro() {
    if (morto) return; const t = mist ? Math.max(0, mist.t) : 0; barra.style.width = Math.min(100, t / cena.fim * 100) + '%'; tempo.textContent = `${fmtTime(t)} / ${fmtTime(cena.fim)}`;
    if (mist) {
      const l = mist.t >= 0 ? linhaEm(t) : null, id = l && sala.ator(l.char, versao);
      if (falando !== l) { falando = l; const p = quem(id); boca = null; put(placa, l && !ajustes.nomeNoVideo && [p && (boca = avatar(p, 84)), h('div', h('b', p ? p.name : 'Voz original'), h('small', l.char))]); legenda.textContent = ajustes.legendaNoVideo ? '' : l?.caption || ''; turma.querySelectorAll('.pessoa').forEach((e) => e.classList.toggle('falando', !!id && e.dataset.pid === id)); }
      const a = mist.nivel(); boca?.abrir(a); if (id) turma.querySelector(`[data-pid="${CSS.escape(id)}"] .avatar`)?.abrir(a);
      if (mist.t >= cena.fim) parar(true);
    }
    raf = requestAnimationFrame(quadro);
  }
  const play = ({ detail }) => tocar(detail.versao), mudou = () => { lateral(); votar(); if (!mist) painel(); }, visivel = () => { if (document.hidden && rec) rec.furou = true; };
  const tecla = (e) => { if (e.key.toLowerCase() === 'f' && !e.target.matches('input,select') && !document.querySelector('dialog[open]')) telaCheia(video ? video.querySelector('.moldura') : aoVivo); };
  const cine = h('section.cinema', h('h1', cena.title), palanque, urna, controles); tela.append(turma, cine);
  sala.addEventListener('play', play); sala.addEventListener('mudou', mudou); document.addEventListener('visibilitychange', visivel); addEventListener('keydown', tecla);
  tela.sair = () => { morto = true; parar(); cancelAnimationFrame(raf); palco.fechar(); video?.fechar(); if (document.fullscreenElement) document.exitFullscreen(); sala.removeEventListener('play', play); sala.removeEventListener('mudou', mudou); document.removeEventListener('visibilitychange', visivel); removeEventListener('keydown', tecla); };
  abriu = palco.abrir(cena); abriu.then(() => palco.preparar(0)).catch((e) => toast(e.message, 'erro'));
  mudou(); quadro(); return tela;
}
