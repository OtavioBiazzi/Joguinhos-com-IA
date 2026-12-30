import { h, btn, avisoAba, perguntar, icon, avatar, toast, trazer, put, fmtTime } from '../ui.js';
import { ajustes, salvar, contar, esquecerVozes } from '../ajustes.js';
import { Mistura, acordar, ctx, bufferDoTake, picosDe } from '../audio.js';
import { Palco } from '../palco.js';
import { dubs } from '../banco.js';
import { sala } from '../sala.js';
import { baixarVideo } from '../comprimir.js';
import { formatoDeVideo, gravador, carregarRostos } from '../filme.js';
import { laco, leve } from '../leve.js';
import { player, volume, telaCheia, onda, sumirParado } from '../player.js';
import { legendaDe, traduzirCena, temTradutor } from '../traduzir.js';
import { telaGravar } from './gravar.js';
import { abrirEditor, editorAberto, projetoDa } from './editor.js';
import { limparEdicao } from '../edicao.js';
import { rostoDe } from './perfil.js';
import { filaDeCenas, botaoLado, quemCaiu } from './sala.js';
import { abrirModos } from './modos.js';
import { abrirCatalogo } from './biblioteca.js';

const ABERTURA = 3;

export function telaAssistir() {
  esquecerVozes();
  sala.cena.roteiro = sala.estado.roteiro; const cena = sala.cena, tela = h('main.assistir'), palco = new Palco('palco', ajustes.qualidade), inicio = Date.now(), prontos = {}, projetos = {}, recebidas = {};
  let versao = 0, mist = null, raf, morto = false, vez = 0, rec = null, tocou = false, abriu, boca = null, falando = null, video = null, rostos = new Map(), contou = false, prep = null, avulsa = null, refeito = sala.estado.refeito?.n || 0;
  const placa = h('div.placa'), tempo = h('span.osd'), legenda = h('p.legenda'), faixa = h('p.legenda-baixo'), baixa = h('section.baixa'), depois = h('section.depois'), abas = h('div.abas'), turma = h('aside.turma'), urna = h('div.urna');
  const quem = (id) => sala.estado?.players.find((p) => p.id === id), linhaEm = (t) => cena.lines.findLast((l) => l.times.some((x) => t >= x && t <= x + l.dur + .3));
  // Player da sala: pausar, voltar e pular vale pra todo mundo junto. `parado` é onde a cena está pausada (null = andando).
  let parado = null, sessao = null, rodando = false, andada = 0, alvo = null, tArrasto, abrindo = false, pendente = null, pulou = false, tAviso;
  const ativo = () => !!mist || parado != null, agora = () => alvo ?? (mist ? mist.t : parado ?? 0), lg = (l) => legendaDe(cena, l, ajustes.traduzirFinal);
  const denovo = () => !ativo() && !prep && tocou && sala.anfitriao, pedir = (de, toca) => { if (denovo()) return sala.play(versao); if (ativo() && !prep && !sala.agir({ t: 'ctl', v: versao, de, toca })) toast('Sem conexão com a sala agora.', 'erro'); };
  const alternar = () => pedir(agora(), !rodando), procurar = (t) => { if (!ativo() || prep) return; alvo = Math.max(0, Math.min(cena.fim - .1, t)); clearTimeout(tArrasto); tArrasto = setTimeout(() => { const a = alvo; alvo = null; pedir(a, rodando); }, 170); }, pular = (s) => procurar(Math.max(0, agora()) + s);
  const dica = h('div.dica-tempo', { hidden: true }), barra = onda({ altura: 46, ir: (p) => procurar(p * cena.fim), passou: (p) => {
    dica.hidden = p == null; if (p == null) return; const t = p * cena.fim, l = linhaEm(t), q = l && quem(sala.quemFala(l, versao)); put(dica, h('b', fmtTime(t)), l && h('span', q ? q.name : l.char), l && ajustes.verLegenda && h('small', lg(l))); const m = dica.offsetWidth / 2, W = barra.clientWidth; dica.style.left = Math.max(m, Math.min(W - m, p * W)) + 'px';
  } });
  const bPlay = btn('', { kind: 'prim', onclick: alternar }), mexeu = h('div.mexeu', { role: 'status' }), teclas = h('div.teclas', btn('', { ic: 'rotate-ccw', title: 'Voltar 5 segundos (J)', onclick: () => pular(-5) }), bPlay, btn('', { ic: 'ff', title: 'Avançar 5 segundos (L)', onclick: () => pular(5) }));
  let tClique; const aoVivo = h('div.moldura', { onclick: () => { clearTimeout(tClique); tClique = setTimeout(alternar, 230); }, ondblclick: () => { clearTimeout(tClique); telaCheia(palanque); } }, palco.canvas, placa, legenda, h('span.play-grande', icon('play', 44)), mexeu), sob = h('div.sob'), comando = h('div.comando', h('div.tempo-onda', barra, dica), sob), palanque = sumirParado(h('div.palanque', aoVivo, comando));
  function botoes() { const anda = ativo() && rodando; put(bPlay, icon(anda ? 'pause' : 'play', 18)); bPlay.title = anda ? 'Pausar pra todos (K)' : 'Tocar pra todos (K)'; bPlay.setAttribute('aria-label', bPlay.title); palanque.classList.toggle('tocando', ativo() ? rodando : !denovo()); comando.classList.toggle('travado', !ativo() && !denovo() || !!prep); }
  // A barra mostra a dublagem inteira, com a cor de quem fala em cada pedaço.
  function pintarBarra(v) {
    const N = 200, a = new Float32Array(N); for (const l of cena.lines) { const t = sala.take(l, v), b = t ? bufferDoTake(t) : l.buffer; if (!b) continue; const n = Math.max(1, Math.ceil(b.duration / cena.fim * N)), p = picosDe(b, n); for (const x of l.times) for (let i = 0, k = Math.floor((x + (t?.offset || 0)) / cena.fim * N); i < n; i++, k++) if (k >= 0 && k < N) a[k] = Math.max(a[k], p[i]); }
    barra.desenho(a); barra.cores((p) => { const l = linhaEm(p * cena.fim); return l && quem(sala.quemFala(l, v))?.color; });
  }
  // Legenda final: na língua da cena, a não ser que a pessoa peça em português. Não depende da tradução usada pra gravar.
  const emPortugues = () => temTradutor && cena.lines.some((l) => l.caption) && h('label.chave', h('input', { type: 'checkbox', checked: ajustes.traduzirFinal, disabled: !!prep, onchange: async (e) => {
    const c = e.target, sim = c.checked, nome = c.parentElement.lastChild; salvar({ traduzirFinal: sim }); falando = 0; if (sim) { c.disabled = true; try { if (await traduzirCena(cena, (x) => { nome.textContent = x; }) === 'ja') toast('Essa legenda já está em português'); } catch (e) { salvar({ traduzirFinal: false }); toast(e.message, 'erro'); } }
    if (morto) return; falando = 0; for (const x of tela.querySelectorAll('.em-pt input')) x.checked = ajustes.traduzirFinal; nome.textContent = 'Em português'; c.disabled = false; if (!mist) painel();
  } }), h('span', 'Em português'));
  const pt = () => { const x = emPortugues(); if (x) x.classList.add('em-pt'); return x; };
  const opcao = (k, nome) => h('label.chave', h('input', { type: 'checkbox', checked: ajustes[k], disabled: !!prep, onchange: (e) => { salvar({ [k]: e.target.checked }); painel(); } }), h('span', nome));
  const naTela = (k, nome) => h('label.chave', h('input', { type: 'checkbox', checked: ajustes[k], onchange: (e) => { salvar({ [k]: e.target.checked }); falando = 0; } }), h('span', nome));
  put(sob, teclas, tempo, abas, h('fieldset.opc.exporta', h('legend', 'Na tela'), naTela('verNome', 'Quem dubla'), naTela('verLegenda', 'Legenda'), pt()), volume((v) => mist?.volume(v)), btn('', { ic: 'cheia', title: 'Tela cheia (F)', onclick: () => telaCheia(palanque) })); botoes();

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
    const s = sala.estado; if (!s) return; const A = sala.anfitriao, n = sala.versoes, f = prontos[versao], prox = s.fila[0], velho = f && f.refeito !== (s.refeito?.n || 0), tocando = ativo() && !prep;
    put(abas, n > 1 && Array.from({ length: n }, (_, k) => h('button', { 'aria-selected': String(k === versao), role: 'tab', disabled: ativo(), onclick: () => { versao = k; mostrarPlayer(); painel(); } }, `Versão ${k + 1}`)));
    if (tocando) { put(baixa, h('h2', cena.title), h('p.nota', 'Todo mundo vê junto. Se alguém pausar, voltar ou pular, vale pra sala toda.'), A && btn('Encerrar', { ic: 'square', title: 'Para pra todo mundo e vai pro resultado', onclick: () => sala.play(-1) })); return put(depois); }
    if (!tocou) put(baixa, h('h2', cena.title), A ? h('button.btn.prim.grande', { onclick: () => sala.play(versao) }, icon('play'), 'Dar o play pra todos') : h('p.nota', 'Tudo pronto. O dono da sala dá o play.'), caiu());
    else {
      const novo = f && !velho && f.opc === opcoes(), edita = !prep && btn('Editar vídeo', { kind: 'grande', onclick: () => editar() }), dela = !prep && recebidas[versao] && btn('Abrir edição de ' + recebidas[versao].quem, { onclick: async () => { if (!projetos[versao]?.ed || await perguntar('Abrir a edição de ' + recebidas[versao].quem + '?', 'Ela entra no lugar da sua edição deste vídeo.', 'Abrir')) editar(true); } }); if (prep) { prep.texto = h('span', 'Preparando 0%'); }
      put(baixa, h('h2', cena.title), velho && h('p.nota', `${s.refeito.quem} mudou a voz. ${A ? 'Dê o play de novo pra ouvir com a mudança, ou baixe o vídeo.' : 'Pra ouvir com a mudança, o dono da sala dá o play de novo, ou você baixa o vídeo.'}`),
        h('button.btn.prim.grande', { disabled: !!prep, onclick: () => novo ? baixarVideo(f.blob, f.nome) : preparar() }, prep ? prep.texto : [icon('download'), 'Baixar vídeo']), edita, dela,
        prep ? h('p.nota', `Leva ${fmtTime(cena.fim)}, o tempo da cena. `, avisoAba(), btn('Cancelar', { kind: 'mini ghost', onclick: () => parar() })) : [opcao('nomeNoVideo', 'Com o nome de quem dubla'), opcao('legendaNoVideo', 'Com legenda'), pt(), caiu()], n > 1 && abas);
    }
    const meu = tocou && !prep && sala.linhasDe(sala.pid).length > 0;
    put(depois, (A || meu) && tocou && !prep && [h('h3', 'E agora?'), h('div.acoes', A && (prox ? btn('Próxima: ' + (prox.title.length > 26 ? prox.title.slice(0, 25) + '…' : prox.title), { ic: 'ff', onclick: () => sala.passarDaFila() }) : btn('Escolher a próxima', { ic: 'ff', onclick: () => abrirCatalogo() })),
      meu && btn('Regravar minhas falas', { onclick: regravar }), A && [btn('Ver juntos de novo', { onclick: () => sala.play(versao) }), btn('Trocar papéis', { onclick: () => sala.irPapeis() }), btn('Outro modo', { title: 'Jogar essa cena de novo em outro modo', onclick: abrirModos }), btn('Voltar pra sala', { ic: 'arrow-left', onclick: () => sala.voltarSala() })])], tocou && !prep && eraPraSer());
  }
  // Quem assumir as falas aqui já cai na gravação delas.
  let vouGravar = null; const caiu = () => quemCaiu({ antes: () => { vouGravar = sala.eu?.vezes || 0; return true; } });
  // Improviso e Roteiro trocado: a graça de comparar com o que o personagem dizia de verdade.
  let comparou = false; function eraPraSer() {
    const ls = cena.lines.filter((l) => l.i in (cena.roteiro || {}) && l.caption && sala.take(l, versao)); if (!ls.length) return null;
    return h('details.era-ser', { open: comparou, ontoggle: (e) => { comparou = e.target.open; } }, h('summary', 'O que era pra ser'), h('ul', ls.map((l) => { const virou = lg(l); return h('li', h('small', l.char), h('span', l.caption), virou && h('b', 'Virou: ' + virou)); })));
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
    if (!morto && !ativo()) abrirEditor({ cena, projeto: p, d: { id, title: cena.title, item: sala.estado.pack, thumb: prontos[v]?.thumb || sala.estado.pack?.thumb },
      enviar: sala.modo === 'solo' ? null : (e) => { sala.agir({ t: 'edicao', v, r: sala.estado.rodada, texto: JSON.stringify(e) }); toast(e.clipes.some((c) => c.k === 'musica') ? 'Mandei, mas a música fica só com você.' : 'Mandei. Cada um pode abrir, mexer e baixar.'); } });
  }
  const chegou = ({ detail: m }) => { if (m.r !== sala.estado?.rodada || m.v >= sala.versoes) return; try { recebidas[m.v] = { quem: String(m.quem || 'Alguém').slice(0, 40), ed: JSON.parse(m.texto) }; } catch { return; } toast(`${recebidas[m.v].quem} mandou a edição do vídeo.`, '', !editorAberto() && ['Abrir', () => { if (!morto && !ativo()) { versao = m.v; tocou = true; editar(true); } }]); if (!ativo()) painel(); };
  const sairDoEditor = () => { const e = editorAberto(); if (e) { e.close(); toast('Sua edição ficou guardada. É só abrir Editar de novo.'); } };
  const opcoes = () => [ajustes.nomeNoVideo, ajustes.legendaNoVideo, ajustes.tamanhoLegenda, ajustes.legendaNoVideo && ajustes.traduzirFinal].join();
  // Guardadas junto do vídeo: em Minhas dublagens o player mostra quem fala em cada pedaço.
  const falasDe = (v, ini = 0) => cena.lines.flatMap((l) => { const p = quem(sala.quemFala(l, v)); return p && sala.take(l, v) ? l.times.map((t) => ({ de: t + ini, ate: t + ini + l.dur, quem: p.name, texto: lg(l) || '' })) : []; }).sort((a, b) => a.de - b.de);
  // Vídeo feito antes de alguém regravar ou trocar o efeito não serve mais: sai da tela, senão parece que a mudança não funcionou.
  const passou = (v) => prontos[v] && prontos[v].refeito !== (sala.estado?.refeito?.n || 0);
  function mostrarPlayer() {
    const f = !passou(versao) && prontos[versao]; video?.fechar(); video = null; let novo = palanque;
    if (f) { novo = video = player(f.blob, { simples: true }); if (f.thumb) video.video.poster = f.thumb; video.querySelector('.moldura').append(legenda); if (!f.comLegenda) video.querySelector('.teclas').append(naTela('verLegenda', 'Legenda')); } else aoVivo.append(legenda);
    if (cine.firstChild !== novo) cine.firstChild.replaceWith(novo);
  }
  async function tocar(v, quieto, de = null) {
    const p = quieto ? prep : null; parar(); if (v < 0) return; prep = p; pendente = null; pulou = false;
    if (!quieto) { sairDoEditor(); if (avulsa?.isConnected) { avulsa.querySelector('.gravar').usar(); avulsa.close(); } if (cine.firstChild !== palanque) { video?.fechar(); video = null; cine.firstChild.replaceWith(palanque); } } else video?.video.pause();
    versao = v; const minha = ++vez; painel(); abrindo = !quieto;
    try { if (quieto && ajustes.traduzirFinal && temTradutor) await traduzirCena(cena).catch(() => {}); await abriu; await acordar(); rostos = await carregarRostos(sala.estado.players); } catch { return; }
    await palco.preparar(Math.max(0, de || 0)); if (minha !== vez || morto) return; abrindo = false;
    const dest = ctx().createMediaStreamDestination(), mime = formatoDeVideo(), abertura = sala.estado.regras.abertura && Object.values(sala.estado.cast).flat().length;
    const comNome = ajustes.nomeNoVideo, comLegenda = ajustes.legendaNoVideo;
    palco.legenda = (t) => { const l = comLegenda && linhaEm(t); return l ? lg(l) : ''; }; palco.tamanho = ajustes.tamanhoLegenda;
    palco.nome = (t) => { const l = comNome && linhaEm(t), r = l && rostos.get(sala.quemFala(l, v)); return r && { nome: r.p.name, papel: l.char, im: r.im[Math.min(3, (mist?.nivel() || 0) * 4 | 0)] }; };
    palco.abertura = abertura ? { titulo: cena.title, elenco: [...new Set(cena.chars.map((c) => sala.ator(c.name, v)))].map((id) => rostos.get(id)).filter(Boolean).map((r) => ({ nome: r.p.name, papel: cena.chars.filter((c) => sala.ator(c.name, v) === r.p.id).map((c) => c.name).join(', '), im: r.im[2] })) } : null;
    sessao = { ini: abertura ? -ABERTURA : 0, op: { voz: (l) => sala.take(l, v) || 'original', fundo: 1, gravarEm: dest } }; const comeco = de ?? sessao.ini;
    mist = new Mistura(cena, sessao.op); if (quieto) mist.volume(0); else pintarBarra(v);
    if (de > 0) pulou = true; else if (mime) {
      const r = gravador(palco, dest, mime), partes = [];
      const este = rec = { r, valeu: false, furou: document.hidden, opc: opcoes(), refeito: sala.estado.refeito?.n || 0, baixar: !!quieto, comLegenda, ini: abertura ? ABERTURA : 0, ate: sessao.ini };
      r.ondataavailable = (e) => e.data.size && partes.push(e.data);
      r.onstop = () => { r.stream.getTracks().forEach((t) => t.stop()); if (este.valeu && !este.furou) guardar(v, new Blob(partes, { type: mime.split(';')[0] }), este); else if (este.valeu && !este.baixar) toast('A aba ficou escondida, então o vídeo não foi guardado. Clique em Baixar vídeo pra gerar de novo.'); else if (este.valeu) toast('A aba ficou escondida e o vídeo saiu falhado. Clique em Baixar de novo e deixe ela aberta.', 'erro'); };
      r.start(1000);
    }
    mist.tocar(comeco, cena.fim); palco.tocar(() => mist?.t ?? 0); rodando = true; painel(); botoes(); if (!quieto) tela.classList.add('rodando');
    if (pendente) { const m = pendente; pendente = null; andar(m.de, m.toca); }
  }
  // Pausar, voltar ou pular. O arquivo que está sendo gravado espera a cena chegar de novo onde ele parou, então voltar não estraga o vídeo.
  async function andar(de, toca) {
    const minha = ++andada; let t = Math.max(sessao.ini, Math.min(cena.fim - .05, de)); rodando = toca;
    if (mist) { if (rec?.r.state === 'recording') { rec.ate = mist.t; rec.r.pause(); } mist.parar(); mist = null; }
    if (rec && t > rec.ate) { if (t - rec.ate < 1) t = rec.ate; else { rec.r.stop(); rec = null; pulou = true; } }
    parado = t; palco.parar(); boca = null; falando = 0; botoes(); palanque.mexeu();
    await palco.preparar(t); if (minha !== andada || morto || parado == null || !toca) return;
    mist = new Mistura(cena, sessao.op); mist.tocar(t, cena.fim); parado = null; palco.tocar(() => mist?.t ?? 0);
  }
  const ctl = ({ detail: m }) => {
    if (prep || morto) return; if (abrindo) { pendente = m; return; } if (!ativo()) { if (m.toca && tocou && m.v < sala.versoes && !editorAberto() && !avulsa) tocar(m.v, false, m.de); return; } if (m.v !== versao) return;
    const pulo = Math.abs(m.de - agora()) > 1.2, eu = m.pid === sala.pid; mexeu.textContent = `${eu ? 'Você' : m.quem} ${pulo ? 'foi pra ' + fmtTime(Math.max(0, m.de)) : m.toca ? 'deu play' : 'pausou'}`; mexeu.classList.add('ve'); clearTimeout(tAviso); tAviso = setTimeout(() => mexeu.classList.remove('ve'), 1800); andar(m.de, m.toca);
  };
  function parar(fim) {
    andada++; abrindo = false; clearTimeout(tArrasto); alvo = null; if (!ativo()) { vez++; if (prep) { prep = null; botoes(); } return; } const quieto = !!prep; prep = null; vez++; mist?.parar(); mist = null; parado = null; rodando = false; palco.parar(); palco.copia = null; tocou = true; tela.classList.remove('rodando'); falando = boca = null;
    if (rec) { rec.valeu = !!fim; if (rec.r.state !== 'inactive') rec.r.stop(); rec = null; }
    escrever(''); put(placa); turma.querySelectorAll('.falando').forEach((e) => e.classList.remove('falando')); botoes(); if (!morto) painel();
    if (fim && !quieto && pulou) toast('Teve pedaço pulado, então o vídeo não foi guardado. Clique em Baixar vídeo pra gerar inteiro.');
    if (fim && !quieto && sala.anfitriao) sala.abrirVotacao();
  }
  async function guardar(v, blob, { opc, refeito, baixar, comLegenda, ini }) {
    const s = sala.estado, projeto = s ? projetoDa(cena, v) : null, falas = s ? falasDe(v, ini) : [], titulo = cena.title, c = document.createElement('canvas'); c.width = 320; c.height = 240;
    if (!Object.keys(prontos).length) contar('cenas');
    const im = palco.imgs.get(cena.lines[0].image); if (im) { const k = Math.max(320 / im.width, 240 / im.height); c.getContext('2d').drawImage(im, (320 - im.width * k) / 2, (240 - im.height * k) / 2, im.width * k, im.height * k); }
    const thumb = im ? c.toDataURL('image/jpeg', .8) : '';
    const nome = `${titulo}${s && sala.versoes > 1 ? ' - versão ' + (v + 1) : ''} (dublado).${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    prontos[v] = { blob, nome, opc, thumb, refeito, comLegenda, ini }; if (!morto && !ativo()) { mostrarPlayer(); painel(); } if (baixar && !morto) baixarVideo(blob, nome);
    try { const antes = await dubs.get(`${inicio}-${v}`); if (antes?.projeto?.ed && projeto) Object.assign(projeto, { ed: antes.projeto.ed, musicas: antes.projeto.musicas || [] }); await dubs.save({ id: `${inicio}-${v}`, title: titulo, elenco: [...rostos.values()].filter((r) => r.p.total).map((r) => r.p.name).join(', '), nome, blob, thumb: thumb || s?.pack?.thumb || '', date: Date.now(), item: s?.pack || null, projeto, falas }); }
    catch { toast('Sem espaço pra guardar em Minhas dublagens, mas dá pra baixar agora.', 'erro'); }
  }
  function quadro() {
    const t = ativo() ? Math.max(0, agora()) : 0; barra.pos(Math.min(1, t / cena.fim)); if (rec && mist) { if (rec.r.state === 'recording') rec.ate = mist.t; else if (rec.r.state === 'paused' && mist.t >= rec.ate) rec.r.resume(); } tempo.textContent = `${fmtTime(t)} / ${fmtTime(cena.fim)}`;
    if (mist && prep) { if (prep.texto) prep.texto.textContent = `Preparando ${Math.min(99, Math.round(t / cena.fim * 100))}%`; if (mist.t >= cena.fim) parar(true); }
    else if (mist) {
      const l = mist.t >= 0 ? linhaEm(t) : null, id = l && sala.quemFala(l, versao);
      if (falando !== l) { falando = l; const p = quem(id); boca = null; put(placa, l && ajustes.verNome && [p && (boca = avatar(p, 84)), h('div', h('b', p ? p.name : 'Voz original'), h('small', l.char))]); escrever(ajustes.verLegenda && l ? lg(l) : ''); turma.querySelectorAll('.pessoa').forEach((e) => e.classList.toggle('falando', !!id && e.dataset.pid === id)); }
      const a = mist.nivel(); boca?.abrir(a); if (id) turma.querySelector(`[data-pid="${CSS.escape(id)}"] .avatar`)?.abrir(a);
      if (mist.t >= cena.fim) parar(true);
    }
    else if (parado != null) { const l = linhaEm(parado); escrever(ajustes.verLegenda && l ? lg(l) : ''); }
    else { const f = video && prontos[versao], l = f && ajustes.verLegenda && !f.comLegenda && !video.video.paused ? linhaEm(video.video.currentTime - f.ini) : null; escrever(l ? lg(l) : ''); }
  }
  const play = ({ detail }) => tocar(detail.versao), mudou = () => { const r = sala.estado?.refeito; if (r && r.n !== refeito) { refeito = r.n; toast(`${r.quem} mudou a voz. Dá pra ver de novo com a voz nova.`); if (!ativo()) mostrarPlayer(); } lateral(); votar(); if (!ativo()) painel(); if (vouGravar != null && (sala.eu?.vezes || 0) !== vouGravar) { vouGravar = null; if (!ativo() && !prep && !avulsa && sala.linhasDe(sala.pid).length) regravar(); } }, visivel = () => { if (document.hidden && rec) rec.furou = true; };
  const tecla = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches?.('input:not([type=checkbox]):not([type=range]),select,textarea') || document.querySelector('dialog[open]')) return; const k = e.key.toLowerCase(); if (k === 'f') return telaCheia(video || palanque);
    const f = (ativo() || denovo() && !video && (k === 'k' || k === ' ')) && !prep && !(k.startsWith('arrow') && e.target.type === 'range') && { k: alternar, ' ': !e.target.matches?.('button,summary,input') && alternar, j: () => pular(-5), l: () => pular(5), arrowleft: () => pular(-5), arrowright: () => pular(5), home: () => procurar(0) }[k]; if (f && !(e.repeat && f === alternar)) { e.preventDefault(); palanque.mexeu(); f(); }
  };
  const cine = h('section.cinema', palanque, faixa, h('div.fim', baixa, urna, depois)); tela.append(turma, cine);
  sala.addEventListener('play', play); sala.addEventListener('ctl', ctl); sala.addEventListener('mudou', mudou); sala.addEventListener('edicao', chegou); document.addEventListener('visibilitychange', visivel); addEventListener('keydown', tecla);
  tela.sair = () => { morto = true; avulsa?.close(); sairDoEditor(); parar(); raf(); palco.fechar(); video?.fechar(); if (document.fullscreenElement) document.exitFullscreen(); sala.removeEventListener('play', play); sala.removeEventListener('ctl', ctl); clearTimeout(tClique); clearTimeout(tAviso); sala.removeEventListener('mudou', mudou); sala.removeEventListener('edicao', chegou); document.removeEventListener('visibilitychange', visivel); removeEventListener('keydown', tecla); };
  abriu = palco.abrir(cena); abriu.then(() => !mist && palco.mostrar(0, 4)).catch((e) => toast(e.message, 'erro'));
  if (ajustes.traduzirFinal && temTradutor) traduzirCena(cena).catch(() => {});
  mudou(); raf = laco(() => leve() ? 30 : 60, quadro); return tela;
}
