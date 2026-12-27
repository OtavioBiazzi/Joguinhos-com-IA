import { h, btn, avatar, put, toast, perguntar } from './ui.js';
import { ajustes } from './ajustes.js';
import { sala, lembrarTurma } from './sala.js';
import { rota, ir } from './rotas.js';
import { inicio, entrarSala } from './telas/inicio.js';
import { abrirConfig } from './telas/config.js';
import { telaPapagaio } from './telas/papagaio.js';
import { conversa, alternar } from './conversa.js';
import { criar } from './telas/criar.js';
import { biblioteca, abrirCatalogo, fecharCatalogo } from './telas/biblioteca.js';
import { telaSala, telaPapeis, telaEspera } from './telas/sala.js';
import { telaGravar } from './telas/gravar.js';
import { telaAssistir } from './telas/assistir.js';
import { ligarBandeja } from './bandeja.js';
import { dublagens } from './telas/dublagens.js';

const FASES = { sala: ['Sala', telaSala], papeis: ['Papéis', telaPapeis], gravar: ['Gravar', telaGravar], assistir: ['Assistir', telaAssistir], papagaio: ['Papagaio', telaPapagaio] };
const LIVRES = { inicio, biblioteca, dublagens, criar };
const topo = document.querySelector('#topo'), palco = document.querySelector('#tela');
let atual = null, chave = '';

// Etapas do topo: o dono clica e a sala inteira vai junto. Se ainda não dá, explica por quê.
async function irEtapa(k) {
  const s = sala.estado; if (!s || k === s.fase) return; if (!sala.anfitriao) return toast('Só o dono da sala muda de etapa.');
  const on = s.players.filter((p) => p.on), daqui = s.fase + s.rodada, vale = () => sala.ativa && sala.estado.fase + sala.estado.rodada === daqui;
  if (k !== 'sala' && !s.pack) return toast('Escolha uma cena primeiro.');
  if (k !== 'sala' && (!sala.cena || !on.every((p) => p.prog >= 1))) return toast('A cena ainda está baixando pra galera.');
  if (k === 'assistir') {
    if (s.fase !== 'gravar' || !sala.takes.size) return toast('Gravem as falas antes de assistir.');
    if (await perguntar('Encerrar a gravação e assistir?', 'O que já foi gravado entra na cena. As falas que faltam ficam com a voz original.', 'Encerrar e assistir', 'Continuar gravando') && vale()) sala.irAssistir(); return;
  }
  if (s.fase === 'gravar' && sala.takes.size && !await perguntar('Sair da gravação?', 'O que a galera já gravou nesta cena se perde.', 'Sair da gravação', 'Continuar gravando')) return;
  if (!vale()) return; if (k === 'sala') return sala.voltarSala(); if (k === 'papeis') return sala.irPapeis();
  if (!Object.values(s.cast).flat().length) { if (s.fase !== 'papeis') sala.irPapeis(); return toast('Antes de gravar, alguém precisa pegar um papel.'); }
  if (s.fase === 'assistir' && !await perguntar('Gravar tudo de novo?', 'Todo mundo grava a cena inteira outra vez, com os mesmos papéis. O vídeo pronto continua em Minhas dublagens.', 'Gravar de novo')) return;
  if (vale()) sala.irGravar();
}
function cabecalho() {
  const s = sala.estado, nomes = s?.fase === 'papagaio' ? ['sala', 'papagaio'] : ['sala', 'papeis', 'gravar', 'assistir'], n = s ? nomes.indexOf(s.fase) : -1;
  put(topo, h('button.marca', { onclick: () => { if (!sala.ativa) ir('inicio'); }, 'aria-label': 'Dublaí, início' }, 'Dublaí'),
    sala.ativa ? h('ol.passos', nomes.map((k, i) => h('li', { class: i < n ? 'foi' : i === n ? 'agora' : '' }, h('button', { 'aria-current': i === n ? 'step' : null, onclick: (e) => { e.currentTarget.blur(); irEtapa(k); } }, FASES[k][0])))) : h('nav', [['inicio', 'Início'], ['biblioteca', 'Cenas'], ['criar', 'Criar cena'], ['dublagens', 'Minhas dublagens']].map(([k, t]) => h('button', { 'aria-current': chave === k ? 'page' : null, onclick: () => ir(k) }, t))),
    h('div.topo-fim', conversa.ligada && btn(conversa.gravando ? 'Mudo na gravação' : conversa.semMic ? 'Sem microfone' : conversa.mudo ? 'Você está mudo' : 'Falando na sala', { kind: 'mini voz' + (conversa.gravando || conversa.mudo || conversa.semMic ? '' : ' aberta'), disabled: conversa.gravando || conversa.semMic, title: 'Ligar ou mutar seu microfone', onclick: () => { alternar(); cabecalho(); } }),
      sala.ativa && s.pack && s.fase !== 'sala' && btn('Trocar cena', { kind: 'mini', title: sala.anfitriao ? 'Largar essa cena e ir pra outra' : 'O dono da sala precisa aceitar', onclick: () => abrirCatalogo({ ja: true }) }),
      sala.ativa && btn('Cenas', { kind: 'mini', onclick: () => abrirCatalogo() }),
      sala.codigo && sala.ativa && h('span.cod', sala.codigo), sala.ativa && btn('Sair', { ic: 'log-out', kind: 'mini ghost', onclick: () => { if (s.fase === 'sala' || confirm('Sair da sala?')) sala.fechar(); } }),
      h('button.perfil', { onclick: () => abrirConfig(), 'aria-label': 'Perfil e microfone' }, avatar(ajustes, 46, .3))));
}
function mostrar(nova, f) {
  if (chave !== nova) { atual?.sair?.(); chave = nova; atual = f(); put(palco, atual); scrollTo(0, 0); dispatchEvent(new Event('tela')); }
  document.body.classList.toggle('escuro', /^(gravar|assistir|espera|papagaio)/.test(nova));
  cabecalho();
}
function porFase() {
  const s = sala.estado; if (!s) return;
  // A cena pode ainda estar carregando pra quem entrou no meio.
  if (['gravar', 'assistir', 'papagaio'].includes(s.fase) && !sala.cena) return mostrar('espera' + s.pack?.key, telaEspera);
  mostrar(s.fase + (['gravar', 'assistir', 'papagaio'].includes(s.fase) ? s.rodada : ''), FASES[s.fase][1]);
}
let fase = '';
sala.addEventListener('mudou', () => {
  const f = sala.estado.fase + sala.estado.rodada, trocou = f !== fase; fase = f; if (trocou) lembrarTurma(); if (trocou) fecharCatalogo();
  // Só tira a pessoa da biblioteca quando a sala anda de fase.
  if (LIVRES[chave] && !(trocou && sala.estado.fase !== 'sala')) return cabecalho();
  porFase();
});
sala.addEventListener('fim', (e) => { if (e.detail) toast(e.detail, 'erro'); history.replaceState(null, '', location.pathname); fase = ''; fecharCatalogo(); mostrar('inicio', inicio); });
sala.addEventListener('aviso', (e) => toast(e.detail));
rota.addEventListener('ir', ({ detail }) => detail === 'sala' ? porFase() : sala.ativa && detail === 'biblioteca' ? abrirCatalogo() : mostrar(detail, LIVRES[detail]));
addEventListener('perfil', cabecalho);
addEventListener('beforeunload', (e) => { if (sala.ativa && sala.estado.fase !== 'sala') e.preventDefault(); });

ligarBandeja(); mostrar('inicio', inicio);
const convite = location.hash.match(/^#sala=([A-Z]{5})$/i);
if (convite) { history.replaceState(null, '', location.pathname); const d = h('dialog.modal', h('header', h('h2', 'Te chamaram pra dublar')), h('div.modal-body', h('p', 'Sala ', h('b', convite[1].toUpperCase())), h('button.btn.prim.largo', { onclick: () => { d.close(); d.remove(); entrarSala(convite[1]); } }, 'Entrar na sala'))); document.body.append(d); d.showModal(); }
document.body.classList.toggle('lado-min', ajustes.ladoMin);
