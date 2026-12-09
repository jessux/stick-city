// ===== Stick City — entités : armes, piétons, voitures, combat, IA =====
const WEAP = [
  { name: 'Poings', melee: true, dmg: 12, rate: .35, range: 26 },
  { name: 'Batte', melee: true, dmg: 30, rate: .5, range: 32, price: 150 },
  { name: 'Pistolet', dmg: 22, rate: .28, spread: .05, speed: 950, price: 300, clip: 30, snd: 'shot' },
  { name: 'Mitraillette', dmg: 13, rate: .08, spread: .11, speed: 1000, price: 1200, clip: 120, auto: true, snd: 'shot' },
  { name: 'Fusil à pompe', dmg: 15, pellets: 7, rate: .8, spread: .28, speed: 850, price: 2000, clip: 20, snd: 'shotgun' },
  { name: "Fusil d'assaut", dmg: 24, rate: .11, spread: .05, speed: 1300, price: 3500, clip: 120, auto: true, snd: 'shot' },
  { name: 'Lance-roquettes', rate: 1.2, speed: 520, price: 8000, clip: 6, rocket: true, snd: 'boom' },
  { name: 'Grenades', rate: .7, price: 600, clip: 6, grenade: true },
];
const MODELS = {
  compact: { name: 'Citadine', len: 40, wid: 20, acc: 380, max: 380, turn: 2.8, grip: 6, hp: 100, mass: 1, cols: ['#d9473f', '#3f7fd9', '#e8e8e8', '#2a2a2a', '#59a84a', '#e0a030'] },
  sedan: { name: 'Berline', len: 46, wid: 22, acc: 360, max: 440, turn: 2.5, grip: 6, hp: 120, mass: 1.2, cols: ['#8a1c2b', '#1c3a8a', '#c0c0c8', '#222', '#4b6b3a', '#6b4b8a'] },
  sport: { name: 'Bolide', len: 46, wid: 23, acc: 640, max: 640, turn: 3, grip: 7.5, hp: 90, mass: 1, cols: ['#ff2d55', '#ffcc00', '#00d0ff', '#ff7a00', '#b0ff2d'] },
  truck: { name: 'Camion', len: 66, wid: 26, acc: 220, max: 300, turn: 1.8, grip: 7, hp: 260, mass: 3, cols: ['#8a6d4a', '#4a6d8a', '#d8d8d8'] },
  van: { name: 'Fourgon', len: 50, wid: 24, acc: 290, max: 370, turn: 2.1, grip: 6, hp: 160, mass: 1.8, cols: ['#eeeeee', '#555', '#c33', '#3a6'] },
  taxi: { name: 'Taxi', len: 46, wid: 22, acc: 380, max: 460, turn: 2.6, grip: 6.5, hp: 120, mass: 1.2, cols: ['#ffc93c'] },
  police: { name: 'Police', len: 46, wid: 22, acc: 540, max: 570, turn: 2.8, grip: 7, hp: 160, mass: 1.4, cols: ['#1b2a4a'] },
  ambulance: { name: 'Ambulance', len: 54, wid: 24, acc: 340, max: 450, turn: 2.2, grip: 6, hp: 180, mass: 1.8, cols: ['#f2f2f2'] },
  swat: { name: 'Blindé', len: 56, wid: 26, acc: 380, max: 460, turn: 2.2, grip: 7, hp: 400, mass: 3, cols: ['#111'] },
};
let peds = [], cars = [], bullets = [], grenades = [], parts = [], decals = [], pickups = [], helis = [];
let player = null, shake = 0;

const CIV_COLS = ['#e86a5c', '#5ca8e8', '#e8c95c', '#8be85c', '#e85cc4', '#f0f0f0', '#ff9b45', '#59e0c8'];
function makePed(x, y, type = 'civ') {
  const p = {
    kind: 'ped', x, y, vx: 0, vy: 0, r: 8, type, hp: 100, maxHp: 100, armor: 0, face: rand(0, 6), anim: 0,
    state: 'wander', target: null, wp: 0, cool: 0, tx: x, ty: y, stuck: 0, dead: false, deadT: 0, scanT: rand(0, 1),
    col: pick(CIV_COLS), hat: null, car: null, speed: rand(45, 65), tough: Math.random() < .2, fleeT: 0, stun: 0,
  };
  if (type === 'cop') { p.col = '#2f5fd0'; p.hat = 'cap'; p.wp = 2; p.speed = 80; }
  if (type === 'swat') { p.col = '#151515'; p.hat = 'helmet'; p.wp = 5; p.speed = 85; p.hp = p.maxHp = 160; }
  if (type === 'g1') { p.col = '#2fbf5a'; p.hat = 'band'; p.wp = pick([1, 2, 2, 3]); p.tough = true; }
  if (type === 'g2') { p.col = '#a55ae0'; p.hat = 'band'; p.wp = pick([1, 2, 2, 3]); p.tough = true; }
  if (type === 'guard') { p.col = '#333'; p.hat = 'shades'; p.wp = 3; p.tough = true; p.hp = p.maxHp = 140; }
  if (type === 'target') { p.col = '#fff'; p.hat = 'top'; p.wp = 2; }
  return p;
}
function makeCar(x, y, a, model, col) {
  const m = MODELS[model];
  return {
    kind: 'car', x, y, a, vx: 0, vy: 0, model, m, hp: m.hp, maxHp: m.hp, col: col || pick(m.cols), driver: null, crew: 0,
    ai: null, dir: 0, ri: 0, nextTurn: null, cruise: rand(170, 250), wait: 0, ignore: 0, stuckT: 0, revT: 0, burning: 0, dead: false, deadT: 0, skid: false, thr: 0,
  };
}

// ---------- collisions ----------
function collideCircle(e, r) {
  let hit = null;
  const x0 = Math.floor((e.x - r) / T), x1 = Math.floor((e.x + r) / T), y0 = Math.floor((e.y - r) / T), y1 = Math.floor((e.y + r) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!solidT(tx, ty)) continue;
    const cx = clamp(e.x, tx * T, tx * T + T), cy = clamp(e.y, ty * T, ty * T + T);
    let dx = e.x - cx, dy = e.y - cy, d = Math.hypot(dx, dy);
    if (d >= r) continue;
    if (d === 0) { // centre dans le mur : sortir par le bord le plus proche
      const l = e.x - tx * T, rr = tx * T + T - e.x, u = e.y - ty * T, b = ty * T + T - e.y, m = Math.min(l, rr, u, b);
      dx = m === l ? -1 : m === rr ? 1 : 0; dy = m === u ? -1 : m === b ? 1 : 0; d = 1;
      e.x += dx * (m + r); e.y += dy * (m + r);
    } else { e.x += dx / d * (r - d); e.y += dy / d * (r - d); }
    hit = { nx: dx / d, ny: dy / d };
  }
  return hit;
}
const carPts = c => { const o = c.m.len / 2 - c.m.wid / 2, fx = Math.cos(c.a), fy = Math.sin(c.a); return [{ x: c.x + fx * o, y: c.y + fy * o }, { x: c.x - fx * o, y: c.y - fy * o }]; };
const carSpeed = c => Math.hypot(c.vx, c.vy);

// ---------- conduite ----------
function driveCar(c, thr, steer, hand, dt) {
  const m = c.m, fx = Math.cos(c.a), fy = Math.sin(c.a);
  let fwd = c.vx * fx + c.vy * fy, lat = -c.vx * fy + c.vy * fx;
  const weak = c.hp < c.maxHp * .25 ? .6 : 1;
  if (thr > 0) fwd += (fwd < -5 ? m.acc * 2 : m.acc * weak * .45) * thr * dt; // .45 : ~2,5 s pour la vitesse max (toutes les voitures, police comprise)
  else if (thr < 0) fwd -= (fwd > 5 ? m.acc * 1.8 : m.acc * .6) * -thr * dt;
  fwd = clamp(fwd, -m.max * .4, m.max * weak);
  fwd *= Math.exp(-(thr === 0 ? .8 : .15) * dt);
  if (hand) fwd *= Math.exp(-1.2 * dt);
  lat *= Math.exp(-(hand ? 1.3 : m.grip) * dt);
  c.a += steer * m.turn * clamp(fwd / 160, -1, 1) * dt * (hand ? 1.5 : 1);
  const nx = Math.cos(c.a), ny = Math.sin(c.a);
  c.vx = nx * fwd - ny * lat; c.vy = ny * fwd + nx * lat;
  c.skid = Math.abs(lat) > 80 || (hand && Math.abs(fwd) > 150);
  c.thr = thr;
}
function moveCar(c, dt) {
  const n = Math.max(1, Math.ceil(carSpeed(c) * dt / 8));
  for (let s = 0; s < n; s++) {
    c.x += c.vx * dt / n; c.y += c.vy * dt / n;
    const r = c.m.wid / 2 + 1;
    for (const p of carPts(c)) {
      const ox = p.x, oy = p.y, hit = collideCircle(p, r);
      if (!hit) continue;
      c.x += p.x - ox; c.y += p.y - oy;
      const vn = c.vx * hit.nx + c.vy * hit.ny;
      if (vn < 0) {
        c.vx -= 1.4 * vn * hit.nx; c.vy -= 1.4 * vn * hit.ny;
        if (-vn > 130) { damageCar(c, (-vn - 110) * .12, c.driver === player ? null : undefined); sfx('crash', .5); spark(p.x - hit.nx * r, p.y - hit.ny * r, 6); }
      }
    }
  }
  if (c.skid && carSpeed(c) > 60) {
    for (const p of carPts(c)) decals.push({ t: 'skid', x: p.x, y: p.y, a: c.a, life: 30 });
    if (decals.length > 500) decals.splice(0, decals.length - 500);
  }
}
function carVsCar(a, b) {
  if (Math.abs(a.x - b.x) > 80 || Math.abs(a.y - b.y) > 80) return;
  const ra = a.m.wid / 2, rb = b.m.wid / 2;
  for (const p of carPts(a)) for (const q of carPts(b)) {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, ov = ra + rb - d;
    if (ov <= 0) continue;
    const nx = dx / d, ny = dy / d, ma = a.m.mass, mb = b.m.mass, wa = mb / (ma + mb), wb = ma / (ma + mb);
    a.x -= nx * ov * wa; a.y -= ny * ov * wa; b.x += nx * ov * wb; b.y += ny * ov * wb;
    const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rv < 0) {
      const j = -1.3 * rv;
      a.vx -= nx * j * wa; a.vy -= ny * j * wa; b.vx += nx * j * wb; b.vy += ny * j * wb;
      if (-rv > 120) {
        const dm = (-rv - 100) * .1;
        damageCar(a, dm * wa * 2, b.driver); damageCar(b, dm * wb * 2, a.driver);
        sfx('crash', .6); spark(p.x + nx * ra, p.y + ny * ra, 8);
      }
    }
  }
}
function carVsPed(c, p) {
  if (Math.abs(c.x - p.x) > 50 || Math.abs(c.y - p.y) > 50) return;
  const r = c.m.wid / 2 + p.r;
  for (const q of carPts(c)) {
    const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
    if (d >= r) continue;
    const sp = carSpeed(c);
    p.x += dx / d * (r - d); p.y += dy / d * (r - d);
    if (sp > 90 && !p.dead && !(p === player && c.siren)) { // la police n'écrase pas le joueur
      p.vx = c.vx * .8 + dx / d * 120; p.vy = c.vy * .8 + dy / d * 120; p.stun = .6;
      damagePed(p, sp * .13, c.driver); sfx('hit');
      c.vx *= .9; c.vy *= .9;
    }
    return;
  }
}

// ---------- trafic sur voies (conduite à droite) ----------
const laneOf = (dir, i) => dir === 0 ? (RY[i] + 1.5) * T : dir === 2 ? (RY[i] + .5) * T : dir === 1 ? (RX[i] + .5) * T : (RX[i] + 1.5) * T;
function planTurn(c) {
  const horiz = c.dir % 2 === 0, pos = horiz ? c.x : c.y, cross = horiz ? RX : RY, own = horiz ? RY : RX, posDir = c.dir < 2;
  let j = -1;
  if (posDir) { for (let k = 0; k < cross.length; k++) if (cross[k] * T > pos) { j = k; break; } }
  else for (let k = cross.length - 1; k >= 0; k--) if ((cross[k] + 2) * T < pos) { j = k; break; }
  if (j < 0) { c.dir = (c.dir + 2) % 4; return; } // demi-tour au bout du monde
  const opts = [];
  if (posDir ? j < cross.length - 1 : j > 0) opts.push(c.dir, c.dir, c.dir);
  for (const nd of [(c.dir + 1) % 4, (c.dir + 3) % 4]) if (nd < 2 ? c.ri < own.length - 1 : c.ri > 0) opts.push(nd);
  const nd = pick(opts);
  c.nextTurn = nd === c.dir ? { coord: posDir ? (cross[j] + 2) * T : cross[j] * T, nd, ri: c.ri } : { coord: laneOf(nd, j) + (posDir ? -22 : 22), nd, ri: j };
}
function rejoinTraffic(c) {
  const d = ((Math.round(c.a / (Math.PI / 2)) % 4) + 4) % 4, horiz = d % 2 === 0, arr = horiz ? RY : RX, pos = horiz ? c.y : c.x;
  let best = -1, bd = 1e9;
  arr.forEach((_, i) => { const dd = Math.abs(laneOf(d, i) - pos); if (dd < bd) { bd = dd; best = i; } });
  if (bd > T * 1.5) return false;
  Object.assign(c, { ai: 'traffic', dir: d, ri: best, nextTurn: null });
  return true;
}
function steerTo(c, tx, ty) { return clamp(angDiff(Math.atan2(ty - c.y, tx - c.x), c.a) * 2.5, -1, 1); }
function aiTraffic(c, dt) {
  if (!c.nextTurn) planTurn(c);
  const nt = c.nextTurn, horiz = c.dir % 2 === 0, pos = horiz ? c.x : c.y;
  if (nt && (c.dir < 2 ? pos >= nt.coord : pos <= nt.coord)) { c.dir = nt.nd; c.ri = nt.ri; c.nextTurn = null; }
  const lane = laneOf(c.dir, c.ri), fx = Math.cos(c.dir * Math.PI / 2), fy = Math.sin(c.dir * Math.PI / 2);
  const tx = horiz ? c.x + fx * 60 : lane, ty = horiz ? lane : c.y + fy * 60;
  let want = c.cruise;
  if (c.nextTurn && c.nextTurn.nd !== c.dir && Math.abs((horiz ? c.x : c.y) - c.nextTurn.coord) < 90) want = 110;
  // obstacle devant ?
  let blocked = false;
  if (c.ignore > 0) c.ignore -= dt;
  else {
    const ax = Math.cos(c.a), ay = Math.sin(c.a), look = 60 + carSpeed(c) * .3;
    const test = o => { const rx = o.x - c.x, ry = o.y - c.y, al = rx * ax + ry * ay, la = -rx * ay + ry * ax; return al > 0 && al < look && Math.abs(la) < 20; };
    for (const o of cars) if (o !== c && !o.dead && Math.abs(o.x - c.x) < 130 && Math.abs(o.y - c.y) < 130 && test(o)) { blocked = true; break; }
    if (!blocked) for (const p of peds) if (!p.dead && !p.car && Math.abs(p.x - c.x) < 100 && Math.abs(p.y - c.y) < 100 && test(p)) { blocked = true; break; }
  }
  if (blocked) { c.wait += dt; if (c.wait > 2.5) { c.ignore = 1.2; c.wait = 0; if (dist(c, player) < 600) sfx('horn', .4); } }
  else c.wait = 0;
  const fwd = c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a);
  driveCar(c, blocked ? (fwd > 5 ? -1 : 0) : fwd < want ? .7 : 0, steerTo(c, tx, ty), false, dt);
}
// poursuite (sign -1) ou fuite (sign +1) via le champ BFS
function aiPursue(c, dt, sign) {
  const tgt = player.car || player, d = dist(c, tgt);
  const tp = sign < 0 && d < 320 && lineClear(c.x, c.y, tgt.x, tgt.y) ? tgt : flowTarget(c.x, c.y, sign, 3);
  let steer = steerTo(c, tp.x, tp.y), thr = Math.abs(angDiff(Math.atan2(tp.y - c.y, tp.x - c.x), c.a)) > 1.3 ? .5 : 1;
  const fwd = c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a);
  if (sign < 0 && !player.car && d < 150) { driveCar(c, fwd > 20 ? -1 : 0, steer, false, dt); return; } // joueur à pied : la police freine et descend
  if (c.revT > 0) { c.revT -= dt; thr = -1; steer = -steer; }
  else if (Math.abs(fwd) < 25) { c.stuckT += dt; if (c.stuckT > 1) { c.revT = .9; c.stuckT = 0; } }
  else c.stuckT = 0;
  driveCar(c, thr, steer, false, dt);
}
function updateCarAI(c, dt) {
  if (c.dead || c.driver === player) return;
  if (!c.driver) { driveCar(c, 0, 0, true, dt); return; }
  if (c.ai === 'traffic') aiTraffic(c, dt);
  else if (c.ai === 'chase') aiPursue(c, dt, -1);
  else if (c.ai === 'flee') { aiPursue(c, dt, 1); if ((c.fleeT -= dt) < 0 && !c.persist) { if (!rejoinTraffic(c)) c.ai = 'idle'; } }
  else driveCar(c, 0, 0, true, dt);
}
function ejectDriver(c, flee = true) {
  const d = c.driver; if (!d || d === player) return null;
  const s = Math.sin(c.a), co = Math.cos(c.a);
  d.x = c.x - s * (c.m.wid / 2 + 12); d.y = c.y + co * (c.m.wid / 2 + 12); d.car = null;
  if (solidAt(d.x, d.y)) { d.x = c.x + s * (c.m.wid / 2 + 12); d.y = c.y - co * (c.m.wid / 2 + 12); }
  c.driver = null; c.ai = null; peds.push(d);
  if (flee) { d.state = 'flee'; d.fleeT = 6; d.fx = player.x; d.fy = player.y; }
  return d;
}

// ---------- dégâts ----------
function damagePed(p, dmg, by, kx = 0, ky = 0) {
  if (p.dead) return;
  if (p === player && G.god) return;
  if (p.armor > 0) { const a = Math.min(p.armor, dmg * .7); p.armor -= a; dmg -= a; }
  p.hp -= dmg; p.vx += kx; p.vy += ky;
  for (let i = 0; i < 4; i++) parts.push({ x: p.x, y: p.y - 12, vx: rand(-80, 80) + kx * .3, vy: rand(-80, 80) + ky * .3, life: .5, max: .5, col: '#c0182c', s: 3 });
  if (p.hp <= 0) {
    p.hp = 0; p.dead = true; p.deadT = 0;
    decals.push({ t: 'blood', x: p.x, y: p.y, r: rand(10, 16), life: 40 });
    if (p !== player && Math.random() < .7) pickups.push({ x: p.x + rand(-6, 6), y: p.y + rand(-6, 6), type: 'cash', val: p.type === 'civ' ? ri(5, 40) : ri(20, 90), t: 30 });
    if (p !== player && (p.type === 'cop' || p.type === 'g1' || p.type === 'g2' || p.type === 'guard' || p.type === 'swat') && Math.random() < .5)
      pickups.push({ x: p.x + 8, y: p.y, type: 'weapon', wi: p.wp > 1 ? p.wp : 2, val: p.wp > 1 ? Math.ceil(WEAP[p.wp].clip / 3) : 10, t: 30 });
  }
  G.onHurt(p, by, p.dead);
}
function damageCar(c, dmg, by) {
  if (c.dead) return;
  c.hp -= dmg;
  if (by === player && c.driver && c.driver !== player && c.ai === 'traffic') { c.ai = 'flee'; c.fleeT = 8; }
  if (c.hp <= 0 && !c.burning) { c.burning = 3; c.killer = by; }
  if (by) G.onCarHurt(c, by);
}
function explodeCar(c) {
  c.dead = true; c.vx *= .3; c.vy *= .3; c.burning = 0;
  explosion(c.x, c.y, 90, 120, c.killer);
  if (c.driver === player) { player.car = null; damagePed(player, 999, c.killer); }
  else if (c.driver) { c.driver.dead = true; G.onHurt(c.driver, c.killer, true); c.driver = null; }
  G.onCarDestroyed(c);
}
function explosion(x, y, R, dmg, by) {
  sfx('boom'); shake = Math.min(18, shake + 12);
  for (let i = 0; i < 26; i++) { const a = rand(0, 7), s = rand(40, 260); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(.4, .9), max: .9, col: pick(['#ffdd55', '#ff8a2a', '#ff4a1a']), s: rand(4, 9), glow: 1 }); }
  for (let i = 0; i < 12; i++) parts.push({ x: x + rand(-20, 20), y: y + rand(-20, 20), vx: rand(-30, 30), vy: rand(-60, -10), life: rand(1.2, 2.2), max: 2.2, col: '#3a3a3a', s: rand(10, 18), smoke: 1 });
  decals.push({ t: 'scorch', x, y, r: R * .6, life: 60 });
  G.flash = { x, y, t: .3 };
  for (const p of [...peds, player]) {
    if (p.dead || p.car) continue;
    const d = dist(p, { x, y });
    if (d < R) { const f = 1 - d / R, a = Math.atan2(p.y - y, p.x - x); damagePed(p, dmg * f, by, Math.cos(a) * 400 * f, Math.sin(a) * 400 * f); p.stun = 1; }
  }
  for (const c of cars) {
    if (c.dead) continue;
    const d = dist(c, { x, y });
    if (d < R * 1.2) { const f = 1 - d / (R * 1.2), a = Math.atan2(c.y - y, c.x - x); c.vx += Math.cos(a) * 300 * f; c.vy += Math.sin(a) * 300 * f; damageCar(c, dmg * f * 1.2, by); }
  }
  for (const h of helis) if (dist(h, { x, y }) < R + 20) h.hp -= dmg;
}
const spark = (x, y, n) => { for (let i = 0; i < n; i++) parts.push({ x, y, vx: rand(-150, 150), vy: rand(-150, 150), life: .25, max: .25, col: '#ffe08a', s: 2 }); };

// ---------- tirs ----------
function fire(sh, ang) {
  const w = WEAP[sh.wp];
  if (w.melee) {
    sfx('hit', .5); sh.punch = .15;
    const all = sh === player ? peds : [...peds, player];
    for (const p of all) {
      if (p === sh || p.dead || p.car) continue;
      const d = dist(p, sh), a = Math.atan2(p.y - sh.y, p.x - sh.x);
      if (d < w.range + p.r && Math.abs(angDiff(a, ang)) < 1.1) { damagePed(p, w.dmg, sh, Math.cos(a) * 120, Math.sin(a) * 120); p.stun = .4; }
    }
    for (const c of cars) if (!c.dead && dist(c, sh) < 34) damageCar(c, w.dmg * .3, sh);
    return;
  }
  const ox = sh.x + Math.cos(ang) * 14, oy = sh.y + Math.sin(ang) * 14;
  if (w.grenade) { grenades.push({ x: ox, y: oy, vx: Math.cos(ang) * 420 + (sh.vx || 0), vy: Math.sin(ang) * 420 + (sh.vy || 0), fuse: 1.6, by: sh }); return; }
  sfx(w.snd, sh === player ? 1 : .5);
  for (let i = 0; i < (w.pellets || 1); i++) {
    const a = ang + rand(-w.spread || 0, w.spread || 0) * (sh === player ? 1 : 1.6), s = w.speed * rand(.92, 1.05);
    bullets.push({ x: ox, y: oy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: w.rocket ? 2 : .7, dmg: w.dmg, by: sh, rocket: w.rocket, car: sh.car });
  }
  parts.push({ x: ox, y: oy - 12, vx: 0, vy: 0, life: .05, max: .05, col: '#fff3a0', s: 6, glow: 1 });
  G.onShot(sh);
}
function updateBullets(dt) {
  for (const b of bullets) {
    const steps = Math.ceil(Math.hypot(b.vx, b.vy) * dt / 10);
    for (let s = 0; s < steps && b.life > 0; s++) {
      b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
      if (b.rocket && Math.random() < .5) parts.push({ x: b.x, y: b.y - 12, vx: rand(-20, 20), vy: rand(-20, 20), life: .5, max: .5, col: '#bbb', s: 4, smoke: 1 });
      if (solidAt(b.x, b.y)) { b.life = 0; b.rocket ? explosion(b.x, b.y, 100, 160, b.by) : spark(b.x, b.y, 3); break; }
      for (const p of peds.concat(player.car ? [] : [player])) {
        if (p === b.by || p.dead || p.car || Math.abs(p.x - b.x) > 12 || Math.abs(p.y - b.y) > 12) continue;
        if (Math.hypot(p.x - b.x, p.y - b.y) < p.r + 3) {
          b.life = 0;
          if (b.rocket) explosion(b.x, b.y, 100, 160, b.by); else damagePed(p, b.dmg, b.by, b.vx * .08, b.vy * .08);
          break;
        }
      }
      if (b.life <= 0) break;
      for (const c of cars) {
        if (c === b.car || c.dead || Math.abs(c.x - b.x) > 40 || Math.abs(c.y - b.y) > 40) continue;
        if (carPts(c).some(q => Math.hypot(q.x - b.x, q.y - b.y) < c.m.wid / 2 + 2)) {
          b.life = 0;
          if (b.rocket) explosion(b.x, b.y, 100, 160, b.by); else { damageCar(c, b.dmg * .35, b.by); spark(b.x, b.y, 2); if (c.driver && c.driver !== player && Math.random() < .12) damagePed(c.driver, b.dmg, b.by); if (c.driver === player && Math.random() < .25) damagePed(player, b.dmg * .5, b.by); }
          break;
        }
      }
      if (b.life <= 0) break;
      for (const h of helis) if (b.by !== h && Math.hypot(h.x - b.x, h.y - b.y) < 26) { h.hp -= b.dmg; b.life = 0; spark(b.x, b.y, 3); if (b.rocket) explosion(b.x, b.y, 100, 160, b.by); break; }
    }
    b.life -= dt;
  }
  bullets = bullets.filter(b => b.life > 0);
  for (const g of grenades) {
    g.x += g.vx * dt; g.y += g.vy * dt; g.vx *= Math.exp(-2 * dt); g.vy *= Math.exp(-2 * dt);
    const h = collideCircle(g, 4); if (h) { const vn = g.vx * h.nx + g.vy * h.ny; g.vx -= 1.6 * vn * h.nx; g.vy -= 1.6 * vn * h.ny; }
    if ((g.fuse -= dt) <= 0) explosion(g.x, g.y, 110, 170, g.by);
  }
  grenades = grenades.filter(g => g.fuse > 0);
}

// ---------- IA des piétons ----------
function wanderTarget(p) {
  const s = randomSpot(p.x, p.y, 40, 260, [SIDE, GRASS, SAND]);
  if (s) { p.tx = s.x + rand(-14, 14); p.ty = s.y + rand(-14, 14); }
}
function updatePed(p, dt) {
  if (p.dead) { p.deadT += dt; p.vx *= .85; p.vy *= .85; p.x += p.vx * dt; p.y += p.vy * dt; return; }
  p.cool -= dt; if (p.punch > 0) p.punch -= dt;
  if (p.car) { p.x = p.car.x; p.y = p.car.y; p.vx = p.vy = 0; return; } // passagère
  if (p.hands > 0) { p.vx = p.vy = 0; if ((p.hands -= dt) <= 0) { p.state = 'flee'; p.fleeT = 7; p.fx = player.x; p.fy = player.y; } return; } // mains en l'air
  if (p.held > 0) { p.held -= dt; p.vx = p.vy = 0; return; } // tenu en joue
  if ((p.dodgeT = (p.dodgeT ?? rand(0, .15)) - dt) < 0 && !p.persist && p.state !== 'attack' && p.stun <= 0) { // s'écarter d'une voiture lancée
    p.dodgeT = .15;
    for (const c of cars) {
      const v = carSpeed(c); if (v < 100 || Math.abs(c.x - p.x) > 170 || Math.abs(c.y - p.y) > 170) continue;
      const rx = p.x - c.x, ry = p.y - c.y, t = (rx * c.vx + ry * c.vy) / (v * v); if (t < 0 || t > .9) continue;
      let lx = rx - c.vx * t, ly = ry - c.vy * t; const ld = Math.hypot(lx, ly); if (ld > 34) continue;
      if (ld < 1) { lx = -c.vy; ly = c.vx; }
      p.fleeT = p.state === 'flee' ? Math.max(p.fleeT, .7) : .7; p.state = 'flee'; p.fx = p.x - lx; p.fy = p.y - ly; break;
    }
  }
  let mx = 0, my = 0, sp = p.speed;
  if (p.stun > 0) { p.stun -= dt; p.vx *= Math.exp(-6 * dt); p.vy *= Math.exp(-6 * dt); }
  else if (p.state === 'wander') {
    const d = Math.hypot(p.tx - p.x, p.ty - p.y);
    if (d < 10 || p.stuck > 1.2) { wanderTarget(p); p.stuck = 0; }
    mx = p.tx - p.x; my = p.ty - p.y;
    if ((p.type === 'g1' || p.type === 'g2') && (p.scanT -= dt) < 0) { // guerre des gangs
      p.scanT = 1;
      const foe = peds.find(o => !o.dead && !o.car && (o.type === 'g1' || o.type === 'g2') && o.type !== p.type && dist(o, p) < 230);
      if (foe) { p.state = 'attack'; p.target = foe; }
    }
  } else if (p.state === 'follow') { // la copine marche à côté du joueur, main dans la main
    const d = dist(p, player), sa = player.face + Math.PI / 2, tx = player.x + Math.cos(sa) * 13, ty = player.y + Math.sin(sa) * 13;
    if (p.kiss > 0) { p.kiss -= dt; p.face = Math.atan2(player.y - p.y, player.x - p.x); if (d > 7) { mx = player.x - p.x; my = player.y - p.y; sp = 50; } } // elle s'approche pour t'embrasser
    else if (Math.hypot(tx - p.x, ty - p.y) > 6) {
      const tp = lineClear(p.x, p.y, player.x, player.y) ? { x: tx, y: ty } : flowTarget(p.x, p.y, -1, 2);
      mx = tp.x - p.x; my = tp.y - p.y; sp = d > 60 ? 195 : Math.max(60, Math.hypot(player.vx, player.vy) + 10);
    } else p.face = player.face;
  } else if (p.state === 'flee') {
    sp = 150; mx = p.x - p.fx; my = p.y - p.fy;
    if (p.stuck > .6) { p.fx = p.x + rand(-50, 50); p.fy = p.y + rand(-50, 50); p.stuck = 0; }
    if ((p.fleeT -= dt) < 0) { p.state = 'wander'; wanderTarget(p); }
  } else if (p.state === 'attack') {
    const t = p.target, tgt = t && t.car ? t.car : t;
    if (!t || t.dead || dist(p, tgt) > 1000) { p.state = 'wander'; p.target = null; wanderTarget(p); }
    else {
      const w = WEAP[p.wp], d = dist(p, tgt), range = w.melee ? w.range + 4 : 260, clear = lineClear(p.x, p.y, tgt.x, tgt.y);
      const arrestOnly = p.type === 'cop' && t === player && G.stars() < 2;
      sp = arrestOnly ? 92 : 120; // 1 étoile : le flic court moins vite que toi (100 en marchant, 175 en sprint)
      if (d > (arrestOnly ? 12 : range * .7) || !clear) {
        const tp = (clear || t !== player) ? tgt : flowTarget(p.x, p.y, -1, 2);
        mx = tp.x - p.x; my = tp.y - p.y;
      }
      p.face = Math.atan2(tgt.y - p.y, tgt.x - p.x);
      if (!arrestOnly && d < range && clear && p.cool <= 0) {
        p.cool = w.rate * (w.melee ? 1.4 : 2.2) + rand(0, .3);
        fire(p, p.face + rand(-.08, .08));
      }
    }
  }
  const m = Math.hypot(mx, my);
  if (m > 1 && p.stun <= 0) { p.vx = mx / m * sp; p.vy = my / m * sp; if (p.state !== 'attack') p.face = Math.atan2(my, mx); }
  else if (p.stun <= 0) { p.vx = 0; p.vy = 0; }
  const ox = p.x, oy = p.y;
  p.x += p.vx * dt; p.y += p.vy * dt;
  collideCircle(p, p.r);
  const moved = Math.hypot(p.x - ox, p.y - oy);
  p.stuck = moved < sp * dt * .3 && m > 1 ? p.stuck + dt : 0;
  p.anim += moved * .25;
}
// réaction d'un piéton à une agression
function provoke(p, by) {
  if (!by || by === p || p.dead) return;
  p.hands = p.held = 0;
  if (p.type === 'civ') {
    if (p.tough && Math.random() < .7) { p.state = 'attack'; p.target = by; }
    else { p.state = 'flee'; p.fleeT = 8; p.fx = by.x; p.fy = by.y; }
  } else if (p.type === 'target') { p.state = 'flee'; p.fleeT = 30; p.fx = by.x; p.fy = by.y; }
  else { p.state = 'attack'; p.target = by; }
}
function panic(x, y, R, by) {
  for (const p of peds) if (!p.dead && p.type === 'civ' && !p.persist && p.state !== 'attack' && Math.abs(p.x - x) < R && Math.abs(p.y - y) < R) { p.state = 'flee'; p.fleeT = 6; p.fx = x; p.fy = y; }
}

// ---------- hélicoptère ----------
function updateHeli(h, dt) {
  const tgt = player.car || player, a = Math.atan2(tgt.y - h.y, tgt.x - h.x), d = dist(h, tgt);
  const want = d > 180 ? 260 : 60;
  h.vx += (Math.cos(a) * want - h.vx) * dt; h.vy += (Math.sin(a) * want - h.vy) * dt;
  h.x += h.vx * dt; h.y += h.vy * dt; h.rot += dt * 30; h.a = Math.atan2(h.vy, h.vx);
  h.cool -= dt;
  if (d < 420 && h.cool <= 0 && !player.dead) {
    h.burst = (h.burst || 0) + 1; h.cool = h.burst % 8 === 0 ? 1.6 : .12;
    bullets.push({ x: h.x, y: h.y, vx: Math.cos(a + rand(-.1, .1)) * 1000, vy: Math.sin(a + rand(-.1, .1)) * 1000, life: .7, dmg: 9, by: h });
    sfx('shot', .4);
  }
  if (h.hp <= 0) { h.dead = true; explosion(h.x, h.y, 110, 150, player); G.onHeliDown(h); }
}
