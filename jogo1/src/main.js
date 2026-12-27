// Telas, controles e o texto. As regras estão em regras.js; o desenho, em cena.js.
(function () {
  const { NIVEIS, gerar } = MUNDO, { Descida } = REGRAS, V = CENA, A = AUDIO, $ = i => document.getElementById(i);
  const TOCA = matchMedia('(pointer:coarse)').matches && !matchMedia('(pointer:fine)').matches, calmo = matchMedia('(prefers-reduced-motion:reduce)').matches, CHAVE = 'echo-abyss-v3';
  let save = { nivel: 0, nome: '', fim: false }; try { save = { ...save, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch {}
  const gravar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(save)); } catch {} };
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), nome = () => save.nome || 'você';

  const FALAS = [
    [['Aqui em cima ele só repete. Achei bonito.', 'Dalva, geóloga'], ['Contei no relógio: o eco demora cinco segundos. Devia demorar um.', 'Tonho, guia']],
    [['Ele não enxerga. Fica parado que ele passa.', 'Nair, médica'], ['Joguei uma pedra longe. Ele foi atrás da pedra.', 'Ciro, cinegrafista'], ['Gritei e corri. Ele foi no meu grito. Eu já não estava lá.', 'Lurdes, alpinista']],
    [['Ouvi o Tonho me chamando. O Tonho estava do meu lado.', 'Abel, cozinheiro'], ['Quando é gente, a voz sai firme. A outra treme.', 'Irene, tradutora'], ['Parei de falar faz dois dias. Continuo me ouvindo.', 'Moacir, radialista']],
    [['Ele aprendeu o nome da minha filha.', 'Dalila, enfermeira'], ['São os nossos ecos que andam por aí. Só falta a gente dentro.', 'Zeca, mergulhador'], ['Tem alguém descendo. Disse que se chama {N}. Faz anos que a gente escuta.', 'Aurora, chefe da expedição, 1974']]];
  const MORTES = { ouvinte: ['Ele ouviu.', 'O abismo agora sabe imitar o seu grito.', 'Você fez barulho perto demais.'], falsa: ['Não era uma voz.', 'Ela treme. Lembra?'], eco: ['Você se alcançou.', 'O seu eco chegou primeiro.'] };

  let modo = 'carga', n = 0, d = null, mundo = null, t = 0, qy = 200, pausado = false, agacha = false, press = 0, gritou = false, falaT = 0, dicaT = 0, ditas = {}, falou = false, some = 0, fimI = 0, prox = 0, mort = 0, trava = false;
  const tec = new Set(), eixoT = { x: 0, y: 0 };

  const cenas = ['menu', 'queda', 'morte', 'fim', 'pausa']; const mostrar = q => { for (const c of cenas) $(c).hidden = c !== q; $('hud').hidden = modo !== 'jogo' || !!q; $('toque').hidden = !(TOCA && modo === 'jogo' && !q); };
  const escuro = v => { $('escuro').style.opacity = v; };
  function fala(txt, quem, s = 6.5) { const x = `<span>${txt}</span>`; $('fala').innerHTML = x + `<span class="e1" aria-hidden="true">${txt}</span><span class="e2" aria-hidden="true">${txt}</span>` + (quem ? `<b>${quem}</b>` : ''); $('fala').style.color = ''; $('fala').className = 'on'; falaT = s; }
  function dica(txt, s = 5) { $('dica').textContent = txt; $('dica').className = 'on'; dicaT = s; }
  const uma = (k, txt, s) => { if (!ditas[k]) { ditas[k] = 1; dica(txt, s); return true; } };

  $('menu').firstElementChild.innerHTML = [900, 640, 430, 270, 150].map((w, i) => `<span aria-hidden="true" style="font-weight:${w};opacity:${[1, .62, .36, .2, .1][i]}">Echo <br>Abyss</span>`).join('');
  function menu() {
    modo = 'menu'; soltar(); t = 0; qy = 200; prox = 0; V.silenciar(); escuro(0); mostrar('menu'); $('nome').value = save.nome; $('fala').className = $('dica').className = ''; A.calar(1);
    const c = $('b-cont'); c.hidden = !(save.nivel > 0); c.textContent = `Continuar em ${NIVEIS[save.nivel].nome}, ${NIVEIS[save.nivel].prof} m`;
  }
  $('desce').onsubmit = e => { e.preventDefault(); save.nome = $('nome').value.trim(); gravar(); A.ligar(); $('nome').blur(); travar(); cair(0); };
  $('b-cont').onclick = () => { save.nome = $('nome').value.trim() || save.nome; gravar(); A.ligar(); travar(); cair(save.nivel); };

  function cair(k) {
    modo = 'queda'; n = k; t = 0; prox = 0; qy = 200; V.silenciar(); mundo = null; const N = NIVEIS[k], q = $('queda'); q.querySelector('h2').textContent = N.nome; q.querySelector('p').textContent = N.texto; $('metros').textContent = '0 m'; $('fala').className = $('dica').className = '';
    mostrar('queda'); escuro(0); A.calar(.5); A.tocar({ tipo: 'vento', g: .5, d: 5 }); save.nivel = Math.max(save.nivel, k); gravar();
  }
  function chegar() {
    d = new Descida(mundo); V.silenciar(); modo = 'jogo'; t = 0; some = 0; agacha = false; ditas = n === 0 ? {} : { ...ditas }; $('t-agacha').classList.remove('on'); mostrar(null); contar(); A.tocar({ tipo: 'baque' }); A.ambiente(n); V.tremer(1.2); escuro(0);
    V.som({ tipo: 'pedra', x: d.p.x, y: d.p.y + .2, z: d.p.z, R: 12 });
  }
  function contar() {
    $('conta-vozes').innerHTML = d.vozes.map(v => `<svg viewBox="0 0 30 30" class="${v.achada ? 'tem' : ''}"><circle cx="15" cy="15" r="5"/><path d="M15 3a12 12 0 0 1 0 24M15 27a12 12 0 0 1 0-24" fill="none"/></svg>`).join(''); $('conta-vozes').ariaLabel = `${d.vozes.filter(v => v.achada).length} de ${d.vozes.length} vozes`; $('seixos').innerHTML = '<i></i>'.repeat(d.seixos);
  }

  /* ---------- controles ---------- */
  function travar() { if (TOCA) return; try { const r = $('tela').requestPointerLock?.(); r?.catch?.(() => {}); } catch {} }
  function soltar() { try { document.exitPointerLock?.(); } catch {} }
  document.addEventListener('pointerlockchange', () => { const era = trava; trava = document.pointerLockElement === $('tela'); if (era && !trava && modo === 'jogo' && !pausado && d && d.vivo) pausar(true); });
  const olhar = (dx, dy, k = .0021) => { if (modo !== 'jogo' || pausado || !d.vivo) return; d.p.yaw -= dx * k; d.p.pitch = Math.max(-1.45, Math.min(1.45, d.p.pitch - dy * k)); };
  let arrasta = null;
  addEventListener('mousemove', e => { if (trava) olhar(e.movementX, e.movementY); else if (arrasta && !TOCA) { olhar(e.clientX - arrasta.x, e.clientY - arrasta.y, .004); arrasta = { x: e.clientX, y: e.clientY }; } });
  $('tela').addEventListener('mousedown', e => { if (TOCA) return; if (modo === 'jogo' && !pausado) { if (!trava) travar(); arrasta = { x: e.clientX, y: e.clientY }; if (e.button === 0) voz(true); if (e.button === 2) pedra(); } });
  addEventListener('mouseup', e => { arrasta = null; if (e.button === 0) voz(false); }); addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('keydown', e => {
    if (e.target.id === 'nome') return; if (!e.repeat) tec.add(e.code); if (e.repeat) return; if (e.code === 'KeyM') A.mudar();
    if (modo === 'jogo') { if (e.code === 'Escape' || e.code === 'KeyP') return pausar(!pausado); if (pausado) return; if (e.code === 'KeyC') agachar(); if (e.code === 'KeyQ') pedra(); if (e.code === 'Space') { e.preventDefault(); voz(true); } }
    else if (modo === 'fim' && fimI >= 90) menu();
  });
  addEventListener('keyup', e => { tec.delete(e.code); if (e.code === 'Space') voz(false); });
  addEventListener('blur', () => { tec.clear(); if (modo === 'jogo' && !pausado && d.vivo) pausar(true); });
  $('fim').onclick = () => { if (fimI >= 90) menu(); };
  function agachar() { agacha = !agacha; $('t-agacha').classList.toggle('on', agacha); }
  function voz(on) { if (modo !== 'jogo' || pausado || !d.vivo) { press = 0; return; } if (on) { press = .001; gritou = false; } else if (press) { if (!gritou) chamar(false); press = 0; } }
  function chamar(f) { if (t < .5) return; if (d.fim) d.fim.falou = true; d.chamar(f); if (f) { V.tremer(.5); ditas.gritou = 1; } ditas.falou = 1; }
  function pedra() { if (modo === 'jogo' && !pausado && d.vivo) { if (d.fim) d.fim.falou = true; if (d.jogar()) { contar(); ditas.jogou = 1; } } }
  function pausar(p) { pausado = p; tec.clear(); press = 0; A.pausa(p); mostrar(p ? 'pausa' : null); if (p) soltar(); else travar(); }
  $('p-volta').onclick = () => pausar(false); $('p-menu').onclick = () => { pausado = false; A.pausa(false); menu(); };
  { const a = $('t-anda'), k = a.firstElementChild; let id = null, ox, oy; a.onpointerdown = e => { id = e.pointerId; a.setPointerCapture(id); ox = e.clientX; oy = e.clientY; const r = a.getBoundingClientRect(); k.style.cssText = `display:block;left:${ox - r.left}px;top:${oy - r.top}px`; }; a.onpointermove = e => { if (e.pointerId !== id) return; eixoT.x = Math.max(-1, Math.min(1, (e.clientX - ox) / 46)); eixoT.y = Math.max(-1, Math.min(1, (oy - e.clientY) / 46)); }; a.onpointerup = a.onpointercancel = () => { id = null; eixoT.x = eixoT.y = 0; k.style.display = 'none'; };
    const o = $('t-olha'); let oi = null, px, py; o.onpointerdown = e => { oi = e.pointerId; o.setPointerCapture(oi); px = e.clientX; py = e.clientY; }; o.onpointermove = e => { if (e.pointerId !== oi) return; olhar(e.clientX - px, e.clientY - py, .006); px = e.clientX; py = e.clientY; }; o.onpointerup = o.onpointercancel = () => { oi = null; };
    $('t-voz').onpointerdown = () => voz(true); $('t-voz').onpointerup = $('t-voz').onpointercancel = () => voz(false); $('t-seixo').onpointerdown = pedra; $('t-agacha').onpointerdown = agachar; $('t-pausa').onclick = () => pausar(true); }

  /* ---------- o que acontece vira imagem, som e texto ---------- */
  function reagir() {
    for (const e of d.ev) {
      if (e.R) V.som(e); A.tocar(e);
      if (e.tipo === 'achou') { const [f, q] = FALAS[n][e.n]; fala(f.replace('{N}', esc(nome())), q, 7.5); contar(); const D0 = d; if (!d.faltam()) setTimeout(() => modo === 'jogo' && d === D0 && dica('Todas as vozes. Agora escute o poço: os anéis grandes e lentos. Pule nele.', 8), 7000); }
      if (e.tipo === 'aviso') dica(e.txt, 3); if (e.tipo === 'pegou') contar(); if (e.tipo === 'caiu') { modo = 'espera'; escuro(1); setTimeout(() => cair(n + 1), 350); }
      if (e.tipo === 'pisada' && !e.duplo && !e.leve) uma('pisa', 'Anel vermelho é o passo dele. O centro dos anéis é onde ele está.', 6);
      if (e.tipo === 'ronco' && e.raiva) V.tremer(.7); if (e.tipo === 'guincho') V.tremer(1);
      if (e.tipo === 'eco' && !e.tumulo && n === 0) uma('eco', 'Isso não foi você. O abismo repete tudo, de onde você falou.', 6);
      if (e.tipo === 'eco' && !e.tumulo && n === 1) uma('eco2', 'Ele também vai atrás do eco. Grite e saia de perto.', 6);
      if (e.tipo === 'nome') { fala(esc(nome()) + '?', '', 2.6); $('fala').style.color = 'var(--bicho)'; }
      if (e.tipo === 'cale') { fala('Cale-se.', '', 4); dica('Não ande. Não fale. Aconteça o que acontecer.', 7); }
      if (e.tipo === 'morreu') { mort = 0; modo = 'morte'; press = 0; A.calar(.02); V.tremer(1.5); const L = MORTES[e.por]; $('morte').querySelector('p').textContent = L[Math.floor(Math.random() * L.length)]; $('morte').querySelector('span').textContent = n === 4 ? '' : 'As vozes que você achou continuam com você.'; }
      if (e.tipo === 'silencio') { some = .01; }
    }
    d.ev.length = 0;
  }
  function tutor(dt) {
    if (n === 0) { if (t > 1.2 && !ditas.falou) dicaFixa(TOCA ? 'Toque em Voz pra estalar a língua. O som ilumina.' : 'Clique pra estalar a língua. O som ilumina.'); else if (ditas.falou && !ditas.gritou && t > 5) dicaFixa(TOCA ? 'Segure Voz pra gritar. Longe.' : 'Segure o clique pra gritar. Longe.'); else if (ditas.gritou && !ditas.t3 && dicaT <= 0) uma('t3', 'As vozes perdidas respondem a grito. Siga o centro dos anéis amarelos.', 7); else if (t > 25 && dicaT <= 0) uma('t4', TOCA ? 'Arraste na esquerda pra andar, na direita pra olhar.' : 'WASD anda, Shift corre. Cada passo também é som.', 5); }
    if (n === 1 && t > 3) { if (uma('agacha', TOCA ? 'Agachado você quase não faz som.' : 'C agacha: quase não faz som.', 5)) return; if (dicaT <= 0) uma('seixo', TOCA ? 'Seixo faz barulho onde cai. Ele vai conferir.' : 'Botão direito ou Q joga um seixo. Ele vai conferir o barulho.', 6); }
    if (n === 2 && t > 3) uma('falsa', 'Anéis que tremem: não chegue perto.', 6);
  }
  function dicaFixa(x) { if ($('dica').textContent !== x) $('dica').textContent = x; $('dica').className = 'on'; dicaT = .3; }

  const oc = $('onda'), ox = oc.getContext('2d'); let nivelRuido = 0;
  function onda() {     // a linha de baixo é o som de verdade que está saindo
    const w = oc.clientWidth, h = oc.clientHeight; if (oc.width !== w) { oc.width = w; oc.height = h; } ox.clearRect(0, 0, w, h); const D = A.onda(), perto = d.perigo(), k = Math.max(0, 1 - perto / 14); let pico = 0; if (D) for (let i = 0; i < D.length; i += 4) pico = Math.max(pico, Math.abs(D[i])); nivelRuido = Math.max(pico, nivelRuido * .93);
    ox.strokeStyle = `rgb(${237 + 7 * k | 0},${227 - 158 * k | 0},${207 - 165 * k | 0})`; ox.globalAlpha = .35 + Math.min(.6, nivelRuido * 2 + k * .4); ox.lineWidth = 2; ox.beginPath(); const x0 = w * .28, x1 = w * .72; for (let i = 0; i <= 200; i++) { const u = i / 200, e = Math.sin(u * Math.PI) ** 2, v = D ? D[Math.floor(u * 1000)] : 0; ox.lineTo(x0 + (x1 - x0) * u, h - 40 + v * e * 90); } ox.stroke(); ox.globalAlpha = 1;
  }

  const FIM = ['Você não respondeu.', 'Foi a primeira vez que alguém não respondeu.', 'Onze vozes subiram com você.', 'Lá em cima, alguém pergunta o seu nome.', 'Antes de você abrir a boca, a sua voz responde:', '{N}'];
  function passo(dt) {
    if (falaT > 0 && (falaT -= dt) <= 0) $('fala').className = ''; if (dicaT > 0 && (dicaT -= dt) <= 0) $('dica').className = '';
    if (modo === 'menu') {
      t += dt; qy -= dt * 1.1; if (qy < -150) qy = 200; if (t > prox) { prox = t + 1.5; const k = Math.floor(t / 1.5) % 5, y = qy - 9 - (k * 7) % 23, e = V.eixo(y); V.som({ tipo: k === 3 ? 'tunel2' : k === 4 ? 'tunel3' : 'tunel', x: e[0], y, z: e[1], R: 34 }); }
      V.quadro(null, dt, { modo: 'tunel', y: qy, giro: Math.sin(t * .1) * .2, ox: Math.sin(t * .23) * .8 }); return;
    }
    if (modo === 'queda') {
      t += dt; if (!mundo && t > .5) { mundo = gerar(n); V.carregar(mundo); }    // a caverna nasce enquanto você cai
      const D = 6.4, k = Math.min(1, t / D), v = 6 + 34 * k * k; qy -= v * dt; if (t > prox) { prox = t + .42; const y = qy - 8 - v * .5, e = V.eixo(y); V.som({ tipo: Math.floor(t / .42) % 4 === 3 ? 'tunel2' : 'tunel', x: e[0], y, z: e[1], R: 38 }); if (Math.floor(t / .42) % 4 === 0) A.tocar({ tipo: 'tunel', k: 1 - n * .06 }); }
      const a = n ? NIVEIS[n - 1].prof : 0, m = a + (NIVEIS[n].prof - a) * k * k * (3 - 2 * k); $('metros').textContent = '−' + Math.round(m) + ' m'; escuro(k > .93 ? (k - .93) / .07 : 0);
      V.quadro(null, dt, { modo: 'tunel', y: qy, giro: calmo ? 0 : t * .12 }); if (t > D && mundo) chegar(); return;
    }
    if (modo === 'jogo') {
      if (pausado) return V.quadro(d, 0, { modo: 'jogo', agacha });
      t += dt; if (press && !gritou && (press += dt) > .34) { gritou = true; chamar(true); }
      const E = window.TESTE.robo ? window.TESTE.robo(d) : { fx: (tec.has('KeyD') || tec.has('ArrowRight') ? 1 : 0) - (tec.has('KeyA') || tec.has('ArrowLeft') ? 1 : 0) + eixoT.x, fz: (tec.has('KeyW') || tec.has('ArrowUp') ? 1 : 0) - (tec.has('KeyS') || tec.has('ArrowDown') ? 1 : 0) + eixoT.y, corre: tec.has('ShiftLeft') || tec.has('ShiftRight') || Math.hypot(eixoT.x, eixoT.y) > 1.25, agacha };
      if (E.corre && agacha && E.fz) agachar(); for (let r = dt; r > 1e-4; r -= 1 / 60) d.passo(Math.min(r, 1 / 60), E); reagir(); if (modo === 'jogo') { tutor(dt); onda(); A.pulso(dt, d.perigo()); }
      if (some) { some += dt * .3; if (some > 1.7) { modo = 'fim'; t = 0; fimI = 0; prox = 0; soltar(); A.calar(2); save.fim = true; save.nivel = 0; gravar(); $('fim').firstElementChild.style.opacity = 0; mostrar('fim'); } }
      V.quadro(d, dt, { modo: 'jogo', agacha, some: Math.min(1.1, some) }); A.ouvido(V.camera); return;
    }
    if (modo === 'morte') {
      mort += dt; V.quadro(d, dt, { modo: 'jogo', agacha, queda: Math.min(1, mort * 2.2) }); escuro(Math.min(1, mort * 1.6)); if (mort > .75 && $('morte').hidden) mostrar('morte');
      if (mort > 3.6) { d.renascer(); V.silenciar(); modo = 'jogo'; t = 0; some = 0; escuro(0); mostrar(null); contar(); A.ambiente(n); $('fala').className = ''; if (n < 4) uma('tumulo', 'O seu último grito ficou lá. Ele repete, e distrai quem escuta.', 6); } return;
    }
    if (modo === 'fim') { t += dt; const p = $('fim').firstElementChild; if (fimI < FIM.length && t > prox) { p.style.opacity = 0; const x = FIM[fimI], ult = ++fimI === FIM.length; prox = t + (fimI === 4 ? 5.2 : 4.6); setTimeout(() => { if (modo !== 'fim') return; p.innerHTML = ult ? `<span class="nome">${esc(nome())}.</span>` : x; p.style.opacity = 1; if (ult) { A.tocar({ tipo: 'nome', meu: true }); setTimeout(() => { fimI = 99; }, 2500); } }, 1300); } }
  }
  let ant = 0, len = 0, qd = 0, q = 1; function quadro(ts) { requestAnimationFrame(quadro); const dt = Math.min(.1, (ts - ant) / 1000 || 0); ant = ts; if (document.hidden) return; if (modo === 'jogo' && !pausado) { qd++; if (dt > .024) len++; if (qd === 150) { if (len > 70 && q > .5) V.qualidade(q -= .2); qd = len = 0; } } passo(dt); }
  addEventListener('resize', () => V.redimensionar());
  (async () => {
    try { const T = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js'); await Promise.race([document.fonts.load('900 40px Anybody'), new Promise(r => setTimeout(r, 2500))]).catch(() => {}); V.iniciar(T, $('tela')); menu(); $('carga').remove(); requestAnimationFrame(quadro); }
    catch (e) { console.error(e); $('carga').innerHTML = '<p>Não deu pra abrir o abismo. O jogo precisa de internet e de um navegador com WebGL.</p>'; }
  })();
  window.TESTE = { passo, cair, chamar, pedra, get modo() { return modo; }, get d() { return d; }, get t() { return t; }, get save() { return save; } };
})();
