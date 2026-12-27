// Tudo que é 3D. Lê o estado da simulação (ou uma foto dela) e desenha em estilo xilogravura.
(function () {
  const J = window.JOGO, { ARENA, LOOP, cabeca } = J;
  const TINTA = '#17120f', PERIGO = '#d3261b', OSSO = '#fbf3df';
  // Papéis de folheto de cordel, um por titã
  const PAPEIS = [
    { papel: '#f3c02f', chao: '#f8d978', bicho: '#d9692b', bicho2: '#fbf3df', noite: 0 },
    { papel: '#7cc4b2', chao: '#b4decf', bicho: '#e8a13a', bicho2: '#fbf3df', noite: 0 },
    { papel: '#ee93a4', chao: '#f8c6cc', bicho: '#3f7fb5', bicho2: '#f6cf45', noite: 0 },
    { papel: '#1b1512', chao: '#d9cdb4', bicho: '#efe5cd', bicho2: '#8d8370', noite: 1 },
  ];
  // Uma cor de tinta por eu. Vermelho fica de fora: vermelho é sempre perigo.
  const CORES = ['#2467a8', '#2f8a4c', '#e87b1c', '#7b4aa0', '#17a2a4', '#c9518f', '#8a5a2b', '#a9b920', '#4a59c9', '#f0b51f', '#5f7480', '#0f6b5c'];

  let T, R, cena, cam, sol, U, bicho, ceu, chaoMat, setor, trilha = [];
  const col = c => new T.Color(c);
  const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------- materiais ---------- */
  const GRAO = `float gr(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float gn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(gr(i),gr(i+vec2(1,0)),f.x),mix(gr(i+vec2(0,1)),gr(i+vec2(1,1)),f.x),f.y);}`;
  // Luz vira largura de entalhe: claro = papel, sombra = preto riscado de branco.
  function talho(cor, freq = 2, o = {}) {
    const m = new T.MeshLambertMaterial({ color: '#fff', map: o.map || null, side: o.side || T.FrontSide });
    m.userData.u = { uCor: { value: col(cor) }, uF: { value: freq }, uMin: { value: o.min ?? 0.16 } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, m.userData.u, { uTinta: U.tinta, uPapel: U.papel, uFlash: o.flash ? U.flash : U.zero, uNevoa: U.nevoa });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;varying float vD;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvL=position;vD=-mvPosition.z;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vL;varying float vD;
        uniform vec3 uCor,uTinta,uPapel;uniform float uF,uMin,uFlash,uNevoa;${GRAO}`)
        .replace('#include <opaque_fragment>', `
        float lz=(reflectedLight.directDiffuse.r+reflectedLight.indirectDiffuse.r)/max(diffuseColor.r,.04);
        float p=(vL.y+vL.x*.45+vL.z*.3+.10*sin(vL.x*3.1+vL.y*2.)/max(uF*.4,.4))*uF;
        p+=gn(vL.xz*uF*.7+vL.y*uF*.5)*.35;
        float s=abs(fract(p)-.5)*2.;
        float w=fwidth(p)*1.6+.02;
        float l=clamp((lz-.12)/.62,0.,1.); l=mix(uMin,1.12,l);
        float ink=smoothstep(-w,w,s-l);
        ink=mix(ink,clamp(1.-l,0.,1.),smoothstep(.5,1.4,w));
        ink*=1.-step(.985,gr(floor(gl_FragCoord.xy/2.)))*.5;
        vec3 base=uCor*diffuseColor.rgb;
        vec3 f=mix(base,uTinta,ink);
        f=mix(f,vec3(1.),uFlash*.75);
        f=mix(f,uPapel,clamp((vD-38.)/uNevoa,0.,.86));
        gl_FragColor=vec4(f,1.);`);
    };
    return m;
  }
  let matLinha;
  function chapado(cor, o = {}) { return new T.MeshBasicMaterial({ color: cor, ...o }); }
  function forma(frag, uni, o = {}) {
    return new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uT: U.tempo, ...uni },
      vertexShader: 'varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 vU;varying vec3 vP;uniform float uT;${GRAO}${frag}`, ...o });
  }
  const FIM = '\n#include <colorspace_fragment>\n';

  // Malha com contorno de tinta grosso (casca invertida)
  function peca(geo, mat, x = 0, y = 0, z = 0, b = 0.09, sombra = true) {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = sombra; m.receiveShadow = false;
    if (b) {
      geo.computeBoundingBox(); const s = geo.boundingBox.getSize(new T.Vector3()), c = geo.boundingBox.getCenter(new T.Vector3());
      const o = new T.Mesh(geo, matLinha), k = v => 1 + 2 * b / Math.max(v, 0.12);
      o.scale.set(k(s.x), k(s.y), k(s.z)); o.position.set(c.x * (1 - o.scale.x), c.y * (1 - o.scale.y), c.z * (1 - o.scale.z)); m.add(o);
    }
    return m;
  }
  const cil = (a, b, h, n = 12, ...r) => new T.CylinderGeometry(a, b, h, n, ...r), cx = (a, b, c) => new T.BoxGeometry(a, b, c), esf = (r, a = 18, b = 12) => new T.SphereGeometry(r, a, b);
  function extr(pts, h) { const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))); const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.translate(0, 0, -h / 2); return g; }
  function estrela(r, n = 5, k = 0.45) { const p = []; for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * 6.283 + Math.PI / 2, q = i % 2 ? r * k : r; p.push([Math.cos(a) * q, Math.sin(a) * q]); } return p; }

  /* ---------- personagens ---------- */
  function olhos(g, y, z, dx, r, branco) {
    for (const s of [-1, 1]) { g.add(peca(esf(r, 12, 8), chapado(branco || OSSO), s * dx, y, z, r * 0.28, false)); g.add(peca(esf(r * 0.45, 10, 8), chapado(TINTA), s * dx * 0.92, y - r * 0.1, z + r * 0.75, 0, false)); }
  }
  function capuz(cor, freq, esc, b) {   // o mesmo corpo serve pra você e pro último titã
    const g = new T.Group(), m = talho(cor, freq, { flash: esc > 3 }), corpo = new T.Group(); g.add(corpo);
    const e = v => v * esc;
    corpo.add(peca(cil(e(.2), e(.62), e(1.15), 9), m, 0, e(.62), 0, b));
    const cab = new T.Group(); cab.position.y = e(1.32); g.add(cab);
    cab.add(peca(esf(e(.42), 14, 10), m, 0, 0, 0, b));
    const bico = peca(new T.ConeGeometry(e(.3), e(.62), 9), m, 0, e(.36), e(-.2), b); bico.rotation.x = -.75; cab.add(bico);
    const rosto = peca(esf(e(.32), 14, 10), chapado(TINTA), 0, e(-.03), e(.17), 0, false); cab.add(rosto);
    for (const s of [-1, 1]) cab.add(peca(esf(e(.065), 8, 6), chapado(OSSO), s * e(.12), 0, e(.46), 0, false));
    return { g, corpo, cab, m };
  }
  function arma(cls, cor) {
    const g = new T.Group(), ferro = talho(OSSO, 9), pau = talho('#9a5a2a', 9), c = talho(cor, 8);
    if (cls === 'fuzil') { const b = peca(cil(.07, .09, 1.1, 7), ferro, 0, 0, .35, .035); b.rotation.x = Math.PI / 2; g.add(b, peca(cx(.14, .26, .4), pau, 0, -.06, -.1, .035)); }
    if (cls === 'marreta') { const b = peca(cil(.06, .06, 1.5, 6), pau, 0, .3, 0, .035); g.add(b, peca(cx(.95, .5, .5), ferro, 0, 1.1, 0, .05)); }
    if (cls === 'domo') { const b = peca(cil(.62, .62, .12, 14), c, 0, .1, .25, .04); b.rotation.x = Math.PI / 2; g.add(b, peca(esf(.2, 10, 8), ferro, 0, .1, .34, .03)); }
    if (cls === 'canhao') { const b = peca(cil(.26, .2, 1.4, 10), c, 0, .1, .3, .05); b.rotation.x = Math.PI / 2; const a = peca(cil(.32, .32, .16, 10), ferro, 0, .1, .98, .04); a.rotation.x = Math.PI / 2; g.add(b, a); }
    return g;
  }
  function fazerEu(id, cls, vivo, sombra) {
    const cor = sombra ? '#3a2f2a' : vivo ? OSSO : CORES[id % 12], c2 = sombra ? PERIGO : CORES[id % 12];
    const k = capuz(cor, 6, 1, .055), g = new T.Group(); g.add(k.g);
    const mc = talho(c2, 8), cach = [];
    k.g.add(peca(new T.TorusGeometry(.3, .11, 6, 12).rotateX(Math.PI / 2), mc, 0, 1.03, 0, .04));
    let pai = k.g; for (let i = 0; i < 3; i++) { const s = new T.Group(); s.position.set(i ? 0 : .12, i ? 0 : 1.03, i ? -.36 : -.28); s.add(peca(cx(.24 - i * .02, .07, .38), mc, 0, 0, -.18, .035)); pai.add(s); pai = s; cach.push(s); }
    const mao = new T.Group(); mao.position.set(.5, .72, .15); mao.add(arma(cls, c2)); k.g.add(mao);
    const cruz = new T.Group(), mp = talho(cor, 7); cruz.add(peca(cx(.16, 1.1, .16), mp, 0, .5, 0, .05), peca(cx(.66, .16, .16), mp, 0, .72, 0, .05)); cruz.visible = false; g.add(cruz);
    let aro = null;
    if (vivo) { aro = new T.Mesh(new T.RingGeometry(.82, 1.02, 28).rotateX(-Math.PI / 2), chapado(OSSO)); aro.position.y = .05; const a2 = new T.Mesh(new T.RingGeometry(.76, 1.09, 28).rotateX(-Math.PI / 2), chapado(TINTA)); a2.position.y = .035; g.add(aro, a2); }
    cena.add(g);
    return { g, k, mao, cach, cruz, aro, cls, id, vivo, fase: id * 1.7 };
  }

  function mao(mat) {
    const g = new T.Group(); g.add(peca(cx(2.5, 1.5, 2.3), mat, 0, 0, 0, .13));
    for (let i = 0; i < 4; i++) g.add(peca(cx(.56, 1.0, 1.3), mat, -.93 + i * .62, -.35, 1.35, .1));
    const p = peca(cx(.7, .8, 1.5), mat, 1.5, -.1, .3, .1); p.rotation.y = .5; g.add(p);
    g.add(peca(cil(1.15, 1.35, .9, 10), talho(OSSO, 3, { flash: 1 }), 0, 1.05, -.2, .12)); return g;
  }
  function fazerBicho(n) {
    const P = PAPEIS[n], g = new T.Group(), corpo = new T.Group(), cab = new T.Group(); g.add(corpo, cab);
    const A = talho(P.bicho, 1.7, { flash: 1 }), B = talho(P.bicho2, 1.9, { flash: 1 }), C = talho('#4a2c1a', 2, { flash: 1 });
    let gira = null;
    if (n === 0) {        // Porteiro: cangaceiro de chapéu meia-lua
      corpo.add(peca(cil(2.9, 4.6, 7, 11), A, 0, 3.3, 0, .16), peca(cil(4.0, 4.25, .9, 11), C, 0, 2.6, 0, .13), peca(cil(1.3, 2.9, 1.8, 11), A, 0, 7.6, 0, .14));
      corpo.add(peca(extr(estrela(.95, 8, .55), .5), B, 0, 2.6, 4.2, .1));
      for (const s of [-1, 1]) { const t = peca(new T.TorusGeometry(3.75, .34, 6, 30), C, 0, 4.7, 0, .1); t.rotation.set(1.2, s * .62, 0); corpo.add(t); corpo.add(peca(esf(1.5, 12, 9), B, s * 3.2, 6.8, 0, .14)); }
      cab.add(peca(esf(1.95), A, 0, 0, 0, .15), peca(esf(.5, 10, 8), A, 0, -.15, 1.95, .1)); olhos(cab, .35, 1.6, .75, .42);
      for (const s of [-1, 1]) { const b = peca(new T.ConeGeometry(.42, 1.9, 7), chapado(TINTA), s * .95, -.75, 1.75, 0); b.rotation.z = s * (Math.PI / 2 + .35) * -1; cab.add(b); }
      const lua = []; for (let i = 0; i <= 18; i++) { const a = Math.PI * i / 18; lua.push([Math.cos(a) * 3.5, Math.sin(a) * 2.7]); } lua.push([-2.3, -.45], [0, -.1], [2.3, -.45]);
      const chap = new T.Group(); chap.position.set(0, .95, .35); chap.add(peca(extr(lua, .75), C, 0, 0, 0, .15), peca(cil(1.9, 2.05, 1, 12), C, 0, .3, -.6, .13));
      for (const s of [-1, 0, 1]) chap.add(peca(extr(estrela(s ? .5 : .75), .25), B, s * 1.75, s ? 1.05 : 1.35, .5, .07));
      chap.add(peca(cx(5, .24, .2), B, 0, .15, .48, .06)); cab.add(chap);
    } else if (n === 1) { // Cadeado: boi com argola de chifre
      const cxp = [[-4, -3.4], [4, -3.4], [4.5, 1.6], [3, 3.3], [-3, 3.3], [-4.5, 1.6]];
      corpo.add(peca(extr(cxp, 5), A, 0, 4, 0, .17), peca(cx(8.9, .8, 5.5), C, 0, 1.2, 0, .13));
      const fur = new T.Group(); fur.position.set(0, 4.2, 2.6); fur.add(peca(cil(1.15, 1.15, .4, 16).rotateX(Math.PI / 2), chapado(TINTA), 0, .5, 0, 0), peca(extr([[-.45, 0], [.45, 0], [.95, -2.1], [-.95, -2.1]], .4), chapado(TINTA), 0, 0, 0, 0)); corpo.add(fur);
      corpo.add(peca(cil(1.7, 1.7, .35, 16).rotateX(Math.PI / 2), B, 0, 4.7, 2.45, .1));
      for (const x of [-3.2, 3.2]) for (const y of [2.3, 5.6]) corpo.add(peca(esf(.35, 8, 6), B, x, y, 2.55, .08));
      cab.add(peca(cx(3.2, 2.7, 2.7), A, 0, .1, 0, .15), peca(cx(2.2, 1.4, 1.2), B, 0, -.95, 1.6, .13)); olhos(cab, .55, 1.4, .9, .42);
      for (const s of [-1, 1]) { cab.add(peca(esf(.17, 8, 6), chapado(TINTA), s * .5, -.8, 2.22, 0)); const o = peca(new T.ConeGeometry(.5, 1.5, 7), A, s * 2.2, .6, -.2, .1); o.rotation.z = -s * 1.9; cab.add(o); }
      cab.add(peca(new T.TorusGeometry(2.1, .42, 8, 22, Math.PI), B, 0, 1.3, 0, .12)); const ar = peca(new T.TorusGeometry(.5, .1, 6, 16), B, 0, -1.55, 2.25, .05); cab.add(ar);
    } else if (n === 2) { // Carrossel: ciranda de saia rodada
      gira = new T.Group(); corpo.add(gira);
      const cores = [P.bicho, OSSO, P.bicho2];
      for (let i = 0; i < 3; i++) gira.add(peca(cil(1.6 + (2 - i) * .75, 2.6 + (2 - i) * 1.1, 2.5, 14), talho(cores[i], 1.8, { flash: 1 }), 0, 1.2 + i * 2.05, 0, .15));
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, f = peca(cx(.55, 6.6, .12), talho(cores[(i + 1) % 3], 2, { flash: 1 }), Math.sin(a) * 3.3, 3.4, Math.cos(a) * 3.3, .08); f.rotation.order = 'YXZ'; f.rotation.set(-.42, a, 0); gira.add(f); }
      cab.add(peca(esf(1.75), B, 0, 0, 0, .15)); const meia = peca(new T.SphereGeometry(1.8, 14, 12, Math.PI / 2, Math.PI), chapado(TINTA), 0, 0, 0, 0); cab.add(meia); olhos(cab, .25, 1.45, .7, .45);
      cab.add(peca(cx(1.1, .22, .3), chapado(PERIGO), 0, -.85, 1.6, .06));
      const cop = new T.Group(); cop.position.y = 1.9; cop.add(peca(new T.ConeGeometry(4.2, 2.3, 12), A, 0, .8, 0, .16));
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, b = peca(extr([[-.5, .5], [.5, .5], [.5, -.7], [0, -.3], [-.5, -.7]], .1), talho(cores[i % 3], 3, { flash: 1 }), Math.sin(a) * 4, -.8, Math.cos(a) * 4, .07); b.rotation.y = a; cop.add(b); }
      cab.add(cop); g.userData.cop = cop;
    } else {              // O Último Eu: você, só que enorme
      const k = capuz(P.bicho, .75, 6.2, .18); corpo.add(k.corpo); k.cab.position.set(0, 0, 0); cab.add(k.cab); cab.userData.escala = 1;
      const S = talho(PERIGO, 1.6, { flash: 1 }); corpo.add(peca(new T.TorusGeometry(2.1, .7, 8, 18).rotateX(Math.PI / 2), S, 0, 7.6, 0, .14)); const c = peca(cx(1.7, .4, 6.5), S, 1, 6.6, -4, .13); c.rotation.x = -.5; corpo.add(c);
    }
    const M = [mao(n === 3 ? B : A), mao(n === 3 ? B : A)]; M[1].scale.x = -1; M.forEach((m, i) => { m.position.set(i ? 8 : -8, 5, 4); cena.add(m); });
    cena.add(g);
    return { g, corpo, cab, M, gira, yaw: 0, pecas: null, n };
  }

  /* ---------- cenário ---------- */
  function texturaChao() {
    const c = document.createElement('canvas'); c.width = c.height = 2048; const x = c.getContext('2d'); x.translate(1024, 1024);
    x.fillStyle = '#fff'; x.fillRect(-1024, -1024, 2048, 2048); x.fillStyle = x.strokeStyle = '#000';
    const S = 1024 / ARENA; let q = 7; const rr = () => (q = (q * 16807) % 2147483647) / 2147483647;
    const anel = (r, w) => { x.lineWidth = w * S; x.beginPath(); for (let i = 0; i <= 180; i++) { const a = i / 180 * 6.2832, k = r * S + (i % 180 ? (rr() - .5) * 5 : 0); x.lineTo(Math.sin(a) * k, Math.cos(a) * k); } x.stroke(); };
    anel(19.5, .7); anel(18.6, .12); anel(15.2, .16); anel(9.6, .3); anel(9.05, .09);
    for (let i = 0; i < 60; i++) { x.save(); x.rotate(i / 60 * 6.2832); const f = i % 5 === 0; x.beginPath(); x.moveTo(-(f ? .22 : .07) * S, 18.6 * S); x.lineTo((f ? .22 : .07) * S, 18.6 * S); x.lineTo(0, (f ? 17.2 : 17.9) * S); x.fill(); x.restore(); }
    // raios entalhados em volta do titã
    for (let i = 0; i < 48; i++) { x.save(); x.rotate(i / 48 * 6.2832 + .02); const l = i % 2 ? 7.2 : 8.7; x.beginPath(); x.moveTo(-.28 * S, 4 * S); x.lineTo(.28 * S, 4 * S); x.lineTo((rr() - .5) * 8, l * S); x.fill(); x.restore(); }
    // lascas curtas da goiva
    for (let i = 0; i < 520; i++) { const a = rr() * 6.283, r = (10.2 + rr() * 8) * S; x.save(); x.rotate(a); x.translate(0, r); x.rotate((rr() - .5) * .3); x.beginPath(); const L = 10 + rr() * 34; x.moveTo(-L, 0); x.quadraticCurveTo(0, 3 + rr() * 3, L, 0); x.quadraticCurveTo(0, -1, -L, 0); x.fill(); x.restore(); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${2.3 * S}px "Alfa Slab One", serif`;
    for (let i = 0; i < 12; i++) { const a = -i / 12 * 6.2832; x.save(); x.rotate(a); x.translate(0, 12.5 * S); x.fillStyle = '#fff'; x.fillRect(-2 * S, -1.5 * S, 4 * S, 3 * S); x.fillStyle = '#000'; x.fillText(i ? String(Math.round(i * 2.5)) : '30', 0, 0); x.restore(); }
    const t = new T.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace; return t;
  }

  const fixos = [];
  function montarNivel(n) {
    for (const o of fixos) cena.remove(o); fixos.length = 0;
    if (bicho) { cena.remove(bicho.g); bicho.M.forEach(m => cena.remove(m)); }
    const P = PAPEIS[n]; U.papel.value.set(P.papel); U.tinta.value.set(TINTA); U.noite.value = P.noite; matLinha.color.set(P.noite ? '#0b0807' : TINTA);
    chaoMat.userData.u.uCor.value.set(P.chao); R.setClearColor(P.papel);
    const add = o => { cena.add(o); fixos.push(o); return o; };
    let q = 31 + n * 77; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
    // terra em volta
    const terra = add(new T.Mesh(new T.CircleGeometry(170, 48).rotateX(-Math.PI / 2), forma(`uniform vec3 uP,uI;uniform float uN;void main(){
      float d=length(vP.xz);float f=vP.z*.22+gn(vP.xz*.12)*3.2;float s=abs(fract(f)-.5)*2.;float w=fwidth(f)*1.5+.01;
      float g=smoothstep(.45,.8,gn(vP.xz*vec2(.05,.16)+3.));float i=smoothstep(1.-.42*g-w,1.-.42*g+w,s)*(1.-smoothstep(70.,150.,d));
      gl_FragColor=vec4(mix(uP,uI,i*(uN>.5?.75:.9)),1.);${FIM}}`, { uP: { value: col(P.papel) }, uI: { value: col(P.noite ? '#e9dcc0' : TINTA) }, uN: U.noite }, { transparent: false, depthWrite: true })));
    terra.position.y = -2.2;
    const verde = talho(P.noite ? '#6d6455' : ['#4d8f4a', '#d9692b', '#2f8a6c'][n], 1.6), pedra = talho(P.noite ? '#8d8370' : P.chao, .5);
    for (let i = 0; i < 34; i++) {       // mandacarus
      const a = r() * 6.283, d = 33 + r() * 50, h = 3.5 + r() * 5, g = new T.Group(); g.position.set(Math.sin(a) * d, -2.2, Math.cos(a) * d); g.rotation.y = r() * 6;
      g.add(peca(new T.CapsuleGeometry(.62, h, 4, 9), verde, 0, h / 2, 0, .12));
      for (const s of [-1, 1]) if (r() > .2) { const y = h * (.35 + r() * .3), b = 1.4 + r() * 2; g.add(peca(new T.CapsuleGeometry(.4, 1.3, 4, 8).rotateZ(Math.PI / 2), verde, s * 1.1, y, 0, .1), peca(new T.CapsuleGeometry(.42, b, 4, 8), verde, s * 1.9, y + b / 2, 0, .1)); }
      add(g);
    }
    for (let i = 0; i < 15; i++) {       // chapadas no horizonte
      const a = i / 15 * 6.283 + r() * .3, d = 95 + r() * 30, w = 12 + r() * 16, h = 9 + r() * 20;
      const m = peca(cil(w * .66, w, h, 7), pedra, Math.sin(a) * d, h / 2 - 3, Math.cos(a) * d, .5, false); m.rotation.y = r() * 6; add(m);
    }
    const urubu = extr([[0, .15], [.7, .55], [2, .1], [.9, .2], [.25, -.25], [0, -.1], [-.25, -.25], [-.9, .2], [-2, .1], [-.7, .55]], .05);
    trilha = []; for (let i = 0; i < 7; i++) { const m = new T.Mesh(urubu, chapado(P.noite ? OSSO : TINTA, { side: T.DoubleSide })); m.userData = { a: r() * 6.28, d: 22 + r() * 22, y: 19 + r() * 12, v: .12 + r() * .1 }; m.scale.setScalar(.8 + r() * .6); add(m); trilha.push(m); }
    bicho = fazerBicho(n);
  }

  /* ---------- piscinas ---------- */
  const zonas = [], ondas = [], feixes = [], cupulas = [], dronesV = [], coracoesV = [], travasV = [], sombrasV = [], eusV = [];
  let instOrbe, instOrbeB, instBala, instBalaB, instCav, escudo, mat4, dummy;
  const cavacos = [];
  function piscina(L, i, faz) { while (L.length <= i) { const o = faz(L.length); cena.add(o.g || o); L.push(o); } return L[i]; }
  const visiveis = (L, n) => { for (let i = 0; i < L.length; i++) (L[i].g || L[i]).visible = i < n; };

  function iniciar(three, canvas) {
    T = three;
    U = { tinta: { value: col(TINTA) }, papel: { value: col('#f3c02f') }, flash: { value: 0 }, zero: { value: 0 }, nevoa: { value: 95 }, tempo: { value: 0 }, noite: { value: 0 }, nuvem: { value: 1 } };
    R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.toneMapping = T.NoToneMapping;
    cena = new T.Scene(); cam = new T.PerspectiveCamera(58, 1, .1, 400);
    matLinha = new T.MeshBasicMaterial({ color: TINTA, side: T.BackSide });
    cena.add(new T.AmbientLight('#fff', .55)); sol = new T.DirectionalLight('#fff', 2.6); sol.position.set(-22, 34, 14); sol.castShadow = true;
    sol.shadow.mapSize.set(2048, 2048); Object.assign(sol.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 5, far: 90 }); sol.shadow.bias = -.002; cena.add(sol);
    // céu: papel liso, sol entalhado com raios, nuvens riscadas
    ceu = new T.Mesh(new T.SphereGeometry(300, 40, 24), forma(`uniform vec3 uP,uI;uniform float uN,uV;void main(){
      vec3 d=normalize(vP);vec3 s=normalize(vec3(-.42,.34,-.84));vec3 rx=normalize(cross(s,vec3(0,1,0))),ry=cross(rx,s);
      vec2 q=vec2(dot(d,rx),dot(d,ry));float r=acos(clamp(dot(d,s),-1.,1.));float a=atan(q.y,q.x);
      float I=0.;float w=fwidth(r)*1.2+.0005;
      float disco=smoothstep(.17+w,.17-w,r);float miolo=smoothstep(.145+w,.145-w,r);
      I=max(I,disco-miolo);
      float f=q.y*46.+sin(q.x*30.)*.5;float ln=abs(fract(f)-.5)*2.;float lw=fwidth(f)*1.4;I=max(I,miolo*smoothstep(.72-lw,.72+lw,ln)*step(q.x*.6+q.y,.02));
      float na=a*28./6.2832;float ra=abs(fract(na)-.5)*2.;float comp=(mod(floor(na),2.)<1.)?.34:.27;
      float aw=min(fwidth(ra)*1.2,.3);float lar=.62*(1.-smoothstep(.19,comp,r));
      I=max(I,smoothstep(1.-lar-aw,1.-lar+aw,ra)*step(.195,r)*step(r,comp));
      float az=atan(d.x,d.z);vec2 c=vec2(az*3.2,d.y*13.);float n=gn(c*vec2(1.5,.8)+vec2(uT*.02,4.))*.65+gn(c*vec2(3.4,2.2)+vec2(uT*.03,9.))*.35;
      float nuv=smoothstep(.60,.68,n)*smoothstep(.10,.2,d.y)*(1.-smoothstep(.45,.6,d.y));nuv*=smoothstep(.42,.62,r)*(1.-smoothstep(2.6,2.95,abs(az)));nuv=smoothstep(.35,.5,nuv)*uV;
      float cf=d.y*78.+gn(c*2.)*1.3;float cl=abs(fract(cf)-.5)*2.;float cw=fwidth(cf)*1.3;I=max(I,nuv*smoothstep(.62-cw,.62+cw,cl));
      vec3 cor=mix(uP,uN>.5?vec3(.95,.88,.74):vec3(1.,.97,.88),uN>.5?miolo:miolo*.9);
      vec3 it=uN>.5&&miolo<.5?vec3(.80,.72,.58):uI;
      cor=mix(cor,it,I);cor*=.975+.05*gr(floor(gl_FragCoord.xy/2.));gl_FragColor=vec4(cor,1.);${FIM}}`, { uP: U.papel, uI: U.tinta, uN: U.noite, uV: U.nuvem }, { side: T.BackSide, transparent: false }));
    cena.add(ceu);
    chaoMat = talho('#f8d978', .0001, { map: texturaChao(), min: .3 }); chaoMat.userData.u.uF.value = 2.2;
    const chao = new T.Mesh(new T.CircleGeometry(ARENA, 96).rotateX(-Math.PI / 2), chaoMat); chao.receiveShadow = true; cena.add(chao);
    const borda = peca(cil(ARENA + .5, ARENA - .6, 2.4, 60), talho('#8a5a2b', 1.4), 0, -1.26, 0, .15, false); cena.add(borda);
    // o chão É o relógio: um setor riscado cresce por 30 s
    setor = new T.Mesh(new T.RingGeometry(9.7, 15.1, 96, 1).rotateX(-Math.PI / 2), forma(`uniform float uK;void main(){float a=atan(-vP.x,vP.z);if(a<0.)a+=6.28318;a/=6.28318;
      float r=length(vP.xz);float f=r*2.4+a*10.;float s=abs(fract(f)-.5)*2.;float w=fwidth(f)*1.3;
      float dentro=step(a,uK);float m=max(dentro*smoothstep(.55-w,.55+w,s)*.8,step(abs(a-uK)*r*6.28,.16));
      if(m<.05)discard;gl_FragColor=vec4(.09,.07,.06,m);${FIM}}`, { uK: { value: 0 } })); setor.position.y = .02; setor.renderOrder = 1; cena.add(setor);
    const g1 = new T.IcosahedronGeometry(.42, 1), g2 = new T.IcosahedronGeometry(.56, 1);
    const inst = (g, m, n) => { const i = new T.InstancedMesh(g, m, n); i.frustumCulled = false; i.count = 0; cena.add(i); return i; };
    instOrbe = inst(g1, chapado('#ff3a26'), 420); instOrbeB = inst(g2, new T.MeshBasicMaterial({ color: TINTA, side: T.BackSide }), 420);
    instBala = inst(cx(.13, .13, 1.5), chapado('#fff'), 500); instBalaB = inst(cx(.25, .25, 1.7), new T.MeshBasicMaterial({ color: TINTA, side: T.BackSide }), 500);
    instCav = inst(extr([[0, .3], [.17, -.2], [-.14, -.24]], .06), chapado('#fff'), 700); instCav.setColorAt(0, col('#fff')); instBala.setColorAt(0, col('#fff'));
    mat4 = new T.Matrix4(); dummy = new T.Object3D();
    escudo = new T.Mesh(new T.SphereGeometry(8, 36, 24), forma(`uniform vec3 uC;uniform float uA;void main(){float f=vU.y*30.+sin(vU.x*6.2832*9.+uT)*.35;float s=abs(fract(f+uT*.2)-.5)*2.;float w=fwidth(f)*1.2;
      float m=smoothstep(.74-w,.74+w,s)*uA;if(m<.03)discard;gl_FragColor=vec4(uC,m);${FIM}}`, { uC: { value: col(TINTA) }, uA: { value: 0 } })); escudo.position.y = 5; escudo.scale.y = 1.15; cena.add(escudo);
    redimensionar();
  }
  let pr = 1;
  function redimensionar() { if (!R) return; const w = innerWidth, h = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio, 2) * pr); R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 76 : 58; cam.updateProjectionMatrix(); }
  function qualidade(k) { pr = k; redimensionar(); }

  function lascas(x, y, z, n, cor, f = 1) {
    for (let i = 0; i < n && cavacos.length < 690; i++) { const a = Math.random() * 6.28, v = Math.random() * 7 * f; cavacos.push({ x, y, z, vx: Math.sin(a) * v, vy: (Math.random() * 8 + 1) * f, vz: Math.cos(a) * v, r: Math.random() * 6, w: (Math.random() - .5) * 14, s: (.4 + Math.random() * .9) * Math.min(f, 1.8), t: .5 + Math.random() * .6, cor }); }
  }

  const corT = {}; const corDe = c => corT[c] || (corT[c] = col(c));
  let tremor = 0, camP, camO, golpeB = 0;
  // S: estado (Sim ou foto). a: fração entre dois passos. o: {cam, dt, rebob}
  function desenhar(S, a, o) {
    const dt = o.dt, t = S.t + (o.rebob ? 0 : a); U.tempo.value += dt; U.flash.value = Math.max(0, U.flash.value - dt * 9);
    setor.material.uniforms.uK.value = clamp(t / LOOP, 0, 1); setor.visible = !o.vitrine; U.nuvem.value = o.cam === 'menu' ? 0 : 1; ceu.rotation.y = o.cam === 'menu' ? -.21 : 0;
    for (const u of trilha) { const d = u.userData; d.a += dt * d.v; u.position.set(Math.sin(d.a) * d.d, d.y, Math.cos(d.a) * d.d); u.rotation.y = d.a + Math.PI / 2; u.rotation.x = -.6; u.scale.y = u.scale.x * (.7 + .4 * Math.sin(U.tempo.value * 3 + d.d)); }

    // --- eus
    const vivo = S.eus.find(e => e.id === o.vivoId) || S.eus[S.eus.length - 1];
    S.eus.forEach((e, i) => {
      let v = eusV[i]; const ev = e.id === o.vivoId;
      if (!v || v.id !== e.id || v.cls !== e.cls || v.vivo !== ev) { if (v) cena.remove(v.g); v = eusV[i] = fazerEu(e.id, e.cls, ev, false); }
      poseEu(v, e, a, dt, o);
    });
    while (eusV.length > S.eus.length) cena.remove(eusV.pop().g);
    S.sombras.forEach((e, i) => {
      const c = e.cls || S.eus[i].cls; let v = sombrasV[i];
      if (!v || v.cls !== c) { if (v) cena.remove(v.g); v = sombrasV[i] = fazerEu(0, c, false, true); }
      v.g.visible = e.vivo; if (e.vivo) poseEu(v, { ...e, px: e.px ?? e.x, pz: e.pz ?? e.z, alive: true, mov: 1, dash: 0, golpe: 0, esp: 0, inv: 0 }, a, dt, o);
    });
    while (sombrasV.length > S.sombras.length) cena.remove(sombrasV.pop().g);

    // --- titã
    const B = bicho, h = cabeca(t), al = vivo || { x: 0, z: 16 };
    if (!B.pecas) {
      let d = Math.atan2(al.x, al.z) - B.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); B.yaw += d * Math.min(1, dt * 2.2); const s = Math.sin(U.tempo.value * 2.1);
      const dano = 1 - S.hp / S.hpMax;
      B.corpo.rotation.set(h.z * .03, B.yaw, -h.x * .03); B.corpo.scale.set(1 - s * .012, 1 + s * .015, 1 - s * .012);
      B.cab.position.set(h.x, h.y, h.z); B.cab.rotation.set(.12 + dano * .12 * Math.sin(t * .3), B.yaw + d * .6, h.x * -.05);
      if (B.gira) { B.gira.rotation.y += dt * .9; B.g.userData.cop.rotation.y -= dt * .7; }
      B.M.forEach((m, i) => {
        const p = S.perigos.find(p => p.k === 's' && p.mao === i && t < p.fim + 24), ya = B.yaw + (i ? .95 : -.95);
        let x = Math.sin(ya) * 8.2, z = Math.cos(ya) * 8.2, y = 4.8 + Math.sin(U.tempo.value * 1.7 + i * 2) * .6, k = 6, rx = .3;
        const rai = S.perigos.find(p => p.k === 'b' || (p.k === 'w' && t < p.ini)); if (rai) { y = 9.5; }
        if (p) { const f = clamp((t - p.de) / (p.fim - p.de), 0, 1); x = p.x; z = p.z; if (f < .78) { y = 9.5; k = 9; } else { y = lerp(9.5, 1.1, Math.pow((f - .78) / .22, 2)); k = 60; } rx = f >= 1 ? 0 : -.4; }
        const q = o.rebob ? .6 : Math.min(1, dt * k); m.position.set(lerp(m.position.x, x, q), lerp(m.position.y, y, q), lerp(m.position.z, z, q)); m.rotation.set(rx, B.yaw, 0);
      });
    } else for (const p of B.pecas) { p.v.y -= dt * 16; p.o.position.addScaledVector(p.v, dt); p.o.rotation.x += p.w.x * dt; p.o.rotation.z += p.w.z * dt; if (p.o.position.y < .5 && p.v.y < 0 && p.o.position.length() < ARENA + 4) { p.v.y *= -.3; p.v.x *= .6; p.v.z *= .6; p.w.multiplyScalar(.4); } }
    escudo.material.uniforms.uA.value = lerp(escudo.material.uniforms.uA.value, S.aberto || S.ganhou || o.vitrine ? 0 : .9, Math.min(1, dt * 8)); escudo.visible = escudo.material.uniforms.uA.value > .04;
    escudo.material.uniforms.uC.value.set(S.nivel === 3 ? OSSO : TINTA);

    // --- perigos
    let nz = 0, no = 0, nf = 0;
    for (const p of S.perigos) {
      if (p.k === 's') {
        const m = piscina(zonas, nz++, () => { const q = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), forma(`uniform float uK,uX;void main(){vec2 q=vU*2.-1.;float r=length(q);if(r>1.)discard;
          float w=fwidth(r)*1.3;float f=(q.x+q.y)*7.;float s=abs(fract(f)-.5)*2.;float fw=fwidth(f)*1.3;
          float an=smoothstep(.90-w,.90+w,r);float en=step(r,uK)*smoothstep(.38-fw,.38+fw,s);float m=max(an,en*.95);
          vec3 c=mix(vec3(.66,.02,.01),vec3(.01),uX);m=max(m,.22)*(1.-uX*.4);gl_FragColor=vec4(c,m);${FIM}}`, { uK: { value: 0 }, uX: { value: 0 } })); q.renderOrder = 2; return q; });
        m.position.set(p.x, .05 + nz * .002, p.z); m.scale.setScalar(p.r); m.material.uniforms.uK.value = clamp((t - p.de) / (p.fim - p.de), 0, 1); m.material.uniforms.uX.value = t >= p.fim ? 1 : 0;
        if (p.mao < 0 && !o.rebob) { /* chuva: um caco cai do céu */ const f = clamp((t - p.fim + 26) / 26, 0, 1); if (f > 0 && f < 1) pedras.push([p.x, 26 * (1 - f * f), p.z]); }
      } else if (p.k === 'w') {
        if (t < p.ini) continue;
        const m = piscina(ondas, no++, () => { const g = new T.Group(), A = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 72, 1, true), forma(`uniform float uR;void main(){float d=vU.x*uR*4.;float s=abs(fract(d)-.5)*2.;float topo=.35+.65*s;if(vU.y>topo)discard;float b=step(topo-.2,vU.y)+step(vU.y,.08);
          gl_FragColor=vec4(mix(vec3(.66,.02,.01),vec3(.01),clamp(b,0.,1.)),1.);${FIM}}`, { uR: { value: 5 } }, { depthWrite: true })); g.add(A); g.userData = A; return g; });
        m.position.set(p.x, .75, p.z); m.scale.set(p.r, 1.5, p.r); m.userData.material.uniforms.uR.value = Math.round(p.r);
      } else {
        const m = piscina(feixes, nf++, () => { const g = new T.Group(); const f = forma(`uniform float uO;void main(){vec2 q=vU;float e=abs(q.x-.5)*2.;float f=q.y*22.-uT*(uO>.5?9.:1.);
          float z=.18*abs(fract(f)-.5)*2.;if(uO>.5){float b=.82+z;if(e>b)discard;vec3 c=e>b-.2?vec3(.01):e>.42+z?vec3(.66,.02,.01):vec3(1.,.9,.72);gl_FragColor=vec4(c,1.);}
          else{if(e>.7||fract(f*.6)>.5)discard;gl_FragColor=vec4(.66,.02,.01,.85);}${FIM}}`, { uO: { value: 0 } }, { depthWrite: true });
          const A = new T.Mesh(new T.PlaneGeometry(2, 16).rotateX(-Math.PI / 2).translate(0, .09, -13), f), Bm = new T.Mesh(new T.PlaneGeometry(2.1, 16).rotateZ(Math.PI / 2).rotateX(0).rotateY(Math.PI / 2).translate(0, 1, -13), f); g.add(A); g.userData = f; return g; });
        m.rotation.y = p.ang + Math.PI; m.userData.uniforms.uO.value = t >= p.ini ? 1 : 0; m.children[0].position.y = t >= p.ini ? .9 : 0;
        if (t >= p.ini && !o.rebob && Math.random() < .5) { const r = 6 + Math.random() * 14; lascas(Math.sin(p.ang) * r, .3, Math.cos(p.ang) * r, 1, TINTA, .7); }
      }
    }
    visiveis(zonas, nz); visiveis(ondas, no); visiveis(feixes, nf);

    // --- orbes
    let n = 0; const ex = o.rebob ? 0 : a;
    for (const b of S.orbes) { if (n > 418) break; dummy.position.set(b.x + b.vx * ex, b.y + b.vy * ex, b.z + b.vz * ex); dummy.rotation.set(t * .1 + n, n, 0); const s = b.missil ? 2.1 : 1; dummy.scale.set(s, s, s); dummy.updateMatrix(); instOrbe.setMatrixAt(n, dummy.matrix); instOrbeB.setMatrixAt(n++, dummy.matrix); }
    for (const p of pedras) { if (n > 418) break; dummy.position.set(...p); dummy.scale.setScalar(2.4); dummy.updateMatrix(); instOrbe.setMatrixAt(n, dummy.matrix); instOrbeB.setMatrixAt(n++, dummy.matrix); } pedras.length = 0;
    instOrbe.count = instOrbeB.count = n; instOrbe.instanceMatrix.needsUpdate = instOrbeB.instanceMatrix.needsUpdate = true;
    n = 0;
    for (const b of S.balas) { if (n > 498) break; dummy.position.set(b.x + b.vx * ex, b.y + b.vy * ex, b.z + b.vz * ex); dummy.lookAt(dummy.position.x + b.vx, dummy.position.y + b.vy, dummy.position.z + b.vz); const s = b.fura ? 3 : 1; dummy.scale.set(s, s, b.fura ? 2 : 1); dummy.updateMatrix(); instBala.setMatrixAt(n, dummy.matrix); instBalaB.setMatrixAt(n, dummy.matrix); instBala.setColorAt(n++, corDe(b.e.id === o.vivoId ? OSSO : CORES[b.e.id % 12])); }
    instBala.count = instBalaB.count = n; instBala.instanceMatrix.needsUpdate = instBalaB.instanceMatrix.needsUpdate = instBala.instanceColor.needsUpdate = true;

    // --- cúpulas, drones, corações, travas
    S.domos.forEach((d, i) => {
      const m = piscina(cupulas, i, () => new T.Mesh(new T.SphereGeometry(1, 30, 14, 0, 6.2832, 0, Math.PI / 2), forma(`uniform vec3 uC;uniform float uA;void main(){float f=vU.y*22.;float s=abs(fract(f-uT*.5)-.5)*2.;float w=fwidth(f)*1.3;float g=abs(fract(vU.x*12.)-.5)*2.;
        float m=max(smoothstep(.72-w,.72+w,s),step(.95,g));gl_FragColor=vec4(uC,max(m*.9,.12)*uA);${FIM}}`, { uC: { value: col('#fff') }, uA: { value: 1 } })));
      const k = Math.min(1, (t - d.de) / 10, (d.ate - t) / 14); m.position.set(d.x, 0, d.z); m.scale.setScalar(d.r * clamp(k, .01, 1)); m.material.uniforms.uC.value.set(CORES[d.id % 12]);
    }); visiveis(cupulas, S.domos.length);
    S.drones.forEach((d, i) => { const m = piscina(dronesV, i, () => { const g = new T.Group(); g.add(peca(extr(estrela(1.1, 6, .55), .5), talho(OSSO, 3), 0, 0, 0, .1), peca(esf(.42, 10, 8), chapado(PERIGO), 0, 0, .3, .08)); return g; }); m.position.set(d.x, d.y, d.z); m.lookAt(al.x, 1.5, al.z); m.children[0].rotation.z = t * .04; }); visiveis(dronesV, S.drones.length);
    S.coracoes.forEach((c, i) => {
      const m = piscina(coracoesV, i, () => { const p = []; for (let k = 0; k < 26; k++) { const q = k / 26 * 6.283; p.push([16 * Math.sin(q) ** 3 * .085, (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * .085]); } const g = new T.Group(); g.add(peca(extr(p, .8), talho(PERIGO, 2.6), 0, 0, 0, .13)); return g; });
      m.position.set(c.x, c.y, c.z); m.rotation.y = Math.atan2(c.x, c.z); const bt = 1 + .13 * Math.max(0, Math.sin(t / J.BEAT * 6.283)); m.scale.setScalar(c.vivo ? bt : .28);
    }); visiveis(coracoesV, S.coracoes.length);
    S.travas.forEach((p, i) => {
      const m = piscina(travasV, i, () => { const g = new T.Group(), f = forma(`uniform float uL;void main(){vec2 q=vU*2.-1.;float r=length(q);if(r>1.)discard;float w=fwidth(r)*1.3;float an=smoothstep(.86-w,.86+w,r);vec2 k=q-vec2(0.,.15);
        float fec=max(step(length(k),.24),step(abs(q.x),.11-.16*q.y)*step(-.5,q.y)*step(q.y,.1));float s=step(.5,fract(atan(q.y,q.x)*24./6.2832+uT*.3))*step(.7,r)*step(r,.8);
        float m=max(max(an,s),fec);vec3 c=mix(vec3(.98,.9,.74),vec3(.01),m);if(uL>.5)c=mix(vec3(.02,.24,.07),vec3(.98,.9,.74),m);gl_FragColor=vec4(c,1.);${FIM}}`, { uL: { value: 0 } }); const q = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), f); q.renderOrder = 1; g.add(q); g.userData = f; return g; });
      m.position.set(p.x, .04, p.z); m.scale.setScalar(p.r); m.rotation.y = Math.atan2(p.x, p.z); m.userData.uniforms.uL.value = p.on ? 1 : 0;
    }); visiveis(travasV, S.travas.length);

    // --- lascas
    n = 0; for (let i = cavacos.length; i--;) { const c = cavacos[i]; c.t -= dt; if (c.t <= 0) { cavacos[i] = cavacos[cavacos.length - 1]; cavacos.pop(); continue; } c.vy -= 20 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < .1) { c.y = .1; c.vy *= -.3; c.vx *= .7; c.vz *= .7; } c.r += c.w * dt; }
    for (const c of cavacos) { dummy.position.set(c.x, c.y, c.z); dummy.rotation.set(c.r, c.r * .7, c.r * 1.3); dummy.scale.setScalar(c.s * Math.min(1, c.t * 3)); dummy.updateMatrix(); instCav.setMatrixAt(n, dummy.matrix); instCav.setColorAt(n++, corDe(c.cor)); }
    instCav.count = n; instCav.instanceMatrix.needsUpdate = instCav.instanceColor.needsUpdate = true;

    camera(S, a, o, vivo, dt);
    R.render(cena, cam);
  }
  const pedras = [];

  function poseEu(v, e, a, dt, o) {
    const x = o.rebob ? e.x : lerp(e.px, e.x, a), z = o.rebob ? e.z : lerp(e.pz, e.z, a); v.g.position.set(x, 0, z); v.g.visible = !e.sumiu;
    v.cruz.visible = !e.alive; v.k.g.visible = e.alive; if (!e.alive) { v.g.rotation.y = 0; v.cruz.rotation.z = .12; return; }
    v.fase += dt * (3 + e.mov * 13); const k = v.k.g; k.rotation.order = 'YXZ'; k.rotation.y = e.yaw;
    const vx = (e.x - e.px), vz = (e.z - e.pz), f = vx * Math.sin(e.yaw) + vz * Math.cos(e.yaw), l = vx * Math.cos(e.yaw) - vz * Math.sin(e.yaw);
    k.rotation.x = lerp(k.rotation.x, clamp(f * 2, -.8, .8), .25); k.rotation.z = lerp(k.rotation.z, clamp(-l * 2, -.8, .8), .25);
    k.position.y = Math.abs(Math.sin(v.fase)) * .16 * e.mov; v.k.corpo.scale.y = 1 + Math.sin(v.fase * 2) * .04;
    if (e.cls === 'marreta' && e.esp > 0) k.rotation.y = e.esp * .55;
    k.visible = !(e.inv > 0 && e.dash <= 0 && e.esp <= 0 && Math.floor(e.inv / 5) % 2);
    v.cach.forEach((c, i) => { c.rotation.x = (e.mov > .1 ? -.1 : -.55) + Math.sin(v.fase * .8 - i) * .28; c.rotation.y = clamp(l * 1.6, -.5, .5) + Math.sin(v.fase * .5 - i * .8) * .2; });
    if (e.cls === 'marreta') { v.mao.rotation.x = e.esp > 0 ? 1.4 : e.golpe > 0 ? lerp(1.9, -.7, e.golpe / 16) : -.35; }
    else if (e.cls === 'canhao') { const c = e.carga / 72; v.mao.scale.setScalar(1 + c * .45); v.mao.position.x = .5 + (c > .5 ? (Math.random() - .5) * .07 * c : 0); }
    if (v.cls !== 'marreta') v.mao.rotation.x = -.32;
    if (v.aro) v.aro.scale.setScalar(1);
  }

  let orb = 0;
  function camera(S, a, o, vivo, dt) {
    if (!camP) { camP = new T.Vector3(0, 9, 30); camO = new T.Vector3(0, 6, 0); }
    const p = new T.Vector3(), q = new T.Vector3(); let k = 7; orb += dt;
    if (o.cam === 'jogo' && vivo) {
      const x = lerp(vivo.px, vivo.x, a), z = lerp(vivo.pz, vivo.z, a), r = Math.hypot(x, z) || 1, nx = x / r, nz = z / r, d = (cam.aspect < 1 ? 13 : 11) + Math.max(0, 15 - r) * .75;
      const lx = nz, lz = -nx, m = o.mouse || [0, 0];
      p.set(x + nx * d + lx * 1.6, 7.4 - m[1] * .8, z + nz * d + lz * 1.6); q.set(x * .22 + lx * m[0] * 2.4, 4.7 + m[1] * 1.8, z * .22 + lz * m[0] * 2.4); k = 9;
    } else if (o.cam === 'menu') {
      const w = Math.sin(orb * .12) * .13 + .38, d = cam.aspect < 1 ? 33 : 27.5; p.set(Math.sin(w) * d, 3.1, Math.cos(w) * d); const e = cam.aspect < 1 ? 0 : 9.4; q.set(-e * Math.cos(w), cam.aspect < 1 ? 9.5 : 6.4, e * Math.sin(w)); k = 2.5;
    } else if (o.cam === 'filme') {
      const c = Math.floor(S.t / 262) % 4, w = S.t / 60;
      if (c === 0) { p.set(Math.sin(w * .22) * 29, 8, Math.cos(w * .22) * 29); q.set(0, 5, 0); }
      else if (c === 1) { const e = S.eus[Math.floor(S.t / 262) % S.eus.length], r = Math.hypot(e.x, e.z) || 1; p.set(e.x * (1 + 5 / r) + e.z / r * 2, 2.1, e.z * (1 + 5 / r) - e.x / r * 2); q.set(0, 7, 0); }
      else if (c === 2) { p.set(Math.sin(-w * .3) * 13, 24, Math.cos(-w * .3) * 13); q.set(0, 1, 0); }
      else { p.set(Math.sin(w * .28 + 2) * 23, 1.6, Math.cos(w * .28 + 2) * 23); q.set(0, 6.5, 0); }
      if (desenhar.corte !== c) { desenhar.corte = c; camP.copy(p); camO.copy(q); } k = 6;
    } else if (o.cam === 'queda') { const r = Math.hypot(camP.x, camP.z) || 1; p.set(camP.x / r * 37, 13, camP.z / r * 37); q.set(0, 4, 0); k = 3.5;
    } else { const w = orb * .5; p.set(Math.sin(w) * 27, 12, Math.cos(w) * 27); q.set(0, 4.5, 0); k = 2; }
    const f = 1 - Math.exp(-k * dt); camP.lerp(p, f); camO.lerp(q, f); cam.position.copy(camP);
    tremor = Math.max(0, tremor - dt * 2.4); const s = tremor * tremor * (o.calmo ? .15 : .9);
    cam.position.x += (Math.random() - .5) * s; cam.position.y += (Math.random() - .5) * s; if (cam.position.y < .8) cam.position.y = .8; cam.lookAt(camO);
  }

  // Raio do cursor contra os alvos da simulação; se não pegar nada, mira no plano do titã
  function mirar(S, mx, my) {
    const v = new T.Vector3(mx, my, .5).unproject(cam), O = cam.position, d = v.sub(O).normalize(); let best = null, bt = 1e9;
    for (const a of S.alvos()) {
      const ox = a.x - O.x, oy = a.y - O.y, oz = a.z - O.z, t = ox * d.x + oy * d.y + oz * d.z; if (t < 5) continue;
      const rr = a.r * (a.q === 'cabeca' || a.q === 'corpo' ? 1 : 1.35);
      if (ox * ox + oy * oy + oz * oz - t * t > rr * rr) continue; const at = t - (a.q === 'cabeca' ? 3 : 0); if (at < bt) { bt = at; best = { x: O.x + d.x * t, y: O.y + d.y * t, z: O.z + d.z * t, q: a.q }; }
    }
    if (best) return best;
    let t = Math.hypot(O.x, O.z) / (Math.hypot(d.x, d.z) || 1); if (d.y < 0) t = Math.min(t, (O.y - .8) / -d.y); return { x: O.x + d.x * t, y: O.y + d.y * t, z: O.z + d.z * t, q: null };
  }
  function naTela(x, y, z) { const v = new T.Vector3(x, y, z).project(cam); return v.z > 1 ? null : [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }

  function desmontar() {   // vitória: o titã vira cavaco
    const B = bicho; B.pecas = []; const L = [];
    B.g.updateMatrixWorld(true);
    for (const g of [B.corpo, B.cab, ...(B.gira ? [B.gira] : [])]) for (const m of [...g.children]) if (m !== B.gira) L.push(m);
    for (const m of [...L, ...B.M]) { const cr = Math.hypot(cam.position.x, cam.position.z) || 1, fx = -cam.position.x / cr * 9, fz = -cam.position.z / cr * 9; cena.attach(m); fixos.push(m); const p = m.position; B.pecas.push({ o: m, v: new T.Vector3(fx + p.x * 1.2 + (Math.random() - .5) * 9, 5 + Math.random() * 11, fz + p.z * 1.2 + (Math.random() - .5) * 9), w: new T.Vector3((Math.random() - .5) * 5, 0, (Math.random() - .5) * 5) }); }
    lascas(0, 6, 0, 260, TINTA, 2.6); lascas(0, 9, 0, 120, PAPEIS[B.n].bicho, 2.6); tremor = 1.4;
  }

  window.TELA = { iniciar, montarNivel, desenhar, mirar, naTela, lascas, desmontar, redimensionar, qualidade, CORES, PAPEIS, TINTA, PERIGO, OSSO,
    tremer: v => { tremor = Math.max(tremor, v); }, piscar: v => { U.flash.value = Math.max(U.flash.value, v); }, soltarCamera: () => { camP = null; },
    limpar: () => { cavacos.length = 0; }, get info() { return R.info.render; } };
})();
