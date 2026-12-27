// O palco desenha a cena (mp4/webm nativo, ogv pelo ogv.js, ou imagens) num canvas e segue o relógio do áudio.
const W = 1280, H = 720, VENDOR = new URL('../vendor/', import.meta.url).href;
// O ogv.js rejeita leituras canceladas a cada salto no vídeo; é esperado e não afeta nada.
addEventListener('unhandledrejection', (e) => { if (e.reason?.message === 'Aborted') e.preventDefault(); });
let ogvLib;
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
    this.canvas = Object.assign(document.createElement('canvas'), { width: W * escala, height: H * escala, className: classe });
    this.g = this.canvas.getContext('2d'); this.g.scale(escala, escala); this.tamanho = 1; this.imgs = new Map(); this.relogio = null; this.legenda = null; this.t = 0;
    this.pulo = 0;
    const loop = () => { if (this.morto) return; this.quadro(); this.raf = requestAnimationFrame(loop); };
    loop();
  }
  async abrir(cena) {
    this.cena = cena;
    for (const v of cena.videos) {
      try {
        let el;
        if (v.ext === 'ogv') {
          await carregarOgv();
          el = new window.OGVPlayer({ webGL: false, worker: true });
          this.ogv = true;
        } else { el = document.createElement('video'); el.playsInline = true; el.preload = 'auto'; this.ogv = false; }
        el.classList.add('video-fonte'); el.muted = true;
        document.body.append(el);
        this.video = el;
        const pronto = evento(el, this.ogv ? 'loadedmetadata' : 'loadeddata', 20000);
        el.src = v.url; if (this.ogv) el.load();
        await pronto;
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
  async preparar(t) {
    this.t = t; this.relogio = null;
    const v = this.video; if (!v) return;
    v.pause();
    if (Math.abs(v.currentTime - t) > .04) { const p = evento(v, 'seeked', 6000).catch(() => {}); v.currentTime = Math.min(t, Math.max(0, (this.dur || t) - .05)); await p; }
  }
  // Tempo negativo é a abertura: o vídeo espera parado até o zero.
  tocar(relogio) {
    this.relogio = relogio; const t = relogio(); clearTimeout(this.espera);
    if (t < 0) this.espera = setTimeout(() => { if (this.relogio === relogio) this.rodar(); }, -t * 1000 + 100); else this.rodar();
  }
  rodar() { this.pulo = performance.now(); if (this.video) { this.video.playbackRate = 1; Promise.resolve(this.video.play()).catch(() => {}); } }
  parar() { if (this.relogio) this.t = this.relogio(); this.relogio = null; this.video?.pause(); }
  fonte() { return this.ogv ? this.video?.querySelector('canvas') : this.video; }
  quadro() {
    const { g, video: v } = this;
    if (this.relogio) {
      this.t = this.relogio();
      if (v && this.t > 0 && this.t < (this.dur || Infinity) - .1) {
        const atraso = this.t - v.currentTime, agora = performance.now();
        if (Math.abs(atraso) > (this.ogv ? 1.2 : .35) && agora - this.pulo > 2500) { this.pulo = agora; v.currentTime = this.t + .1; }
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
        g.save(); g.filter = 'blur(28px) brightness(.45)'; const k = Math.max(W / im.width, H / im.height) * 1.1;
        g.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); g.restore();
        this.encaixar(im, im.width, im.height, .9 + Math.min(.06, Math.max(0, this.t - l.times[0]) * .012));
      }
    }
    if (this.abertura && this.relogio && this.t < 0) this.creditos(this.abertura, this.t);
    else if (this.relogio) { if (this.legenda) this.legendar(this.legenda(this.t)); if (this.nome) this.etiqueta(this.nome(this.t)); }
  }
  encaixar(f, w, a, zoom) { const k = Math.min(W / w, H / a) * zoom; try { this.g.drawImage(f, (W - w * k) / 2, (H - a * k) / 2, w * k, a * k); } catch { /* quadro ainda não pronto */ } }
  legendar(txt) {
    if (!txt) return;
    const g = this.g; g.save(); const T = this.tamanho; g.font = `800 ${40 * T}px Anybody, sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round';
    const linhas = []; let atual = '';
    for (const p of txt.split(/\s+/)) { const x = atual ? atual + ' ' + p : p; if (g.measureText(x).width > W * .84 && atual) { linhas.push(atual); atual = p; } else atual = x; }
    linhas.push(atual);
    linhas.slice(0, 3).forEach((l, i, a) => { const y = H - 44 - (a.length - 1 - i) * 47 * T; g.lineWidth = 9 * T; g.strokeStyle = '#000'; g.strokeText(l, W / 2, y); g.fillStyle = '#fff'; g.fillText(l, W / 2, y); });
    g.restore();
  }
  // Quem está dublando agora: rosto falando, nome e o personagem.
  etiqueta(n) {
    if (!n) return; const g = this.g; g.save(); g.textAlign = 'left'; g.font = '800 30px Anybody, sans-serif'; const a = g.measureText(n.nome).width; g.font = '500 20px Anybody, sans-serif';
    const w = Math.min(420, Math.max(a, g.measureText(n.papel).width) + 42); g.fillStyle = 'rgba(12,12,14,.88)'; g.fillRect(36, 36, 100 + w, 100); if (n.im?.naturalWidth) g.drawImage(n.im, 36, 36, 100, 100);
    g.fillStyle = '#ff4326'; g.fillRect(36, 136, 100 + w, 5); g.fillStyle = '#c9c9d0'; g.fillText(n.papel, 156, 113, w - 36); g.fillStyle = '#fff'; g.font = '800 30px Anybody, sans-serif'; g.fillText(n.nome, 156, 81, w - 36); g.restore();
  }
  creditos(elenco, t) {
    const g = this.g, n = elenco.length, p = Math.max(0, Math.min(1, 1 + t / 2.8)); g.save(); g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, W, H); g.textAlign = 'center';
    // a onda acende da esquerda pra direita enquanto a abertura passa
    for (let i = 0; i < 80; i++) { const a = 24 + 190 * (.3 + .7 * Math.abs(Math.sin(i * .37) * Math.sin(i * .113 + 1))) * (.75 + .25 * Math.sin(t * 9 + i)); g.fillStyle = i / 80 < p ? '#ff4326' : '#34343a'; g.fillRect(i * 16 + 3, 505 - a / 2, 9, a); }
    g.fillStyle = '#fff'; g.font = '900 96px Anybody, sans-serif'; const txt = 'VERSÃO BRASILEIRA', k = Math.min(1.5, 1130 / g.measureText(txt).width); g.save(); g.translate(W / 2, 220); g.scale(k, 1); g.fillText(txt, 0, 0); g.restore();
    const L = Math.min(250, 1180 / Math.max(1, n)), b = Math.min(170, L - 22); g.font = '750 26px Anybody, sans-serif';
    elenco.forEach((q, i) => { const x = W / 2 + (i - (n - 1) / 2) * L; g.fillStyle = '#0c0c0e'; g.fillRect(x - b / 2 - 8, 505 - b / 2 - 8, b + 16, b + 16); if (q.im.naturalWidth) g.drawImage(q.im, x - b / 2, 505 - b / 2, b, b); g.fillStyle = '#fff'; g.fillText(q.nome, x, 505 + b / 2 + 44, L - 10); });
    g.restore();
  }
  fechar() { this.morto = true; cancelAnimationFrame(this.raf); try { this.video?.pause(); if (this.ogv) this.video?.stop?.(); } catch { /* já fechado */ } this.video?.remove(); this.video = null; }
}
