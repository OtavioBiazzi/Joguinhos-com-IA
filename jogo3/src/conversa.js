// Chat de voz da sala (opcional). Cada um fala direto com cada um, e todo mundo fica mudo enquanto se grava.
import { ajustes } from './ajustes.js';
import { ctx } from './audio.js';
import { sala } from './sala.js';

const chamadas = new Map(); let fluxo = null, abrindo = null, vez = 0;
export const conversa = { mudo: false, get ligada() { return !!(sala.ativa && sala.modo !== 'solo' && sala.estado?.regras.conversa); }, get gravando() { const s = sala.estado; return s?.fase === 'gravar' || (s?.fase === 'papagaio' && s.pg.etapa === 'ouvir') || (s?.fase === 'telefone' && s.tel.etapa === 'gravar'); }, get semMic() { return !!fluxo?.falso; }, get pessoas() { return chamadas.size; } };
const mutar = () => fluxo?.getAudioTracks().forEach((t) => { t.enabled = !conversa.mudo && !conversa.gravando; });
export function alternar() { conversa.mudo = !conversa.mudo; mutar(); }
function abrir() {
  return abrindo ??= navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, deviceId: ajustes.mic || undefined } })
    .catch(() => { const f = ctx().createMediaStreamDestination().stream; f.falso = true; return f; })
    .then((f) => { fluxo = f; mutar(); return f; });
}
function ligar(id, c) {
  chamadas.get(id)?.c.close(); const som = new Audio(), eu = { c, som }; chamadas.set(id, eu); som.autoplay = true;
  c.on('stream', (f) => { som.srcObject = f; som.play().catch(() => {}); });
  const cair = () => { som.srcObject = null; if (chamadas.get(id) === eu) chamadas.delete(id); }; c.on('close', cair); c.on('error', cair);
}
function desligar() { vez++; for (const { c, som } of chamadas.values()) { som.srcObject = null; c.close(); } chamadas.clear(); fluxo?.getTracks().forEach((t) => t.stop()); fluxo = abrindo = null; }
async function conferir() {
  if (!conversa.ligada) { if (abrindo) desligar(); return; }
  const n = vez; await abrir(); if (n !== vez || !conversa.ligada) return; mutar();
  const vivos = sala.estado.players.filter((p) => p.on && p.peer && p.id !== sala.pid);
  for (const [id, x] of chamadas) if (!vivos.some((p) => p.id === id && p.peer === x.c.peer)) { x.c.close(); chamadas.delete(id); }
  // Só um dos dois liga, senão as chamadas se cruzam.
  for (const p of vivos) if (sala.pid < p.id && !chamadas.has(p.id) && sala.p?.open) { const c = sala.p.call(p.peer, fluxo); if (c) ligar(p.id, c); }
}
sala.addEventListener('mudou', conferir); setInterval(() => { if (conversa.ligada) conferir(); }, 5000);
sala.addEventListener('chamada', async ({ detail: c }) => {
  for (let i = 0; i < 20 && !(conversa.ligada && sala.estado.players.some((p) => p.peer === c.peer)); i++) await new Promise((r) => setTimeout(r, 250));
  const p = conversa.ligada && sala.estado.players.find((x) => x.peer === c.peer); if (!p) return c.close();
  const f = await abrir(); if (!conversa.ligada) return c.close(); ligar(p.id, c); c.answer(f);
});
