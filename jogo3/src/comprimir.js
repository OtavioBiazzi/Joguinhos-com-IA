// Menu de baixar vídeo e a versão menor, pra caber no Discord. Toca o vídeo mudo por dentro e grava de novo com menos qualidade.
import { h, btn, modal, put, toast, saveFile, fmtTime, avisoAba, canto, trazer } from './ui.js';
import { ctx, acordar } from './audio.js';

const FORMATOS = ['video/mp4;codecs=avc1.4d002a,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
/** `taxa`: bits por segundo no total. `anda(0..1)`. */
async function regravar(blob, taxa, anda, sinal) {
  const url = URL.createObjectURL(blob), v = h('video', { src: url, playsInline: true, preload: 'auto' }), c = ctx();
  try {
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('Esse vídeo não abriu pra comprimir')); });
    const som = Math.min(128000, Math.max(48000, taxa * .16)), imagem = taxa - som, alto = Math.min(v.videoHeight, imagem > 1.6e6 ? 720 : imagem > 5e5 ? 480 : 360), k = alto / v.videoHeight, W = Math.round(v.videoWidth * k / 2) * 2, H = Math.round(alto / 2) * 2;
    const tela = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = tela.getContext('2d', { alpha: false }), dest = c.createMediaStreamDestination(), fonte = c.createMediaElementSource(v); fonte.connect(dest);
    const mime = FORMATOS.find((f) => MediaRecorder.isTypeSupported(f)), fluxo = new MediaStream([...tela.captureStream(imagem > 5e5 ? 30 : 24).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const r = new MediaRecorder(fluxo, { mimeType: mime, videoBitsPerSecond: imagem, audioBitsPerSecond: som }), partes = []; r.ondataavailable = (e) => e.data.size && partes.push(e.data);
    g.drawImage(v, 0, 0, W, H); let raf; const pinta = () => { g.drawImage(v, 0, 0, W, H); anda(v.currentTime / (v.duration || 1)); raf = requestAnimationFrame(pinta); };
    let furou = document.hidden; const some = () => { if (document.hidden) furou = true; }; document.addEventListener('visibilitychange', some);
    const acabou = new Promise((ok) => { r.onstop = ok; }), fim = new Promise((ok) => { v.onended = ok; sinal.addEventListener('abort', ok); });
    try { r.start(1000); await v.play(); pinta(); await fim; } finally { cancelAnimationFrame(raf); v.pause(); document.removeEventListener('visibilitychange', some); if (r.state !== 'inactive') { r.stop(); await acabou; } fluxo.getTracks().forEach((t) => t.stop()); fonte.disconnect(); }
    if (sinal.aborted) return null; if (furou) throw new Error('A aba ficou escondida e o vídeo sairia falhado. Tente de novo com ela aberta.');
    return new Blob(partes, { type: mime.split(';')[0] });
  } finally { v.removeAttribute('src'); URL.revokeObjectURL(url); }
}
const duracaoDe = async (blob) => { await acordar(); return (await ctx().decodeAudioData(await blob.arrayBuffer())).duration; };
const LEVE = 1.9e6, mega = (b) => (b / 1e6).toFixed(b < 1e7 ? 1 : 0).replace('.', ',') + ' MB';
// Um vídeo por vez: comprimir toca ele inteiro por dentro, e dois juntos engasgam.
let andando = null;
/** Menu de baixar, igual em todos os modos: do jeito que saiu, comprimido, ou apertado pro Discord. */
export function baixarVideo(blob, nome) {
  if (andando?.blob === blob) return andando.abrir();
  const corpo = h('div.baixar'), d = modal('Baixar vídeo', [corpo]);
  // Minimizado, vira um cartão no canto com o progresso, e dá pra continuar usando o site.
  let eu = null; const barrinha = h('i'), resumo = h('small'), acoes = h('div.acoes'), cartao = h('div.mini-video', h('b', 'Comprimindo o vídeo'), h('div.barra', barrinha), resumo, acoes);
  const abrir = () => { cartao.remove(); if (!d.open) { document.body.append(d); d.showModal(); trazer(); } };
  const largar = () => { cartao.remove(); if (andando === eu) andando = null; eu = null; }, cancelar = () => { eu?.corta.abort(); largar(); };
  d.addEventListener('close', () => { if (!eu) return; put(acoes, btn('Abrir', { kind: 'mini', onclick: abrir }), !eu.parou && btn('Cancelar', { kind: 'mini ghost', onclick: () => { cancelar(); toast('Cancelei a compressão'); } })); canto().append(cartao); trazer(); });
  /** Acabou sem baixar sozinho (erro ou não coube): espera a pessoa abrir, sem pular na frente do que ela está fazendo. */
  const parou = (titulo) => { if (andando === eu) andando = null; if (d.open) { eu = null; return; } eu.parou = true; cartao.firstChild.textContent = titulo; resumo.textContent = 'Abra pra ver o que dá pra fazer.'; put(acoes, btn('Abrir', { kind: 'mini prim', onclick: () => { eu = null; abrir(); } }), btn('Fechar', { kind: 'mini ghost', onclick: largar })); };
  const medida = duracaoDe(blob).catch(() => 0);
  const salvar = (b, sufixo = '') => { saveFile(b, nome.replace(/(\.\w+)?$/, `${sufixo}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`)); largar(); d.close(); toast(`Baixei com ${mega(b.size)}`); };
  /** `teto` em bytes, ou 0 pra só comprimir. */
  async function fazer(teto, sufixo) {
    if (teto && blob.size <= teto) return salvar(blob); if (andando) return toast('Já tem um vídeo sendo comprimido. Espere ele acabar ou cancele no canto da tela.');
    const meu = new AbortController(); eu = andando = { blob, abrir, corta: meu }; cartao.firstChild.textContent = 'Comprimindo o vídeo'; barrinha.style.width = '0%'; resumo.textContent = 'Preparando…'; const bar = h('i'), txt = h('p.nota', 'Preparando…'); put(corpo, h('div.barra.larga', bar), txt, avisoAba(), h('div.acoes', btn('Minimizar', { kind: 'prim', title: 'Continua no canto da tela', onclick: () => d.close() }), btn('Cancelar', { onclick: () => { cancelar(); escolher(); } })));
    try {
      const dur = await medida; if (!dur) throw new Error('Não consegui ler esse vídeo pra comprimir.'); let taxa = teto ? Math.min(5e6, teto * 8 / dur * .88) : LEVE, menor = null;
      // O gravador do navegador não acerta o tamanho na mosca: se passou, refaz com a conta corrigida.
      for (let vez = 0; vez < (teto ? 3 : 1); vez++) {
        const b = await regravar(blob, taxa, (p) => { bar.style.width = barrinha.style.width = p * 100 + '%'; resumo.textContent = `Faltam ${fmtTime(dur * (1 - p))}. Fique nesta aba.`; txt.textContent = `${vez ? 'Ainda passou do limite, apertando mais. ' : ''}Faltam ${fmtTime(dur * (1 - p))}.`; }, meu.signal);
        if (!b || meu.signal.aborted) return; if (!teto || b.size <= teto) return salvar(b.size < blob.size ? b : blob, sufixo); if (!menor || b.size < menor.size) menor = b; taxa *= teto / b.size * .9;
      }
      parou('O vídeo não coube no limite'); put(corpo, h('p', `Não deu pra chegar em ${mega(teto)}. O menor que consegui ficou com ${mega(menor.size)}.`), h('div.acoes', btn('Baixar assim mesmo', { kind: 'prim', onclick: () => salvar(menor, sufixo) }), btn('Voltar', { onclick: escolher })));
    } catch (e) { if (!meu.signal.aborted) { parou('O vídeo não foi comprimido'); put(corpo, h('p.erro', e.message), h('div.acoes', btn('Voltar', { onclick: escolher }))); } }
  }
  async function escolher() {
    const opcao = (nome, texto, fn) => h('button.opcao-baixar', { type: 'button', onclick: fn }, h('b', nome), h('span', texto)), cabe = blob.size <= 2e7;
    const leve = opcao('Comprimido', 'Bem menor, com um pouco menos de qualidade', () => fazer(0, ' (comprimido)'));
    put(corpo, opcao('Normal', `${mega(blob.size)}, com toda a qualidade. Baixa na hora`, () => salvar(blob)), leve,
      opcao('Discord', cabe ? 'Já tem menos de 20 MB. Baixa na hora' : 'Aperta até caber em 20 MB. Cena muito longa pode não caber', () => fazer(2e7, ' (Discord)')),
      blob.size > 1e7 && h('p.nota', 'Sem Nitro, o Discord só aceita 10 MB. ', btn('Tentar em 10 MB', { kind: 'mini', onclick: () => fazer(1e7, ' (Discord 10 MB)') })));
    const dur = await medida; if (!dur || !leve.isConnected) return; const fica = LEVE * dur / 8, vale = fica < blob.size * .8; leve.disabled = !vale; leve.lastChild.textContent = vale ? `Uns ${mega(fica)}, com um pouco menos de qualidade. Leva ${fmtTime(dur)}` : 'Esse vídeo já é leve, não dá pra ganhar mais';
  }
  escolher();
}
