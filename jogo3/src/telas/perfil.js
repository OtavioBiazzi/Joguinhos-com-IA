// Cartão do jogador e o recorte da foto (arrasta, dá zoom e gira).
import { h, btn, avatar, modal, put, toast, fundoDaCapa } from '../ui.js';
import { sala } from '../sala.js';
import { ajustes } from '../ajustes.js';
import { abrirConfig } from './config.js';

export function verPerfil(p) {
  const eu = p.id === sala.pid, s = sala.estado, papeis = s ? Object.entries(s.cast).filter(([, l]) => l.includes(p.id)).map(([c]) => c) : [], n = (eu ? ajustes.numeros : p.numeros) || {};
  const d = modal(p.name, h('div.ficha', h('div.capa-perfil', { style: { background: fundoDaCapa(p) } }), h('div.ficha-topo', avatar(p, 132, .4), p.bordao && h('q', p.bordao)),
    h('div.ficha-nome', h('strong', p.name), h('p.nota', p.host ? 'Dono da sala' : eu ? 'Esse é você' : 'Na sala', p.mic === 'bloqueado' ? '. Microfone bloqueado no navegador' : p.mic === 'erro' ? '. Microfone com problema' : p.mic === 'ok' ? '. Microfone funcionando' : '')),
    p.bio && h('p.bio', p.bio), papeis.length ? h('p', 'Dublando ', h('b', papeis.join(', '))) : null,
    h('dl.numeros', [['cenas', n.cenas], ['falas', n.falas], ['troféus', n.trofeus]].map(([a, b]) => h('div', h('dd', String(b || 0)), h('dt', a)))),
    (eu || sala.anfitriao) && h('div.acoes', eu ? btn('Editar perfil', { kind: 'prim', onclick: () => { d.close(); abrirConfig(); } }) : btn('Tirar da sala', { kind: 'ghost', onclick: () => { d.close(); sala.tirar(p.id); } }))));
  d.classList.add('com-ficha');
}
/** Rosto e nome clicáveis: abrem o cartão. */
export const rostoDe = (p, tam) => h('button.abre-perfil', { type: 'button', title: 'Ver perfil de ' + p.name, 'aria-label': 'Ver perfil de ' + p.name, onclick: () => verPerfil(p) }, avatar(p, tam));

// A imagem inteira fica guardada pra dar pra reenquadrar depois.
const TIPOS = { foto: { chave: 'foto-inteira', L: 640, A: 640, saida: 256, titulo: 'Ajustar foto', usar: 'Usar essa foto' }, capa: { chave: 'capa-inteira', L: 900, A: 300, saida: 720, titulo: 'Ajustar banner', usar: 'Usar no banner' } };
export function esquecerFoto(tipo = 'foto') { localStorage.removeItem(TIPOS[tipo].chave); }
/** Recebe um arquivo, ou nada para reajustar a imagem atual. Devolve a foto quadrada (ou o banner 3 por 1), ou null. */
export async function ajustarFoto(file, tipo = 'foto') {
  const { chave: CHAVE, L, A, saida, titulo, usar } = TIPOS[tipo];
  let bmp; try { bmp = await createImageBitmap(file || await (await fetch(localStorage.getItem(CHAVE) || ajustes[tipo])).blob()); } catch { toast('Essa imagem não abriu', 'erro'); return null; }
  return new Promise((ok) => {
    const c = h('canvas', { width: L, height: A, style: { 'aspect-ratio': `${L}/${A}`, 'max-width': tipo === 'capa' ? '100%' : '360px' }, 'aria-label': 'Arraste pra enquadrar' }), g = c.getContext('2d'); let z = 1, x = 0, y = 0, giro = 0, res = null, ant = null;
    const pintar = (g2 = g, t = L) => { const deitado = giro % 2, w = deitado ? bmp.height : bmp.width, a = deitado ? bmp.width : bmp.height, k = Math.max(L / w, A / a) * z, mx = (w * k - L) / 2, my = (a * k - A) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); g2.save(); g2.scale(t / L, t / L); g2.fillStyle = '#000'; g2.fillRect(0, 0, L, A); g2.translate(L / 2 + x, A / 2 + y); g2.rotate(giro * Math.PI / 2); g2.scale(k, k); g2.drawImage(bmp, -bmp.width / 2, -bmp.height / 2); g2.restore(); };
    const zoom = h('input', { type: 'range', min: 1, max: 4, step: .01, value: '1', 'aria-label': 'Zoom', oninput: () => mudar(+zoom.value) }), mudar = (n) => { n = Math.max(1, Math.min(4, n)); x *= n / z; y *= n / z; z = n; zoom.value = String(n); pintar(); };
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); ant = [e.clientX, e.clientY]; }; c.onpointerup = c.onpointercancel = () => { ant = null; };
    c.onpointermove = (e) => { if (!ant) return; const k = L / c.clientWidth; x += (e.clientX - ant[0]) * k; y += (e.clientY - ant[1]) * k; ant = [e.clientX, e.clientY]; pintar(); };
    c.addEventListener('wheel', (e) => { e.preventDefault(); mudar(z * (e.deltaY < 0 ? 1.08 : .926)); }, { passive: false });
    const d = modal(titulo, h('div.recorte', c, h('p.nota', 'Arraste a imagem pra enquadrar e use a barra pra dar zoom.'), h('div.linha', h('span', 'Zoom'), zoom, btn('Girar', { kind: 'mini', onclick: () => { giro = (giro + 1) % 4; pintar(); } })), h('div.acoes', btn(usar, { kind: 'prim', onclick: () => {
      const o = h('canvas', { width: saida, height: saida * A / L }); pintar(o.getContext('2d'), saida); let q = .86; do { res = o.toDataURL('image/jpeg', q); q -= .1; } while (res.length > 58000 && q > .05);
      if (file) { const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height)), i = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }); i.getContext('2d').drawImage(bmp, 0, 0, i.width, i.height); try { localStorage.setItem(CHAVE, i.toDataURL('image/jpeg', .82)); } catch { esquecerFoto(tipo); } }
      d.close();
    } }), btn('Cancelar', { onclick: () => d.close() }))));
    d.addEventListener('close', () => ok(res)); pintar();
  });
}
