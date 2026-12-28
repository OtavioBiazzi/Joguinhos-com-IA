// O que só faz sentido no celular. No PC nada daqui muda o jogo; o visual fica em celular.css.
import { toast } from './ui.js';
import { sala } from './sala.js';
export const celular = matchMedia('(pointer:coarse) and (hover:none)').matches;
/** "no seu PC" vira "no seu celular" pra quem está nele. */
export const APARELHO = celular ? 'celular' : 'PC';

const compartilha = celular && !!navigator.share;
export const rotuloConvite = compartilha ? 'Mandar convite' : 'Copiar convite';
/** No celular abre o menu de compartilhar (WhatsApp, Discord…). No PC copia o link. */
export async function convidar(dito = 'Convite copiado, manda no grupo!') {
  if (compartilha) { try { await navigator.share({ title: 'Dublaí', text: `Vem dublar comigo! Sala ${sala.codigo}`, url: sala.link() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(sala.link()); toast(dito); } catch { toast(sala.link()); }
}

// Gravando ou assistindo, a tela não pode apagar sozinha: o som e o vídeo da cena parariam no meio.
let quero = false, trava = null;
async function segurar() {
  if (!quero || trava || document.hidden) return;
  try { const t = await navigator.wakeLock.request('screen'); if (!quero) return t.release(); trava = t; t.addEventListener('release', () => { if (trava === t) trava = null; }); } catch { /* bateria fraca ou navegador sem isso */ }
}
export function telaAcesa(sim) { if (!celular || !navigator.wakeLock) return; quero = sim; if (sim) segurar(); else { trava?.release(); trava = null; } }
document.addEventListener('visibilitychange', segurar);
