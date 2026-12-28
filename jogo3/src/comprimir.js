// Versão menor do vídeo, pra caber no Discord. Toca o vídeo mudo por dentro e grava de novo com menos qualidade.
import { h, btn, modal, put, toast, saveFile, fmtSize, fmtTime } from './ui.js';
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
export function baixarPraDiscord(blob, nome) {
  let corta = null; const corpo = h('div'), d = modal('Baixar pro Discord', [corpo]); d.addEventListener('close', () => corta?.abort());
  const salvar = (b, sufixo) => { saveFile(b, nome.replace(/(\.\w+)$/, `${sufixo}.${b.type.includes('mp4') ? 'mp4' : 'webm'}`)); d.close(); toast(`Salvei com ${(b.size / 1e6).toFixed(1).replace('.', ',')} MB`); };
  async function fazer(mb) {
    const teto = mb * 1e6; if (blob.size <= teto) return salvar(blob, ''); corta = new AbortController(); const meu = corta, bar = h('i'), txt = h('p.nota', 'Preparando…'); put(corpo, h('div.barra.larga', bar), txt, h('div.acoes', btn('Cancelar', { onclick: () => d.close() })));
    try {
      const dur = await duracaoDe(blob); let taxa = teto * 8 / dur * .88;
      // O gravador do navegador não acerta o tamanho na mosca: se passou, refaz com a conta corrigida.
      for (let vez = 0; vez < 3; vez++) {
        const b = await regravar(blob, taxa, (p) => { bar.style.width = p * 100 + '%'; txt.textContent = `${vez ? 'Ainda passou do limite, apertando mais. ' : ''}Faltam ${fmtTime(dur * (1 - p))}. Deixe essa aba aberta.`; }, meu.signal);
        if (!b || meu.signal.aborted) return; if (b.size <= teto) return salvar(b, ` (${mb} MB)`); taxa *= teto / b.size * .9;
      }
      throw new Error(`Essa cena é longa demais pra caber em ${mb} MB`);
    } catch (e) { if (!meu.signal.aborted) put(corpo, h('p.erro', e.message), h('div.acoes', btn('Voltar', { onclick: escolher }))); }
  }
  function escolher() { put(corpo, h('p', `O vídeo tem ${fmtSize(blob.size)}. Comprimir leva o tempo da cena, e quanto mais longa, mais a qualidade cai.`), h('div.acoes', btn('Até 10 MB', { kind: 'prim', title: 'Limite do Discord grátis', onclick: () => fazer(10) }), btn('Até 20 MB', { onclick: () => fazer(20) }))); }
  escolher();
}
