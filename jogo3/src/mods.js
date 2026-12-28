// Entende os mods do The Choicer Voicer (zip, rar ou 7z).
// Cena com vídeo: dub_video + falas com tempo. Pacote de falas: só áudio e imagem.
import { Reader, ZipReader, ZipWriter, BlobReader, BlobWriter, TextWriter, configure } from '../vendor/zip.min.js';
import { packs } from './banco.js';
import { baixar, pedaco } from './gamebanana.js';
import { decodificar } from './audio.js';
import { ehRar5, abrirRar } from './rar.js';

configure({ useWebWorkers: false });
const AUDIO = /\.(wav|mp3|ogg|m4a|flac)$/i, IMG = /\.(png|jpe?g|webp|gif|bmp)$/i, VIDEO = /\.(mp4|webm|ogv)$/i;
const MIME = { mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' };
const PARTE = 12; // falas por parte nos pacotes sem vídeo
const ext = (n) => n.split('.').pop().toLowerCase();
const stem = (n) => n.replace(/\.[^.]+$/, '');
const base = (p) => p.split('/').pop();
const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;

async function comoZip(blob, avisar) {
  const sig = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  if (sig[0] === 0x50 && sig[1] === 0x4b) return blob;
  if (ehRar5(sig)) return abrirRar(blob, avisar);
  // O que sobra (.7z e .rar antigo) passa inteiro pela memória, e ali não cabe um arquivo gigante.
  if (blob.size > 9e8) throw new Error('Esse arquivo é grande demais pra abrir no navegador nesse formato');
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
  const zr = new ZipReader(blob instanceof Reader ? blob : new BlobReader(blob));
  const dirs = new Map();
  for (const e of await zr.getEntries()) {
    if (e.directory || /(^|\/)(__MACOSX|\._)/.test(e.filename)) continue;
    const path = e.filename.replace(/\\/g, '/'), i = path.lastIndexOf('/');
    const d = path.slice(0, Math.max(0, i));
    if (!dirs.has(d)) dirs.set(d, new Map());
    dirs.get(d).set(path.slice(i + 1).toLowerCase(), { e, zip: blob, name: path.slice(i + 1) });
  }
  return dirs;
}
// Lê um zip que ainda está no site, só os pedacinhos que interessam.
class Remoto extends Reader {
  constructor(file, signal) { super(file); this.file = file; this.size = file.size; this.signal = signal; this.blocos = new Map(); this.vivos = 0; this.fila = []; }
  async bloco(n) {
    const T = 16384; if (this.blocos.has(n)) return this.blocos.get(n);
    const p = (async () => { if (this.vivos >= 16) await new Promise((r) => this.fila.push(r)); this.vivos++; try { return await pedaco(this.file, n * T, Math.min(this.size, (n + 1) * T), this.signal); } finally { this.vivos--; this.fila.shift()?.(); } })();
    this.blocos.set(n, p); return p;
  }
  async readUint8Array(at, len) {
    const T = 16384; len = Math.min(len, this.size - at); const out = new Uint8Array(len), a = Math.floor(at / T), b = Math.floor((at + len - 1) / T);
    const ps = await Promise.all(Array.from({ length: b - a + 1 }, (_, i) => this.bloco(a + i)));
    ps.forEach((p, i) => { const ini = (a + i) * T - at; out.set(p.subarray(Math.max(0, -ini), len - ini), Math.max(0, ini)); }); return out;
  }
}
const elencoDe = (ls) => { const n = new Map(); for (const l of ls) n.set(l.char, (n.get(l.char) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 24); };
const chaveGb = (mod, file) => ({ key: 'gb:' + file.id, title: mod.title, thumb: mod.thumb, author: mod.author, url: mod.url, gb: { mod: { id: mod.id, title: mod.title, author: mod.author, url: mod.url, thumb: mod.thumb }, file } });
/** Um .rar não dá pra espiar de longe. Entra na sala assim mesmo, e a cena se revela quando baixar. */
export const semEspiar = (mod, file) => file.seguro && /\.(rar|7z)$/i.test(file.name) ? { ...chaveGb(mod, file), size: file.size, previa: true, cega: true, scenes: [{ id: '', title: mod.title, tipo: 'video', falas: 0, papeis: 0, thumb: '' }] } : null;
const espiados = new Map();
/** Diz as cenas, vozes e falas de um mod sem baixar. Só dá em .zip, e pacotes gigantes ficam de fora. */
export function espiar(mod, file) {
  if (!/\.zip$/i.test(file.name) || !file.seguro) return Promise.reject(new Error('Só depois de baixar'));
  if (!espiados.has(file.id)) {
    const ctl = new AbortController(), limite = setTimeout(() => ctl.abort(), 25000);
    const p = (async () => {
      const dirs = await abrir(new Remoto(file, ctl.signal)); let textos = 0; for (const f of dirs.values()) for (const k of f.keys()) if (/\.(ini|txt)$/.test(k)) textos++;
      if (textos > 260) throw new Error('Pacote grande demais pra espiar');
      const out = []; for (const [dir, files] of [...dirs].sort((a, b) => byName(a[0], b[0]))) out.push(...await lerPasta(dir, files));
      if (!out.length) throw new Error('Esse arquivo não tem nenhuma cena ou fala que o jogo entenda');
      return { ...chaveGb(mod, file), size: file.size, previa: true, scenes: out.map((s) => ({ id: s.id, title: s.title, tipo: s.tipo, falas: s.lines.length, papeis: new Set(s.lines.map((l) => l.char)).size, elenco: elencoDe(s.lines), thumb: '' })) };
    })().finally(() => clearTimeout(limite));
    espiados.set(file.id, p); p.catch(() => espiados.delete(file.id));
  }
  return espiados.get(file.id);
}
const texto = (f) => f.e.getData(new TextWriter());
const dados = async (f) => {
  const { e, zip } = f, tipo = MIME[ext(f.name)] || 'application/octet-stream';
  // Guardado sem compressão: aponta direto pro pedaço do arquivo, sem copiar o vídeo inteiro.
  if (zip instanceof Blob && e.compressionMethod === 0 && !e.encrypted) { const c = new DataView(await zip.slice(e.offset, e.offset + 30).arrayBuffer()); if (c.getUint32(0, true) === 0x04034b50) { const a = e.offset + 30 + c.getUint16(26, true) + c.getUint16(28, true); return zip.slice(a, a + e.uncompressedSize, tipo); } }
  return e.getData(new BlobWriter(tipo));
};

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

export async function importar(blob, { key, title, thumb = '', author = '', url = '', gb = null }, avisar) {
  const zip = await comoZip(blob, avisar), scenes = await lerTudo(zip);
  if (!scenes.length) throw new Error('Esse arquivo não tem nenhuma cena ou fala que o jogo entenda');
  const meta = { key, title, thumb, author, url, gb, size: zip.size, addedAt: Date.now(), scenes: [] };
  for (const s of scenes) {
    const im = s.lines.find((l) => l.img)?.img || s.icone;
    meta.scenes.push({ id: s.id, title: s.title, tipo: s.tipo, falas: s.lines.length, papeis: new Set(s.lines.map((l) => l.char)).size, elenco: elencoDe(s.lines), thumb: im && meta.scenes.length < 60 ? await miniatura(im) : '' });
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
// Downloads seguem em segundo plano, um por arquivo; quem pedir o mesmo só acompanha.
const andando = new Map();
export const downloads = new EventTarget();
Object.defineProperty(downloads, 'lista', { get: () => [...andando.values()] }); // com Object.assign a lista congelava vazia
const contarPraTela = () => downloads.dispatchEvent(new Event('mudou'));
/** `avulso`: baixado da biblioteca, então dá pra cancelar e ganha o aviso de pronto. */
export function baixarMod(mod, file, onProgress = () => {}, { avulso } = {}) {
  let a = andando.get(file.id);
  if (!a) {
    a = { id: file.id, key: 'gb:' + file.id, nome: mod.title, ouvintes: new Set(), v: 0, ctl: new AbortController(), avulso: !!avulso }; andando.set(file.id, a); a.cancelar = () => a.ctl.abort(); const controle = {}; a.trocar = () => controle.trocar?.();
    a.p = baixarAgora(mod, file, (v) => { a.v = v; a.ouvintes.forEach((f) => f(v)); contarPraTela(); }, a.ctl.signal, controle).finally(() => { andando.delete(file.id); contarPraTela(); });
    a.p.then((m) => { if (a.avulso) downloads.dispatchEvent(new CustomEvent('pronto', { detail: m })); }, () => {});
  } else if (!avulso) a.avulso = false;
  a.ouvintes.add(onProgress); onProgress(a.v); contarPraTela(); return a.p;
}
async function baixarAgora(mod, file, onProgress, signal, controle) {
  const info = chaveGb(mod, file), ja = await packs.get(info.key); if (ja) return ja;
  // Abrir um .rar de episódio inteiro também leva um tempo: fica com o fim da barra.
  const parte = /\.zip$/i.test(file.name) ? 1 : .9, blob = await baixar(file, (v) => onProgress(v * parte), signal, controle); onProgress(parte);
  return importar(blob, info, (v) => onProgress(parte + (1 - parte) * v));
}

export async function carregarCena(key, sceneId) {
  const zip = await packs.file(key);
  if (!zip) throw new Error('Mod não está baixado');
  if (!sceneId) sceneId = (await packs.get(key))?.scenes[0]?.id || ''; // entrou na sala sem ser espiada: vale a primeira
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
