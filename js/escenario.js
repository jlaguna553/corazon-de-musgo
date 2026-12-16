// ------------------------------------------------------------------
// Ruinas del Estanque · escenario 2D interactivo de Corazón de Musgo (v0.6)
// Motor propio en Canvas 2D: placa pintada + agua/cascada/luz por código,
// props Hunyuan3D→Blender, Emma 2D y visor GLB con Three.js.
// ------------------------------------------------------------------
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const W = 1280;
const H = 720;
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('No se pudo cargar ' + src));
    im.src = src;
  });
}

const G = {
  plan: null,
  imgs: {},
  props: [],
  mode: 'final',
  ready: false,
  time: 0,
  frame: 0,
  dt: 0.016,
  last: 0,
  statusT: 0,
  captionT: 0,
  walkData: null,
  glints: [],
  motes: [],
  petals: [],
  flies: [],
  dust: [],
};

const player = {
  x: 0,
  y: 0,
  nx: 0,
  ny: 0,
  target: null,
  moving: false,
  walk: 0,
  facing: 'front',
  flip: false,
  lastDirX: 0,
  speed: 122,
};

const keys = new Set();

// ------------------------------------------------------------------ carga
async function boot() {
  const canvas = $('stage-canvas');
  const ctx = canvas.getContext('2d');
  G.ctx = ctx;
  const off = document.createElement('canvas');
  off.width = W;
  off.height = H;
  G.wf = off;
  G.wctx = off.getContext('2d');

  try {
    const plan = await (await fetch('assets/escena_ruinas/escena_plan.json')).json();
    G.plan = plan;
    const imgMap = {
      base: 'assets/escena_ruinas/escena_base.jpg',
      blocking: 'assets/escena_ruinas/plano_grayblock.jpg',
      waterMask: 'assets/escena_ruinas/water_mask.png',
      walkmask: 'assets/escena_ruinas/walkmask.png',
      emmaFront: 'assets/escena_ruinas/emma_frente.png',
      emmaBack: 'assets/escena_ruinas/emma_espalda.png',
    };
    const propFiles = [...new Set(plan.props.map((p) => p.sprite))];
    const tasks = Object.entries(imgMap).map(async ([k, src]) => {
      G.imgs[k] = await loadImg(src);
    });
    for (const rel of propFiles) {
      tasks.push(loadImg('assets/escena_ruinas/' + rel).then((im) => { G.imgs['prop:' + rel] = im; }));
    }
    await Promise.all(tasks);

    // datos de walkmask a 640x360
    const wc = document.createElement('canvas');
    wc.width = 640;
    wc.height = 360;
    const wctx = wc.getContext('2d');
    wctx.drawImage(G.imgs.walkmask, 0, 0, 640, 360);
    G.walkData = wctx.getImageData(0, 0, 640, 360).data;

    // props de escena
    G.props = plan.props.map((p) => {
      const img = G.imgs['prop:' + p.sprite];
      const h = p.h * H;
      return { ...p, img, px: p.x * W, py: p.y * H, h, w: img.width * (h / img.height), alpha: 1, fade: 1 };
    });

    // posiciones iniciales de Emma sobre el sendero
    const candidates = [[0.44, 0.61], [0.42, 0.65], [0.40, 0.58], [0.52, 0.53], [0.36, 0.55], [0.60, 0.69], [0.77, 0.6]];
    let start = [0.44, 0.61];
    for (const c of candidates) {
      if (canStand(c[0] * W, c[1] * H)) { start = c; break; }
    }
    player.x = start[0] * W;
    player.y = start[1] * H;

    // partículas y destellos deterministas
    const rng = mulberry(8161);
    for (const pond of plan.water.ponds) {
      for (let i = 0; i < 22; i++) {
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(rng()) * 0.86;
        G.glints.push({ pond, ox: Math.cos(a) * r * 0.86, oy: Math.sin(a) * r * 0.82, ph: rng() * 6.28, sp: 1.2 + rng() * 2.2, size: 2 + rng() * 4.2 });
      }
    }
    for (let i = 0; i < 46; i++) {
      G.motes.push({ x: rng() * W, y: 130 + rng() * 520, ph: rng() * 6.28, sp: 0.3 + rng() * 0.8, r: 1.0 + rng() * 2.0, drift: 14 + rng() * 24, rise: 5 + rng() * 10, warm: rng() < 0.65 });
    }
    for (let i = 0; i < 24; i++) {
      G.petals.push({ x: rng() * W, y: rng() * H * 0.7, ph: rng() * 6.28, fall: 12 + rng() * 16, drift: 15 + rng() * 24, size: 3.2 + rng() * 3.4, gold: rng() < 0.72 });
    }
    for (let i = 0; i < 22; i++) {
      G.flies.push({ x: 60 + rng() * (W - 120), y: 220 + rng() * 400, ph: rng() * 6.28, sp: 0.4 + rng() * 0.9, range: 10 + rng() * 26, size: 5 + rng() * 5, teal: rng() < 0.55 });
    }
    for (let i = 0; i < 16; i++) {
      G.dust.push({ x: rng() * W, y: rng() * H * 0.65, ph: rng() * 6.28, r: 1 + rng() * 2.2 });
    }
    G.glowWarm = makeGlow(255, 214, 140);
    G.glowTeal = makeGlow(150, 240, 214);
    G.glowSoft = makeGlow(255, 245, 225);

    setupUI();
    G.walkUpdateData = null;
    G.ready = true;
    const params = new URLSearchParams(location.search);
    setMode(params.get('mode') || 'final', true);
    G.last = performance.now();
    requestAnimationFrame(loop);
    setTimeout(() => $('stage-loading').classList.add('hidden'), 220);
  } catch (err) {
    console.error(err);
    $('stage-loading').innerHTML = '<span style="max-width:80%;text-align:center">No se pudo cargar la escena: ' + String(err.message || err) + '</span>';
  }
}

function makeGlow(r, g, b) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, `rgba(${r},${g},${b},1)`);
  gr.addColorStop(0.28, `rgba(${r},${g},${b},0.55)`);
  gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
  x.fillStyle = gr;
  x.fillRect(0, 0, 64, 64);
  return c;
}

// ------------------------------------------------------------------ colisiones
function walkAtPx(x, y) {
  if (!G.walkData) return false;
  const mx = Math.floor((x / W) * 640);
  const my = Math.floor((y / H) * 360);
  if (mx < 2 || my < 2 || mx > 637 || my > 357) return false;
  return G.walkData[(my * 640 + mx) * 4 + 3] > 88;
}

function canStand(x, y) {
  if (!G.plan) return false;
  if (x < 30 || x > W - 30 || y < 40 || y > H - 14) return false;
  if (!walkAtPx(x, y)) return false;
  const nx = x / W;
  const ny = y / H;
  for (const ob of G.plan.obstacles || []) {
    const dx = (nx - ob.x) / ob.r;
    const dy = (ny - ob.y) / (ob.r * 0.78);
    if (dx * dx + dy * dy < 1.0) return false;
  }
  return true;
}

function tryMove(dx, dy) {
  const nx = player.x + dx;
  const ny = player.y + dy;
  if (canStand(nx, ny)) { player.x = nx; player.y = ny; return true; }
  if (canStand(nx, player.y)) { player.x = nx; return true; }
  if (canStand(player.x, ny)) { player.y = ny; return true; }
  return false;
}

// ------------------------------------------------------------------ UI
function setupUI() {
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });
  const soundBtn = $('btn-sound');
  soundBtn.addEventListener('click', toggleSound);

  const modal = $('model-modal');
  $('model-close').addEventListener('click', () => { modal.classList.add('hidden'); });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });
  document.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => setViewerAction(btn.dataset.action));
  });
  window.addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === '1') { setMode('concept'); return; }
    if (k === '2') { setMode('blocking'); return; }
    if (k === '3') { setMode('final'); return; }
    if (k === 'Escape') { $('model-modal').classList.add('hidden'); return; }
    if (['w', 'a', 's', 'd', 'W', 'A', 'S', 'D', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
      if (modesKey(k)) { keys.add(k); e.preventDefault(); }
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key));
  window.addEventListener('blur', () => keys.clear());

  const cv = $('stage-canvas');
  cv.addEventListener('pointerdown', (e) => {
    if (G.mode !== 'final') return;
    const rect = cv.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    if (canStand(x, y)) {
      player.target = { x, y };
      G.targetClick = { x, y, t: 0 };
    }
  });
}

const MODE_INFO = {
  concept: {
    sub: 'Concepto pintado · cámara 35° · 45°',
    caption: 'Concepto pintado · 4 ideas con la cámara de juego; la elegida es esta. (FLUX.1-schnell, respaldo de Nano Banana)',
  },
  blocking: {
    sub: 'Plano en metros · blocking en grises',
    caption: 'Plano en metros y bloqueo: 26 × 14,6 m · terrazas +2,2 / +1,2 / 0 / −0,4 m · cámara 35° / 45° / FOV 15°.',
  },
  final: {
    sub: 'El Jardín que Recuerda · 26 × 14,6 m',
    caption: 'Escena final: placa pintada + agua, cascada, luz, partículas y props Hunyuan3D animados por código.',
  },
};

function setMode(mode, silent = false) {
  if (!G.ready || !MODE_INFO[mode]) return;
  G.mode = mode;
  document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
  $('hud-sub').textContent = MODE_INFO[mode].sub;
  const cap = $('hud-caption');
  cap.textContent = MODE_INFO[mode].caption;
  cap.classList.add('is-on');
  clearTimeout(G.captionTimer);
  G.captionTimer = setTimeout(() => cap.classList.remove('is-on'), 5200);
  const status = $('hud-status');
  if (mode === 'final') {
    status.textContent = 'Emma en el claro · muévete con WASD o toca el suelo.';
    player.target = null;
  } else if (mode === 'concept') {
    status.textContent = 'Etapa 01 del flujo · concepto pintado del diorama.';
    keys.clear();
  } else {
    status.textContent = 'Etapa 02 del flujo · plano en metros y formas grises.';
    keys.clear();
  }
  if (!silent) refreshSoundLabel();
}

function modesKey(k) {
  return G.mode === 'final';
}

// ------------------------------------------------------------------ audio ambiental
let AC = null;
let ambient = null;

function toggleSound() {
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      const len = AC.sampleRate * 3;
      const buf = AC.createBuffer(1, len, AC.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
      const src = AC.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const lp = AC.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 620;
      const bp = AC.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1650;
      bp.Q.value = 0.55;
      const g1 = AC.createGain();
      g1.gain.value = 0.26;
      const g2 = AC.createGain();
      g2.gain.value = 0.06;
      const master = AC.createGain();
      master.gain.value = 0.55;
      src.connect(lp).connect(g1).connect(master);
      src.connect(bp).connect(g2).connect(master);
      // pad cálido suave
      const osc = AC.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 146.83;
      const osc2 = AC.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.value = 220;
      const og = AC.createGain();
      og.gain.value = 0.016;
      osc.connect(og);
      osc2.connect(og);
      og.connect(master);
      master.connect(AC.destination);
      src.start();
      osc.start();
      osc2.start();
      ambient = { master, src, osc, osc2, on: true };
    } else if (AC.state === 'suspended') {
      AC.resume();
      ambient.on = true;
    } else {
      if (ambient.on) { AC.suspend(); ambient.on = false; } else { AC.resume(); ambient.on = true; }
    }
  } catch (err) {
    console.warn('audio', err);
  }
  refreshSoundLabel();
}

function refreshSoundLabel() {
  const b = $('btn-sound');
  if (!b) return;
  const on = AC && ambient && ambient.on && AC.state === 'running';
  b.textContent = on ? 'Sonido · sí' : 'Sonido';
  b.classList.toggle('is-active', !!on);
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}

// ------------------------------------------------------------------ actualización
function update(dt) {
  if (G.mode !== 'final') return;
  let vx = 0;
  let vy = 0;
  if (keys.has('w') || keys.has('W') || keys.has('ArrowUp')) vy -= 1;
  if (keys.has('s') || keys.has('S') || keys.has('ArrowDown')) vy += 1;
  if (keys.has('a') || keys.has('A') || keys.has('ArrowLeft')) vx -= 1;
  if (keys.has('d') || keys.has('D') || keys.has('ArrowRight')) vx += 1;
  let moving = false;
  if (vx !== 0 || vy !== 0) {
    const l = Math.hypot(vx, vy) || 1;
    vx /= l;
    vy /= l;
    player.target = null;
    const ox = player.x;
    const oy = player.y;
    tryMove(vx * player.speed * dt, vy * player.speed * dt);
    moving = Math.hypot(player.x - ox, player.y - oy) > 0.05;
  } else if (player.target) {
    const dx = player.target.x - player.x;
    const dy = player.target.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 5) {
      player.target = null;
    } else {
      const step = Math.min(d, player.speed * 0.92 * dt);
      const ox = player.x;
      const oy = player.y;
      const ok = tryMove((dx / d) * step, (dy / d) * step);
      moving = Math.hypot(player.x - ox, player.y - oy) > 0.05;
      if (!ok) player.target = null;
    }
  }
  player.moving = moving;
  if (player.moving) player.walk += dt * 10.2;
  // orientación (frente/espalda) y espejo
  if (player.moving) {
    if (vx !== 0 || vy !== 0) {
      if (Math.abs(vx) > Math.abs(vy) * 0.75) player.flip = vx < 0;
      else if (vy < 0) { player.facing = 'back'; player.flip = false; }
      else { player.facing = 'front'; player.flip = false; }
      if (Math.abs(vx) > Math.abs(vy) * 0.75) player.facing = player.lastDirX < 0 ? 'front' : 'front';
      player.lastDirX = vx;
    }
  }
  // Si se pulsa solo izquierda/derecha, alternar frente/espalda según último eje vertical
  if (player.moving && vx !== 0 && Math.abs(vy) < 0.01) {
    player.facing = player._lastVert < 0 ? 'back' : 'front';
  }
  if (vy !== 0) player._lastVert = vy;

  // fade de props cuando Emma queda detrás
  for (const pr of G.props) {
    const behind = player.y < pr.y - 2 && player.y > pr.y - pr.h * 0.95 && Math.abs(player.x - pr.px) < pr.w * 0.46;
    const targetFade = behind ? 0.66 : 1;
    pr.fade += (targetFade - pr.fade) * Math.min(1, dt * 8);
  }
  if (G.targetClick) { G.targetClick.t += dt; if (G.targetClick.t > 0.9) G.targetClick = null; }
}

// ------------------------------------------------------------------ render
function loop(now) {
  if (!G.ready) return;
  const ts = now / 1000;
  let dt = ts - (G.last / 1000);
  G.last = now;
  if (!isFinite(dt) || dt <= 0) dt = 0.016;
  dt = Math.min(dt, 0.05);
  G.dt = dt;
  G.time += dt;
  G.frame++;
  const t = G.time;

  update(dt);
  draw(t);

  G.statusT -= dt;
  if (G.statusT <= 0) {
    G.statusT = 0.25;
    updateStatus();
  }
  requestAnimationFrame(loop);
}

function updateStatus() {
  if (!G.ready) return;
  const el = $('hud-status');
  if (G.mode === 'final') {
    const mx = ((player.x / W) * G.plan.meters.width).toFixed(1).replace('.', ',');
    const my = ((1 - player.y / H) * G.plan.meters.height).toFixed(1).replace('.', ',');
    el.textContent = `Emma en el claro · ${mx} m / ${my} m · ${player.moving ? 'caminando' : 'en calma'}`;
  }
}

function draw(t) {
  const ctx = G.ctx;
  ctx.clearRect(0, 0, W, H);
  if (!G.ready) return;

  if (G.mode === 'concept') {
    ctx.drawImage(G.imgs.base, 0, 0, W, H);
    return;
  }
  if (G.mode === 'blocking') {
    ctx.drawImage(G.imgs.blocking, 0, 0, W, H);
    drawBlockingOverlay(ctx, t);
    return;
  }

  // 1) placa pintada
  ctx.drawImage(G.imgs.base, 0, 0, W, H);

  // 2) agua animada (destellos, vetas y brillos enmascarados)
  drawWater(ctx, t);
  // 3) cascada y espuma
  drawWaterfall(ctx, t);

  // 4) entidades ordenadas por profundidad (pies)
  const list = [];
  for (const pr of G.props) list.push({ y: pr.py, kind: 'prop', pr });
  list.push({ y: player.y, kind: 'player' });
  list.sort((a, b) => a.y - b.y);
  for (const it of list) {
    if (it.kind === 'prop') drawProp(ctx, it.pr, t);
    else drawPlayer(ctx, t);
  }

  // 5) marcador de destino
  if (player.target && G.targetClick) {
    const k = clamp(1 - G.targetClick.t / 0.9, 0, 1);
    ctx.save();
    ctx.strokeStyle = `rgba(255,235,180,${0.55 * k})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(player.target.x, player.target.y, 20 + 20 * (1 - k), (20 + 20 * (1 - k)) * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 6) luz: rayos de sol, polvo, pétalos, luciérnagas
  drawRays(ctx, t);
  drawParticles(ctx, t);
  drawForegroundMood(ctx, t);
}

function drawBlockingOverlay(ctx, t) {
  ctx.save();
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = `rgba(255,205,120,${0.28 + 0.12 * Math.sin(t * 1.8)})`;
  const poly = G.plan.walk_polygon;
  ctx.beginPath();
  poly.forEach(([nx, ny], i) => {
    if (i === 0) ctx.moveTo(nx * W, ny * H);
    else ctx.lineTo(nx * W, ny * H);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // pin de Emma en su posición actual del plano
  const px = (player.x / W) * W;
  const py = (player.y / H) * H;
  const r = 10 + 2 * Math.sin(t * 4);
  ctx.fillStyle = 'rgba(255,224,150,0.9)';
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,12,0.9)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(10,16,18,0.8)';
  ctx.beginPath();
  ctx.arc(px, py, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ agua
function drawWater(ctx, t) {
  const w = G.wctx;
  const wf = G.wf;
  w.setTransform(1, 0, 0, 1, 0, 0);
  w.clearRect(0, 0, W, H);
  w.globalCompositeOperation = 'source-over';
  w.save();
  const ponds = G.plan.water.ponds;
  for (const pond of ponds) {
    const cx = pond.x * W;
    const cy = pond.y * H;
    const rx = pond.rx * W;
    const ry = pond.ry * H;
    for (let k = 0; k < 4; k++) {
      const ph = t * 0.55 + k * 1.37 + pond.x * 9;
      const yy = cy - ry * 0.45 + ((Math.sin(ph) * 0.5 + 0.5) * ry * 0.9);
      const xx = cx + Math.sin(t * 0.42 + k * 1.1 + pond.x * 5) * rx * 0.28;
      w.strokeStyle = `rgba(205,255,248,${0.05 + 0.035 * Math.sin(t * 1.3 + k)})`;
      w.lineWidth = 1.6 + k * 0.4;
      w.beginPath();
      w.ellipse(xx, yy, rx * (0.45 - k * 0.035), ry * (0.16 - k * 0.01), 0, 0, Math.PI * 2);
      w.stroke();
    }
  }
  for (const g of G.glints) {
    const pond = g.pond;
    const cx = pond.x * W;
    const cy = pond.y * H;
    const rx = pond.rx * W;
    const ry = pond.ry * H;
    const gx = cx + g.ox * rx + Math.sin(t * 0.6 + g.ph) * 6;
    const gy = cy + g.oy * ry + Math.cos(t * 0.5 + g.ph) * 3;
    const sw = (Math.sin(t * g.sp + g.ph) * 0.5 + 0.5);
    const a = Math.pow(sw, 2) * 0.55;
    if (a > 0.02) {
      w.fillStyle = `rgba(235,255,250,${a})`;
      w.beginPath();
      w.ellipse(gx, gy, g.size * (0.5 + sw), g.size * 0.34, -0.2, 0, Math.PI * 2);
      w.fill();
    }
  }
  // barrido de luz diagonal
  const sw = 0.5 + 0.5 * Math.sin(t * 0.3);
  const gr = w.createLinearGradient(W * (sw * 0.8 - 0.1), 0, W * (sw * 0.8 + 0.45), H);
  gr.addColorStop(0, 'rgba(210,255,246,0)');
  gr.addColorStop(0.5, `rgba(210,255,246,${0.06 + 0.03 * Math.sin(t * 0.5)})`);
  gr.addColorStop(1, 'rgba(210,255,246,0)');
  w.fillStyle = gr;
  w.fillRect(0, 0, W, H);
  w.restore();
  // máscara de agua
  w.save();
  w.globalCompositeOperation = 'destination-in';
  w.drawImage(G.imgs.waterMask, 0, 0, W, H);
  w.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.95;
  ctx.drawImage(wf, 0, 0);
  ctx.restore();
}

// ------------------------------------------------------------------ cascada
function drawWaterfall(ctx, t) {
  const poly = G.plan.water.waterfall_poly.map(([nx, ny]) => [nx * W, ny * H]);
  const topY = Math.min(...poly.map((p) => p[1]));
  const botY = Math.max(...poly.map((p) => p[1]));
  const topX0 = 0.128 * W;
  const topX1 = 0.158 * W;
  ctx.save();
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  // velo de agua
  const vg = ctx.createLinearGradient(0, topY, 0, botY);
  vg.addColorStop(0, 'rgba(205,245,255,0.30)');
  vg.addColorStop(0.6, 'rgba(190,240,250,0.20)');
  vg.addColorStop(1, 'rgba(240,252,255,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0.11 * W, topY - 4, 0.085 * W, botY - topY + 12);
  // chorros y espuma moviéndose
  for (let s = 0; s < 7; s++) {
    const fx = lerp(topX0, topX1, (s + 0.5) / 7);
    for (let k = 0; k < 12; k++) {
      const f = ((t * (0.55 + s * 0.035) + k / 12 + s * 0.173) % 1 + 1) % 1;
      const y = lerp(topY, botY, f);
      const x = lerp(topX0, topX1, f * 0.45) + (fx - lerp(topX0, topX1, 0.5)) * (1 - f * 0.25) + Math.sin(t * 6 + k * 1.3 + s * 1.7) * 2.6;
      const a = 0.30 + 0.38 * Math.sin(f * Math.PI) * (0.65 + 0.35 * Math.sin(t * 8 + k));
      ctx.strokeStyle = `rgba(238,252,255,${a})`;
      ctx.lineWidth = 1.6 + (s % 3) * 0.7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(t * 5 + k + s) * 1.5, y + 10 + 6 * (s % 2));
      ctx.stroke();
    }
  }
  ctx.restore();

  // espuma y niebla en la base (aditivo)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const bx = 0.176 * W;
  const by = 0.478 * H;
  const mist = ctx.createRadialGradient(bx, by, 2, bx, by, 150);
  mist.addColorStop(0, `rgba(210,248,255,${0.22 + 0.06 * Math.sin(t * 2.4)})`);
  mist.addColorStop(0.5, 'rgba(170,230,240,0.08)');
  mist.addColorStop(1, 'rgba(150,220,235,0)');
  ctx.fillStyle = mist;
  ctx.beginPath();
  ctx.ellipse(bx, by, 150, 92, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let k = 0; k < 18; k++) {
    const a = t * (0.5 + (k % 4) * 0.14) + k * 1.9;
    const rx = 104 + Math.sin(t * 1.8 + k) * 22;
    const ry = 50 + Math.sin(t * 2.2 + k * 2) * 12;
    const x = bx + Math.cos(a) * rx * (0.45 + (k % 3) * 0.15);
    const y = by - 4 + Math.sin(a * 1.4 + k) * ry * 0.5;
    const s = 4 + (k % 4) * 3 + 2 * Math.sin(t * 5 + k);
    ctx.fillStyle = `rgba(240,253,255,${0.22 + 0.20 * Math.sin(t * 3 + k * 1.3)})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, s), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ props y Emma
function drawProp(ctx, pr, t) {
  // sombra suave
  ctx.save();
  ctx.translate(pr.px, pr.py - 2);
  ctx.scale(1, 0.34);
  const sg = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(12, pr.w * 0.42));
  sg.addColorStop(0, 'rgba(4,9,8,0.44)');
  sg.addColorStop(0.7, 'rgba(4,9,8,0.16)');
  sg.addColorStop(1, 'rgba(4,9,8,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(12, pr.w * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = clamp(pr.fade, 0.3, 1);
  if ('filter' in ctx) {
    ctx.filter = 'saturate(0.93) brightness(1.0)';
  }
  ctx.drawImage(pr.img, pr.px - pr.w / 2, pr.py - pr.h, pr.w, pr.h);
  ctx.restore();

  // luz del farol
  if (pr.id.startsWith('farol')) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lx = pr.px + pr.w * 0.16;
    const ly = pr.py - pr.h * 0.69;
    const fl = 0.78 + 0.14 * Math.sin(t * 7 + pr.px * 0.02) + 0.06 * Math.sin(t * 13 + pr.px);
    ctx.globalAlpha = 0.42 * fl;
    const size = 170 * fl;
    ctx.drawImage(G.glowWarm, lx - size / 2, ly - size / 2, size, size);
    ctx.restore();
  }
  if (pr.id === 'brasero') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lx = pr.px;
    const ly = pr.py - pr.h * 0.82;
    const fl = 0.8 + 0.2 * Math.sin(t * 9 + 1.2);
    ctx.globalAlpha = 0.36 * fl;
    const size = 88 * fl;
    ctx.drawImage(G.glowWarm, lx - size / 2, ly - size / 2, size, size);
    ctx.restore();
  }
  if (pr.id === 'arbol_aurora') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.14 + 0.03 * Math.sin(t * 1.1);
    const lx = pr.px + 4;
    const ly = pr.py - pr.h * 0.74;
    const size = pr.w * 1.5;
    ctx.drawImage(G.glowWarm, lx - size / 2, ly - size / 2, size, size);
    ctx.restore();
  }
}

function drawPlayer(ctx, t) {
  const img = player.facing === 'back' ? G.imgs.emmaBack : G.imgs.emmaFront;
  const h = 118;
  const w = h * (img.width / img.height);
  const bob = player.moving ? Math.abs(Math.sin(player.walk)) * 3.2 : Math.sin(t * 1.7) * 1.1;
  const tilt = player.moving ? Math.sin(player.walk * 0.5) * 0.018 : 0;

  // sombra
  ctx.save();
  ctx.translate(player.x, player.y - 1);
  ctx.scale(1, 0.36);
  const sg = ctx.createRadialGradient(0, 0, 1, 0, 0, 26);
  sg.addColorStop(0, 'rgba(3,8,7,0.55)');
  sg.addColorStop(0.75, 'rgba(3,8,7,0.2)');
  sg.addColorStop(1, 'rgba(3,8,7,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // halo cálido de borde
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.16;
  ctx.drawImage(G.glowWarm, player.x - 62, player.y - h - 34, 124, 140);
  ctx.restore();

  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(tilt);
  if (player.flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h - bob, w, h);
  ctx.restore();
}

// ------------------------------------------------------------------ rayos, partículas y ambiente
function drawRays(ctx, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const sx = 0.923 * W;
  const sy = 0.06 * H;
  for (let k = 0; k < 5; k++) {
    const ang = Math.PI * 0.655 + k * 0.052 + Math.sin(t * 0.16 + k * 1.3) * 0.012;
    const len = 1420;
    const ex = sx + Math.cos(ang) * len;
    const ey = sy + Math.sin(ang) * len;
    const nx = Math.cos(ang + Math.PI / 2);
    const ny = Math.sin(ang + Math.PI / 2);
    const w0 = 12 + k * 9;
    const w1 = 110 + k * 46;
    const gr = ctx.createLinearGradient(sx, sy, ex, ey);
    const a = 0.085 + 0.028 * Math.sin(t * 0.55 + k * 1.4);
    gr.addColorStop(0, `rgba(255,226,166,${a})`);
    gr.addColorStop(0.55, 'rgba(255,216,144,0.028)');
    gr.addColorStop(1, 'rgba(255,216,144,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.moveTo(sx + nx * w0, sy + ny * w0);
    ctx.lineTo(ex + nx * w1, ey + ny * w1);
    ctx.lineTo(ex - nx * w1, ey - ny * w1);
    ctx.lineTo(sx - nx * w0, sy - ny * w0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // polvillo dorado alrededor del sol
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.42 + 0.12 * Math.sin(t * 1.1);
  const gs = 380 + 24 * Math.sin(t * 0.8);
  ctx.drawImage(G.glowWarm, sx - gs / 2, sy - gs / 2, gs, gs);
  ctx.restore();
}

function drawParticles(ctx, t) {
  // polvo flotante
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const d of G.dust) {
    const x = (d.x + Math.sin(t * 0.24 + d.ph) * 26 + t * 4) % W;
    const y = d.y + Math.sin(t * 0.4 + d.ph) * 14;
    const a = 0.10 + 0.10 * (0.5 + 0.5 * Math.sin(t * 0.9 + d.ph));
    const s = d.r * 10;
    ctx.globalAlpha = a;
    ctx.drawImage(G.glowSoft, x - s / 2, y - s / 2, s, s);
  }
  ctx.restore();

  // motas cálidas y frías
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const m of G.motes) {
    let y = m.y - ((t * m.rise * m.sp) % 230);
    if (y < 70) y += 230;
    const x = m.x + Math.sin(t * 0.55 * m.sp + m.ph) * m.drift + Math.sin(t * 0.2 + m.ph * 2) * 8;
    const a = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.4 * m.sp + m.ph));
    const s = m.r * 12;
    ctx.globalAlpha = a;
    ctx.drawImage(m.warm ? G.glowWarm : G.glowTeal, x - s / 2, y - s / 2, s, s);
  }
  ctx.restore();

  // pétalos / hojas doradas
  for (const p of G.petals) {
    const x = ((p.x - t * p.drift + Math.sin(t * 0.7 + p.ph) * 26) % (W + 80) + (W + 80)) % (W + 80) - 40;
    const y = ((p.y + t * p.fall + Math.sin(t * 0.9 + p.ph) * 18) % (H * 0.9));
    const rot = t * 0.9 + p.ph;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = p.gold ? 'rgba(255,210,120,0.78)' : 'rgba(250,238,196,0.65)';
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size, p.size * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // luciérnagas
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const f of G.flies) {
    const x = f.x + Math.sin(t * 0.42 * f.sp + f.ph) * f.range;
    const y = f.y + Math.cos(t * 0.55 * f.sp + f.ph * 1.7) * f.range * 0.55;
    const blink = Math.max(0, Math.sin(t * (1.2 + f.sp) + f.ph));
    const a = 0.15 + 0.75 * Math.pow(blink, 2);
    const s = f.size * (5 + 5 * blink);
    ctx.globalAlpha = a;
    ctx.drawImage(f.teal ? G.glowTeal : G.glowWarm, x - s / 2, y - s / 2, s, s);
  }
  ctx.restore();
}

function drawForegroundMood(ctx, t) {
  // Cálido velo general muy suave
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  const g = ctx.createRadialGradient(0.9 * W, 0.1 * H, 40, 0.9 * W, 0.1 * H, 900);
  g.addColorStop(0, 'rgba(255,206,130,0.24)');
  g.addColorStop(0.6, 'rgba(255,190,110,0.05)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  // Viñeta suave
  ctx.save();
  const vg = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.35, W / 2, H * 0.48, H * 0.86);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(4,10,11,0.34)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ------------------------------------------------------------------ visor 3D (Three.js · emma.glb)
const V3 = {
  inited: false,
  open: false,
  renderer: null,
  scene: null,
  camera: null,
  model: null,
  mixer: null,
  actions: [],
  current: null,
  mode: 'idle',
  autoSpin: false,
  drag: false,
  lastX: 0,
  lastY: 0,
  zoom: 2.75,
  clock: null,
  clips: [],
  loading: false,
  failed: false,
};

function initViewer() {
  if (V3.inited) return;
  V3.inited = true;
  const canvas = $('viewer3d-canvas');
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    V3.renderer = renderer;
    V3.scene = new THREE.Scene();
    V3.camera = new THREE.PerspectiveCamera(31, 4 / 3, 0.05, 60);
    V3.camera.position.set(0, 0.95, 2.9);
    V3.camera.lookAt(0, 0.63, 0);
    V3.clock = new THREE.Clock();

    const hemi = new THREE.HemisphereLight(0xfff0d2, 0x1a3236, 1.25);
    V3.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe0ae, 2.4);
    key.position.set(2.2, 3.4, 2.4);
    V3.scene.add(key);
    const fill = new THREE.DirectionalLight(0x7fb8c8, 0.85);
    fill.position.set(-2.4, 1.2, -1.8);
    V3.scene.add(fill);
    const rim = new THREE.DirectionalLight(0xff9f74, 0.9);
    rim.position.set(0.4, 1.6, -2.6);
    V3.scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(1.05, 48),
      new THREE.MeshBasicMaterial({ color: 0x081315, transparent: true, opacity: 0.55 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    V3.scene.add(floor);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.72, 0.745, 48),
      new THREE.MeshBasicMaterial({ color: 0xd9b36f, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.002;
    V3.scene.add(ring);

    const status = $('viewer-status');
    status.textContent = 'Cargando models/emma.glb…';
    const loader = new GLTFLoader();
    loader.load(
      './models/emma.glb',
      (gltf) => {
        const model = gltf.scene;
        V3.model = model;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);
        const center = new THREE.Vector3();
        box.getCenter(center);
        const scale = 1.3 / Math.max(0.0001, size.y);
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        model.traverse((o) => {
          if (o.isMesh) {
            o.frustumCulled = false;
            if (o.material) {
              o.material.side = THREE.FrontSide;
              if ('envMapIntensity' in o.material) o.material.envMapIntensity = 0.8;
            }
          }
        });
        V3.scene.add(model);
        V3.clips = gltf.animations || [];
        V3.mixer = new THREE.AnimationMixer(model);
        V3.actions = V3.clips.map((clip) => {
          const action = V3.mixer.clipAction(clip);
          return { name: clip.name, clip, action };
        });
        const names = V3.actions.map((a) => a.name);
        status.textContent = names.length
          ? `Cargado · animaciones: ${names.join(', ')}`
          : 'Cargado · sin clips: giro y balanceo procedurales';
        setViewerAction('idle', true);
        V3.loading = false;
      },
      undefined,
      (err) => {
        console.warn('GLB load error', err);
        V3.failed = true;
        status.textContent = 'No se pudo cargar models/emma.glb; se muestra una ilustración de respaldo.';
        const wrap = $('viewer3d');
        if (!wrap.querySelector('img')) {
          const im = document.createElement('img');
          im.src = 'assets/escena_ruinas/proceso_emma.jpg';
          im.alt = 'Hoja de personaje de Emma';
          im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#0c1516;padding:14px;';
          wrap.appendChild(im);
        }
        V3.loading = false;
      }
    );

    // interacción: arrastrar para girar, rueda para zoom
    canvas.addEventListener('pointerdown', (e) => {
      V3.drag = true;
      V3.lastX = e.clientX;
      V3.lastY = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!V3.drag || !V3.model) return;
      const dx = e.clientX - V3.lastX;
      V3.model.rotation.y += dx * 0.012;
      V3.lastX = e.clientX;
      V3.lastY = e.clientY;
    });
    const endDrag = () => { V3.drag = false; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      V3.zoom = clamp(V3.zoom + e.deltaY * 0.0012, 1.8, 4.6);
    }, { passive: false });

    const ro = new ResizeObserver(() => resizeViewer());
    ro.observe($('viewer3d'));
    resizeViewer();
    V3.loading = true;
    animateViewer();
  } catch (err) {
    console.warn('visor 3D no disponible', err);
    V3.failed = true;
    $('viewer-status').textContent = 'WebGL no disponible en este navegador.';
  }
}

function resizeViewer() {
  if (!V3.renderer) return;
  const el = $('viewer3d');
  const w = Math.max(100, el.clientWidth);
  const h = Math.max(100, el.clientHeight);
  V3.renderer.setSize(w, h, false);
  V3.camera.aspect = w / h;
  V3.camera.updateProjectionMatrix();
}

function setViewerAction(action, silent = false) {
  V3.mode = action;
  V3.autoSpin = action === 'spin';
  document.querySelectorAll('[data-action]').forEach((b) => b.classList.toggle('is-active', b.dataset.action === action));
  if (V3.model && action === 'spin') {
    // deja el giro automático
  }
  if (!V3.mixer) return;
  const pick = (re) => V3.actions.find((a) => re.test(a.name));
  let target = null;
  if (action === 'walk') target = pick(/walk|run|camin|corr/i) || V3.actions[1] || V3.actions[0];
  else if (action === 'idle') target = pick(/idle|breath|stand|espera/i) || V3.actions[0];
  if (target && target.action !== V3.current) {
    if (V3.current) V3.current.fadeOut(0.2);
    target.action.reset().fadeIn(0.22).play();
    V3.current = target.action;
  } else if (target && !target.action.isRunning()) {
    target.action.reset().fadeIn(0.2).play();
  }
}

function animateViewer() {
  if (!V3.renderer) return;
  requestAnimationFrame(animateViewer);
  const modal = $('model-modal');
  if (modal.classList.contains('hidden')) return;
  if (!modal.classList.contains('hidden') && !V3._wasOpen) {
    V3._wasOpen = true;
    resizeViewer();
  }
  if (modal.classList.contains('hidden')) V3._wasOpen = false;
  const dt = Math.min(0.05, V3.clock.getDelta());
  const t = performance.now() / 1000;
  if (V3.mixer) V3.mixer.update(dt);
  if (V3.model) {
    if (V3.autoSpin) V3.model.rotation.y += dt * 0.8;
    else if (!V3.drag) {
      // pequeño balanceo al volver a idle
      if (V3.mode === 'idle' && V3.clips.length === 0) V3.model.position.y += 0;
    }
    if (V3.mode === 'walk' && V3.actions.length === 0) V3.model.position.y = 0.035 * Math.abs(Math.sin(t * 8));
    else if (V3.actions.length === 0) V3.model.position.y = 0.012 * Math.sin(t * 1.8);
  }
  const z = V3.zoom || 2.9;
  V3.camera.position.z = lerp(V3.camera.position.z, z, 0.12);
  V3.camera.position.y = lerp(V3.camera.position.y, 0.95, 0.12);
  V3.camera.lookAt(0, 0.63, 0);
  V3.renderer.render(V3.scene, V3.camera);
}

// abrir modal desde botón del HUD (se añade aquí para no tocar el HTML con lógica)
function openViewer() {
  const modal = $('model-modal');
  modal.classList.remove('hidden');
  if (!V3.inited) initViewer();
  else resizeViewer();
}
window.__escena = {
  G, player, setMode, openViewer, canStand, V3,
  // Hook de pruebas: avanza la simulación de forma determinista (sin depender de rAF)
  tick(frames = 1, dt = 1 / 60) {
    for (let i = 0; i < frames; i++) { update(dt); G.time += dt; }
    draw(G.time);
  },
};

// botón del visor junto al de sonido
document.addEventListener('DOMContentLoaded', () => {
  const actions = document.querySelector('.hud-actions');
  if (actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'btn-model3d';
    b.className = 'chip-btn';
    b.textContent = 'Ver modelo 3D';
    b.addEventListener('click', openViewer);
    actions.appendChild(b);
  }
  boot();
});
