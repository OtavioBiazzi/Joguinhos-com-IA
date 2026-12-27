// Perfil e configurações: uma janela com abas. O que muda aqui vale na hora.
import { h, btn, avatar, toast, modal, put, COLORS, FACES } from '../ui.js';
import { ajustes, salvar } from '../ajustes.js';
import { mic, listarMics, acordar } from '../audio.js';
import { sala } from '../sala.js';

const chave = (titulo, dica, valor, muda, disabled) => h('label.chave', h('input', { type: 'checkbox', checked: valor, disabled: !!disabled, onchange: (e) => muda(e.target.checked) }), h('span', h('b', titulo), dica && h('small', dica)));
const opcoes = (titulo, lista, valor, muda, disabled) => h('fieldset.opc', { disabled: !!disabled }, h('legend', titulo), lista.map(([v, n]) => h('label', h('input', { type: 'radio', name: titulo, checked: v === valor, onchange: () => muda(v) }), n)));

export function regrasDaSala() {
  const r = sala.ativa ? sala.estado.regras : ajustes.regras, travado = sala.ativa && !sala.anfitriao;
  const muda = (x) => { salvar({ regras: { ...ajustes.regras, ...x } }); if (sala.ativa) sala.agir({ t: 'regras', regras: x }); };
  return h('div.painel', travado && h('p.nota', 'Quem muda as regras é o dono da sala.'),
    chave('Abertura "Versão Brasileira"', 'Mostra quem dublou antes da cena, igual na TV.', r.abertura, (v) => muda({ abertura: v }), travado),
    chave('Votar na melhor voz', 'Depois de assistir, cada um escolhe um campeão. Ninguém vota em si.', r.votar, (v) => muda({ votar: v }), travado),
    opcoes('Quantas vezes pode regravar', [[0, 'À vontade'], [3, '3 takes'], [1, 'Um take só']], r.takes, (v) => muda({ takes: v }), travado),
    chave('Conversar por aqui', 'Chat de voz da sala. Muta todo mundo na hora de gravar e volta sozinho depois. Se vocês usam Discord, deixe desligado.', !!r.conversa, (v) => muda({ conversa: v }), travado));
}

async function lerFoto(file) {
  const bmp = await createImageBitmap(file), c = document.createElement('canvas'), l = Math.min(bmp.width, bmp.height); c.width = c.height = 200;
  c.getContext('2d').drawImage(bmp, (bmp.width - l) / 2, (bmp.height - l) / 2, l, l, 0, 0, 200, 200);
  return c.toDataURL('image/jpeg', .82);
}

export function abrirConfig({ aba = 'Perfil', depois } = {}) {
  const corpo = h('div'), abas = h('div.abas', { role: 'tablist' });
  let raf, cara;
  const aplicar = () => { sala.novoPerfil(); window.dispatchEvent(new Event('perfil')); };
  function perfil() {
    const rosto = h('div.rosto'), bocas = h('div.bocas'), ferr = h('div.foto-ferr'), nome = h('input', { value: ajustes.nome, maxlength: 16, id: 'nome', placeholder: 'Seu nome', autocomplete: 'nickname' });
    const arq = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { usar(arq.files[0]); arq.value = ''; } });
    const usar = async (f) => { try { if (f) { salvar({ foto: await lerFoto(f), bocaFoto: true }); pintar(); } } catch { toast('Essa imagem não abriu', 'erro'); } };
    rosto.ondragover = (e) => e.preventDefault(); rosto.ondrop = (e) => { e.preventDefault(); usar(e.dataTransfer.files[0]); };
    const pintar = () => {
      cara = avatar(ajustes, 230); put(rosto, ajustes.foto ? cara : h('button.por-foto', { type: 'button', onclick: () => arq.click() }, h('strong', 'Ponha sua foto'), h('span', 'Ela vai falar com a sua voz. Clique ou arraste aqui.'), cara));
      if (ajustes.foto && ajustes.bocaFoto) {
        const por = (e) => { const r = cara.getBoundingClientRect(); salvar({ bx: Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)), by: Math.max(0, Math.min(100, (e.clientY - r.top) / r.height * 100)) }); cara.abrir(.7); };
        cara.classList.add('mexe'); cara.onpointerdown = (e) => { cara.setPointerCapture(e.pointerId); por(e); cara.onpointermove = por; }; cara.onpointerup = () => { cara.onpointermove = null; };
      }
      put(bocas, Array.from({ length: FACES }, (_, i) => h('button', { type: 'button', 'aria-label': 'Boca ' + (i + 1), 'aria-pressed': String(i === ajustes.face % FACES), onclick: () => { salvar({ face: i }); pintar(); } }, avatar({ color: ajustes.color, face: i, foto: '' }, 46))));
      put(ferr, ajustes.foto && btn('Trocar foto', { kind: 'mini', onclick: () => arq.click() }), ajustes.foto && btn('Tirar foto', { kind: 'mini ghost', onclick: () => { salvar({ foto: '' }); pintar(); } }),
        ajustes.foto && chave('Boca por cima da foto', 'Arraste na foto pra pôr no lugar.', ajustes.bocaFoto, (v) => { salvar({ bocaFoto: v }); pintar(); }),
        ajustes.foto && ajustes.bocaFoto && h('label', 'Tamanho da boca', h('input', { type: 'range', min: .2, max: 1.1, step: .02, value: String(ajustes.bs), oninput: (e) => { salvar({ bs: +e.target.value }); cara.abrir(.7); } })));
    };
    pintar();
    const n = ajustes.numeros;
    return h('form.perfil-aba', { onsubmit: (e) => { e.preventDefault(); if (!nome.value.trim()) return nome.focus(); salvar({ nome: nome.value.trim(), bordao: bordao.value.trim() }); ok = true; d.close(); depois?.(); } },
      h('div.perfil-lado', rosto, ferr, arq), h('div.perfil-dados', h('label', { for: 'nome' }, 'Como te chamam?'), nome, h('label', { for: 'bordao' }, 'Seu bordão'), h('input', { id: 'bordao', maxlength: 40, value: ajustes.bordao, placeholder: 'Aparece pra galera na sala' }),
        h('span.rot', 'Boca'), bocas, h('span.rot', 'Cor'), h('div.cores', COLORS.map((c, i) => h('button', { type: 'button', 'aria-label': 'Cor ' + (i + 1), 'aria-pressed': String(c === ajustes.color), style: { '--c': c }, onclick: () => { salvar({ color: c }); pintar(); d.querySelectorAll('.cores button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); } }))),
        n.cenas ? h('dl.numeros', [['cenas', n.cenas], ['falas', n.falas], ['troféus', n.trofeus]].map(([a, b]) => h('div', h('dd', b), h('dt', a)))) : null,
        h('button.btn.prim.grande', { type: 'submit' }, depois ? 'Continuar' : 'Salvar')));
  }
  const bordao = { get value() { return d.querySelector('#bordao')?.value || ''; } };
  function som() {
    const medidor = h('i'), sel = h('select', { id: 'mic', onchange: () => { salvar({ mic: sel.value }); mic.fechar(); testar(); } }, h('option', { value: '' }, 'Padrão do sistema')), saida = h('output', ajustes.sincronia + ' ms');
    const boca = avatar(ajustes, 92, 0);
    async function testar() {
      try {
        await acordar(); await mic.abrir();
        put(sel, h('option', { value: '' }, 'Padrão do sistema'), (await listarMics()).filter((x) => x.deviceId !== 'default').map((x) => h('option', { value: x.deviceId, selected: x.deviceId === ajustes.mic }, x.label || 'Microfone')));
        cancelAnimationFrame(raf); const f = () => { medidor.style.width = Math.min(100, mic.nivel * 130) + '%'; boca.abrir(mic.nivel * 1.6); raf = requestAnimationFrame(f); }; f();
      } catch (e) { toast(e.name === 'NotAllowedError' ? 'O navegador bloqueou o microfone. Libere no cadeado da barra de endereço.' : e.message, 'erro'); }
    }
    return h('div.painel', h('label', { for: 'mic' }, 'Microfone'), h('div.linha', sel, btn('Testar', { onclick: testar })), h('div.teste', boca, h('div.medidor', medidor)),
      chave('Estou de fone', 'Sem fone, a cena fica muda enquanto você grava, pra não vazar no microfone.', ajustes.fone, (v) => { salvar({ fone: v }); if (mic.stream) { mic.fechar(); testar(); } }),
      h('label', { for: 'sinc' }, 'Ajuste de sincronia ', saida), h('input', { type: 'range', id: 'sinc', min: -200, max: 400, step: 10, value: String(ajustes.sincronia), oninput: (e) => { salvar({ sincronia: +e.target.value }); saida.textContent = e.target.value + ' ms'; } }), h('small', 'Se sua voz sai atrasada na cena (comum em fone Bluetooth), aumente.'));
  }
  const video = () => h('div.painel',
    chave('Mostrar quem dubla cada personagem', 'A etiqueta com nome e boca também sai no vídeo baixado.', ajustes.nomeNoVideo, (v) => salvar({ nomeNoVideo: v })),
    chave('Legenda no vídeo', '', ajustes.legendaNoVideo, (v) => salvar({ legendaNoVideo: v })),
    opcoes('Tamanho da legenda', [[.8, 'Pequena'], [1, 'Média'], [1.3, 'Grande']], ajustes.tamanhoLegenda, (v) => salvar({ tamanhoLegenda: v })),
    opcoes('Qualidade do vídeo', [[1, '720p'], [1.5, '1080p']], ajustes.qualidade, (v) => salvar({ qualidade: v })));
  const ABAS = { Perfil: perfil, Som: som, Vídeo: video, 'Regras da sala': regrasDaSala };
  const abrir = (a) => { cancelAnimationFrame(raf); put(abas, Object.keys(ABAS).map((k) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === a), onclick: () => abrir(k) }, k))); put(corpo, ABAS[a]()); };
  let ok = false;
  const d = modal(depois ? 'Primeiro, quem é você?' : 'Configurações', [!depois && abas, corpo], { wide: true });
  d.classList.add('config'); abrir(aba);
  d.addEventListener('close', () => { cancelAnimationFrame(raf); if (sala.estado?.fase !== 'gravar') mic.fechar(); aplicar(); });
  if (!ajustes.nome) d.querySelector('#nome')?.focus();
}
