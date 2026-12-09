// ===== Stick City — noyau : utilitaires, entrées, son, génération de la ville =====
const T = 48, N = 128, WORLD = T * N;
const GRASS = 0, ROAD = 1, SIDE = 2, BUILD = 3, WATER = 4, SAND = 5;
const rand = (a, b) => a + Math.random() * (b - a);
const ri = (a, b) => Math.floor(rand(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const fmt = n => '$' + Math.floor(n).toLocaleString('fr-FR');

// ---------- entrées ----------
const keys = new Set(), pressed = new Set();
const mouse = { x: 0, y: 0, down: false, wheel: 0 };
addEventListener('keydown', e => {
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!keys.has(e.code)) pressed.add(e.code);
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.down = false; });
const TOUCH = matchMedia('(pointer: coarse)').matches; // écran tactile principal : commandes tactiles + version allégée
const joy = { x: 0, y: 0 }; // joystick tactile
const K = {
  up: () => keys.has('KeyW') || keys.has('KeyZ') || keys.has('ArrowUp') || joy.y < -.35,
  down: () => keys.has('KeyS') || keys.has('ArrowDown') || joy.y > .35,
  left: () => keys.has('KeyA') || keys.has('KeyQ') || keys.has('ArrowLeft') || joy.x < -.35,
  right: () => keys.has('KeyD') || keys.has('ArrowRight') || joy.x > .35,
};

// ---------- son (WebAudio synthétique) ----------
let AC = null, noiseBuf = null, muted = false;
function initAudio() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { AC = null; }
}
function sfx(type, vol = 1) {
  if (!AC || muted) return;
  const t = AC.currentTime, g = AC.createGain();
  g.connect(AC.destination);
  const noise = (dur, freq, v) => {
    const s = AC.createBufferSource(), f = AC.createBiquadFilter();
    s.buffer = noiseBuf; f.type = 'lowpass'; f.frequency.value = freq;
    s.connect(f); f.connect(g);
    g.gain.setValueAtTime(v * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.start(t); s.stop(t + dur);
  };
  const tone = (wave, f0, f1, dur, v) => {
    const o = AC.createOscillator(); o.type = wave;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(g); g.gain.setValueAtTime(v * vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.start(t); o.stop(t + dur);
  };
  if (type === 'shot') noise(0.12, 3000, 0.25);
  else if (type === 'shotgun') noise(0.25, 1800, 0.35);
  else if (type === 'boom') noise(0.9, 400, 0.6);
  else if (type === 'hit') noise(0.06, 900, 0.3);
  else if (type === 'crash') noise(0.2, 600, 0.3);
  else if (type === 'pick') tone('square', 600, 1200, 0.12, 0.08);
  else if (type === 'cash') tone('triangle', 900, 1800, 0.15, 0.1);
  else if (type === 'horn') tone('sawtooth', 380, 360, 0.35, 0.07);
  else if (type === 'siren') tone('sine', 700, 1100, 0.4, 0.04);
  else if (type === 'win') tone('square', 400, 1600, 0.6, 0.08);
  else if (type === 'fail') tone('sawtooth', 400, 80, 0.8, 0.08);
}

// ---------- génération de la ville ----------
const map = new Uint8Array(N * N);
const tile = (x, y) => (x < 0 || y < 0 || x >= N || y >= N) ? WATER : map[y * N + x];
const setT = (x, y, v) => { if (x >= 0 && y >= 0 && x < N && y < N) map[y * N + x] = v; };
const solidT = (x, y) => { const t = tile(x, y); return t === BUILD || t === WATER; };
const solidAt = (px, py) => solidT(Math.floor(px / T), Math.floor(py / T));
const tileAt = (px, py) => tile(Math.floor(px / T), Math.floor(py / T));

const RX = [], RY = []; // colonne/ligne gauche/haute de chaque route (2 tuiles de large)
const buildings = [], trees = [], lamps = [];
const DIST_NAMES = [['Les Hauts', 'Collines Vertes', 'Port Nord'], ['Quartier Néon', 'Centre-Ville', 'Les Docks'], ["Plage d'Azur", 'Vieux Marché', 'Zone Industrielle']];
const STYLES = {
  'Les Hauts': { h: [1, 2], cols: ['#c9a27e', '#b98b6a', '#d8c3a5'], roof: '#a4423a', park: .25, houses: true },
  'Collines Vertes': { h: [1, 2], cols: ['#e2d6b8', '#c4b496'], roof: '#7c4a3a', park: .45, houses: true },
  'Port Nord': { h: [2, 4], cols: ['#6f7d8c', '#8895a3'], roof: '#4e5966', park: .1 },
  'Quartier Néon': { h: [4, 8], cols: ['#4a3a6b', '#5a2e5e', '#36406e'], roof: '#2a2440', park: .08 },
  'Centre-Ville': { h: [6, 12], cols: ['#5d6f86', '#7b8ca3', '#4f5d70', '#8a7f74'], roof: '#3b4656', park: .12 },
  'Les Docks': { h: [2, 3], cols: ['#7a5a43', '#6b6b6b'], roof: '#4a3b30', park: .05 },
  "Plage d'Azur": { h: [1, 3], cols: ['#f2c4c4', '#c4e3f2', '#f5e6a8', '#c9f0d0'], roof: '#e0e0e0', park: .25, houses: true },
  'Vieux Marché': { h: [2, 4], cols: ['#b5754f', '#a3653f', '#c88a5c'], roof: '#6e3d2a', park: .12 },
  'Zone Industrielle': { h: [2, 3], cols: ['#7d7d72', '#8c7c5e', '#5f6b5f'], roof: '#55554c', park: .04 },
};
const districtAt = (px, py) => DIST_NAMES[clamp(Math.floor(py / WORLD * 3), 0, 2)][clamp(Math.floor(px / WORLD * 3), 0, 2)];

function genCity() {
  for (let c = 9; c < N - 14; c += ri(11, 15)) RX.push(c);
  for (let r = 9; r < N - 14; r += ri(11, 15)) RY.push(r);
  const x0 = RX[0] - 1, x1 = RX.at(-1) + 2, y0 = RY[0] - 1, y1 = RY.at(-1) + 2;
  map.fill(WATER);
  for (let y = y0 - 4; y <= y1 + 4; y++) for (let x = x0 - 4; x <= x1 + 4; x++) setT(x, y, SAND);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) setT(x, y, GRASS);
  for (const c of RX) for (let y = RY[0]; y <= RY.at(-1) + 1; y++) { setT(c, y, ROAD); setT(c + 1, y, ROAD); }
  for (const r of RY) for (let x = RX[0]; x <= RX.at(-1) + 1; x++) { setT(x, r, ROAD); setT(x, r + 1, ROAD); }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (tile(x, y) === GRASS) {
    outer: for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tile(x + dx, y + dy) === ROAD) { setT(x, y, SIDE); break outer; }
  }
  // îlots
  for (let i = 0; i < RX.length - 1; i++) for (let j = 0; j < RY.length - 1; j++) {
    const bx0 = RX[i] + 3, bx1 = RX[i + 1] - 2, by0 = RY[j] + 3, by1 = RY[j + 1] - 2;
    const st = STYLES[districtAt((bx0 + bx1) / 2 * T, (by0 + by1) / 2 * T)];
    if (Math.random() < st.park) {
      for (let k = 0; k < (bx1 - bx0) * (by1 - by0) / 4; k++) trees.push({ x: rand(bx0 + .5, bx1 + .5) * T, y: rand(by0 + .5, by1 + .5) * T, r: rand(14, 24) });
      continue;
    }
    split(bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1, st, 0);
  }
  // arbres de plage, lampadaires aux carrefours
  for (let k = 0; k < 120; k++) {
    const x = ri(0, N - 1), y = ri(0, N - 1);
    if (tile(x, y) === SAND) trees.push({ x: (x + .5) * T, y: (y + .5) * T, r: rand(12, 18), palm: true });
  }
  for (const c of RX) for (const r of RY) for (const [dx, dy] of [[-1, -1], [2, -1], [-1, 2], [2, 2]]) lamps.push({ x: (c + dx + .5) * T, y: (r + dy + .5) * T });
}
function split(x, y, w, h, st, depth) {
  const canX = w >= 7, canY = h >= 7;
  if ((canX || canY) && (depth < 1 || Math.random() < .7)) {
    if (canX && (w >= h || !canY)) {
      const a = ri(3, w - 4);
      split(x, y, a, h, st, depth + 1);
      for (let yy = y; yy < y + h; yy++) setT(x + a, yy, SIDE);
      split(x + a + 1, y, w - a - 1, h, st, depth + 1);
    } else {
      const a = ri(3, h - 4);
      split(x, y, w, a, st, depth + 1);
      for (let xx = x; xx < x + w; xx++) setT(xx, y + a, SIDE);
      split(x, y + a + 1, w, h - a - 1, st, depth + 1);
    }
    return;
  }
  let bx = x, by = y, bw = w, bh = h;
  if (st.houses && w > 3 && h > 3) { bx++; by++; bw -= 2; bh -= 2; } // jardin autour des maisons
  for (let yy = by; yy < by + bh; yy++) for (let xx = bx; xx < bx + bw; xx++) setT(xx, yy, BUILD);
  buildings.push({ x: bx * T, y: by * T, w: bw * T, h: bh * T, z: ri(st.h[0], st.h[1]), col: pick(st.cols), roof: st.roof });
}

// point de trottoir collé à un bâtiment, le plus proche de (px,py)
function findDoor(px, py) {
  let best = null, bd = 1e9;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    if (tile(x, y) !== SIDE) continue;
    if (!(tile(x + 1, y) === BUILD || tile(x - 1, y) === BUILD || tile(x, y + 1) === BUILD || tile(x, y - 1) === BUILD)) continue;
    const d = Math.hypot((x + .5) * T - px, (y + .5) * T - py);
    if (d < bd) { bd = d; best = { x: (x + .5) * T, y: (y + .5) * T }; }
  }
  return best;
}
// tuile aléatoire d'un type donné, à une distance [dmin,dmax] d'un point
function randomSpot(px, py, dmin, dmax, types = [SIDE]) {
  for (let k = 0; k < 400; k++) {
    const a = rand(0, 7), d = rand(dmin, dmax), x = Math.floor((px + Math.cos(a) * d) / T), y = Math.floor((py + Math.sin(a) * d) / T);
    if (types.includes(tile(x, y))) return { x: (x + .5) * T, y: (y + .5) * T };
  }
  return null;
}

// ---------- champ de distance vers le joueur (BFS) pour poursuites / fuites ----------
const flow = new Int16Array(N * N);
const bfsQ = new Int32Array(N * N);
function computeFlow(px, py) {
  flow.fill(-1);
  const sx = clamp(Math.floor(px / T), 0, N - 1), sy = clamp(Math.floor(py / T), 0, N - 1);
  let h = 0, t = 0;
  flow[sy * N + sx] = 0; bfsQ[t++] = sy * N + sx;
  while (h < t) {
    const i = bfsQ[h++], x = i % N, y = (i / N) | 0, d = flow[i] + 1;
    if (x > 0 && flow[i - 1] < 0 && !solidT(x - 1, y)) { flow[i - 1] = d; bfsQ[t++] = i - 1; }
    if (x < N - 1 && flow[i + 1] < 0 && !solidT(x + 1, y)) { flow[i + 1] = d; bfsQ[t++] = i + 1; }
    if (y > 0 && flow[i - N] < 0 && !solidT(x, y - 1)) { flow[i - N] = d; bfsQ[t++] = i - N; }
    if (y < N - 1 && flow[i + N] < 0 && !solidT(x, y + 1)) { flow[i + N] = d; bfsQ[t++] = i + N; }
  }
}
// point vers lequel aller pour suivre (sign=-1) ou fuir (sign=+1) le joueur, `steps` tuiles plus loin
function flowTarget(px, py, sign = -1, steps = 3) {
  let x = Math.floor(px / T), y = Math.floor(py / T);
  for (let s = 0; s < steps; s++) {
    const cur = flow[y * N + x]; if (cur < 0) break;
    let bx = x, by = y, bv = cur;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const v = flow[(y + dy) * N + x + dx];
      if (v >= 0 && (sign < 0 ? v < bv : v > bv)) { bv = v; bx = x + dx; by = y + dy; }
    }
    if (bx === x && by === y) break;
    x = bx; y = by;
  }
  return { x: (x + .5) * T, y: (y + .5) * T };
}
function lineClear(ax, ay, bx, by) {
  const d = Math.hypot(bx - ax, by - ay), n = Math.ceil(d / 20);
  for (let i = 1; i < n; i++) if (solidAt(ax + (bx - ax) * i / n, ay + (by - ay) * i / n)) return false;
  return true;
}

// ---------- minicarte pré-rendue ----------
const MM = 2, mini = document.createElement('canvas');
function renderMini() {
  mini.width = mini.height = N * MM;
  const g = mini.getContext('2d');
  const cols = ['#3d6b3a', '#3a3d45', '#8d8f96', '#5c6270', '#1f5f8f', '#d9c48a'];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { g.fillStyle = cols[map[y * N + x]]; g.fillRect(x * MM, y * MM, MM, MM); }
}
