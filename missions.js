// ===== Stick City — lieux, objets, missions, boutiques, sauvegarde =====
const POIS = [];
const POI_DEF = [
  ['home', 'Planque', '#ffc93c', 'P', .5, .55], ['hospital', 'Hôpital', '#ff5a6e', '+', .3, .35], ['hospital', 'Hôpital', '#ff5a6e', '+', .72, .72],
  ['police', 'Commissariat', '#4f8cff', '★', .52, .42], ['gun', 'Armurerie', '#ff8a2a', '¤', .4, .62], ['gun', 'Armurerie', '#ff8a2a', '¤', .78, .3],
  ['spray', 'Carrosserie', '#2ee6a6', '~', .25, .78], ['spray', 'Carrosserie', '#2ee6a6', '~', .66, .24], ['clothes', 'Fringues', '#ff6ad5', 'V', .44, .38],
  ['dealer', 'Concession', '#9ad0ff', 'C', .6, .6], ['boss', 'Le Parrain', '#e8364f', 'B', .28, .5], ['lou', 'Mama Lou', '#b07cff', 'L', .64, .46],
  ['turbo', 'Turbo', '#ffe14a', 'T', .55, .8], ['ring', 'Combats de rue', '#ff4d5e', 'K', .18, .62], ['pizza', 'Pizzeria', '#ff9b45', 'Z', .47, .72],
  ['gf', 'Chez Sandra', '#ff7eb6', '♥', .38, .22], ['club', 'Club Néon', '#c77dff', '♪', .15, .42],
  ['apt', 'Studio du Port', '#ffd6a5', 'A', .7, .52], ['apt', 'Loft Néon', '#ffd6a5', 'A', .22, .3], ['apt', 'Villa Azur', '#ffd6a5', 'A', .86, .86],
];
const APT_PRICE = { 'Studio du Port': 8000, 'Loft Néon': 20000, 'Villa Azur': 50000 };
function placePOIs() {
  for (const [type, name, col, ico, fx, fy] of POI_DEF) { const d = findDoor(fx * WORLD, fy * WORLD); POIS.push({ type, name, col, ico, x: d.x, y: d.y }); }
}
const nearestPOI = (type, from = player) => POIS.filter(p => p.type === type).sort((a, b) => dist(a, from) - dist(b, from))[0];

// objets à ramasser (positions issues de la graine de la ville)
function placePickups() {
  const spot = types => { for (let k = 0; k < 2000; k++) { const x = ri(0, N - 1), y = ri(0, N - 1); if (types.includes(tile(x, y))) return { x: (x + .5) * T, y: (y + .5) * T }; } return null; };
  for (let i = 0; i < 30; i++) { const s = spot([GRASS, SAND]); if (s) pickups.push({ ...s, type: 'package', id: i }); }
  for (let i = 0; i < 14; i++) { const s = spot([SIDE, GRASS]), wi = pick([1, 2, 2, 3, 3, 4, 4, 5, 6, 7]); if (s) pickups.push({ ...s, type: 'weapon', wi, val: WEAP[wi].clip, respawn: 60 }); }
  for (const h of POIS.filter(p => p.type === 'hospital')) pickups.push({ x: h.x + 30, y: h.y, type: 'health', respawn: 30 });
  for (let i = 0; i < 4; i++) { const s = spot([SIDE, GRASS]); if (s) pickups.push({ ...s, type: 'health', respawn: 45 }); }
  const pol = POIS.find(p => p.type === 'police'); pickups.push({ x: pol.x + 30, y: pol.y, type: 'armor', respawn: 60 });
  for (let i = 0; i < 3; i++) { const s = spot([SIDE, GRASS]); if (s) pickups.push({ ...s, type: 'armor', respawn: 90 }); }
  for (let i = 0; i < 5; i++) { const s = spot([SIDE, GRASS]); if (s) pickups.push({ ...s, type: 'bribe', respawn: 90 }); }
  for (let i = 0; i < 4; i++) { const s = spot([GRASS, SIDE]); if (s) pickups.push({ ...s, type: 'rampage', wi: pick([3, 4, 5, 6]), respawn: 300 }); }
}
function updatePickups(dt) {
  const me = player.car || player, R = player.car ? 34 : 20;
  for (const k of pickups) {
    if (k.hidden > 0) { k.hidden -= dt; continue; }
    if (k.t !== undefined && (k.t -= dt) < 0) { k.gone = true; continue; }
    if (player.dead || Math.abs(k.x - me.x) > R || Math.abs(k.y - me.y) > R) continue;
    let ok = true;
    if (k.type === 'cash') { G.money += k.val; sfx('cash'); }
    else if (k.type === 'health') { if (player.hp >= 100) ok = false; else { player.hp = Math.min(100, player.hp + 50); sfx('pick'); } }
    else if (k.type === 'armor') { if (player.armor >= 100) ok = false; else { player.armor = 100; sfx('pick'); } }
    else if (k.type === 'weapon') { player.ammo[k.wi] = WEAP[k.wi].melee ? 1 : player.ammo[k.wi] + k.val; if (player.wp === 0) player.wp = k.wi; sfx('pick'); note('+ ' + WEAP[k.wi].name); }
    else if (k.type === 'bribe') { const s = G.stars(); if (!s) ok = false; else { G.heat = HEAT[s - 1]; if (s === 1) calmCops(); sfx('pick'); note('Pot-de-vin : -1 étoile'); } }
    else if (k.type === 'package') { G.pk.push(k.id); G.money += 250; sfx('win'); toast('PAQUET CACHÉ', `${G.pk.length}/30  +$250`); if (G.pk.length === 30) { G.money += 25000; toast('TOUS LES PAQUETS !', '+$25 000'); } save(); }
    else if (k.type === 'rampage') { if (!freeMission()) ok = false; else startMission(mRampage(k.wi)); }
    if (!ok) continue;
    if (k.respawn) k.hidden = k.respawn; else k.gone = true;
  }
  pickups = pickups.filter(k => !k.gone);
}

// ---------- missions ----------
const near = (pt, r = 50) => pt && dist(player.car || player, pt) < r;
function startMission(m) { G.mission = m; m.start && m.start(); toast(m.title, m.obj); sfx('pick'); }
function endMission(win, msg) {
  const m = G.mission; if (!m) return;
  G.mission = null; m.cleanup && m.cleanup();
  if (!win && m.event) { if (msg) note(msg); return; }
  if (win) {
    G.money += m.reward; if (m.contact) { G.done++; G.stats.missions++; }
    if (m.story) storyDone(m.story);
    toast(m.job ? m.title : m.event ? 'BONNE ACTION' : 'MISSION RÉUSSIE', '+' + fmt(m.reward)); sfx('win'); save();
    if (m.next) { const n = m.next(); if (n) setTimeout(() => !G.mission && startMission(n), 1200); }
  } else { toast(m.job ? 'SERVICE TERMINÉ' : 'MISSION ÉCHOUÉE', msg || ''); sfx('fail'); }
}
function updateMission(dt) {
  const m = G.mission;
  if (!m) { if ((G.evT -= dt) < 0) { G.evT = rand(70, 140); if (!G.stars() && !player.car && !G.dead) { const e = mThief(); if (e) startMission(e); } } return; }
  if (m.time != null) { m.time -= dt; if (m.time <= 0) return endMission(false, 'Temps écoulé'); }
  const r = m.update(dt);
  if (r === 'win') endMission(true); else if (r) endMission(false, r);
}
const zone = p => districtAt(p.x, p.y);
const doorAround = (x, y, dmin, dmax) => { const s = randomSpot(x, y, dmin, dmax); return findDoor(s.x, s.y); };
function waiter(s, extra) { const p = makePed(s.x, s.y, 'civ'); Object.assign(p, { persist: true, state: 'wait' }, extra); peds.push(p); return p; }
function mDelivery() {
  const a = doorAround(player.x, player.y, 300, 1200), b = doorAround(a.x, a.y, 1800, 3500), giver = waiter(a), client = waiter(b); let st = 0, warned = 0;
  return {
    title: 'Livraison', brief: `Mon neveu t'attend devant un immeuble de ${zone(a)} avec un colis. Le client est à ${zone(b)}. Il n'ouvre pas si tu traînes des flics.`, obj: 'Récupère le colis auprès du contact',
    reward: Math.round(dist(a, b) / 4) + 300, time: 60 + dist(a, b) / 200 + dist(player, a) / 180, markers: () => [st ? client : giver],
    update() {
      if ((!st && giver.dead) || client.dead) return 'Le contact est mort';
      if (!st && near(giver, 45)) { st = 1; this.obj = `Livre le colis au client (${zone(b)})`; sfx('pick'); note('Colis récupéré'); giver.persist = false; giver.state = 'wander'; wanderTarget(giver); }
      else if (st && near(client, 45)) { if (!G.stars()) return 'win'; if (!warned) { warned = 1; note('Le client ne veut pas voir de flics : sème-les'); } }
      else warned = 0;
    },
    cleanup() { for (const p of [giver, client]) if (p.persist) { p.persist = false; p.state = 'wander'; wanderTarget(p); } },
  };
}
// braquage de supérette : se sert du braquage à main armée (viser sans tirer)
function mStore() {
  const d = doorAround(player.x, player.y, 900, 2200), clerk = waiter(d, { clerk: true, tough: false, col: '#e8e8e8', hat: 'cap' }); let st = 0;
  return {
    title: 'Braquage de supérette', brief: `La supérette de ${zone(d)} garde la recette de la semaine. Menace le caissier sans tirer, prends la caisse puis sème la police.`, obj: 'Braque le caissier : vise-le sans tirer',
    reward: 1500, time: 240, markers: () => [st ? null : clerk],
    update() {
      if (!st) {
        if (clerk.dead) return 'Le caissier est mort, la caisse reste fermée';
        if (clerk.robbed) { st = 1; this.reward = Math.round(this.reward * rand(.8, 1.3)); G.heat = Math.max(G.heat, HEAT[2]); alertCops(); sfx('siren'); this.obj = `Sème la police avec ${fmt(this.reward)}`; note('Alarme silencieuse : la police arrive'); }
        return;
      }
      if (!G.stars()) return 'win';
    },
    cleanup() { clerk.persist = clerk.clerk = false; },
  };
}
function mHit() {
  const s = randomSpot(player.x, player.y, 1200, 2600), tgt = makePed(s.x, s.y, 'target'), gs = [];
  tgt.persist = true; tgt.speed = 40; peds.push(tgt);
  for (let i = 0; i < 3; i++) { const g = makePed(s.x + rand(-30, 30), s.y + rand(-30, 30), 'guard'); g.persist = true; peds.push(g); gs.push(g); }
  let alerted = false;
  return {
    title: 'Contrat', brief: `Un type en haut-de-forme me doit de l'argent. Il traîne à ${zone(s)} avec trois gardes du corps armés.`, obj: 'Élimine la cible au haut-de-forme', reward: 1800, time: 240, markers: () => [tgt],
    update() {
      if (tgt.dead) return 'win';
      if (!alerted && dist(player, tgt) < 260) { alerted = true; gs.forEach(g => { if (!g.dead) { g.state = 'attack'; g.target = player; } }); tgt.state = 'flee'; tgt.fleeT = 90; }
      if (alerted && tgt.state === 'flee') { tgt.fx = player.x; tgt.fy = player.y; }
      if (!alerted) gs.forEach(g => { if (!g.dead && g.state === 'wander') { g.tx = tgt.x + rand(-30, 30); g.ty = tgt.y + rand(-30, 30); } });
    },
    cleanup() { [tgt, ...gs].forEach(p => p.persist = false); },
  };
}
function mTheft() {
  const c = spawnCarOnRoad('sport', 1200, 2600); if (!c) return mDelivery();
  Object.assign(c, { col: '#d4af37', persist: true, ai: null }); c.vx = c.vy = 0;
  const drop = POIS.filter(p => p.type === 'spray').sort((a, b) => dist(b, c) - dist(a, c))[0]; let st = 0, warned = 0;
  return {
    title: 'Vol sur commande', brief: `Un client veut le bolide doré garé à ${zone(c)}. Amène-le à la carrosserie de ${zone(drop)}. L'alarme préviendra la police et le receleur n'ouvre pas avec les flics aux trousses.`, obj: 'Vole le bolide doré', reward: 2200, time: 300, markers: () => [st ? drop : c],
    update() {
      if (c.dead) return 'Le bolide est détruit';
      if (!st && player.car === c) { st = 1; this.obj = 'Livre-le au point jaune sans trop l\'abîmer'; G.heat = Math.max(G.heat, HEAT[2]); alertCops(); note('ALARME ! La police arrive'); }
      if (st && player.car === c && dist(c, drop) < 70) {
        if (!G.stars()) { this.reward = Math.round(this.reward * Math.max(.3, c.hp / c.maxHp)); return 'win'; }
        if (!warned) { warned = 1; note('Le receleur attend que tu sèmes la police'); }
      } else warned = 0;
    },
    cleanup() { c.persist = false; if (dist(c, drop) < 90) { if (player.car === c) exitCar(); cars.splice(cars.indexOf(c), 1); } },
  };
}
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
function mRace() {
  let i = 0, j = 0, bd = 1e9;
  RX.forEach((cx, a) => RY.forEach((ry, b) => { const d = Math.hypot((cx + 1) * T - player.x, (ry + 1) * T - player.y); if (d < bd) { bd = d; i = a; j = b; } }));
  const cps = []; let pd = -1, len = 0, prev = { x: player.x, y: player.y };
  for (let k = 0; k < 7; k++) {
    const dirs = [0, 1, 2, 3].filter(d => d !== (pd + 2) % 4 && RX[i + DX[d]] !== undefined && RY[j + DY[d]] !== undefined);
    const d = pick(dirs), n = ri(1, 3);
    for (let s = 0; s < n && RX[i + DX[d]] !== undefined && RY[j + DY[d]] !== undefined; s++) { i += DX[d]; j += DY[d]; }
    pd = d; const cp = { x: (RX[i] + 1) * T, y: (RY[j] + 1) * T }; len += dist(prev, cp); prev = cp; cps.push(cp);
  }
  let k = 0, started = false;
  return {
    title: 'Course', brief: 'Contre-la-montre à travers la ville. Prends la voiture la plus rapide possible.', obj: 'Monte dans un véhicule', reward: 900 + Math.round(len / 10), time: null, markers: () => [cps[k]],
    update() {
      if (!started) { if (player.car) { started = true; this.time = len / 300 + 12; this.obj = `Checkpoint 1/${cps.length}`; } return; }
      if (!player.car) return 'Tu as quitté le véhicule';
      if (dist(player.car, cps[k]) < 90) { k++; sfx('pick'); this.time += 2; if (k >= cps.length) return 'win'; this.obj = `Checkpoint ${k + 1}/${cps.length}`; }
    },
  };
}
function mRampage(wi) {
  let n = 0;
  return {
    title: 'Saccage', obj: 'Élimine 25 personnes (0/25)', reward: 3000, time: 90, markers: () => [],
    start() { player.ammo[wi] = Math.max(player.ammo[wi], 400); player.wp = wi; },
    onKill() { n++; this.obj = `Élimine 25 personnes (${n}/25)`; },
    update() { if (n >= 25) return 'win'; },
  };
}
function mFare(kind, chain = 0) {
  const car = player.car, amb = kind === 'amb', s = randomSpot(player.x, player.y, 350, 1000), pas = makePed(s.x, s.y, 'civ');
  Object.assign(pas, { persist: true, state: 'wait', injured: amb }); peds.push(pas);
  let st = 0, dest = null;
  return {
    job: true, title: amb ? 'Ambulance' : 'Taxi', obj: amb ? 'Va chercher le blessé' : 'Va chercher le client', reward: 0, time: 25 + dist(player, s) / 150, markers: () => [st ? dest : pas],
    update() {
      if (player.car !== car) return 'Tu as quitté le véhicule';
      if (pas.dead) return amb ? 'Le blessé est mort' : 'Client mort...';
      if (!st && dist(car, pas) < 70 && carSpeed(car) < 70) {
        st = 1; peds.splice(peds.indexOf(pas), 1);
        dest = amb ? nearestPOI('hospital', car) : randomSpot(car.x, car.y, 900, 2400);
        this.obj = amb ? "Emmène-le à l'hôpital" : 'Dépose le client'; this.time += dist(car, dest) / (amb ? 230 : 200) + 10;
        this.reward = Math.round((amb ? 150 : 60) + dist(car, dest) / (amb ? 8 : 12) + chain * 25); sfx('pick');
      } else if (st && dist(car, dest) < 70 && carSpeed(car) < 90) return 'win';
    },
    next: () => player.car === car && mFare(kind, chain + 1), cleanup() { pas.persist = false; },
  };
}
function mVigilante(chain = 0) {
  const c = spawnCarOnRoad(pick(['sedan', 'sport', 'compact']), 900, 1600); if (!c) return null;
  const crim = makePed(c.x, c.y, pick(['g1', 'g2'])); crim.wp = 2; crim.car = c;
  Object.assign(c, { driver: crim, ai: 'traffic', persist: true });
  return {
    job: true, title: 'Justicier', obj: 'Neutralise le suspect', reward: 300 + chain * 150, time: 150, markers: () => [crim.car ? c : crim],
    update() {
      if (crim.dead) return 'win';
      if (c.driver === crim && c.ai === 'traffic' && dist(c, player.car || player) < 450) { c.ai = 'flee'; c.fleeT = 999; }
      if (!crim.car && crim.state !== 'attack') { crim.state = 'attack'; crim.target = player; }
    },
    next: () => mVigilante(chain + 1), cleanup() { c.persist = false; },
  };
}
// ---------- missions de l'histoire ----------
function mArmored() {
  const c = spawnCarOnRoad('swat', 900, 1800); if (!c) return mStore();
  const d = makePed(c.x, c.y, 'guard'); d.car = c;
  Object.assign(c, { driver: d, crew: 2, ai: 'traffic', persist: true, col: '#5b6b4a', cruise: 150 });
  let st = 0; const bags = [];
  return {
    title: 'Le fourgon', brief: `Le fourgon blindé passe par ${zone(c)}. Tire dessus ou percute-le jusqu'à ce qu'il s'arrête, ramasse les sacs et sème la police.`, obj: 'Arrête le fourgon blindé', reward: 1500, time: 300,
    markers: () => st ? bags.filter(b => pickups.includes(b)) : [c],
    update() {
      if (!st) {
        if (c.dead || c.burning) return "Le fourgon a brûlé avec l'argent";
        if (c.hp > c.maxHp * .6 && c.driver) return;
        st = 1; c.ai = null; c.vx *= .3; c.vy *= .3;
        const g = ejectDriver(c, false); if (g) { g.state = 'attack'; g.target = player; }
        for (let i = 0; i < c.crew; i++) { const e = makePed(c.x + rand(-16, 16), c.y + rand(-16, 16), 'guard'); e.state = 'attack'; e.target = player; peds.push(e); }
        c.crew = 0;
        for (let i = 0; i < 3; i++) { const b = { x: c.x + rand(-34, 34), y: c.y + rand(-34, 34), type: 'cash', val: ri(600, 900) }; pickups.push(b); bags.push(b); }
        G.heat = Math.max(G.heat, HEAT[3]); alertCops(); this.obj = "Ramasse les 3 sacs d'argent"; note('Le fourgon est immobilisé !');
        return;
      }
      if (bags.some(b => pickups.includes(b))) return;
      this.obj = 'Sème la police';
      if (!G.stars()) return 'win';
    },
    cleanup() { c.persist = false; },
  };
}
function mAmbush() {
  const home = nearestPOI('home'), men = []; let wave = 0, t = 0;
  const send = (n, dmin, dmax) => { for (let i = 0; i < n; i++) { const s = randomSpot(player.x, player.y, dmin, dmax, [SIDE, GRASS]); if (!s) continue; const g = makePed(s.x, s.y, 'guard'); Object.assign(g, { persist: true, state: 'attack', target: player, wp: pick([2, 2, 3]) }); peds.push(g); men.push(g); } };
  return {
    title: 'Trahison', brief: `Ils arrivent ! Fonce à ta planque de ${zone(home)} et barricade-toi. Ne t'arrête pas.`, obj: 'Rejoins ta planque vivant', reward: 2500, time: null, markers: () => [home],
    start() { send(4, 220, 420); note('Les hommes du Parrain arrivent !'); },
    update(dt) { if ((t += dt) > 12 && wave < 4) { t = 0; wave++; send(2, 350, 600); } if (near(home, 60)) return 'win'; },
    cleanup() { men.forEach(g => g.persist = false); },
  };
}
function mFinale() {
  const v = nearestPOI('boss'), don = makePed(v.x, v.y - 10, 'target'), gs = [];
  Object.assign(don, { persist: true, col: '#e8364f', hat: 'top', hp: 260, maxHp: 260, wp: 4, speed: 40 }); peds.push(don);
  for (let i = 0; i < 8; i++) { const s = randomSpot(v.x, v.y, 30, 220, [SIDE, GRASS]) || v; const g = makePed(s.x, s.y, 'guard'); Object.assign(g, { persist: true, wp: pick([3, 3, 5]) }); peds.push(g); gs.push(g); }
  let alerted = false;
  return {
    title: 'La chute du Parrain', brief: `La villa du Parrain, à ${zone(v)}. Huit gardes et lui au milieu. Prends un gilet et des munitions avant d'y aller.`, obj: 'Élimine Le Parrain', reward: 10000, time: null, markers: () => [don],
    update() {
      if (don.dead) return 'win';
      if (!alerted && dist(player, don) < 380) { alerted = true; [don, ...gs].forEach(g => { if (!g.dead) { g.state = 'attack'; g.target = player; } }); note('Le Parrain : « Tuez-le ! »'); }
      if (!alerted) gs.forEach(g => { if (!g.dead && g.state === 'wander') { g.tx = v.x + rand(-120, 120); g.ty = v.y + rand(-120, 120); } });
    },
    cleanup() { [don, ...gs].forEach(p => p.persist = false); },
  };
}

// ---------- missions annexes ----------
function mFight(lvl, prize) {
  const r = nearestPOI('ring'), hp = 90 + lvl * 35, foe = makePed(r.x + 30, r.y, 'fighter');
  Object.assign(foe, { persist: true, noCrime: true, wp: 0, hp, maxHp: hp, col: pick(CIV_COLS), state: 'attack', target: player, speed: 70 }); peds.push(foe);
  return {
    title: 'Combat de rue', obj: `Mets-le K.O. à mains nues (niveau ${lvl + 1})`, reward: prize, time: 120, markers: () => [foe],
    start() { player.wp = 0; },
    update() {
      player.wp = 0;
      if (foe.dead || foe.hp < 20) { foe.stun = 4; foe.state = 'wander'; foe.target = null; G.fight = lvl + 1; note('K.O. !'); return 'win'; }
      if (player.hp < 20) { foe.state = 'wander'; foe.target = null; return 'Tu es K.O.'; }
    },
    cleanup() { foe.persist = false; },
  };
}
function fightMenu() {
  const lvl = G.fight || 0, bet = 100 + lvl * 100, prize = bet * 3;
  openMenu('Combats de rue', `Mains nues, pas d'armes. Adversaire de niveau ${lvl + 1}. Mise ${fmt(bet)}, tu gagnes ${fmt(prize)}.`, [
    { label: 'Combattre', right: fmt(bet), disabled: G.money < bet || busy(), fn: () => { freeMission(); G.money -= bet; startMission(mFight(lvl, prize)); } },
  ]);
}
function mPizza() {
  const pz = nearestPOI('pizza'), clients = []; let prev = pz, k = 0, t = 0;
  for (let i = 0; i < 3; i++) { const d = doorAround(prev.x, prev.y, 400, 1000); clients.push(waiter(d)); prev = d; }
  return {
    job: true, title: 'Livreur de pizzas', obj: 'Livre la pizza 1/3', reward: 0, time: 40 + dist(pz, clients[0]) / 140, markers: () => [clients[k]],
    update(dt) {
      t += dt; const c = clients[k];
      if (c.dead) return 'Client mort, tournée annulée';
      if (!near(c, 45)) return;
      const tip = Math.max(0, Math.round(45 - t)), pay = 50 + tip; this.reward += pay; note(`Pizza livrée : +${fmt(pay)}${tip ? ' (pourboire)' : ''}`); sfx('cash');
      c.persist = false; c.state = 'wander'; wanderTarget(c); k++; t = 0;
      if (k >= 3) return 'win';
      this.obj = `Livre la pizza ${k + 1}/3`; this.time += 20 + dist(c, clients[k]) / 140;
    },
    cleanup() { clients.forEach(c => { if (c.persist) { c.persist = false; c.state = 'wander'; wanderTarget(c); } }); },
  };
}
function pizzaMenu() {
  openMenu('Pizzeria', 'Trois pizzas à livrer pendant qu\'elles sont chaudes. Plus tu vas vite, plus le pourboire est gros.', [
    { label: 'Prendre la tournée', right: 'Annexe', disabled: busy(), fn: () => { freeMission(); startMission(mPizza()); } },
    gfWith() && { label: 'Dîner en tête-à-tête avec ' + GF, right: fmt(80), disabled: G.money < 80 || gf.dinner, fn: buy(80, () => { gf.dinner = 1; G.time = (G.time + 90) % 1440; player.hp = 100; love(10, 'Dîner aux chandelles'); }, closeMenu) },
  ].filter(Boolean));
}
// événement de rue spontané : un voleur à l'arraché
function mThief() {
  const s = randomSpot(player.x, player.y, 220, 420); if (!s) return null;
  const victim = waiter(s, { col: '#ff9bd0' }), thief = makePed(s.x + 14, s.y, 'civ');
  Object.assign(thief, { persist: true, noCrime: true, col: '#333333', hat: 'band', state: 'flee', fleeT: 999 }); peds.push(thief);
  let bag = null;
  return {
    event: true, title: 'Au voleur !', obj: 'Rattrape le voleur au bandana (sprinte !)', reward: 200, time: 60,
    markers: () => [bag ? (pickups.includes(bag) ? bag : victim) : thief],
    update() {
      if (victim.dead) return 'La victime est morte';
      if (!bag) {
        thief.state = 'flee'; thief.fleeT = 999; thief.fx = player.x; thief.fy = player.y;
        if (thief.dead || thief.hp < thief.maxHp * .9) { bag = { x: thief.x, y: thief.y, type: 'bag' }; pickups.push(bag); this.obj = 'Ramasse le sac'; note('Il lâche le sac !'); thief.persist = false; thief.fleeT = 8; }
        return;
      }
      if (pickups.includes(bag)) return;
      this.obj = 'Rends le sac à la victime';
      if (near(victim, 45)) return 'win';
    },
    cleanup() { victim.persist = thief.persist = false; victim.state = 'wander'; wanderTarget(victim); if (thief.state === 'flee') thief.fleeT = 5; },
  };
}
// un événement de rue en cours s'efface devant une vraie mission
const busy = () => !!(G.mission && !G.mission.event);
function freeMission() { if (G.mission && G.mission.event) endMission(false, ''); return !G.mission; }

// ---------- trame de l'histoire ----------
const STORY = [
  { who: 'lou', title: 'Premiers pas', make: mDelivery, say: "Mama Lou : Alors c'est toi, le petit nouveau ? Ici, personne ne fait de cadeau. Mon neveu a un colis pour un client : fais ça proprement et on reparlera.", end: 'Mama Lou : Pas mal. Repasse me voir, j\'ai plus gros.' },
  { who: 'lou', title: 'La recette', make: mStore, say: "Mama Lou : La supérette du quartier paie le Parrain pour sa « protection ». Moi je dis que cet argent serait mieux chez nous.", end: 'Mama Lou : Le Parrain a entendu parler de toi. Il veut te voir.' },
  { who: 'boss', title: 'Test de confiance', make: mTheft, say: 'Le Parrain : Lou dit que tu es doué. Prouve-le. Un bolide doré, une carrosserie, pas de flics. Simple.', end: "Le Parrain : Propre. J'aime ça." },
  { who: 'boss', title: 'Une vieille dette', make: mHit, say: 'Le Parrain : Un homme en haut-de-forme a cru pouvoir me voler. Personne ne vole le Parrain.', end: 'Le Parrain : Pour le grand coup, il me faut un chauffeur. Va voir Turbo.' },
  { who: 'turbo', title: 'Le pilote', make: mRace, say: "Turbo : Le Parrain veut que je roule avec toi ? D'abord montre-moi que tu sais tenir un volant.", end: "Turbo : OK, t'as du pied. Le Parrain t'attend." },
  { who: 'boss', title: 'Le fourgon', make: mArmored, say: 'Le Parrain : Un fourgon blindé traverse la ville avec la paie du port. Arrête-le, prends les sacs, sème les flics.', end: 'Le Parrain : Bien joué… Lou veut te parler. Elle avait l\'air inquiète.' },
  { who: 'lou', title: 'Trahison', make: mAmbush, say: "Mama Lou : Le Parrain garde tout l'argent du fourgon et il a mis un contrat sur ta tête ! Ses hommes arrivent ici !", end: 'Mama Lou : Tu es vivant… Il est temps d\'en finir avec lui.' },
  { who: 'lou', title: 'La chute du Parrain', make: mFinale, say: 'Mama Lou : Le Parrain se terre dans sa villa avec ses gardes. Entre, règle ça, et la ville est à nous.', end: '' },
];
const storyStep = () => STORY[G.story];
function storyDone(st) {
  G.story++; const nx = storyStep();
  setTimeout(() => { if (st.end) note(st.end); if (nx) note('★ Histoire : va voir ' + CONTACTS[nx.who].name); else toast('FIN', "Stick City est à toi. Merci d'avoir joué !"); }, 3200);
}

function vehicleJob(c) {
  if (G.mission && G.mission.job) return endMission(false, '');
  if (!freeMission()) return note('Mission en cours');
  const m = c.model === 'taxi' ? mFare('taxi') : c.model === 'ambulance' ? mFare('amb') : c.model === 'police' ? mVigilante() : null;
  if (m) startMission(m); else note('[T] marche en taxi, ambulance ou voiture de police');
}

// ---------- menus ----------
const menuEl = document.getElementById('menu');
function openMenu(title, text, items) {
  G.menu = true; menuEl.hidden = false; if (document.pointerLockElement) document.exitPointerLock(); menuEl.innerHTML = `<h2>${title}</h2><p>${text}</p>`;
  [...items, { label: 'Fermer' }].forEach((it, i) => {
    const b = document.createElement('button');
    b.innerHTML = `<span><span class="k">${i + 1}</span>  ${it.label}</span><span>${it.right || ''}</span>`;
    b.disabled = !!it.disabled;
    b.onclick = () => { initAudio(); if (!(it.fn && it.fn())) closeMenu(); };
    menuEl.append(b);
  });
}
function closeMenu() { G.menu = false; menuEl.hidden = true; keys.clear(); if (G.pending && G.pending !== G.mission) G.pending.cleanup && G.pending.cleanup(); G.pending = null; }
function buy(price, fn, reopen) { return () => { if (G.money < price) return true; G.money -= price; fn(); sfx('cash'); reopen(); return true; }; }
function gunShop() {
  const items = WEAP.map((w, i) => ({ w, i })).filter(o => o.w.price).map(({ w, i }) => {
    const own = player.ammo[i] > 0, price = w.melee || !own ? w.price : Math.round(w.price / 4);
    return { label: own && !w.melee ? `${w.name} (+${w.clip} munitions)` : w.name, right: w.melee && own ? 'possédé' : fmt(price), disabled: (w.melee && own) || G.money < price, fn: buy(price, () => { player.ammo[i] = w.melee ? 1 : player.ammo[i] + w.clip; player.wp = i; }, gunShop) };
  });
  items.push({ label: 'Gilet pare-balles', right: fmt(500), disabled: G.money < 500 || player.armor >= 100, fn: buy(500, () => player.armor = 100, gunShop) });
  openMenu('Armurerie', 'Argent : ' + fmt(G.money), items);
}
const HATS = [[null, 'Aucun', 0], ['cap', 'Casquette', 80], ['cowboy', 'Chapeau de cowboy', 150], ['top', 'Haut-de-forme', 300], ['band', 'Bandana', 60], ['crown', 'Couronne', 5000]];
const COLS = ['#ffffff', '#ffc93c', '#ff5a6e', '#4fd1ff', '#7dff6a', '#ff8a2a', '#c77dff', '#222222'];
function clothes() {
  openMenu('Fringues', 'Change de style. Argent : ' + fmt(G.money), [
    { label: 'Couleur suivante', right: fmt(50), disabled: G.money < 50, fn: buy(50, () => { G.style.col = COLS[(COLS.indexOf(G.style.col) + 1) % COLS.length]; player.col = G.style.col; }, clothes) },
    ...HATS.map(([h, n, p]) => ({ label: n, right: G.style.hat === h ? 'porté' : fmt(p), disabled: G.style.hat === h || G.money < p, fn: buy(p, () => { G.style.hat = h; player.hat = h; }, clothes) })),
  ]);
}
const PRICES = { compact: 2500, sedan: 4000, van: 4500, truck: 7000, sport: 15000, swat: 40000 };
function dealer() {
  openMenu('Concession', 'Ta voiture sera livrée sur la route la plus proche. Argent : ' + fmt(G.money), Object.entries(PRICES).map(([m, p]) => ({
    label: MODELS[m].name, right: fmt(p), disabled: G.money < p,
    fn: buy(p, () => { const c = spawnCarOnRoad(m, 60, 300) || spawnCarOnRoad(m, 300, 700); if (c) { c.owned = true; c.ai = null; G.money -= 0; note('Ta ' + MODELS[m].name + ' t\'attend dehors'); G.gps = c; } }, dealer),
  })));
}
function interact() {
  const p = POIS.find(q => dist(q, player) < 44); if (!p) return;
  if (p.type === 'gun') gunShop();
  else if (p.type === 'clothes') clothes();
  else if (p.type === 'dealer') dealer();
  else if (p.type === 'hospital') openMenu('Hôpital', 'Santé : ' + Math.ceil(player.hp), [{ label: 'Se faire soigner', right: fmt(100), disabled: player.hp >= 100 || G.money < 100, fn: buy(100, () => player.hp = 100, () => closeMenu()) }]);
  else if (p.type === 'home') openMenu('Planque', 'Ta planque. On y respire.', [
    { label: 'Sauvegarder', fn: () => { save(); note('Partie sauvegardée'); } },
    { label: "Dormir jusqu'à 8 h (soins + sauvegarde)", fn: () => { G.time = 8 * 60; player.hp = 100; save(); note('Bien dormi'); } },
  ]);
  else if (p.type === 'police') openMenu('Commissariat', G.stars() ? 'Tu veux te rendre ? Amende : ' + fmt(G.stars() * 400) : 'Rien à signaler.', G.stars() ? [{ label: 'Payer l\'amende et effacer les étoiles', right: fmt(G.stars() * 400), disabled: G.money < G.stars() * 400, fn: () => { G.money -= G.stars() * 400; calmCops(); } }] : []);
  else if (p.type === 'ring') fightMenu();
  else if (p.type === 'pizza') pizzaMenu();
  else if (p.type === 'gf') gfMenu();
  else if (p.type === 'apt') aptMenu(p);
  else if (p.type === 'club') clubMenu();
  else if (CONTACTS[p.type]) brief(p.type);
}
const CONTACTS = {
  boss: { name: 'Le Parrain', pool: [mHit, mTheft], idle: 'Le Parrain : Les affaires ne dorment jamais.' },
  lou: { name: 'Mama Lou', pool: [mDelivery, mStore], idle: "Mama Lou : Tu cherches du travail ? J'en ai toujours." },
  turbo: { name: 'Turbo', pool: [mRace], idle: 'Turbo : Envie de te dégourdir les roues ?' },
};
function brief(key) {
  const c = CONTACTS[key], st = storyStep();
  if (!freeMission()) return openMenu(c.name, "Finis d'abord ce que tu as commencé.", []);
  if (key === 'boss' && G.story >= 6 && st) return openMenu('Villa du Parrain', 'Les gardes du Parrain te barrent la route. Mama Lou a un plan.', []);
  const mine = st && st.who === key, items = [];
  if (mine) items.push({ label: '★ ' + st.title, right: 'Histoire', fn: () => { offer(c.name, st.make(), st); return true; } });
  items.push({ label: 'Un petit boulot', right: 'Annexe', fn: () => { offer(c.name, pick(c.pool)()); return true; } });
  openMenu(c.name, mine ? st.say : key === 'boss' && !st ? 'La villa est à toi maintenant. Les affaires continuent.' : c.idle, items);
}
function offer(name, m, st) {
  m.contact = true;
  if (st) { m.story = st; m.title = st.title; m.reward = Math.round(m.reward * 1.5); }
  else m.reward = Math.round(m.reward * (1 + G.done * .08));
  openMenu(name + ' — ' + m.title, m.brief, [{ label: 'Accepter', right: fmt(m.reward), fn: () => { startMission(m); } }]);
  G.pending = m;
}

// ---------- sauvegarde (localStorage, peut être absent) ----------
const SAVE_KEY = 'stickcity-v1';
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ seed: G.seed, money: G.money, ammo: player.ammo.map(a => a === Infinity ? -1 : a), done: G.done, story: G.story, fight: G.fight, pk: G.pk, style: G.style, time: G.time, stats: G.stats, apts: G.apts, gf: { met: G.gf.met, love: G.gf.love } })); } catch (e) { }
}
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
// ponytail: autosave toutes les 60 s et à la fermeture ; plus fin (sauver à chaque événement) si besoin
setInterval(() => { if (G.started) save(); }, 60000);
addEventListener('pagehide', () => { if (G.started) save(); });

// ---------- Sandra, la copine : rendez-vous, cadeaux, bisous, nuits chez elle ----------
// G.gf = { met, love 0-100, miss (minutes sans la voir) } ; pendant un rendez-vous, `gf` est son piéton qui te suit (et monte en voiture)
const GF = 'Sandra';
let gf = null;
const gfWith = () => gf && !gf.dead && dist(gf, player) < 120;
function love(d, why) { G.gf.love = clamp(G.gf.love + d, 0, 100); note(`♥ ${why}  (${d > 0 ? '+' : ''}${d})`); }
function startDate() {
  const h = nearestPOI('gf');
  gf = makePed(h.x, h.y + 12, 'civ');
  Object.assign(gf, { gf: true, persist: true, tough: false, col: '#ff7eb6', state: 'follow' });
  peds.push(gf); note(GF + ' te prend la main. [B] pour l\'embrasser'); G.gf.miss = 0;
}
function gfEndDate(keep) { // keep : elle reste dans la rue (blessée, en fuite), sinon elle rentre chez elle
  if (!gf) return;
  if (keep) gf.persist = false; else peds = peds.filter(p => p !== gf);
  gf.gf = false; gf.car = null; gf = null;
}
function gfWalkHome() { // plus la sortie a duré, plus elle est contente ; un aller-retour express ne rapporte rien
  const d = gf.dateT || 0, n = d < 40 ? 0 : clamp(Math.round(d / 30), 3, 10);
  if (n) { love(n, 'Tu as raccompagné ' + GF); toast('BELLE SOIRÉE', '♥ +' + n); G.heart = { x: gf.x, y: gf.y, t: 2 }; sfx('pick'); }
  else note(GF + ' : Déjà ? On vient à peine de sortir…');
  gfEndDate();
}
function gfMenu() {
  const g = G.gf, h = Math.floor(G.time / 60), night = h >= 20 || h < 6;
  if (!g.met) return openMenu(GF, GF + " : C'est toi, le nouveau dont tout le quartier parle ? Tu n'as pas l'air si terrible… Tu m'invites à sortir ?", [
    { label: 'Lui proposer un rendez-vous', fn: () => { g.met = true; g.love = 15; startDate(); } }]);
  const say = GF + (g.love < 30 ? ' : Alors, tu m\'emmènes où ce soir ?' : g.love < 60 ? ' : Je pensais justement à toi…' : ' : Te voilà enfin, mon cœur.');
  openMenu(`${GF}  ♥ ${Math.round(g.love)} %`, say, [
    gf ? { label: 'La raccompagner', fn: gfWalkHome } : { label: 'Sortir avec elle', fn: () => startDate() },
    { label: 'Lui offrir des fleurs', right: fmt(100), disabled: G.money < 100 || g.giftT > 0, fn: buy(100, () => { g.giftT = 240; love(6, 'Elle adore les fleurs'); }, gfMenu) },
    { label: 'Lui offrir un bijou', right: fmt(1500), disabled: G.money < 1500 || g.giftT > 0, fn: buy(1500, () => { g.giftT = 240; love(15, 'Elle ne le quitte plus'); }, gfMenu) },
    { label: 'Passer la nuit chez elle', right: g.love < 50 ? '♥ 50 %' : night ? '' : 'le soir', disabled: g.love < 50 || !night, fn: nightCine },
    g.love >= 30 && { label: 'Sauvegarder (elle t\'a donné une clé)', fn: () => { save(); note('Partie sauvegardée'); } },
  ].filter(Boolean));
}
function clubMenu() {
  if (!gfWith()) return openMenu('Club Néon', 'Le videur : Ce soir, c\'est soirée couples. Reviens accompagné.', []);
  openMenu('Club Néon', 'Lumières, basses, et ' + GF + ' qui t\'entraîne sur la piste.', [
    { label: 'Danser avec ' + GF, right: fmt(40), disabled: G.money < 40 || gf.dance, fn: buy(40, () => { gf.dance = 1; G.time = (G.time + 120) % 1440; love(10, 'Vous avez dansé jusqu\'à la fermeture'); }, closeMenu) },
  ]);
}
function gfKiss() {
  if (!gf || gf.car || player.car || dist(gf, player) > 30 || G.gf.kissT > 0) return;
  G.gf.kissT = 10; gf.kiss = 1.6; player.face = Math.atan2(gf.y - player.y, gf.x - player.x); gf.face = player.face + Math.PI;
  G.heart = { x: (gf.x + player.x) / 2, y: (gf.y + player.y) / 2, t: 2 }; // cœur au-dessus du couple (vue 3D)
  if ((gf.kisses = (gf.kisses || 0) + 1) <= 3) love(2, GF + ' t\'embrasse'); else note(GF + ' t\'embrasse');
  sfx('pick');
}
function gfHurt(by, killed) { // appelé par G.onHurt
  if (by === player) { love(killed ? -60 : -30, killed ? 'Tu as tué ' + GF + '…' : GF + ' : Ne me touche plus jamais !'); gfEndDate(true); }
  else if (killed) { love(-15, GF + ' a été blessée, elle passe la nuit à l\'hôpital'); gfEndDate(true); }
}
function updateGf(dt) {
  const g = G.gf; if (!g.met) return;
  g.giftT -= dt; g.kissT -= dt; g.scareT -= dt; if (G.heart && (G.heart.t -= dt) < 0) G.heart = null;
  if (!gf) { // elle attend ton appel
    if ((g.miss += dt) > 1440) { g.miss = 720; love(-5, GF + ' se sent délaissée'); }
    else if (g.miss > 720 && !g.called) { g.called = true; note(GF + ' : Tu me manques… On sort ce soir ? (♥ sur la carte)'); }
    return;
  }
  g.miss = 0; g.called = false; gf.dateT = (gf.dateT || 0) + dt;
  const home = nearestPOI('gf');
  if (dist(gf, home) > 300) gf.away = true; // ramenée à sa porte après une vraie sortie : fin du rendez-vous automatique
  else if (gf.away && !gf.car && !player.car && dist(gf, home) < 50) return gfWalkHome();
  if (gf.state === 'wander') gf.state = 'follow'; // après une frayeur, elle revient vers toi
  const c = player.car;
  if (gf.car && gf.car !== c) { const o = gf.car; gf.car = null; gf.x = o.x + Math.sin(o.a) * (o.m.wid / 2 + 12); gf.y = o.y - Math.cos(o.a) * (o.m.wid / 2 + 12); } // elle descend avec toi
  if (!gf.car && dist(gf, c || player) > 900) { love(-6, GF + ' est rentrée seule, vexée'); return gfEndDate(); }
  if (gf.car) {
    if (G.stars()) { if ((gf.fear = (gf.fear || 0) + dt) > 10) { gf.fear = 0; love(-2, GF + ' a peur des flics'); } }
    else if (carSpeed(c) > 60 && (gf.ride = (gf.ride || 0) + dt) > 30) { gf.ride = 0; love(1, 'Balade en voiture avec ' + GF); }
  }
}

// ---------- cinématique : la nuit chez Sandra (ou dans ton appart), façon bande-annonce (sensuel mais jamais explicite : on coupe aux stores) ----------
const CINE_END = 24;
function nightDone(mine) { gfEndDate(); G.time = 8 * 60; player.hp = 100; love(mine ? 8 : 5, mine ? 'Une nuit chez toi' : 'Une nuit ensemble'); toast('LE LENDEMAIN MATIN', GF + " t'a préparé un café"); save(); }
function cineMusic(len) { // slow jazzy synthétisé : nappes, basse, charleston feutré, solo « saxo »
  if (!AC || muted) return null;
  const t0 = AC.currentTime + .05, M = AC.createGain(), B = .8, hz = n => 440 * 2 ** ((n - 69) / 12);
  M.gain.setValueAtTime(0, t0); M.gain.linearRampToValueAtTime(.6, t0 + 1.5); M.gain.setValueAtTime(.6, t0 + len - 1.5); M.gain.linearRampToValueAtTime(0, t0 + len); M.connect(AC.destination);
  const note = (wave, n, at, dur, v, cut, vib = 0) => {
    const o = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(), s = t0 + at;
    o.type = wave; o.frequency.value = hz(n); f.type = 'lowpass'; f.frequency.value = cut;
    if (vib) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = 5.2; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(s + .25); l.stop(s + dur + .4); }
    g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + Math.min(.06 + dur * .2, .7)); g.gain.setTargetAtTime(0, s + dur * .9, .15);
    o.connect(f); f.connect(g); g.connect(M); o.start(s); o.stop(s + dur + 1);
  };
  const hit = (at, hp, v, d) => { const n = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(), s = t0 + at; n.buffer = noiseBuf; f.type = hp ? 'highpass' : 'lowpass'; f.frequency.value = hp ? 7000 : 140; g.gain.setValueAtTime(v, s); g.gain.exponentialRampToValueAtTime(.001, s + d); n.connect(f); f.connect(g); g.connect(M); n.start(s); n.stop(s + d); };
  const CH = [[45, 60, 64, 67, 71], [41, 57, 60, 64, 69], [38, 57, 60, 62, 65], [40, 56, 59, 62, 65]]; // Am9, Fmaj7, Dm9, E7
  for (let bar = 0; bar * 4 * B < len; bar++) {
    const [root, ...ch] = CH[bar % 4], at = bar * 4 * B;
    for (const n of ch) note('triangle', n, at, 4 * B, .04, 900);
    note('sine', root, at, 1.5 * B, .3, 300); note('sine', root, at + 2.5 * B, .5 * B, .2, 300); note('sine', root + 7, at + 3 * B, .9 * B, .2, 300);
    for (let b = 0; b < 4; b++) { hit(at + (b + .5) * B, 1, .035, .06); if (b % 2 === 0) hit(at + b * B, 0, .5, .3); }
  }
  for (const [b, n, d] of [[2, 76, 1], [3, 74, .5], [3.5, 72, 2.5], [8, 69, 1], [9, 72, .5], [9.5, 74, 3], [16, 76, .5], [16.5, 79, .5], [17, 81, 1], [18, 79, .5], [18.5, 76, 3], [24, 74, 1], [25, 72, 1], [26, 69, 4]])
    note('sawtooth', n, b * B, d * B, .05, 1500, 4);
  return M;
}
function nightCine(h = nearestPOI('gf'), mine = false) {
  let dir = null, wall = 99;
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; for (let l = 4; l < 70; l += 2) if (solidAt(h.x + Math.cos(a) * l, h.y + Math.sin(a) * l)) { if (l < wall) { wall = l; dir = a; } break; } }
  if (!R3.on || dir === null) return nightDone(mine); // vue du dessus : pas de cinématique
  if (!gf) startDate();
  const ux = Math.cos(dir), uy = Math.sin(dir), door = { x: h.x + ux * (wall - 3), y: h.y + uy * (wall - 3) }; // u : vers l'immeuble
  let far = 40; for (let l = 40; l <= 140; l += 5) { if (solidAt(door.x - ux * l, door.y - uy * l)) break; far = l - 6; }
  peds = peds.filter(p => p === gf || p.persist || dist(p, h) > 90);
  G.cine = { t: 0, mine, h, door, ux, uy, sx: -uy, sy: ux, far, t0: G.time, wp: player.wp, cam: null, lamp: null, music: cineMusic(CINE_END) };
  renderer.domElement.style.filter = 'saturate(1.25) contrast(1.08) sepia(.12)'; // étalonnage chaud
  player.wp = 0; mouse.down = false; view3.aim = false; G.notes.length = 0;
}
function updateCine(dt) {
  const c = G.cine, t = (c.t += dt), { h, door, ux, uy, sx, sy } = c, face = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const put = (p, x, y, f, v = 0) => { p.x = x; p.y = y; p.face = f; p.vx = Math.cos(f) * v; p.vy = Math.sin(f) * v; };
  const at = (k, d) => ({ x: door.x - ux * k + sx * d, y: door.y - uy * k + sy * d }); // k : distance au mur, d : le long du mur
  if (G.heart && (G.heart.t -= dt) < 0) G.heart = null;
  if (t >= CINE_END) return cineEnd();
  if (t < 6) { // « un dernier verre ? » : lent travelling avant, elle se rapproche
    const gap = 7 - 2.8 * clamp((t - 3.2) / 1.2, 0, 1);
    put(player, h.x - sx * gap / 2, h.y - sy * gap / 2, Math.atan2(sy, sx)); put(gf, h.x + sx * gap / 2, h.y + sy * gap / 2, Math.atan2(-sy, -sx));
    c.lamp = [h.x - ux * 14 + sx * 5, 22, h.y - uy * 14 + sy * 5, 60];
    const d = 30 - 13 * t / 6; c.cam = [h.x - ux * d + sx * 5, 11 - t / 3, h.y - uy * d + sy * 5, h.x, 17, h.y];
    if (t > 4.3 && !c.k1) { c.k1 = 1; G.heart = { x: h.x, y: h.y, t: 2 }; }
  } else if (t < 10) { // elle t'entraîne vers sa porte (contre-plongée de côté)
    const k = Math.min(1, (t - 6) / 3.2), m = at((c.wall = Math.hypot(door.x - h.x, door.y - h.y)) * (1 - k), 0), f = Math.atan2(uy, ux), v = k < 1 ? 28 : 0;
    put(gf, m.x + ux * 2.5 + sx * 1.5, m.y + uy * 2.5 + sy * 1.5, f, v); put(player, m.x - ux * 2.5 - sx * 1.5, m.y - uy * 2.5 - sy * 1.5, f, v);
    c.cam = [m.x + sx * 25 - ux * 9, 9, m.y + sy * 25 - uy * 9, m.x + ux * 2, 15, m.y + uy * 2];
    if (t > 9.5 && !c.door) { c.door = 1; sfx('crash', .5); }
  } else if (t < 15.5) { // derrière les stores : leurs silhouettes à contre-jour rose, puis la lumière s'éteint
    const gap = 6 - 2.9 * clamp((t - 10.6) / 1.8, 0, 1), o = at(4, 0);
    put(player, o.x - sx * gap / 2, o.y - sy * gap / 2, Math.atan2(sy, sx)); put(gf, o.x + sx * gap / 2, o.y + sy * gap / 2, Math.atan2(-sy, -sx));
    const l = at(.6, 0); c.lamp = [l.x, 18, l.y, 110 * (1 - clamp((t - 14.2) / .8, 0, 1)), 0xff3f8e];
    const e = at(26 - (t - 10) * .9, 0); c.cam = [e.x, 16.5, e.y, o.x, 17.5, o.y];
  } else if (t < 19) { // la nuit passe sur l'immeuble (ils sont à l'intérieur)
    const i = at(-30, 0); put(player, i.x, i.y, 0); put(gf, i.x + sx * 6, i.y + sy * 6, 0); c.lamp = null;
    G.time = (c.t0 + ((480 - c.t0 + 1440) % 1440) * clamp((t - 15.8) / 2.9, 0, 1)) % 1440;
    c.cam = [door.x - ux * c.far + sx * 25, 20, door.y - uy * c.far + sy * 25, door.x, 38, door.y];
  } else { // le lendemain matin, sur le pas de la porte
    G.time = 480;
    const g0 = at(2, 3), k = clamp((t - 22.3) / 1.8, 0, 1), p = at(6 + k * 16, -2);
    put(player, p.x, p.y, k > 0 ? Math.atan2(-uy, -ux) : face(p, g0), k > 0 && k < 1 ? 34 : 0); put(gf, g0.x, g0.y, face(g0, player));
    if (t > 20.4 && !c.k2) { c.k2 = 1; G.heart = { x: (g0.x + p.x) / 2, y: (g0.y + p.y) / 2, t: 2 }; }
    c.cam = [door.x - ux * 32 + sx * 15, 13, door.y - uy * 32 + sy * 15, door.x - ux * 7, 14, door.y - uy * 7];
  }
}
function cineEnd() {
  const c = G.cine; G.cine = null; player.wp = c.wp; renderer.domElement.style.filter = '';
  if (c.music) { const n = AC.currentTime; c.music.gain.cancelScheduledValues(n); c.music.gain.setValueAtTime(c.music.gain.value, n); c.music.gain.linearRampToValueAtTime(0, n + .5); setTimeout(() => c.music.disconnect(), 700); }
  player.x = c.h.x; player.y = c.h.y; player.vx = player.vy = 0; player.face = view3.yaw = Math.atan2(-c.uy, -c.ux);
  nightDone(c.mine);
}
const CINE_SUBS = [[.7, 3, GF + ' : Tu montes boire un dernier verre ?'], [3.2, 5.8, GF + ' : … ou tu as peur de moi ?'], [6.6, 8.8, GF + ' : Viens…'],
  [16, 18.5, '~ La nuit passe… ~'], [19.8, 21.8, GF + ' : Bonjour, toi… Bien dormi ?'], [21.9, 23.6, GF + " : Reviens ce soir. Je n'en ai pas fini avec toi."]];
function drawCine() {
  const t = G.cine.t, F = 'Rubik,sans-serif', bh = Math.round(H * .11), cut = [[0, 0, .8], [9.2, 1, .8], [10, 0, .8], [15.5, 0, .8], [18.3, 1, .7], [19, 0, .8], [23.2, 1, .8]]; // [début, vers le noir ?, durée]
  let fade = t >= 14.9 && t < 15.5 ? 1 : 0; for (const [a, out, d] of cut) if (t >= a && t < a + d) fade = out ? (t - a) / d : 1 - (t - a) / d;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (t < 15.5) { ctx.fillStyle = 'rgba(255,60,130,.09)'; ctx.fillRect(0, 0, W, H); } // teinte rosée
  if (t >= 10 && t < 15.5) { // stores : les lames s'épaississent jusqu'au noir
    const n = 13, sh = H / n, k = .32 + .68 * clamp((t - 13.6) / 1.2, 0, 1); ctx.fillStyle = 'rgba(12,4,10,.9)';
    for (let i = 0; i < n; i++) ctx.fillRect(0, i * sh, W, sh * k);
  }
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, H * .95); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${clamp(fade, 0, 1)})`; ctx.fillRect(0, 0, W, H); }
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bh); ctx.fillRect(0, H - bh, W, bh);
  const s = (G.cine.mine ? CINE_SUBS_MINE : CINE_SUBS).find(([a, b]) => t > a && t < b);
  if (s) txt(s[2], W / 2, H - bh / 2 + 7, `${s[2][0] === '~' ? 'italic ' : ''}500 ${clamp(W / 52, 16, 22)}px ${F}`, '#fff', 'center');
  txt('[Espace] passer', W - 20, bh / 2 + 5, `500 13px ${F}`, 'rgba(255,255,255,.45)', 'right');
}
const CINE_SUBS_MINE = [[.7, 3, GF + " : Alors c'est ici, ton nouveau chez-toi ?"], [3.2, 5.8, GF + ' : Fais-moi visiter… en commençant par la chambre.'], [6.6, 8.8, GF + ' : Viens…'],
  [16, 18.5, '~ La nuit passe… ~'], [19.8, 21.8, GF + " : J'adore ton appart… et la vue."], [21.9, 23.6, GF + ' : Laisse-moi une brosse à dents ici, la prochaine fois.']];

// ---------- appartements : à acheter, pour dormir, sauvegarder et inviter Sandra ----------
function aptMenu(p) {
  const own = G.apts.includes(p.name), h = Math.floor(G.time / 60), night = h >= 20 || h < 6, g = G.gf;
  if (!own) return openMenu(p.name, 'À vendre. Un nid douillet pour toi… et pour ' + GF + '.', [
    { label: 'Acheter', right: fmt(APT_PRICE[p.name]), disabled: G.money < APT_PRICE[p.name], fn: buy(APT_PRICE[p.name], () => { G.apts.push(p.name); save(); toast('APPART ACHETÉ', p.name); }, () => aptMenu(p)) }]);
  openMenu(p.name, 'Chez toi.', [
    { label: 'Sauvegarder', fn: () => { save(); note('Partie sauvegardée'); } },
    { label: "Dormir jusqu'à 8 h (soins + sauvegarde)", fn: () => { G.time = 8 * 60; player.hp = 100; save(); note('Bien dormi'); } },
    { label: 'Inviter ' + GF + ' pour la nuit', right: !gfWith() ? 'avec elle' : g.love < 50 ? '♥ 50 %' : night ? '' : 'le soir', disabled: !gfWith() || g.love < 50 || !night, fn: () => nightCine(p, true) },
  ]);
}
