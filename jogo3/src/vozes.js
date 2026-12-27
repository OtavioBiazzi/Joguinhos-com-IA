// Quantas vozes cada mod tem. Os mais baixados já vêm numa lista; o resto o jogo espia uma vez e guarda.
import { arquivos } from './gamebanana.js';
import { espiar } from './mods.js';

let prontas; const novas = new Map(), pedidos = new Map(); try { for (const [k, v] of JSON.parse(localStorage.getItem('vozes') || '[]')) novas.set(k, v); } catch { /* sem histórico */ }
const base = () => prontas ||= fetch(new URL('./vozes.json', import.meta.url)).then((r) => r.ok ? r.json() : {}).catch(() => ({}));
export async function vozesSabidas(id) { return novas.get(id) ?? (await base())[id]; }
export function anotarVozes(id, meta) { const n = Math.max(0, ...meta.scenes.map((s) => s.papeis)); novas.delete(id); novas.set(id, n); try { localStorage.setItem('vozes', JSON.stringify([...novas].slice(-1500))); } catch { /* cheio: vale só agora */ } return n; }
/** Maior número de vozes entre as cenas do mod, ou 0 se não dá pra saber sem baixar. */
export function vozesDe(mod) {
  if (!pedidos.has(mod.id)) pedidos.set(mod.id, (async () => {
    const s = await vozesSabidas(mod.id); if (s != null) return s;
    let n = 0; for (const f of (await arquivos(mod.id)).filter((f) => f.seguro).slice(0, 3)) try { n = Math.max(n, ...(await espiar(mod, f)).scenes.map((x) => x.papeis)); } catch { /* .rar ou pacote gigante */ }
    if (n) anotarVozes(mod.id, { scenes: [{ papeis: n }] }); return n;
  })().catch(() => { pedidos.delete(mod.id); return 0; }));
  return pedidos.get(mod.id);
}
