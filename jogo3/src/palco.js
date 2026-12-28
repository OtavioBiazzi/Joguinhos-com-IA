// O palco desenha a cena (mp4/webm nativo, ogv pelo ogv.js, ou imagens) num canvas e segue o relógio do áudio.
import { laco, leve, semPlaca } from './leve.js';
const W = 1280, H = 720, VENDOR = new URL('../vendor/', import.meta.url).href;
// O ogv.js rejeita leituras canceladas a cada salto no vídeo; é esperado e não afeta nada.
addEventListener('unhandledrejection', (e) => { if (e.reason?.message === 'Aborted') e.preventDefault(); });
let ogvLib, vezOgv = Promise.resolve();
const carregarOgv = () => ogvLib ||= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = VENDOR + 'ogv/ogv.js'; s.onload = () => { window.OGVLoader.base = VENDOR + 'ogv'; ok(); }; s.onerror = () => no(new Error('ogv.js não carregou'));
  document.head.append(s);
});
const evento = (el, nome, ms) => new Promise((ok, no) => {
  const t = setTimeout(() => fim(no, new Error('vídeo demorou demais')), ms);
  const fim = (f, v) => { clearTimeout(t); el.removeEventListener(nome, bom); el.removeEventListener('error', mau); f(v); };
  const bom = () => fim(ok), mau = () => fim(no, new Error('vídeo não abriu'));
  el.addEventListener(nome, bom); el.addEventListener('error', mau);
});

export class Palco {
  constructor(classe = 'palco', escala = 1) {
    if (classe && leve()) escala = Math.min(escala, .75);
    this.canvas = Object.assign(document.createElement('canvas'), { width: W * escala, height: H * escala, className: classe });
    this.g = this.canvas.getContext('2d'); this.g.scale(escala, escala); this.tamanho = 1; this.imgs = new Map(); this.fundos = new Map(); this.relogio = null; this.legenda = null; this.t = 0;
    this.pulo = 0;
    // Tocando, redesenha no ritmo do vídeo. Parado, só enquanto a imagem ainda pode mudar e, de resto, de vez em quando.
    this.vivoAte = 0; let ult = 0; this.solta = laco(() => !classe ? 60 : leve() ? 24 : this.ogv ? 30 : 60, (t) => { if (!this.relogio && classe && t > this.vivoAte && t - ult < 400) return; ult = t; this.quadro(); });
  }
  async abrir(cena) {
    this.cena = cena;
    for (const v of cena.videos) {
      try {
        let el;
        if (v.ext === 'ogv') {
          // Dois ogv abrindo ao mesmo tempo se atrapalham: cada um espera o anterior abrir ou desistir.
          await carregarOgv(); const antes = vezOgv; vezOgv = new Promise((r) => { this.abriuOgv = r; }); setTimeout(this.abriuOgv, 6000); await antes; if (this.morto) { this.abriuOgv(); return; }
          el = new window.OGVPlayer({ webGL: !semPlaca(), worker: true });
          this.ogv = true;
        } else { el = document.createElement('video'); el.playsInline = true; el.preload = 'auto'; this.ogv = false; }
        el.classList.add('video-fonte'); el.muted = true;
        document.body.append(el);
        this.video = el;
        const pronto = evento(el, this.ogv ? 'loadedmetadata' : 'loadeddata', this.ogv ? 6000 : 20000);
        el.src = v.url; if (this.ogv) el.load();
        try { await pronto; }
        catch (e) {
          // O ogv às vezes trava ao abrir logo depois de fechar outro: joga fora e tenta de novo, uma vez só.
          if (this.morto || !this.ogv) throw e; el.remove(); el = this.video = new window.OGVPlayer({ webGL: !semPlaca(), worker: true }); el.classList.add('video-fonte'); el.muted = true; document.body.append(el);
          const outra = evento(el, 'loadedmetadata', 20000); el.src = v.url; el.load(); await outra;
        }
        this.abriuOgv?.(); if (this.morto) { try { el.stop?.(); } catch { /* já fechado */ } el.remove(); return; }
        this.dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
        cena.fim = Math.max(cena.fim, this.dur);
        break;
      } catch (e) { console.warn(v.ext, e.message); this.video?.remove(); this.video = null; }
    }
    if (cena.videos.length && !this.video) throw new Error('O vídeo desta cena não abriu neste navegador');
    await Promise.all([...new Set([...cena.lines, ...cena.chars].map((l) => l.image).filter(Boolean))].map(async (u) => {
      const im = new Image(); im.src = u; try { await im.decode(); this.imgs.set(u, im); } catch { /* imagem ruim: segue sem ela */ }
    }));
  }
  preparar(t) { this.vez = (this.vez || 0) + 1; return this.por(t); }
  async por(t) { this.vivoAte = Infinity; try { await this.irPara(t); } finally { this.vivoAte = performance.now() + 500; } }
  async irPara(t) {
    this.t = t; this.relogio = null;
    const v = this.video; if (!v) return;
    v.pause();
    if (Math.abs(v.currentTime - t) > .04) { const p = evento(v, 'seeked', 6000).catch(() => {}); v.currentTime = Math.max(this.ogv ? .01 : 0, Math.min(t, Math.max(0, (this.dur || t) - .05))); await p; } // no ogv, pedir 0 exato cai em 1 s
    // O ogv parado não desenha o quadro novo sozinho: anda um tiquinho, mudo, e para.
    if (this.ogv) { const de = v.currentTime; try { await v.play(); } catch { return; } for (let i = 0; i < 40 && v.currentTime - de < .04; i++) await new Promise((r) => setTimeout(r, 16)); if (!this.relogio) v.pause(); }
  }
  /** Para no quadro exato de `t`, pra editar quadro a quadro. */
  async exato(t) {
    this.vez = (this.vez || 0) + 1; this.t = t; this.relogio = null; const v = this.video; if (!v) return; v.pause(); const x = Math.min(Math.max(this.ogv ? .01 : 0, t), Math.max(0, (this.dur || t) - .05)) + (this.ogv ? .001 : .002);
    if (this.ogv || Math.abs(v.currentTime - x) > .004) { const p = evento(v, 'seeked', 6000).catch(() => {}); v.currentTime = x; await p; }
    if (this.ogv) { const de = v.currentTime; try { await v.play(); } catch { return; } for (let i = 0; i < 40 && !this.relogio && v.currentTime - de < .01; i++) await new Promise((r) => setTimeout(r, 8)); if (!this.relogio) v.pause(); }
  }
  /** Mostra o primeiro momento da fala. Se a cena abre no preto, anda até aparecer alguma imagem. */
  async mostrar(t, ate = t + 2) {
    const vez = this.vez = (this.vez || 0) + 1, vale = () => vez === this.vez && !this.relogio && !this.morto; this.olho ||= Object.assign(document.createElement('canvas'), { width: 16, height: 9 }).getContext('2d', { willReadFrequently: true });
    for (let x = t; ; x += .4) {
      await this.por(x); if (!vale() || !this.video) return; await new Promise((r) => setTimeout(r, 60)); if (!vale()) return;
      this.quadro(); this.olho.drawImage(this.canvas, 0, 0, 16, 9); const d = this.olho.getImageData(0, 0, 16, 9).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
      if (s / (16 * 9 * 3) > 6 || x + .4 > ate) return;
    }
  }
  // Tempo negativo é a abertura: o vídeo espera parado até o zero.
  tocar(relogio) {
    this.relogio = relogio; const t = relogio(); clearTimeout(this.espera);
    if (t < 0) this.espera = setTimeout(() => { if (this.relogio === relogio) this.rodar(); }, -t * 1000 + 100); else this.rodar();
  }
  rodar() { this.folga = 2500; this.pulo = performance.now(); if (this.video) { this.video.playbackRate = 1; Promise.resolve(this.video.play()).catch(() => {}); } }
  parar() { if (this.relogio) this.t = this.relogio() || this.t; this.relogio = null; this.video?.pause(); }
  fonte() { return this.ogv ? this.video?.querySelector('canvas') : this.video; }
  quadro() {
    const { g, video: v } = this;
    if (this.relogio) {
      this.t = this.relogio();
      if (v && this.t > 0 && this.t < (this.dur || Infinity) - .1) {
        const atraso = this.t - v.currentTime, agora = performance.now();
        if (Math.abs(atraso) > (this.ogv ? 1.2 : .35) && agora - this.pulo > this.folga) {
          // PC que não dá conta: pular toda hora trava mais ainda, então cada pulo espera mais que o anterior.
          this.folga = Math.min(12000, agora - this.pulo < this.folga * 1.5 ? this.folga * 1.6 : 2500); this.pulo = agora; v.currentTime = this.t + .1; }
        else { const r = Math.abs(atraso) < .04 ? 1 : Math.max(.8, Math.min(1.35, 1 + atraso)); if (Math.abs(v.playbackRate - r) > .02) v.playbackRate = r; }
      }
    }
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (v) {
      const f = this.fonte(), w = f?.videoWidth || f?.width, a = f?.videoHeight || f?.height;
      if (w && a) this.encaixar(f, w, a, 1); 
    } else if (this.cena) {
      const l = this.cena.lines.findLast((x) => x.times[0] <= this.t + .3) || this.cena.lines[0], im = this.imgs.get(l.image);
      if (im) {
        g.drawImage(this.fundoDe(im), 0, 0, W, H);
        this.encaixar(im, im.width, im.height, .9 + Math.min(.06, Math.max(0, this.t - l.times[0]) * .012));
      }
    }
    // A tela mostra a cena limpa; o vídeo que vai pro arquivo sai de outra, com o que a pessoa escolheu por cima.
    const abrindo = this.abertura && this.relogio && this.t < 0; if (abrindo) this.creditos(g, this.abertura, this.t);
    if (this.copia) { const c = this.copia; c.drawImage(this.canvas, 0, 0, W, H); if (this.relogio && !abrindo) { if (this.legenda) this.legendar(c, this.legenda(this.t)); if (this.nome) this.etiqueta(c, this.nome(this.t)); } }
  }
  // Desfocar pesa: cada imagem é desfocada uma vez, pequena, e depois só é copiada.
  fundoDe(im) {
    let c = this.fundos.get(im); if (c) return c; c = Object.assign(document.createElement('canvas'), { width: W / 4, height: H / 4 }); const g = c.getContext('2d'), k = Math.max(c.width / im.width, c.height / im.height) * 1.1;
    g.filter = 'blur(7px) brightness(.45)'; g.drawImage(im, (c.width - im.width * k) / 2, (c.height - im.height * k) / 2, im.width * k, im.height * k); this.fundos.set(im, c); return c;
  }
  /** Canvas do arquivo exportado. */
  exportar() { const c = Object.assign(document.createElement('canvas'), { width: this.canvas.width, height: this.canvas.height }); this.copia = c.getContext('2d'); this.copia.scale(c.width / W, c.height / H); this.saida = c; return c; }
  encaixar(f, w, a, zoom) { const k = Math.min(W / w, H / a) * zoom; try { this.g.drawImage(f, (W - w * k) / 2, (H - a * k) / 2, w * k, a * k); } catch { /* quadro ainda não pronto */ } }
  legendar(g, txt) {
    if (!txt) return;
    g.save(); const T = this.tamanho; g.font = `800 ${32 * T}px Anybody, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round';
    const linhas = []; let atual = '';
    for (const p of txt.split(/\s+/)) { const x = atual ? atual + ' ' + p : p; if (g.measureText(x).width > W * .84 && atual) { linhas.push(atual); atual = p; } else atual = x; }
    linhas.push(atual);
    linhas.slice(0, 3).forEach((l, i, a) => { const y = H - 44 - (a.length - 1 - i) * 39 * T; g.lineWidth = 7 * T; g.strokeStyle = '#000'; g.strokeText(l, W / 2, y); g.fillStyle = '#fff'; g.fillText(l, W / 2, y); });
    g.restore();
  }
  // Quem está dublando agora: rosto falando, nome e o personagem.
  etiqueta(g, n) {
    if (!n) return; g.save(); g.textAlign = 'left'; g.font = '800 30px Anybody, sans-serif'; const a = g.measureText(n.nome).width; g.font = '500 20px Anybody, sans-serif';
    const w = Math.min(420, Math.max(a, g.measureText(n.papel).width) + 42); g.fillStyle = 'rgba(12,12,14,.88)'; g.fillRect(36, 36, 100 + w, 100); if (n.im?.naturalWidth) g.drawImage(n.im, 36, 36, 100, 100);
    g.fillStyle = '#ff4326'; g.fillRect(36, 136, 100 + w, 5); g.fillStyle = '#c9c9d0'; g.fillText(n.papel, 156, 113, w - 36); g.fillStyle = '#fff'; g.font = '800 30px Anybody, sans-serif'; g.fillText(n.nome, 156, 81, w - 36); g.restore();
  }
  // Abertura opcional: a primeira imagem da cena escurecida, o título e quem faz quem.
  creditos(g, { titulo, elenco }, t) {
    const n = elenco.length, col = n > 4 ? 2 : 1, some = Math.min(1, -t / .35); g.save(); g.fillStyle = `rgba(8,8,10,${.86 * some})`; g.fillRect(0, 0, W, H); g.globalAlpha = some; g.textAlign = 'left';
    g.fillStyle = '#ff4326'; g.fillRect(70, 84, 64, 8); g.fillStyle = '#fff'; let T = 84; do { g.font = `900 ${T}px Anybody, sans-serif`; T -= 4; } while (g.measureText(titulo).width > 1130 && T > 30); g.fillText(titulo, 66, 178);
    elenco.forEach((q, i) => { const x = 70 + (i % col) * 580, y = 236 + Math.floor(i / col) * 112; if (q.im?.naturalWidth) g.drawImage(q.im, x, y, 92, 92); g.fillStyle = '#fff'; g.font = '800 32px Anybody, sans-serif'; g.fillText(q.nome, x + 114, y + 42, 420); g.fillStyle = '#c9c9d0'; g.font = '500 22px Anybody, sans-serif'; g.fillText(q.papel, x + 114, y + 76, 420); });
    g.restore();
  }
  fechar() { this.morto = true; this.solta(); if (this.ogv) { const c = this.video?.querySelector('canvas'), solta = () => c?.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext(); setTimeout(solta, 1500); } const v = this.video, ogv = this.ogv; this.video = null; if (!v) return; try { v.pause(); } catch { /* já fechado */ } v.remove();
    // Parar o ogv no meio de uma leitura quebra o decodificador e segura o próximo vídeo: espera ele sossegar.
    if (ogv) setTimeout(() => { try { v.stop?.(); } catch { /* já fechado */ } }, 400); }
}
