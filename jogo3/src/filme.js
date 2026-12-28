// Vídeo das partidas que não são uma cena inteira: Telefone sem fio e Papagaio. Monta um arquivo só com os trechos, em silêncio.
import { btn, h, put, toast, fmtTime, rostoSVG, avisoAba } from './ui.js';
import { ajustes } from './ajustes.js';
import { Mistura, acordar, ctx } from './audio.js';
import { Palco } from './palco.js';
import { dubs } from './banco.js';
import { baixarVideo } from './comprimir.js';

const FORMATOS = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const formatoDeVideo = () => FORMATOS.find((f) => window.MediaRecorder?.isTypeSupported(f));
/** Grava o que o palco exporta junto com o som de `dest`. */
export const gravador = (palco, dest, mime) => new MediaRecorder(new MediaStream([...palco.exportar().captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType: mime, videoBitsPerSecond: 5e6 * ajustes.qualidade ** 2, audioBitsPerSecond: 160000 });
/** Rosto de cada pessoa em quatro aberturas de boca, pronto pra desenhar no vídeo. */
export async function carregarRostos(players) {
  return new Map(await Promise.all(players.map(async (p) => [p.id, { p, im: await Promise.all([0, .35, .7, 1].map(async (a) => { const im = new Image(240, 240); im.src = 'data:image/svg+xml,' + encodeURIComponent(rostoSVG(p, a)); await im.decode().catch(() => {}); return im; })) }])));
}
const duracao = (trechos) => trechos.reduce((s, t) => s + t.dur, 0);

/** `trechos`: [{ linha, voz: take | 'original', p: jogador | null, nome, papel, dur }]. Devolve { blob, falas, thumb }, ou null se `sinal.parou`. */
async function filmar(cena, trechos, { anda, sinal }) {
  const mime = formatoDeVideo(); if (!mime) throw new Error('Este navegador não grava vídeo.'); await acordar();
  const palco = new Palco('palco', ajustes.qualidade), dest = ctx().createMediaStreamDestination(), partes = [], falas = [], total = duracao(trechos); let r, mist = null, feito = 0, gravado = 0, thumb = '';
  try {
    await palco.abrir(cena); const rostos = await carregarRostos([...new Map(trechos.filter((t) => t.p).map((t) => [t.p.id, t.p])).values()]); if (sinal.parou) return null;
    r = gravador(palco, dest, mime); r.ondataavailable = (e) => e.data.size && partes.push(e.data);
    for (const t of trechos) {
      const ini = Math.max(0, t.linha.times[0] - .1), rosto = t.p && rostos.get(t.p.id);
      palco.nome = () => ({ nome: t.nome, papel: t.papel, im: rosto?.im[Math.min(3, (mist?.nivel() || 0) * 4 | 0)] });
      // O gravador para enquanto o vídeo volta pro começo do trecho, senão o arquivo sai com engasgos.
      await palco.preparar(ini); if (sinal.parou) return null;
      mist = new Mistura(cena, { voz: (l) => l === t.linha ? t.voz : null, fundo: .5, gravarEm: dest }); mist.volume(0); mist.tocar(ini, ini + t.dur); palco.tocar(() => mist?.t ?? 0);
      if (r.state === 'inactive') r.start(1000); else r.resume(); const t0 = performance.now();
      while (mist.t < mist.ate) { await new Promise((ok) => setTimeout(ok, 40)); if (sinal.parou) return null; anda((feito + mist.t - ini) / total); }
      if (!thumb) { const c = Object.assign(document.createElement('canvas'), { width: 320, height: 180 }); c.getContext('2d').drawImage(palco.canvas, 0, 0, 320, 180); thumb = c.toDataURL('image/jpeg', .8); }
      r.pause(); mist.parar(); mist = null; palco.parar(); feito += t.dur;
      // O trecho gravado sai um tico maior que o pedido: a marca de quem fala usa o tempo de verdade.
      const de = gravado; gravado += (performance.now() - t0) / 1000; falas.push({ de, ate: gravado, quem: t.nome, texto: t.papel });
    }
    await new Promise((ok) => { r.onstop = ok; r.stop(); }); return { blob: new Blob(partes, { type: mime.split(';')[0] }), falas, thumb };
  } finally { mist?.parar(); if (r && r.state !== 'inactive') r.stop(); palco.fechar(); }
}

/** Botão que gera, baixa e guarda em Minhas dublagens. `dados()`: { cena, trechos, modo, item }. Chame `.parar()` ao sair da tela. */
export function botaoFilme(dados) {
  const aviso = avisoAba(); let sinal = null, pronto = null; const b = btn('', { onclick: () => sinal ? parar() : pronto ? baixarVideo(pronto.blob, pronto.nome) : fazer() });
  const rotulo = (x, dica) => { put(b, h('span', x)); b.title = dica; }, normal = () => rotulo('Baixar vídeo', 'Um vídeo só, com a partida inteira');
  const escondeu = () => { if (document.hidden && sinal) { parar(); toast('A aba ficou escondida e o vídeo parou. Clique em Baixar vídeo e deixe ela aberta.', 'erro'); } };
  function parar() { if (!sinal) return; sinal.parou = true; sinal = null; aviso.remove(); document.removeEventListener('visibilitychange', escondeu); normal(); }
  async function fazer() {
    const { cena, trechos, modo, item } = dados(); if (!trechos.length) return toast('Ninguém gravou nada nesta partida.');
    const s = sinal = { parou: false }; document.addEventListener('visibilitychange', escondeu); rotulo('Preparando 0%', 'Clique pra cancelar'); b.after(aviso); toast(`Preparando o vídeo. Leva ${fmtTime(duracao(trechos))}.`);
    try {
      const f = await filmar(cena, trechos, { sinal: s, anda: (v) => { if (sinal === s) b.firstChild.textContent = `Preparando ${Math.min(99, v * 100 | 0)}%`; } }); if (!f || s.parou) return;
      const title = `${cena.title} (${modo})`; pronto = { blob: f.blob, nome: `${title}.${f.blob.type.includes('mp4') ? 'mp4' : 'webm'}` }; baixarVideo(f.blob, pronto.nome);
      await dubs.save({ id: `${modo}-${Date.now()}`, title, elenco: [...new Set(trechos.filter((t) => t.p).map((t) => t.nome))].join(', '), nome: pronto.nome, blob: f.blob, thumb: f.thumb, date: Date.now(), item, projeto: null, falas: f.falas })
        .then(() => toast('Guardei em Minhas dublagens'), () => toast('Vídeo pronto, mas não coube em Minhas dublagens. Baixe agora.', 'erro'));
    } catch (e) { if (!s.parou) toast(e.message || 'O vídeo não saiu', 'erro'); } finally { if (sinal === s) parar(); }
  }
  b.parar = () => { if (sinal) toast('A partida mudou e o vídeo não ficou pronto.'); parar(); }; normal(); return b;
}
