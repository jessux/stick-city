// ===== Stick City — rendu 3D, caméra à la troisième personne (Three.js) =====
// Le monde reste simulé en 2D (x, y) ; en 3D : x -> x, y -> z, hauteur -> y.
const R3 = { on: typeof THREE !== 'undefined', lock: null, ready: false };
const view3 = { yaw: 0, pitch: .22, aim: false, idle: 0, d: 58 };
const FLOOR = 41;
let renderer, scene, cam3, hemi, sun, wallMat, lampGlowMat, headGlowMat, beamMat, live = new Map(), frameId = 0, last3 = 0;
let partMesh, decalMesh, bulletLines, lampMesh;
const [_M, _Q, _S, _P, _E, _C, _V] = R3.on ? [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Euler(), new THREE.Color(), new THREE.Vector3()] : [];
const GEO = R3.on ? {
  limb: new THREE.CylinderGeometry(1, 1, 1, 6), head: new THREE.SphereGeometry(3, 10, 8), box: new THREE.BoxGeometry(1, 1, 1),
  wheel: new THREE.CylinderGeometry(4, 4, 3, 10), disc: new THREE.CircleGeometry(1, 16), oct: new THREE.OctahedronGeometry(4.5), plane: new THREE.PlaneGeometry(1, 1),
} : {};
const mats = {};
const lam = c => mats['l' + c] || (mats['l' + c] = new THREE.MeshLambertMaterial({ color: c }));
const phong = c => mats['p' + c] || (mats['p' + c] = new THREE.MeshPhongMaterial({ color: c, shininess: 60, specular: 0x444444 }));
const basic = (c, o = {}) => { const k = 'b' + c + JSON.stringify(o); return mats[k] || (mats[k] = new THREE.MeshBasicMaterial({ color: c, ...o })); };
function radialTex(inner = 'rgba(255,240,200,1)') {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}

// ---------- construction de la ville ----------
function init3D() {
  if (!R3.on || R3.ready) return;
  try { renderer = new THREE.WebGLRenderer({ antialias: !TOUCH, powerPreference: 'high-performance' }); }
  catch (e) { R3.on = false; return; }
  prepRoadFlags();
  renderer.setPixelRatio(TOUCH ? 1 : Math.min(devicePixelRatio, 1.5)); renderer.setSize(W, H);
  Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '0' });
  document.body.prepend(renderer.domElement);
  scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x8ec5ff, 300, 1500); scene.background = new THREE.Color(0x8ec5ff);
  cam3 = new THREE.PerspectiveCamera(65, W / H, 2, TOUCH ? 1300 : 1800);
  hemi = new THREE.HemisphereLight(0xdfeeff, 0x4b5a3d, 1); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xfff1d6, .7); sun.position.set(.5, 1, .3); scene.add(sun);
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
  const gt = new THREE.CanvasTexture(gc); gt.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(WORLD, WORLD), new THREE.MeshLambertMaterial({ map: gt }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(WORLD / 2, 0, WORLD / 2); scene.add(ground);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000), new THREE.MeshLambertMaterial({ color: 0x2a6fa8 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(WORLD / 2, -1, WORLD / 2); scene.add(sea);
  buildBuildings(); buildProps(); buildPOIs();
  // pools dynamiques
  partMesh = new THREE.InstancedMesh(GEO.box, new THREE.MeshBasicMaterial(), 1200);
  decalMesh = new THREE.InstancedMesh(GEO.disc, new THREE.MeshBasicMaterial({ transparent: true, opacity: .55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 700);
  for (const m of [partMesh, decalMesh]) { for (let i = 0; i < m.count; i++) m.setColorAt(i, _C.set(0)); m.frustumCulled = false; m.count = 0; scene.add(m); }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 6), 3));
  bulletLines = new THREE.LineSegments(bg, new THREE.LineBasicMaterial({ color: 0xffe9a0 })); bulletLines.frustumCulled = false; scene.add(bulletLines);
  headGlowMat = new THREE.MeshBasicMaterial({ map: radialTex('rgba(255,245,200,1)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  beamMat = new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  R3.ready = true;
}
let colV3, rowH3;
function prepRoadFlags() {
  colV3 = new Uint8Array(N); rowH3 = new Uint8Array(N);
  for (const c of RX) { colV3[c] = 1; colV3[c + 1] = 2; } for (const r of RY) { rowH3[r] = 1; rowH3[r + 1] = 2; }
}
function windowTex(lit) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = lit ? '#000' : '#fff'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    g.fillStyle = lit ? (Math.random() < .45 ? '#ffd98a' : '#000') : '#33415a';
    g.fillRect(i * 64 + 14, j * 64 + 12, 36, 38);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function buildBuildings() {
  const A = { p: [], n: [], u: [], c: [], i: [] }, B = { p: [], n: [], u: [], c: [], i: [] };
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
    const wc = new THREE.Color(b.col), rc = new THREE.Color(b.z <= 2 ? b.roof : shade(b.col, -18));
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
    scene.add(new THREE.Mesh(g, mat));
  };
  wallMat = new THREE.MeshLambertMaterial({ map: windowTex(false), emissiveMap: windowTex(true), emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true });
  mk(A, wallMat); mk(B, new THREE.MeshLambertMaterial({ vertexColors: true }));
}
function instanced(geo, mat, list, fn) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  list.forEach((it, i) => { fn(it, i); m.setMatrixAt(i, _M.compose(_P, _Q.identity(), _S)); m.setColorAt(i, _C); });
  m.frustumCulled = false; scene.add(m); return m;
}
function buildProps() {
  instanced(GEO.limb, new THREE.MeshLambertMaterial(), trees, t => { const h = t.palm ? 34 : 18; _P.set(t.x, h / 2, t.y); _S.set(2.2, h, 2.2); _C.set(t.palm ? '#8a6a45' : '#6b4a2b'); });
  instanced(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), trees, t => {
    const r = t.r * .9; if (t.palm) { _P.set(t.x, 34, t.y); _S.set(r * 1.2, r * .3, r * 1.2); } else { _P.set(t.x, 18 + r * .7, t.y); _S.set(r, r * 1.1, r); }
    _C.setHSL(.3 + Math.random() * .06, .45, .28 + Math.random() * .1);
  });
  instanced(GEO.limb, new THREE.MeshLambertMaterial(), lamps, l => { _P.set(l.x, 20, l.y); _S.set(.9, 40, .9); _C.set('#3a3d45'); });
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
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true })); s.scale.set(64, 24, 1); s.center.set(.19, .5); return s;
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
  g.rotation.order = 'YXZ'; g.add(body, blob(5.5, 5.5));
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
  const w = WEAP[p.wp], gun = p.wp >= 2 && !w.grenade;
  u.armR.rotation.z = p.punch > 0 ? Math.PI / 2 : gun ? Math.PI / 2 - .1 : w.melee && p.wp === 1 ? .5 : sw * .8;
  const L = GUN_LEN[p.wp];
  u.gun.visible = L > 0;
  if (L) { u.gun.material = lam(p.wp === 1 ? '#a0703a' : '#1a1a1a'); const t = p.wp === 6 ? 2.6 : 1.4; u.gun.scale.set(t, L, t); u.gun.position.set(0, -8 - L / 2 + 2, 0); }
}
function makeCar3(c) {
  const g = new THREE.Group(), L = c.m.len, w = c.m.wid, dead = c.dead, body = dead ? lam('#232323') : phong(c.col), glass = dead ? lam('#111') : phong('#1a2633');
  const B = (mat, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(GEO.box, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m; };
  const tall = ['van', 'ambulance', 'swat'].includes(c.model);
  g.add(blob(L * .62, w * .75));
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
const PKC = { cash: '#2f9e44', health: '#ff4d5e', armor: '#3a7bff', weapon: '#ffc93c', bribe: '#ffe14a', package: '#8a5a2b', rampage: '#b0102a' };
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
  let a = Math.atan2(pz - from.y, px - from.x), best = null, bd = .15;
  for (const p of peds) {
    if (p.dead || p.car) continue;
    const d = dist(p, from); if (d > 650 || d < 4) continue;
    const da = Math.abs(angDiff(Math.atan2(p.y - from.y, p.x - from.x), a));
    if (da < bd && lineClear(from.x, from.y, p.x, p.y)) { bd = da; best = p; }
  }
  R3.lock = best; return best ? Math.atan2(best.y - from.y, best.x - from.x) : a;
}
function look3(dx, dy) { view3.yaw += dx * .0025; view3.pitch = clamp(view3.pitch + dy * .002, -.15, 1.2); view3.idle = 0; }
function updateCam3(dt) {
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
const DAY = R3.on ? new THREE.Color(0x8ec5ff) : null, NIGHT = R3.on ? new THREE.Color(0x070b1e) : null, DUSK = R3.on ? new THREE.Color(0xff9a66) : null;
function render3D() {
  if (!R3.ready) init3D();
  const t = performance.now() / 1000, dt = Math.min(.05, t - last3 || .016); last3 = t;
  if (renderer.domElement.width !== Math.floor(W * renderer.getPixelRatio())) { renderer.setSize(W, H); cam3.aspect = W / H; cam3.updateProjectionMatrix(); }
  frameId++;
  updateCam3(dt);
  // ciel et lumière
  const dk = darkness(), hr = G.time / 60, dusk = hr > 17.5 && hr < 20.5 ? 1 - Math.abs(hr - 19) / 1.5 : hr > 5 && hr < 7.5 ? 1 - Math.abs(hr - 6.2) / 1.3 : 0;
  _C.copy(DAY).lerp(DUSK, clamp(dusk, 0, 1) * .6).lerp(NIGHT, dk / .62);
  if (G.rain) _C.lerp(new THREE.Color(0x55606e), .5);
  scene.background.copy(_C); scene.fog.color.copy(_C);
  scene.fog.near = G.rain ? 150 : 300; scene.fog.far = (G.rain ? 900 : dk > .3 ? 1100 : 1500) * (TOUCH ? .75 : 1);
  hemi.intensity = .72 - dk * .8 + .08; sun.intensity = Math.max(0, .5 - dk * .9);
  wallMat.emissiveIntensity = dk * 1.6; lampGlowMat.opacity = Math.min(1, dk * 1.4); headGlowMat.opacity = Math.min(.9, dk * 1.4);
  // piétons
  for (const p of peds) if (!p.car && dist(p, player) < 1300) poseStick(obj3(p, makeStick, p.col + p.hat), p);
  if (!player.car) poseStick(obj3(player, makeStick, player.col + player.hat), player);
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
    const g = obj3(k, () => { const m = new THREE.Mesh(k.type === 'cash' || k.type === 'package' ? GEO.box : GEO.oct, basic(PKC[k.type])); if (m.geometry === GEO.box) m.scale.set(7, 4, 5); return m; }, k.type);
    g.position.set(k.x, 8 + Math.sin(t * 3 + k.x) * 2, k.y); g.rotation.y = t * 2;
  }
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
  renderer.render(scene, cam3);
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
