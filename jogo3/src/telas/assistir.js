import { h, btn, avisoAba, perguntar, icon, avatar, toast, trazer, put, fmtTime } from '../ui.js';
import { ajustes, salvar, contar } from '../ajustes.js';
import { Mistura, acordar, ctx } from '../audio.js';
import { Palco } from '../palco.js';
import { dubs } from '../banco.js';
import { sala } from '../sala.js';
import { baixarVideo } from '../comprimir.js';
import { formatoDeVideo, gravador, carregarRostos } from '../filme.js';
import { laco, leve } from '../leve.js';
import { player, volume, telaCheia } from '../player.js';
import { legendaDe, traduzirCena, temTradutor } from '../traduzir.js';
import { telaGravar } from './gravar.js';
import { abrirEditor, editorAberto, projetoDa } from './editor.js';
import { limparEdicao } from '../edicao.js';
import { rostoDe } from './perfil.js';
import { filaDeCenas, botaoLado } from './sala.js';
import { abrirModos } from './modos.js';
import { abrirCatalogo } from './biblioteca.js';

const ABERTURA = 3;

export function telaAssistir() {
  sala.cena.roteiro = sala.estado.roteiro; const cena = sala.cena, tela = h('main.assistir'), palco = new Palco('palco', ajustes.qualidade), inicio = Date.now(), prontos = {}, projetos = {}, recebidas = {};
  let versao = 0, mist = null, raf, morto = false, vez = 0, rec = null, tocou = false, abriu, boca = null, falando = null, video = null, rostos = new Map(), contou = false, prep = null, avulsa = null, refeito = sala.estado.refeito?.n || 0;
  const placa = h('div.placa'), barra = h('i'), tempo = h('span.osd'), legenda = h('p.legenda'), faixa = h('p.legenda-baixo'), baixa = h('section.baixa'), depois = h('section.depois'), abas = h('div.abas'), turma = h('aside.turma'), urna = h('div.urna');
  const quem = (id) => sala.estado?.players.find((p) => p.id === id), linhaEm = (t) => cena.lines.findLast((l) => l.times.some((x) => t >= x && t <= x + l.dur + .3));
  const aoVivo = h('div.moldura', palco.canvas, placa, legenda), sob = h('div.sob'), palanque = h('div.palanque', aoVivo, h('div.trilho', barra), sob);
  const opcao = (k, nome) => h('label.chave', h('input', { type: 'checkbox', checked: ajustes[k], disabled: !!prep, onchange: (e) => { salvar({ [k]: e.target.checked }); painel(); } }), h('span', nome));
  const naTela = (k, nome) => h('label.chave', h('input', { type: 'checkbox', checked: ajustes[k], onchange: (e) => { salvar({ [k]: e.target.checked }); falando = 0; } }), h('span', nome));
  put(sob, tempo, abas, h('fieldset.opc.exporta', h('legend', 'Na tela'), naTela('verNome', 'Quem dubla'), naTela('verLegenda', 'Legenda')), volume((v) => mist?.volume(v)), btn('Tela cheia', { kind: 'mini', key: 'F', onclick: () => telaCheia(aoVivo) }));

  // A legenda fica embaixo do vídeo, pra não tampar a cena. Só em tela cheia ela vai pro rodapé da imagem.
  let escrita = ''; const escrever = (x) => { if (x !== escrita) { escrita = x; faixa.textContent = legenda.textContent = x; } };
  function lateral() {
    const s = sala.estado; if (!s) return;
    put(turma, botaoLado(), s.players.map((p) => h('div.pessoa', { 'data-pid': p.id, class: p.on ? '' : 'fora' }, rostoDe(p, 46), h('div', h('b', p.name), h('small', Object.entries(s.cast).filter(([, l]) => l.includes(p.id)).map(([c]) => c).join(', ') || 'Plateia')))), filaDeCenas());
  }
  function votar() {
    const v = sala.estado?.votacao; if (!v) return put(urna); if (!urna.firstChild) setTimeout(() => urna.scrollIntoView({ block: 'end', behavior: 'smooth' }), 350);
    if (v.fim && !contou) { contou = true; if (v.venceu.includes(sala.pid)) contar('trofeus'); }
    put(urna, v.fim ? [h('h2', v.venceu.length ? 'Melhor voz da noite' : 'Ninguém votou'), h('div.cedulas', v.venceu.map((id) => quem(id) && h('div.venceu', avatar(quem(id), 130, 1), h('b', quem(id).name))))]
      : [h('h2', v.votos[sala.pid] ? 'Voto na urna! Esperando a galera' : 'Quem mandou melhor?'), h('div.cedulas', v.quem.filter((id) => id !== sala.pid && quem(id)).map((id) => h('button', { 'aria-pressed': String(v.votos[sala.pid] === id), onclick: () => sala.agir({ t: 'voto', em: id }) }, avatar(quem(id), 96), h('b', quem(id).name)))), sala.anfitriao && btn('Encerrar votação', { kind: 'mini', onclick: () => sala.contarVotos(true) })]);
  }
  function painel() {
    const s = sala.estado; if (!s) return; const A = sala.anfitriao, n = sala.versoes, f = prontos[versao], prox = s.fila[0], velho = f && f.refeito !== (s.refeito?.n || 0), tocando = mist && !prep;
    put(abas, n > 1 && Array.from({ length: n }, (_, k) => h('button', { 'aria-selected': String(k === versao), role: 'tab', disabled: !!mist, onclick: () => { versao = k; mostrarPlayer(); painel(); } }, `Versão ${k + 1}`)));
    if (tocando) { put(baixa, h('h2', cena.title), h('p.nota', 'Tocando pra todo mundo.'), A && btn('Parar', { ic: 'square', onclick: () => sala.play(-1) })); return put(depois); }
    if (!tocou) put(baixa, h('h2', cena.title), A ? h('button.btn.prim.grande', { onclick: () => sala.play(versao) }, icon('play'), 'Dar o play pra todos') : h('p.nota', 'Tudo pronto. O dono da sala dá o play.'));
    else {
      const novo = f && !velho && f.opc === opcoes(), edita = !prep && btn('Editar vídeo', { kind: 'grande', onclick: () => editar() }), dela = !prep && recebidas[versao] && btn('Abrir edição de ' + recebidas[versao].quem, { onclick: async () => { if (!projetos[versao]?.ed || await perguntar('Abrir a edição de ' + recebidas[versao].quem + '?', 'Ela entra no lugar da sua edição deste vídeo.', 'Abrir')) editar(true); } }); if (prep) { prep.texto = h('span', 'Preparando 0%'); }
      put(baixa, h('h2', cena.title), velho && h('p.nota', `${s.refeito.quem} regravou. O vídeo sai com a voz nova.`),
        h('button.btn.prim.grande', { disabled: !!prep, onclick: () => novo ? baixarVideo(f.blob, f.nome) : preparar() }, prep ? prep.texto : [icon('download'), 'Baixar vídeo']), edita, dela,
        prep ? h('p.nota', `Leva ${fmtTime(cena.fim)}, o tempo da cena. `, avisoAba(), btn('Cancelar', { kind: 'mini ghost', onclick: () => parar() })) : [opcao('nomeNoVideo', 'Com o nome de quem dubla'), opcao('legendaNoVideo', 'Com legenda')], n > 1 && abas);
    }
    const meu = tocou && !prep && sala.linhasDe(sala.pid).length > 0;
    put(depois, (A || meu) && tocou && !prep && [h('h3', 'E agora?'), h('div.acoes', A && (prox ? btn('Próxima: ' + (prox.title.length > 26 ? prox.title.slice(0, 25) + '…' : prox.title), { ic: 'ff', onclick: () => sala.passarDaFila() }) : btn('Escolher a próxima', { ic: 'ff', onclick: () => abrirCatalogo() })),
      meu && btn('Regravar minhas falas', { onclick: regravar }), A && [btn('Ver juntos de novo', { onclick: () => sala.play(versao) }), btn('Trocar papéis', { onclick: () => sala.irPapeis() }), btn('Outro modo', { title: 'Jogar essa cena de novo em outro modo', onclick: abrirModos }), btn('Voltar pra sala', { ic: 'arrow-left', onclick: () => sala.voltarSala() })])], tocou && !prep && eraPraSer());
  }
  // Improviso e Roteiro trocado: a graça de comparar com o que o personagem dizia de verdade.
  let comparou = false; function eraPraSer() {
    const ls = cena.lines.filter((l) => l.i in (cena.roteiro || {}) && l.caption && sala.take(l, versao)); if (!ls.length) return null;
    return h('details.era-ser', { open: comparou, ontoggle: (e) => { comparou = e.target.open; } }, h('summary', 'O que era pra ser'), h('ul', ls.map((l) => { const virou = legendaDe(cena, l); return h('li', h('small', l.char), h('span', l.caption), virou && h('b', 'Virou: ' + virou)); })));
  }
  // Mudou uma opção ou alguém regravou: o vídeo é refeito em silêncio e baixa sozinho no fim.
  function preparar() { prep = {}; tocar(versao, true); }
  // Cada um refaz só as falas que quiser. O resto da cena, e dos outros, fica como está.
  function regravar() {
    video?.video.pause(); const d = avulsa = h('dialog.catalogo.avulsa'), t = telaGravar({ volta: () => d.close() }); d.append(h('div.topo-avulsa', btn('Voltar pro vídeo', { ic: 'arrow-left', kind: 'preto', onclick: async () => { const n = t.mudadas(); if (n && await perguntar('Usar o que você regravou?', n === 1 ? 'Você regravou uma fala e ainda não confirmou.' : `Você regravou ${n} falas e ainda não confirmou.`, 'Usar as novas', 'Deixar as antigas')) t.usar(); d.close(); } }), h('p', 'Escolha uma fala e regrave. As outras ficam como estão.')), t);
    d.addEventListener('cancel', (e) => { if (e.target === d && t.mudadas()) { e.preventDefault(); d.querySelector('.topo-avulsa .btn').click(); } }); d.addEventListener('close', () => { t.sair(); d.remove(); avulsa = null; }); document.body.append(d); d.showModal(); trazer();
  }
  // Editor: cortes, volumes e faixas. A edição fica guardada junto com a dublagem.
  async function editar(dela) {
    video?.video.pause(); const v = versao, id = `${inicio}-${v}`, salvo = await dubs.get(id).catch(() => null), p = projetoDa(cena, v); p.ed = projetos[v]?.ed || salvo?.projeto?.ed; p.musicas = projetos[v]?.musicas || salvo?.projeto?.musicas || []; projetos[v] = p; await acordar();
    if (dela === true && recebidas[v]) { const e = limparEdicao(recebidas[v].ed, cena, p.takes); if (e) p.ed = e; else toast('Essa edição não abriu aqui', 'erro'); }
    if (!morto && !mist) abrirEditor({ cena, projeto: p, d: { id, title: cena.title, item: sala.estado.pack, thumb: prontos[v]?.thumb || sala.estado.pack?.thumb },
      enviar: sala.modo === 'solo' ? null : (e) => { sala.agir({ t: 'edicao', v, r: sala.estado.rodada, texto: JSON.stringify(e) }); toast(e.clipes.some((c) => c.k === 'musica') ? 'Mandei, mas a música fica só com você.' : 'Mandei. Cada um pode abrir, mexer e baixar.'); } });
  }
  const chegou = ({ detail: m }) => { if (m.r !== sala.estado?.rodada || m.v >= sala.versoes) return; try { recebidas[m.v] = { quem: String(m.quem || 'Alguém').slice(0, 40), ed: JSON.parse(m.texto) }; } catch { return; } toast(`${recebidas[m.v].quem} mandou a edição do vídeo.`, '', !editorAberto() && ['Abrir', () => { if (!morto && !mist) { versao = m.v; tocou = true; editar(true); } }]); if (!mist) painel(); };
  const sairDoEditor = () => { const e = editorAberto(); if (e) { e.close(); toast('Sua edição ficou guardada. É só abrir Editar de novo.'); } };
  const opcoes = () => [ajustes.nomeNoVideo, ajustes.legendaNoVideo, ajustes.tamanhoLegenda, ajustes.traduzir].join();
  // Guardadas junto do vídeo: em Minhas dublagens o player mostra quem fala em cada pedaço.
  const falasDe = (v, ini = 0) => cena.lines.flatMap((l) => { const p = quem(sala.ator(l.char, v)); return p && sala.take(l, v) ? l.times.map((t) => ({ de: t + ini, ate: t + ini + l.dur, quem: p.name, texto: legendaDe(cena, l) || '' })) : []; }).sort((a, b) => a.de - b.de);
  function mostrarPlayer() {
    const f = prontos[versao]; video?.fechar(); video = null; let novo = palanque;
    if (f) { novo = video = player(f.blob, { simples: true }); if (f.thumb) video.video.poster = f.thumb; video.querySelector('.moldura').append(legenda); if (!f.comLegenda) video.querySelector('.teclas').append(naTela('verLegenda', 'Legenda')); } else aoVivo.append(legenda);
    if (cine.firstChild !== novo) cine.firstChild.replaceWith(novo);
  }
  async function tocar(v, quieto) {
    const p = quieto ? prep : null; parar(); if (v < 0) return; prep = p;
    if (!quieto) { sairDoEditor(); if (avulsa?.isConnected) { avulsa.querySelector('.gravar').usar(); avulsa.close(); } if (cine.firstChild !== palanque) { video?.fechar(); video = null; cine.firstChild.replaceWith(palanque); } } else video?.video.pause();
    versao = v; const minha = ++vez; painel();
    try { await abriu; await acordar(); rostos = await carregarRostos(sala.estado.players); } catch { return; }
    await palco.preparar(0); if (minha !== vez || morto) return;
    const dest = ctx().createMediaStreamDestination(), mime = formatoDeVideo(), abertura = sala.estado.regras.abertura && Object.values(sala.estado.cast).flat().length;
    const comNome = ajustes.nomeNoVideo, comLegenda = ajustes.legendaNoVideo;
    palco.legenda = (t) => { const l = comLegenda && linhaEm(t); return l ? legendaDe(cena, l) : ''; }; palco.tamanho = ajustes.tamanhoLegenda;
    palco.nome = (t) => { const l = comNome && linhaEm(t), r = l && rostos.get(sala.ator(l.char, v)); return r && { nome: r.p.name, papel: l.char, im: r.im[Math.min(3, mist.nivel() * 4 | 0)] }; };
    palco.abertura = abertura ? { titulo: cena.title, elenco: [...new Set(cena.chars.map((c) => sala.ator(c.name, v)))].map((id) => rostos.get(id)).filter(Boolean).map((r) => ({ nome: r.p.name, papel: cena.chars.filter((c) => sala.ator(c.name, v) === r.p.id).map((c) => c.name).join(', '), im: r.im[2] })) } : null;
    mist = new Mistura(cena, { voz: (l) => sala.ator(l.char, v) ? sala.take(l, v) || 'original' : 'original', fundo: 1, gravarEm: dest }); if (quieto) mist.volume(0); 
    if (mime) {
      const r = gravador(palco, dest, mime), partes = [];
      const este = rec = { r, valeu: false, furou: document.hidden, opc: opcoes(), refeito: sala.estado.refeito?.n || 0, baixar: !!quieto, comLegenda, ini: abertura ? ABERTURA : 0 };
      r.ondataavailable = (e) => e.data.size && partes.push(e.data);
      r.onstop = () => { r.stream.getTracks().forEach((t) => t.stop()); if (este.valeu && !este.furou) guardar(v, new Blob(partes, { type: mime.split(';')[0] }), este); else if (este.valeu && !este.baixar) toast('A aba ficou escondida, então o vídeo não foi guardado. Clique em Baixar vídeo pra gerar de novo.'); else if (este.valeu) toast('A aba ficou escondida e o vídeo saiu falhado. Clique em Baixar de novo e deixe ela aberta.', 'erro'); };
      r.start(1000);
    }
    mist.tocar(abertura ? -ABERTURA : 0, cena.fim); palco.tocar(() => mist?.t ?? 0); painel(); if (!quieto) tela.classList.add('rodando');
  }
  function parar(fim) {
    if (!mist) { if (prep) { prep = null; vez++; } return; } const quieto = !!prep; prep = null; vez++; mist.parar(); mist = null; palco.parar(); palco.copia = null; tocou = true; tela.classList.remove('rodando'); falando = boca = null;
    if (rec) { rec.valeu = !!fim; if (rec.r.state !== 'inactive') rec.r.stop(); rec = null; }
    escrever(''); put(placa); turma.querySelectorAll('.falando').forEach((e) => e.classList.remove('falando')); if (!morto) painel();
    if (fim && !quieto && sala.anfitriao) sala.abrirVotacao();
  }
  async function guardar(v, blob, { opc, refeito, baixar, comLegenda, ini }) {
    const s = sala.estado, projeto = s ? projetoDa(cena, v) : null, falas = s ? falasDe(v, ini) : [], titulo = cena.title, c = document.createElement('canvas'); c.width = 320; c.height = 240;
    if (!Object.keys(prontos).length) contar('cenas');
    const im = palco.imgs.get(cena.lines[0].image); if (im) { const k = Math.max(320 / im.width, 240 / im.height); c.getContext('2d').drawImage(im, (320 - im.width * k) / 2, (240 - im.height * k) / 2, im.width * k, im.height * k); }
    const thumb = im ? c.toDataURL('image/jpeg', .8) : '';
    const nome = `${titulo}${s && sala.versoes > 1 ? ' - versão ' + (v + 1) : ''} (dublado).${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    prontos[v] = { blob, nome, opc, thumb, refeito, comLegenda, ini }; if (!morto && !mist) { mostrarPlayer(); painel(); } if (baixar && !morto) baixarVideo(blob, nome);
    try { const antes = await dubs.get(`${inicio}-${v}`); if (antes?.projeto?.ed && projeto) Object.assign(projeto, { ed: antes.projeto.ed, musicas: antes.projeto.musicas || [] }); await dubs.save({ id: `${inicio}-${v}`, title: titulo, elenco: [...rostos.values()].filter((r) => r.p.total).map((r) => r.p.name).join(', '), nome, blob, thumb: thumb || s?.pack?.thumb || '', date: Date.now(), item: s?.pack || null, projeto, falas }); }
    catch { toast('Sem espaço pra guardar em Minhas dublagens, mas dá pra baixar agora.', 'erro'); }
  }
  function quadro() {
    const t = mist ? Math.max(0, mist.t) : 0; barra.style.width = Math.min(100, t / cena.fim * 100) + '%'; tempo.textContent = `${fmtTime(t)} / ${fmtTime(cena.fim)}`;
    if (mist && prep) { if (prep.texto) prep.texto.textContent = `Preparando ${Math.min(99, Math.round(t / cena.fim * 100))}%`; if (mist.t >= cena.fim) parar(true); }
    else if (mist) {
      const l = mist.t >= 0 ? linhaEm(t) : null, id = l && sala.ator(l.char, versao);
      if (falando !== l) { falando = l; const p = quem(id); boca = null; put(placa, l && ajustes.verNome && [p && (boca = avatar(p, 84)), h('div', h('b', p ? p.name : 'Voz original'), h('small', l.char))]); escrever(ajustes.verLegenda && l ? legendaDe(cena, l) : ''); turma.querySelectorAll('.pessoa').forEach((e) => e.classList.toggle('falando', !!id && e.dataset.pid === id)); }
      const a = mist.nivel(); boca?.abrir(a); if (id) turma.querySelector(`[data-pid="${CSS.escape(id)}"] .avatar`)?.abrir(a);
      if (mist.t >= cena.fim) parar(true);
    }
    else { const f = video && prontos[versao], l = f && ajustes.verLegenda && !f.comLegenda && !video.video.paused ? linhaEm(video.video.currentTime - f.ini) : null; escrever(l ? legendaDe(cena, l) : ''); }
  }
  const play = ({ detail }) => tocar(detail.versao), mudou = () => { const r = sala.estado?.refeito; if (r && r.n !== refeito) { refeito = r.n; toast(`${r.quem} regravou. Dá pra ver de novo com a voz nova.`); } lateral(); votar(); if (!mist) painel(); }, visivel = () => { if (document.hidden && rec) rec.furou = true; };
  const tecla = (e) => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.matches('input,select') && !document.querySelector('dialog[open]')) telaCheia(video || aoVivo); };
  const cine = h('section.cinema', palanque, faixa, h('div.fim', baixa, urna, depois)); tela.append(turma, cine);
  sala.addEventListener('play', play); sala.addEventListener('mudou', mudou); sala.addEventListener('edicao', chegou); document.addEventListener('visibilitychange', visivel); addEventListener('keydown', tecla);
  tela.sair = () => { morto = true; avulsa?.close(); sairDoEditor(); parar(); raf(); palco.fechar(); video?.fechar(); if (document.fullscreenElement) document.exitFullscreen(); sala.removeEventListener('play', play); sala.removeEventListener('mudou', mudou); sala.removeEventListener('edicao', chegou); document.removeEventListener('visibilitychange', visivel); removeEventListener('keydown', tecla); };
  abriu = palco.abrir(cena); abriu.then(() => !mist && palco.mostrar(0, 4)).catch((e) => toast(e.message, 'erro'));
  if (ajustes.traduzir && temTradutor) traduzirCena(cena).catch(() => {});
  mudou(); raf = laco(() => leve() ? 30 : 60, quadro); return tela;
}
