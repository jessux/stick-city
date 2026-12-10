// ===== Stick City — état, joueur, police, population, boucle =====
const HEAT = [0, 1, 4, 10, 20, 35];
const G = {
  money: 500, heat: 0, lostT: 0, seen: false, seenT: 0, dispT: 0, time: 9 * 60, done: 0, pk: [], style: { col: '#ffffff', hat: null },
  mission: null, pending: null, hold: { t: null, time: 0 }, story: 0, fight: 0, evT: 90, paused: false, map: false, menu: false, started: false, dead: 0, deadMsg: '', bustT: 0,
  zone: '', zoneT: 0, flash: null, toastT: 0, toastA: '', toastB: '', notes: [], prompt: '', sprayCD: 0, popT: 0, flowT: 0, sirenT: 0,
  stats: { kills: 0, cops: 0, cars: 0, missions: 0 }, seed: 0, god: false, rain: 0, rainT: 200, gps: null, apts: [], gf: { met: false, love: 0, miss: 0, giftT: 0, kissT: 0, scareT: 0 },
  stars() { let s = 0; for (let i = 1; i <= 5; i++) if (this.heat >= HEAT[i]) s = i; return s; },
};
const toast = (a, b = '') => { G.toastA = a; G.toastB = b; G.toastT = 3; };
const note = s => { G.notes.push({ s, t: 3.5 }); if (G.notes.length > 4) G.notes.shift(); };

// ---------- crimes et police ----------
const isCop = p => p.type === 'cop' || p.type === 'swat';
function copNear(x, y, R = 500) {
  return peds.some(p => !p.dead && isCop(p) && Math.abs(p.x - x) < R && Math.abs(p.y - y) < R)
    || cars.some(c => !c.dead && (c.model === 'police' || c.model === 'swat') && c.driver && c.driver !== player && Math.abs(c.x - x) < R && Math.abs(c.y - y) < R)
    || helis.some(h => !h.dead);
}
function crime(v, x = player.x, y = player.y, needWitness = false) {
  const w = copNear(x, y);
  if (needWitness && !w) return;
  const before = G.stars();
  G.heat = Math.min(50, G.heat + v * (w ? 1 : .5));
  if (w) G.lostT = 0;
  if (G.stars() > before) { sfx('siren'); alertCops(); }
}
function alertCops() {
  const R = G.stars() < 2 ? 400 : 700; // 1 étoile : seuls les flics tout proches réagissent
  for (const p of peds) if (!p.dead && isCop(p) && dist(p, player) < R) { p.state = 'attack'; p.target = player; }
  for (const c of cars) if (c.model === 'police' && c.ai === 'traffic' && c.driver && dist(c, player) < R + 200) { c.ai = 'chase'; c.siren = true; }
}
function calmCops() {
  G.heat = 0; G.lostT = 0;
  for (const p of peds) if (isCop(p) && p.target === player) { p.state = 'wander'; p.target = null; wanderTarget(p); }
  for (const c of cars) if (c.ai === 'chase') { c.siren = false; if (!rejoinTraffic(c)) c.ai = 'idle'; }
  for (const h of helis) h.leave = true;
}
function updateWanted(dt) {
  const s = G.stars(); if (!s) return;
  if ((G.seenT -= dt) <= 0) {
    G.seenT = .4;
    const me = player.car || player;
    G.seen = peds.some(p => !p.dead && isCop(p) && dist(p, me) < 500 && lineClear(p.x, p.y, me.x, me.y))
      || cars.some(c => c.ai === 'chase' && c.driver && !c.dead && dist(c, me) < 550)
      || helis.some(h => !h.dead && !h.leave && dist(h, me) < 650);
  }
  if (G.seen) G.lostT = 0;
  else if ((G.lostT += dt) > (s === 1 ? 4 : 6 + s * 2.5)) { G.lostT = 0; if (s === 1) { calmCops(); note('Police semée'); } else G.heat = HEAT[s - 1]; }
  if ((G.sirenT -= dt) <= 0) { G.sirenT = .9; if (cars.some(c => c.siren && !c.dead && dist(c, player) < 700)) sfx('siren', .6); }
  if ((G.dispT -= dt) > 0) return;
  G.dispT = 1.5;
  const chasers = cars.filter(c => c.ai === 'chase' && !c.dead && c.driver).length;
  if (s >= 2 && chasers < [0, 0, 2, 3, 4, 6][s]) {
    const swat = s >= 5 && Math.random() < .4, c = spawnCarOnRoad(swat ? 'swat' : 'police', 650, 1000);
    if (c) { c.driver = makePed(c.x, c.y, swat ? 'swat' : 'cop'); c.driver.car = c; c.crew = swat ? 3 : 1; c.ai = 'chase'; c.siren = true; }
  }
  const foot = peds.filter(p => !p.dead && isCop(p) && p.state === 'attack').length;
  if (s >= 2 && foot < s * 2) { /* pas de renforts à pied à 1 étoile */ const sp = randomSpot(player.x, player.y, 450, 750, [SIDE]); if (sp) { const p = makePed(sp.x, sp.y, s >= 5 ? 'swat' : 'cop'); p.state = 'attack'; p.target = player; peds.push(p); } }
  if (s >= 4 && helis.filter(h => !h.dead && !h.leave).length < (s >= 5 ? 2 : 1)) helis.push({ x: player.x + rand(-900, 900), y: player.y - 900, vx: 0, vy: 0, hp: 450, rot: 0, a: 0, cool: 2 });
  alertCops();
}
function checkBust(dt) {
  if (!G.stars() || player.dead) { G.bustT = 0; return; }
  const me = player.car || player, slow = !player.car || carSpeed(player.car) < 25;
  const grab = peds.some(p => !p.dead && isCop(p) && p.stun <= 0 && dist(p, me) < (player.car ? 34 : 18));
  if (grab && slow) { if ((G.bustT += dt) > 1.2) die(true); } else G.bustT = Math.max(0, G.bustT - dt);
}
function die(busted) {
  if (G.dead) return;
  if (busted) { G.deadMsg = 'ARRÊTÉ'; } else { G.deadMsg = 'K.O.'; player.dead = true; }
  G.dead = 3.5; G.busted = busted;
  if (G.mission) endMission(false, busted ? 'Arrêté' : 'Tu es mort');
  sfx('fail');
}
// direction dégagée (ni mur derrière la caméra, ni mur devant) pour la caméra 3D
// ponytail: 4 directions seulement, on prend celle qui dégage le plus des deux côtés (plus de mur collé à la caméra)
const freeLen = (x, y, a, max) => { let s = 10; while (s < max && !solidAt(x + Math.cos(a) * s, y + Math.sin(a) * s)) s += 10; return s; };
const clearance = a => Math.min(freeLen(player.x, player.y, a, 200), freeLen(player.x, player.y, a + Math.PI, 200));
const openYaw = () => { let best = 0; for (let k = 1; k < 4; k++) if (clearance(k * Math.PI / 2) > clearance(best)) best = k * Math.PI / 2; return best; };
function respawn() {
  const busted = G.busted, s = G.stars();
  if (player.car) { player.car.driver = null; player.car = null; }
  const at = nearestPOI(busted ? 'police' : 'hospital');
  Object.assign(player, { x: at.x, y: at.y + 10, dead: false, hp: 100, armor: 0, vx: 0, vy: 0, stun: 0 });
  if (gf) gfEndDate();
  if (busted) {
    const fine = Math.min(G.money, 100 + s * 300), bail = G.gf.love >= 60; G.money -= fine; // à 60 % d'amour, Sandra paie la caution : tu gardes tes armes
    if (!bail) { player.ammo = player.ammo.map((a, i) => i === 0 ? Infinity : i === 1 ? a : 0); player.wp = 0; }
    toast('ARRÊTÉ', 'Amende ' + fmt(fine) + (bail ? ', ' + GF + ' a payé ta caution : armes gardées' : ', armes saisies'));
  }
  else { const bill = Math.min(G.money, 100 + Math.floor(G.money * .05)); G.money -= bill; toast('HÔPITAL', 'Facture ' + fmt(bill)); }
  calmCops();
  peds = peds.filter(p => !isCop(p) || p.persist); cars = cars.filter(c => !c.siren); helis = [];
  view3.yaw = openYaw(); player.face = view3.yaw;
  G.bustT = 0; G.dead = 0; // G.dead finit légèrement négatif : sans ça le joueur reste bloqué
}

// ---------- hooks appelés par ents.js ----------
G.onHurt = (p, by, killed) => {
  if (p === gf) gfHurt(by, killed);
  if (p === player) { if (killed) die(false); return; }
  if (by === player) {
    if (killed) G.stats.kills++;
    if (p.noCrime) { if (!killed) provoke(p, player); }
    else if (isCop(p)) { crime(killed ? 3 : 1.2, p.x, p.y); if (killed) G.stats.cops++; for (const o of peds) if (isCop(o) && !o.dead && dist(o, p) < 700) { o.state = 'attack'; o.target = player; } }
    else crime(killed ? 1 : .3, p.x, p.y, !killed);
    if (!p.noCrime) {
      if (p.type === 'g1' || p.type === 'g2') for (const o of peds) if (o.type === p.type && !o.dead && dist(o, p) < 450) provoke(o, player);
      if (!killed) provoke(p, player);
      panic(p.x, p.y, 300, player);
    }
    if (killed && G.mission && G.mission.onKill) G.mission.onKill(p);
  } else if (by && by.kind === 'ped' && !killed) provoke(p, by);
};
G.onCarHurt = (c, by) => { if (by === player && (c.model === 'police' || c.model === 'swat') && c.driver && c.driver !== player) crime(.4, c.x, c.y); };
G.onCarDestroyed = c => { if (c.killer === player) crime(c.model === 'police' || c.model === 'swat' ? 2.5 : .8, c.x, c.y); };
G.onShot = sh => { if (sh !== player) return; if (gfWith() && G.gf.scareT <= 0) { G.gf.scareT = 8; love(-1, GF + " n'aime pas les coups de feu"); } panic(player.x, player.y, 380); crime(.35, player.x, player.y, true); };
G.onHeliDown = h => { crime(4, h.x, h.y); toast('HÉLICO ABATTU'); };

// ---------- joueur ----------
function nearestCar() {
  let best = null, bd = 1e9;
  for (const c of cars) { if (c.dead) continue; const d = dist(c, player); if (d < c.m.len / 2 + 24 && d < bd) { bd = d; best = c; } }
  return best;
}
function enterCar(c) {
  if (c.driver) {
    const d = ejectDriver(c, true), cop = c.model === 'police' || c.model === 'swat';
    if (d && (isCop(d) || d.tough || d.type === 'g1' || d.type === 'g2')) { d.state = 'attack'; d.target = player; }
    for (let i = 0; i < (c.crew || 0); i++) { const e = makePed(d.x + rand(-10, 10), d.y + rand(-10, 10), d.type); e.state = 'attack'; e.target = player; peds.push(e); }
    c.crew = 0; G.stats.cars++;
    crime(cop ? 2 : .6, c.x, c.y, !cop);
  }
  c.driver = player; c.ai = null; player.car = c; c.siren = false;
  if (gf && !gf.dead && dist(gf, c) < 140) { gf.car = c; note(GF + ' monte avec toi'); }
  note(MODELS[c.model].name + (c.model === 'taxi' || c.model === 'police' || c.model === 'ambulance' ? '  —  [T] pour le service' : ''));
}
function exitCar() {
  const c = player.car; if (!c) return;
  const s = Math.sin(c.a), co = Math.cos(c.a), off = c.m.wid / 2 + 12;
  let x = c.x - s * off, y = c.y + co * off;
  if (solidAt(x, y)) { x = c.x + s * off; y = c.y - co * off; }
  if (solidAt(x, y)) { x = c.x - co * (c.m.len / 2 + 12); y = c.y - s * (c.m.len / 2 + 12); }
  Object.assign(player, { x, y, vx: 0, vy: 0 });
  c.driver = null; player.car = null;
}
// cible dans le viseur : piéton ou voiture avec conducteur
function lockOn(from, a, cone = TOUCH ? .28 : .15) { // visée assistée plus large au doigt
  let best = null, bd = cone;
  for (const t of peds.concat(cars)) {
    if (t.dead || t.car || (t.kind === 'car' && (!t.driver || t === player.car))) continue;
    const d = dist(t, from); if (d > 650 || d < 4) continue;
    const da = Math.abs(angDiff(Math.atan2(t.y - from.y, t.x - from.x), a));
    if (da < bd && lineClear(from.x, from.y, t.x, t.y)) { bd = da; best = t; }
  }
  return best;
}
// braquage : viser un passant ou un conducteur sans tirer
function holdUp(dt, t) {
  const p = player, w = WEAP[p.wp];
  if (p.car || !view3.aim || mouse.down || p.wp < 2 || w.grenade || (t && (t.robbed || (t.persist && !t.clerk)))) t = null;
  const c = t && t.kind === 'car' ? t : null;
  if (t && (dist(t, p) > (c ? 170 : 220) || (c && (carSpeed(c) > 70 || c.driver.type !== 'civ' || c.driver.persist)))) t = null;
  if (t !== G.hold.t) G.hold = { t, time: 0 };
  if (t && !c && t.type === 'civ') { t.held = .3; t.face = Math.atan2(p.y - t.y, p.x - t.x); } // le passant se fige tant qu'on le vise
  if (!t || (G.hold.time += dt) < .6) return;
  t.robbed = true; crime(1, t.x, t.y, true);
  if (c) {
    if (Math.random() < .55) { const d = ejectDriver(c, false); d.robbed = true; d.hands = 1.2; note('Il te laisse sa voiture — [F] pour monter'); }
    else { c.ai = 'flee'; c.fleeT = 8; c.ignore = 1; note('Il démarre en trombe !'); }
  } else if (t.type !== 'civ') provoke(t, p);
  else if (t.tough && Math.random() < .6) { if (Math.random() < .35) t.wp = 2; provoke(t, p); note(t.wp ? 'Il sort une arme !' : 'Il veut se battre !'); }
  else {
    t.hands = 1.8; t.face = Math.atan2(p.y - t.y, p.x - t.x);
    pickups.push({ x: t.x + Math.cos(t.face) * 12, y: t.y + Math.sin(t.face) * 12, type: 'cash', val: ri(15, 80) + (Math.random() < .1 ? 200 : 0), t: 30 });
    note('Il lâche son argent !'); sfx('cash');
  }
}
function updatePlayer(dt) {
  const p = player; if (p.dead) return;
  for (let i = 0; i < 8; i++) if (pressed.has('Digit' + (i + 1)) && p.ammo[i] > 0) p.wp = i;
  if (mouse.wheel) {
    const own = [...Array(8).keys()].filter(i => p.ammo[i] > 0); let k = own.indexOf(p.wp);
    p.wp = own[(k + Math.sign(mouse.wheel) + own.length) % own.length]; mouse.wheel = 0;
  }
  if (!(p.ammo[p.wp] > 0)) p.wp = 0;
  const from = p.car || p, wx = (mouse.x - W / 2) / cam.z + cam.x, wy = (mouse.y - H / 2) / cam.z + cam.y, aim = R3.on ? aim3(from) : Math.atan2(wy - from.y, wx - from.x);
  const w = WEAP[p.wp];
  holdUp(dt, R3.on ? R3.lock : lockOn(from, aim));
  p.cool -= dt; if (p.punch > 0) p.punch -= dt;
  if (mouse.down && p.cool <= 0 && !(p.car && w.melee) && (w.auto || mouse.clicked)) {
    fire(p, aim); p.cool = w.rate; if (!w.melee) p.ammo[p.wp]--;
  }
  if (p.car) {
    const c = p.car;
    const tj = joy.x || joy.y; // joystick tactile : gaz et volant progressifs
    driveCar(c, tj ? -joy.y : (K.up() ? 1 : 0) - (K.down() ? 1 : 0), tj ? joy.x : (K.right() ? 1 : 0) - (K.left() ? 1 : 0), keys.has('Space'), dt);
    p.x = c.x; p.y = c.y; p.face = aim;
    if (pressed.has('KeyH')) { sfx('horn'); panic(c.x + Math.cos(c.a) * 60, c.y + Math.sin(c.a) * 60, 90); }
    if (pressed.has('KeyF') && carSpeed(c) < 150) exitCar();
    if (pressed.has('KeyT')) vehicleJob(c);
    if (c.model === 'police' && keys.has('KeyG')) c.siren = true;
  } else {
    let mx = (K.right() ? 1 : 0) - (K.left() ? 1 : 0), my = (K.down() ? 1 : 0) - (K.up() ? 1 : 0);
    if (R3.on) { const f = -my, r = mx, c = Math.cos(view3.yaw), s = Math.sin(view3.yaw); mx = c * f - s * r; my = s * f + c * r; } // relatif à la caméra
    const m = Math.hypot(mx, my);
    const sp = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > .7 ? 175 : 100;
    if (p.stun > 0) { p.stun -= dt; p.vx *= Math.exp(-6 * dt); p.vy *= Math.exp(-6 * dt); }
    else if (m) { p.vx = mx / m * sp; p.vy = my / m * sp; } else { p.vx = 0; p.vy = 0; }
    p.x += p.vx * dt; p.y += p.vy * dt; collideCircle(p, p.r);
    p.anim += Math.hypot(p.vx, p.vy) * dt * .25;
    if (!R3.on || mouse.down || view3.aim) p.face = aim; else if (m) p.face += angDiff(Math.atan2(my, mx), p.face) * Math.min(1, dt * 12);
    if (pressed.has('KeyF')) { const c = nearestCar(); if (c) enterCar(c); }
    if (pressed.has('KeyE')) interact();
    if (pressed.has('KeyB')) gfKiss();
  }
  // texte d'aide
  G.prompt = '';
  if (!p.car) {
    const c = nearestCar(), poi = POIS.find(q => dist(q, p) < 44);
    if (poi && !['spray'].includes(poi.type)) G.prompt = '[E] ' + poi.name;
    else if (gf && !gf.car && dist(gf, p) < 30 && G.gf.kissT <= 0) G.prompt = '[B] Embrasser ' + GF;
    else if (c) G.prompt = (c.driver ? '[F] Voler : ' : '[F] Monter : ') + MODELS[c.model].name;
  } else if (carSpeed(p.car) < 150) G.prompt = '[F] Sortir';
}

// ---------- population ----------
const MODEL_W = [['compact', 25], ['sedan', 25], ['sport', 7], ['truck', 8], ['van', 12], ['taxi', 12], ['police', 6], ['ambulance', 3]];
function pickModel() { let r = rand(0, 98); for (const [m, w] of MODEL_W) if ((r -= w) < 0) return m; return 'sedan'; }
const seen = (x, y) => dist({ x, y }, player) < 700 && lineClear(player.x, player.y, x, y); // apparition sous les yeux du joueur
function spawnCarOnRoad(model, dmin, dmax, hidden = false) {
  for (let k = 0; k < 30; k++) {
    const a = rand(0, 7), d = rand(dmin, dmax), px = player.x + Math.cos(a) * d, py = player.y + Math.sin(a) * d;
    const tx = Math.floor(px / T), ty = Math.floor(py / T);
    if (tile(tx, ty) !== ROAD) continue;
    const vi = RX.findIndex(c => tx === c || tx === c + 1), hi = RY.findIndex(r => ty === r || ty === r + 1);
    if ((vi >= 0) === (hi >= 0)) continue;
    const dir = vi >= 0 ? pick([1, 3]) : pick([0, 2]);
    const x = vi >= 0 ? laneOf(dir, vi) : px, y = vi >= 0 ? py : laneOf(dir, hi);
    if (cars.some(c => Math.abs(c.x - x) < 70 && Math.abs(c.y - y) < 70) || (hidden && seen(x, y))) continue;
    const c = makeCar(x, y, dir * Math.PI / 2, model); c.dir = dir; c.ri = vi >= 0 ? vi : hi;
    cars.push(c); return c;
  }
  return null;
}
function populate() {
  const night = darkness() > .3;
  peds = peds.filter(p => p.persist || (dist(p, player) < 1300 && !(p.dead && p.deadT > 25)));
  cars = cars.filter(c => c === player.car || c.persist || c.owned || (dist(c, player) < 1400 && !(c.dead && c.deadT > 40)));
  let alive = peds.filter(p => !p.dead).length;
  for (let k = 0; k < 3 && alive < (night ? 28 : 48) * (TOUCH ? .55 : 1); k++) {
    const s = randomSpot(player.x, player.y, 150, 1200, [SIDE, GRASS, SAND]); if (!s || seen(s.x, s.y)) continue; // partout autour, mais hors de vue
    const dn = districtAt(s.x, s.y), r = Math.random();
    const type = dn === 'Vieux Marché' && r < .45 ? 'g1' : dn === 'Quartier Néon' && r < .45 ? 'g2' : r < .06 ? 'cop' : 'civ';
    const p = makePed(s.x + rand(-12, 12), s.y + rand(-12, 12), type); wanderTarget(p); peds.push(p); alive++;
  }
  let n = cars.filter(c => !c.dead && c.ai === 'traffic').length;
  for (let k = 0; k < 2 && n < (night ? 16 : 24) * (TOUCH ? .6 : 1); k++) {
    const c = spawnCarOnRoad(pickModel(), 250, 1150, true);
    if (c) { c.driver = makePed(c.x, c.y, c.model === 'police' ? 'cop' : 'civ'); c.driver.car = c; c.ai = 'traffic'; n++; }
  }
}

// ---------- mise à jour ----------
function darkness() { const h = G.time / 60; return h < 5 || h >= 21 ? .62 : h < 7 ? .62 * (7 - h) / 2 : h >= 19 ? .62 * (h - 19) / 2 : 0; }
function update(dt) {
  G.time = (G.time + dt) % 1440;
  if ((G.rainT -= dt) < 0) { G.rain = G.rain ? 0 : Math.random() < .4 ? 1 : 0; G.rainT = rand(90, 240); }
  if ((G.flowT -= dt) <= 0) { const t = player.car || player; computeFlow(t.x, t.y); G.flowT = .4; }
  if (G.dead > 0 && (G.dead -= dt) <= 0) respawn();
  if (!G.dead) updatePlayer(dt);
  for (const p of peds) updatePed(p, dt);
  for (const c of cars) {
    if (c.driver && c.driver !== player && c.driver.dead) { const d = c.driver; c.driver = null; c.ai = null; d.car = null; d.x = c.x + 20; d.y = c.y; peds.push(d); }
    updateCarAI(c, dt);
    if (c.ai === 'chase' && c.driver && dist(c, player.car || player) < 150 && carSpeed(c) < 90) { // les flics descendent
      const d = ejectDriver(c, false); d.state = 'attack'; d.target = player;
      for (let i = 0; i < c.crew; i++) { const e = makePed(d.x + rand(-12, 12), d.y + rand(-12, 12), d.type); e.state = 'attack'; e.target = player; peds.push(e); }
      c.crew = 0;
    }
    if (c.dead) { c.deadT += dt; c.vx *= Math.exp(-3 * dt); c.vy *= Math.exp(-3 * dt); }
    moveCar(c, dt);
    if (c.burning > 0) {
      if (Math.random() < .6) parts.push({ x: c.x + rand(-10, 10), y: c.y + rand(-6, 6), vx: rand(-20, 20), vy: rand(-70, -30), life: .5, max: .5, col: pick(['#ff8a2a', '#ffcc33']), s: rand(4, 8), glow: 1 });
      if ((c.burning -= dt) <= 0) explodeCar(c);
    } else if (!c.dead && c.hp < c.maxHp * .4 && Math.random() < .15) parts.push({ x: c.x + Math.cos(c.a) * c.m.len * .35, y: c.y + Math.sin(c.a) * c.m.len * .35, vx: rand(-15, 15), vy: rand(-40, -20), life: 1.2, max: 1.2, col: '#555', s: rand(5, 9), smoke: 1 });
  }
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) carVsCar(cars[i], cars[j]);
  const walkers = peds.filter(p => !p.car); if (!player.car && !player.dead) walkers.push(player);
  for (const c of cars) if (carSpeed(c) > 5 || c.dead) for (const p of walkers) if (!p.dead) carVsPed(c, p);
  for (let i = 0; i < walkers.length; i++) for (let j = i + 1; j < walkers.length; j++) {
    const a = walkers[i], b = walkers[j]; if (a.dead || b.dead || a.kiss > 0 || b.kiss > 0) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < 15) { const o = (15 - d) / 2; a.x -= dx / d * o; a.y -= dy / d * o; b.x += dx / d * o; b.y += dy / d * o; }
  }
  updateBullets(dt);
  for (const h of helis) if (!h.dead) { if (h.leave) { h.y -= 300 * dt; h.rot += dt * 30; } else updateHeli(h, dt); }
  helis = helis.filter(h => !h.dead && !(h.leave && dist(h, player) > 1500));
  updatePickups(dt);
  for (const q of parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= .94; q.vy *= .94; q.life -= dt; }
  parts = parts.filter(q => q.life > 0);
  for (const d of decals) d.life -= dt;
  decals = decals.filter(d => d.life > 0);
  if (G.flash && (G.flash.t -= dt) < 0) G.flash = null;
  shake *= Math.exp(-8 * dt);
  updateWanted(dt); checkBust(dt); updateMission(dt); updateGf(dt);
  if ((G.sprayCD -= dt) < 0 && player.car) {
    const sp = POIS.find(q => q.type === 'spray' && dist(q, player.car) < 60);
    if (sp) {
      G.sprayCD = 5;
      if (G.money < 150) note('Carrosserie : $150 nécessaires');
      else if (G.stars() && G.seen) { note('Carrosserie : pas avec les flics en vue'); G.sprayCD = 2; }
      else { G.money -= 150; const c = player.car; c.hp = c.maxHp; c.burning = 0; c.col = pick(MODELS[c.model].cols.concat(['#d9473f', '#3f7fd9', '#59a84a', '#222'])); if (G.stars()) { calmCops(); toast('NOUVELLE PEINTURE', 'Étoiles effacées  -$150'); } else note('Réparée et repeinte  -$150'); sfx('cash'); }
    }
  }
  if ((G.popT -= dt) < 0) { G.popT = .3; populate(); }
  const z = districtAt(player.x, player.y); if (z !== G.zone) { G.zone = z; G.zoneT = 3; }
  G.zoneT -= dt; G.toastT -= dt;
  for (const n of G.notes) n.t -= dt; G.notes = G.notes.filter(n => n.t > 0);
  // caméra
  const t = player.car || player, sp = player.car ? carSpeed(player.car) : 0;
  const base = clamp(Math.min(W, H) / 820, .7, 1.3), tz = base * (player.car ? clamp(1 - sp / 1500, .62, 1) : 1);
  cam.z += (tz - cam.z) * Math.min(1, dt * 2);
  const lx = t.x + (player.car ? player.car.vx * .4 : 0), ly = t.y + (player.car ? player.car.vy * .4 : 0);
  cam.x += (lx - cam.x) * Math.min(1, dt * 5); cam.y += (ly - cam.y) * Math.min(1, dt * 5);
}

// ---------- démarrage et boucle ----------
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function startGame(sv) {
  if (G.started) return;
  initAudio();
  G.seed = sv ? sv.seed : Math.floor(Math.random() * 1e9);
  const orig = Math.random; Math.random = mulberry32(G.seed); // ponytail: graine globale le temps de générer la ville, même ville au rechargement
  genCity(); placePOIs(); placePickups();
  Math.random = orig;
  renderMini(); init3D();
  const home = POIS.find(p => p.type === 'home');
  player = makePed(home.x, home.y + 14, 'player');
  Object.assign(player, { col: '#ffffff', hat: null, ammo: [Infinity, 0, 30, 0, 0, 0, 0, 0], wp: 0, punch: 0 });
  if (sv) {
    Object.assign(G, { money: sv.money, done: sv.done, story: sv.story || 0, fight: sv.fight || 0, pk: sv.pk || [], style: sv.style || G.style, time: sv.time || G.time, stats: sv.stats || G.stats, apts: sv.apts || [] }); Object.assign(G.gf, sv.gf);
    player.ammo = sv.ammo.map(a => a < 0 ? Infinity : a); player.col = G.style.col; player.hat = G.style.hat;
    pickups = pickups.filter(k => k.type !== 'package' || !G.pk.includes(k.id));
  }
  cam.x = player.x; cam.y = player.y; computeFlow(player.x, player.y);
  view3.yaw = openYaw();
  for (let i = 0; i < 12; i++) populate();
  G.started = true; document.getElementById('title').hidden = true;
  toast('STICK CITY', sv ? 'Bon retour' : 'Va voir Mama Lou (L) pour commencer l\'histoire');
  save();
}
const sv0 = loadSave();
if (sv0) document.getElementById('bLoad').hidden = false;
document.getElementById('bNew').onclick = () => startGame(null);
document.getElementById('bLoad').onclick = () => startGame(sv0);

// souris : en 3D, verrouillage du pointeur pour tourner la caméra (repli : glisser avec le clic droit)
cv.addEventListener('mousemove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (R3.on && G.started && (document.pointerLockElement === cv || (R3.noLock && e.buttons & 2))) look3(e.movementX, e.movementY);
});
cv.addEventListener('mousedown', e => {
  initAudio();
  if (R3.on && G.started && !R3.noLock && document.pointerLockElement !== cv) {
    G.paused = false;
    try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { R3.noLock = true; }); } catch (_) { R3.noLock = true; }
    if (e.button === 0) return; // ce clic sert seulement à prendre la souris
  }
  if (e.button === 0) { mouse.down = true; mouse.clicked = true; }
  if (e.button === 2) view3.aim = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; if (e.button === 2) view3.aim = false; });
document.addEventListener('pointerlockerror', () => { R3.noLock = true; });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && R3.on && G.started && !G.menu && !G.map) { G.paused = true; mouse.down = false; } });
cv.addEventListener('wheel', e => { mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
cv.addEventListener('contextmenu', e => e.preventDefault());

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (G.started) {
    if (G.menu) {
      const bs = [...menuEl.querySelectorAll('button')];
      for (let i = 0; i < 9; i++) if (pressed.has('Digit' + (i + 1)) && bs[i] && !bs[i].disabled) bs[i].click();
      if (pressed.has('Escape')) closeMenu();
    } else {
      if (G.cine) { if (['Escape', 'Space', 'Enter', 'KeyE'].some(k => pressed.has(k)) || mouse.clicked) G.cine.t = Math.max(G.cine.t, CINE_END); } // passer la cinématique
      else if (pressed.has('KeyP')) G.paused = !G.paused;
      if (pressed.has('Escape') && !G.cine) G.paused = R3.on ? true : !G.paused;
      if (pressed.has('KeyV') && typeof THREE !== 'undefined') {
        R3.on = !R3.on;
        if (renderer) renderer.domElement.style.display = R3.on ? '' : 'none';
        if (!R3.on && document.pointerLockElement) document.exitPointerLock();
        if (R3.on) view3.yaw = player.car ? player.car.a : player.face;
        note(R3.on ? 'Vue à la troisième personne' : 'Vue du dessus');
      }
      if (pressed.has('KeyM')) G.map = !G.map;
      if (pressed.has('KeyN')) { muted = !muted; note(muted ? 'Son coupé' : 'Son activé'); }
    }
    if (G.cine && !G.menu) updateCine(dt);
    else if (!G.paused && !G.menu && !G.map) update(dt);
    render();
  }
  pressed.clear(); mouse.clicked = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
