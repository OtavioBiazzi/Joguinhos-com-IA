// Perfil e configurações: uma janela com abas. O que muda aqui vale na hora.
import { APARELHO, celular } from '../celular.js';
import { marcar, semPlaca } from '../leve.js';
import { fundoDaCapa, MOLDURAS, h, btn, avatar, toast, modal, put, COLORS, FACES } from '../ui.js';
import { ajustes, salvar, VERSAO, DATA } from '../ajustes.js';
import { mic } from '../audio.js';
import { painelMic } from './microfone.js';
import { ajustarFoto, esquecerFoto } from './perfil.js';
import { sala } from '../sala.js';

const chave = (titulo, dica, valor, muda, disabled) => h('label.chave', h('input', { type: 'checkbox', checked: valor, disabled: !!disabled, onchange: (e) => muda(e.target.checked) }), h('span', h('b', titulo), dica && h('small', dica)));
const opcoes = (titulo, lista, valor, muda, disabled) => h('fieldset.opc', { disabled: !!disabled }, h('legend', titulo), lista.map(([v, n]) => h('label', h('input', { type: 'radio', name: titulo, checked: v === valor, onchange: () => muda(v) }), n)));

export function regrasDaSala() {
  const r = sala.ativa ? sala.estado.regras : ajustes.regras, travado = sala.ativa && !sala.anfitriao;
  const muda = (x) => { salvar({ regras: { ...ajustes.regras, ...x } }); if (sala.ativa) sala.agir({ t: 'regras', regras: x }); };
  return h('div.painel', travado && h('p.nota', 'Quem muda as regras é o dono da sala.'),
    chave('Abertura com o elenco', 'Três segundos antes da cena, com o título e quem faz quem.', r.abertura, (v) => muda({ abertura: v }), travado),
    chave('Votar na melhor voz', 'Depois de assistir, cada um escolhe um campeão. Ninguém vota em si.', r.votar, (v) => muda({ votar: v }), travado),
    opcoes('Quantas vezes pode regravar', [[0, 'À vontade'], [3, '3 takes'], [1, 'Um take só']], r.takes, (v) => muda({ takes: v }), travado),
    chave('Todo mundo põe cena na fila', 'Desligado, o pedido aparece pra você aceitar ou recusar.', !!r.filaLivre, (v) => muda({ filaLivre: v }), travado),
    chave('Conversar por aqui', 'Chat de voz da sala. Muta todo mundo na hora de gravar e volta sozinho depois. Se vocês usam Discord, deixe desligado.', !!r.conversa, (v) => muda({ conversa: v }), travado));
}

export function abrirConfig({ aba = 'Perfil', depois } = {}) {
  const corpo = h('div'), abas = h('div.abas', { role: 'tablist' });
  let raf, cara;
  const aplicar = () => { sala.novoPerfil(); window.dispatchEvent(new Event('perfil')); };
  function perfil() {
    const rosto = h('div.rosto'), bocas = h('div.bocas'), rotBoca = h('span.rot', 'Boca'), ferr = h('div.foto-ferr'), nome = h('input', { value: ajustes.nome, maxlength: 16, id: 'nome', placeholder: 'Seu nome', autocomplete: 'nickname', oninput: () => { if (!depois && nome.value.trim()) salvar({ nome: nome.value.trim() }); } });
    const arq = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { usar(arq.files[0]); arq.value = ''; } });
    const usar = async (f) => { const nova = f?.type.startsWith('image/') !== false && await ajustarFoto(f); if (nova) { salvar({ foto: nova }); pintar(); } };
    rosto.ondragover = (e) => e.preventDefault(); rosto.ondrop = (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) usar(e.dataTransfer.files[0]); };
    // Banner: uma imagem do PC ou duas cores.
    const capa = h('div.capa-perfil'), capaFerr = h('div.capa-ferr'), molduras = h('div.molduras'), arqCapa = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { usarCapa(arqCapa.files[0]); arqCapa.value = ''; } });
    const usarCapa = async (f) => { const nova = f?.type.startsWith('image/') !== false && await ajustarFoto(f, 'capa'); if (nova) { salvar({ capa: nova }); pintarCapa(); } };
    capa.ondragover = (e) => e.preventDefault(); capa.ondrop = (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) usarCapa(e.dataTransfer.files[0]); };
    const CAPAS = [['#ff4326', '#ffc53d'], ['#7c3aed', '#ec4899'], ['#2563eb', '#22d3ee'], ['#16a34a', '#bef264'], ['#0f172a', '#6366f1'], ['#1f1f24', '#6d7682']];
    const corLivre = (k, nome) => h('label.cor-livre', nome, h('input', { type: 'color', value: ajustes[k] || (k === 'capaA' ? ajustes.color : '#17171a'), oninput: (e) => { salvar({ capaA: ajustes.capaA || ajustes.color, capaB: ajustes.capaB || '#17171a', [k]: e.target.value }); capa.style.background = fundoDaCapa(ajustes); }, onchange: () => pintarCapa() }));
    function pintarCapa() {
      const img = !!ajustes.capa; capa.style.background = fundoDaCapa(ajustes);
      put(capa, h('button.troca-capa', { type: 'button', onclick: () => arqCapa.click() }, img ? 'Trocar imagem' : 'Pôr uma imagem'));
      put(capaFerr, img ? h('div.linha', btn('Ajustar banner', { kind: 'mini', title: 'Mover, dar zoom e girar', onclick: () => usarCapa() }), btn('Tirar imagem', { kind: 'mini ghost', onclick: () => { esquecerFoto('capa'); salvar({ capa: '' }); pintarCapa(); } }))
        : [h('div.capas', CAPAS.map(([a, b], i) => h('button', { type: 'button', 'aria-label': 'Banner ' + (i + 1), 'aria-pressed': String(ajustes.capaA === a && ajustes.capaB === b), style: { background: `linear-gradient(120deg, ${a}, ${b})` }, onclick: () => { salvar({ capaA: a, capaB: b }); pintarCapa(); } }))), h('div.linha', corLivre('capaA', 'De'), corLivre('capaB', 'até'), ajustes.capaA && btn('Voltar ao padrão', { kind: 'mini ghost', onclick: () => { salvar({ capaA: '', capaB: '' }); pintarCapa(); } }))]);
    }
    const pintar = () => {
      pintarCapa(); put(molduras, MOLDURAS.map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(k === ajustes.moldura), onclick: () => { salvar({ moldura: k }); pintar(); } }, avatar({ ...ajustes, moldura: k }, 46, .3), h('span', t))));
      const foto = !!ajustes.foto, comBoca = foto && ajustes.bocaFoto; cara = avatar(ajustes, 230);
      put(rosto, foto ? [cara, h('button.troca-foto', { type: 'button', onclick: () => arq.click() }, 'Trocar foto')] : h('button.por-foto', { type: 'button', onclick: () => arq.click() }, h('strong', 'Usar uma foto sua'), h('span', celular ? 'Toque pra escolher.' : 'Clique, ou arraste a imagem pra cá.')));
      if (comBoca) {
        const por = (e) => { const r = cara.getBoundingClientRect(); salvar({ bx: Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)), by: Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100)) }); cara.abrir(.7); };
        cara.classList.add('mexe'); cara.onpointerdown = (e) => { cara.setPointerCapture(e.pointerId); por(e); cara.onpointermove = por; }; cara.onpointerup = () => { cara.onpointermove = null; };
      }
      // Com foto e sem boca por cima, escolher boca não muda nada: some pra não confundir.
      bocas.hidden = rotBoca.hidden = foto && !comBoca; rotBoca.textContent = foto ? 'Boca por cima da foto' : 'Ou escolha uma boca';
      put(bocas, Array.from({ length: FACES }, (_, i) => h('button', { type: 'button', 'aria-label': 'Boca ' + (i + 1), 'aria-pressed': String(i === ajustes.face % FACES), onclick: () => { salvar({ face: i }); pintar(); } }, avatar({ color: ajustes.color, face: i, foto: '' }, 46))));
      put(ferr, !foto && btn('Escolher foto do ' + APARELHO, { kind: 'prim', onclick: () => arq.click() }),
        foto && h('div.linha', btn('Ajustar', { kind: 'mini', title: 'Mover, dar zoom e girar', onclick: () => usar() }), btn('Tirar foto', { kind: 'mini ghost', onclick: () => { esquecerFoto(); salvar({ foto: '' }); pintar(); } })),
        foto && chave('Boca por cima da foto', 'Ela mexe quando você fala. Arraste pra pôr no lugar.', ajustes.bocaFoto, (v) => { salvar({ bocaFoto: v }); pintar(); }),
        comBoca && h('label', 'Tamanho da boca', h('input', { type: 'range', min: .2, max: 1.1, step: .02, value: String(ajustes.bs), oninput: (e) => { salvar({ bs: +e.target.value }); cara.abrir(.7); } })));
    };
    pintar();
    const n = ajustes.numeros;
    return h('form.perfil-aba', { onsubmit: (e) => { e.preventDefault(); if (!nome.value.trim()) return nome.focus(); salvar({ nome: nome.value.trim(), bordao: bordao.value.trim() }); ok = true; d.close(); depois?.(); } },
      capa, h('div.perfil-lado', rosto, ferr, arq, arqCapa), h('div.perfil-dados', h('label', { for: 'nome' }, 'Como te chamam?'), nome, h('label', { for: 'bordao' }, 'Seu bordão'), h('input', { id: 'bordao', maxlength: 40, value: ajustes.bordao, placeholder: 'Aparece pra galera na sala', oninput: (e) => salvar({ bordao: e.target.value.trim() }) }),
        h('label', { for: 'bio' }, 'Sobre você'), h('textarea', { id: 'bio', maxlength: 160, rows: 2, placeholder: 'Aparece quando clicam no seu perfil', oninput: (e) => salvar({ bio: e.target.value.trim() }) }, ajustes.bio),
        h('span.rot', 'Banner'), capaFerr, h('span.rot', 'Moldura da foto'), molduras,
        rotBoca, bocas, h('span.rot', 'Cor'), h('div.cores', COLORS.map((c, i) => h('button', { type: 'button', 'aria-label': 'Cor ' + (i + 1), 'aria-pressed': String(c === ajustes.color), style: { '--c': c }, onclick: () => { salvar({ color: c }); pintar(); d.querySelectorAll('.cores button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); } }))),
        n.cenas ? h('dl.numeros', [['cenas', n.cenas], ['falas', n.falas], ['troféus', n.trofeus]].map(([a, b]) => h('div', h('dd', String(b)), h('dt', a)))) : null,
        depois && h('button.btn.prim.grande', { type: 'submit' }, 'Continuar')));
  }
  const bordao = { get value() { return d.querySelector('#bordao')?.value || ''; } };
  function som() {
    const saida = h('output', ajustes.sincronia + ' ms');
    return h('div.painel', painelMic(),
      chave('Estou de fone', 'Sem fone, a cena fica muda enquanto você grava, pra não vazar no microfone.', ajustes.fone, async (v) => { salvar({ fone: v, ...(v ? {} : { ouvirMic: false }) }); mic.fechar(); abrir('Som'); }),
      chave('Limpar meu microfone', 'O navegador tira ruído e o jogo nivela o volume. Desligado, sua voz sai do jeito que o microfone pega.', ajustes.limpaMic, (v) => { salvar({ limpaMic: v }); mic.fechar(); abrir('Som'); }),
      chave('Ouvir minha própria voz', ajustes.fone ? 'Sua voz volta no fone, aqui e enquanto você grava. Pode chegar com um pouquinho de atraso.' : 'Precisa estar de fone, senão dá microfonia.', ajustes.ouvirMic, (v) => { salvar({ ouvirMic: v }); mic.ouvir(v); }, !ajustes.fone),
      h('label', { for: 'sinc' }, 'Ajuste de sincronia ', saida), h('input', { type: 'range', id: 'sinc', min: -200, max: 400, step: 10, value: String(ajustes.sincronia), oninput: (e) => { salvar({ sincronia: +e.target.value }); saida.textContent = e.target.value + ' ms'; } }), h('small', 'Se sua voz sai atrasada na cena (comum em fone Bluetooth), aumente.'));
  }
  const video = () => h('div.painel',
    h('h3', 'Na sua tela'), chave('Mostrar quem dubla', 'Rosto e nome de quem está falando. Só muda pra você.', ajustes.verNome, (v) => salvar({ verNome: v })), chave('Mostrar legenda', '', ajustes.verLegenda, (v) => salvar({ verLegenda: v })),
    h('h3', 'No vídeo baixado'), chave('Pôr quem dubla', '', ajustes.nomeNoVideo, (v) => salvar({ nomeNoVideo: v })), chave('Pôr legenda', '', ajustes.legendaNoVideo, (v) => salvar({ legendaNoVideo: v })),
    opcoes('Tamanho da legenda', [[.8, 'Pequena'], [1, 'Média'], [1.3, 'Grande']], ajustes.tamanhoLegenda, (v) => salvar({ tamanhoLegenda: v })),
    opcoes('Qualidade do vídeo', [[1, '720p'], [1.5, '1080p']], ajustes.qualidade, (v) => salvar({ qualidade: v })),
    h('h3', 'Desempenho'), opcoes('Efeitos na tela', [['auto', 'Automático'], ['cheio', 'Completo'], ['leve', 'Leve']], ajustes.desempenho, (v) => { salvar({ desempenho: v }); marcar(); }),
    h('p.nota', semPlaca() ? 'Seu navegador está sem aceleração de hardware, e isso pesa muito. No Chrome, ligue em Configurações, Sistema, Usar aceleração gráfica quando disponível, e reinicie o navegador.' : 'O leve tira o 3D do Papagaio e grava o vídeo em 540p. Vale a partir da próxima tela.'));
  const ABAS = { Perfil: perfil, Som: som, Vídeo: video, 'Regras da sala': regrasDaSala };
  const abrir = (a) => { cancelAnimationFrame(raf); put(abas, Object.keys(ABAS).map((k) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === a), onclick: () => abrir(k) }, k))); put(corpo, ABAS[a]()); };
  let ok = false;
  const d = modal(depois ? 'Primeiro, quem é você?' : 'Configurações', [!depois && abas, corpo, !depois && h('p.versao', `Versão ${VERSAO}, de ${DATA}`)], { wide: true });
  d.classList.add('config'); if (!depois) d.classList.add('fixa'); abrir(aba);
  d.addEventListener('close', () => { cancelAnimationFrame(raf); if (!['papagaio', 'telefone'].includes(sala.estado?.fase) && !document.querySelector('.gravar')) mic.fechar(); aplicar(); });
  if (!ajustes.nome) d.querySelector('#nome')?.focus();
}
