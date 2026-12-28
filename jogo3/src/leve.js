// Modo leve: PC sem placa de vídeo (ou com a aceleração do navegador desligada) desenha tudo no processador.
// No automático o jogo percebe sozinho e troca o que pesa por uma versão mais simples.
import { ajustes } from './ajustes.js';
let sem = null, lento = sessionStorage.getItem('lento') === '1';
export function semPlaca() {
  if (sem !== null) return sem;
  try {
    const g = document.createElement('canvas').getContext('webgl'), e = g?.getExtension('WEBGL_debug_renderer_info');
    sem = !g || /swiftshader|basic render|llvmpipe|software/i.test(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { sem = true; }
  return sem;
}
export const leve = () => ajustes.desempenho === 'leve' || ajustes.desempenho !== 'cheio' && (lento || semPlaca());
/** O jogo mediu que não está dando conta: fica leve até fechar a aba. */
export function pesou() { if (lento || ajustes.desempenho === 'cheio') return; lento = true; sessionStorage.setItem('lento', '1'); marcar(); }
export const marcar = () => document.body.classList.toggle('leve', leve());
/** Repete `fn` até `fps` vezes por segundo, mesmo em monitor de 144 Hz. Devolve como parar. */
export function laco(fps, fn) {
  let id, antes = 0, vivo = true; const q = (t) => { if (!vivo) return; id = requestAnimationFrame(q); if (t - antes < 1000 / (typeof fps === 'function' ? fps() : fps) - 3) return; antes = t; fn(t); };
  id = requestAnimationFrame(q); return () => { vivo = false; cancelAnimationFrame(id); };
}
