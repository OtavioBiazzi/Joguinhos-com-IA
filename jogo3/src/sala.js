// Estado da sala. O anfitrião é quem manda; os convidados pedem e recebem o estado pronto.
import { encaixar } from './papeis.js';
import { PEER } from './config.js';
import { VERSAO, ajustes, salvar, REGRAS } from './ajustes.js';
import { fotos, capas, fotoValida, MOLDURAS } from './ui.js';
import { packs } from './banco.js';
import { limparAjuste, limparFx } from './audio.js';
import { MODOS, COM_TAKES, dubla, roteiroDe, montarTelefone, correnteDe, chaveDo } from './modos.js';
import { baixarMod, carregarCena, importar, downloads } from './mods.js';

const PREFIXO = 'dublai-v1-', LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', MAX = 8, MAX_FILA = 12, PEDACO = 128 * 1024;
const SILENCIO = 15000; // sem sinal por 15 s = caiu
const novoId = () => crypto.randomUUID().slice(0, 8);
const meuPid = () => { let p = sessionStorage.getItem('pid'); if (!p) sessionStorage.setItem('pid', p = novoId()); return p; };
// Fechou a aba e abriu outra: volta pro mesmo lugar da sala, em vez de aparecer duas vezes.
// A trava é o que diz se esse lugar já está em uso por outra aba aberta neste navegador.
let preso = '';
const prender = (pid) => preso === pid ? Promise.resolve(true) : !navigator.locks ? Promise.resolve(true) : new Promise((ok) => { navigator.locks.request('dublai-' + pid, { ifAvailable: true }, (l) => { ok(!!l); if (l) { preso = pid; return new Promise(() => {}); } }).catch(() => ok(true)); });
async function pegarLugar(cod) {
  let l = null; try { l = JSON.parse(localStorage.getItem('dublai-lugar')); } catch { /* guardado estragado */ }
  const meu = sessionStorage.getItem('pid') || (l?.cod === cod && Date.now() - l.em < 6 * 3600e3 && l.pid); if (meu && await prender(meu)) sessionStorage.setItem('pid', meu); else { sessionStorage.removeItem('pid'); await prender(meuPid()); }
}
const guardarLugar = (cod, pid) => localStorage.setItem('dublai-lugar', JSON.stringify({ cod, pid, em: Date.now() }));
const perfil = () => ({ name: ajustes.nome.slice(0, 16) || 'Dublador', bordao: ajustes.bordao, bio: ajustes.bio, capaA: ajustes.capaA, capaB: ajustes.capaB, moldura: ajustes.moldura, color: ajustes.color, face: ajustes.face, bocaFoto: ajustes.bocaFoto, bx: ajustes.bx, by: ajustes.by, bs: ajustes.bs, numeros: ajustes.numeros });
const faixa = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
const cor = (c) => /^#[0-9a-f]{6}$/i.test(c) ? c : '';
const limparPerfil = (p) => ({ bio: String(p?.bio || '').slice(0, 160), capaA: cor(p?.capaA), capaB: cor(p?.capaB), moldura: MOLDURAS.some(([k]) => k === p?.moldura) ? p.moldura : '', name: String(p?.name || 'Dublador').slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : '#ff4326', bordao: String(p?.bordao || '').slice(0, 40), face: Math.abs(p?.face | 0) % 12, bocaFoto: p?.bocaFoto !== false, bx: faixa(p?.bx, 0, 100, 50), by: faixa(p?.by, 0, 100, 70), bs: faixa(p?.bs, .15, 1.2, .5), numeros: Object.fromEntries(['cenas', 'falas', 'trofeus'].map((k) => [k, faixa(p?.numeros?.[k], 0, 99999, 0) | 0])) });
const txt = (v, n = 160) => String(v ?? '').slice(0, n);
// Pedido que veio de um convidado: só aceita cena do GameBanana e remonta os endereços aqui.
function limparPedido(k) {
  const m = k?.gb?.mod, f = k?.gb?.file; if (!m || !f || !/\.(zip|rar|7z)$/i.test(f.name)) return null;
  const thumb = (t) => /^(https:\/\/images\.gamebanana\.com\/|data:image\/jpeg;base64,)/.test(t) ? txt(t, 60000) : '', url = `https://gamebanana.com/mods/${m.id | 0}`;
  return { key: 'gb:' + (f.id | 0), sceneId: txt(k.sceneId, 300), title: txt(k.title), modTitle: txt(k.modTitle), thumb: thumb(k.thumb), author: txt(k.author, 60), url, tipo: k.tipo === 'falas' ? 'falas' : 'video', falas: k.falas | 0, papeis: k.papeis | 0, gb: { mod: { id: m.id | 0, title: txt(m.title), author: txt(m.author, 60), url, thumb: thumb(m.thumb) }, file: { id: f.id | 0, name: txt(f.name), size: faixa(f.size, 0, 1e11, 0) } } };
}

// Guarda só neste navegador os rostos de quem jogou com você, para a tela inicial.
export function lembrarTurma() {
  const eles = sala.estado?.players.filter((p) => p.id !== sala.pid) || []; if (!eles.length) return;
  const nova = eles.map((p) => ({ ...limparPerfil(p), foto: fotos.get(p.id) || '' })); salvar({ turma: [...nova, ...ajustes.turma.filter((t) => !nova.some((x) => x.name === t.name))].slice(0, 4) });
}

// Quem caiu ou recarregou a página tem alguns segundos pra voltar antes de a partida seguir sem ele.
const ESPERA = 9000, presente = (p) => p.on || Date.now() - (p.caiu || 0) < ESPERA;
let apertado = false; addEventListener('pointerdown', () => { apertado = true; }, true); for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => { apertado = false; }, true);
class Sala extends EventTarget {
  ativa = false; mexeu = new Map(); takes = new Map(); conns = new Map(); cena = null;
  get anfitriao() { return this.ativa && this.modo !== 'convidado'; }
  get eu() { return this.estado?.players.find((p) => p.id === this.pid); }
  avisar(tipo, detail) { this.dispatchEvent(new CustomEvent(tipo, { detail })); }

  iniciar(modo) {
    this.fechar(true); this.partida = (this.partida || 0) + 1;
    Object.assign(this, { ativa: true, modo, pid: meuPid(), takes: new Map(), conns: new Map(), cena: null, codigo: '' });
    this.estado = { fase: 'sala', pack: null, players: [], cast: {}, rodada: 0, fila: [], pedidos: [], modo: 'normal', roteiro: null, regras: { ...ajustes.regras }, votacao: null, versao: VERSAO }; this.avisouVersao = false;
    fotos.clear(); if (ajustes.foto) fotos.set(this.pid, ajustes.foto); capas.clear(); if (ajustes.capa) capas.set(this.pid, ajustes.capa);
    if (modo !== 'convidado') this.estado.players.push({ id: this.pid, ...perfil(), host: true, on: true, prog: 0, feitas: 0, total: 0, pronto: false });
  }
  solo() { this.iniciar('solo'); this.sync(); }

  peer(id) {
    return new Promise((ok, no) => {
      const p = new window.Peer(id, PEER); this.p = p; p.on('call', (c) => this.avisar('chamada', c));
      const t = setTimeout(() => no(new Error('O serviço de conexão não respondeu. Confira sua internet.')), 15000);
      p.on('open', () => { clearTimeout(t); ok(p); });
      p.on('error', (e) => { clearTimeout(t); no(e); if (e.type === 'peer-unavailable') this.avisar('sem-sala'); });
      // Cair do serviço de apresentação não derruba quem já está conectado; só religa.
      p.on('disconnected', () => setTimeout(() => { if (this.p === p && !p.destroyed) p.reconnect(); }, 2000));
    });
  }
  async criar() {
    for (let i = 0; i < 4; i++) {
      this.iniciar('host');
      const cod = Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => LETRAS[b % LETRAS.length]).join('');
      try {
        const p = await this.peer(PREFIXO + cod);
        this.codigo = cod; this.eu.peer = p.id; p.on('connection', (c) => this.receber(c)); this.sync(); return cod;
      } catch (e) { if (e.type !== 'unavailable-id') { this.fechar(true); throw e; } }
    }
    throw new Error('Não consegui criar a sala, tente de novo');
  }
  /** `vezes`: quem recarregou a página insiste, porque a sala pode estar trocando de dono. */
  async entrar(cod, vezes = 1) {
    cod = cod.trim().toUpperCase(); await pegarLugar(cod); this.iniciar('convidado'); this.codigo = cod; const minha = this.partida; // começou outra sala no meio da tentativa: esta desiste quieta, sem derrubar a nova
    try { await this.peer(); for (let i = 1; ; i++) { try { await this.ligar(); break; } catch (e) { if (i >= vezes || !this.ativa || minha !== this.partida) throw e; await new Promise((r) => setTimeout(r, 2500)); if (minha !== this.partida) throw e; } } sessionStorage.setItem('volta', cod); guardarLugar(cod, this.pid); } catch (e) { if (minha !== this.partida) return; this.fechar(true); throw e; }
  }
  // A sala muda de endereço a cada troca de dono. O código continua o mesmo.
  endereco(ger = this.estado?.ger) { return PREFIXO + this.codigo + (ger ? '-' + ger : ''); }
  ligar(prazo = 20000) {
    return new Promise((ok, no) => {
      const c = this.p.connect(this.endereco(), { reliable: true }); this.host = c;
      const falha = (m) => { clearTimeout(t); this.removeEventListener('sem-sala', sem); no(new Error(m)); };
      const sem = () => { this.sumiu = true; falha('Não achei nenhuma sala com esse código'); };
      const t = setTimeout(() => falha('Não consegui conectar ao anfitrião. Pode ser a rede de um de vocês.'), prazo);
      this.addEventListener('sem-sala', sem);
      c.on('open', () => { c.send({ t: 'oi', pid: this.pid, perfil: perfil(), versao: VERSAO, cena: this.cena ? this.carregando : '' }); if (ajustes.foto) c.send({ t: 'foto', foto: ajustes.foto }); if (ajustes.capa) c.send({ t: 'capa', capa: ajustes.capa }); });
      this.vigiar(c);
      c.on('data', (m) => {
        if (m?.t === 'cheia') return falha('A sala já está com 8 pessoas');
        if (m?.t === 'estado' && !c.ok) { c.ok = true; clearTimeout(t); this.removeEventListener('sem-sala', sem); this.aplicar(m); ok(); return; }
        this.aplicar(m);
      });
      c.on('close', () => { if (this.host === c && this.ativa && c.ok) this.religar(); }); c.ger = this.estado?.ger;
    });
  }
  // Cada lado manda um sinal a cada 4 s; quem some sem avisar é desconectado.
  vigiar(c) {
    let visto = Date.now(); c.on('data', () => { visto = Date.now(); });
    const t = setInterval(() => {
      if (!c.open) { if (Date.now() - visto > 30000) clearInterval(t); return; }
      if (Date.now() - visto > SILENCIO) c.close(); else c.send({ t: 'sinal' });
    }, 4000);
    c.on('close', () => clearInterval(t));
  }
  async religar() {
    // Só troca de dono se o serviço de conexão responde: aí quem caiu foi ele, e não a internet daqui.
    for (let i = 0, mudo = 0; i < 12 && this.ativa; i++) {
      this.sumiu = false;
      this.avisar('aviso', 'Conexão caiu, tentando voltar…');
      await new Promise((r) => setTimeout(r, i ? 2000 : 1000)); if (!this.ativa || this.trocando) return;
      try { await this.ligar(6000); this.reenviar(); this.avisar('aviso', 'Conexão de volta!'); return; } catch { if (this.trocando) return; if (navigator.onLine && this.p?.open && !this.p.disconnected) mudo += this.sumiu ? 2 : 1; if (mudo >= 4) return this.suceder(); }
    }
    if (this.ativa) { this.fechar(true); this.avisar('fim', 'A conexão com a sala caiu'); }
  }

  // ---------- troca de dono ----------
  herdeiro() { return this.estado?.players.find((p) => p.on && !p.host); }
  /** O dono passa a sala pra outra pessoa e continua nela como convidado. */
  async passarDono(pid) {
    if (this.modo !== 'host' || !this.conns.get(pid)?.open) return false;
    const ger = (this.estado.ger || 0) + 1; this.transmitir({ t: 'novo-dono', pid, ger }); this.modo = 'convidado'; this.trocando = true; const p = this.p, porta = this.porta; this.porta = null; this.avisar('mudou');
    await new Promise((r) => setTimeout(r, 500)); this.conns.clear(); porta?.destroy(); p.destroy(); if (!this.ativa) return false;
    try { await this.peer(); } catch { this.fechar(true); this.avisar('fim', 'A conexão caiu na troca de dono'); return false; }
    sessionStorage.setItem('volta', this.codigo); guardarLugar(this.codigo, this.pid); return this.seguir(pid, ger);
  }
  async seguir(pid, ger, saiu) {
    const s = this.estado; this.trocando = true; this.host = null; s.ger = ger; if (saiu) this.largarDono(); const novo = s.players.find((p) => p.id === pid);
    for (const p of s.players) p.host = p.id === pid; this.avisar('mudou');
    for (let i = 0; i < 9 && this.ativa && s.ger === ger; i++) {
      await new Promise((r) => setTimeout(r, i ? 1800 : 900)); if (!this.ativa) return false;
      try { await this.ligar(); this.trocando = false; this.reenviar(); this.avisar('aviso', `${this.estado.players.find((p) => p.host)?.name || 'Outra pessoa'} agora é o dono da sala`); return true; } catch { /* o novo dono ainda está abrindo */ }
    }
    if (this.ativa) { if (novo) novo.on = false; this.suceder(); } return false;
  }
  // O dono sumiu sem avisar: todos escolhem o mesmo herdeiro, o primeiro da lista que ainda estava na sala.
  // Gravando ou assistindo, as falas do dono que saiu continuam na partida, e outra pessoa pode assumir.
  largarDono() {
    const s = this.estado, dono = s.players.find((p) => p.host); if (!dono) return;
    if (['gravar', 'assistir'].includes(s.fase)) return Object.assign(dono, { host: false, on: false, caiu: Date.now() });
    s.players = s.players.filter((p) => p !== dono); for (const k in s.cast) s.cast[k] = s.cast[k].filter((x) => x !== dono.id);
  }
  suceder() {
    const s = this.estado; this.largarDono(); const h = this.herdeiro(), ger = (s.ger || 0) + 1; this.host = null;
    if (!h || (this.quedas = (this.quedas || 0) + 1) > 4) { this.fechar(true); this.avisar('fim', 'O dono da sala saiu ou a conexão caiu'); return; }
    if (h.id === this.pid) this.assumir(ger, true); else this.seguir(h.id, ger);
  }
  async assumir(ger, saiu) {
    const velho = this.p, s = this.estado; this.host = null; this.trocando = true;
    if (saiu) this.largarDono();
    let p; s.ger = ger; for (let i = 0; i < 3 && !p && this.ativa; i++) { try { p = await this.peer(this.endereco(ger)); } catch (e) {
      // Outra pessoa já assumiu esse lugar: entra na sala dela.
      if (e.type === 'unavailable-id' && saiu) { try { await this.peer(); } catch { break; } velho?.destroy(); return this.seguir(null, ger); }
      await new Promise((r) => setTimeout(r, 1500));
    } }
    if (!this.ativa) return p?.destroy(); if (!p) { this.fechar(true); this.avisar('fim', 'Não consegui assumir a sala'); return; }
    this.modo = 'host'; this.trocando = false; this.quedas = 0; velho?.destroy(); sessionStorage.removeItem('volta'); this.auto = false;
    const esperados = s.players.filter((x) => x.on && x.id !== this.pid).length; for (const x of s.players) Object.assign(x, { host: x.id === this.pid, on: x.id === this.pid, caiu: Date.now() }); this.eu.peer = p.id;
    p.on('connection', (c) => this.receber(c)); this.abrirPorta(); this.sync(); this.avisar('aviso', 'Agora você é o dono da sala');
    setTimeout(() => { if (!this.ativa || this.modo !== 'host') return; if (esperados && !this.conns.size) { this.fechar(true); this.avisar('fim', 'Sua conexão com a sala caiu. Entre de novo com o código.'); return; } if (s.fase === 'sala') s.players.filter((x) => !x.on).forEach((x) => this.tirar(x.id)); this.conferirFim(); this.conferirPapagaio(s.fase === 'papagaio'); this.conferirTelefone(); this.conferirAuto(); this.sync(); }, 20000);
  }
  // Quem entra depois só tem o código: o dono novo fica também no endereço antigo, assim que ele vagar.
  abrirPorta() {
    if (!this.ativa || this.modo !== 'host') return; const q = this.porta = new window.Peer(PREFIXO + this.codigo, PEER); let foi = false;
    q.on('connection', (c) => this.receber(c)); q.on('disconnected', () => setTimeout(() => { if (this.porta === q && !q.destroyed && foi) q.reconnect(); }, 2000)); q.on('open', () => { foi = true; });
    q.on('error', () => { if (foi || this.porta !== q) return; q.destroy(); setTimeout(() => { if (this.porta === q) this.abrirPorta(); }, 2500); });
  }

  // O que foi gravado enquanto a conexão estava fora não chegou no dono: manda de novo.
  reenviar() { if (COM_TAKES.includes(this.estado?.fase)) for (const t of this.takes.values()) if (t.pid === this.pid) this.agir({ ...t, t: 'take' }); this.avisar('voltou'); }

  // ---------- lado do anfitrião ----------
  receber(c) {
    let pid = null; this.vigiar(c);
    c.on('data', async (m) => {
      if (m?.t === 'oi' && !pid) {
        const id = String(m.pid).slice(0, 12); let p = this.estado.players.find((x) => x.id === id);
        if (id === this.pid || (!p && this.estado.players.length >= MAX)) { c.send({ t: 'cheia' }); setTimeout(() => c.close(), 500); return; }
        this.mexeu.set(id, Date.now()); pid = id; const velha = this.conns.get(pid); this.conns.set(pid, c); if (velha !== c) velha?.close();
        // Quem recarregou a página perdeu a cena da memória: volta a esperar por ele. Quem só caiu continua pronto.
        if (p) Object.assign(p, limparPerfil(m.perfil), { on: true, peer: c.peer }, 'cena' in m && { prog: m.cena && m.cena === this.chave() ? 1 : 0 });
        else this.estado.players.push({ id: pid, ...limparPerfil(m.perfil), peer: c.peer, on: true, prog: 0, feitas: 0, total: 0, pronto: false });
        this.sync(); if (m.versao !== VERSAO) { const n = limparPerfil(m.perfil).name; this.avisar('aviso', `${n} está com outra versão do site. Peça pra recarregar com Ctrl+F5.`); this.falar(pid, `Seu site está em outra versão (a da sala é ${VERSAO}). Recarregue com Ctrl+F5.`); }
        for (const [id, foto] of fotos) c.send({ t: 'foto', pid: id, foto });
        for (const [id, capa] of capas) c.send({ t: 'capa', pid: id, capa });
        for (const t of this.takes.values()) c.send({ t: 'take', ...t });
      } else if (pid && m?.t === 'sai') c.close(); else if (pid) this.tratar(pid, m, c);
    });
    c.on('close', () => {
      if (!pid || this.conns.get(pid) !== c) return;
      this.conns.delete(pid); const p = this.estado.players.find((x) => x.id === pid);
      if (!p) return;
      p.on = false; p.caiu = Date.now();
      if (this.estado.fase === 'sala') this.tirar(pid); else { this.sync(); setTimeout(() => { if (!this.ativa || p.on) return; this.conferirFim(); this.conferirPapagaio(); this.conferirTelefone(); this.conferirAuto(); if (this.estado.votacao) { this.contarVotos(); this.sync(); } }, ESPERA + 100); }
    });
  }
  tirar(pid) {
    this.estado.players = this.estado.players.filter((p) => p.id !== pid);
    for (const k in this.estado.cast) this.estado.cast[k] = this.estado.cast[k].filter((x) => x !== pid);
    const c = this.conns.get(pid); this.conns.delete(pid); if (c) { try { c.send({ t: 'tchau' }); } catch { /* já caiu */ } setTimeout(() => c.close(), 300); }
    // Ninguém fica esperando por quem saiu.
    this.contarVotos(); this.sync(); this.conferirFim(); this.conferirPapagaio(); this.conferirTelefone();
  }
  /** Alguém quer uma cena: vira a atual, entra na fila ou espera o dono responder. */
  pedirCena(p, m) {
    const s = this.estado, k = p.host ? m.pack : limparPedido(m.pack), igual = (x) => x.key === k.key && x.sceneId === k.sceneId, nao = (texto) => this.falar(p.id, texto);
    if (!k) return nao('Essa cena só existe no seu PC. Dá pra pedir as do GameBanana, ou mande o arquivo pro dono da sala importar.');
    const troca = !p.host && !!m.troca && !!s.pack;
    if (troca && igual(s.pack)) return nao('Essa já é a cena de agora');
    if (!troca) {
      const onde = s.fila.findIndex(igual);
      if (onde > 0 && p.host && m.frente) { s.fila.unshift(...s.fila.splice(onde, 1)); return this.sync(); }
      if (onde >= 0) return nao('Essa já está na fila');
      if (s.fila.length >= MAX_FILA) return nao('A fila está cheia');
      if (p.host || s.regras.filaLivre) {
        if (!s.pack && s.fase === 'sala') return this.passar(k);
        s.fila[p.host && m.frente ? 'unshift' : 'push']({ ...k, de: p.name }); if (!p.host) this.avisar('aviso', `${p.name} pôs na fila: ${k.title}`);
        return this.sync();
      }
    }
    if (s.pedidos.some(igual)) return nao('Essa cena já foi pedida');
    if (s.pedidos.length >= 8) return nao('Já tem pedido demais esperando o dono da sala');
    s.pedidos.push({ ...k, de: p.name, pid: p.id, troca }); this.sync();
  }
  /** `m.sim`: 'agora', 'fila' ou falso. */
  responderPedido(m) {
    const s = this.estado, igual = (x) => x.key === m.key && x.sceneId === m.sceneId, n = s.pedidos.findIndex(igual); if (n < 0) return;
    const naFila = s.fila.some(igual), agora = m.sim === 'agora' || (m.sim && !s.pack && s.fase === 'sala');
    if (m.sim && !agora && !naFila && s.fila.length >= MAX_FILA) return this.avisar('aviso', 'A fila está cheia. Tire uma cena dela antes de aceitar.');
    const [{ pid, troca: _, ...item }] = s.pedidos.splice(n, 1); this.falar(pid, m.sim ? `Aceitaram: ${item.title}` : `Dessa vez não rolou: ${item.title}`);
    if (agora) { s.fila = s.fila.filter((x) => !igual(x)); return this.passar(item); }
    if (m.sim && !naFila) s.fila.push(item); this.sync();
  }
  tratar(pid, m, c) {
    const s = this.estado, p = s.players.find((x) => x.id === pid); if (!p) return;
    if (m.t === 'perfil') Object.assign(p, limparPerfil(m.perfil));
    else if (m.t === 'foto') { if (m.foto && !fotoValida(m.foto)) return; if (m.foto) fotos.set(pid, m.foto); else fotos.delete(pid); this.transmitir({ t: 'foto', pid, foto: m.foto }); }
    else if (m.t === 'capa') { if (m.capa && !fotoValida(m.capa)) return; if (m.capa) capas.set(pid, m.capa); else capas.delete(pid); this.transmitir({ t: 'capa', pid, capa: m.capa }); }
    else if (m.t === 'tenho') p.tem = [...new Set([...(p.tem || []), txt(m.key, 60)])].slice(-12);
    else if (m.t === 'pedir') return this.pedirCena(p, m);
    else if (m.t === 'resposta' && p.host) return this.responderPedido(m);
    else if (m.t === 'modo' && p.host) { if (!MODOS.some(([k]) => k === m.v)) return; s.modo = m.v; }
    else if (m.t === 'tel-pronto' && s.fase === 'telefone' && s.tel.etapa === 'gravar' && m.r === s.tel.r) {
      const c = correnteDe(s.tel, pid); if (c < 0 || !this.takes.has(chaveDo(s.tel, c, m.r))) return;
      s.tel.feitos[c + ':' + m.r] = true; this.sync(); this.conferirTelefone(); return;
    }
    else if (m.t === 'regravei' && s.fase === 'assistir') s.refeito = { n: (s.refeito?.n || 0) + 1, quem: p.name };
    else if (m.t === 'ctl') { if (s.fase !== 'assistir' || !Number.isFinite(m.de)) return; const e = { t: 'ctl', v: m.v | 0, de: m.de, toca: !!m.toca, pid, quem: p.name }; this.transmitir(e); this.avisar('ctl', e); return; }
    else if (m.t === 'cobrir' || m.t === 'retomar') {
      if (!['gravar', 'assistir'].includes(s.fase) || !this.cena) return;
      // Está na sala, mas demorando: só o dono assume, e só os personagens que ainda têm fala faltando.
      const lento = m.t === 'cobrir' && pid === this.pid && m.de !== pid && s.fase === 'gravar' && s.players.find((x) => x.id === m.de && x.on && !x.pronto);
      if (lento) {
        const chars = [...new Set(this.faltamDe(lento.id).map((l) => l.char))]; if (!chars.length) return; this.passarFalas(chars, pid, lento.id);
        this.falar(lento.id, `${p.name} vai gravar as falas que faltavam de você.`); return;
      }
      const fora = m.t === 'cobrir' && s.players.find((x) => x.id === m.de && !x.on);
      const chars = m.t === 'retomar' ? this.tomadas(pid) : fora ? Object.keys(s.cast).filter((c) => s.cast[c][0] === fora.id) : []; if (chars.length) this.passarFalas(chars, pid); return;
    }
    else if (m.t === 'edicao') { if (s.fase !== 'assistir' || m.r !== s.rodada || typeof m.texto !== 'string' || m.texto.length > 4e5) return; const e = { t: 'edicao', de: pid, quem: p.name, v: m.v | 0, r: s.rodada, texto: m.texto }; this.transmitir(e, pid); if (pid !== this.pid) this.avisar('edicao', e); return; }
    else if (m.t === 'mic') p.mic = ['ok', 'bloqueado', 'erro'].includes(m.v) ? m.v : '';
    else if (m.t === 'prog-fila') { if (!s.fila.some((x) => x.key === m.key)) return; p.vindo = Object.fromEntries([...Object.entries(p.vindo || {}).filter(([k]) => k !== m.key), [txt(m.key, 60), faixa(m.v, 0, 1, 0)]].slice(-4)); }
    else if (m.t === 'mover-fila' && p.host) { const i = s.fila.findIndex((x) => x.key === m.key && x.sceneId === m.sceneId), j = i + (m.sobe ? -1 : 1); if (i < 0 || !s.fila[j]) return; [s.fila[i], s.fila[j]] = [s.fila[j], s.fila[i]]; }
    else if (m.t === 'tirar-fila' && p.host) s.fila = s.fila.filter((x) => x.key !== m.key || x.sceneId !== m.sceneId);
    else if (m.t === 'regras' && p.host) { for (const k in REGRAS) if (k in m.regras) s.regras[k] = m.regras[k]; salvar({ regras: { ...s.regras } }); }
    else if (m.t === 'voto' && s.votacao && !s.votacao.fim) { if (m.em === pid || !s.votacao.quem.includes(m.em)) return; s.votacao.votos[pid] = m.em; this.contarVotos(); }
    else if (m.t === 'prog') { if (m.key !== this.chave()) return; p.prog = m.erro ? 0 : Math.max(p.prog || 0, faixa(m.v, 0, 1, 0)); p.erro = m.erro ? String(m.erro).slice(0, 120) : ''; if (this.conferirAuto()) return; }
    else if (m.t === 'papel' && s.fase === 'papeis') {
      const alvo = pid; if (!Object.hasOwn(s.cast, m.char) || !s.players.some((x) => x.id === alvo)) return;
      // Um personagem é de uma pessoa só. Quem chegou primeiro fica, a não ser que tenha saído da sala.
      const dono = s.cast[m.char][0]; if (dono === alvo) s.cast[m.char] = []; else if (!s.players.some((x) => x.id === dono && x.on)) s.cast[m.char] = [alvo]; else return;
    } else if (m.t === 'feitas') this.mexeu.set(pid, Date.now()), p.feitas = Math.min(m.n | 0, p.total);
    else if (m.t === 'nota' && s.fase === 'papagaio' && m.r === s.pg.r && s.pg.etapa === 'ouvir') { const f = (v) => Math.round(faixa(v, 0, 100, 0)); s.pg.notas[pid] = { total: f(m.total), ritmo: f(m.ritmo), tom: f(m.tom) }; this.sync(); this.conferirPapagaio(); return; }
    else if (m.t === 'take' && COM_TAKES.includes(s.fase)) {
      if (!(m.pcm?.byteLength < 6e6)) return; this.mexeu.set(pid, Date.now());
      const t = { pid, i: m.i | 0, pcm: m.pcm, rate: Math.min(48000, Math.max(8000, m.rate | 0)), offset: Number(m.offset) || 0, fx: limparFx(m.fx), aj: limparAjuste(m.aj), cru: m.cru === true }; if (m.de && m.de !== pid && s.players.some((x) => x.id === m.de)) t.de = m.de;
      this.takes.set(pid + ':' + t.i, t); if (pid !== this.pid) this.transmitir({ t: 'take', ...t }, pid); else this.transmitir({ t: 'take', ...t }); return;
    } else if (m.t === 'voz' && COM_TAKES.includes(s.fase)) { // trocou só o efeito: a gravação já está aqui, não precisa vir de novo
      const t = this.takes.get(pid + ':' + (m.i | 0)); if (!t) return; const n = { ...t, fx: limparFx(m.fx), aj: limparAjuste(m.aj) }; this.takes.set(pid + ':' + t.i, n); this.transmitir({ t: 'voz', pid, i: t.i, fx: n.fx, aj: n.aj }, pid); return;
    } else if (m.t === 'pronto' && s.fase === 'gravar') { p.pronto = m.v !== false; this.sync(); this.conferirFim(pid); return; }
    else if (m.t === 'ver-final') { if (s.fase === 'gravar' && s.fim && (pid === s.fim || pid === this.pid)) this.irAssistir(); return; }
    else if (m.t === 'quero-mod') { this.mandarMod(c, m.key); return; }
    else if (m.t === 'recusei-cena') { if (m.key === s.pack?.key) this.avisar('aviso', `${p.name} preferiu continuar no próprio download`); return; }
    else return;
    this.sync();
  }
  conferirFim(ultimo) {
    if (this.estado?.fase !== 'gravar') return;
    const elenco = this.estado.players.filter((p) => presente(p) && p.total > 0);
    const fim = elenco.every((p) => p.pronto), sozinho = this.estado.players.filter(presente).length < 2;
    if (fim && (sozinho || !elenco.length) && !this.orfas().some((x) => x.faltam)) return this.irAssistir(); // falta fala de quem caiu: alguém ainda pode gravar no lugar
    // Todo mundo terminou: quem acabou por último (ou o dono) abre a dublagem final. Até lá ainda dá pra rever.
    const ainda = elenco.some((p) => p.id === this.estado.fim), quem = fim ? (ainda && this.estado.fim) || ultimo || this.pid : null; if (quem !== (this.estado.fim || null)) { this.estado.fim = quem; this.sync(); }
  }
  falar(pid, texto) { if (pid === this.pid) this.avisar('aviso', texto); else { const c = this.conns.get(pid); if (c?.open) c.send({ t: 'aviso', texto }); } }
  // ---------- falas de quem caiu ----------
  /** Quem está fora e ainda tem personagem: quantas falas são e quantas faltam gravar. */
  orfas() { return !this.cena || !this.estado ? [] : this.estado.players.filter((p) => !p.on).map((p) => { const l = this.linhasDe(p.id); return { p, n: l.length, faltam: l.filter((x) => !this.takes.has(p.id + ':' + x.i)).length }; }).filter((x) => x.n); }
  /** Há quantos segundos essa pessoa não grava nada. Quem o dono ainda não viu gravar começa a contar agora. */
  paradoHa(pid) { if (!this.mexeu.has(pid)) this.mexeu.set(pid, Date.now()); return (Date.now() - this.mexeu.get(pid)) / 1000; }
  faltamDe(pid) { return this.linhasDe(pid).filter((l) => !this.takes.has(pid + ':' + l.i)); }
  /** Personagens que eram desta pessoa e hoje estão com outra. */
  tomadas(pid = this.pid) { const s = this.estado; return Object.keys(s?.cobre || {}).filter((c) => s.cobre[c] === pid && s.cast[c]?.[0] !== pid); }
  /** Passa personagens pra outra pessoa com o que já foi gravado. O take guarda de quem é a voz (`de`). */
  passarFalas(chars, para, livre) { // `livre`: quem não precisa mais apertar "Terminei", porque só sobrou fala já gravada
    const s = this.estado, mexeu = new Set([para]); s.cobre ||= {};
    for (const c of chars) {
      const dono = s.cast[c][0]; mexeu.add(dono); s.cast[c] = [para]; s.cobre[c] ??= dono; if (s.cobre[c] === para) delete s.cobre[c]; // `cobre` guarda de quem o personagem era no começo
      for (const l of this.cena.lines) { const t = l.char === c && this.takes.get(dono + ':' + l.i); if (!t) continue; const n = { ...t, pid: para, de: t.de || dono }; if (n.de === para) delete n.de; this.takes.set(para + ':' + l.i, n); this.transmitir({ t: 'take', ...n }); }
    }
    for (const id of mexeu) { const p = s.players.find((x) => x.id === id); if (!p) continue; const l = this.linhasDe(id), feitas = l.filter((x) => this.takes.has(id + ':' + x.i)).length; Object.assign(p, { total: l.length, feitas, pronto: id !== para && (p.pronto || id === livre) && l.length > 0 && feitas >= l.length, vezes: (p.vezes || 0) + 1 }); }
    this.sync(); this.conferirFim();
  }
  irAssistir() { this.estado.fase = 'assistir'; this.sync(); }
  sync() { this.transmitir({ t: 'estado', estado: this.estado }); this.mudou(); }
  transmitir(m, menos) { for (const [id, c] of this.conns) if (id !== menos && c.open) c.send(m); }
  // Votação de melhor voz (opcional, nas regras da sala).
  abrirVotacao() {
    const s = this.estado, quem = s.players.filter((p) => p.total > 0).map((p) => p.id);
    if (s.regras.votar && !s.votacao && quem.length > 1) { s.votacao = { quem, votos: {}, fim: false }; this.sync(); }
  }
  contarVotos(forcar) {
    const s = this.estado, v = s.votacao, on = s.players.filter((p) => p.on); if (!v || (!forcar && on.some((p) => !v.votos[p.id]))) return;
    const n = {}; for (const x of Object.values(v.votos)) n[x] = (n[x] || 0) + 1; const top = Math.max(0, ...Object.values(n));
    v.fim = true; v.venceu = top ? Object.keys(n).filter((k) => n[k] === top) : []; if (forcar) this.sync();
  }
  itemDe(meta, scene) { return { key: meta.key, sceneId: scene.id, title: scene.title, modTitle: meta.title, thumb: scene.thumb || meta.thumb, author: meta.author, url: meta.url, tipo: scene.tipo, falas: scene.falas, papeis: scene.papeis, gb: meta.gb }; }
  escolherCena(meta, scene) { this.passar(this.itemDe(meta, scene)); }
  passarDaFila(i = 0) { const [k] = this.estado.fila.splice(i, 1); if (k) this.passar(k); }
  // Depois da primeira cena, a sala emenda sozinha: baixou pra todos, já cai nos papéis.
  /** Joga uma da fila agora. A cena de antes não se perde: vai pra fila e continua baixando. */
  trocarPela(key, sceneId) { const s = this.estado, i = s.fila.findIndex((x) => x.key === key && x.sceneId === sceneId); if (i < 0 || s.fase !== 'sala') return; const [k] = s.fila.splice(i, 1); this.passar(k, true); }
  passar(item, guardar) {
    const s = this.estado, era = s.pack, baixando = s.players.some((p) => p.on && p.prog < 1);
    if (era?.gb && s.fase === 'sala' && (guardar || baixando) && s.fila.length < MAX_FILA && ![item, ...s.fila].some((x) => x.key === era.key && x.sceneId === era.sceneId)) s.fila.unshift({ ...era, de: era.de || this.eu.name });
    this.takes.clear(); this.auto = s.rodada > 0; s.pack = item; s.players = s.players.filter(presente); s.votacao = null;
    s.fase = 'sala'; s.cast = {}; for (const p of s.players) Object.assign(p, { prog: 0, erro: '', pronto: false, feitas: 0, total: 0 });
    this.sync();
  }
  conferirAuto() {
    if (!dubla(this.estado.modo)) { this.auto = false; return false; } // Papagaio e Telefone começam quando o dono quiser
    if (!this.auto || !this.cena || !this.estado.players.filter((p) => p.on).every((p) => p.prog >= 1)) return false;
    this.auto = false; this.irPapeis(); return true;
  }
  irPapeis() {
    const s = this.estado, antes = s.cast; s.fase = 'papeis'; if (!dubla(s.modo)) s.modo = 'normal'; s.votacao = null; this.auto = false; this.takes.clear();
    s.cast = Object.fromEntries(this.cena.chars.map((c) => [c.name, antes[c.name] || []]));
    this.sync(); // começa vazio: cada um escolhe o seu
  }
  /** Só quando o dono clica. Distribuir completa os papéis vazios e encaixa quem chegou depois, mexendo o mínimo no que já escolheram; aleatório sorteia tudo de novo.
   *  Devolve os nomes de quem ficou sem papel. */
  distribuir(aleatorio) {
    const s = this.estado, on = s.players.filter((p) => p.on); if (s.fase !== 'papeis' || !this.cena || !on.length) return [];
    const chars = [...this.cena.chars], ps = on.map((p) => ({ id: p.id, n: 0 }));
    if (aleatorio) { for (const l of [chars, ps]) for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } for (const c of chars) s.cast[c.name] = []; }
    else { chars.sort((a, b) => b.falas - a.falas); for (const c of chars) { const p = ps.find((x) => x.id === s.cast[c.name][0]); if (p) p.n += c.falas; else s.cast[c.name] = []; } }
    for (const c of chars) if (!s.cast[c.name].length) { const p = ps.reduce((a, b) => b.n < a.n ? b : a); s.cast[c.name] = [p.id]; p.n += c.falas; }
    encaixar(s.cast, chars, on.map((p) => p.id)); this.sync();
    return on.filter((p) => !this.linhasDe(p.id).length).map((p) => p.name);
  }
  irGravar() {
    const s = this.estado; this.mexeu.clear(); for (const p of s.players) this.mexeu.set(p.id, Date.now()); s.fase = 'gravar'; s.refeito = null; s.cobre = {}; s.fim = null; s.rodada++; this.takes.clear();
    for (const p of s.players) Object.assign(p, { pronto: false, feitas: 0, total: this.linhasDe(p.id).length });
    // O sorteio é do dono e vai junto com o estado: todo mundo vê o mesmo roteiro.
    s.roteiro = roteiroDe(s.modo, this.cena.lines, (l) => s.cast[l.char]?.length);
    this.sync();
  }
  // ---------- Telefone sem fio: cada um imita quem veio antes ----------
  irTelefone() {
    const s = this.estado, ids = s.players.filter((p) => p.on).map((p) => p.id); if (ids.length < 3 || !this.cena) return;
    s.fase = 'telefone'; s.modo = 'telefone'; s.rodada++; s.votacao = null; this.takes.clear(); s.tel = montarTelefone(ids, this.cena.lines); this.sync();
  }
  /** Todos gravaram (ou o dono mandou seguir): as correntes andam um lugar. */
  conferirTelefone(forcar) {
    const s = this.estado, g = s?.tel; if (s?.fase !== 'telefone' || g.etapa !== 'gravar') return;
    const falta = s.players.some((p) => presente(p) && correnteDe(g, p.id) >= 0 && !g.feitos[correnteDe(g, p.id) + ':' + g.r]); if (falta && !forcar) return;
    if (g.r + 1 < g.ordem.length) g.r++; else g.etapa = 'ouvir'; this.sync();
  }
  irCorrente(c) { const g = this.estado.tel; if (g?.etapa !== 'ouvir' || !(c in g.falas)) return; g.c = c; this.sync(); }
  // ---------- Papagaio: todo mundo imita a mesma fala ----------
  irPapagaio(quantas = ajustes.falasPapagaio) {
    const s = this.estado, boas = this.cena.lines.filter((l) => l.dur > .5 && l.dur < 7), ls = (boas.length ? boas : this.cena.lines).map((l) => l.i).sort(() => Math.random() - .5).slice(0, quantas);
    s.fase = 'papagaio'; s.modo = 'papagaio'; s.rodada++; s.votacao = null; this.takes.clear(); s.pg = { falas: ls, r: 0, etapa: 'ouvir', notas: {}, soma: {} }; this.sync();
  }
  conferirPapagaio(forcar) {
    const s = this.estado, g = s.pg; if (s.fase !== 'papagaio' || g.etapa !== 'ouvir') return;
    if (!forcar && !s.players.filter(presente).every((p) => g.notas[p.id])) return;
    for (const [id, n] of Object.entries(g.notas)) g.soma[id] = (g.soma[id] || 0) + n.total;
    g.etapa = 'mostrar'; this.sync();
  }
  seguirPapagaio() { const g = this.estado.pg; if (g?.etapa !== 'mostrar') return; this.takes.clear(); if (g.r + 1 >= g.falas.length) g.etapa = 'fim'; else { g.r++; g.etapa = 'ouvir'; g.notas = {}; } this.sync(); }
  acabarPapagaio() { this.takes.clear(); this.estado.pg.etapa = 'fim'; this.sync(); }
  voltarSala() { this.estado.fase = 'sala'; this.estado.players.filter((p) => !p.on).forEach((p) => this.tirar(p.id)); this.takes.clear(); this.sync(); }
  play(versao) { const m = { t: 'play', versao }; this.transmitir(m); this.avisar('play', m); }
  async mandarMod(c, key) { if (c.mandando === key) return; c.mandando = key; try { await this.mandarAgora(c, key); } finally { c.mandando = null; } }
  async mandarAgora(c, key) {
    // Se o dono ainda está baixando, espera ele terminar pra repassar.
    let blob; while (!(blob = await packs.file(key))) { if (!c.open || key !== this.estado?.pack?.key) return; await new Promise((r) => setTimeout(r, 1000)); }
    const meta = await packs.get(key); if (key !== this.estado?.pack?.key) return;
    const n = Math.ceil(blob.size / PEDACO), { scenes, ...m } = meta; c.send({ t: 'mod-ini', key, n, meta: m });
    for (let i = 0; i < n && c.open; i++) {
      while (c.open && (c.dataChannel?.bufferedAmount > 2e6 || c._buffer?.length > 100)) await new Promise((r) => setTimeout(r, 30));
      c.send({ t: 'mod', key, i, data: await blob.slice(i * PEDACO, (i + 1) * PEDACO).arrayBuffer() });
    }
  }

  // ---------- lado do convidado ----------
  aplicar(m) {
    if (!m || !this.ativa) return;
    if (m.t === 'estado') {
      const nova = m.estado.rodada !== this.estado.rodada || !COM_TAKES.includes(m.estado.fase);
      if (nova) this.takes.clear();
      this.estado = m.estado; this.mudou();
    } else if (m.t === 'take') this.takes.set(m.pid + ':' + m.i, m);
    else if (m.t === 'voz') { const k = m.pid + ':' + m.i, t = this.takes.get(k); if (t) this.takes.set(k, { ...t, fx: m.fx, aj: m.aj }); }
    else if (m.t === 'foto') { if (fotoValida(m.foto)) fotos.set(m.pid, m.foto); else fotos.delete(m.pid); this.avisar('mudou'); }
    else if (m.t === 'capa') { if (fotoValida(m.capa)) capas.set(m.pid, m.capa); else capas.delete(m.pid); this.avisar('mudou'); }
    else if (m.t === 'play') this.avisar('play', m);
    else if (m.t === 'ctl') this.avisar('ctl', m);
    else if (m.t === 'edicao') this.avisar('edicao', m);
    else if (m.t === 'aviso') this.avisar('aviso', txt(m.texto));
    else if (m.t === 'oferta') { if (m.key === this.estado.pack?.key && !this.cena) this.avisar('oferta', m.key); }
    else if (m.t === 'novo-dono') { if (m.pid === this.pid) this.assumir(m.ger, m.saiu); else this.seguir(m.pid, m.ger, m.saiu); }
    else if (m.t === 'tchau') { this.fechar(true); this.avisar('fim', 'O anfitrião encerrou sua conexão'); }
    else if (m.t === 'mod-ini') { if (m.key === this.estado.pack?.key && !this.cena) this.chegando = { ...m, partes: [], n0: 0 }; }
    else if (m.t === 'mod' && this.chegando?.key === m.key) {
      const g = this.chegando; g.partes[m.i] = m.data; g.n0++;
      if (g.n0 % 8 === 0) this.prog(g.n0 / g.n);
      if (g.n0 === g.n) { this.chegando = null; importar(new Blob(g.partes), g.meta).then(() => { downloads.lista.find((x) => x.key === g.key)?.cancelar(); if (!this.cena && g.key === this.estado?.pack?.key) this.carregar(); }, (e) => this.prog(0, e.message)); }
    }
  }

  // ---------- comum ----------
  /** Devolve false se não deu pra mandar (conexão caída). */
  agir(m) { if (!this.ativa) return false; if (this.anfitriao) this.tratar(this.pid, m); else if (this.host?.open) this.host.send(m); else return false; return true; }
  chave() { const p = this.estado?.pack; return p ? p.key + '|' + p.sceneId : ''; }
  prog(v, erro = '') { this.agir({ t: 'prog', key: this.chave(), v, erro }); }
  linhasDe(pid) { return (this.cena?.lines || []).filter((l) => this.estado.cast[l.char]?.includes(pid)); }
  /** Nomes dos personagens que a pessoa está dublando, na ordem da cena. */
  papeisDe(pid) { return Object.keys(this.estado?.cast || {}).filter((c) => this.estado.cast[c].includes(pid)).join(', '); }
  // Papel com mais de um dublador gera mais de uma versão da cena.
  get versoes() { return Math.max(1, ...Object.values(this.estado.cast).map((l) => l.length)); }
  ator(char, versao) { const l = this.estado.cast[char] || []; return l.length ? l[versao % l.length] : null; }
  take(linha, versao) { const a = this.ator(linha.char, versao); return a && this.takes.get(a + ':' + linha.i) || null; }
  /** De quem é a voz desta fala: quem gravou, mesmo que outra pessoa tenha assumido o personagem depois. */
  quemFala(linha, versao) { const de = this.take(linha, versao)?.de; return de && this.estado.players.some((p) => p.id === de) ? de : this.ator(linha.char, versao); }
  mudou() {
    for (const k of this.puxando || []) this.soltarDownload(k); // saiu da fila: para de baixar
    if (this.carregando && this.chave() !== this.carregando) this.soltarDownload(this.carregando.split('|')[0]);
    if (!this.estado.pack && this.carregando) { this.carregando = null; this.cena?.liberar(); this.cena = null; }
    if (this.estado.pack && this.chave() !== this.carregando) this.carregar();
    this.redesenhar(); this.adiantar();
  }
  // Redesenhar no meio de um clique faz o botão sumir debaixo do mouse: espera soltar (no máximo um instante).
  redesenhar() { if (!apertado) return this.avisar('mudou'); if (this.espera) return; const ir = () => { clearTimeout(this.espera); this.espera = null; removeEventListener('pointerup', solto); if (this.ativa) this.avisar('mudou'); }, solto = () => setTimeout(ir, 0); this.espera = setTimeout(ir, 700); addEventListener('pointerup', solto); }
  // ---------- download travado ----------
  /** Larga os servidores de agora e tenta outros, sem perder o que já baixou. */
  trocarServidor() { const key = this.estado?.pack?.key, d = downloads.lista.find((x) => x.key === key); if (d) d.trocar(); else if (!this.cena) { this.chegando = null; this.carregar(); } }
  /** Pede a cena direto pro dono da sala. O download normal continua: vale o que chegar primeiro. */
  pegarDoDono() { if (this.host?.open && !this.cena) this.host.send({ t: 'quero-mod', key: this.estado.pack.key }); }
  /** Oferece: a cena só vai se a pessoa aceitar. */
  mandarPara(pid) { const c = this.conns.get(pid), key = this.estado?.pack?.key; if (c?.open && key) c.send({ t: 'oferta', key }); }
  recusarOferta(key) { this.semDono = key; this.agir({ t: 'recusei-cena', key }); }
  vigiarDownload(chave) {
    let v = -1, desde = Date.now(), pediu = false; const fila = setInterval(() => {
      if (!this.ativa || this.chave() !== chave || this.cena) return clearInterval(fila);
      const key = this.estado.pack.key, d = downloads.lista.find((x) => x.key === key), agora = this.chegando ? this.chegando.n0 : d?.v || 0; if (agora - v > (this.chegando || agora >= .9 ? 0 : .01)) { v = agora; desde = Date.now(); return; }
      if (Date.now() - desde < 12000) return; desde = Date.now(); d?.trocar();
      if (!pediu && this.semDono !== key && this.modo === 'convidado' && this.estado.players.find((p) => p.host)?.prog >= 1) { pediu = true; this.pegarDoDono(); }
    }, 1500);
  }
  // A sala desistiu dessa cena: para de baixar, a não ser que ela ainda esteja na fila ou tenha sido baixada por fora.
  soltarDownload(key) {
    if (this.chegando?.key === key) this.chegando = null; if (this.estado.pack?.key === key || this.estado.fila.some((x) => x.key === key)) return;
    const d = downloads.lista.find((x) => x.key === key); if (d && !d.avulso) d.cancelar();
  }
  cancelarCena() { const s = this.estado; if (!s?.pack || s.fase !== 'sala') return; this.auto = false; s.pack = null; for (const p of s.players) Object.assign(p, { prog: 0, erro: '' }); this.sync(); }
  // As próximas da fila vão baixando desde já, duas por vez, sem esperar a cena atual.
  adiantar() { this.puxando ||= new Set(); this.falhou ||= new Set(); for (let i = this.puxadores || 0; i < 2; i++) this.puxar(); }
  quer(key) { return this.estado?.pack?.key === key || !!this.estado?.fila.some((x) => x.key === key); }
  async puxar() {
    this.puxadores = (this.puxadores || 0) + 1;
    try {
      for (let k; this.ativa && (k = this.estado.fila.slice(0, 3).find((x) => x.gb && !this.falhou.has(x.key) && !this.puxando.has(x.key) && !this.eu?.tem?.includes(x.key)));) {
        this.puxando.add(k.key); try { let ult = 0; if (!await packs.get(k.key) && this.quer(k.key)) await baixarMod(k.gb.mod, k.gb.file, (v) => { if (this.ativa && v - ult > .04) { ult = v; this.agir({ t: 'prog-fila', key: k.key, v }); } }); if (this.ativa && this.quer(k.key)) this.agir({ t: 'tenho', key: k.key }); } catch { if (this.quer(k.key)) this.falhou.add(k.key); }
        if (this.modo === 'convidado') await new Promise((r) => setTimeout(r, 800)); this.puxando.delete(k.key);
      }
    } finally { this.puxadores--; }
  }
  async carregar() {
    const chave = this.carregando = this.chave(), { key, sceneId, gb } = this.estado.pack;
    this.cena?.liberar(); this.cena = null;
    const valido = () => this.ativa && this.chave() === chave; this.vigiarDownload(chave);
    try {
      if (!await packs.get(key)) {
        if (!gb) { this.prog(.01); this.host?.send({ t: 'quero-mod', key }); return; }
        let ult = 0;
        try { await baixarMod(gb.mod, gb.file, (v) => { if (valido() && v - ult > .03) { ult = v; this.prog(Math.max(.01, v * .97)); } }); }
        catch (e) { if (e.name === 'AbortError' && this.modo === 'convidado') return; if (this.modo !== 'convidado') throw e; if (valido()) this.host?.send({ t: 'quero-mod', key }); return; }
      }
      if (!valido()) return;
      const cena = await carregarCena(key, sceneId);
      if (!valido() || this.cena) { cena.liberar(); return; }
      this.cena = cena; if (!sceneId) await this.revelar(key, cena); this.prog(1); this.avisar('mudou'); this.adiantar();
    } catch (e) { console.error(e); if (valido()) this.prog(0, e.message); }
  }
  // A cena entrou sem ninguém saber o que tinha dentro (.rar). Agora o dono conta pra sala as vozes e as falas.
  async revelar(key, cena) {
    if (this.modo === 'convidado') return; const meta = await packs.get(key), k = this.estado.pack; if (k?.key !== key || k.sceneId) return;
    k.falas = cena.lines.length; k.papeis = cena.chars.length; k.tipo = cena.tipo; this.sync();
    if (meta?.scenes.length > 1) this.avisar('varias', meta);
  }
  novoPerfil() { if (this.ativa) { this.agir({ t: 'perfil', perfil: perfil() }); this.agir({ t: 'foto', foto: ajustes.foto }); this.agir({ t: 'capa', capa: ajustes.capa }); } }
  link() { return location.origin + location.pathname + '#sala=' + this.codigo; }
  // O dono foi embora: a sala continua com outra pessoa. Sem mais ninguém, acaba.
  despedir() { const h = this.herdeiro(); this.transmitir(h ? { t: 'novo-dono', pid: h.id, ger: (this.estado.ger || 0) + 1, saiu: true } : { t: 'tchau' }); return !!h; }
  fechar(quieto) {
    sessionStorage.removeItem('volta'); // só sobra se a página foi recarregada no meio da sala
    if (this.modo === 'host') this.despedir(); else if (this.host?.open) this.host.send({ t: 'sai' });
    this.ativa = false; this.carregando = null; this.chegando = null; this.cena?.liberar(); this.cena = null; this.takes.clear();
    const p = this.p; this.p = null; this.host = null; const q = this.porta; this.porta = null; this.trocando = false; this.quedas = 0; if (p) setTimeout(() => { p.destroy(); q?.destroy(); }, 300);
    this.conns.clear(); this.estado = null; if (!quieto) this.avisar('fim');
  }
}
export const sala = new Sala();
// Fechou a aba: avisa os outros na hora.
addEventListener('pagehide', () => { if (sala.host?.open) sala.host.send({ t: 'sai' }); if (sala.ativa && sala.modo === 'host' && sala.despedir()) { sessionStorage.setItem('volta', sala.codigo); } });
