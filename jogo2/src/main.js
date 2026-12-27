// Cola tudo: teclado/mouse/toque, telas, e o ciclo luta -> rebobina -> escolhe -> luta.
(function () {
  const { Sim, NIVEIS, CLASSES, LOOP, MAX_EUS, B_FIRE, B_DASH, B_ESP, cabeca } = JOGO, V = window.TELA, A = window.SOM;
  const $ = i => document.getElementById(i), nomes = ['menu', 'folheto', 'escolha', 'pausa'];
  const TOCA = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches, calmo = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const CHAVE = 'eu-e-o-tita-v1';
  let save = { aberto: 0, melhor: {}, total: 0, visto: 0 };
  try { save = { ...save, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch {}
  const gravar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(save)); } catch {} };

  const VERSOS = [
    'Na porta do fim do mundo\num gigante se plantou.\nQuem tentou passar por ele\ntrinta segundos durou.\nVocê também vai cair.\nMas o tempo, esse voltou.',
    'Depois da primeira porta\nse deu com o Boi Cadeado:\ntrês travas no chão da arena,\num escudo bem fechado.\nPra abrir as três de uma vez,\nsó com você do seu lado.',
    'Rodava feito ciranda\ncom três corações na mão.\nSe um parava de bater,\noutro dava a pulsação.\nSó cala quem cala os três\nna mesma respiração.',
    'Atrás da última porta,\num capuz igual ao seu.\n"Eu também voltei mil vezes",\ndisse o bicho, e se ergueu.\n"Cada eu que você chama\nchama um outro, que é meu."'];
  const FIM = 'Caiu o capuz do bicho\ne a cara era a sua, enfim:\nquem volta demais no tempo\nacaba virando assim.\nForam {N} de você\npra um só chegar ao fim.';

  /* ---------- gravurinhas ---------- */
  const T = 'currentColor';
  const riscos = (x, y, w, n, d = 5) => Array.from({ length: n }, (_, i) => `<path d="M${x + (i % 2) * 2} ${y + i * d}q${w / 2} ${i % 2 ? 2 : -2} ${w - (i % 3) * 4} 0" stroke="var(--g)" stroke-width="1.6" fill="none"/>`).join('');
  const GRAV = [
    `<path d="M8 46Q50-26 92 46Q50 34 8 46Z"/><path d="M50 13l3 7h7l-6 5 2 7-6-4-6 4 2-7-6-5h7z" fill="var(--g)"/><path d="M30 44h40v18q-4 16-20 16T30 62Z"/><circle cx="41" cy="54" r="5" fill="var(--g)"/><circle cx="59" cy="54" r="5" fill="var(--g)"/><circle cx="41" cy="55" r="2"/><circle cx="59" cy="55" r="2"/><path d="M50 65q-9-5-17 5 10 1 17-1 7 2 17 1-8-10-17-5" fill="var(--g)"/><path d="M12 118q0-38 38-38t38 38z"/>${riscos(24, 92, 52, 5)}`,
    `<path d="M22 44V30Q22 4 50 4T78 30V44H67V31Q67 15 50 15T33 31V44Z"/><path d="M12 42H88L94 104H6Z"/><path d="M12 48L0 34l4 22zM88 48l12-14-4 22z"/><circle cx="33" cy="58" r="6" fill="var(--g)"/><circle cx="67" cy="58" r="6" fill="var(--g)"/><circle cx="33" cy="59" r="2.5"/><circle cx="67" cy="59" r="2.5"/><path d="M50 66a8 8 0 0 1 5 14l4 16H41l4-16a8 8 0 0 1 5-14" fill="var(--g)"/>${riscos(10, 74, 24, 5)}${riscos(66, 74, 24, 5)}`,
    `<path d="M50 2L96 34H4Z"/><path d="M6 34h11l-5 11zM23 34h11l-5 11zM45 34h11l-5 11zM66 34h11l-5 11zM83 34h11l-5 11z"/><circle cx="50" cy="52" r="14"/><circle cx="45" cy="51" r="3.4" fill="var(--g)"/><circle cx="56" cy="51" r="3.4" fill="var(--g)"/><path d="M40 66H60L94 118H6Z"/><path d="M44 70L24 116M50 70V116M56 70L76 116" stroke="var(--g)" stroke-width="3"/>${riscos(30, 84, 40, 5, 7)}<path d="M50 20l5-6a4 4 0 1 0-5-5 4 4 0 1 0-5 5z" fill="var(--g)" transform="translate(0 8)"/>`,
    `<path d="M50 2Q84 26 80 62L96 118H4L20 62Q16 26 50 2Z"/><path d="M50 28q18 10 16 30-2 14-16 14T34 58q-2-20 16-30" fill="var(--g)"/><path d="M50 32q14 9 13 25-2 11-13 11T37 57q-1-16 13-25"/><circle cx="44" cy="52" r="3.6" fill="var(--g)"/><circle cx="57" cy="52" r="3.6" fill="var(--g)"/>${riscos(24, 84, 52, 6, 6)}`];
  const grav = (n, fundo) => `<svg viewBox="0 0 100 120" fill="${T}" style="--g:${fundo}" aria-hidden="true">${GRAV[n]}</svg>`;
  const ICONE = {
    fuzil: '<path d="M4 58L62 14l10 12-34 28 4 10-10 6-6-8-12 10z"/><path d="M66 8l16-4M72 16l14 2M58 4l4-10" stroke="currentColor" stroke-width="4"/><path d="M24 50l32-24" stroke="#fbf3df" stroke-width="2.5"/>',
    marreta: '<path d="M34 14L64 0 80 32 50 46Z"/><path d="M50 32L18 82 8 76 40 26z"/><path d="M44 18l20-9M48 26l20-9M52 34l20-9" stroke="#fbf3df" stroke-width="2.5"/>',
    domo: '<path d="M4 72Q4 14 44 14T84 72Z"/><path d="M14 64Q16 26 44 24M26 66Q28 40 44 38T62 66M74 64Q72 34 56 27" stroke="#fbf3df" stroke-width="3" fill="none"/><path d="M0 74h88v6H0z"/>',
    canhao: '<path d="M10 44L62 10l14 22-50 34z"/><circle cx="26" cy="64" r="18"/><circle cx="26" cy="64" r="9" fill="#fbf3df"/><circle cx="26" cy="64" r="4"/><path d="M24 44l40-26M30 52l40-26" stroke="#fbf3df" stroke-width="2.5"/>' };
  const icone = c => `<svg viewBox="-2 -8 92 98" fill="currentColor" aria-hidden="true">${ICONE[c]}</svg>`;
  const CORACAO = '<path d="M18 31L4 17Q-1 9 6 4T18 8Q23-1 30 4T32 17Z"/>';

  /* ---------- estado ---------- */
  let modo = 'carga', nivel = 0, eus = [], sim = null, vivo = null, fotos = [], acum = 0, ultimo = 0, marca = 1, volta = 1, parada = 0, lento = 1;
  let rebT = 0, vitT = 0, pausado = false, ultCls = 'fuzil', dicaT = 0, seq = 0, avisos = {}, morreuT = 0, demo = null, filme = null, recordes = null;
  const tecla = new Set(), rato = { x: 0, y: 0, b: 0, d: 0 }, manche = { on: false, x: 0, y: 0 };
  let botoesT = 0, dashBuf = 0, espBuf = 0;

  function mostrar(q) { for (const n of nomes) $(n).hidden = n !== q; const l = modo === 'luta'; $('hud').hidden = !(l || modo === 'rebobina' || modo === 'vitoria'); $('mira').hidden = !l || TOCA; $('toque').hidden = !l || !TOCA; document.body.classList.toggle('mirando', l && !TOCA && !pausado); }
  function pintar(n) { const P = V.PAPEIS[n]; document.documentElement.style.setProperty('--papel', P.papel); document.body.classList.toggle('noite', !!P.noite); }
  function grito(t, fica) { $('grito').className = fica ? 'fica' : ''; $('grito').innerHTML = t ? `<span>${t}</span>` : ''; }
  function dica(t, s = 4) { $('dica').textContent = t; dicaT = s; }
  function umaVez(k, t, s) { if (avisos[k]) return; avisos[k] = 1; dica(t, s); }

  /* ---------- telas ---------- */
  function vitrine(n) {   // cena parada do menu: um bando de eus encarando o titã
    const s = new Sim(n, [], null); s.vitrine = true; s.aberto = true;
    const cls = ['fuzil', 'marreta', 'canhao', 'fuzil', 'domo', 'marreta', 'fuzil', 'canhao', 'domo'];
    s.eus = cls.map((c, i) => { const e = s.novoEu(i, c, null), a = .4 + (i - 4) * .13, r = 15 + (i % 3) * 1.7; e.x = e.px = Math.sin(a) * r; e.z = e.pz = Math.cos(a) * r; e.yaw = a + Math.PI; return e; });
    s.sombras = []; s.coracoes = []; s.travas = []; return s;
  }
  function menu() {
    modo = 'menu'; nivel = Math.min(save.aberto, 2); if (nivel < 0) nivel = 0; pintar(0); nivel = 0;
    V.montarNivel(0); V.limpar(); V.soltarCamera(); demo = vitrine(0); grito('');
    $('varal').innerHTML = NIVEIS.map((d, i) => {
      const P = V.PAPEIS[i], ok = i <= save.aberto, m = save.melhor[i];
      return `<button class="livreto ${P.noite ? 'noite' : ''} ${i === Math.min(save.aberto, 3) && !m ? 'ultimo' : ''}" data-n="${i}" ${ok ? '' : 'disabled'} style="--c:${P.papel};--r:${[-3, 2, -1.5, 3][i]}deg" aria-label="${ok ? d.nome : 'Folheto trancado'}"><span class="moldura"><b>${ok ? d.nome : 'Trancado'}</b>${ok ? grav(i, P.noite ? P.papel : V.OSSO) : '<span class="q">?</span>'}<small>${m ? `Tombou: ${m} ${m > 1 ? 'eus' : 'eu'}` : ok ? 'Ainda de pé' : ''}</small></span></button>`; }).join('');
    mostrar('menu');
  }
  $('varal').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { A.ligar(); A.som('clique'); entrar(+b.dataset.n); } };

  function folheto(n, tit, verso, nota, botoes) {
    const f = $('folheto'); f.querySelector('.capa').innerHTML = grav(n, V.PAPEIS[n].noite ? V.PAPEIS[n].papel : V.OSSO); f.querySelector('h2').textContent = tit;
    f.querySelector('.verso').innerHTML = verso.replace(/\n/g, '<br>'); f.querySelector('.nota').textContent = nota;
    const a = f.querySelector('.acoes'); a.innerHTML = ''; botoes.forEach(([t, fn], i) => { const b = document.createElement('button'); b.textContent = t; if (!i) b.className = 'cheio'; b.onclick = () => { A.ligar(); A.som('clique'); fn(); }; a.append(b); });
    mostrar('folheto'); a.firstChild.focus({ preventScroll: true });
  }
  function entrar(n) {
    modo = 'folheto'; nivel = n; eus = []; volta = 1; marca = 1; seq = 0; pintar(n); V.montarNivel(n); V.limpar(); V.soltarCamera(); demo = vitrine(n); grito('');
    folheto(n, NIVEIS[n].nome, VERSOS[n], NIVEIS[n].dica, [['Lutar', escolher], ['Voltar pro varal', menu]]);
  }

  function escolher() {
    modo = 'escolha'; const d = NIVEIS[nivel], n = eus.length, pct = Math.round((1 - marca) * 100), cheio = n >= MAX_EUS - 1;
    demo = new Sim(nivel, eus, null); demo.aberto = true; demo.sombras = []; grito('');
    $('esc-tit').textContent = cheio ? 'Tem eu demais' : n ? `${n + 1} contra 1` : 'Escolha a arma';
    $('esc-txt').textContent = cheio ? 'A linha do tempo encheu. Apague um eu no ✕ pra poder voltar.' :
      n === 0 ? d.dica : n === 1 && nivel === 0 ? 'Aquele lá do seu lado é você, da volta passada. Ele vai repetir tudo o que você fez. Lute junto.' :
      nivel === 1 && pct < 5 ? 'O escudo não abriu. Fique uma volta inteira em cima de uma trava, depois outra, depois outra.' :
      nivel === 2 && pct < 5 ? 'Nenhum dano ainda. Combine com você mesmo: cada eu cuida de um coração.' :
      pct > 80 ? `Vocês tiraram ${pct}%. Falta um tiquinho.` : `Vocês tiraram ${pct}% da vida dele na última volta.`;
    $('linha').innerHTML = eus.map((e, i) => `<div class="eu"><span class="pino" style="--c:${V.CORES[e.id % 12]}"></span>${CLASSES[e.cls].nome} ${Math.round(e.dano / d.hp * 100)}%${e.morreu ? ', morreu' : ''}<button data-i="${i}" aria-label="Apagar este eu">✕</button></div>`).join('');
    $('armas').style.setProperty('--n', d.libera.length);
    $('armas').innerHTML = cheio ? '' : d.libera.map((c, i) => `<button class="arma ${d.novo === c && !save.melhor[nivel] ? 'nova' : ''}" data-c="${c}">${icone(c)}<b>${TOCA ? '' : i + 1 + '. '}${CLASSES[c].nome}</b><p>${CLASSES[c].desc}</p><p class="e">${CLASSES[c].esp}</p></button>`).join('');
    mostrar('escolha');
  }
  $('armas').onclick = e => { const b = e.target.closest('button'); if (b) lutar(b.dataset.c); };
  $('linha').onclick = e => { const b = e.target.closest('button'); if (b) { eus.splice(+b.dataset.i, 1); A.som('fechou'); escolher(); } };

  function lutar(cls) {
    A.ligar(); A.som('clique'); ultCls = cls; let id = 0; while (eus.some(e => e.id === id)) id++;
    vivo = { id, cls }; sim = new Sim(nivel, eus, vivo); fotos = [sim.foto()]; acum = 0; morreuT = 0; parada = 0; demo = null; dashBuf = espBuf = 0; A.volta(); V.limpar(); save.total++; gravar();
    modo = 'luta'; pausado = false; rato.b = 0;
    $('nome-tita').textContent = NIVEIS[nivel].nome; $('marca').style.left = marca * 100 + '%'; $('marca').hidden = marca >= 1;
    $('eus-vivos').innerHTML = sim.eus.map(e => `<i class="pino" style="--c:${e.id === id ? V.OSSO : V.CORES[e.id % 12]}"></i>`).join('');
    $('espec').querySelector('span').textContent = CLASSES[cls].esp.split(':')[0].replace(' que bloqueia tudo', '').replace('Próximo tiro vale o triplo', 'Tiro triplo') + (TOCA ? '' : ' (E)');
    if (!rato.x) { rato.x = innerWidth / 2; rato.y = innerHeight * .3; $('mira').style.transform = `translate(${rato.x}px,${rato.y}px)`; }
    mostrar(null); grito(eus.length ? `Volta ${volta}` : 'Lute'); dica('');
  }

  function acabou(motivo) {   // tempo esgotado, ou desistiu da volta
    if (modo !== 'luta') return;
    marca = sim.hp / sim.hpMax;
    if (sim.gravacao.length > 60 * 6) {
      eus = eus.map(e => ({ ...e, dano: sim.eus.find(x => x.id === e.id).dano }));
      eus.push({ id: vivo.id, cls: vivo.cls, inp: sim.gravacao, morreu: !sim.vivo.alive, dano: sim.vivo.dano });
    }
    volta++; fotos.push(sim.foto()); modo = 'rebobina'; rebT = motivo === 'tempo' ? -.55 : -.12; mostrar(null); dica('');
    if (motivo === 'tempo') { A.som('fim'); V.tremer(1.5); $('branco').style.opacity = 1; grito('Acabou o tempo', true); } else grito('');
  }

  function venceu() {
    modo = 'vitoria'; vitT = 0; lento = .25; V.desmontar(); A.som('vitoria'); mostrar(null); grito('Tombou!', true); dica('');
    eus = eus.map(e => ({ ...e, dano: sim.eus.find(x => x.id === e.id).dano })); eus.push({ id: vivo.id, cls: vivo.cls, inp: sim.gravacao, morreu: !sim.vivo.alive, dano: sim.vivo.dano });
    const n = eus.length; recordes = save.melhor[nivel]; if (!recordes || n < recordes) save.melhor[nivel] = n; save.aberto = Math.max(save.aberto, Math.min(3, nivel + 1)); gravar();
  }
  function telaVitoria() {
    modo = 'venceu'; grito(''); const n = eus.length, par = NIVEIS[nivel].par, fim = nivel === 3;
    const nota = `Você precisou de ${n} ${n > 1 ? 'eus' : 'eu'}. ${n < par ? 'Pouca gente faz com tão poucos.' : n === par ? 'Na medida.' : `Dá pra fazer com ${par}.`}${recordes && n < recordes ? ' Novo recorde.' : ''}`;
    const melhor = [...eus].sort((a, b) => b.dano - a.dano)[0];
    folheto(nivel, fim ? 'Fim' : 'Tombou!', fim ? FIM.replace('{N}', save.total) : [
      'O chapéu voou pro lado,\no gigante foi pro chão.\nQuem bateu não foi um só:\nfoi você em procissão.',
      'Caiu a argola do boi,\no escudo virou farelo.\nTrês de você nas três travas\ne o resto no parabelo.',
      'Parou de rodar a saia,\ncalaram-se os corações.\nVocê bateu palma só,\nmas com várias mãos em ação.'][nivel], nota + (n > 1 ? ` Quem mais bateu: o do ${CLASSES[melhor.cls].nome.toLowerCase()}, com ${Math.round(melhor.dano / sim.hpMax * 100)}%.` : ''),
      [['Ver a luta inteira', verFilme], fim ? ['Voltar pro varal', menu] : ['Próximo titã', () => entrar(nivel + 1)], ['Jogar de novo', () => entrar(nivel)]]);
  }
  function verFilme() { modo = 'filme'; V.montarNivel(nivel); V.limpar(); V.soltarCamera(); sim = new Sim(nivel, eus, null); acum = 0; A.volta(); vitT = 0; mostrar(null); grito(`${eus.length} de você<br>ao mesmo<br>tempo`); dicaFilme(); }
  function dicaFilme() { $('hud').hidden = true; }

  /* ---------- entrada ---------- */
  function entrada() {
    if (window.TESTE.robo) return window.TESTE.robo(sim, sim.vivo);
    const e = sim.vivo, r = Math.hypot(e.x, e.z) || 1, fx = -e.x / r, fz = -e.z / r; let w = 0, d = 0;
    if (tecla.has('KeyW') || tecla.has('ArrowUp')) w++; if (tecla.has('KeyS') || tecla.has('ArrowDown')) w--; if (tecla.has('KeyD') || tecla.has('ArrowRight')) d++; if (tecla.has('KeyA') || tecla.has('ArrowLeft')) d--;
    if (manche.on) { d = manche.x; w = -manche.y; }
    const mx = fx * w - fz * d, mz = fz * w + fx * d; let m, b = 0;
    if (TOCA) { m = sim.miraAuto(e); b |= B_FIRE; } else { m = V.mirar(sim, rato.x / innerWidth * 2 - 1, 1 - rato.y / innerHeight * 2); $('mira').classList.toggle('alvo', !!m.q); if (rato.b) b |= B_FIRE; }
    if (dashBuf > 0) { b |= B_DASH; if (e.dashCd <= 0) dashBuf = 0; else dashBuf--; } if (espBuf > 0) { b |= B_ESP; if (e.espCd <= 0) espBuf = 0; else espBuf--; }
    return [mx, mz, m.x, m.y, m.z, b];
  }
  addEventListener('keydown', e => {
    if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; } tecla.add(e.code);
    if (e.code === 'KeyM') { A.mudar(); return; }
    if (modo === 'luta') {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP') return pausar(!pausado); if (pausado) return;
      if (e.code === 'Space' || e.code === 'ShiftLeft') dashBuf = 9; if (e.code === 'KeyE' || e.code === 'KeyQ') espBuf = 9; if (e.code === 'KeyR') acabou('r');
    } else if (modo === 'escolha') { const c = NIVEIS[nivel].libera[+e.key - 1]; if (c && eus.length < MAX_EUS - 1) lutar(c); if (e.code === 'Escape') menu(); }
    else if (modo === 'filme') telaVitoria();
    else if (modo === 'rebobina' && rebT > .2) rebT = 9;
  });
  addEventListener('keyup', e => tecla.delete(e.code));
  addEventListener('blur', () => { tecla.clear(); rato.b = 0; if (modo === 'luta' && !pausado) pausar(true); });
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { rato.x = e.clientX; rato.y = e.clientY; $('mira').style.transform = `translate(${e.clientX}px,${e.clientY}px)`; } });
  addEventListener('pointerdown', e => { if (modo === 'filme') return telaVitoria(); if (modo !== 'luta' || pausado || e.pointerType === 'touch') return; rato.x = e.clientX; rato.y = e.clientY; if (e.button === 0) rato.b = 1; if (e.button === 2) espBuf = 9; });
  addEventListener('pointerup', e => { if (e.button === 0) rato.b = 0; });
  addEventListener('contextmenu', e => e.preventDefault());
  { const m = $('manche'), k = m.firstElementChild; let ox = 0, oy = 0, pid = null;
    m.onpointerdown = e => { if (pid != null) return; pid = e.pointerId; m.setPointerCapture(pid); ox = e.clientX; oy = e.clientY; const r = m.getBoundingClientRect(); k.style.cssText = `display:block;left:${ox - r.left}px;top:${oy - r.top}px`; manche.on = true; manche.x = manche.y = 0; };
    m.onpointermove = e => { if (e.pointerId !== pid) return; let x = (e.clientX - ox) / 46, y = (e.clientY - oy) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } manche.x = x; manche.y = y; k.style.setProperty('--x', x * 40 + 'px'); k.style.setProperty('--y', y * 40 + 'px'); };
    m.onpointerup = m.onpointercancel = e => { if (e.pointerId === pid) { pid = null; manche.on = false; k.style.display = 'none'; } };
    $('t-dash').onpointerdown = () => { dashBuf = 9; }; $('t-esp').onpointerdown = () => { espBuf = 9; }; $('t-pausa').onclick = () => pausar(true); }
  function pausar(p) { pausado = p; tecla.clear(); rato.b = 0; A.pausa(p); mostrar(p ? 'pausa' : null); if (!p) A.volta(); }
  $('p-volta').onclick = () => pausar(false); $('p-rebob').onclick = () => { pausar(false); acabou('r'); }; $('p-menu').onclick = () => { pausar(false); menu(); };

  /* ---------- eventos da simulação viram som e cavaco ---------- */
  function reagir(S, filmando) {
    let bala = 0;
    for (const e of S.eventos) switch (e.tipo) {
      case 'tiro': if (e.vivo || filmando || ++bala < 2) A.som('tiro', e.cls); if (e.cls === 'canhao') { V.lascas(e.x, e.y, e.z, 8, V.TINTA, .7); if (e.vivo) V.tremer(.35); } break;
      case 'dano': V.piscar(e.d > 5 ? .6 : .22); V.lascas(e.x, e.y, e.z, e.d > 5 ? 14 : e.vivo ? 2 : 1, Math.random() < .5 ? V.TINTA : V.OSSO, e.d > 5 ? 1.2 : .7); if (e.vivo) { A.som('acerto', e.critico); $('mira').classList.add('bate'); botoesT = .07; } break;
      case 'tink': if (e.vivo) { A.som('tink'); if (nivel === 1) umaVez('trava', 'Escudo fechado. Suba numa das travas do chão: precisa das 3 ocupadas.', 5); if (nivel === 2) umaVez('cor', 'Blindado. Mire nos corações que giram em volta.', 5); } V.lascas(e.x, e.y, e.z, 1, V.OSSO, .5); break;
      case 'marreta': if (e.vivo || filmando) { A.som('marreta', e.acertou); if (e.acertou) V.tremer(.3); } break;
      case 'soco': A.som('soco'); V.tremer(e.r > 3 ? .75 : .35); V.lascas(e.x, .3, e.z, e.r > 3 ? 34 : 14, V.TINTA, 1.3); V.lascas(e.x, .3, e.z, 10, V.PAPEIS[nivel].papel, 1.3); break;
      case 'onda': A.som('onda'); V.tremer(.4); break; case 'laser': A.som('laser'); V.tremer(.4); break;
      case 'disparo': A.som('disparo'); break; case 'dash': if (e.id === (vivo || {}).id) A.som('dash'); V.lascas(e.x, .3, e.z, 5, V.OSSO, .5); break;
      case 'especial': A.som('especial'); break; case 'bloqueio': A.som('bloqueio'); V.lascas(e.x, e.y, e.z, 2, V.OSSO, .5); break;
      case 'ferido': V.lascas(e.x, 1, e.z, 16, V.PERIGO, 1); if (e.vivo) { A.som('ferido'); V.tremer(.8); parada = calmo ? 0 : .09; umaVez('dash', TOCA ? 'Esquiva atravessa qualquer ataque, até laser.' : 'Espaço esquiva e atravessa qualquer ataque, até laser.', 4); } break;
      case 'morte': V.lascas(e.x, 1, e.z, 40, V.PERIGO, 1.4); A.som('morte'); if (e.vivo) { V.tremer(1); morreuT = .001; if (!filmando) { dica(eus.length ? 'Você caiu, mas os outros continuam. ' + (TOCA ? '' : 'R rebobina já.') : 'Você caiu. O tempo vai voltar.', 9); } } break;
      case 'quebrou': A.som('quebrou'); V.lascas(e.x, e.y, e.z, 26, V.PERIGO, 1.2); if (e.q === 'coracao' && !filmando && !S.aberto) dica('Um a menos. Os outros dois, rápido!', 2.5); break;
      case 'voltou': if (!filmando) dica('Um coração voltou a bater.', 2.5); break;
      case 'abriu': A.som('abriu'); V.lascas(0, 6, 0, 60, V.OSSO, 2); V.tremer(.5); if (!filmando) grito('Abriu!'); break;
      case 'fechou': A.som('fechou'); break;
      case 'salvo': A.som('salvo'); V.lascas(e.x, 1.5, e.z, 40, V.CORES[e.id % 12], 1.4); if (!filmando) { grito('Você se salvou!'); dica('Aquele eu ia morrer agora. Não morreu, e passou a lutar sozinho.', 5); } break;
      case 'poft': V.lascas(e.x, e.y, e.z, e.grande ? 16 : 3, V.PERIGO, e.grande ? 1 : .5); break;
      case 'sumiu': V.lascas(e.x, 1, e.z, 14, V.CORES[e.id % 12], .8); break;
    }
    S.eventos.length = 0;
  }
  function hud(dt) {
    const e = sim.vivo, s = Math.max(0, Math.ceil((LOOP - sim.t) / 60)); const c = (id, k, v) => { const o = $(id); if (o['_' + k] !== v) { o['_' + k] = v; return true; } return false; };
    if (c('seg', 's', s)) { $('seg').textContent = s; $('seg').classList.toggle('pouco', s <= 5); }
    $('barra-hp').style.transform = `scaleX(${sim.hp / sim.hpMax})`;
    if (c('coracoes', 'h', e.hp)) $('coracoes').innerHTML = [0, 1, 2].map(i => `<svg viewBox="0 0 36 34" class="${i < e.hp ? '' : 'foi'}">${CORACAO}</svg>`).join('');
    const C = CLASSES[e.cls], k = 1 - e.espCd / C.espCd; $('espec').firstElementChild.style.transform = `scaleX(${k})`; $('espec').classList.toggle('pronto', k >= 1);
    [...$('eus-vivos').children].forEach((o, i) => { const x = sim.eus[i]; o.classList.toggle('morto', !x.alive || x.sumiu); o.classList.toggle('livre', x.livre); });
    if (dicaT > 0 && (dicaT -= dt) <= 0) $('dica').textContent = '';
    if (botoesT > 0 && (botoesT -= dt) <= 0) $('mira').classList.remove('bate');
    if (nivel === 0 && !eus.length && !save.melhor[0]) { const t = sim.t / 60; if (t > .8) umaVez('a', TOCA ? 'Arraste do lado esquerdo pra andar em volta dele.' : 'WASD anda em volta dele. Segure o clique pra bater.', 4.5); if (t > 6) umaVez('b', 'Vermelho no chão é onde ele vai bater. Saia de cima.', 4); if (t > 12 && vivo.cls === 'fuzil') umaVez('c', 'Mire na cabeça: dano dobrado.', 4); }
    if (nivel === 1 && sim.t > 60) umaVez('t1', 'Ocupe uma trava. Os próximos eus cuidam das outras.', 5);
  }

  /* ---------- quadro ---------- */
  let lentos = 0, quadros = 0, q = 1;
  function quadro(ts) {
    requestAnimationFrame(quadro); let dt = Math.min(.1, (ts - ultimo) / 1000 || 0); ultimo = ts; if (document.hidden) return;
    // se o PC sofrer, baixa a resolução em vez de engasgar
    if (modo === 'luta' && !pausado) { quadros++; if (dt > .024) lentos++; if (quadros === 150) { if (lentos > 70 && q > .5) V.qualidade(q -= .2); quadros = lentos = 0; } }
    passo(dt);
  }
  function passo(dt) {
    const M = [rato.x / innerWidth * 2 - 1, 1 - rato.y / innerHeight * 2], op = { dt, vivoId: vivo ? vivo.id : -1, mouse: TOCA ? [0, 0] : M, calmo };
    if (modo === 'menu') return V.desenhar(demo, 0, { ...op, cam: 'menu', vivoId: 0, vitrine: true });
    if (modo === 'folheto' || modo === 'escolha') return V.desenhar(demo, 0, { ...op, cam: 'giro', vivoId: -1, vitrine: true });
    if (modo === 'luta') {
      if (pausado) return V.desenhar(sim, 0, { ...op, dt: 0, cam: 'jogo' });
      if (parada > 0) { parada -= dt; dt = op.dt = dt * .08; }
      if (morreuT) morreuT += dt; const rapido = morreuT > 1.3 ? 3 : 1;   // morto: acelera e vê se os outros dão conta
      if (morreuT > 1.6 && !sim.eus.some(e => e.alive && !e.sumiu)) return acabou('r');
      acum += dt * 60 * rapido; let n = 0;
      while (acum >= 1 && n++ < 12) { acum--; sim.step(sim.vivo.alive ? entrada() : null); if (sim.t % 4 === 0) fotos.push(sim.foto()); if (sim.ganhou || sim.t >= LOOP) break; }
      if (n >= 12) acum = 0;
      A.tocar(sim.t + acum, sim.eus.filter(e => e.alive && !e.sumiu).length, nivel); reagir(sim); hud(dt); V.desenhar(sim, Math.min(1, acum), { ...op, cam: sim.vivo.alive ? 'jogo' : 'giro' });
      if (sim.ganhou) venceu(); else if (sim.t >= LOOP) acabou('tempo'); return;
    }
    if (modo === 'rebobina') {
      const era = rebT; rebT += dt; if (era < 0 && rebT >= 0) { A.som('rebobina'); $('tela').classList.add('volta'); grito('Volta,<br>volta,<br>volta', true); V.limpar(); }
      $('branco').style.opacity = rebT < 0 ? Math.max(0, -rebT * 1.8) : 0; const dur = Math.min(1.7, .5 + fotos.length / 330), k = Math.min(1, Math.max(0, rebT / dur)), e = k * k * (3 - 2 * k), f = fotos[Math.round((fotos.length - 1) * (1 - e))];
      $('barra-hp').style.transform = `scaleX(${f.hp / f.hpMax})`; $('seg').textContent = Math.ceil((LOOP - f.t) / 60); $('seg').classList.remove('pouco'); $('seg')._s = -1; $('coracoes')._h = -1;
      V.desenhar(f, 0, { ...op, cam: 'giro', rebob: rebT >= 0 }); if (k >= 1) { $('tela').classList.remove('volta'); $('branco').style.opacity = 0; demo = null; fotos = []; escolher(); } return;
    }
    if (modo === 'vitoria' || modo === 'venceu') { vitT += dt; lento = Math.min(1, .22 + vitT * .4); sim.balas.length = 0; sim.orbes.length = 0; sim.perigos.length = 0; reagir(sim); V.desenhar(sim, 0, { ...op, dt: dt * lento, cam: modo === 'vitoria' ? 'queda' : 'giro' }); if (modo === 'vitoria' && vitT > 3) telaVitoria(); return; }
    if (modo === 'filme') {
      if (!sim.ganhou) { acum += dt * 60; let n = 0; while (acum >= 1 && n++ < 8) { acum--; sim.step(null); if (sim.ganhou) { reagir(sim, true); V.desmontar(); A.som('vitoria'); break; } } A.tocar(sim.t + acum, sim.eus.filter(e => e.alive).length, nivel); reagir(sim, true); }
      else { sim.balas.length = sim.orbes.length = sim.perigos.length = 0; vitT += dt; if (vitT > 3.2) return telaVitoria(); }
      V.desenhar(sim, sim.ganhou ? 0 : acum, { ...op, cam: 'filme', vivoId: -1 });
    }
  }
  addEventListener('resize', () => V.redimensionar());

  (async () => {
    if (TOCA) document.body.classList.add('toca');
    try {
      const T3 = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js');
      try { await Promise.race([document.fonts.load('40px "Alfa Slab One"'), new Promise(r => setTimeout(r, 2500))]); } catch {}
      V.iniciar(T3, $('tela')); $('carga').remove(); menu(); requestAnimationFrame(quadro);
    } catch (e) { console.error(e); $('carga').innerHTML = '<p>Não deu pra montar a arena.<br>O jogo precisa de internet e de um navegador com WebGL.</p>'; }
  })();
  // porta de testes: dirige o jogo sem depender do relógio do navegador
  window.TESTE = { passo, get modo() { return modo; }, get sim() { return sim; }, get eus() { return eus; }, entrar, escolher, lutar, menu, verFilme, abrir(n) { save.aberto = n; menu(); } };
})();
