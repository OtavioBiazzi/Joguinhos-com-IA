// Desenho. Não existe lâmpada: cada som é uma fonte de "luz" que se espalha e grava anéis na pedra.
// Os anéis são concêntricos à origem do som, então dá pra ler de onde ele veio.
(function () {
  const N = 28, V_SOM = REGRAS.V_SOM, { malhaCaverna, malhaCorpo, ruido } = MUNDO;
  // cor = quem fez o som
  const TINTA = { meu: [.93, .89, .81], eco: [.42, .66, .58], voz: [.95, .72, .30], bicho: [.96, .27, .16], agua: [.36, .46, .56], poco: [.62, .60, .72] };
  const TIPOS = {   // [tinta, segundos até sumir, força, linhas por metro]
    estalo: ['meu', 3.6, 1.05, 4.4], grito: ['meu', 7.5, 1.35, 3.2], passo: ['meu', 1.7, .7, 4.9], furtivo: ['meu', 1.1, .5, 5.7], pedra: ['meu', 3.6, 1.1, 4.9], folego: ['meu', 1.7, .42, 5.7],
    eco: ['eco', 6, 1.05, 3.6], gota: ['agua', 2.4, .75, 5.7], voz: ['voz', 4.6, 1.25, 4.4], falsa: ['voz', 4.6, 1.25, 4.4], achou: ['voz', 6, 1.5, 3.8], poco: ['poco', 5, 1.15, 2.3], pisada: ['bicho', 2.3, 1.15, 4.6], ronco: ['bicho', 2.6, 1.3, 4.6], clique: ['bicho', 1.2, 1.1, 5.7], guincho: ['bicho', 4.5, 1.4, 3.4], nome: ['bicho', 3.4, 1.35, 4.2], tunel: ['meu', 3, 1.3, 1.5], tunel2: ['eco', 3.4, 1.2, 1.5], tunel3: ['bicho', 3, 1.2, 1.5] };
  let T, R, cena, cam, U, caverna, poco, corpos = {}, vozes = [], falsas = [], ouvintes = [], duplo, pedras = [], relogio = 0, tremor = 0, qual = 1;

  const COMUM = `uniform float uT;uniform vec4 uS[${N}],uP[${N}];uniform vec3 uC[${N}];uniform float uSome,uForca,uRubro,uDens;uniform vec3 uTom;varying vec3 vW,vN;varying float vA;
    float h(vec3 p){return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.5453);}
    float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}`;
  // Dois traços, como numa prancha raspada: linha fina de espessura fixa na tela (os anéis)
  // e pontilhado que dá volume (quanto mais som chega, mais denso).
  const FRAG = COMUM + `
    float pontos(vec3 p,float e){vec3 q=p*e,i=floor(q),f=fract(q)-.5;float r=h(i);vec3 o=(vec3(h(i+3.1),h(i+7.7),h(i+1.3))-.5)*.5;return length(f-o)<.36?r:2.;}
    void main(){
      vec3 nn=normalize(vN),v=normalize(cameraPosition-vW);if(dot(nn,v)<0.)nn=-nn;
      float gr=n3(vW*7.),on=n3(vW*1.1),fino=n3(vW*23.);
      if(uSome>0.&&gr*.7+fino*.3<uSome)discard;
      vec3 gx=dFdx(vW),gy=dFdy(vW);float gn=fwidth(on)*.8+fwidth(gr)*.1;
      float dv=distance(cameraPosition,vW),px=max(length(fwidth(vW)),1e-4);
      float ne=log2(.52/px),e0=exp2(floor(ne)),pt=mix(pontos(vW,e0),pontos(vW,e0*2.),step(.5,fract(ne)));
      float ao=mix(.14,1.,smoothstep(.1,.85,vA));vec3 cor=vec3(0.);
      for(int i=0;i<${N};i++){
        vec4 s=uS[i],p=uP[i];float ta=uT-s.w;if(ta<0.||ta>p.y*2.2)continue;
        vec3 q=s.xyz-vW;float d=length(q);if(d>p.x)continue;
        float at=ta-d/${V_SOM.toFixed(1)};if(at<0.)continue;
        float face=max(dot(nn,q/max(d,.01)),0.),longe=1.-d/p.x;
        float a=pow(longe,1.5)*(.06+.94*face)*exp(-at*2.4/p.y)*p.z*uForca*ao;
        float frente=exp(-at*9.)*sqrt(longe)*(.35+.65*ao);
        float lin=floor(p.w*10.)/10.*uDens,k=step(.3,fract(p.w*10.));      // k: tremor, só a voz falsa tem
        float w=d*lin+(on-.5)*.8+(gr-.5)*.10+k*.17*sin(d*8.+uT*23.);
        vec3 dir=q/max(d,.01);float fw=max(lin*length(vec2(dot(dir,gx),dot(dir,gy)))+gn*.7,1e-3),dist=(.5-abs(fract(w)-.5))/fw; // distância até a linha, em pixels
        float esp=.25+1.5*min(a*1.3,1.)+1.6*frente;
        float l=(1.-smoothstep(esp-.45,esp+.55,dist))*smoothstep(.02,.16,a+frente*.6-fino*.10);
        l*=1.-smoothstep(.22,.6,fw);
        float g=step(pt,clamp(a*.95+frente*.35,0.,.86));
        cor=max(cor,uC[i]*max(l*(.30+.9*min(a,1.)+.5*frente),g*(.20+.66*min(a,1.)+.35*frente)));
      }
      float lum=max(cor.r,max(cor.g,cor.b));cor=mix(cor,uTom*lum,uRubro);
      cor*=exp(-dv*.022);gl_FragColor=vec4(cor,1.);}`;
  const VERT = `attribute float ao;varying float vA;varying vec3 vW,vN;uniform float uFase,uAnda,uAlt;void main(){vA=ao;vec3 p=position,n=normal;
      if(uAlt>0.){float y=p.y/uAlt,s=sign(p.x);float perna=smoothstep(.47,.0,y)*smoothstep(.02,.06,abs(p.x));p.z+=sin(uFase*2.4)*s*perna*uAnda*uAlt*.17;p.y+=max(0.,cos(uFase*2.4)*s)*perna*uAnda*.16;
        float braco=smoothstep(.10,.17,abs(p.x)/uAlt*1.6)*smoothstep(.12,.3,y);p.z-=sin(uFase*2.4)*s*braco*uAnda*.22;p.x+=sin(uFase*2.4)*.05*uAnda*y*uAlt;p.z+=uAnda*y*y*uAlt*.06;}
      vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vN=mat3(modelMatrix)*n;gl_Position=projectionMatrix*viewMatrix*w;}`;
  function material(o = {}) {
    return new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, uSome: { value: 0 }, uForca: { value: o.forca || 1 }, uRubro: { value: o.rubro || 0 }, uTom: { value: new T.Vector3(...(o.tom || [1, .3, .18])) }, uFase: { value: 0 }, uAnda: { value: 0 }, uAlt: { value: o.alt || 0 }, uDens: { value: o.dens || 1 } } });
  }
  const geo = g => { const b = new T.BufferGeometry(); b.setAttribute('position', new T.BufferAttribute(g.V, 3)); b.setAttribute('normal', new T.BufferAttribute(g.N, 3)); b.setAttribute('ao', new T.BufferAttribute(g.O, 1)); b.setIndex(new T.BufferAttribute(g.I, 1)); return b; };

  function iniciar(three, tela) {
    T = three; R = new T.WebGLRenderer({ canvas: tela, antialias: true, powerPreference: 'high-performance' }); R.setClearColor('#060607'); R.outputColorSpace = T.LinearSRGBColorSpace;
    cena = new T.Scene(); cam = new T.PerspectiveCamera(74, 1, .06, 220); cam.rotation.order = 'YXZ';
    const v4 = () => Array.from({ length: N }, () => new T.Vector4(0, 0, 0, -999)); U = { uT: { value: 0 }, uS: { value: v4() }, uP: { value: Array.from({ length: N }, () => new T.Vector4(1, 1, 1, 1)) }, uC: { value: Array.from({ length: N }, () => new T.Vector3()) } };
    for (const k of ['voz', 'ouvinte', 'falsa', 'eco']) corpos[k] = geo(malhaCorpo(k));
    // garganta: o poço por onde se cai entre uma profundidade e outra (e o fundo do menu)
    const RA = 90, RB = 420, g = new T.CylinderGeometry(1, 1, 420, RA, RB, true).toNonIndexed ? new T.CylinderGeometry(1, 1, 420, RA, RB, true) : null, P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(x, z), c = Math.cos(a), s = Math.sin(a), r = 5.2 + ruido(s * 1.6 + 9, y * .11, c * 1.6) * 2.1 + ruido(s * 4, y * .5, c * 4) * .7 + ruido(s * 9, y * 1.1, c * 9) * .25; P.setX(i, s * r + ruido(1, y * .03, 5) * 5); P.setZ(i, c * r + ruido(8, y * .03, 2) * 5); }
    g.computeVertexNormals(); g.setAttribute('ao', new T.BufferAttribute(new Float32Array(P.count).fill(1), 1)); poco = new T.Mesh(g, material()); poco.frustumCulled = false; cena.add(poco); redimensionar();
  }
  const eixo = y => [ruido(1, y * .03, 5) * 5, ruido(8, y * .03, 2) * 5];
  function redimensionar() { if (!R) return; const w = innerWidth, h = innerHeight; R.setPixelRatio(Math.min(devicePixelRatio, 1.75) * qual); R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 88 : 74; cam.updateProjectionMatrix(); }

  function carregar(m) {
    for (const o of [caverna, duplo, ...vozes, ...falsas, ...ouvintes, ...pedras]) if (o) { cena.remove(o); if (o === caverna) o.geometry.dispose(); }
    vozes = []; falsas = []; ouvintes = []; pedras = []; duplo = null; caverna = new T.Mesh(geo(malhaCaverna(m)), material()); caverna.frustumCulled = false; cena.add(caverna); silenciar();
  }
  const bolinha = () => { const g = new T.IcosahedronGeometry(.09, 1); g.setAttribute('ao', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); return g; };
  function corpo(nome, o) { const m = new T.Mesh(corpos[nome], material({ dens: 3.2, ...o })); m.frustumCulled = false; cena.add(m); return m; }
  function silenciar() { for (const s of U.uS.value) s.w = -999; }
  function som(s) {
    const c = TIPOS[s.tipo]; if (!c) return; let b = 0, bv = 1e9;
    for (let i = 0; i < N; i++) { const p = U.uP.value[i], v = (p.y * 2.2 - (relogio - U.uS.value[i].w)) * p.x; if (v < bv) { bv = v; b = i; } }
    let tinta = TINTA[s.tumulo ? 'eco' : c[0]]; U.uS.value[b].set(s.x, s.y, s.z, relogio); U.uP.value[b].set(s.R, c[1], c[2], Math.round(c[3] * 10) / 10 + (s.tipo === 'falsa' ? .06 : .0001)); U.uC.value[b].set(...tinta);
  }

  const erra = { y: REGRAS.OLHO };
  function quadro(d, dt, o) {   // o: {modo, cai, alfa}
    relogio += dt; U.uT.value = relogio; const tun = o.modo !== 'jogo'; poco.visible = tun; if (caverna) caverna.visible = !tun;
    for (const l of [vozes, falsas, ouvintes, pedras]) for (const m of l) m.visible = !tun; if (duplo) duplo.visible = !tun;
    if (tun) {
      const y = o.y, e = eixo(y), e2 = eixo(y - 14); cam.position.set(e[0] + (o.ox || 0), y, e[1] + (o.oz || 0)); cam.up.set(0, 0, -1); cam.lookAt(e2[0], y - 14, e2[1]); cam.up.set(0, 1, 0); if (o.giro) cam.rotateZ(o.giro);
    } else if (d) {
      const p = d.p, b = Math.sin(p.balanco * 2.05), v = Math.min(1, (p.vel || 0) / 3), h = o.agacha; erra.y += ((h ? 1.0 : REGRAS.OLHO) - erra.y) * Math.min(1, dt * 9);
      tremor = Math.max(0, tremor - dt * 1.6); const q = tremor * tremor * .13;
      cam.position.set(p.x + Math.cos(p.yaw) * Math.cos(p.balanco * 1.02) * .035 * v + (Math.random() - .5) * q, p.y + erra.y + Math.abs(b) * .055 * v + (Math.random() - .5) * q, p.z); cam.rotation.set(p.pitch, p.yaw, Math.cos(p.balanco * 1.02) * .006 * v);
      if (o.queda) { cam.rotation.z = o.queda * 1.1; cam.position.y -= o.queda * 1.1; }
      const lista = (L, S, nome, op) => { while (L.length < S.length) L.push(corpo(nome, op)); };
      lista(vozes, d.vozes, 'voz', { forca: 1.5 }); d.vozes.forEach((z, i) => { const m = vozes[i]; m.position.set(z.x, z.y - .04, z.z); m.rotation.y = i * 2.1 + 1; m.material.uniforms.uSome.value = z.achada ? Math.min(1.1, (d.t - z.quando - .8) / 4) : 0; m.visible = m.material.uniforms.uSome.value < 1; });
      lista(falsas, d.falsas, 'falsa', { forca: 1.5, alt: 1.7 }); d.falsas.forEach((f, i) => { const m = falsas[i]; m.position.set(f.x, f.y - .04, f.z); const at = f.estado === 'ataca'; m.rotation.y = f.yaw; m.scale.setScalar(at ? 1.15 : 1); m.material.uniforms.uRubro.value = f.estado === 'finge' ? 0 : 1; m.material.uniforms.uFase.value = f.fase * 1.8; m.material.uniforms.uAnda.value = at ? 1.6 : 0; if (at) m.position.x += (Math.random() - .5) * .05; });
      lista(ouvintes, d.ouvintes, 'ouvinte', { forca: 1.35, rubro: .8, alt: 2.9 }); d.ouvintes.forEach((f, i) => { const m = ouvintes[i], u = m.material.uniforms; m.position.set(f.x, f.y - .05, f.z); m.rotation.y = f.yaw + (f.estado === 'espera' ? Math.sin(d.t * 1.7) * .7 : 0); u.uFase.value = f.fase * .95; u.uAnda.value += ((f.vel > .2 ? (f.vel > 4 ? 1.7 : 1) : .06) - u.uAnda.value) * Math.min(1, dt * 6); m.rotation.x = f.estado === 'caca' ? .16 : 0; });
      if (d.duplo) { if (!duplo) duplo = corpo('eco', { forca: 1.6, rubro: .7, alt: 1.85 }); const u = duplo.material.uniforms; duplo.position.set(d.duplo.x, d.duplo.y - .03, d.duplo.z); duplo.rotation.y = d.duplo.yaw; u.uFase.value = d.duplo.fase * 1.15; u.uAnda.value = Math.min(1.3, d.duplo.vel / 3); u.uSome.value = o.some || 0; } else if (duplo) { cena.remove(duplo); duplo = null; }
      while (pedras.length < d.pedras.length) { const m = new T.Mesh(bolinha(), material({ forca: 2 })); cena.add(m); pedras.push(m); } pedras.forEach((m, i) => { const s = d.pedras[i]; m.visible = !!s; if (s) m.position.set(s.x, s.y, s.z); });
    }
    R.render(cena, cam);
  }
  window.CENA = { iniciar, redimensionar, carregar, som, silenciar, quadro, eixo, tremer: v => { tremor = Math.max(tremor, v); }, qualidade: k => { qual = k; redimensionar(); }, get camera() { return cam; }, TINTA };
})();
