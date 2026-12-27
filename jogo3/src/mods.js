// Entende os mods do The Choicer Voicer (zip, rar ou 7z).
// Cena com vídeo: dub_video + falas com tempo. Pacote de falas: só áudio e imagem.
import { ZipReader, ZipWriter, BlobReader, BlobWriter, TextWriter, configure } from '../vendor/zip.min.js';
import { packs } from './banco.js';
import { baixar } from './gamebanana.js';
import { decodificar } from './audio.js';

configure({ useWebWorkers: false });
const AUDIO = /\.(wav|mp3|ogg|m4a|flac)$/i, IMG = /\.(png|jpe?g|webp|gif|bmp)$/i, VIDEO = /\.(mp4|webm|ogv)$/i;
const MIME = { mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' };
const PARTE = 12; // falas por parte nos pacotes sem vídeo
const ext = (n) => n.split('.').pop().toLowerCase();
const stem = (n) => n.replace(/\.[^.]+$/, '');
const base = (p) => p.split('/').pop();
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

async function comoZip(blob) {
  const sig = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
  if (sig[0] === 0x50 && sig[1] === 0x4b) return blob;
  const { Archive } = await import('../vendor/libarchive/libarchive.js');
  Archive.init({ workerUrl: new URL('../vendor/libarchive/worker-bundle.js', import.meta.url).href });
  const ar = await Archive.open(new File([blob], 'mod'));
  try {
    await ar.extractFiles();
    const zw = new ZipWriter(new BlobWriter('application/zip'), { level: 0 });
    for (const { file, path } of await ar.getFilesArray()) await zw.add(path + file.name, new BlobReader(file));
    return await zw.close();
  } finally { ar.close?.(); }
}

function lerIni(txt) {
  const o = {};
  for (const m of txt.matchAll(/^\s*(\w+)\s*=\s*("(?:[^"\\]|\\[\s\S])*"|\[[\s\S]*?\]|.*)$/gm)) {
    const v = m[2].trim();
    if (v.startsWith('[')) o[m[1]] = v.includes('"') ? [...v.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => limpar(x[1])) : (v.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    else o[m[1]] = limpar(v.replace(/^"([\s\S]*)"$/, '$1'));
  }
  return o;
}
const limpar = (s) => s.replace(/\\n/g, ' ').replace(/\\(.)/g, '$1').trim();
const aspas = (s) => s.replace(/^[“"]([\s\S]*)[”"]$/, '$1').trim();
const personagemDoNome = (n) => stem(n).replace(/^\d+[_\-. ]*/, '').replace(/[_ ]?\d+-\d+$/, '').replace(/[_ ]*\d+$/, '').replace(/_/g, ' ').trim();

async function abrir(blob) {
  const zr = new ZipReader(new BlobReader(blob));
  const dirs = new Map();
  for (const e of await zr.getEntries()) {
    if (e.directory || /(^|\/)(__MACOSX|\._)/.test(e.filename)) continue;
    const path = e.filename.replace(/\\/g, '/'), i = path.lastIndexOf('/');
    const d = path.slice(0, Math.max(0, i));
    if (!dirs.has(d)) dirs.set(d, new Map());
    dirs.get(d).set(path.slice(i + 1).toLowerCase(), { e, name: path.slice(i + 1) });
  }
  return dirs;
}
const texto = (f) => f.e.getData(new TextWriter());
const dados = (f) => f.e.getData(new BlobWriter(MIME[ext(f.name)] || 'application/octet-stream'));

function achar(files, nome, re) {
  if (!nome) return;
  const n = base(nome).toLowerCase();
  if (files.has(n) && re.test(n)) return files.get(n);
  for (const [k, f] of files) if (re.test(k) && stem(k) === n) return f;
}

async function lerPasta(dir, files) {
  const audios = [...files.values()].filter((f) => AUDIO.test(f.name) && !f.name.startsWith('_') && !/^(vocals|instrumental)\./i.test(f.name)).sort((a, b) => byName(a.name, b.name));
  if (!audios.length) return [];
  const infoF = files.get('_pack_info.ini') || files.get('_pack_info.txt');
  const info = infoF ? lerIni(await texto(infoF)) : {};
  // mp4 e webm tocam nativos no navegador; ogv fica de reserva
  const videos = ['mp4', 'webm', 'ogv'].map((x) => files.get('dub_video.' + x)).filter(Boolean);
  const filler = achar(files, '_pack_filler_image', IMG), icone = achar(files, info.icon, IMG) || achar(files, '_icon', IMG);
  const lines = await Promise.all(audios.map(async (f) => {
    const s = stem(f.name).toLowerCase(), mf = files.get(s + '.ini') || files.get(s + '.txt');
    const raw = mf ? await texto(mf) : '', ini = /^\s*\w+\s*=/m.test(raw) ? lerIni(raw) : { caption: raw.trim() };
    return {
      f, caption: aspas(String(ini.caption || '')), times: (ini.dub_timestamps || []).filter(Number.isFinite),
      char: (ini.dub_characters || []).filter(Boolean).join(' + '), img: achar(files, ini.image, IMG) || achar(files, s, IMG) || filler,
    };
  }));
  const title = info.title || base(dir) || 'Cena';
  const comum = { dir, title, author: (info.authors || []).join?.(', ') || '', icone, backing: achar(files, '_backing_track', AUDIO) };
  const comTempo = lines.filter((l) => l.times.length);
  if (videos.length && comTempo.length) {
    const semNome = new Set(comTempo.filter((l) => !l.char).map((l) => personagemDoNome(l.f.name)));
    for (const l of comTempo) l.char ||= semNome.size <= 8 ? personagemDoNome(l.f.name) || 'Voz' : 'Voz';
    comTempo.sort((a, b) => a.times[0] - b.times[0]);
    return [{ ...comum, id: dir + '#v', tipo: 'video', videos, lines: comTempo }];
  }
  const partes = Math.ceil(lines.length / PARTE);
  return Array.from({ length: partes }, (_, p) => {
    const ls = lines.slice(p * PARTE, (p + 1) * PARTE);
    // Sem personagem definido, cada fala vira um papel que alguém pode pegar.
    for (const l of ls) { l.char ||= personagemDoNome(l.f.name) || stem(l.f.name); l.caption ||= personagemDoNome(l.f.name); }
    return { ...comum, backing: null, id: `${dir}#${p}`, tipo: 'falas', videos: [], lines: ls, title: partes > 1 ? `${title}, parte ${p + 1}` : title };
  });
}
async function lerTudo(zip) {
  const out = [];
  for (const [dir, files] of [...await abrir(zip)].sort((a, b) => byName(a[0], b[0]))) out.push(...await lerPasta(dir, files));
  return out;
}

async function miniatura(f) {
  try {
    const bmp = await createImageBitmap(await dados(f)), w = 320, c = document.createElement('canvas');
    c.width = w; c.height = Math.round(w * 9 / 16);
    const k = Math.max(c.width / bmp.width, c.height / bmp.height);
    c.getContext('2d').drawImage(bmp, (c.width - bmp.width * k) / 2, (c.height - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    return c.toDataURL('image/jpeg', .75);
  } catch { return ''; }
}

export async function importar(blob, { key, title, thumb = '', author = '', url = '', gb = null }) {
  const zip = await comoZip(blob), scenes = await lerTudo(zip);
  if (!scenes.length) throw new Error('Esse arquivo não tem nenhuma cena ou fala que o jogo entenda');
  const meta = { key, title, thumb, author, url, gb, size: zip.size, addedAt: Date.now(), scenes: [] };
  for (const s of scenes) {
    const im = s.lines.find((l) => l.img)?.img || s.icone;
    meta.scenes.push({ id: s.id, title: s.title, tipo: s.tipo, falas: s.lines.length, papeis: new Set(s.lines.map((l) => l.char)).size, thumb: im && meta.scenes.length < 60 ? await miniatura(im) : '' });
  }
  meta.thumb ||= meta.scenes.find((s) => s.thumb)?.thumb || '';
  meta.author ||= scenes[0].author;
  await packs.save(meta, zip);
  navigator.storage?.persist?.();
  return meta;
}
export async function importarArquivo(file) {
  const head = await crypto.subtle.digest('SHA-1', await file.slice(0, 1 << 20).arrayBuffer());
  const hash = [...new Uint8Array(head)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
  return importar(file, { key: `local:${hash}-${file.size}`, title: stem(file.name).replace(/_/g, ' ') });
}
// Se a mesma cena já está baixando (fila adiantada), só acompanha em vez de baixar de novo.
const andando = new Map();
export function baixarMod(mod, file, onProgress = () => {}, signal) {
  let a = andando.get(file.id);
  if (!a) {
    a = { ouvintes: new Set(), v: 0, ctl: new AbortController() }; andando.set(file.id, a);
    a.p = baixarAgora(mod, file, (v) => { a.v = v; a.ouvintes.forEach((f) => f(v)); }, a.ctl.signal).finally(() => andando.delete(file.id));
    a.p.catch(() => {});
  }
  a.ouvintes.add(onProgress); onProgress(a.v);
  if (!signal) { a.fixo = true; return a.p; }
  return new Promise((ok, no) => {
    signal.addEventListener('abort', () => { a.ouvintes.delete(onProgress); if (!a.ouvintes.size && !a.fixo) a.ctl.abort(); no(new DOMException('Cancelado', 'AbortError')); });
    a.p.then(ok, no);
  });
}
async function baixarAgora(mod, file, onProgress, signal) {
  const key = 'gb:' + file.id, ja = await packs.get(key);
  if (ja) return ja;
  const blob = await baixar(file, onProgress, signal);
  onProgress(1);
  return importar(blob, { key, title: mod.title, thumb: mod.thumb, author: mod.author, url: mod.url, gb: { mod: { id: mod.id, title: mod.title, author: mod.author, url: mod.url, thumb: mod.thumb }, file } });
}

export async function carregarCena(key, sceneId) {
  const zip = await packs.file(key);
  if (!zip) throw new Error('Mod não está baixado');
  const dir = sceneId.slice(0, sceneId.lastIndexOf('#'));
  const files = (await abrir(zip)).get(dir);
  const s = files && (await lerPasta(dir, files)).find((x) => x.id === sceneId);
  if (!s) throw new Error('Cena não encontrada no mod');
  const urls = new Map();
  const url = async (f) => { if (!f) return ''; if (!urls.has(f)) urls.set(f, dados(f).then((b) => URL.createObjectURL(b))); return urls.get(f); };
  const lines = (await Promise.all(s.lines.map(async (l) => {
    try { return { char: l.char, caption: l.caption, times: l.times, image: await url(l.img), buffer: await decodificar(await (await dados(l.f)).arrayBuffer()) }; } catch { return null; }
  }))).filter(Boolean);
  if (!lines.length) throw new Error('Nenhum áudio desse mod abriu neste navegador');
  if (s.tipo === 'falas') { let t = .8; for (const l of lines) { l.times = [t]; t += l.buffer.duration + .7; } }
  lines.forEach((l, i) => { l.i = i; l.dur = l.buffer.duration; });
  const icone = await url(s.icone);
  const chars = [...new Set(lines.map((l) => l.char))].map((name) => ({ name, image: lines.find((l) => l.char === name && l.image)?.image || icone, falas: lines.filter((l) => l.char === name).length }));
  const backing = s.backing ? await decodificar(await (await dados(s.backing)).arrayBuffer()).catch(() => null) : null;
  return {
    id: s.id, title: s.title, tipo: s.tipo, lines, chars, backing,
    videos: await Promise.all(s.videos.map(async (f) => ({ ext: ext(f.name), url: await url(f) }))),
    fim: Math.max(...lines.flatMap((l) => l.times.map((t) => t + l.dur))) + .8,
    liberar: () => { for (const p of urls.values()) p.then((u) => URL.revokeObjectURL(u)); },
  };
}
