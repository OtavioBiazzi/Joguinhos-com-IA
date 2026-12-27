// Os rostos do jogo são só bocas, desenhadas aqui. `a` vai de 0 (fechada) a 1 (aberta),
// então a boca de quem está falando mexe junto com a voz.
const T = '#111', D = '#fff', L = '#ff6f7d', E = '#3a0710';
const mix = (a, x, y) => (x + (y - x) * a).toFixed(1);
let seq = 0;

// Cada boca: contorno em função da abertura + detalhes por baixo, por dentro e por cima.
const oval = (w, h0, h1, y = 52, curva = 0) => (a) => {
  const h = +mix(a, h0, h1), x0 = 50 - w, x1 = 50 + w;
  return `M${x0} ${y}C${x0 + w * .35} ${y - h * .62 + curva} ${x1 - w * .35} ${y - h * .62 + curva} ${x1} ${y}C${x1 - w * .2} ${y + h + curva} ${x0 + w * .2} ${y + h + curva} ${x0} ${y}Z`;
};
const dentesCima = (n, y, alt, falha = -1) => (a) => Array.from({ length: n }, (_, i) => i === falha ? '' : `<rect x="${12 + i * 76 / n}" y="${y - 26}" width="${76 / n - 1.6}" height="${26 + alt}" rx="2.5" fill="${D}"/>`).join('');
const dentesBaixo = (n, y0, y1) => (a) => Array.from({ length: n }, (_, i) => `<rect x="${20 + i * 60 / n}" y="${mix(a, y0, y1)}" width="${60 / n - 1.6}" height="30" rx="2.5" fill="${D}"/>`).join('');
const lingua = (y0, y1, rx = 22) => (a) => `<ellipse cx="50" cy="${mix(a, y0, y1)}" rx="${rx}" ry="15" fill="${L}"/><path d="M50 ${mix(a, y0 - 11, y1 - 11)}v12" stroke="#d6404f" stroke-width="2.5" stroke-linecap="round"/>`;

export const BOCAS = [
  { nome: 'Risada', f: oval(38, 12, 46, 40, 4), dentro: [lingua(66, 82), dentesCima(7, 40, 6)] },
  { nome: 'Janelinha', f: oval(34, 14, 44, 42, 3), dentro: [lingua(70, 82), dentesCima(5, 42, 9, 2)] },
  { nome: 'Bigode', f: oval(24, 7, 38, 60), dentro: [lingua(74, 88, 16)], cima: () => `<path d="M50 40c-7-10-22-10-29-1-5 7-12 8-17 4 3 13 20 17 32 13 7-2 11-5 14-8 3 3 7 6 14 8 12 4 29 0 32-13-5 4-12 3-17-4-7-9-22-9-29 1Z" fill="${T}"/>` },
  { nome: 'Batom', f: oval(26, 5, 32, 52), dentro: [dentesCima(6, 50, 3)], baixo: (a) => `<path d="M14 52C24 34 38 ${mix(a, 32, 22)} 45 ${mix(a, 33, 24)}Q50 ${mix(a, 40, 30)} 55 ${mix(a, 33, 24)}C62 ${mix(a, 32, 22)} 76 34 86 52C74 ${mix(a, 76, 92)} 26 ${mix(a, 76, 92)} 14 52Z" fill="#e00f3a" stroke="${T}" stroke-width="4" stroke-linejoin="round"/><path d="M34 ${mix(a, 66, 81)}q10 4 20 2" stroke="#ff8ba3" stroke-width="4" stroke-linecap="round" fill="none"/>`, fino: 1 },
  { nome: 'Vampiro', f: oval(36, 10, 40, 44, 2), dentro: [lingua(76, 84), () => `<path d="M10 20h80v25H10z" fill="${D}"/><path d="M26 42h11l-5 19zM63 42h11l-6 19z" fill="${D}"/>`] },
  { nome: 'Aparelho', f: oval(36, 22, 46, 42, 2), dentro: [lingua(84, 90), dentesCima(6, 42, 14), () => `<path d="M8 48h84" stroke="#8b93a8" stroke-width="3"/>` + Array.from({ length: 6 }, (_, i) => `<rect x="${15 + i * 12.7}" y="44.5" width="7" height="7" fill="#5b6480"/>`).join('')] },
  { nome: 'Linguão', f: oval(34, 12, 36, 38, 2), dentro: [dentesCima(6, 38, 4)], cima: (a) => `<path d="M34 ${mix(a, 47, 54)}h32v${mix(a, 20, 24)}a16 16 0 0 1-32 0Z" fill="${L}" stroke="${T}" stroke-width="4" stroke-linejoin="round"/><path d="M50 ${mix(a, 50, 57)}v16" stroke="#d6404f" stroke-width="3" stroke-linecap="round"/>` },
  { nome: 'Barba', f: oval(26, 8, 34, 48), dentro: [lingua(66, 76, 17), dentesCima(6, 47, 4)], baixo: () => `<path d="M-4 22C10 40 22 27 50 27S90 40 104 22V104H-4Z" fill="${T}"/><path d="M12 70l5 14M28 80l3 13M50 86v12M72 80l-3 13M88 70l-5 14" stroke="#fff3" stroke-width="3" stroke-linecap="round"/>`, claro: 1 },
];
export function desenharBoca(i, a = 0) {
  const b = BOCAS[(i | 0) % BOCAS.length], id = 'b' + (seq = (seq + 1) % 1e6), d = b.f(a);
  return `${b.baixo?.(a) || ''}<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${E}"/><g clip-path="url(#${id})">${(b.dentro || []).map((f) => f(a)).join('')}</g><path d="${d}" fill="none" stroke="${b.claro ? '#ff9b8a' : T}" stroke-width="${b.fino ? 3 : 5}" stroke-linejoin="round"/>${b.cima?.(a) || ''}`;
}
