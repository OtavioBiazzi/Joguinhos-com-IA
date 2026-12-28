// Ilha de edição: escolhe o vídeo, corta o trecho e marca as falas. Vira uma cena igual às outras.
import { APARELHO, celular } from '../celular.js';
import { carregador } from '../onda.js';
import { h, btn, aoChegar, toast, put, fmtTime, plural, fmtSize, perguntar } from '../ui.js';
import { ZipWriter, BlobWriter, BlobReader, TextReader } from '../../vendor/zip.min.js';
import { acordar, ctx, picos } from '../audio.js';
import { importar } from '../mods.js';
import { COLECOES, procurar, abrirItem } from '../arquivo.js';
import { sala } from '../sala.js';
import { ir } from '../rotas.js';
import { player } from '../player.js';
import { comNome, criarSala } from './inicio.js';

const MAX = 210, CORES = ['#ff4326', '#f2efe9', '#d8a47f', '#a9a9b2', '#ffb199', '#c9b28f', '#a34a38', '#6d7682'];
const seg = (s) => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.reduce((a, b) => a * 60 + b, 0); };
export function lerLegenda(txt) {
  if (/^Dialogue:/m.test(txt)) return [...txt.matchAll(/^Dialogue:\s*[^,]*,([^,]+),([^,]+),[^,]*,([^,]*),[^,]*,[^,]*,[^,]*,[^,]*,(.*)$/gm)].map((m) => ({ ini: seg(m[1]), fim: seg(m[2]), char: m[3].trim(), caption: m[4].replace(/\{[^}]*\}/g, '').replace(/\\[Nnh]/g, ' ').trim() }));
  return [...txt.replace(/\r/g, '').matchAll(/((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)[^\n]*\n([\s\S]*?)(?=\n\s*\n|$(?![\s\S]))/g)].map((m) => ({ ini: seg(m[1]), fim: seg(m[2]), char: '', caption: m[3].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() })).filter((l) => l.caption);
}
function wav(buf, a = 0, b = buf.duration) {
  const sr = buf.sampleRate, i0 = Math.max(0, a * sr | 0), n = Math.max(1, Math.min(buf.length, b * sr | 0) - i0), nc = buf.numberOfChannels, d = new DataView(new ArrayBuffer(44 + n * nc * 2)), t = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt()));
  t(0, 'RIFF'); d.setUint32(4, 36 + n * nc * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, nc, true); d.setUint32(24, sr, true); d.setUint32(28, sr * nc * 2, true); d.setUint16(32, nc * 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, n * nc * 2, true);
  const cs = Array.from({ length: nc }, (_, c) => buf.getChannelData(c)); let o = 44; for (let i = 0; i < n; i++) for (const c of cs) { d.setInt16(o, Math.max(-1, Math.min(1, c[i0 + i])) * 32767, true); o += 2; }
  return new Blob([d.buffer], { type: 'audio/wav' });
}
const ate = (el, ev, ms = 15000) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('O vídeo demorou demais pra responder')), ms); el.addEventListener(ev, () => { clearTimeout(t); ok(); }, { once: true }); });

export function criar() {
  const tela = h('main.criar'); let morto = false, limpar = () => {}, vez = 0;
  const trocar = (...k) => { limpar(); limpar = () => {}; vez++; put(tela, ...k); scrollTo(0, 0); };
  const solta = (ok) => (el) => { el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('solta'); }); el.addEventListener('dragleave', () => el.classList.remove('solta')); el.addEventListener('drop', (e) => { e.preventDefault(); el.classList.remove('solta'); ok(e.dataTransfer.files); }); return el; };

  function fonte() {
    const arq = h('input', { type: 'file', accept: 'video/*,.mkv', hidden: true, onchange: () => meu(arq.files) }), grade = h('div.grade'), pe = h('div.pe'), busca = h('input', { type: 'search', placeholder: 'Popeye, Drácula, Chaplin…', 'aria-label': 'Buscar no Internet Archive' });
    const meu = (fs) => { const f = [...fs].find((x) => /^video\//.test(x.type) || /\.(mkv|mp4|webm|mov)$/i.test(x.name)); if (f) corte({ titulo: f.name.replace(/\.[^.]+$/, '').replace(/_/g, ' '), blob: f }); else toast('Isso não é um vídeo', 'erro'); };
    let prat = COLECOES[0][0], pag = 1, n = 0; const chips = h('div.chips');
    const novo = () => { put(chips, COLECOES.map(([k, nome]) => h('button', { 'aria-pressed': String(!busca.value && k === prat), onclick: () => { prat = k; busca.value = ''; novo(); } }, nome))); pag = 1; put(grade); mais(); };
    async function mais() {
      const m = ++n; put(pe, h('p', 'Procurando…'));
      try { const r = await procurar({ prateleira: prat, busca: busca.value, pagina: pag }); if (m !== n) return; r.itens.forEach((d, i) => grade.append(h('button.carta', { onclick: async () => { const carga = carregador({ nome: d.title}), txt = h('p', 'Procurando o vídeo…'); trocar(h('section.trazendo', carga, h('div', h('h1', d.title), txt), btn('Cancelar', { onclick: fonte }))); carga.prog(0); const m = vez, t0 = Date.now();
        try { const blob = await abrirItem(d.id, (v, t) => { if (m === vez) { carga.prog(Math.min(.99, v)); const f = (Date.now() - t0) / 1000 * (1 - v) / v; txt.textContent = `${fmtSize(t)}.` + (Date.now() - t0 > 4000 ? f > 90 ? ` Faltam uns ${Math.round(f / 60)} minutos, o Internet Archive é devagar mesmo.` : ` Faltam uns ${Math.ceil(f)} segundos.` : ''); } }); if (m === vez && !morto) corte({ blob, titulo: d.title, credito: 'https://archive.org/details/' + d.id }); } catch (e) { if (m === vez) { toast(e.message, 'erro'); fonte(); } } } }, h('div.capa', h('img', { src: d.thumb, alt: '', loading: 'lazy' })), h('div.frente', h('strong', d.title), h('span', String(d.year)))))); pag++; put(pe, r.itens.length ? !r.fim && aoChegar(btn('Carregar mais', { ic: 'plus', onclick: mais }), mais) : h('p', 'Nada com esse nome no Internet Archive.')); }
      catch (e) { if (m === n) put(pe, h('p', e.message), btn('Tentar de novo', { onclick: mais })); }
    }
    trocar(h('div.titulo', h('h1', 'Criar minha cena'), h('p', 'Escolha um vídeo, corte até 3 minutos e meio e marque quem fala. Depois é só dublar com a galera.')),
      solta(meu)(h('button.gaveta', { onclick: () => arq.click() }, h('strong', 'Vídeo do meu ' + APARELHO), h('span', celular ? 'Toque pra escolher' : 'Clique ou arraste pra cá'), arq)),
      h('div.bib-topo', h('h2', 'Internet Archive'), h('form.busca', { onsubmit: (e) => { e.preventDefault(); novo(); } }, busca)), h('div.filtros', chips), grade, pe); novo();
  }

  function corte(src) {
    const pl = player(src.blob), v = pl.video; let fonteSom = null;
    let a = 0, b = 0; const faixa = h('div.faixa', h('i')), txt = h('span.osd'), titulo = h('input', { value: src.titulo.slice(0, 80), 'aria-label': 'Título da cena' }), bOk = btn('Cortar e continuar', { ic: 'play', kind: 'prim grande', onclick: () => passar() });
    const ver = () => { const d = v.duration || 1; faixa.firstChild.style.left = a / d * 100 + '%'; faixa.firstChild.style.width = (b - a) / d * 100 + '%'; const t = b - a; txt.textContent = `${fmtTime(a)} ATÉ ${fmtTime(b)}, ${Math.round(t)} SEGUNDOS`; bOk.disabled = !(t >= 1 && t <= MAX + .5); };
    const medir = () => { b = Math.min(v.duration, 60); if (v.duration <= MAX) b = v.duration; ver(); }; if (v.readyState) medir(); else v.addEventListener('loadedmetadata', medir); v.onerror = () => v.src && toast('Esse vídeo não abre no navegador. Tente um .mp4.', 'erro');
    const passo = h('div');
    trocar(h('div.titulo', h('h1', 'Corte o trecho'), btn('Outro vídeo', { ic: 'arrow-left', onclick: fonte })), h('div.ilha', pl, faixa, h('div.acoes', btn('Começa aqui', { onclick: () => { a = v.currentTime; if (b <= a) b = Math.min(v.duration, a + 30); if (b - a > MAX) b = a + MAX; ver(); } }), btn('Termina aqui', { onclick: () => { b = v.currentTime; if (a >= b) a = Math.max(0, b - 30); if (b - a > MAX) a = b - MAX; ver(); } }), txt), h('label', 'Título', titulo), h('div.acoes', bOk), passo));
    const m = vez; limpar = () => pl.fechar();
    async function passar() {
      src.titulo = titulo.value.trim() || 'Minha cena'; src.ini = a; bOk.disabled = true; v.pause();
      const inteiro = /\.(mp4|webm)$/i.test(src.blob.name || '') && a < .05 && b > v.duration - .05 && src.blob.size < 6e7;
      if (inteiro) return falas(src, src.blob, src.blob.name.split('.').pop().toLowerCase());
      // Regrava só o trecho, em tempo real: o arquivo fica leve pra mandar pros amigos.
      const carga = carregador({ nome: src.titulo}); put(passo, h('div.passando', carga, h('p', 'Copiando o trecho em tempo real. Deixe esta aba aberta.')));
      try {
        await acordar(); const c = h('canvas', { width: 1280, height: 720 }), g = c.getContext('2d'), dest = ctx().createMediaStreamDestination(); v.volume = 1; pl.classList.add('travado');
        const s = fonteSom ??= ctx().createMediaElementSource(v); s.connect(dest); v.currentTime = a; await ate(v, 'seeked', 30000);
        const mime = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x)), r = new MediaRecorder(new MediaStream([...c.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]), { mimeType: mime, videoBitsPerSecond: 3e6, audioBitsPerSecond: 160000 }), ps = [];
        r.ondataavailable = (e) => e.data.size && ps.push(e.data); await v.play(); r.start(1000);
        await new Promise((ok) => { const q = () => { if (m !== vez || morto) return ok(); const k = Math.min(1280 / v.videoWidth, 720 / v.videoHeight), w = v.videoWidth * k, hh = v.videoHeight * k; g.fillRect(0, 0, 1280, 720); g.drawImage(v, (1280 - w) / 2, (720 - hh) / 2, w, hh); carga.prog(Math.min(.99, (v.currentTime - a) / (b - a))); if (v.currentTime >= b || v.ended) ok(); else requestAnimationFrame(q); }; q(); });
        await new Promise((ok) => { r.onstop = ok; r.stop(); }); s.disconnect(); if (m !== vez || morto) return;
        falas(src, new Blob(ps, { type: mime.split(';')[0] }), mime.includes('mp4') ? 'mp4' : 'webm');
      } catch (e) { put(passo); pl.classList.remove('travado'); bOk.disabled = false; toast(e.message, 'erro'); }
    }
  }

  async function falas(src, clip, ext) {
    let buf; try { await acordar(); buf = await ctx().decodeAudioData(await clip.arrayBuffer()); } catch { return toast('Não achei som nesse vídeo', 'erro'); }
    if (morto) return; const url = URL.createObjectURL(clip), v = h('video', { src: url, playsInline: true, preload: 'auto' }), dur = buf.duration; let ls = [], chars = ['Personagem 1'], atual = 0, marcando = null, fundo = 'cortar', raf;
    const PX = Math.max(46, 900 / dur), regua = h('canvas', { width: Math.min(16000, dur * PX | 0), height: 90 }), pista = h('div.pista', { style: { width: dur * PX + 'px' } }, regua), agulha = h('b'), rola = h('div.linha-tempo', pista), lista = h('div.falas-lista'), elenco = h('div.elenco-chips'), tempo = h('span.osd'), bSalvar = btn('Salvar cena', { ic: 'check', kind: 'prim grande', onclick: () => salvar() });
    const ps = picos(buf.getChannelData(0), regua.width / 4 | 0), mx = Math.max(.02, ...ps), g = regua.getContext('2d'); g.fillStyle = '#6a6c7d'; ps.forEach((p, i) => { const k = Math.max(2, p / mx * 84); g.fillRect(i * 4, 45 - k / 2, 2.6, k); });
    const cor = (c) => CORES[Math.max(0, chars.indexOf(c)) % CORES.length];
    pista.onpointerdown = (e) => { if (e.target === regua) v.currentTime = e.offsetX / PX; };
    function blocos() {
      pista.querySelectorAll('.bloco-fala').forEach((x) => x.remove());
      for (const l of ls) {
        const el = h('div.bloco-fala', { style: { '--c': cor(l.char) } }, h('i'), h('span', l.caption || l.char), h('i')), por = () => { el.style.left = l.ini * PX + 'px'; el.style.width = Math.max(6, (l.fim - l.ini) * PX) + 'px'; }; por();
        el.onpointerdown = (e) => { e.stopPropagation(); const lado = e.target === el.firstChild ? 'ini' : e.target === el.lastChild ? 'fim' : 'todo', x0 = e.clientX, a = l.ini, b = l.fim; el.setPointerCapture(e.pointerId); el.onpointermove = (m) => { const d = (m.clientX - x0) / PX; if (lado !== 'fim') l.ini = Math.max(0, Math.min(lado === 'ini' ? b - .15 : dur - (b - a), a + d)); if (lado === 'fim') l.fim = Math.min(dur, Math.max(a + .15, b + d)); if (lado === 'todo') l.fim = l.ini + b - a; por(); }; el.onpointerup = () => { el.onpointermove = null; ouvir(l); }; };
        pista.append(el);
      }
      pista.append(agulha);
    }
    let paraEm = null; const ouvir = (l) => { v.currentTime = l.ini; paraEm = l.fim; v.play(); };
    function desenhar() {
      ls.sort((a, b) => a.ini - b.ini); blocos(); bSalvar.disabled = !ls.length;
      put(elenco, chars.map((c, i) => h('label', { style: { '--c': cor(c) }, class: i === atual ? 'on' : '' }, h('kbd', i + 1), h('input', { value: c, maxlength: 24, 'aria-label': 'Nome do personagem ' + (i + 1), onfocus: () => { atual = i; elenco.querySelectorAll('label').forEach((x, k) => x.classList.toggle('on', k === i)); }, onchange: (e) => { const n = e.target.value.trim(); if (!n || chars.includes(n)) return desenhar(); ls.forEach((l) => { if (l.char === c) l.char = n; }); chars[i] = n; desenhar(); } }))), chars.length < 8 && btn('Personagem', { ic: 'plus', kind: 'mini', onclick: () => { let n = chars.length + 1; while (chars.includes('Personagem ' + n)) n++; chars.push('Personagem ' + n); atual = chars.length - 1; desenhar(); } }));
      put(lista, ls.length ? ls.map((l) => h('div', btn(fmtTime(l.ini), { ic: 'play', kind: 'mini', onclick: () => ouvir(l) }), h('select', { 'aria-label': 'Personagem', onchange: (e) => { l.char = e.target.value; blocos(); } }, chars.map((c) => h('option', { selected: c === l.char }, c))), h('input', { value: l.caption, placeholder: 'O que ele fala?', 'aria-label': 'Legenda', oninput: (e) => { l.caption = e.target.value; }, onchange: blocos }), btn('', { ic: 'x', kind: 'mini ghost', title: 'Apagar fala', onclick: () => { ls = ls.filter((x) => x !== l); desenhar(); } }))) : h('p.nota', 'Dê play e segure F enquanto alguém fala. Cada vez que você solta, vira uma fala.'));
    }
    const comecar = () => { if (marcando != null) return; if (v.paused) v.play(); paraEm = null; marcando = v.currentTime; bMarca.classList.add('on'); };
    const soltar = () => { if (marcando == null) return; const a = Math.max(0, marcando - .12), b = Math.min(dur, v.currentTime); marcando = null; bMarca.classList.remove('on'); if (b - a > .25) { ls.push({ ini: a, fim: b, char: chars[atual], caption: '' }); desenhar(); } };
    const bMarca = h('button.rec', { type: 'button', onpointerdown: comecar, onpointerup: soltar, onpointerleave: soltar }, h('span.bola'), 'Segure enquanto falam', h('kbd', 'F'));
    const tecla = (e) => { if (e.target.matches('input:not([type=radio]),select,textarea')) return; const k = e.key.toLowerCase(); if (k === 'f') { e.preventDefault(); if (e.type === 'keyup') soltar(); else if (!e.repeat) comecar(); } else if (e.type === 'keydown' && k === ' ') { e.preventDefault(); paraEm = null; v.paused ? v.play() : v.pause(); } else if (e.type === 'keydown' && /^[1-8]$/.test(k) && chars[k - 1]) { atual = k - 1; desenhar(); } };
    const leg = h('input', { type: 'file', accept: '.srt,.vtt,.ass', hidden: true, onchange: async () => { const x = lerLegenda(await leg.files[0].text()).map((l) => ({ ...l, ini: l.ini - src.ini, fim: l.fim - src.ini })).filter((l) => l.fim > .2 && l.ini < dur - .2).map((l) => ({ ...l, ini: Math.max(0, l.ini), fim: Math.min(dur, l.fim) })); if (!x.length) return toast('Nenhuma fala dessa legenda cai nesse trecho', 'erro'); for (const l of x) { if (l.char && !chars.includes(l.char) && chars.length < 8) chars.push(l.char); if (!chars.includes(l.char)) l.char = chars[0]; } if (!x.some((l) => l.char === 'Personagem 1') && chars[0] === 'Personagem 1' && !ls.length) chars.shift(); ls.push(...x); desenhar(); toast(plural(x.length, 'fala importada', 'falas importadas')); } });
    trocar(h('div.titulo', h('h1', 'Marque as falas'), btn('Refazer o corte', { ic: 'arrow-left', onclick: async () => { if (!ls.length || await perguntar('Voltar pro corte?', 'As falas que você marcou se perdem.', 'Voltar', 'Ficar aqui')) corte(src); } })),
      h('div.edicao', h('div', h('div.moldura', v), h('div.acoes', btn('Play', { ic: 'play', key: 'Espaço', onclick: () => { paraEm = null; v.paused ? v.play() : v.pause(); } }), bMarca, tempo)), h('div', h('h2', 'Quem está falando'), elenco, lista)), rola,
      h('div.acoes', btn('Importar legenda', { ic: 'upload', title: 'Arquivo .srt, .vtt ou .ass', onclick: () => leg.click() }), leg, h('fieldset.opc', h('legend', 'Som de fundo'), [['cortar', 'Calar só nas falas'], ['karaoke', 'Tentar tirar a voz (estéreo)'], ['nada', 'Sem fundo']].map(([k, n]) => h('label', h('input', { type: 'radio', name: 'fundo', checked: k === fundo, onchange: () => { fundo = k; } }), n))), bSalvar));
    const passo = () => { if (morto || !v.isConnected) return; const t = v.currentTime; agulha.style.left = t * PX + 'px'; tempo.textContent = `${fmtTime(t)} / ${fmtTime(dur)}`; if (paraEm != null && t >= paraEm) { v.pause(); paraEm = null; } if (!v.paused) { const x = t * PX - rola.clientWidth / 2; rola.scrollLeft = x; } raf = requestAnimationFrame(passo); };
    addEventListener('keydown', tecla); addEventListener('keyup', tecla); limpar = () => { cancelAnimationFrame(raf); removeEventListener('keydown', tecla); removeEventListener('keyup', tecla); v.pause(); URL.revokeObjectURL(url); };
    desenhar(); passo();

    async function salvar() {
      bSalvar.disabled = true; v.pause(); toast('Montando a cena…');
      try {
        const zw = new ZipWriter(new BlobWriter('application/zip'), { level: 0 }), P = src.titulo.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '/', q = (s) => '"' + String(s).replace(/["\\]/g, '\\$&') + '"', c = h('canvas', { width: 480, height: 360 }), cg = c.getContext('2d');
        await zw.add(P + 'dub_video.' + ext, new BlobReader(clip)); await zw.add(P + '_pack_info.ini', new TextReader(`[data]\n\ntitle=${q(src.titulo)}\n`));
        for (const [i, l] of ls.entries()) {
          const n = P + String(i + 1).padStart(3, '0') + '_' + l.char.replace(/[^\p{L}\p{N} ]+/gu, '').trim(); await zw.add(n + '.wav', new BlobReader(wav(buf, l.ini, l.fim)));
          await zw.add(n + '.ini', new TextReader(`[data]\n\ncaption=${q(l.caption)}\ndub_timestamps=[${l.ini.toFixed(3)}]\ndub_characters=[${q(l.char)}]\n`));
          const p = ate(v, 'seeked', 5000).catch(() => {}); v.currentTime = l.ini + (l.fim - l.ini) * .4; await p; const k = Math.max(480 / v.videoWidth, 360 / v.videoHeight); cg.drawImage(v, (480 - v.videoWidth * k) / 2, (360 - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k); await zw.add(n + '.jpg', new BlobReader(await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .85))));
        }
        if (fundo !== 'nada') {
          const nc = buf.numberOfChannels, out = ctx().createBuffer(nc, buf.length, buf.sampleRate), sr = buf.sampleRate, L = buf.getChannelData(0), R = buf.getChannelData(nc - 1), fade = .03 * sr; for (let k = 0; k < nc; k++) out.copyToChannel(buf.getChannelData(k), k);
          for (const l of ls) { const a = l.ini * sr | 0, b = Math.min(buf.length, l.fim * sr | 0); for (let k = 0; k < nc; k++) { const d = out.getChannelData(k); for (let i = a; i < b; i++) { const w = Math.min(1, (i - a) / fade, (b - i) / fade); d[i] = d[i] * (1 - w) + (fundo === 'karaoke' && nc > 1 ? (L[i] - R[i]) * .8 * w : 0); } } }
          await zw.add(P + '_backing_track.wav', new BlobReader(wav(out)));
        }
        const meta = await importar(await zw.close(), { key: 'local:' + crypto.randomUUID().slice(0, 12), title: src.titulo, url: src.credito || '', author: '' });
        if (morto) return; const s = meta.scenes[0]; trocar(h('section.pronta', h('h1', 'Cena pronta'), h('p', `${src.titulo}: ${plural(s.papeis, 'papel', 'papéis')} e ${plural(s.falas, 'fala', 'falas')}. Ela fica guardada em Cenas, na aba Baixadas.`), h('div.acoes', btn('Dublar em grupo', { ic: 'play', kind: 'prim grande', onclick: () => comNome(async () => { await criarSala(); if (sala.codigo) sala.escolherCena(meta, s); }) }), btn('Dublar sozinho', { kind: 'grande', onclick: () => comNome(() => { sala.solo(); sala.escolherCena(meta, s); ir('sala'); }) }), btn('Criar outra', { kind: 'grande', onclick: fonte }))));
      } catch (e) { console.error(e); bSalvar.disabled = false; toast(e.message, 'erro'); }
    }
  }
  tela.sair = () => { morto = true; limpar(); }; fonte(); return tela;
}
