// Painel do microfone: já abre com os seus aparelhos e o escolhido marcado.
import { h, btn, put, avatar, toast } from '../ui.js';
import { ajustes, salvar } from '../ajustes.js';
import { mic, MIC_ALTO, listarMics, acordar, erroMic, permissaoMic } from '../audio.js';
import { sala } from '../sala.js';

/** Abre o microfone e conta pra sala se deu certo. Devolve o texto do erro, ou vazio. */
export async function ligarMic() {
  try { acordar(); await mic.abrir(); if (sala.ativa) sala.agir({ t: 'mic', v: 'ok' }); return ''; }
  catch (e) { if (e.name === 'Trocado') return mic.abrindo ? ligarMic() : ''; if (sala.ativa) sala.agir({ t: 'mic', v: e.name === 'NotAllowedError' ? 'bloqueado' : 'erro' }); return erroMic(e); }
}
export function painelMic() {
  const sel = h('select', { id: 'mic', onchange: async () => { const o = sel.selectedOptions[0]; salvar({ mic: sel.value, micNome: sel.value ? o.textContent : '' }); mic.fechar(); await ligar(); } }), medidor = h('i'), boca = avatar(ajustes, 72, 0), estado = h('p.nota'), b = btn('Ligar microfone', { kind: 'prim', onclick: () => ligar() }), el = h('div.painel-mic', h('label', { for: 'mic' }, 'Microfone'), sel, h('div.teste', boca, h('div', h('div.medidor', medidor), estado)), b, volume());
  function volume() {
    if (ajustes.limpaMic) return h('p.nota', 'Com "Limpar meu microfone" ligado, o jogo já nivela seu volume sozinho.');
    const diz = (v) => v ? `${v > 0 ? '+' : ''}${v} dB (${(10 ** (v / 20)).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}x)` : 'Normal', saida = h('output', diz(+ajustes.micVolume));
    const por = (v) => { salvar({ micVolume: v }); barra.value = String(v); saida.textContent = diz(v); zerar.hidden = !v; mic.ouvir(ajustes.ouvirMic && ajustes.fone); };
    const barra = h('input', { type: 'range', id: 'mic-vol', min: -12, max: MIC_ALTO, step: 1, value: String(+ajustes.micVolume || 0), oninput: (e) => por(+e.target.value) });
    const auto = btn('Ajustar sozinho', { kind: 'mini', title: 'Fale por 4 segundos e o jogo acha o volume bom', onclick: async () => {
      const erro = await ligarMic(); if (erro) return toast(erro, 'erro'); auto.disabled = barra.disabled = true; auto.lastChild.textContent = 'Fale normalmente…'; const v = await mic.medir(); auto.disabled = barra.disabled = false; auto.lastChild.textContent = 'Ajustar sozinho'; if (!el.isConnected) return;
      if (v === null) return toast('Não ouvi você falando. Tente de novo, mais perto do microfone.', 'erro'); por(v); toast('Volume do microfone: ' + diz(v)); } });
    const zerar = btn('Voltar ao normal', { kind: 'mini ghost', onclick: () => por(0) }); zerar.hidden = !ajustes.micVolume;
    return h('div.mic-vol', h('label', { for: 'mic-vol' }, 'Volume do meu microfone ', saida), barra, h('div.linha', auto, zerar), h('small', 'Fica salvo e vale pra tudo que você gravar daqui pra frente. O bom é a barra verde passar da metade quando você fala.'));
  }
  let perm = null, preso = false, outra = false;
  async function lista() {
    const l = (await listarMics().catch(() => [])).filter((d) => d.deviceId !== 'default' && d.deviceId !== 'communications'), usa = mic.vivo && ajustes.mic ? mic.stream.getAudioTracks()[0].getSettings().deviceId : ajustes.mic;
    put(sel, h('option', { value: '' }, 'Padrão do sistema'), l.map((d) => h('option', { value: d.deviceId, selected: d.deviceId === usa }, d.label || 'Microfone')));
    // Escolhido, mas desligado do PC agora: continua aparecendo em vez de sumir.
    if (ajustes.mic && !l.some((d) => d.deviceId === usa)) sel.append(h('option', { value: ajustes.mic, selected: true }, (ajustes.micNome || 'Microfone escolhido') + ' (desconectado)'));
  }
  async function ligar() {
    if (preso) { outra = true; return; } preso = true; b.disabled = true; estado.className = 'nota'; estado.textContent = 'Abrindo o microfone…'; const erro = await ligarMic(); await lista(); preso = false; if (outra) { outra = false; return ligar(); }
    b.disabled = false; b.hidden = !erro; b.lastChild.textContent = 'Tentar de novo'; estado.textContent = erro || 'Funcionando. Fale alguma coisa pra ver a barra mexer.'; estado.classList.toggle('erro', !!erro);
  }
  const mudou = () => el.isConnected && lista(), caiu = () => el.isConnected && ligar(), quadro = () => { if (el.vivo && !el.isConnected) return el.sair(); if (el.isConnected) el.vivo = true; medidor.style.width = Math.min(100, mic.nivel * 130) + '%'; boca.abrir(mic.nivel * 1.6); requestAnimationFrame(quadro); };
  el.sair = () => { navigator.mediaDevices?.removeEventListener('devicechange', mudou); removeEventListener('mic-caiu', caiu); if (perm) perm.onchange = null; };
  navigator.mediaDevices?.addEventListener('devicechange', mudou); addEventListener('mic-caiu', caiu); lista(); quadro();
  permissaoMic().then((p) => { perm = p; p.onchange = () => { if (p.state === 'granted') ligar(); }; if (p.state === 'granted' || mic.vivo) ligar(); else estado.textContent = p.state === 'denied' ? erroMic({ name: 'NotAllowedError' }) : 'O navegador vai perguntar se pode usar. Clique em Permitir.'; });
  el.ligar = ligar; return el;
}
