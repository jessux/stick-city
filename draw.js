// ===== Stick City — rendu =====
const cv = document.getElementById('c'), ctx = cv.getContext('2d');
let W = 0, H = 0;
function resize() { W = cv.width = innerWidth; H = cv.height = innerHeight; }
resize(); addEventListener('resize', resize);
const cam = { x: 0, y: 0, z: 1 };
const lc = document.createElement('canvas'), lx = lc.getContext('2d');
const GCOL = ['#4d7f45', '#3b3f47', '#9a9ca3', '#555b66', '#2a6fa8', '#e3cf94'];
let colV = null, rowH = null, sortedB = null, view = { x0: 0, y0: 0, x1: 0, y1: 0 }, now = 0;

function shade(h, a) {
  if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
  const n = parseInt(h.slice(1), 16), f = v => clamp(v + a, 0, 255);
  return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
}
const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };
const circ = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, 7); };
const inView = (x, y, m = 80) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;
function strokeSegs(segs, col, w) {
  ctx.beginPath(); for (const s of segs) { ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); }
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke();
}
function txt(s, x, y, font, col, align = 'left') {
  ctx.font = font; ctx.textAlign = align; ctx.lineJoin = 'round';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(s, x, y);
  ctx.fillStyle = col; ctx.fillText(s, x, y);
}

// ---------- sol ----------
function drawGround() {
  if (!colV) {
    colV = new Uint8Array(N); rowH = new Uint8Array(N);
    for (const c of RX) { colV[c] = 1; colV[c + 1] = 2; } for (const r of RY) { rowH[r] = 1; rowH[r + 1] = 2; }
    sortedB = [...buildings].sort((a, b) => a.z - b.z);
  }
  const tx0 = Math.max(0, Math.floor(view.x0 / T)), tx1 = Math.min(N - 1, Math.floor(view.x1 / T)), ty0 = Math.max(0, Math.floor(view.y0 / T)), ty1 = Math.min(N - 1, Math.floor(view.y1 / T));
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    const t = map[ty * N + tx], X = tx * T, Y = ty * T;
    ctx.fillStyle = t === GRASS && (tx + ty) % 2 ? '#4a7b42' : GCOL[t];
    ctx.fillRect(X, Y, T + .5, T + .5);
    if (t === SIDE) { ctx.fillStyle = '#8a8c93'; ctx.fillRect(X, Y, T, 1.5); ctx.fillRect(X, Y, 1.5, T); }
    else if (t === WATER) { ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(X + 6, Y + 20 + Math.sin(now * 2 + tx * .7 + ty) * 6, 18, 2); }
    else if (t === ROAD) {
      const v = colV[tx], h = rowH[ty];
      ctx.fillStyle = '#e8c547';
      if (v === 1 && !h) { ctx.fillRect(X + T - 1.5, Y + 4, 3, 16); ctx.fillRect(X + T - 1.5, Y + 28, 3, 16); }
      if (h === 1 && !v) { ctx.fillRect(X + 4, Y + T - 1.5, 16, 3); ctx.fillRect(X + 28, Y + T - 1.5, 16, 3); }
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      if (v && !h && (rowH[ty - 1] || rowH[ty + 1])) for (let k = 0; k < 5; k++) ctx.fillRect(X + 3 + k * 9, Y + 8, 5, T - 16);
      if (h && !v && (colV[tx - 1] || colV[tx + 1])) for (let k = 0; k < 5; k++) ctx.fillRect(X + 8, Y + 3 + k * 9, T - 16, 5);
    }
  }
  for (const d of decals) {
    if (!inView(d.x, d.y)) continue;
    const a = Math.min(1, d.life / 5);
    if (d.t === 'skid') { ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.a); ctx.fillStyle = `rgba(15,15,15,${.3 * a})`; ctx.fillRect(-4, -2, 8, 4); ctx.restore(); }
    else if (d.t === 'blood') { ctx.fillStyle = `rgba(110,10,22,${.8 * a})`; circ(d.x, d.y, d.r); ctx.fill(); }
    else { ctx.fillStyle = `rgba(0,0,0,${.45 * a})`; circ(d.x, d.y, d.r); ctx.fill(); }
  }
}

// ---------- bâtiments (fausse 3D : le toit s'écarte du centre de l'écran) ----------
function bOffset(b) {
  const k = .011 * b.z;
  b.ox = clamp((b.x + b.w / 2 - cam.x) * k, -b.w * .7, b.w * .7);
  b.oy = clamp((b.y + b.h / 2 - cam.y) * k, -b.h * .7, b.h * .7);
}
const bVis = b => b.x + b.w > view.x0 - 150 && b.x < view.x1 + 150 && b.y + b.h > view.y0 - 150 && b.y < view.y1 + 150;
function drawWalls() {
  for (const b of buildings) {
    if (!bVis(b)) continue;
    bOffset(b);
    const { x, y, w, h, ox, oy } = b;
    ctx.fillStyle = shade(b.col, -45); ctx.fillRect(x, y, w, h);
    const ex = ox > 0 ? x : x + w, ey = oy > 0 ? y : y + h;
    ctx.fillStyle = shade(b.col, -15);
    ctx.beginPath(); ctx.moveTo(ex, y); ctx.lineTo(ex + ox, y + oy); ctx.lineTo(ex + ox, y + h + oy); ctx.lineTo(ex, y + h); ctx.fill();
    ctx.fillStyle = shade(b.col, -30);
    ctx.beginPath(); ctx.moveTo(x, ey); ctx.lineTo(x + w, ey); ctx.lineTo(x + w + ox, ey + oy); ctx.lineTo(x + ox, ey + oy); ctx.fill();
  }
}
function drawRoofs() {
  const night = darkness() > .3;
  for (const b of sortedB) {
    if (!bVis(b)) continue;
    const X = b.x + b.ox, Y = b.y + b.oy;
    ctx.fillStyle = b.z <= 2 ? b.roof : b.col; ctx.fillRect(X, Y, b.w, b.h);
    ctx.strokeStyle = shade(b.z <= 2 ? b.roof : b.col, 25); ctx.lineWidth = 3; ctx.strokeRect(X + 4, Y + 4, b.w - 8, b.h - 8);
    if (b.z <= 2) { ctx.strokeStyle = shade(b.roof, -30); ctx.lineWidth = 2; ctx.beginPath(); b.w > b.h ? (ctx.moveTo(X + 6, Y + b.h / 2), ctx.lineTo(X + b.w - 6, Y + b.h / 2)) : (ctx.moveTo(X + b.w / 2, Y + 6), ctx.lineTo(X + b.w / 2, Y + b.h - 6)); ctx.stroke(); }
    else {
      ctx.fillStyle = shade(b.col, -20);
      const s = (b.x * 7 + b.y * 13) % 97;
      ctx.fillRect(X + 10 + s % 30, Y + 12 + s % 20, 18, 14); ctx.fillRect(X + b.w - 34, Y + b.h - 30, 16, 16);
      if (night && b.z >= 4) { ctx.fillStyle = s % 2 ? 'rgba(255,90,200,.8)' : 'rgba(90,220,255,.8)'; ctx.fillRect(X + 6, Y + 6, b.w - 12, 3); }
    }
  }
}
function drawTrees() {
  for (const t of trees) {
    if (!inView(t.x, t.y)) continue;
    const ox = (t.x - cam.x) * .03, oy = (t.y - cam.y) * .03;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; circ(t.x + 6, t.y + 6, t.r); ctx.fill();
    if (t.palm) { strokeSegs([0, 1, 2, 3, 4].map(k => { const a = k * 1.26 + t.x; return [t.x + ox, t.y + oy, t.x + ox + Math.cos(a) * t.r, t.y + oy + Math.sin(a) * t.r]; }), '#3f8f3a', 5); continue; }
    ctx.fillStyle = '#2f6b2f'; circ(t.x + ox, t.y + oy, t.r); ctx.fill();
    ctx.fillStyle = '#3f8a3a'; circ(t.x + ox - t.r * .25, t.y + oy - t.r * .25, t.r * .6); ctx.fill();
  }
}

// ---------- véhicules ----------
function drawCar(c) {
  const L = c.m.len, w = c.m.wid, col = c.dead ? '#262626' : c.col, blink = Math.floor(now * 8) % 2;
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; rr(-L / 2 + 3, -w / 2 + 4, L, w, 5); ctx.fill();
  ctx.fillStyle = col; rr(-L / 2, -w / 2, L, w, 5); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; ctx.stroke();
  if (c.model === 'police') { ctx.fillStyle = '#eee'; ctx.fillRect(-L * .22, -w / 2, L * .3, w); }
  if (c.model === 'truck') { ctx.fillStyle = c.dead ? '#333' : shade(col, 25); ctx.fillRect(-L / 2 + 2, -w / 2 + 2, L * .64, w - 4); ctx.fillStyle = '#16202c'; ctx.fillRect(L * .26, -w / 2 + 3, L * .1, w - 6); }
  else {
    ctx.fillStyle = c.dead ? '#111' : '#16202c';
    ctx.fillRect(L * .08, -w / 2 + 3, L * .16, w - 6); ctx.fillRect(-L * .36, -w / 2 + 3, L * .1, w - 6);
    ctx.fillStyle = c.dead ? '#1d1d1d' : shade(col, 18); ctx.fillRect(-L * .26, -w / 2 + 3, L * .34, w - 6);
  }
  if (!c.dead) {
    ctx.fillStyle = '#fff6c0'; ctx.fillRect(L / 2 - 3, -w / 2 + 2, 3, 4); ctx.fillRect(L / 2 - 3, w / 2 - 6, 3, 4);
    ctx.fillStyle = c.thr < 0 ? '#ff2a3a' : '#a0101c'; ctx.fillRect(-L / 2, -w / 2 + 2, 2, 4); ctx.fillRect(-L / 2, w / 2 - 6, 2, 4);
    if (c.model === 'police' || c.model === 'swat') { ctx.fillStyle = c.siren && blink ? '#ff2a3a' : '#702020'; ctx.fillRect(-6, -w / 2 + 3, 5, w / 2 - 3); ctx.fillStyle = c.siren && !blink ? '#3a7bff' : '#203070'; ctx.fillRect(-6, 0, 5, w / 2 - 3); }
    if (c.model === 'taxi') { ctx.fillStyle = '#222'; ctx.fillRect(-L * .12, -5, 6, 10); }
    if (c.model === 'ambulance') { ctx.fillStyle = '#e8243c'; ctx.fillRect(-L * .2, -2.5, L * .22, 5); ctx.fillRect(-L * .2 + L * .11 - 2.5, -L * .11, 5, L * .22); }
  }
  ctx.restore();
}

// ---------- bonshommes ----------
function drawHat(h, x, y) {
  if (!h) return;
  ctx.fillStyle = '#111';
  if (h === 'cap' || h === 'helmet') { ctx.fillStyle = h === 'cap' ? '#1c3a8a' : '#222'; ctx.beginPath(); ctx.arc(x, y - 1, 6, Math.PI, 0); ctx.fill(); if (h === 'cap') ctx.fillRect(x, y - 2, 9, 2); }
  else if (h === 'top') { ctx.fillRect(x - 7, y - 6, 14, 2); ctx.fillRect(x - 4.5, y - 15, 9, 10); }
  else if (h === 'cowboy') { ctx.fillStyle = '#8a5a2b'; ctx.fillRect(x - 9, y - 5, 18, 2.5); ctx.fillRect(x - 4.5, y - 11, 9, 7); }
  else if (h === 'band') { ctx.fillStyle = '#d02040'; ctx.fillRect(x - 6, y - 4, 12, 3); }
  else if (h === 'crown') { ctx.fillStyle = '#ffd23c'; ctx.beginPath(); ctx.moveTo(x - 6, y - 4); ctx.lineTo(x - 6, y - 12); ctx.lineTo(x - 3, y - 8); ctx.lineTo(x, y - 13); ctx.lineTo(x + 3, y - 8); ctx.lineTo(x + 6, y - 12); ctx.lineTo(x + 6, y - 4); ctx.fill(); }
  else if (h === 'shades') { ctx.fillRect(x - 5, y - 1.5, 10, 3); }
}
function drawStick(p) {
  const x = p.x, y = p.y;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(x, y + 1, 8, 3, 0, 0, 7); ctx.fill();
  if (p.dead || p.injured) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.face || 0);
    const s = [[-12, 0, 4, 0], [-12, 0, -20, -5], [-12, 0, -20, 5], [-2, 0, 3, -9], [-2, 0, -1, 9]];
    strokeSegs(s, '#111', 5); strokeSegs(s, p.col, 2.8);
    ctx.fillStyle = p.col; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; circ(9.5, 0, 5.5); ctx.fill(); ctx.stroke();
    ctx.restore(); return;
  }
  const sw = Math.sin(p.anim) * 5, a = p.face || 0, ca = Math.cos(a), sa = Math.sin(a), hipY = y - 10, shY = y - 19;
  const reach = p.punch > 0 ? 15 : 10, hx = x + ca * reach, hy = shY + sa * reach * .55;
  const s = [[x, hipY, x - 3 + sw, y], [x, hipY, x + 3 - sw, y], [x, hipY, x, y - 21]].concat(p.hands > 0 ? [[x, shY, x - 6, shY - 11], [x, shY, x + 6, shY - 11]] : [[x, shY, hx, hy], [x, shY, x - ca * 5 - sw * .4, shY + 8]]);
  strokeSegs(s, '#111', 5); strokeSegs(s, p.col, 2.8);
  const w = WEAP[p.wp];
  if (p.wp > 0 && !w.grenade && !(p.hands > 0)) { const len = w.melee ? 14 : w.rocket ? 18 : p.wp >= 4 ? 15 : 8; ctx.lineCap = 'round'; strokeSegs([[hx, hy, hx + ca * len, hy + sa * len * .55]], w.melee ? '#a0703a' : '#1a1a1a', w.rocket ? 5 : 3); }
  ctx.fillStyle = p.col; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; circ(x, y - 27, 5.5); ctx.fill(); ctx.stroke();
  drawHat(p.hat, x, y - 27);
}
function drawHeli(h) {
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(h.x + 50, h.y + 70, 26, 12, h.a, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.a);
  ctx.fillStyle = '#1b2a4a'; ctx.beginPath(); ctx.ellipse(0, 0, 22, 12, 0, 0, 7); ctx.fill(); ctx.fillRect(-44, -3, 26, 6);
  ctx.fillStyle = '#9cc8ff'; ctx.beginPath(); ctx.ellipse(10, 0, 9, 8, 0, 0, 7); ctx.fill();
  ctx.rotate(h.rot); ctx.strokeStyle = 'rgba(30,30,30,.6)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(40, 0); ctx.moveTo(0, -40); ctx.lineTo(0, 40); ctx.stroke();
  ctx.restore();
}
function icon(x, y, bg, g, fg = '#fff') {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; circ(x + 2, y + 3, 11); ctx.fill();
  ctx.fillStyle = bg; circ(x, y, 11); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = fg; ctx.font = '800 13px Rubik,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(g, x, y + 1); ctx.textBaseline = 'alphabetic';
}
// ---------- images du butin (vue du dessus et 3D) ----------
const EMO = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const LOOT = { cash: ['#2f9e44', '💵'], health: ['#ffffff', '❤️'], armor: ['#3a7bff', '🛡️'], bribe: ['#1b2a4a', '⭐'], package: ['#c98a4b', '📦'], rampage: ['#b0102a', '💀'], bag: ['#b07cff', '👜'] }, lootCache = {};
const lootKey = k => k.type === 'weapon' ? 'w' + k.wi : k.type;
function lootCanvas(k) {
  const key = lootKey(k); if (lootCache[key]) return lootCache[key];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const [bg, emo] = k.type === 'weapon' ? ['#ffc93c', k.wi === 7 ? '💣' : null] : LOOT[k.type];
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(64, 68, 58, 0, 7); g.fill();
  g.fillStyle = bg; g.strokeStyle = '#fff'; g.lineWidth = 7; g.beginPath(); g.arc(64, 62, 54, 0, 7); g.fill(); g.stroke();
  if (emo) { g.font = `62px ${EMO}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emo, 64, 66); }
  else weaponIcon(g, k.wi);
  return lootCache[key] = c;
}
function weaponIcon(g, wi) { // silhouettes dessinées (l'emoji pistolet est un pistolet à eau)
  if (wi === 1) { g.save(); g.translate(64, 62); g.rotate(-.7); g.fillStyle = '#8a5a2b'; g.beginPath(); g.moveTo(-44, -3); g.lineTo(28, -9); g.quadraticCurveTo(44, 0, 28, 9); g.lineTo(-44, 3); g.fill(); g.restore(); return; }
  if (wi === 6) { g.fillStyle = '#4b5a2a'; g.fillRect(14, 50, 90, 16); g.fillStyle = '#16181d'; g.fillRect(48, 66, 10, 18); g.fillStyle = '#c33'; g.beginPath(); g.moveTo(104, 46); g.lineTo(118, 58); g.lineTo(104, 70); g.fill(); return; }
  const [L, mag, stock, scope, pump] = { 2: [44, 0, 0, 0, 0], 3: [58, 1, 12, 0, 0], 4: [78, 0, 20, 0, 1], 5: [78, 1, 20, 1, 0] }[wi] || [44, 0, 0, 0, 0];
  const x0 = 64 - (L + stock) / 2 + stock;
  g.fillStyle = '#16181d';
  g.fillRect(x0, 48, L, 12);
  g.beginPath(); g.moveTo(x0 + 3, 58); g.lineTo(x0 + 16, 58); g.lineTo(x0 + 12, 86); g.lineTo(x0 - 1, 86); g.fill();
  if (mag) g.fillRect(x0 + L * .42, 58, 9, 24);
  if (stock) { g.beginPath(); g.moveTo(x0, 50); g.lineTo(x0 - stock, 55); g.lineTo(x0 - stock, 72); g.lineTo(x0, 60); g.fill(); }
  if (scope) { g.fillRect(x0 + L * .28, 37, 26, 7); g.fillRect(x0 + L * .28 + 6, 43, 4, 6); }
  if (pump) g.fillRect(x0 + L * .55, 60, 20, 7);
}
function drawWorldMarkers() {
  for (const p of POIS) {
    if (!inView(p.x, p.y)) continue;
    const pulse = 16 + Math.sin(now * 4) * 2;
    ctx.fillStyle = p.col + '44'; circ(p.x, p.y, pulse); ctx.fill(); ctx.strokeStyle = p.col; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '800 14px Rubik,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(p.ico, p.x, p.y + 5);
  }
  for (const k of pickups) {
    if (k.hidden > 0 || !inView(k.x, k.y)) continue;
    const by = k.y - 10 + Math.sin(now * 3 + k.x) * 3;
    ctx.drawImage(lootCanvas(k), k.x - 12, by - 12, 24, 24);
  }
}
function drawObjective() {
  const ms = G.mission ? G.mission.markers().filter(Boolean) : [];
  if (G.gps && !G.gps.dead && G.gps !== player.car) ms.push(G.gps); else G.gps = null;
  const me = player.car || player;
  for (const m of ms) {
    const r = 26 + Math.sin(now * 5) * 4;
    ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 3; circ(m.x, m.y, r); ctx.stroke();
    const g = ctx.createLinearGradient(0, m.y - 120, 0, m.y); g.addColorStop(0, 'rgba(255,225,74,0)'); g.addColorStop(1, 'rgba(255,225,74,.35)');
    ctx.fillStyle = g; ctx.fillRect(m.x - 10, m.y - 120, 20, 120);
    const ay = m.y - 50 + Math.sin(now * 6) * 5;
    ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.moveTo(m.x - 9, ay - 10); ctx.lineTo(m.x + 9, ay - 10); ctx.lineTo(m.x, ay + 2); ctx.fill();
    if (dist(m, me) > 160) { // flèche GPS autour du joueur
      const a = Math.atan2(m.y - me.y, m.x - me.x), px = me.x + Math.cos(a) * 46, py = me.y + Math.sin(a) * 46;
      ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.fillStyle = '#ffe14a'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    }
  }
}

// ---------- lumière ----------
function drawLight(sx, sy) {
  const dk = darkness() + (G.rain ? .12 : 0); if (dk < .02) return;
  if (lc.width !== W || lc.height !== H) { lc.width = W; lc.height = H; }
  lx.setTransform(1, 0, 0, 1, 0, 0); lx.globalCompositeOperation = 'source-over'; lx.clearRect(0, 0, W, H);
  lx.fillStyle = `rgba(8,10,32,${dk})`; lx.fillRect(0, 0, W, H);
  lx.globalCompositeOperation = 'destination-out';
  lx.setTransform(cam.z, 0, 0, cam.z, W / 2 - cam.x * cam.z + sx, H / 2 - cam.y * cam.z + sy);
  const glow = (x, y, r, a) => { if (!inView(x, y, r)) return; const g = lx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); lx.fillStyle = g; lx.fillRect(x - r, y - r, 2 * r, 2 * r); };
  if (darkness() > .05) for (const l of lamps) glow(l.x, l.y, 90, .7);
  for (const c of cars) if (c.driver && !c.dead) { const ca = Math.cos(c.a), sa = Math.sin(c.a), f = c.m.len / 2; glow(c.x + ca * (f + 55), c.y + sa * (f + 55), 75, .85); glow(c.x + ca * f, c.y + sa * f, 30, .7); }
  for (const c of cars) if (c.burning > 0) glow(c.x, c.y, 90, .8);
  for (const q of parts) if (q.glow) glow(q.x, q.y, q.s * 7, .7);
  for (const h of helis) if (!h.dead) glow(player.x + Math.sin(now) * 20, player.y + Math.cos(now * 1.3) * 20, 90, .9);
  if (G.flash) glow(G.flash.x, G.flash.y, 260, G.flash.t * 3);
  glow(player.x, player.y, 70, .5);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(lc, 0, 0);
}

// ---------- HUD ----------
const mm2 = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function drawMinimap() {
  const r = clamp(Math.min(W, H) * .13, 60, 100), cx = 18 + r, cy = TOUCH ? 18 + r : H - 18 - r, me = player.car || player;
  const bp = (x, y, clampEdge) => { let bx = (x - me.x) / T * MM, by = (y - me.y) / T * MM; const d = Math.hypot(bx, by); if (d > r - 6) { if (!clampEdge) return null; bx *= (r - 6) / d; by *= (r - 6) / d; } return [cx + bx, cy + by]; };
  ctx.save(); circ(cx, cy, r); ctx.fillStyle = '#1f5f8f'; ctx.fill(); ctx.clip();
  ctx.drawImage(mini, cx - me.x / T * MM, cy - me.y / T * MM);
  const ms = G.mission ? G.mission.markers().filter(Boolean) : []; if (G.gps) ms.push(G.gps);
  if (!G.mission && !G.gps && storyStep()) ms.push(nearestPOI(storyStep().who));
  if (ms[0]) { // itinéraire GPS : on descend le champ de distance depuis l'objectif jusqu'au joueur
    let x = Math.floor(ms[0].x / T), y = Math.floor(ms[0].y / T);
    const at = () => [cx + ((x + .5) * T - me.x) / T * MM, cy + ((y + .5) * T - me.y) / T * MM];
    ctx.beginPath(); ctx.moveTo(...at());
    for (let s = 0; s < 500 && flow[y * N + x] > 0; s++) {
      const cur = flow[y * N + x]; let nx = x, ny = y;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const v = flow[(y + dy) * N + x + dx]; if (v >= 0 && v < cur) { nx = x + dx; ny = y + dy; break; } }
      if (nx === x && ny === y) break; x = nx; y = ny; ctx.lineTo(...at());
    }
    ctx.lineJoin = 'round'; ctx.strokeStyle = '#111'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 3; ctx.stroke();
  }
  for (const p of POIS) { const b = bp(p.x, p.y, false); if (b) { ctx.fillStyle = p.col; ctx.fillRect(b[0] - 4, b[1] - 4, 8, 8); } }
  const blink = Math.floor(now * 4) % 2;
  for (const p of peds) if (!p.dead && isCop(p) && p.state === 'attack') { const b = bp(p.x, p.y); if (b) { ctx.fillStyle = blink ? '#ff3a4a' : '#3a7bff'; ctx.fillRect(b[0] - 2, b[1] - 2, 4, 4); } }
  for (const c of cars) if (c.siren && !c.dead) { const b = bp(c.x, c.y); if (b) { ctx.fillStyle = blink ? '#3a7bff' : '#ff3a4a'; circ(b[0], b[1], 3.5); ctx.fill(); } }
  for (const h of helis) { const b = bp(h.x, h.y, true); ctx.fillStyle = '#ff3a4a'; circ(b[0], b[1], 4); ctx.fill(); }
  for (const m of ms) { const b = bp(m.x, m.y, true); ctx.fillStyle = '#ffe14a'; ctx.strokeStyle = '#111'; circ(b[0], b[1], 5); ctx.fill(); ctx.stroke(); }
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(player.car ? player.car.a : player.face);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -5); ctx.lineTo(-5, 5); ctx.fill(); ctx.restore();
  ctx.restore();
  ctx.strokeStyle = G.stars() && blink ? '#ff3a4a' : '#111'; ctx.lineWidth = 4; circ(cx, cy, r); ctx.stroke();
}
function drawBigMap() {
  ctx.fillStyle = 'rgba(5,8,15,.92)'; ctx.fillRect(0, 0, W, H);
  const s = Math.min(W - 260, H - 60) / (N * MM), ox = 30, oy = (H - N * MM * s) / 2;
  ctx.imageSmoothingEnabled = false; ctx.drawImage(mini, ox, oy, N * MM * s, N * MM * s); ctx.imageSmoothingEnabled = true;
  const at = (x, y) => [ox + x / T * MM * s, oy + y / T * MM * s];
  for (const p of POIS) { const [x, y] = at(p.x, p.y); icon(x, y, p.col, p.ico); }
  const ms = G.mission ? G.mission.markers().filter(Boolean) : [];
  for (const m of ms) { const [x, y] = at(m.x, m.y); ctx.fillStyle = '#ffe14a'; circ(x, y, 7); ctx.fill(); }
  const me = player.car || player, [px, py] = at(me.x, me.y);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2; circ(px, py, 6); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const [x, y] = at((j + .5) * WORLD / 3, (i + .5) * WORLD / 3); txt(DIST_NAMES[i][j], x, y, '800 13px Rubik,sans-serif', 'rgba(255,255,255,.7)', 'center'); }
  let ly = 50; const lx0 = W - 220;
  txt('CARTE', lx0, ly, '800 26px Rubik,sans-serif', '#ffc93c'); ly += 34;
  const seen = new Set();
  for (const p of POIS) { if (seen.has(p.name)) continue; seen.add(p.name); icon(lx0 + 10, ly - 5, p.col, p.ico); txt(p.name, lx0 + 30, ly, '500 15px Rubik,sans-serif', '#fff'); ly += 28; }
  txt(`Paquets cachés : ${G.pk.length}/30`, lx0, ly + 10, '500 15px Rubik,sans-serif', '#cfd3dc');
  txt('[M] fermer', lx0, H - 30, '500 14px Rubik,sans-serif', '#cfd3dc');
}
function drawHUD() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const R = W - 18, h = Math.floor(G.time / 60), F = 'Rubik,sans-serif';
  txt(`${String(h).padStart(2, '0')}:${String(Math.floor(G.time % 60)).padStart(2, '0')}`, R, 32, `800 20px ${F}`, '#fff', 'right');
  txt(fmt(G.money), R, 66, `800 30px ${F}`, '#7dff6a', 'right');
  const bar = (y, v, c) => { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(R - 180, y, 180, 9); ctx.fillStyle = c; ctx.fillRect(R - 180, y, 180 * clamp(v, 0, 1), 9); };
  bar(78, player.hp / 100, '#ff4d5e'); if (player.armor > 0) bar(91, player.armor / 100, '#4fa3ff');
  const s = G.stars(), blink = !G.seen && Math.floor(now * 3) % 2;
  for (let i = 0; i < 5; i++) txt('★', R - i * 28, 130, `800 28px ${F}`, 4 - i < s ? (blink ? 'rgba(255,201,60,.35)' : '#ffc93c') : 'rgba(255,255,255,.2)', 'right');
  const w = WEAP[player.wp], am = player.ammo[player.wp];
  txt(`${w.name}${w.melee ? '' : '   ' + (am === Infinity ? '∞' : am)}`, R, 160, `500 17px ${F}`, '#fff', 'right');
  if (player.car) {
    const c = player.car;
    const sy = TOUCH ? 222 : H - 44, sx = TOUCH ? 158 : R; // sur tactile : à gauche, loin des boutons
    txt(`${Math.round(carSpeed(c) * .36)} km/h`, sx, sy, `800 26px ${F}`, '#fff', 'right');
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(sx - 140, sy + 12, 140, 8); ctx.fillStyle = c.hp < c.maxHp * .3 ? '#ff4d5e' : '#ffc93c'; ctx.fillRect(sx - 140, sy + 12, 140 * clamp(c.hp / c.maxHp, 0, 1), 8);
  }
  if (G.mission) {
    const m = G.mission;
    txt(m.title, W / 2, 34, `800 22px ${F}`, '#ffc93c', 'center');
    txt(m.obj, W / 2, 60, `500 17px ${F}`, '#fff', 'center');
    if (m.time != null) txt(mm2(Math.max(0, m.time)), W / 2, 88, `800 22px ${F}`, m.time < 10 ? '#ff4d5e' : '#fff', 'center');
  } else if (storyStep()) txt(`★ Histoire : va voir ${CONTACTS[storyStep().who].name}`, W / 2, 32, `600 16px ${F}`, '#ffc93c', 'center');
  let y = H - 34;
  if (G.prompt) { ctx.font = `500 17px ${F}`; const tw = ctx.measureText(G.prompt).width + 28; ctx.fillStyle = 'rgba(10,12,20,.8)'; rr(W / 2 - tw / 2, y - 22, tw, 32, 8); ctx.fill(); txt(G.prompt, W / 2, y, `500 17px ${F}`, '#ffc93c', 'center'); y -= 40; }
  for (const n of [...G.notes].reverse()) { txt(n.s, W / 2, y, `500 16px ${F}`, `rgba(255,255,255,${Math.min(1, n.t)})`, 'center'); y -= 24; }
  if (G.hold.time > 0 && !G.hold.t.robbed) txt('BRAQUAGE…  ' + '■'.repeat(Math.ceil(G.hold.time / .6 * 6)), W / 2, H * .62 - 32, `800 22px ${F}`, '#ffc93c', 'center');
  if (G.bustT > 0) txt('ARRESTATION…  ' + '■'.repeat(Math.ceil(G.bustT / 1.2 * 6)), W / 2, H * .62, `800 22px ${F}`, '#4fa3ff', 'center');
  if (G.toastT > 0) {
    ctx.globalAlpha = Math.min(1, G.toastT);
    txt(G.toastA, W / 2, H * .3, `800 ${clamp(W / 16, 30, 54)}px ${F}`, '#ffc93c', 'center');
    if (G.toastB) txt(G.toastB, W / 2, H * .3 + 36, `500 20px ${F}`, '#fff', 'center');
    ctx.globalAlpha = 1;
  }
  if (G.zoneT > 0) { ctx.globalAlpha = Math.min(1, G.zoneT); if (TOUCH) txt(G.zone, W / 2, 118, `italic 800 20px ${F}`, '#fff', 'center'); else txt(G.zone, R, H - (player.car ? 84 : 26), `italic 800 26px ${F}`, '#fff', 'right'); ctx.globalAlpha = 1; }
  drawMinimap();
  if (G.dead > 0) { ctx.fillStyle = `rgba(${G.busted ? '20,30,80' : '80,0,10'},.45)`; ctx.fillRect(0, 0, W, H); txt(G.deadMsg, W / 2, H / 2, `800 ${clamp(W / 9, 50, 110)}px ${F}`, G.busted ? '#4fa3ff' : '#ff4d5e', 'center'); }
  if (G.map) drawBigMap();
  if (G.paused) {
    ctx.fillStyle = 'rgba(5,8,15,.8)'; ctx.fillRect(0, 0, W, H);
    txt('PAUSE', W / 2, H / 2 - 70, `800 56px ${F}`, '#ffc93c', 'center');
    const st = G.stats;
    [`Histoire : ${Math.min(G.story, STORY.length)}/${STORY.length}   Missions réussies : ${G.done}   Combats gagnés : ${G.fight}`, `Victimes : ${st.kills}   Policiers : ${st.cops}   Voitures volées : ${st.cars}`, `Paquets cachés : ${G.pk.length}/30`, '[P] reprendre   [M] carte   [N] son'].forEach((l, i) => txt(l, W / 2, H / 2 - 20 + i * 30, `500 18px ${F}`, '#fff', 'center'));
  }
}

// ---------- image ----------
function render() {
  now = performance.now() / 1000;
  if (R3.on) {
    render3D();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    if (G.rain) { ctx.strokeStyle = 'rgba(180,200,255,.35)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 160; i++) { const x = Math.random() * W, y = Math.random() * H; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14); } ctx.stroke(); }
    if (G.cine) drawCine(); else { drawHUD3(); drawHUD(); } return;
  }
  const sx = rand(-shake, shake), sy = rand(-shake, shake);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#2a6fa8'; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(cam.z, 0, 0, cam.z, W / 2 - cam.x * cam.z + sx, H / 2 - cam.y * cam.z + sy);
  view = { x0: cam.x - W / 2 / cam.z, y0: cam.y - H / 2 / cam.z, x1: cam.x + W / 2 / cam.z, y1: cam.y + H / 2 / cam.z };
  drawGround();
  drawWorldMarkers();
  drawWalls();
  for (const c of cars) if (inView(c.x, c.y)) drawCar(c);
  const vis = peds.filter(p => !p.car && inView(p.x, p.y));
  if (!player.car) vis.push(player);
  vis.sort((a, b) => (b.dead ? 1 : 0) - (a.dead ? 1 : 0) || a.y - b.y);
  for (const p of vis) drawStick(p);
  for (const g of grenades) { ctx.fillStyle = '#2b3a1f'; circ(g.x, g.y - 6, 4); ctx.fill(); }
  ctx.lineCap = 'round';
  for (const b of bullets) strokeSegs([[b.x - b.vx * .018, b.y - 12 - b.vy * .018, b.x, b.y - 12]], b.rocket ? '#ff8a2a' : '#ffe9a0', b.rocket ? 5 : 2);
  drawRoofs();
  drawTrees();
  for (const q of parts) { ctx.globalAlpha = clamp(q.life / q.max, 0, 1) * (q.smoke ? .5 : 1); ctx.fillStyle = q.col; circ(q.x, q.y, q.smoke ? q.s * (2 - q.life / q.max) : q.s); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const h of helis) drawHeli(h);
  drawObjective();
  drawLight(sx, sy);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const hr = G.time / 60;
  if (hr > 17.5 && hr < 20.5) { ctx.fillStyle = 'rgba(255,110,40,.08)'; ctx.fillRect(0, 0, W, H); }
  if (G.rain) { ctx.strokeStyle = 'rgba(180,200,255,.35)'; ctx.lineWidth = 1; ctx.beginPath(); for (let i = 0; i < 160; i++) { const x = Math.random() * W, y = Math.random() * H; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14); } ctx.stroke(); }
  drawHUD();
}
