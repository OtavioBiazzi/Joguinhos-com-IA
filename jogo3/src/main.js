import { marcar } from './leve.js';
import { h, btn, icon, avatar, put, toast, perguntar, modal } from './ui.js';
import { celular, convidar, telaAcesa } from './celular.js';
import { ajustes } from './ajustes.js';
import { sala, lembrarTurma } from './sala.js';
import { rota, ir } from './rotas.js';
import { inicio, entrarSala } from './telas/inicio.js';
import { abrirConfig } from './telas/config.js';
import { telaPapagaio } from './telas/papagaio.js';
import { telaTelefone } from './telas/telefone.js';
import { comecar } from './telas/modos.js';
import { COM_TAKES } from './modos.js';
import { conversa, alternar } from './conversa.js';
import { criar } from './telas/criar.js';
import { biblioteca, abrirCatalogo, fecharCatalogo, abrirMeu } from './telas/biblioteca.js';
import { telaSala, telaPapeis, telaEspera } from './telas/sala.js';
import { telaGravar } from './telas/gravar.js';
import { telaAssistir } from './telas/assistir.js';
import { ligarBandeja } from './bandeja.js';
import { dublagens } from './telas/dublagens.js';

const FASES = { sala: ['Sala', telaSala], papeis: ['Papéis', telaPapeis], gravar: ['Gravar', telaGravar], assistir: ['Assistir', telaAssistir], papagaio: ['Papagaio', telaPapagaio], telefone: ['Telefone sem fio', telaTelefone] };
const LIVRES = { inicio, biblioteca, dublagens, criar };
const topo = document.querySelector('#topo'), palco = document.querySelector('#tela');
let atual = null, chave = '';

// Etapas do topo: o dono clica e a sala inteira vai junto. Se ainda não dá, explica por quê.
async function irEtapa(k) {
  const s = sala.estado; if (!s || k === s.fase) return; if (!sala.anfitriao) return toast('Só o dono da sala muda de etapa.');
  const on = s.players.filter((p) => p.on), daqui = s.fase + s.rodada, vale = () => sala.ativa && sala.estado.fase + sala.estado.rodada === daqui;
  if (k !== 'sala' && !s.pack) return toast('Escolha uma cena primeiro.');
  if (k !== 'sala' && (!sala.cena || !on.every((p) => p.prog >= 1))) return toast('A cena ainda está baixando pra galera.');
  if (k === 'papagaio' || k === 'telefone') return comecar();
  if (k === 'assistir') {
    if (s.fase !== 'gravar' || !sala.takes.size) return toast('Gravem as falas antes de assistir.');
    if (await perguntar('Encerrar a gravação e assistir?', 'O que já foi gravado entra na cena. As falas que faltam ficam com a voz original.', 'Encerrar e assistir', 'Continuar gravando') && vale()) sala.irAssistir(); return;
  }
  if (s.fase === 'gravar' && sala.takes.size && !await perguntar('Sair da gravação?', 'O que a galera já gravou nesta cena se perde.', 'Sair da gravação', 'Continuar gravando')) return;
  const jogando = s.fase === 'papagaio' && s.pg.etapa !== 'fim' || s.fase === 'telefone' && s.tel.etapa === 'gravar';
  if (jogando && !await perguntar('Parar o jogo?', 'Para pra todo mundo da sala, e o que já foi gravado se perde.', 'Parar e voltar', 'Continuar jogando')) return;
  if (!vale()) return; if (k === 'sala') return sala.voltarSala(); if (k === 'papeis') return sala.irPapeis();
  if (!Object.values(s.cast).flat().length) { if (s.fase !== 'papeis') sala.irPapeis(); return toast('Antes de gravar, alguém precisa pegar um papel.'); }
  if (s.fase === 'assistir' && !await perguntar('Gravar tudo de novo?', 'Todo mundo grava a cena inteira outra vez, com os mesmos papéis. O vídeo pronto continua em Minhas dublagens.', 'Gravar de novo')) return;
  if (vale()) sala.irGravar();
}
// Com a sala aberta dá pra passear pelo site: ela continua, e o botão fixo traz de volta.
async function passear(k) {
  const s = sala.estado, esperam = sala.ativa && !LIVRES[chave] && (s.fase === 'papagaio' && s.pg.etapa !== 'fim' || s.fase === 'telefone' && s.tel.etapa === 'gravar');
  if (esperam && !await perguntar('Sair um pouco do jogo?', 'A galera vai ter que esperar você voltar pra continuar.', 'Sair um pouco', 'Continuar jogando')) return; ir(k);
}
const voltarBtn = btn('Voltar pra sala', { ic: 'arrow-left', kind: 'prim volta-sala', onclick: () => ir('sala') }); voltarBtn.hidden = true; document.body.append(voltarBtn);
async function sair() {
  const s = sala.estado, h = sala.modo === 'host' && sala.herdeiro(); if (await perguntar('Sair da sala?', h ? `A sala continua, e ${h.name} vira o dono.` : s.fase === 'sala' ? 'Dá pra voltar com o mesmo código enquanto tiver gente nela.' : 'O que está sendo gravado agora se perde pra você.', 'Sair', 'Ficar')) sala.fechar();
}
function cabecalho() {
  const s = sala.estado, nomes = s && (['papagaio', 'telefone'].includes(s.fase) || s.fase === 'sala' && ['papagaio', 'telefone'].includes(s.modo)) ? ['sala', s.fase === 'sala' ? s.modo : s.fase] : ['sala', 'papeis', 'gravar', 'assistir'], n = s ? nomes.indexOf(s.fase) : -1, fora = !!LIVRES[chave], dentro = sala.ativa && !fora, troca = dentro && s.pack && s.fase !== 'sala'; voltarBtn.hidden = !sala.ativa || !fora;
  put(topo, h('button.marca', { onclick: () => passear('inicio'), 'aria-label': 'Dublaí, início' }, 'Dublaí'),
    sala.ativa && !fora ? h('ol.passos', nomes.map((k, i) => h('li', { class: i < n ? 'foi' : i === n ? 'agora' : '' }, h('button', { 'aria-current': i === n ? 'step' : null, onclick: (e) => { e.currentTarget.blur(); irEtapa(k); } }, FASES[k][0])))) : h('nav', [['inicio', 'Início', 'Início', 'casa'], ['biblioteca', 'Cenas', 'Cenas', 'claquete'], ['criar', 'Criar cena', 'Criar', 'plus'], ['dublagens', 'Minhas dublagens', 'Dublagens', 'fita']].map(([k, t, curto, ic]) => h('button', { 'aria-current': chave === k ? 'page' : null, onclick: () => ir(k) }, h('i.so-cel', icon(ic, 22)), h('span.so-pc', t), h('span.so-cel', curto)))),
    h('div.topo-fim', conversa.ligada && btn(conversa.gravando ? 'Mudo na gravação' : conversa.semMic ? 'Sem microfone' : conversa.mudo ? 'Você está mudo' : 'Falando na sala', { ic: conversa.gravando || conversa.mudo || conversa.semMic ? 'mudo' : 'microfone', kind: 'mini voz' + (conversa.gravando || conversa.mudo || conversa.semMic ? '' : ' aberta'), disabled: conversa.gravando || conversa.semMic, title: 'Ligar ou mutar seu microfone', onclick: () => { alternar(); cabecalho(); } }),
      dentro && btn('Início', { kind: 'mini so-pc', title: 'Passear pelo site sem sair da sala', onclick: () => passear('inicio') }),
      !!troca && btn('Trocar cena', { kind: 'mini so-pc', title: sala.anfitriao ? 'Largar essa cena e ir pra outra' : 'O dono da sala precisa aceitar', onclick: () => abrirCatalogo({ ja: true }) }),
      dentro && btn('Cenas', { kind: 'mini so-pc', onclick: () => abrirCatalogo() }),
      sala.codigo && sala.ativa && btn('Código ' + sala.codigo, { ic: 'link', kind: 'mini cod', title: 'Copiar o convite da sala', onclick: () => convidar() }), sala.ativa && btn('Sair', { ic: 'log-out', kind: 'mini ghost' + (fora ? '' : ' so-pc'), onclick: sair }),
      dentro && btn('', { ic: 'menu', kind: 'mini so-cel', title: 'Menu da sala', onclick: () => { const m = modal('Menu', h('div.menu-sala', [[!!troca && 'Trocar cena', 'claquete', () => abrirCatalogo({ ja: true })], ['Ver cenas', 'search', () => abrirCatalogo()], ['Mandar convite', 'upload', sala.codigo && (() => convidar())], ['Passear pelo site', 'casa', () => passear('inicio')], ['Perfil e microfone', 'microfone', () => abrirConfig()], ['Sair da sala', 'x', sair]].filter(([t, , f]) => t && f).map(([t, ic, f]) => btn(t, { ic, onclick: () => { m.close(); f(); } })))); } }),
      h('button.perfil', { onclick: () => abrirConfig(), 'aria-label': 'Perfil e microfone' }, avatar(ajustes, 46, .3))));
}
function mostrar(nova, f) {
  if (chave !== nova) { atual?.sair?.(); chave = nova; atual = f(); put(palco, atual); scrollTo(0, 0); dispatchEvent(new Event('tela')); }
  document.body.classList.toggle('livre', !!LIVRES[nova]); telaAcesa(/^(gravar|assistir|papagaio|telefone)/.test(nova));
  document.body.classList.toggle('escuro', /^(gravar|assistir|espera|papagaio|telefone)/.test(nova));
  cabecalho();
}
function porFase() {
  const s = sala.estado; if (!s) return;
  // A cena pode ainda estar carregando pra quem entrou no meio.
  if (COM_TAKES.includes(s.fase) && !sala.cena) return mostrar('espera' + s.pack?.key, telaEspera);
  // Assumir as falas de alguém muda a lista: a tela de gravar abre de novo, mas nunca no meio de uma gravação.
  const nova = s.fase + (COM_TAKES.includes(s.fase) ? s.rodada : '') + (s.fase === 'gravar' ? '.' + (sala.eu?.vezes || 0) : ''), era = chave;
  if (nova !== era && s.fase === 'gravar' && era.startsWith(`gravar${s.rodada}.`) && atual?.ocupada?.()) { setTimeout(() => { if (chave === era && sala.ativa) porFase(); }, 250); return; }
  mostrar(nova, FASES[s.fase][1]);
}
let fase = '';
sala.addEventListener('mudou', () => {
  const f = sala.estado.fase + sala.estado.rodada, trocou = f !== fase; fase = f; if (trocou) lembrarTurma(); if (trocou) fecharCatalogo();
  // Só tira a pessoa da biblioteca quando a sala anda de fase.
  if (LIVRES[chave] && !(trocou && sala.estado.fase !== 'sala')) return cabecalho();
  porFase();
});
sala.addEventListener('fim', (e) => { if (e.detail) toast(e.detail, 'erro'); history.replaceState(null, '', location.pathname); fase = ''; fecharCatalogo(); chave = ''; mostrar('inicio', inicio); });
sala.addEventListener('aviso', (e) => toast(e.detail));
sala.addEventListener('varias', ({ detail: m }) => toast(`Esse arquivo tem ${m.scenes.length} cenas. Ficou a primeira.`, '', ['Ver todas', () => abrirMeu(m)]));
// O dono ofereceu a cena direto do PC dele: quem está baixando decide.
let ofertando = false;
sala.addEventListener('oferta', async ({ detail: key }) => {
  if (ofertando) return; ofertando = true;
  try {
    const dono = sala.estado.players.find((p) => p.host)?.name || 'O dono da sala', v = Math.round((sala.eu?.prog || 0) * 100), vale = () => sala.ativa && !sala.cena && sala.estado.pack?.key === key;
    const sim = await perguntar(`${dono} quer te mandar a cena`, `Ela vem direto do PC dele. Seu download está em ${v}% e continua enquanto isso: vale o que terminar primeiro.`, 'Aceitar', 'Recusar');
    if (!vale()) return sala.cena && toast('A cena já terminou de baixar'); if (sim) { sala.pegarDoDono(); toast('Recebendo a cena de ' + dono); } else sala.recusarOferta(key);
  } finally { ofertando = false; }
});
rota.addEventListener('ir', ({ detail }) => sala.ativa && detail === 'criar' ? toast('Saia da sala pra criar uma cena') : detail === 'sala' ? porFase() : sala.ativa && detail === 'biblioteca' ? abrirCatalogo() : mostrar(detail, LIVRES[detail]));
addEventListener('perfil', cabecalho);
addEventListener('beforeunload', (e) => { if (sala.ativa && sala.modo !== 'convidado' && (sala.estado.fase !== 'sala' || sala.estado.players.length > 1)) e.preventDefault(); });

ligarBandeja(); mostrar('inicio', inicio);
const volta = sessionStorage.getItem('volta'); if (volta && !location.hash) { toast('Voltando pra sala ' + volta); entrarSala(volta, null, 8); }
const convite = location.hash.match(/^#sala=([A-Z]{5})$/i);
if (convite) { history.replaceState(null, '', location.pathname); const d = h('dialog.modal', h('header', h('h2', 'Te chamaram pra dublar')), h('div.modal-body', h('p', 'Sala ', h('b', convite[1].toUpperCase())), h('button.btn.prim.largo', { onclick: () => { d.close(); d.remove(); entrarSala(convite[1]); } }, 'Entrar na sala'))); document.body.append(d); d.showModal(); }
document.body.classList.toggle('lado-min', ajustes.ladoMin);

marcar();
// iPhone não deixa um site abrir tela cheia: lá o botão some, e virar o celular faz o mesmo.
if (celular && !document.fullscreenEnabled) document.body.classList.add('sem-cheia');
