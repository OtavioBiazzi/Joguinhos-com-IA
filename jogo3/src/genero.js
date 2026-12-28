// Voz feminina e masculina: muda a altura da voz e o "tamanho da garganta" separados, sem mudar a duração.
const ALVO = { mulher: 205, homem: 112 };
/** Altura da voz (Hz) a cada 10 ms; 0 onde não tem voz (respiração, S, silêncio). */
export function altura(x, sr) {
  const passo = Math.round(sr * .01), J = Math.round(sr * .032), min = Math.floor(sr / 420), max = Math.ceil(sr / 65), n = Math.ceil(x.length / passo), f = new Float32Array(n), r = new Float32Array(max + 1);
  for (let q = 0; q < n; q++) {
    const at = q * passo - (J >> 1); let e = 0; for (let i = 0; i < J; i += 2) e += (x[at + i] || 0) ** 2; if (e / (J / 2) < 6e-5) continue;
    let top = 0; for (let l = min; l <= max; l++) { let c = 0, b = 0; for (let i = 0; i < J; i += 2) { const v = x[at + i + l] || 0; c += (x[at + i] || 0) * v; b += v * v; } r[l] = c / Math.sqrt(e * b + 1e-9); if (r[l] > top) top = r[l]; }
    if (top < .6) continue;
    for (let l = min + 1; l < max; l++) if (r[l] > top * .9 && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { f[q] = sr / l; break; } // o primeiro pico alto: evita ouvir uma oitava abaixo
  }
  return f.map((v, i) => { const a = [f[i - 1] || 0, v, f[i + 1] || 0].sort((p, q) => p - q); return a[1]; });
}
export function trocarVoz(x, sr, fx) {
  const f = altura(x, sr), vivos = [...f].filter(Boolean).sort((a, b) => a - b); if (vivos.length < 5) return x;
  const base = vivos[vivos.length >> 1], sobe = fx === 'mulher';
  // Quem já tem a voz perto do alvo muda pouco; quem está longe muda mais.
  const k = Math.max(sobe ? 1.12 : .5, Math.min(sobe ? 2 : .88, (ALVO[fx] / base) ** .85)), corpo = sobe ? (base < 165 ? 1.17 : 1.06) : (base > 165 ? .85 : .92);
  const y = new Float32Array(x.length), solto = Math.round(sr * .008); let marca = 0, s = 0, antes = 0;
  const pico = (c, r) => { let p = Math.round(c), m = -1; for (let i = Math.max(0, Math.round(c - r)); i <= c + r && i < x.length; i++) if (x[i] > m) { m = x[i]; p = i; } return p; };
  // Marcas: um ponto por vibração da garganta, sempre no mesmo lugar da onda.
  const marcas = [], per = []; for (let t = 0; t < x.length;) { const h = f[Math.min(f.length - 1, Math.round(t / sr * 100))], P = h ? sr / h : solto; const p = h ? pico(t, antes ? P * .2 : P * .5) : Math.round(t); marcas.push(p); per.push(h ? P : 0); antes = h; t = Math.max(p + P, t + P * .5); }
  while (s < x.length) {
    while (marca < marcas.length - 1 && Math.abs(marcas[marca + 1] - s) <= Math.abs(marcas[marca] - s)) marca++;
    const P = per[marca], g = P ? corpo : 1, W = P ? P / g : solto, anda = P ? P / k : solto, m = P ? marcas[marca] : s, ganho = P ? Math.min(1, anda / W) : 1, a = Math.ceil(s - W), b = Math.floor(s + W);
    for (let i = Math.max(0, a); i <= b && i < y.length; i++) { const d = i - s, p = m + d * g, q = Math.floor(p), u = x[q] || 0; y[i] += (u + ((x[q + 1] || 0) - u) * (p - q)) * (.5 + .5 * Math.cos(Math.PI * d / W)) * ganho; }
    s += anda;
  }
  // Mesmo volume de antes.
  const forca = (z) => { let e = 0; for (const v of z) e += v * v; return Math.sqrt(e / z.length); }, v = Math.min(3, forca(x) / (forca(y) || 1)); let top = 0; for (let i = 0; i < y.length; i++) { y[i] *= v; top = Math.max(top, Math.abs(y[i])); }
  if (top > .95) for (let i = 0; i < y.length; i++) y[i] *= .95 / top; return y;
}
