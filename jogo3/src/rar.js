// Abre .rar (versão 5) aos poucos, sem pôr o arquivo inteiro na memória, e devolve um .zip sem compressão.
// Roda num worker: episódio inteiro passa de 1 GB, e o libarchive para em 2 GB somando o arquivo e o que sai dele.
const MB = 1 << 20, ASSINA = [0x52, 0x61, 0x72, 0x21, 0x1a, 7, 1, 0];
export const ehRar5 = (b) => ASSINA.every((x, i) => b[i] === x);

const CRC = Array.from({ length: 4 }, () => new Int32Array(256));
for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[0][i] = c; }
for (let i = 0; i < 256; i++) for (let k = 1; k < 4; k++) CRC[k][i] = CRC[0][CRC[k - 1][i] & 255] ^ (CRC[k - 1][i] >>> 8);
export function crc32(b, c = 0) {
  const [A, B, C, D] = CRC, n = b.length; let i = 0; c = ~c;
  for (const f = n - 3; i < f; i += 4) { c ^= b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24; c = D[c & 255] ^ C[c >>> 8 & 255] ^ B[c >>> 16 & 255] ^ A[c >>> 24]; }
  for (; i < n; i++) c = A[(c ^ b[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
const ler = async (blob, a, b) => new Uint8Array(await blob.slice(a, b).arrayBuffer());
const erro = (m) => { throw new Error(m); }, ESTRAGADO = 'O .rar veio com defeito';

// ---------- a lista do que tem dentro ----------
async function indice(blob) {
  const itens = []; let pos = 8;
  while (pos < blob.size) {
    let b = await ler(blob, pos, pos + 4096), i = 4;
    const v = () => { let r = 0, m = 1; for (;;) { if (i >= b.length) erro(ESTRAGADO); const c = b[i++]; r += (c & 127) * m; if (c < 128) return r; m *= 128; } };
    const tam = v(), ini = i; if (!tam || tam > 2 * MB) erro(ESTRAGADO); if (ini + tam > b.length) b = await ler(blob, pos, pos + ini + tam);
    const tipo = v(), fl = v(), extra = fl & 1 ? v() : 0, dados = fl & 2 ? v() : 0, de = pos + ini + tam;
    if (tipo === 4) erro('Esse .rar tem senha');
    if (tipo === 5) break;
    if (tipo === 2) {
      const ff = v(), size = v(); v(); if (ff & 2) i += 4; let crc = null; if (ff & 4) { crc = (b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24) >>> 0; i += 4; }
      const m = v(); v(); const n = v(), nome = new TextDecoder().decode(b.subarray(i, i + n)); i = ini + tam - extra;
      while (extra && i < ini + tam) { const t = v(), fim = i + t; if (v() === 1) erro('Esse .rar tem senha'); i = fim; }
      if (fl & 0x18) erro('Esse .rar é só um pedaço de um arquivo maior');
      if (!(ff & 1)) itens.push({ nome, size: ff & 8 ? null : size, crc, de, pack: dados, metodo: m >> 7 & 7, solido: !!(m & 64), ver: m & 63, dic: 131072 * 2 ** (m >> 10 & 15) });
    }
    pos = de + dados;
  }
  return itens;
}

// ---------- descompressão ----------
// Tabela direta de 15 bits: cada posição guarda o símbolo e quantos bits ele gasta.
function tabela(t, lens, de, n) {
  const conta = new Uint16Array(17); for (let i = 0; i < n; i++) conta[lens[de + i]]++; conta[0] = 0;
  const vez = new Uint32Array(17); for (let l = 1, c = 0; l <= 15; l++) { vez[l] = c; c += conta[l] << (15 - l); if (c > 32768) erro(ESTRAGADO); }
  t.fill(0); for (let i = 0; i < n; i++) { const l = lens[de + i]; if (l) { const p = 1 << (15 - l); t.fill(i << 4 | l, vez[l], vez[l] + p); vez[l] += p; } }
}
class Solta {
  constructor(dic) {
    if (dic > 1024 * MB) erro('Esse .rar pede memória demais pra abrir no navegador');
    const n = Math.max(dic, 16 * MB); this.win = new Uint8Array(n); this.mask = n - 1; this.LD = new Uint16Array(32768); this.DD = new Uint16Array(32768); this.LDD = new Uint16Array(32768); this.RD = new Uint16Array(32768); this.BD = new Uint16Array(32768); this.zerar();
  }
  zerar() { this.w = 0; this.old = [0, 0, 0, 0]; this.last = 0; this.tem = false; }
  async abrir(blob, x, sair) {
    if (!x.solido) this.zerar();
    const { win, mask, LD, DD, LDD, RD, BD } = this, fimArq = x.de + x.pack; let buf = new Uint8Array(0), base = x.de, p = 0;
    const ter = async (n) => { if (p + n <= buf.length) return; const a = base + p, r = await ler(blob, a, Math.min(fimArq, a + Math.max(n, 4 * MB))); buf = new Uint8Array(r.length + 16); buf.set(r); buf = buf.subarray(0, r.length); base = a; p = 0; };
    let w = this.w, feito = 0, saiu = 0, old = this.old, last = this.last, filtros = []; // `feito`: bytes gerados; `saiu`: bytes entregues
    const n0 = w, tirar = (de, n) => { const a = (n0 + de) & mask, o = new Uint8Array(n), k = Math.min(n, win.length - a); o.set(win.subarray(a, a + k)); if (k < n) o.set(win.subarray(0, n - k), k); return o; };
    const entregar = (tudo) => {
      while (saiu < feito) {
        const f = filtros[0]; let ate = f ? Math.min(f.de, feito) : feito;
        if (ate > saiu) { ate = Math.min(ate, saiu + 8 * MB); sair(tirar(saiu, ate - saiu)); saiu = ate; continue; }
        if (f.de + f.n > feito) { if (tudo) erro(ESTRAGADO); return; }
        sair(filtrar(f, tirar(f.de, f.n), saiu)); saiu += f.n; filtros.shift();
      }
    };
    for (let ultimo = false; !ultimo;) {
      await ter(16); if (p + 3 > buf.length) erro(ESTRAGADO);
      const fl = buf[p], nb = (fl >> 3 & 3) + 1; if (nb > 3) erro(ESTRAGADO); let tam = 0, soma = 0x5a ^ fl; for (let k = 0; k < nb; k++) { tam |= buf[p + 2 + k] << 8 * k; soma ^= buf[p + 2 + k]; }
      if ((soma & 255) !== buf[p + 1]) erro(ESTRAGADO); p += 2 + nb; await ter(tam); if (p + tam > buf.length) erro(ESTRAGADO); ultimo = !!(fl & 64);
      const inp = new Uint8Array(buf.buffer, buf.byteOffset, buf.length + 16); // folga: a leitura olha um pouco além do fim
      let bp = p * 8; const fim = (p + tam - 1) * 8 + (fl & 7) + 1; p += tam;
      const bits = (n) => { const b = bp >> 3, r = ((inp[b] << 16 | inp[b + 1] << 8 | inp[b + 2]) >> (24 - n - (bp & 7))) & ((1 << n) - 1); bp += n; return r; }; // até 16
      if (fl & 128) {
        const bl = new Uint8Array(20); for (let i = 0; i < 20; i++) { const l = bits(4); if (l < 15) { bl[i] = l; continue; } const z = bits(4); if (!z) bl[i] = 15; else i += z + 1; }
        tabela(BD, bl, 0, 20); const t = new Uint8Array(430 + 160);
        for (let i = 0; i < 430;) { const b = bp >> 3, e = BD[((inp[b] << 16 | inp[b + 1] << 8 | inp[b + 2]) >> (9 - (bp & 7))) & 32767], s = e >> 4; if (!e) erro(ESTRAGADO); bp += e & 15; if (s < 16) { t[i++] = s; continue; } const n = s & 1 ? bits(7) + 11 : bits(3) + 3; if (s < 18) { if (!i) erro(ESTRAGADO); t.fill(t[i - 1], i, i + n); } i += n; }
        tabela(LD, t, 0, 306); tabela(DD, t, 306, 64); tabela(LDD, t, 370, 16); tabela(RD, t, 386, 44); this.tem = true;
      }
      if (!this.tem) erro(ESTRAGADO);
      while (bp < fim) {
        let b = bp >> 3, e = LD[((inp[b] << 16 | inp[b + 1] << 8 | inp[b + 2]) >> (9 - (bp & 7))) & 32767], s = e >> 4; if (!e) erro(ESTRAGADO); bp += e & 15;
        if (s < 256) { win[w] = s; w = w + 1 & mask; feito++; if (feito - saiu >= 8 * MB) entregar(); continue; }
        let len, dist;
        if (s === 256) {
          const num = () => { let r = 0; for (let k = 0, n = bits(2) + 1; k < n; k++) r += bits(8) * 2 ** (8 * k); return r; };
          const de = feito + num(), n = num(), tipo = bits(3); if (n > 4 * MB || tipo > 3 || filtros.length > 8192) erro(ESTRAGADO); if (n) filtros.push({ de, n, tipo, canais: tipo ? 0 : bits(5) + 1 }); else if (!tipo) bits(5); continue;
        }
        if (s === 257) { if (!last) continue; len = last; dist = old[0]; }
        else {
          if (s < 262) { const k = s - 258; dist = old[k]; for (let i = k; i > 0; i--) old[i] = old[i - 1]; old[0] = dist; b = bp >> 3; e = RD[((inp[b] << 16 | inp[b + 1] << 8 | inp[b + 2]) >> (9 - (bp & 7))) & 32767]; if (!e) erro(ESTRAGADO); bp += e & 15; s = e >> 4; } else { s -= 262; dist = 0; }
          if (s < 8) len = 2 + s; else { const l = (s >> 2) - 1; len = 2 + ((4 | s & 3) << l) + bits(l); }
          if (!dist) {
            b = bp >> 3; e = DD[((inp[b] << 16 | inp[b + 1] << 8 | inp[b + 2]) >> (9 - (bp & 7))) & 32767]; if (!e) erro(ESTRAGADO); bp += e & 15; const d = e >> 4;
            if (d < 4) dist = 1 + d; else {
              const q = (d >> 1) - 1; dist = 1 + (2 | d & 1) * 2 ** q;
              if (q < 4) dist += bits(q); else { let r = q - 4, a = 0; if (r > 16) { a = bits(r - 16) * 65536; r = 16; } if (r) a += bits(r); b = bp >> 3; e = LDD[((inp[b] << 16 | inp[b + 1] << 8 | inp[b + 2]) >> (9 - (bp & 7))) & 32767]; if (!e) erro(ESTRAGADO); bp += e & 15; dist += a * 16 + (e >> 4); }
            }
            if (dist > 256) { len++; if (dist > 8192) { len++; if (dist > 262144) len++; } }
            old[3] = old[2]; old[2] = old[1]; old[1] = old[0]; old[0] = dist;
          }
          last = len;
        }
        if (dist > win.length || !dist) erro(ESTRAGADO);
        const o = w - dist & mask; feito += len;
        if (len > 24 && dist >= len && o + len <= mask && w + len <= mask) { win.copyWithin(w, o, o + len); w += len; }
        else for (let a = o, k = 0; k < len; k++) { win[w] = win[a]; w = w + 1 & mask; a = a + 1 & mask; }
        if (feito - saiu >= 8 * MB) entregar();
      }
    }
    entregar(true); this.w = w; this.last = last;
  }
}
// Arrumações que o RAR faz antes de comprimir, desfeitas na saída.
function filtrar({ tipo, canais, n }, d, onde) {
  if (tipo === 0) { const o = new Uint8Array(n); let s = 0; for (let c = 0; c < canais; c++) for (let a = 0, i = c; i < n; i += canais) o[i] = a = a - d[s++] & 255; return o; }
  if (tipo === 3) { for (let i = 0; i + 3 < n; i += 4) if (d[i + 3] === 0xeb) { const v = (d[i] | d[i + 1] << 8 | d[i + 2] << 16) - Math.floor((onde + i) / 4); d[i] = v; d[i + 1] = v >> 8; d[i + 2] = v >> 16; } return d; }
  const T = 0x1000000; for (let i = 0; i + 4 < n;) {
    const c = d[i++]; if (c !== 0xe8 && !(tipo === 2 && c === 0xe9)) continue;
    const o = (i + onde) % T, a = d[i] | d[i + 1] << 8 | d[i + 2] << 16 | d[i + 3] << 24; let v = null; if (a < 0) { if ((a + o | 0) >= 0) v = a + T; } else if (a < T) v = a - o;
    if (v !== null) { d[i] = v; d[i + 1] = v >> 8; d[i + 2] = v >> 16; d[i + 3] = v >> 24; } i += 4;
  }
  return d;
}

// ---------- o .zip que o jogo guarda ----------
function montarZip(l) {
  const partes = [], fim = [], u = (n, k) => Array.from({ length: k }, (_, i) => Math.floor(n / 256 ** i) & 255); let pos = 0, cd = 0;
  for (const { nome, blob, crc } of l) {
    const n = new TextEncoder().encode(nome), meio = [...u(20, 2), ...u(0x800, 2), 0, 0, 0, 0, 0x21, 0, ...u(crc, 4), ...u(blob.size, 4), ...u(blob.size, 4), ...u(n.length, 2), 0, 0];
    partes.push(new Uint8Array([0x50, 0x4b, 3, 4, ...meio]), n, blob); const c = new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, ...meio, ...u(0, 10), ...u(pos, 4)]); fim.push(c, n); cd += c.length + n.length; pos += 30 + n.length + blob.size;
  }
  if (pos + cd > 0xfffffffe || l.length > 65534) erro('Essa cena é grande demais pra abrir no navegador');
  return new Blob([...partes, ...fim, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u(l.length, 2), ...u(l.length, 2), ...u(cd, 4), ...u(pos, 4), 0, 0])], { type: 'application/zip' });
}
export async function rarParaZip(blob, avisar = () => {}) {
  const itens = await indice(blob), out = [], total = itens.reduce((s, x) => s + x.pack, 0) || 1; let lido = 0, solta = null;
  for (const x of itens) {
    if (x.ver) erro('Esse .rar é de um tipo novo que o jogo ainda não abre'); let b, crc = 0, n = 0;
    if (!x.metodo) { b = blob.slice(x.de, x.de + x.pack); n = x.pack; for (let a = 0; a < x.pack; a += 8 * MB) { crc = crc32(await ler(blob, x.de + a, x.de + Math.min(x.pack, a + 8 * MB)), crc); avisar((lido + a) / total); } }
    else {
      const partes = []; if (!solta || solta.win.length < x.dic) solta = new Solta(x.dic);
      await solta.abrir(blob, x, (d) => { crc = crc32(d, crc); n += d.length; partes.push(new Blob([d])); avisar((lido + Math.min(x.pack, n / (x.size || n) * x.pack)) / total); }); b = new Blob(partes);
    }
    if (x.size !== null && n !== x.size || x.crc !== null && crc !== x.crc) erro(ESTRAGADO);
    out.push({ nome: x.nome, blob: b, crc }); lido += x.pack; avisar(lido / total);
  }
  return montarZip(out);
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let ult = 0; self.onmessage = async ({ data }) => { try { const zip = await rarParaZip(data, (v) => { if (v - ult > .01) { ult = v; postMessage({ v }); } }); postMessage({ zip }); } catch (e) { postMessage({ erro: e.message }); } };
}
/** Fora do worker: pede pra ele abrir. */
export const abrirRar = (blob, avisar = () => {}) => new Promise((ok, no) => {
  const w = new Worker(new URL('./rar.js', import.meta.url), { type: 'module' }), fim = (f, v) => { w.terminate(); f(v); };
  w.onmessage = ({ data }) => data.zip ? fim(ok, data.zip) : data.erro ? fim(no, new Error(data.erro)) : avisar(data.v); w.onerror = () => fim(no, new Error('Não consegui abrir o .rar')); w.postMessage(blob);
});
