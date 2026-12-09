// ===== Stick City — lieux, objets, missions, boutiques, sauvegarde =====
const POIS = [];
const POI_DEF = [
  ['home', 'Planque', '#ffc93c', 'P', .5, .55], ['hospital', 'Hôpital', '#ff5a6e', '+', .3, .35], ['hospital', 'Hôpital', '#ff5a6e', '+', .72, .72],
  ['police', 'Commissariat', '#4f8cff', '★', .52, .42], ['gun', 'Armurerie', '#ff8a2a', '¤', .4, .62], ['gun', 'Armurerie', '#ff8a2a', '¤', .78, .3],
  ['spray', 'Carrosserie', '#2ee6a6', '~', .25, .78], ['spray', 'Carrosserie', '#2ee6a6', '~', .66, .24], ['clothes', 'Fringues', '#ff6ad5', 'V', .44, .38],
  ['dealer', 'Concession', '#9ad0ff', 'C', .6, .6], ['boss', 'Le Parrain', '#e8364f', 'B', .28, .5], ['lou', 'Mama Lou', '#b07cff', 'L', .64, .46],
  ['turbo', 'Turbo', '#ffe14a', 'T', .55, .8],
];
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
    else if (k.type === 'rampage') { if (G.mission) ok = false; else startMission(mRampage(k.wi)); }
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
  if (win) {
    G.money += m.reward; if (m.contact) { G.done++; G.stats.missions++; }
    toast(m.job ? m.title : 'MISSION RÉUSSIE', '+' + fmt(m.reward)); sfx('win'); save();
    if (m.next) { const n = m.next(); if (n) setTimeout(() => !G.mission && startMission(n), 1200); }
  } else { toast(m.job ? 'SERVICE TERMINÉ' : 'MISSION ÉCHOUÉE', msg || ''); sfx('fail'); }
}
function updateMission(dt) {
  const m = G.mission; if (!m) return;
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
function vehicleJob(c) {
  if (G.mission) { if (G.mission.job) endMission(false, ''); else note('Mission en cours'); return; }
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
  else if (CONTACTS[p.type]) brief(p.type);
}
const CONTACTS = { boss: { name: 'Le Parrain', pool: [mHit, mTheft] }, lou: { name: 'Mama Lou', pool: [mDelivery, mStore] }, turbo: { name: 'Turbo', pool: [mRace] } };
function brief(key) {
  if (G.mission) return openMenu(CONTACTS[key].name, "Finis d'abord ce que tu as commencé.", []);
  const m = pick(CONTACTS[key].pool)(); m.contact = true; m.reward = Math.round(m.reward * (1 + G.done * .08));
  openMenu(CONTACTS[key].name + ' — ' + m.title, m.brief + ` (missions réussies : ${G.done})`, [
    { label: 'Accepter', right: fmt(m.reward), fn: () => { startMission(m); } },
  ]);
  G.pending = m;
}

// ---------- sauvegarde (localStorage, peut être absent) ----------
const SAVE_KEY = 'stickcity-v1';
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ seed: G.seed, money: G.money, ammo: player.ammo.map(a => a === Infinity ? -1 : a), done: G.done, pk: G.pk, style: G.style, time: G.time, stats: G.stats })); } catch (e) { }
}
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { return null; } }
