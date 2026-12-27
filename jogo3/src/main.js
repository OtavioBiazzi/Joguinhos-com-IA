import { h, btn, avatar, put, toast } from './ui.js';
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

function cabecalho() {
  const s = sala.estado, nomes = s?.fase === 'papagaio' ? ['sala', 'papagaio'] : ['sala', 'papeis', 'gravar', 'assistir'], n = s ? nomes.indexOf(s.fase) : -1;
  put(topo, h('button.marca', { onclick: () => { if (!sala.ativa) ir('inicio'); }, 'aria-label': 'Dublaí, início' }, 'Dublaí'),
    sala.ativa ? h('ol.passos', nomes.map((k, i) => h('li', { class: i < n ? 'foi' : i === n ? 'agora' : '' }, FASES[k][0]))) : h('nav', [['inicio', 'Início'], ['biblioteca', 'Cenas'], ['criar', 'Criar cena'], ['dublagens', 'Minhas dublagens']].map(([k, t]) => h('button', { 'aria-current': chave === k ? 'page' : null, onclick: () => ir(k) }, t))),
    h('div.topo-fim', conversa.ligada && btn(conversa.gravando ? 'Mudo na gravação' : conversa.semMic ? 'Sem microfone' : conversa.mudo ? 'Você está mudo' : 'Falando na sala', { kind: 'mini voz' + (conversa.gravando || conversa.mudo || conversa.semMic ? '' : ' aberta'), disabled: conversa.gravando || conversa.semMic, title: 'Ligar ou mutar seu microfone', onclick: () => { alternar(); cabecalho(); } }),
      sala.ativa && btn('Cenas', { kind: 'mini', onclick: abrirCatalogo }),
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
