// ===== Stick City — commandes tactiles (téléphone / tablette) =====
// Joystick flottant à gauche, glisser à droite pour la caméra, boutons qui simulent les touches du clavier.
if (TOUCH) {
  R3.noLock = true;
  const ui = document.getElementById('touch'), base = ui.querySelector('.joy'), knob = ui.querySelector('.knob');
  const leftZ = ui.querySelector('.zl'), rightZ = ui.querySelector('.zr');
  let joyId = null, ox = 0, oy = 0, lookId = null, lx = 0, ly = 0;
  const start = () => { initAudio(); };
  leftZ.addEventListener('pointerdown', e => {
    start(); joyId = e.pointerId; ox = e.clientX; oy = e.clientY; leftZ.setPointerCapture(e.pointerId);
    base.style.cssText = `display:block;left:${ox}px;top:${oy}px`; knob.style.transform = 'translate(-50%,-50%)';
  });
  leftZ.addEventListener('pointermove', e => {
    if (e.pointerId !== joyId) return;
    let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy), R = 55;
    if (d > R) { dx *= R / d; dy *= R / d; }
    joy.x = dx / R; joy.y = dy / R; knob.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
  });
  const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; base.style.display = 'none'; };
  leftZ.addEventListener('pointerup', joyEnd); leftZ.addEventListener('pointercancel', joyEnd);
  rightZ.addEventListener('pointerdown', e => { start(); lookId = e.pointerId; lx = e.clientX; ly = e.clientY; rightZ.setPointerCapture(e.pointerId); });
  rightZ.addEventListener('pointermove', e => {
    if (e.pointerId !== lookId) return;
    if (R3.on) look3((e.clientX - lx) * 1.8, (e.clientY - ly) * 1.8);
    lx = e.clientX; ly = e.clientY;
  });
  const lookEnd = e => { if (e.pointerId === lookId) lookId = null; };
  rightZ.addEventListener('pointerup', lookEnd); rightZ.addEventListener('pointercancel', lookEnd);
  // boutons : data-k = touche simulée ; tir / visée / arme ont leur propre effet
  for (const b of ui.querySelectorAll('button')) {
    const k = b.dataset.k;
    const down = e => {
      e.preventDefault(); start(); b.setPointerCapture(e.pointerId); b.classList.add('on');
      if (k === 'fire') { mouse.down = true; mouse.clicked = true; }
      else if (k === 'aim') view3.aim = true;
      else if (k === 'wpn') mouse.wheel += 1;
      else if (k === 'full') { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); } catch (_) {} }
      else { keys.add(k); pressed.add(k); }
    };
    const up = () => {
      b.classList.remove('on');
      if (k === 'fire') mouse.down = false; else if (k === 'aim') view3.aim = false; else keys.delete(k);
    };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
  // affiche seulement les boutons utiles à l'instant
  let lastState = '';
  setInterval(() => {
    const st = !G.started ? 'off' : player.car ? 'car' + (['taxi', 'police', 'ambulance'].includes(player.car.model) ? 'job' : '') : 'foot';
    if (st === lastState) return;
    lastState = st; ui.hidden = st === 'off'; ui.dataset.s = st;
  }, 200);
}
