// ===== Stick City — rendu 3D, caméra à la troisième personne (Three.js) =====
// Le monde reste simulé en 2D (x, y) ; en 3D : x -> x, y -> z, hauteur -> y.
const R3 = { on: typeof THREE !== 'undefined', lock: null, ready: false };
const view3 = { yaw: 0, pitch: .22, aim: false, idle: 0, d: 58 };
const FLOOR = 41;
let renderer, scene, cam3, hemi, sun, moon, sky, composer, pmrem, envRT, envKey = -9, wallMats = [], lampGlowMat, headGlowMat, beamMat, live = new Map(), frameId = 0, last3 = 0;
let partMesh, decalMesh, bulletLines, lampMesh;
const [_M, _Q, _S, _P, _E, _C, _V] = R3.on ? [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Euler(), new THREE.Color(), new THREE.Vector3()] : [];
const GEO = R3.on ? {
  limb: new THREE.CylinderGeometry(1, 1, 1, 6), head: new THREE.SphereGeometry(3, 10, 8), box: new THREE.BoxGeometry(1, 1, 1),
  wheel: new THREE.CylinderGeometry(4, 4, 3, 10), disc: new THREE.CircleGeometry(1, 16), oct: new THREE.OctahedronGeometry(4.5), plane: new THREE.PlaneGeometry(1, 1),
} : {};
const mats = {};
const lam = c => mats['l' + c] || (mats['l' + c] = new THREE.MeshStandardMaterial({ color: c, roughness: .75 }));
const phong = c => mats['p' + c] || (mats['p' + c] = new THREE.MeshStandardMaterial({ color: c, roughness: .25, metalness: .6 })); // peinture de carrosserie
const srgb = t => (t.colorSpace = THREE.SRGBColorSpace, t);
const texL = (f, rep = 1, color = true) => { const t = new THREE.TextureLoader().load('tex/' + f + '_1k.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
const basic = (c, o = {}) => { const k = 'b' + c + JSON.stringify(o); return mats[k] || (mats[k] = new THREE.MeshBasicMaterial({ color: c, ...o })); };
function radialTex(inner = 'rgba(255,240,200,1)') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return srgb(new THREE.CanvasTexture(c));
}

// ---------- construction de la ville ----------
function init3D() {
  if (!R3.on || R3.ready) return;
  try { renderer = new THREE.WebGLRenderer({ powerPreference: 'high-performance' }); }
  catch (e) { R3.on = false; return; }
  prepRoadFlags();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(W, H);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .62;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '0' });
  document.body.prepend(renderer.domElement);
  scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xb9cde0, 350, 1800);
  cam3 = new THREE.PerspectiveCamera(65, W / H, 2, 2400);
  hemi = new THREE.HemisphereLight(0xdfeeff, 0x4b5a3d, 1); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff1d6, 3); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 10, far: 2600 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .6;
  moon = new THREE.DirectionalLight(0x8fa8ff, 0); scene.add(sun, sun.target, moon, moon.target);
  R3.porch = new THREE.PointLight(0xffc27a, 0, 160, 1); scene.add(R3.porch); // lampe de la porte de Sandra (cinématique) ; toujours là pour ne pas recompiler les shaders
  // ciel physique (diffusion de l'atmosphère) + brume de l'horizon raccordée au brouillard
  sky = new THREE.Sky(); sky.scale.setScalar(2000); scene.add(sky);
  Object.assign(sky.material.uniforms, { fogC: { value: new THREE.Color() } });
  sky.material.uniforms.turbidity.value = 3; sky.material.uniforms.rayleigh.value = 2.4; sky.material.uniforms.mieCoefficient.value = .004; sky.material.uniforms.mieDirectionalG.value = .8;
  sky.material.uniforms.nightK = { value: 0 };
  sky.material.fragmentShader = 'uniform vec3 fogC; uniform float nightK;\n' + sky.material.fragmentShader.replace('gl_FragColor = vec4( retColor, 1.0 );', `vec3 sc = mix( retColor, fogC, pow( 1.0 - clamp( direction.y * 9.0, 0.0, 1.0 ), 3.0 ) );
      float st = step( .9985, fract( sin( dot( floor( direction * 420.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ) ) * clamp( direction.y * 4.0, 0.0, 1.0 );
      gl_FragColor = vec4( mix( sc, fogC * ( 1.0 - .7 * clamp( direction.y, 0.0, 1.0 ) ) + st * .5, nightK ), 1.0 );`);
  pmrem = new THREE.PMREMGenerator(renderer);
  R3.envScene = new THREE.Scene(); const es = new THREE.Mesh(sky.geometry, sky.material); es.scale.setScalar(50); R3.envScene.add(es);
  // sol : une grande texture peinte d'après la carte
  const S = TOUCH ? 16 : 32, gc = document.createElement('canvas'); gc.width = gc.height = N * S; const g = gc.getContext('2d');
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const t = map[y * N + x], X = x * S, Y = y * S;
    g.fillStyle = t === GRASS && (x + y) % 2 ? '#4a7b42' : GCOL[t]; g.fillRect(X, Y, S, S);
    if (t === SIDE) { g.fillStyle = '#86888f'; g.fillRect(X, Y, S, 1); g.fillRect(X, Y, 1, S); }
    if (t === ROAD) {
      const v = colV3[x], h = rowH3[y]; g.fillStyle = '#e8c547';
      if (v === 1 && !h) { g.fillRect(X + S - 1, Y + 3, 2, 10); g.fillRect(X + S - 1, Y + 19, 2, 10); }
      if (h === 1 && !v) { g.fillRect(X + 3, Y + S - 1, 10, 2); g.fillRect(X + 19, Y + S - 1, 10, 2); }
      g.fillStyle = 'rgba(255,255,255,.6)';
      if (v && !h && (rowH3[y - 1] || rowH3[y + 1])) for (let k = 0; k < 5; k++) g.fillRect(X + 2 + k * 6, Y + 5, 3, S - 10);
      if (h && !v && (colV3[x - 1] || colV3[x + 1])) for (let k = 0; k < 5; k++) g.fillRect(X + 5, Y + 2 + k * 6, S - 10, 3);
    }
  }
  const gt = srgb(new THREE.CanvasTexture(gc)); gt.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const mask = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const t = map[y * N + x], i = ((N - 1 - y) * N + x) * 4; mask[i] = t === ROAD ? 255 : 0; mask[i + 1] = t === SIDE || t === BUILD ? 255 : 0; mask[i + 2] = t === GRASS ? 255 : 0; mask[i + 3] = t === SAND ? 255 : 0; }
  const mt = new THREE.DataTexture(mask, N, N); mt.needsUpdate = true;
  const gmat = new THREE.MeshStandardMaterial({ map: gt, roughness: .92 });
  gmat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { tMask: { value: mt }, tRoad: { value: texL('asphalt_02_diff') }, tSide: { value: texL('large_grey_tiles_diff') }, tGrass: { value: texL('leafy_grass_diff') }, tSand: { value: texL('sand_01_diff') } });
    sh.fragmentShader = 'uniform sampler2D tMask, tRoad, tSide, tGrass, tSand;\n' + sh.fragmentShader.replace('#include <map_fragment>', `
      vec4 baseC = texture2D( map, vMapUv ); vec4 mk = texture2D( tMask, vMapUv ); vec2 wu = vMapUv * ${N}.0;
      vec3 det = texture2D( tRoad, wu ).rgb * mk.r + texture2D( tSide, wu * 2.0 ).rgb * mk.g + texture2D( tGrass, wu * 1.5 ).rgb * mk.b + texture2D( tSand, wu ).rgb * mk.a;
      float paint = mk.r * smoothstep( .12, .25, dot( baseC.rgb, vec3( .3, .59, .11 ) ) );
      vec3 alb = mix( baseC.rgb, det, clamp( mk.r + mk.g + mk.b + mk.a, 0.0, 1.0 ) );
      diffuseColor.rgb *= mix( alb, baseC.rgb * ( .7 + .6 * det.g ), paint );`);
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD, WORLD), gmat); ground.receiveShadow = true;
  ground.rotation.x = -Math.PI / 2; ground.position.set(WORLD / 2, 0, WORLD / 2); scene.add(ground);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshStandardMaterial({ color: 0x1d5a8a, roughness: .08, metalness: .2 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(WORLD / 2, -1, WORLD / 2); scene.add(sea);
  buildBuildings(); buildProps(); buildPOIs();
  // pools dynamiques
  partMesh = new THREE.InstancedMesh(GEO.box, new THREE.MeshBasicMaterial(), 1200);
  decalMesh = new THREE.InstancedMesh(GEO.disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 700);
  for (const m of [partMesh, decalMesh]) { for (let i = 0; i < m.count; i++) m.setColorAt(i, _C.set(0)); m.frustumCulled = false; m.count = 0; scene.add(m); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 6), 3));
  bulletLines = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xffe9a0 })); bulletLines.frustumCulled = false; scene.add(bulletLines);
  // post-traitement : anticrénelage, halo des lumières, puis tonalité (ponytail: occlusion ambiante GTAO retirée, ~18 ms par image)
  composer = new THREE.EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new THREE.RenderPass(scene, cam3));
  R3.bloom = new THREE.UnrealBloomPass(new THREE.Vector2(W, H), .25, .5, 1.1); composer.addPass(R3.bloom);
  composer.addPass(new THREE.OutputPass());
  loadHumans();
  headGlowMat = new THREE.MeshBasicMaterial({ map: radialTex('rgba(255,245,200,1)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  beamMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  R3.ready = true;
}
let colV3, rowH3;
function prepRoadFlags() {
  colV3 = new Uint8Array(N); rowH3 = new Uint8Array(N);
  for (const c of RX) { colV3[c] = 1; colV3[c + 1] = 2; } for (const r of RY) { rowH3[r] = 1; rowH3[r + 1] = 2; }
}
function windowTex(lit) { // lit : fenêtres allumées la nuit ; sinon masque (rouge = vitre, vert = cadre)
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const X = i * 64 + 14, Y = j * 64 + 12;
    if (lit) { if (Math.random() < .45) { g.fillStyle = pick(['#ffd98a', '#ffe7b8', '#cfe3ff']); g.fillRect(X, Y, 36, 38); } continue; }
    g.fillStyle = '#00ff00'; g.fillRect(X - 3, Y - 3, 42, 44); g.fillRect(X - 5, Y + 38, 46, 5);
    g.fillStyle = '#ff0000'; g.fillRect(X, Y, 16, 38); g.fillRect(X + 20, Y, 16, 38);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (lit) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function facadeMat(diff, nor, rep) {
  const m = new THREE.MeshStandardMaterial({ map: texL(diff), normalMap: texL(nor, 1, false), emissiveMap: R3.litWin, emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, roughness: .92 });
  m.map.repeat.set(rep, rep * 1.2); m.normalMap.repeat.copy(m.map.repeat); m.defines = { USE_UV: '' };
  m.onBeforeCompile = sh => {
    sh.uniforms.tWin = { value: R3.winMask };
    sh.fragmentShader = 'uniform sampler2D tWin;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec3 wm = texture2D( tWin, vUv ).rgb; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .55, .55, .52 ), wm.g * ( 1.0 - wm.r ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .015, .02, .03 ), wm.r );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix( metalnessFactor, .9, wm.r );')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, .05, wm.r );');
  };
  wallMats.push(m); return m;
}
function buildBuildings() {
  const AS = [0, 1, 2].map(() => ({ p: [], n: [], u: [], c: [], i: [] })), B = { p: [], n: [], u: [], c: [], i: [] };
  const quad = (o, vs, n, col, uvf) => {
    const [a, b, c] = vs, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) vs = [vs[0], vs[3], vs[2], vs[1]];
    const base = o.p.length / 3;
    for (const v of vs) { o.p.push(...v); o.n.push(...n); o.c.push(col.r, col.g, col.b); o.u.push(...uvf(v)); }
    o.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  const UW = 34 * 4, UV = FLOOR * 4;
  for (const b of buildings) {
    const x0 = b.x, x1 = b.x + b.w, z0 = b.y, z1 = b.y + b.h, h = b.z * FLOOR;
    const kind = b.z >= 6 ? 2 : (b.x * 7 + b.y * 3) % 5 < 2 ? 1 : 0, A = AS[kind]; // enduit, brique, béton
    const wc = new THREE.Color(b.col).lerp(new THREE.Color(0xffffff), [.15, .8, .55][kind]), rc = new THREE.Color(b.z <= 2 ? b.roof : shade(b.col, -18));
    quad(A, [[x0, 0, z0], [x1, 0, z0], [x1, h, z0], [x0, h, z0]], [0, 0, -1], wc, v => [v[0] / UW, v[1] / UV]);
    quad(A, [[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], [0, 0, 1], wc, v => [v[0] / UW, v[1] / UV]);
    quad(A, [[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], [-1, 0, 0], wc, v => [v[2] / UW, v[1] / UV]);
    quad(A, [[x1, 0, z0], [x1, 0, z1], [x1, h, z1], [x1, h, z0]], [1, 0, 0], wc, v => [v[2] / UW, v[1] / UV]);
    quad(B, [[x0, h, z0], [x1, h, z0], [x1, h, z1], [x0, h, z1]], [0, 1, 0], rc, () => [0, 0]);
  }
  const mk = (o, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(o.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.setIndex(o.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m);
  };
  R3.winMask = windowTex(false); R3.litWin = windowTex(true);
  mk(AS[0], facadeMat('beige_wall_001_diff', 'beige_wall_001_nor_gl', 5)); mk(AS[1], facadeMat('red_brick_diff', 'red_brick_nor_gl', 4)); mk(AS[2], facadeMat('concrete_wall_003_diff', 'concrete_wall_003_nor_gl', 4));
  mk(B, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }));
}
function instanced(geo, mat, list, fn) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  list.forEach((it, i) => { fn(it, i); m.setMatrixAt(i, _M.compose(_P, _Q.identity(), _S)); m.setColorAt(i, _C); });
  m.frustumCulled = false; m.castShadow = true; scene.add(m); return m;
}
function buildProps() {
  instanced(GEO.limb, new THREE.MeshStandardMaterial({ roughness: .9 }), trees, t => { const h = t.palm ? 34 : 18; _P.set(t.x, h / 2, t.y); _S.set(2.2, h, 2.2); _C.set(t.palm ? '#8a6a45' : '#6b4a2b'); });
  instanced(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ flatShading: true, roughness: .85 }), trees, t => {
    const r = t.r * .9; if (t.palm) { _P.set(t.x, 34, t.y); _S.set(r * 1.2, r * .3, r * 1.2); } else { _P.set(t.x, 18 + r * .7, t.y); _S.set(r, r * 1.1, r); }
    _C.setHSL(.3 + Math.random() * .06, .45, .28 + Math.random() * .1);
  });
  instanced(GEO.limb, new THREE.MeshStandardMaterial({ roughness: .5, metalness: .6 }), lamps, l => { _P.set(l.x, 20, l.y); _S.set(.9, 40, .9); _C.set('#3a3d45'); });
  lampMesh = instanced(GEO.box, new THREE.MeshBasicMaterial(), lamps, l => { _P.set(l.x, 40, l.y); _S.set(5, 2, 5); _C.set('#fff2c0'); });
  lampGlowMat = new THREE.MeshBasicMaterial({ map: radialTex('rgba(255,210,140,1)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 });
  const gm = new THREE.InstancedMesh(GEO.plane, lampGlowMat, lamps.length);
  lamps.forEach((l, i) => { _E.set(-Math.PI / 2, 0, 0); _Q.setFromEuler(_E); gm.setMatrixAt(i, _M.compose(_P.set(l.x, .5, l.y), _Q, _S.set(170, 170, 1))); });
  gm.frustumCulled = false; scene.add(gm);
}
function labelSprite(name, col, ico) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = col; g.beginPath(); g.arc(48, 48, 34, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.font = '800 38px Rubik,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ico, 48, 50);
  g.font = '800 26px Rubik,sans-serif'; g.textAlign = 'left'; g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(name, 92, 50); g.fillText(name, 92, 50);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: srgb(new THREE.CanvasTexture(c)), transparent: true, fog: false })); s.scale.set(64, 24, 1); s.center.set(.19, .5); return s;
}
function buildPOIs() {
  for (const p of POIS) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(13, 17, 32), basic(p.col, { transparent: true, opacity: .85, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, .6, p.y); scene.add(ring);
    p.sprite = labelSprite(p.name, p.col, p.ico); p.sprite.position.set(p.x, 42, p.y); scene.add(p.sprite);
  }
}

// ---------- objets dynamiques ----------
function obj3(e, make, key) {
  let m = live.get(e);
  if (m && m.userData.key !== key) { scene.remove(m); live.delete(e); m = null; }
  if (!m) { m = make(e); m.userData.key = key; scene.add(m); live.set(e, m); }
  m.userData.f = frameId; return m;
}
function sweep() { for (const [e, m] of live) if (m.userData.f !== frameId) { scene.remove(m); live.delete(e); } }
const SHADOW = R3.on ? new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .3, depthWrite: false }) : null;
function blob(sx, sz) { const s = new THREE.Mesh(GEO.disc, SHADOW); s.rotation.x = -Math.PI / 2; s.scale.set(sx, sz, 1); s.position.y = .4; return s; }
function limb(len, r, mat) { const piv = new THREE.Group(), m = new THREE.Mesh(GEO.limb, mat); m.scale.set(r, len, r); m.position.y = -len / 2; piv.add(m); return piv; }
function makeStick(p) {
  const g = new THREE.Group(), mat = lam(p.col), body = new THREE.Group(), u = { body };
  g.rotation.order = 'YXZ'; g.add(body);
  const torso = new THREE.Mesh(GEO.limb, mat); torso.scale.set(.95, 9.5, .95); torso.position.y = 13.75;
  const head = new THREE.Mesh(GEO.head, mat); head.position.y = 21.3; body.add(torso, head);
  for (const [y, w] of [[17.8, 5.2], [9, 3.8]]) { const bar = new THREE.Mesh(GEO.limb, mat); bar.rotation.x = Math.PI / 2; bar.scale.set(.8, w, .8); bar.position.y = y; body.add(bar); } // épaules, hanches
  for (const [k, y, z, len, r] of [['legL', 9, -1.9, 9, .85], ['legR', 9, 1.9, 9, .85], ['armL', 17.8, -2.6, 8, .75], ['armR', 17.8, 2.6, 8, .75]]) { u[k] = limb(len, r, mat); u[k].position.set(0, y, z); body.add(u[k]); }
  u.gun = new THREE.Mesh(GEO.box, lam('#1a1a1a')); u.armR.add(u.gun);
  const hat = p.hat, H = (geo, c, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, lam(c)); m.position.set(x, y, z); m.scale.set(sx, sy, sz); body.add(m); };
  if (hat === 'cap') { H(GEO.head, '#1c3a8a', 0, 22.3, 0, 1.05, .65, 1.05); H(GEO.box, '#1c3a8a', 3.5, 22.2, 0, 4, .6, 4.5); }
  if (hat === 'helmet') H(GEO.head, '#222', 0, 22.3, 0, 1.15, .8, 1.15);
  if (hat === 'top') { H(GEO.limb, '#111', 0, 24.5, 0, 3, 7, 3); H(GEO.limb, '#111', 0, 23.6, 0, 5, .5, 5); }
  if (hat === 'cowboy') { H(GEO.limb, '#8a5a2b', 0, 24.4, 0, 2.8, 3.5, 2.8); H(GEO.limb, '#8a5a2b', 0, 23.4, 0, 7, .5, 7); }
  if (hat === 'band') H(GEO.limb, '#d02040', 0, 22.4, 0, 3.15, 1.2, 3.15);
  if (hat === 'crown') H(GEO.limb, '#ffd23c', 0, 24.6, 0, 2.6, 2.4, 2.6);
  if (hat === 'shades') H(GEO.box, '#000', 2.6, 21.6, 0, .8, 1.2, 5);
  g.userData = u; return g;
}
const GUN_LEN = [0, 11, 4, 6, 9, 10, 12, 0];
function poseStick(g, p) {
  const u = g.userData;
  g.position.set(p.x, 0, p.y); g.rotation.y = -(p.face || 0);
  if (p.dead || p.injured) { u.body.rotation.z = Math.PI / 2; u.body.position.y = 1.5; u.armR.rotation.z = u.armL.rotation.z = 1.2; u.legL.rotation.z = u.legR.rotation.z = 0; u.gun.visible = false; return; }
  u.body.rotation.z = 0;
  const moving = Math.hypot(p.vx || 0, p.vy || 0) > 5, sw = moving ? Math.sin(p.anim) * .7 : 0;
  u.body.position.y = moving ? Math.abs(Math.sin(p.anim)) * .7 : 0;
  u.legL.rotation.z = sw; u.legR.rotation.z = -sw; u.armL.rotation.z = -sw * .8;
  if (p.hands > 0) { u.armR.rotation.z = u.armL.rotation.z = 2.9; u.gun.visible = false; return; }
  const w = WEAP[p.wp], gun = p.wp >= 2 && !w.grenade;
  u.armR.rotation.z = p.punch > 0 ? Math.PI / 2 : gun ? Math.PI / 2 - .1 : w.melee && p.wp === 1 ? .5 : sw * .8;
  const L = GUN_LEN[p.wp];
  u.gun.visible = L > 0;
  if (L) { u.gun.material = lam(p.wp === 1 ? '#a0703a' : '#1a1a1a'); const t = p.wp === 6 ? 2.6 : 1.4; u.gun.scale.set(t, L, t); u.gun.position.set(0, -8 - L / 2 + 2, 0); }
}
// ---------- vrais personnages animés (modèles glTF de démonstration, en attendant ceux de Tripo) ----------
const HUM = { ok: false, models: {} }, UPV = R3.on ? new THREE.Vector3(0, 1, 0) : null, _q1 = R3.on ? new THREE.Quaternion() : null, _q2 = R3.on ? new THREE.Quaternion() : null, _d = R3.on ? new THREE.Vector3() : null;
function loadHumans() { // ponytail: modèles de démo de Three.js (homme Ready Player Me, femme Mixamo) animés avec les clips du mannequin Xbot ; à remplacer par les persos Tripo
  const L = new THREE.GLTFLoader(), base = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/', get = f => new Promise((ok, ko) => L.load(base + f + '.glb', ok, undefined, ko));
  Promise.all(['Xbot', 'readyplayer.me', 'Michelle'].map(get)).then(([bot, man, wom]) => {
    const prep = (g, h) => { // h : taille voulue en unités du jeu
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      g.scene.updateMatrixWorld(true);
      return { scene: g.scene, clips: retargetClips(bot, g.scene), yaw: Math.PI / 2, scale: h / new THREE.Box3().setFromObject(g.scene).getSize(new THREE.Vector3()).y };
    };
    HUM.models = { man: prep(man, 25), wom: prep(wom, 23.5) }; HUM.ok = true;
    // persos Tripo (squelette posé par Mixamo, textures Tripo) ; l'artifact ne sert pas les .fbx, d'où le repli sur le dépôt GitHub via jsDelivr
    const tripo = (f, key, h, b = '') => new THREE.FBXLoader().load(b + 'models/' + f + '.fbx', fbx => {
      const tx = s => new THREE.TextureLoader().load(b + 'models/' + f + '_' + s + '.jpg');
      const mat = new THREE.MeshStandardMaterial({ map: srgb(tx('base')), normalMap: tx('nor'), roughnessMap: tx('rough'), metalness: 0 });
      fbx.traverse(o => { if (o.isMesh) { o.material = mat; if (key === 'hero') HUM.heroSrc = { mesh: o, mat }; } });
      HUM.models[key] = prep({ scene: fbx }, h);
    }, undefined, e => b ? console.warn(f + ' 3D indisponible', e) : tripo(f, key, h, 'https://cdn.jsdelivr.net/gh/jessux/stick-city@main/'));
    tripo('hero', 'hero', 25); tripo('ines', 'gf', 23.5);
  }).catch(e => console.warn('personnages 3D indisponibles', e));
}
// Recopie les animations du mannequin sur un autre squelette Mixamo (mêmes noms d'os, axes différents) :
// rotation locale cible = inv(repos monde parent cible)·inv(C parent)·repos monde parent source · q · inv(repos monde os source)·C·repos monde os cible (C : redressement en pose T)
function retargetClips(bot, tgt) {
  const nm = n => n.replace(/^mixamorig:?/, ''), S = {}, Tg = {}, wq = o => o.getWorldQuaternion(new THREE.Quaternion()), fix = {}, C = {}, I = new THREE.Quaternion();
  bot.scene.updateMatrixWorld(true); tgt.updateMatrixWorld(true);
  bot.scene.traverse(o => { if (o.isBone) S[nm(o.name)] = o; }); tgt.traverse(o => { if (o.isBone) Tg[nm(o.name)] = o; });
  // repos en pose A (homme Ready Player Me) contre pose T (mannequin) : on redresse d'abord bras et jambes de la cible dans la pose du mannequin
  const dir = (B, a, b) => B[b].getWorldPosition(new THREE.Vector3()).sub(B[a].getWorldPosition(new THREE.Vector3())).normalize();
  for (const sd of ['Left', 'Right']) for (const [a, b] of [['Shoulder', 'Arm'], ['Arm', 'ForeArm'], ['ForeArm', 'Hand'], ['Hand', 'HandMiddle1'], ['UpLeg', 'Leg'], ['Leg', 'Foot']])
    if (S[sd + a] && S[sd + b] && Tg[sd + a] && Tg[sd + b]) C[sd + a] = new THREE.Quaternion().setFromUnitVectors(dir(Tg, sd + a, sd + b), dir(S, sd + a, sd + b));
  for (const k in Tg) if (S[k]) fix[k] = { A: wq(Tg[k].parent).invert().multiply((C[nm(Tg[k].parent.name)] || I).clone().invert()).multiply(wq(S[k].parent)), B: wq(S[k]).invert().multiply(C[k] || I).multiply(wq(Tg[k])), name: Tg[k].name };
  const lin = o => o.matrixWorld.clone().setPosition(0, 0, 0), Ms = lin(S.Hips.parent), Mt = lin(Tg.Hips.parent).invert();
  const k = Tg.Hips.getWorldPosition(new THREE.Vector3()).y / S.Hips.getWorldPosition(new THREE.Vector3()).y, clips = {};
  for (const c of bot.animations) {
    const tracks = [];
    for (const tr of c.tracks) {
      const [bn, prop] = tr.name.split('.'), b = nm(bn), f = fix[b], v = tr.values.slice();
      if (!f) continue;
      if (prop === 'quaternion') { for (let i = 0; i < v.length; i += 4) _q2.copy(f.A).multiply(_q1.fromArray(v, i)).multiply(f.B).toArray(v, i); tracks.push(new THREE.QuaternionKeyframeTrack(f.name + '.quaternion', tr.times, v)); }
      else if (prop === 'position' && b === 'Hips') { for (let i = 0; i < v.length; i += 3) _d.fromArray(v, i).applyMatrix4(Ms).multiplyScalar(k).applyMatrix4(Mt).toArray(v, i); tracks.push(new THREE.VectorKeyframeTrack(f.name + '.position', tr.times, v)); }
    }
    clips[c.name.toLowerCase()] = new THREE.AnimationClip(c.name, c.duration, tracks);
  }
  return clips;
}
const PANTS = ['#2b3442', '#1d1f24', '#4a5a73', '#5b4a3a', '#3b4636', '#6b6f78'];
const seed3 = p => p.seed3 || (p.seed3 = Math.random());
const humanKind = p => p.gf ? (HUM.models.gf ? 'gf' : 'wom') : p === player && HUM.models.hero ? 'hero' : p !== player && !isCop(p) && p.type !== 'guard' && seed3(p) < .4 ? 'wom' : 'man';
function makeHuman(p) {
  const H = HUM.models[humanKind(p)], g = new THREE.Group(), piv = new THREE.Group(), inner = THREE.SkeletonUtils.clone(H.scene), lk = seed3(p);
  inner.rotation.y = H.yaw; inner.scale.setScalar(H.scale); piv.add(inner); g.add(piv);
  inner.traverse(o => { // vêtements : haut à la couleur du personnage, pantalon et casquette au hasard
    if (!o.isMesh) return; const n = o.material.name;
    if (/Outfit_Top/.test(n)) { o.material = o.material.clone(); o.material.color.set(p === player ? '#c0262e' : p.col); } // le héros : blouson rouge
    else if (/Outfit_Bottom/.test(n)) { o.material = o.material.clone(); o.material.color.set(isCop(p) ? '#1d2433' : PANTS[Math.floor(lk * 97) % PANTS.length]); }
    else if (/Headwear/.test(n)) o.visible = p !== player && !isCop(p) && lk * 7 % 1 < .3;
  });
  const tint = humanKind(p) === 'hero' && heroMat(p.col); if (tint) inner.traverse(o => { if (o.isMesh) o.material = tint; }); // boutique de fringues : couleur du blouson
  const mixer = new THREE.AnimationMixer(inner), act = {};
  for (const k of ['idle', 'walk', 'run']) if (H.clips[k]) { act[k] = mixer.clipAction(H.clips[k]); act[k].play(); act[k].setEffectiveWeight(k === 'idle' ? 1 : 0); }
  const bones = {}; inner.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o; });
  const hold = new THREE.Group(), held = new THREE.Group(); g.add(hold); // armes à feu : posées dans le repère du personnage ; batte, grenade : dans la main
  if (bones.RightHand) { bones.RightHand.add(held); inner.updateMatrixWorld(true); bones.RightHand.getWorldScale(_S); held.scale.setScalar(1 / _S.x); }
  const skin = [], eyes = []; inner.traverse(o => { if (o.isSkinnedMesh) { if (/Teeth/.test(o.name)) o.visible = false; else (/Eye/.test(o.name) ? eyes : skin).push(o); } });
  const hat = p === player && p.hat ? hat3(p.hat) : null; if (hat) g.add(hat);
  g.userData = { mixer, act, bones, piv, hold, held, hat, wp: -1, skin, eyes, w: { idle: 1, walk: 0, run: 0 } };
  return g;
}
function pointBone(b, x, y, z) { if (!b) return; b.parent.getWorldQuaternion(_q1); _q2.setFromUnitVectors(UPV, _d.set(x, y, z).normalize()); b.quaternion.copy(_q1.invert().multiply(_q2)); b.updateMatrixWorld(true); }
function poseHuman(g, p, dt) {
  const u = g.userData, sp = Math.hypot(p.vx || 0, p.vy || 0), down = p.dead || p.injured, d = Math.hypot(p.x - cam3.position.x, p.y - cam3.position.z);
  for (const m of u.skin) m.castShadow = d < 450; for (const m of u.eyes) m.visible = d < 220; // détails seulement de près
  g.position.set(p.x, 0, p.y); g.rotation.y = -(p.face || 0);
  u.piv.rotation.z = down ? Math.PI / 2 : 0; u.piv.position.y = down ? 2 : 0; // à terre
  const tw = down ? { idle: 1, walk: 0, run: 0 } : { idle: sp < 6 ? 1 : 0, walk: sp >= 6 && sp < 80 ? 1 : 0, run: sp >= 80 ? 1 : 0 };
  for (const k in u.act) { u.w[k] += (tw[k] - u.w[k]) * Math.min(1, dt * 8); u.act[k].setEffectiveWeight(u.w[k]); }
  if (u.act.walk) u.act.walk.timeScale = clamp(sp / 50, .5, 2);
  if (u.act.run) u.act.run.timeScale = clamp(sp / 130, .6, 1.6);
  u.mixer.update(down ? 0 : dt);
  const w = WEAP[p.wp] || WEAP[0], gun = p.wp >= 2 && !w.grenade;
  // on ne vise qu'en attaque (le flic qui veut juste t'arrêter garde son arme au holster) ; le héros vise au clic droit ou en tirant, sinon arme baissée
  const aim = gun && (p === player ? view3.aim || mouse.down || p.cool > -.6 : p.state === 'attack' && !(p.type === 'cop' && p.target === player && G.stars() < 2));
  if (u.wp !== p.wp) { u.wp = p.wp; u.hold.clear(); u.held.clear(); const m = weapon3(p.wp); if (m) (gun ? u.hold : u.held).add(m); }
  u.held.visible = !down; u.hold.visible = !down && (aim || p === player); if (u.hat) u.hat.visible = !down;
  if (down) return;
  g.updateMatrixWorld(true);
  if (u.hat) { (u.bones.HeadTop_End || u.bones.Head).getWorldPosition(_d); g.worldToLocal(_d); u.hat.position.copy(_d); if (!u.bones.HeadTop_End) u.hat.position.y += 3; }
  const fx = Math.cos(p.face || 0), fz = Math.sin(p.face || 0), B = u.bones; // droite du personnage : (-fz, 0, fx)
  if (p.hands > 0) { pointBone(B.RightArm, -fz * .3, 1, fx * .3); pointBone(B.LeftArm, fz * .3, 1, -fx * .3); B.RightForeArm && B.RightForeArm.quaternion.identity(); B.LeftForeArm && B.LeftForeArm.quaternion.identity(); u.hold.visible = u.held.visible = false; return; }
  if (aim || p.punch > 0) { pointBone(B.RightArm, fx, p.punch > 0 ? .1 : -.04, fz); if (B.RightForeArm) B.RightForeArm.quaternion.identity(); if (B.RightHand) B.RightHand.quaternion.identity(); }
  if (aim && p.wp >= 3) { pointBone(B.LeftArm, fx - fz * .5, -.08, fz + fx * .5); if (B.LeftForeArm) B.LeftForeArm.quaternion.identity(); } // armes longues : main gauche sous le canon
  if (gun && B.RightHand) { B.RightHand.getWorldPosition(_d); g.worldToLocal(_d); u.hold.position.set(_d.x + 1, _d.y, _d.z); u.hold.rotation.z = aim ? 0 : -1.15; } // baissée : canon vers le sol // crosse dans la paume, canon droit devant
}
// ---------- vraies armes : profils de côté extrudés + tubes (x vers l'avant, y vers le haut, origine = la main) ----------
function heartSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#ff2f6d'; x.beginPath(); x.moveTo(32, 56); x.bezierCurveTo(-8, 28, 14, -2, 32, 18); x.bezierCurveTo(50, -2, 72, 28, 32, 56); x.fill();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: srgb(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false })); s.scale.setScalar(6); return s;
}
// ---------- boutique de fringues : blouson du héros recoloré, chapeaux en 3D ----------
// masque du blouson : pixels rouges des triangles entre les hanches et le cou (ni la bouche, ni les baskets)
function jacketMask(S) {
  const img = S.mat.map.image, W = img.width, H = img.height, uv = document.createElement('canvas'); uv.width = W; uv.height = H;
  const x = uv.getContext('2d'), geo = S.mesh.geometry, P = geo.attributes.position, U = geo.attributes.uv, I = geo.index, n = I ? I.count : P.count, v = new THREE.Vector3();
  S.mesh.updateMatrixWorld(true); let y0 = Infinity, y1 = -Infinity; const ys = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) { ys[i] = v.fromBufferAttribute(P, i).applyMatrix4(S.mesh.matrixWorld).y; y0 = Math.min(y0, ys[i]); y1 = Math.max(y1, ys[i]); }
  x.fillStyle = '#fff';
  for (let t = 0; t < n; t += 3) {
    const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2, h = ((ys[a] + ys[b] + ys[c]) / 3 - y0) / (y1 - y0);
    if (h < .4 || h > .86) continue;
    x.beginPath(); for (const k of [a, b, c]) x.lineTo(U.getX(k) * W, (1 - U.getY(k)) * H); x.closePath(); x.fill(); x.stroke();
  }
  const m = x.getImageData(0, 0, W, H).data; x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H); let ls = 0, ln = 0;
  for (let i = 0, j = 0; j < out.length; i += 4, j++) {
    if (!m[i]) continue; const r = d[i], mx = Math.max(d[i + 1], d[i + 2], 1), k = clamp((r / mx - 1.8) / .8, 0, 1) * (r > 35);
    if (k > 0) { out[j] = k * 255; ls += .3 * r + .59 * d[i + 1] + .11 * d[i + 2]; ln++; }
  }
  S.lum = ls / Math.max(1, ln); return out;
}
function heroMat(col) {
  const S = HUM.heroSrc, img = S && S.mat.map.image; if (!img || !img.width || col === '#ffffff') return null; // blanc = blouson d'origine
  const C = HUM.heroMats || (HUM.heroMats = {}); if (C[col]) return C[col];
  const m = S.mask || (S.mask = jacketMask(S)), cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const x = cv.getContext('2d'); x.drawImage(img, 0, 0); const D = x.getImageData(0, 0, cv.width, cv.height), d = D.data;
  const tr = parseInt(col.slice(1, 3), 16), tg = parseInt(col.slice(3, 5), 16), tb = parseInt(col.slice(5, 7), 16);
  for (let i = 0, j = 0; j < m.length; i += 4, j++) if (m[j]) {
    const k = m[j] / 255, l = (.3 * d[i] + .59 * d[i + 1] + .11 * d[i + 2]) / S.lum * (tr + tg + tb < 150 ? .9 : 1.1);
    d[i] += (Math.min(255, tr * l + 18 * l) - d[i]) * k; d[i + 1] += (Math.min(255, tg * l + 18 * l) - d[i + 1]) * k; d[i + 2] += (Math.min(255, tb * l + 18 * l) - d[i + 2]) * k;
  }
  x.putImageData(D, 0, 0); const mat = S.mat.clone(); mat.map = srgb(new THREE.CanvasTexture(cv)); return C[col] = mat;
}
function hat3(h) { // origine = sommet du crâne, x vers l'avant
  const g = new THREE.Group(), M = (c, m = 0, r = .7) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r });
  const add = (geo, mat, x, y, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  if (h === 'cap') { const m = M('#1c3a8a'); add(new THREE.SphereGeometry(2.05, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, -1.1).scale.y = .8; add(new THREE.BoxGeometry(2.6, .2, 3.3), m, 2.2, -1.05); }
  if (h === 'cowboy') { const m = M('#8a5a2b'); add(new THREE.CylinderGeometry(4.3, 4.3, .25, 28), m, 0, -.75); add(new THREE.CylinderGeometry(1.75, 2.15, 2.4, 18), m, 0, .35); }
  if (h === 'top') { const m = M('#141414', .1, .45); add(new THREE.CylinderGeometry(3.1, 3.1, .25, 28), m, 0, -.6); add(new THREE.CylinderGeometry(1.9, 1.9, 4.4, 22), m, 0, 1.5); add(new THREE.CylinderGeometry(1.93, 1.93, .6, 22), M('#7a1020'), 0, -.15); }
  if (h === 'band') { const m = M('#d02040', 0, .8); add(new THREE.CylinderGeometry(2.2, 2.2, 1, 24, 1, true), m, 0, -1.15).material.side = THREE.DoubleSide; add(new THREE.BoxGeometry(.6, .9, .6), m, -2.2, -1.15); }
  if (h === 'crown') { const m = M('#ffd23c', .9, .25); add(new THREE.CylinderGeometry(2, 2.05, 1.3, 16, 1, true), m, 0, -.5).material.side = THREE.DoubleSide; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; add(new THREE.ConeGeometry(.38, 1.1, 8), m, Math.cos(a) * 1.95, .65, Math.sin(a) * 1.95); } add(new THREE.SphereGeometry(.32, 10, 8), M('#d0103a', .3, .2), 2.05, -.5); }
  const dy = { cowboy: -.5, top: -.5, crown: -.3 }[h] || 0; for (const o of g.children) o.position.y += dy; // posé sur le front, pas sur le sommet
  g.scale.setScalar(.72); return g; // ponytail: tailles réglées sur la tête du héros Tripo (≈ 2,5 unités de large)
}
const W3 = {};
function weapon3(wp) {
  if (!(wp in W3)) {
    const M = (c, m, r) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r });
    const metal = M('#1d1e22', .85, .35), poly = M('#24252a', .1, .7), wood = M('#6e3f1d', 0, .55), olive = M('#4b5530', .2, .6), bat = M('#c08a50', 0, .45);
    const ext = (pts, d, m) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: d, bevelEnabled: true, bevelThickness: .06, bevelSize: .06, bevelSegments: 1 }); g.translate(0, 0, -d / 2); return new THREE.Mesh(g, m); };
    const tube = (r, x0, x1, y, m, r1 = r) => { const g = new THREE.CylinderGeometry(r1, r, x1 - x0, 12); g.rotateZ(-Math.PI / 2); g.translate((x0 + x1) / 2, y, 0); return new THREE.Mesh(g, m); };
    const guard = (x0, x1, y) => ext([[x0, y], [x1, y], [x1, y - .25], [x1 - .3, y - .7], [x0, y - .7], [x0, y - .55], [x1 - .4, y - .55], [x1 - .15, y - .2], [x0, y - .15]], .25, metal);
    const grip = (m, d = .75) => ext([[-.3, .3], [.6, .3], [.25, -1.9], [-.75, -1.9]], d, m);
    const parts = {
      1: [(() => { const g = new THREE.CylinderGeometry(.62, .3, 12, 12); g.translate(0, 6.6, 0); return new THREE.Mesh(g, bat); })()], // batte, le long des doigts
      2: [ext([[-1, .45], [3.3, .45], [3.3, 1.35], [-.8, 1.35], [-1, 1.1]], .7, metal), ext([[-.9, .45], [2.9, .45], [2.9, .12], [.55, .12], [.15, -1.9], [-1, -1.9]], .62, poly), guard(.5, 1.6, .15)],
      3: [ext([[-2.2, .3], [3.2, .3], [3.2, 1.5], [-2, 1.5], [-2.2, 1.2]], .9, metal), tube(.22, 3.2, 5, .9, metal), grip(poly), ext([[1.3, .3], [2, .3], [2.1, -2.8], [1.4, -2.8]], .6, metal),
        ext([[-2.2, 1.2], [-5.2, 1], [-5.4, -.6], [-5, -.6], [-4.9, .6], [-2.2, .6]], .25, metal), guard(.6, 1.25, .3)],
      4: [ext([[-1.4, .2], [2.4, .2], [2.4, 1.4], [-1.2, 1.4], [-1.4, 1.1]], .9, metal), tube(.3, 2.4, 11.5, 1.05, metal), tube(.26, 2.4, 10.2, .45, metal), tube(.5, 4.5, 7.5, .45, wood),
        ext([[-1.4, 1.25], [-8.3, .8], [-8.4, -1.7], [-7.2, -1.8], [-1.3, -.15], [-.8, .2]], .8, wood), guard(0, 1.1, .2)],
      5: [ext([[-2, .2], [4, .2], [4, 1.4], [-2, 1.5]], .9, metal), tube(.18, 4, 10.5, .95, metal), tube(.27, 9.9, 10.9, .95, metal), tube(.2, 4, 7.6, 1.5, metal),
        ext([[4, .25], [7.2, .35], [7.2, 1.25], [4, 1.3]], 1, wood), grip(wood), ext([[1, .2], [2, .2], [2.4, -1.2], [3, -2.6], [2, -3], [1.4, -1.5]], .7, metal),
        ext([[-2, 1.3], [-8, .9], [-8, -1.3], [-7.3, -1.3], [-2, .3]], .8, wood), guard(.6, 1.1, .2)],
      6: [tube(.75, -6, 5, 1.6, olive), tube(.95, 5, 8.2, 1.6, metal, 0), tube(1, -7, -6, 1.6, metal, .75), grip(poly, .7), ext([[-1, 2.3], [.4, 2.3], [.4, 3.1], [-.6, 3.1]], .3, metal)],
      7: [new THREE.Mesh(new THREE.SphereGeometry(.85, 12, 10), olive)],
    }[wp];
    const SC = { 2: .85, 3: .8, 4: .8, 5: .78, 6: 1 };
    W3[wp] = parts ? new THREE.Group().add(...parts) : null;
    if (W3[wp]) W3[wp].scale.setScalar(SC[wp] || 1);
    if (wp === 7) W3[wp].position.y = 1.4;
  }
  return W3[wp] && W3[wp].clone();
}
function drawPed(p, dt) { if (HUM.ok) poseHuman(obj3(p, makeHuman, humanKind(p) + p.col + (p === player ? p.hat : '')), p, dt); else poseStick(obj3(p, makeStick, p.col + p.hat), p); }

function makeCar3(c) {
  const g = new THREE.Group(), L = c.m.len, w = c.m.wid, dead = c.dead, body = dead ? lam('#232323') : phong(c.col), glass = dead ? lam('#111') : phong('#1a2633');
  const B = (mat, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(GEO.box, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m; };
  const tall = ['van', 'ambulance', 'swat'].includes(c.model);
  g.userData.shadow = true;
  B(body, 0, 8, 0, L, 8, w);
  let roofY = 20;
  if (c.model === 'truck') { B(glass, L * .36, 15, 0, L * .2, 8, w * .96); B(body, L * .36, 19.5, 0, L * .22, 1.5, w); B(dead ? body : lam(shade(c.col, 30)), -L * .13, 21, 0, L * .7, 18, w); roofY = 30; }
  else if (tall) { B(body, -L * .06, 18, 0, L * .82, 12, w * .98); B(glass, L * .36, 17, 0, 1, 7, w * .88); roofY = 24; }
  else { B(glass, -L * .05, 15.5, 0, L * .52, 7, w * .86); B(body, -L * .05, 19.5, 0, L * .44, 1.4, w * .86); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const wh = new THREE.Mesh(GEO.wheel, lam('#141414')); wh.rotation.x = Math.PI / 2; wh.position.set(sx * L * .32, 4, sz * w / 2); g.add(wh); }
  if (!dead) {
    for (const sz of [-1, 1]) { B(basic('#fff6c0'), L / 2 + .1, 9, sz * w * .32, .6, 2.2, 3.5); B(basic('#c0182c'), -L / 2 - .1, 9, sz * w * .32, .6, 2, 3.5); }
    if (c.model === 'police') B(lam('#eeeeee'), 0, 8.05, 0, L * .3, 8.1, w * 1.01);
    if (c.model === 'ambulance') B(basic('#e8243c'), 0, 11, 0, L * 1.01, 2.2, w * 1.01);
    if (c.model === 'taxi') B(basic('#ffc93c'), -L * .05, 21.5, 0, 6, 2.5, 10);
    if (c.model === 'police' || c.model === 'swat') { g.userData.bars = [B(basic('#702020'), -L * .05, roofY + 1, -w * .2, 4, 2, w * .38), B(basic('#203070'), -L * .05, roofY + 1, w * .2, 4, 2, w * .38)]; }
    const glow = new THREE.Mesh(GEO.plane, headGlowMat); glow.rotation.x = -Math.PI / 2; glow.position.set(L / 2 + 55, .7, 0); glow.scale.set(110, 70, 1); g.add(glow); g.userData.glow = glow;
  }
  g.traverse(o => { if (o.isMesh && o.material !== headGlowMat) o.castShadow = true; });
  return g;
}
function makeHeli() {
  const g = new THREE.Group(), m = lam('#1b2a4a');
  const b = new THREE.Mesh(GEO.head, m); b.scale.set(7, 3.5, 4); g.add(b);
  const tail = new THREE.Mesh(GEO.box, m); tail.position.set(-32, 2, 0); tail.scale.set(36, 4, 3); g.add(tail);
  const glass = new THREE.Mesh(GEO.head, phong('#9cc8ff')); glass.scale.set(3.5, 2.5, 3.2); glass.position.set(12, 2, 0); g.add(glass);
  const rot = new THREE.Group(); rot.position.y = 14; g.add(rot);
  for (const a of [0, Math.PI / 2]) { const r = new THREE.Mesh(GEO.box, lam('#222')); r.scale.set(90, .6, 3); r.rotation.y = a; rot.add(r); }
  const beam = new THREE.Mesh(new THREE.ConeGeometry(40, 150, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff6d0, transparent: true, opacity: .06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.y = -75; g.add(beam);
  g.userData = { rot, beam }; return g;
}
const lootMats = {};
const lootSprite = k => { const key = lootKey(k), m = lootMats[key] || (lootMats[key] = new THREE.SpriteMaterial({ map: srgb(new THREE.CanvasTexture(lootCanvas(k))), transparent: true })); const s = new THREE.Sprite(m); s.scale.set(15, 15, 1); return s; };
function makeMarker() {
  const g = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(20, 20, 260, 24, 1, true), beamMat); beam.position.y = 130; g.add(beam);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(7, 14, 4), basic('#ffe14a')); cone.rotation.x = Math.PI; cone.position.y = 40; g.add(cone);
  g.userData.cone = cone; return g;
}

// ---------- caméra ----------
function aim3(from) {
  cam3.getWorldDirection(_V);
  const px = cam3.position.x + _V.x * 600, pz = cam3.position.z + _V.z * 600;
  const a = Math.atan2(pz - from.y, px - from.x), best = lockOn(from, a);
  R3.lock = best; return best ? Math.atan2(best.y - from.y, best.x - from.x) : a;
}
function look3(dx, dy) { view3.yaw += dx * .0025; view3.pitch = clamp(view3.pitch + dy * .002, -.15, 1.2); view3.idle = 0; }
function updateCam3(dt) {
  if (G.cine) { const k = G.cine.cam; if (k) { cam3.position.set(k[0], k[1], k[2]); cam3.lookAt(k[3], k[4], k[5]); } if (cam3.fov !== 50) { cam3.fov = 50; cam3.updateProjectionMatrix(); } return; }
  const c = player.car, t = c || player;
  view3.idle += dt;
  if (c && view3.idle > 1.2 && carSpeed(c) > 40) { const fwd = Math.atan2(c.vy, c.vx), back = (c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a)) < 0; view3.yaw += angDiff(back ? c.a : fwd, view3.yaw) * Math.min(1, dt * 3); }
  const sp = c ? carSpeed(c) : 0, aiming = view3.aim && !c;
  const wantD = c ? 95 + sp * .06 : aiming ? 30 : 56;
  view3.d += (wantD - view3.d) * Math.min(1, dt * 6);
  const fy = c ? 16 : 19, sh = c ? 0 : aiming ? 11 : 8;
  const rx = -Math.sin(view3.yaw), rz = Math.cos(view3.yaw), cp = Math.cos(view3.pitch);
  const fx = t.x + rx * sh, fz = t.y + rz * sh;
  let d = view3.d;
  for (let s = 8; s < d; s += 6) { const x = fx - Math.cos(view3.yaw) * s * cp, z = fz - Math.sin(view3.yaw) * s * cp, y = fy + Math.sin(view3.pitch) * s; if (y < 600 && solidAt(x, z)) { d = Math.max(16, s - 6); break; } }
  cam3.position.set(fx - Math.cos(view3.yaw) * d * cp, Math.max(3, fy + 4 + Math.sin(view3.pitch) * d + (view3.d - d) * .6), fz - Math.sin(view3.yaw) * d * cp); // coincé contre un mur : la caméra monte
  cam3.lookAt(fx, fy + 3, fz);
  const fov = aiming ? 48 : c ? 68 + Math.min(12, sp / 50) : 65;
  if (Math.abs(cam3.fov - fov) > .1) { cam3.fov += (fov - cam3.fov) * Math.min(1, dt * 6); cam3.updateProjectionMatrix(); }
}

// ---------- image 3D ----------
const DAY = R3.on ? new THREE.Color(0xa9c3e0) : null, NIGHT = R3.on ? new THREE.Color(0x0a1022) : null, DUSK = R3.on ? new THREE.Color(0xd99a7a) : null, RAINC = R3.on ? new THREE.Color(0x6a727c) : null;
const SUNHI = R3.on ? new THREE.Color(0xfff1d6) : null, SUNLOW = R3.on ? new THREE.Color(0xffa060) : null;
function render3D() {
  if (!R3.ready) init3D();
  const t = performance.now() / 1000, dt = Math.min(.05, t - last3 || .016); last3 = t;
  if (renderer.domElement.width !== Math.floor(W * renderer.getPixelRatio())) { renderer.setSize(W, H); composer.setSize(W, H); cam3.aspect = W / H; cam3.updateProjectionMatrix(); }
  frameId++;
  updateCam3(dt);
  // ciel et lumière
  const dk = darkness(), hr = G.time / 60, f = clamp((hr - 5.6) / 14.8, 0, 1), el = Math.sin(f * Math.PI) * 1.05 - (f <= 0 || f >= 1 ? .3 : 0), az = f * Math.PI;
  const sd = _V.set(-Math.cos(az) * Math.cos(el), Math.sin(el), .45 * Math.cos(el)).normalize(), day = clamp(sd.y * 5, 0, 1), low = clamp(1 - sd.y * 3, 0, 1);
  sky.material.uniforms.sunPosition.value.copy(sd); sky.material.uniforms.turbidity.value = G.rain ? 16 : 3; sky.position.copy(cam3.position);
  _C.copy(NIGHT).lerp(DUSK, day).lerp(DAY, day * (1 - low)); if (G.rain) _C.lerp(RAINC, .55 * day + .2);
  scene.fog.color.copy(_C); sky.material.uniforms.fogC.value.copy(_C).multiplyScalar(1.1); sky.material.uniforms.nightK.value = 1 - day;
  scene.fog.near = G.rain ? 200 : 450; scene.fog.far = G.rain ? 1100 : 2000;
  const me = player.car || player;
  sun.intensity = 2.6 * day * (G.rain ? .3 : 1); sun.color.copy(SUNHI).lerp(SUNLOW, low);
  sun.target.position.set(me.x, 0, me.y); sun.position.set(me.x + sd.x * 1200, Math.max(60, sd.y * 1200), me.y + sd.z * 1200);
  moon.intensity = .45 * (1 - day); moon.target.position.set(me.x, 0, me.y); moon.position.set(me.x - 500, 900, me.y + 300);
  hemi.intensity = .25 + .35 * day; scene.environmentIntensity = .25 + .45 * day;
  renderer.toneMappingExposure = .55 + (1 - day) * .45;
  const ek = Math.round(sd.y * 30) + (G.rain ? 100 : 0); // le reflet du ciel n'est recalculé que quand il change vraiment
  if (ek !== envKey) { envKey = ek; if (envRT) envRT.dispose(); envRT = pmrem.fromScene(R3.envScene); scene.environment = envRT.texture; }
  for (const m of wallMats) m.emissiveIntensity = dk * 2.4;
  lampGlowMat.opacity = Math.min(1, dk * 1.4); headGlowMat.opacity = Math.min(.9, dk * 1.4);
  // piétons
  for (const p of peds) if (!p.car && dist(p, player) < 1300) drawPed(p, dt);
  if (!player.car) drawPed(player, dt);
  // voitures
  const blink = Math.floor(t * 8) % 2;
  for (const c of cars) {
    const g = obj3(c, makeCar3, c.col + c.dead);
    g.position.set(c.x, 0, c.y); g.rotation.y = -c.a;
    if (g.userData.bars) { g.userData.bars[0].material = basic(c.siren && blink ? '#ff2a3a' : '#702020'); g.userData.bars[1].material = basic(c.siren && !blink ? '#3a7bff' : '#203070'); }
    if (g.userData.glow) g.userData.glow.visible = !!c.driver && dk > .05;
  }
  for (const h of helis) { const g = obj3(h, makeHeli, 'h'); g.position.set(h.x, 150, h.y); g.rotation.y = -h.a; g.userData.rot.rotation.y = h.rot; g.userData.beam.visible = dk > .2; }
  for (const k of pickups) {
    if (k.hidden > 0 || Math.abs(k.x - player.x) > 900 || Math.abs(k.y - player.y) > 900) continue;
    obj3(k, () => lootSprite(k), lootKey(k)).position.set(k.x, 12 + Math.sin(t * 3 + k.x) * 2, k.y);
  }
  const L = G.cine && G.cine.lamp; R3.porch.intensity = L ? L[3] : 0; if (L) { R3.porch.position.set(L[0], L[1], L[2]); R3.porch.color.set(L[4] || 0xffc27a); }
  if (G.heart) { const s = obj3(G.heart, heartSprite, 'hrt'); s.position.set(G.heart.x, 27 + (2 - G.heart.t) * 6, G.heart.y); s.material.opacity = Math.min(1, G.heart.t); }
  for (const gr of grenades) { const m = obj3(gr, () => new THREE.Mesh(GEO.head, lam('#2b3a1f')), 'g'); m.scale.setScalar(.7); m.position.set(gr.x, 3 + Math.max(0, Math.sin((1.6 - gr.fuse) / .9 * Math.PI)) * 22, gr.y); }
  const ms = G.mission ? G.mission.markers().filter(Boolean) : [];
  if (G.gps && !G.gps.dead && G.gps !== player.car) ms.push(G.gps);
  ms.forEach((m, i) => { const g = obj3('mk' + i, makeMarker, 'm'); g.position.set(m.x, 0, m.y); g.userData.cone.position.y = 42 + Math.sin(t * 5) * 4; g.userData.cone.rotation.y = t * 2; });
  for (const p of POIS) { const d = dist(p, player); p.sprite.visible = d > 70 && d < 700; }
  sweep();
  // particules (petits cubes)
  let n = 0;
  for (const q of parts) {
    if (n >= 1200) break;
    const l = clamp(q.life / q.max, 0, 1), h = q.smoke ? 10 + (1 - l) * 45 : q.glow ? 6 + (1 - l) * 28 : 4 + l * 10, s = q.smoke ? q.s * (1.6 - l) : q.s * (.5 + l * .5);
    partMesh.setMatrixAt(n, _M.compose(_P.set(q.x, h, q.y), _Q.identity(), _S.set(s, s, s))); partMesh.setColorAt(n, _C.set(q.col)); n++;
  }
  partMesh.count = n; partMesh.instanceMatrix.needsUpdate = true; if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;
  n = 0; _E.set(-Math.PI / 2, 0, 0);
  for (const d of decals) {
    if (n >= 700) break;
    if (Math.abs(d.x - player.x) > 1200 || Math.abs(d.y - player.y) > 1200) continue;
    _E.set(-Math.PI / 2, 0, d.t === 'skid' ? -d.a : 0); _Q.setFromEuler(_E);
    if (d.t === 'skid') _S.set(4.5, 2.2, 1); else _S.set(d.r, d.r, 1);
    decalMesh.setMatrixAt(n, _M.compose(_P.set(d.x, .3, d.y), _Q, _S)); decalMesh.setColorAt(n, _C.set(d.t === 'blood' ? '#6e0a16' : '#111')); n++;
  }
  decalMesh.count = n; decalMesh.instanceMatrix.needsUpdate = true; if (decalMesh.instanceColor) decalMesh.instanceColor.needsUpdate = true;
  const bp = bulletLines.geometry.attributes.position, arr = bp.array; n = 0;
  for (const b of bullets) {
    if (n >= 600) break;
    const hy = b.by && b.by.kind === undefined ? 20 + b.life * 180 : 14;
    arr.set([b.x - b.vx * .025, hy, b.y - b.vy * .025, b.x, hy, b.y], n * 6); n++;
  }
  bulletLines.geometry.setDrawRange(0, n * 2); bp.needsUpdate = true;
  composer.render(dt);
}
// HUD propre à la 3D : viseur, cible verrouillée, flèche d'objectif
function drawHUD3() {
  if (G.map || G.paused || G.dead) return;
  const cx = W / 2, cy = H / 2;
  if (!player.car || !WEAP[player.wp].melee) {
    ctx.strokeStyle = R3.lock ? '#ff4d5e' : 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 10, cy); ctx.lineTo(cx - 4, cy); ctx.moveTo(cx + 4, cy); ctx.lineTo(cx + 10, cy); ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy - 4); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy + 10); ctx.stroke();
  }
  if (R3.lock) {
    _V.set(R3.lock.x, 14, R3.lock.y).project(cam3);
    if (_V.z < 1) { const x = (_V.x + 1) / 2 * W, y = (1 - _V.y) / 2 * H; ctx.strokeStyle = '#ff4d5e'; ctx.lineWidth = 2; ctx.strokeRect(x - 12, y - 18, 24, 36); }
  }
  const ms = G.mission ? G.mission.markers().filter(Boolean) : []; if (G.gps) ms.push(G.gps);
  const me = player.car || player;
  for (const m of ms) {
    const dm = Math.round(dist(m, me) * .073) + ' m';
    _V.set(m.x, 30, m.y).project(cam3);
    const x = (_V.x + 1) / 2 * W, y = (1 - _V.y) / 2 * H;
    if (_V.z < 1 && x > 30 && x < W - 30 && y > 30 && y < H - 30) txt('▼ ' + dm, x, y, '800 16px Rubik,sans-serif', '#ffe14a', 'center');
    else {
      const rel = angDiff(Math.atan2(m.y - me.y, m.x - me.x), view3.yaw), R = Math.min(W, H) * .38, ax = cx + Math.sin(rel) * R, ay = cy - Math.cos(rel) * R;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(rel); ctx.fillStyle = '#ffe14a'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(10, 8); ctx.lineTo(-10, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      txt(dm, ax, ay + 26, '800 14px Rubik,sans-serif', '#ffe14a', 'center');
    }
  }
}
