// Estado da sala. O anfitrião é quem manda; os convidados pedem e recebem o estado pronto.
import { PEER } from './config.js';
import { ajustes, salvar, REGRAS } from './ajustes.js';
import { fotos, fotoValida } from './ui.js';
import { packs } from './banco.js';
import { limparAjuste } from './audio.js';
import { baixarMod, carregarCena, importar, downloads } from './mods.js';

const PREFIXO = 'dublai-v1-', LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', MAX = 8, PEDACO = 128 * 1024;
const SILENCIO = 15000; // sem sinal por 15 s = caiu
const novoId = () => crypto.randomUUID().slice(0, 8);
const meuPid = () => { let p = sessionStorage.getItem('pid'); if (!p) sessionStorage.setItem('pid', p = novoId()); return p; };
const perfil = () => ({ name: ajustes.nome.slice(0, 16) || 'Dublador', bordao: ajustes.bordao, color: ajustes.color, face: ajustes.face, bocaFoto: ajustes.bocaFoto, bx: ajustes.bx, by: ajustes.by, bs: ajustes.bs, numeros: ajustes.numeros });
const faixa = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d;
const limparPerfil = (p) => ({ name: String(p?.name || 'Dublador').slice(0, 16), color: /^#[0-9a-f]{6}$/i.test(p?.color) ? p.color : '#ff4326', bordao: String(p?.bordao || '').slice(0, 40), face: Math.abs(p?.face | 0) % 12, bocaFoto: p?.bocaFoto !== false, bx: faixa(p?.bx, 0, 100, 50), by: faixa(p?.by, 0, 100, 70), bs: faixa(p?.bs, .15, 1.2, .5), numeros: Object.fromEntries(['cenas', 'falas', 'trofeus'].map((k) => [k, faixa(p?.numeros?.[k], 0, 99999, 0) | 0])) });
const txt = (v, n = 160) => String(v ?? '').slice(0, n);
// Pedido que veio de um convidado: só aceita cena do GameBanana e remonta os endereços aqui.
function limparPedido(k) {
  const m = k?.gb?.mod, f = k?.gb?.file; if (!m || !f || !/\.(zip|rar|7z)$/i.test(f.name)) return null;
  const thumb = (t) => /^(https:\/\/images\.gamebanana\.com\/|data:image\/jpeg;base64,)/.test(t) ? txt(t, 60000) : '', url = `https://gamebanana.com/mods/${m.id | 0}`;
  return { key: 'gb:' + (f.id | 0), sceneId: txt(k.sceneId, 300), title: txt(k.title), modTitle: txt(k.modTitle), thumb: thumb(k.thumb), author: txt(k.author, 60), url, tipo: k.tipo === 'falas' ? 'falas' : 'video', falas: k.falas | 0, papeis: k.papeis | 0, gb: { mod: { id: m.id | 0, title: txt(m.title), author: txt(m.author, 60), url, thumb: thumb(m.thumb) }, file: { id: f.id | 0, name: txt(f.name), size: f.size | 0 } } };
}

// Guarda só neste navegador os rostos de quem jogou com você, para a tela inicial.
export function lembrarTurma() {
  const eles = sala.estado?.players.filter((p) => p.id !== sala.pid) || []; if (!eles.length) return;
  const nova = eles.map((p) => ({ ...limparPerfil(p), foto: fotos.get(p.id) || '' })); salvar({ turma: [...nova, ...ajustes.turma.filter((t) => !nova.some((x) => x.name === t.name))].slice(0, 4) });
}

let apertado = false; addEventListener('pointerdown', () => { apertado = true; }, true); for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, () => { apertado = false; }, true);
class Sala extends EventTarget {
  ativa = false; takes = new Map(); conns = new Map(); cena = null;
  get anfitriao() { return this.ativa && this.modo !== 'convidado'; }
  get eu() { return this.estado?.players.find((p) => p.id === this.pid); }
  avisar(tipo, detail) { this.dispatchEvent(new CustomEvent(tipo, { detail })); }

  iniciar(modo) {
    this.fechar(true);
    Object.assign(this, { ativa: true, modo, pid: meuPid(), takes: new Map(), conns: new Map(), cena: null, codigo: '' });
    this.estado = { fase: 'sala', pack: null, players: [], cast: {}, rodada: 0, fila: [], pedidos: [], regras: { ...ajustes.regras }, votacao: null };
    fotos.clear(); if (ajustes.foto) fotos.set(this.pid, ajustes.foto);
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
  async entrar(cod) {
    cod = cod.trim().toUpperCase(); this.iniciar('convidado'); this.codigo = cod;
    try { await this.peer(); await this.ligar(); } catch (e) { this.fechar(true); throw e; }
  }
  ligar() {
    return new Promise((ok, no) => {
      const c = this.p.connect(PREFIXO + this.codigo, { reliable: true }); this.host = c;
      const falha = (m) => { clearTimeout(t); this.removeEventListener('sem-sala', sem); no(new Error(m)); };
      const sem = () => falha('Não achei nenhuma sala com esse código');
      const t = setTimeout(() => falha('Não consegui conectar ao anfitrião. Pode ser a rede de um de vocês.'), 20000);
      this.addEventListener('sem-sala', sem);
      c.on('open', () => { c.send({ t: 'oi', pid: this.pid, perfil: perfil() }); if (ajustes.foto) c.send({ t: 'foto', foto: ajustes.foto }); });
      this.vigiar(c);
      c.on('data', (m) => {
        if (m?.t === 'cheia') return falha('A sala já está com 8 pessoas');
        if (m?.t === 'estado' && !c.ok) { c.ok = true; clearTimeout(t); this.removeEventListener('sem-sala', sem); this.aplicar(m); ok(); return; }
        this.aplicar(m);
      });
      c.on('close', () => { if (this.host === c && this.ativa && c.ok) this.religar(); });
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
    for (let i = 0; i < 4 && this.ativa; i++) {
      this.avisar('aviso', 'Conexão caiu, tentando voltar…');
      await new Promise((r) => setTimeout(r, 2500));
      try { await this.ligar(); this.avisar('aviso', 'Conexão de volta!'); return; } catch { /* tenta de novo */ }
    }
    if (this.ativa) { this.fechar(true); this.avisar('fim', 'O anfitrião saiu ou a conexão caiu'); }
  }

  // ---------- lado do anfitrião ----------
  receber(c) {
    let pid = null; this.vigiar(c);
    c.on('data', async (m) => {
      if (m?.t === 'oi' && !pid) {
        const id = String(m.pid).slice(0, 12); let p = this.estado.players.find((x) => x.id === id);
        if (id === this.pid || (!p && this.estado.players.length >= MAX)) { c.send({ t: 'cheia' }); setTimeout(() => c.close(), 500); return; }
        pid = id; const velha = this.conns.get(pid); this.conns.set(pid, c); if (velha !== c) velha?.close();
        if (p) Object.assign(p, limparPerfil(m.perfil), { on: true, peer: c.peer });
        else this.estado.players.push({ id: pid, ...limparPerfil(m.perfil), peer: c.peer, on: true, prog: 0, feitas: 0, total: 0, pronto: false });
        this.sync();
        for (const [id, foto] of fotos) c.send({ t: 'foto', pid: id, foto });
        for (const t of this.takes.values()) c.send({ t: 'take', ...t });
      } else if (pid && m?.t === 'sai') c.close(); else if (pid) this.tratar(pid, m, c);
    });
    c.on('close', () => {
      if (!pid || this.conns.get(pid) !== c) return;
      this.conns.delete(pid); const p = this.estado.players.find((x) => x.id === pid);
      if (!p) return;
      p.on = false;
      if (this.estado.fase === 'sala') this.tirar(pid); else { this.sync(); this.conferirFim(); this.conferirPapagaio(); this.conferirAuto(); if (this.estado.votacao) { this.contarVotos(); this.sync(); } }
    });
  }
  tirar(pid) {
    this.estado.players = this.estado.players.filter((p) => p.id !== pid);
    for (const k in this.estado.cast) this.estado.cast[k] = this.estado.cast[k].filter((x) => x !== pid);
    const c = this.conns.get(pid); this.conns.delete(pid); if (c) { try { c.send({ t: 'tchau' }); } catch { /* já caiu */ } setTimeout(() => c.close(), 300); }
    this.sync(); this.conferirFim();
  }
  tratar(pid, m, c) {
    const s = this.estado, p = s.players.find((x) => x.id === pid); if (!p) return;
    if (m.t === 'perfil') Object.assign(p, limparPerfil(m.perfil));
    else if (m.t === 'foto') { if (m.foto && !fotoValida(m.foto)) return; if (m.foto) fotos.set(pid, m.foto); else fotos.delete(pid); this.transmitir({ t: 'foto', pid, foto: m.foto }); }
    else if (m.t === 'tenho') p.tem = [...new Set([...(p.tem || []), txt(m.key, 60)])].slice(-12);
    else if (m.t === 'pedir') { const k = p.host ? m.pack : limparPedido(m.pack), troca = !p.host && !!m.troca && !!s.pack; if (!k || (!troca && s.fila.length >= 12 || s.fila.some((x) => x.key === k.key && x.sceneId === k.sceneId))) return; if (troca && s.pack.key === k.key && s.pack.sceneId === k.sceneId) { this.falar(pid, 'Essa já é a cena de agora'); return; } if (!troca && (p.host || s.regras.filaLivre)) { if (!s.pack && s.fase === 'sala') { this.passar(k); return; } s.fila[p.host && m.frente ? 'unshift' : 'push']({ ...k, de: p.name }); if (!p.host) this.avisar('aviso', `${p.name} pôs na fila: ${k.title}`); } else if (s.pedidos.some((x) => x.key === k.key && x.sceneId === k.sceneId)) { this.falar(pid, 'Essa cena já foi pedida'); return; } else if (s.pedidos.length >= 8) { this.falar(pid, 'Já tem pedido demais esperando o dono da sala'); return; } else if (s.pedidos.length < 8 && !s.pedidos.some((x) => x.key === k.key && x.sceneId === k.sceneId)) s.pedidos.push({ ...k, de: p.name, pid, troca }); else return; }
    else if (m.t === 'resposta' && p.host) { const n = s.pedidos.findIndex((x) => x.key === m.key && x.sceneId === m.sceneId), [k] = n < 0 ? [] : s.pedidos.splice(n, 1); if (!k) return; this.falar(k.pid, m.sim ? `Aceitaram: ${k.title}` : `Dessa vez não rolou: ${k.title}`); if (m.sim === 'agora' || (m.sim && !s.pack && s.fase === 'sala')) { const { pid: _, troca: _t, ...item } = k; s.fila = s.fila.filter((x) => x.key !== k.key || x.sceneId !== k.sceneId); this.passar(item); return; } if (m.sim && s.fila.length < 12) { const { pid: _, troca: _t, ...item } = k; if (!s.fila.some((x) => x.key === k.key && x.sceneId === k.sceneId)) s.fila.push(item); } }
    else if (m.t === 'regravei' && s.fase === 'assistir') s.refeito = { n: (s.refeito?.n || 0) + 1, quem: p.name };
    else if (m.t === 'edicao') { if (s.fase !== 'assistir' || m.r !== s.rodada || typeof m.texto !== 'string' || m.texto.length > 4e5) return; const e = { t: 'edicao', de: pid, quem: p.name, v: m.v | 0, r: s.rodada, texto: m.texto }; this.transmitir(e, pid); if (pid !== this.pid) this.avisar('edicao', e); return; }
    else if (m.t === 'mic') p.mic = ['ok', 'bloqueado', 'erro'].includes(m.v) ? m.v : '';
    else if (m.t === 'prog-fila') { if (!s.fila.some((x) => x.key === m.key)) return; p.vindo = Object.fromEntries([...Object.entries(p.vindo || {}).filter(([k]) => k !== m.key), [txt(m.key, 60), faixa(m.v, 0, 1, 0)]].slice(-4)); }
    else if (m.t === 'tirar-fila' && p.host) s.fila.splice(m.i, 1);
    else if (m.t === 'regras' && p.host) { for (const k in REGRAS) if (k in m.regras) s.regras[k] = m.regras[k]; salvar({ regras: { ...s.regras } }); }
    else if (m.t === 'voto' && s.votacao && !s.votacao.fim) { if (m.em === pid || !s.votacao.quem.includes(m.em)) return; s.votacao.votos[pid] = m.em; this.contarVotos(); }
    else if (m.t === 'prog') { if (m.key !== this.chave()) return; p.prog = m.erro ? 0 : Math.max(p.prog || 0, faixa(m.v, 0, 1, 0)); p.erro = m.erro ? String(m.erro).slice(0, 120) : ''; if (this.conferirAuto()) return; }
    else if (m.t === 'papel' && s.fase === 'papeis') {
      const alvo = pid; if (!Object.hasOwn(s.cast, m.char) || !s.players.some((x) => x.id === alvo)) return;
      // Um personagem é de uma pessoa só. Quem chegou primeiro fica, a não ser que tenha saído da sala.
      const dono = s.cast[m.char][0]; if (dono === alvo) s.cast[m.char] = []; else if (!s.players.some((x) => x.id === dono && x.on)) s.cast[m.char] = [alvo]; else return;
    } else if (m.t === 'feitas') p.feitas = m.n | 0;
    else if (m.t === 'nota' && s.fase === 'papagaio' && m.r === s.pg.r && s.pg.etapa === 'ouvir') { const f = (v) => Math.round(faixa(v, 0, 100, 0)); s.pg.notas[pid] = { total: f(m.total), ritmo: f(m.ritmo), tom: f(m.tom) }; this.sync(); this.conferirPapagaio(); return; }
    else if (m.t === 'take' && ['gravar', 'papagaio', 'assistir'].includes(s.fase)) {
      if (!(m.pcm?.byteLength < 6e6)) return;
      const t = { pid, i: m.i | 0, pcm: m.pcm, rate: Math.min(48000, Math.max(8000, m.rate | 0)), offset: Number(m.offset) || 0, fx: String(m.fx || ''), aj: limparAjuste(m.aj) };
      this.takes.set(pid + ':' + t.i, t); if (pid !== this.pid) this.transmitir({ t: 'take', ...t }, pid); else this.transmitir({ t: 'take', ...t }); return;
    } else if (m.t === 'pronto' && s.fase === 'gravar') { p.pronto = true; this.sync(); this.conferirFim(); return; }
    else if (m.t === 'quero-mod') { this.mandarMod(c, m.key); return; }
    else return;
    this.sync();
  }
  conferirFim() {
    if (this.estado?.fase !== 'gravar') return;
    const elenco = this.estado.players.filter((p) => p.on && p.total > 0);
    if (elenco.every((p) => p.pronto)) this.irAssistir();
  }
  falar(pid, texto) { if (pid === this.pid) this.avisar('aviso', texto); else { const c = this.conns.get(pid); if (c?.open) c.send({ t: 'aviso', texto }); } }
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
  passar(item) {
    const s = this.estado; this.takes.clear(); this.auto = s.rodada > 0; s.pack = item; s.votacao = null;
    s.fase = 'sala'; s.cast = {}; for (const p of s.players) Object.assign(p, { prog: 0, erro: '', pronto: false, feitas: 0, total: 0 });
    this.sync();
  }
  conferirAuto() {
    if (!this.auto || !this.cena || !this.estado.players.filter((p) => p.on).every((p) => p.prog >= 1)) return false;
    this.auto = false; this.irPapeis(); return true;
  }
  irPapeis() {
    const s = this.estado, antes = s.cast; s.fase = 'papeis'; s.votacao = null; this.auto = false; this.takes.clear();
    s.cast = Object.fromEntries(this.cena.chars.map((c) => [c.name, antes[c.name] || []]));
    this.sync(); // começa vazio: cada um escolhe o seu
  }
  /** Só quando o dono clica. Distribuir completa os papéis vazios sem mexer no que já escolheram; aleatório sorteia tudo de novo. */
  distribuir(aleatorio) {
    const s = this.estado, on = s.players.filter((p) => p.on); if (s.fase !== 'papeis' || !this.cena || !on.length) return;
    const chars = [...this.cena.chars], ps = on.map((p) => ({ id: p.id, n: 0 }));
    if (aleatorio) { for (const l of [chars, ps]) for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } for (const c of chars) s.cast[c.name] = []; }
    else { chars.sort((a, b) => b.falas - a.falas); for (const c of chars) { const p = ps.find((x) => x.id === s.cast[c.name][0]); if (p) p.n += c.falas; else s.cast[c.name] = []; } }
    for (const c of chars) if (!s.cast[c.name].length) { const p = ps.reduce((a, b) => b.n < a.n ? b : a); s.cast[c.name] = [p.id]; p.n += c.falas; }
    this.sync();
  }
  irGravar() {
    const s = this.estado; s.fase = 'gravar'; s.refeito = null; s.rodada++; this.takes.clear();
    for (const p of s.players) Object.assign(p, { pronto: false, feitas: 0, total: this.linhasDe(p.id).length });
    this.sync();
  }
  // ---------- Papagaio: todo mundo imita a mesma fala ----------
  irPapagaio(quantas = ajustes.falasPapagaio) {
    const s = this.estado, boas = this.cena.lines.filter((l) => l.dur > .5 && l.dur < 7), ls = (boas.length ? boas : this.cena.lines).map((l) => l.i).sort(() => Math.random() - .5).slice(0, quantas);
    s.fase = 'papagaio'; s.rodada++; s.votacao = null; this.takes.clear(); s.pg = { falas: ls, r: 0, etapa: 'ouvir', notas: {}, soma: {} }; this.sync();
  }
  conferirPapagaio(forcar) {
    const s = this.estado, g = s.pg; if (s.fase !== 'papagaio' || g.etapa !== 'ouvir') return;
    if (!forcar && !s.players.filter((p) => p.on).every((p) => g.notas[p.id])) return;
    for (const [id, n] of Object.entries(g.notas)) g.soma[id] = (g.soma[id] || 0) + n.total;
    g.etapa = 'mostrar'; this.sync();
  }
  seguirPapagaio(quantas = ajustes.falasPapagaio) { const g = this.estado.pg; this.takes.clear(); if (g.r + 1 >= g.falas.length) g.etapa = 'fim'; else { g.r++; g.etapa = 'ouvir'; g.notas = {}; } this.sync(); }
  voltarSala() { this.estado.players.filter((p) => !p.on).forEach((p) => this.tirar(p.id)); this.estado.fase = 'sala'; this.takes.clear(); this.sync(); }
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
      const nova = m.estado.rodada !== this.estado.rodada || !['gravar', 'assistir', 'papagaio'].includes(m.estado.fase);
      if (nova) this.takes.clear();
      this.estado = m.estado; this.mudou();
    } else if (m.t === 'take') this.takes.set(m.pid + ':' + m.i, m);
    else if (m.t === 'foto') { if (fotoValida(m.foto)) fotos.set(m.pid, m.foto); else fotos.delete(m.pid); this.avisar('mudou'); }
    else if (m.t === 'play') this.avisar('play', m);
    else if (m.t === 'edicao') this.avisar('edicao', m);
    else if (m.t === 'aviso') this.avisar('aviso', txt(m.texto));
    else if (m.t === 'tchau') { this.fechar(true); this.avisar('fim', 'O anfitrião encerrou sua conexão'); }
    else if (m.t === 'mod-ini') { if (m.key === this.estado.pack?.key && !this.cena) this.chegando = { ...m, partes: [], n0: 0 }; }
    else if (m.t === 'mod' && this.chegando?.key === m.key) {
      const g = this.chegando; g.partes[m.i] = m.data; g.n0++;
      if (g.n0 % 8 === 0) this.prog(g.n0 / g.n);
      if (g.n0 === g.n) { this.chegando = null; importar(new Blob(g.partes), g.meta).then(() => { downloads.lista.find((x) => x.key === g.key)?.cancelar(); if (!this.cena && g.key === this.estado?.pack?.key) this.carregar(); }, (e) => this.prog(0, e.message)); }
    }
  }

  // ---------- comum ----------
  agir(m) { if (!this.ativa) return; if (this.anfitriao) this.tratar(this.pid, m); else if (this.host?.open) this.host.send(m); }
  chave() { const p = this.estado?.pack; return p ? p.key + '|' + p.sceneId : ''; }
  prog(v, erro = '') { this.agir({ t: 'prog', key: this.chave(), v, erro }); }
  linhasDe(pid) { return (this.cena?.lines || []).filter((l) => this.estado.cast[l.char]?.includes(pid)); }
  // Papel com mais de um dublador gera mais de uma versão da cena.
  get versoes() { return Math.max(1, ...Object.values(this.estado.cast).map((l) => l.length)); }
  ator(char, versao) { const l = this.estado.cast[char] || []; return l.length ? l[versao % l.length] : null; }
  take(linha, versao) { const a = this.ator(linha.char, versao); return a && this.takes.get(a + ':' + linha.i) || null; }
  mudou() { if (this.estado.pack && this.chave() !== this.carregando) this.carregar(); this.redesenhar(); this.adiantar(); }
  // Redesenhar no meio de um clique faz o botão sumir debaixo do mouse: espera soltar (no máximo um instante).
  redesenhar() { if (!apertado) return this.avisar('mudou'); if (this.espera) return; const ir = () => { clearTimeout(this.espera); this.espera = null; removeEventListener('pointerup', solto); if (this.ativa) this.avisar('mudou'); }, solto = () => setTimeout(ir, 0); this.espera = setTimeout(ir, 700); addEventListener('pointerup', solto); }
  // ---------- download travado ----------
  /** Larga os servidores de agora e tenta outros, sem perder o que já baixou. */
  trocarServidor() { const key = this.estado?.pack?.key, d = downloads.lista.find((x) => x.key === key); if (d) d.trocar(); else if (!this.cena) { this.chegando = null; this.carregar(); } }
  /** Pede a cena direto pro dono da sala. O download normal continua: vale o que chegar primeiro. */
  pegarDoDono() { if (this.host?.open && !this.cena) this.host.send({ t: 'quero-mod', key: this.estado.pack.key }); }
  mandarPara(pid) { const c = this.conns.get(pid), key = this.estado?.pack?.key; if (c?.open && key) this.mandarMod(c, key); }
  vigiar(chave) {
    let v = -1, desde = Date.now(), pediu = false; const fila = setInterval(() => {
      if (!this.ativa || this.chave() !== chave || this.cena) return clearInterval(fila);
      const key = this.estado.pack.key, d = downloads.lista.find((x) => x.key === key), agora = this.chegando ? this.chegando.n0 : d?.v || 0; if (agora - v > (this.chegando ? 0 : .01)) { v = agora; desde = Date.now(); return; }
      if (Date.now() - desde < 12000) return; desde = Date.now(); d?.trocar();
      if (!pediu && this.modo === 'convidado' && this.estado.players.find((p) => p.host)?.prog >= 1) { pediu = true; this.pegarDoDono(); }
    }, 1500);
  }
  // As próximas da fila vão baixando desde já, duas por vez, sem esperar a cena atual.
  adiantar() { this.puxando ||= new Set(); this.falhou ||= new Set(); for (let i = this.puxadores || 0; i < 2; i++) this.puxar(); }
  async puxar() {
    this.puxadores = (this.puxadores || 0) + 1;
    try {
      for (let k; this.ativa && (k = this.estado.fila.slice(0, 3).find((x) => x.gb && !this.falhou.has(x.key) && !this.puxando.has(x.key) && !this.eu?.tem?.includes(x.key)));) {
        this.puxando.add(k.key); try { let ult = 0; if (!await packs.get(k.key)) await baixarMod(k.gb.mod, k.gb.file, (v) => { if (this.ativa && v - ult > .04) { ult = v; this.agir({ t: 'prog-fila', key: k.key, v }); } }); if (this.ativa) this.agir({ t: 'tenho', key: k.key }); } catch { this.falhou.add(k.key); }
        if (this.modo === 'convidado') await new Promise((r) => setTimeout(r, 800)); this.puxando.delete(k.key);
      }
    } finally { this.puxadores--; }
  }
  async carregar() {
    const chave = this.carregando = this.chave(), { key, sceneId, gb } = this.estado.pack;
    this.cena?.liberar(); this.cena = null;
    const valido = () => this.ativa && this.chave() === chave; this.vigiar(chave);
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
      this.cena = cena; this.prog(1); this.avisar('mudou'); this.adiantar();
    } catch (e) { console.error(e); if (valido()) this.prog(0, e.message); }
  }
  novoPerfil() { if (this.ativa) { this.agir({ t: 'perfil', perfil: perfil() }); this.agir({ t: 'foto', foto: ajustes.foto }); } }
  link() { return location.origin + location.pathname + '#sala=' + this.codigo; }
  fechar(quieto) {
    if (this.modo === 'host') this.transmitir?.({ t: 'tchau' }); else if (this.host?.open) this.host.send({ t: 'sai' });
    this.ativa = false; this.carregando = null; this.chegando = null; this.cena?.liberar(); this.cena = null; this.takes.clear();
    const p = this.p; this.p = null; this.host = null; if (p) setTimeout(() => p.destroy(), 300);
    this.conns.clear(); this.estado = null; if (!quieto) this.avisar('fim');
  }
}
export const sala = new Sala();
// Fechou a aba: avisa os outros na hora.
addEventListener('pagehide', () => { if (sala.host?.open) sala.host.send({ t: 'sai' }); if (sala.modo === 'host') sala.transmitir({ t: 'tchau' }); });
