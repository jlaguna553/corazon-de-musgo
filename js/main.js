import { TAU, clamp, lerp, dist, dist2, angleDiff, easeOutCubic, easeOutQuad, roundRect, rgba } from './utils.js';
import { STORY } from './story.js';
import { SoundEngine } from './audio.js';
import { World, BIOMES } from './world.js';
import { Player, Crawler, Spitter, Boss } from './entities.js';
import { Renderer3D } from './render3d.js';

// Resolución lógica dinámica: se recalcula según el aspecto real de la ventana.
// En escritorio se mantiene cerca de 960x540; en móvil vertical u horizontal se
// busca que el HUD y los controles ocupen un tamaño legible a pantalla completa.
let W = 960;
let H = 540;
const SAVE_KEY = 'corazon-de-musgo-save-v1';
const MUTE_KEY = 'corazon-de-musgo-mute';
const RENDER_KEY = 'corazon-de-musgo-render';

function computeLogicalSize(vw, vh) {
  const aspect = vw / Math.max(1, vh);
  let coarse = false;
  try {
    coarse = window.matchMedia('(pointer: coarse)').matches;
  } catch (e) {
    coarse = false;
  }
  const touchish = coarse || (navigator.maxTouchPoints > 0 && Math.min(vw, vh) < 900);
  // Vertical (teléfono o ventana estrecha): el ancho lógico se acerca al ancho
  // CSS real para que HUD, personaje y botones tengan tamaño cómodo.
  if (aspect < 0.9) {
    const w0 = clamp(Math.round(vw / 1.0), 340, 480);
    return { W: w0, H: Math.round(w0 / aspect) };
  }
  // Móvil horizontal: pantalla llena con UI proporcionalmente mayor
  if (touchish && Math.min(vw, vh) < 900) {
    const h0 = clamp(Math.round(vh / 0.85), 360, 540);
    return { W: Math.round(h0 * aspect), H: h0 };
  }
  // Escritorio
  if (aspect >= 16 / 9) return { W: Math.round(540 * aspect), H: 540 };
  return { W: 960, H: Math.round(960 / aspect) };
}

function blob(ctx, x, y, r, col, a = 1) {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(0.55, rgba(col, a * 0.7));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    const size0 = computeLogicalSize(window.innerWidth || 1280, window.innerHeight || 720);
    W = size0.W;
    H = size0.H;
    this.canvas.width = W;
    this.canvas.height = H;
    this.W = W;
    this.H = H;

    this.state = 'loading';
    this.time = 0;
    this.playTime = 0;
    this.lastTs = 0;

    this.shakeAmt = 0;
    this.flash = 0;
    this.hitStop = 0;
    this.slowmo = 0;
    this.endingTimer = null;
    this.saveTimer = 12;

    this.cam = { x: 0, y: 0 };
    this.ambientWeights = [1, 0, 0, 0];
    this.currentRegion = null;

    this.ghosts = [];
    this.particles = [];
    this.floaters = [];
    this.pickups = [];
    this.projectiles = [];
    this.ringEffects = [];
    this.toasts = [];
    this.motes = [];
    this.raindrops = [];
    this.banner = null;

    this.enemies = [];
    this.boss = null;
    this.player = null;
    this.world = null;

    this.bossDefeated = false;
    this.arenaActive = false;
    this.bossFight = { active: false };
    this.flags = {};
    this.hintFlags = {};
    this.stats = { kills: 0, deaths: 0 };
    this.shardsCount = 0;
    this.checkpoint = { x: 0, y: 0 };

    // Códice, cine y sensaciones
    this.loreUnlocked = new Set();
    this.loreSelected = null;
    this.codexTab = 'all';
    this.codexReturn = 'title';
    this.cineReturn = 'title';
    this.mapReturn = 'paused';
    this.camLead = { x: 0, y: 0 };
    this.heartTimer = 0;
    this.whisperTimer = 0;
    this.whisperQueue = [];
    this.seenRegions = new Set();
    this.ensureStartLore();

    this.audio = new SoundEngine();
    this.muted = false;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch (e) {
      /* sin almacenamiento */
    }
    this.audio.muted = this.muted;

    this.input = {
      keys: new Set(),
      mouse: { x: W / 2, y: H / 2, active: false, lastMove: -99, down: false },
      attackHeld: false,
      dashPressed: false,
      joy: { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 },
      touch: { attack: false, idAttack: null },
      isTouch: false,
    };
    try {
      this.input.isTouch = window.matchMedia('(pointer: coarse)').matches;
    } catch (e) {
      /* ignore */
    }
    this.input.axisX = () => {
      const k = this.input.keys;
      let x = 0;
      if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
      if (this.input.joy.active) x += this.input.joy.dx;
      return clamp(x, -1, 1);
    };
    this.input.axisY = () => {
      const k = this.input.keys;
      let y = 0;
      if (k.has('KeyW') || k.has('ArrowUp')) y -= 1;
      if (k.has('KeyS') || k.has('ArrowDown')) y += 1;
      if (this.input.joy.active) y += this.input.joy.dy;
      return clamp(y, -1, 1);
    };

    this.dialogue = { pages: [], idx: 0, onClose: null };
    this.saved = this.readSave();
    this.lightCanvas = null;
    this.lightCtx = null;
    this.renderer3d = null;
    this.renderMode = '2d';
    this.skipCinema = false;
    try {
      const cp = new URLSearchParams(window.location.search);
      this.skipCinema = cp.get('skipcinema') === '1' || cp.get('cinema') === '0';
    } catch (e) {
      this.skipCinema = false;
    }
    this.cinema = { active: false, onDone: null, kind: null };
    try {
      const params = new URLSearchParams(window.location.search);
      const qp = params.get('render');
      const stored = localStorage.getItem(RENDER_KEY);
      const wanted = qp || stored || '2d';
      this.renderMode = wanted === '3d' ? '3d' : '2d';
    } catch (e) {
      this.renderMode = '2d';
    }

    this.frame = this.frame.bind(this);
    this.bindUI();
    this.bindInput();
    this.updateMuteButtons();
    document.getElementById('loading-text').textContent = 'Tejiendo Valdeluz…';
    setTimeout(() => this.initWorld(), 60);
  }

  // ------------------------------------------------------------------ setup
  bindUI() {
    const $ = (id) => document.getElementById(id);
    this.ui = {
      loading: $('loading'),
      title: $('title-screen'),
      intro: $('intro-screen'),
      dialogue: $('dialogue'),
      pause: $('pause-screen'),
      dead: $('dead-screen'),
      ending: $('ending-screen'),
      dlgTitle: $('dlg-title'),
      dlgText: $('dlg-text'),
      dlgHint: $('dlg-hint'),
      introTitle: $('intro-title'),
      introText: $('intro-text'),
      introHint: $('intro-hint'),
      endTitle: $('ending-title'),
      endText: $('ending-text'),
      endStats: $('ending-stats'),
      endThanks: $('ending-thanks'),
      btnContinue: $('btn-continue'),
      btnPauseMute: $('btn-pause-mute'),
      btnGfx: $('btn-gfx'),
      btnPauseGfx: $('btn-pause-gfx'),
      howCard: $('how-card'),
      cinema: $('cinema'),
      cinemaVideo: $('cinema-video'),
      btnSkipCinema: $('btn-skip-cinema'),
      cinemaLoading: $('cinema-loading'),
      codex: $('codex-screen'),
      codexCount: $('codex-count'),
      codexTabs: $('codex-tabs'),
      codexList: $('codex-list'),
      codexEntryCat: $('codex-entry-cat'),
      codexEntryTitle: $('codex-entry-title'),
      codexEntryText: $('codex-entry-text'),
      codexEntryHint: $('codex-entry-hint'),
      cine: $('cine-screen'),
      cineGrid: $('cine-grid'),
      map: $('map-screen'),
      mapCanvas: $('map-canvas'),
      mapProgress: $('map-progress'),
      mapLegend: $('map-legend'),
      mapRegions: $('map-regions'),
      btnPauseMap: $('btn-pause-map'),
    };
    $('btn-new').addEventListener('click', () => this.onNewClick());
    $('btn-continue').addEventListener('click', () => this.onContinueClick());
    $('btn-how').addEventListener('click', () => this.ui.howCard.classList.toggle('hidden'));
    $('btn-start').addEventListener('click', () => this.beginNewGame());
    $('btn-resume').addEventListener('click', () => this.resumeGame());
    $('btn-pause-mute').addEventListener('click', () => this.toggleMute());
    $('btn-quit').addEventListener('click', () => this.quitToTitle());
    $('btn-respawn').addEventListener('click', () => this.respawn());
    $('btn-dead-title').addEventListener('click', () => this.quitToTitle());
    $('btn-freeroam').addEventListener('click', () => this.freeRoam());
    $('btn-ending-title').addEventListener('click', () => this.quitToTitle());
    if (this.ui.btnGfx) this.ui.btnGfx.addEventListener('click', () => this.toggleRenderMode());
    if (this.ui.btnPauseGfx) this.ui.btnPauseGfx.addEventListener('click', () => this.toggleRenderMode());
    const on = (id, fn) => {
      const el = $(id);
      if (el) el.addEventListener('click', fn);
    };
    on('btn-codex', () => this.openCodex('title'));
    on('btn-cine', () => this.openCine('title'));
    on('btn-codex-close', () => this.closeCodex());
    on('btn-cine-close', () => this.closeCine());
    on('btn-pause-codex', () => this.openCodex('paused'));
    on('btn-pause-map', () => this.openMap('paused'));
    on('btn-map-close', () => this.closeMap());
    if (this.ui.map) this.ui.map.addEventListener('click', (e) => { if (e.target === this.ui.map) this.closeMap(); });
    if (this.ui.codex) this.ui.codex.addEventListener('click', (e) => { if (e.target === this.ui.codex) this.closeCodex(); });
    if (this.ui.cine) this.ui.cine.addEventListener('click', (e) => { if (e.target === this.ui.cine) this.closeCine(); });
    this.ui.btnSkipCinema.addEventListener('click', (e) => {
      e.stopPropagation();
      this.skipCinemaNow();
    });
    this.ui.cinemaVideo.addEventListener('click', () => this.skipCinemaNow());
    this.ui.cinemaVideo.addEventListener('playing', () => this.ui.cinemaLoading.classList.add('hidden'));
    this.ui.cinemaVideo.addEventListener('ended', () => this.finishCinema());
    this.ui.cinemaVideo.addEventListener('error', () => {
      if (this.cinema && this.cinema.active) this.finishCinema();
    });
    this.ui.cinemaVideo.addEventListener('stalled', () => {
      if (this.cinema && this.cinema.active) this.ui.cinemaLoading.classList.remove('hidden');
    });
    this.ui.dialogue.addEventListener('click', () => {
      if (this.state === 'dialogue') this.advanceDialogue();
    });
    window.addEventListener('beforeunload', () => {
      if (this.state === 'playing') this.save();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.save();
    });
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 150));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', () => this.onResize());
  }

  bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(k)) e.preventDefault();
      if (k === 'KeyM' && !e.repeat) {
        this.toggleMute();
        return;
      }
      if (k === 'KeyC' && !e.repeat) {
        if (this.state === 'codex') this.closeCodex();
        else if (this.state === 'title' || this.state === 'paused' || this.state === 'playing') this.toggleCodex();
        return;
      }
      if (k === 'Tab' && !e.repeat) {
        if (this.state === 'map') this.closeMap();
        else if (this.state === 'title' || this.state === 'paused' || this.state === 'playing') this.toggleMap();
        return;
      }
      if (this.state === 'codex') {
        if (k === 'Escape') this.closeCodex();
        return;
      }
      if (this.state === 'map') {
        if (k === 'Escape') this.closeMap();
        return;
      }
      if (this.state === 'cine') {
        if (k === 'Escape') this.closeCine();
        return;
      }
      if (this.state === 'cinema') {
        if ((k === 'Escape' || k === 'Enter' || k === 'Space' || k === 'KeyE') && !e.repeat) this.skipCinemaNow();
        return;
      }
      if (this.state === 'dialogue') {
        if ((k === 'KeyE' || k === 'Enter' || k === 'Space') && !e.repeat) this.advanceDialogue();
        return;
      }
      if (k === 'Escape' || k === 'KeyP') {
        if (!e.repeat) {
          if (this.state === 'playing') this.pauseGame();
          else if (this.state === 'paused') this.resumeGame();
        }
        return;
      }
      if (this.state !== 'playing') return;
      this.audio.ensure();
      if (e.repeat) {
        if (k === 'KeyE' || k === 'Enter') return;
      }
      this.input.keys.add(k);
      if (k === 'ShiftLeft' || k === 'ShiftRight' || k === 'KeyK') this.input.dashPressed = true;
      if ((k === 'KeyE' || k === 'Enter') && !e.repeat) this.interact();
    });
    window.addEventListener('keyup', (e) => {
      this.input.keys.delete(e.code);
    });
    window.addEventListener('blur', () => {
      this.input.keys.clear();
      this.input.mouse.down = false;
      this.input.touch.attack = false;
      this.input.joy.active = false;
      this.input.joy.dx = 0;
      this.input.joy.dy = 0;
    });

    const canvas = this.canvas;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      this.audio.ensure();
      // Tocar el minimapa abre el Mapa de Valdeluz (también en táctil)
      if (this.state === 'playing' && this.minimapRect) {
        const mp = this.toCanvas(e);
        const mr = this.minimapRect;
        if (mp.x >= mr.x && mp.x <= mr.x + mr.w && mp.y >= mr.y && mp.y <= mr.y + mr.h) {
          this.openMap('paused');
          e.preventDefault();
          return;
        }
      }
      if (e.pointerType === 'mouse') {
        if (e.button === 0) {
          this.updateMouse(e);
          this.input.mouse.down = true;
          this.input.mouse.active = true;
          this.input.mouse.lastMove = this.time;
        }
        return;
      }
      // táctil
      this.input.isTouch = true;
      if (this.state !== 'playing') return;
      const pt = this.toCanvas(e);
      for (const btn of this.touchButtons()) {
        if (Math.hypot(pt.x - btn.x, pt.y - btn.y) <= btn.r + 12) {
          if (btn.id === 'attack') {
            this.input.touch.attack = true;
            this.input.touch.idAttack = e.pointerId;
          } else if (btn.id === 'dash') {
            this.input.dashPressed = true;
          } else if (btn.id === 'interact') {
            this.interact();
          }
          e.preventDefault();
          return;
        }
      }
      if (pt.x < W * 0.58 && pt.y > H * 0.32 && !this.input.joy.active) {
        this.input.joy = { active: true, id: e.pointerId, ox: pt.x, oy: pt.y, dx: 0, dy: 0 };
        e.preventDefault();
      }
    });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        if (e.target !== canvas) return;
        this.updateMouse(e);
        if (Math.hypot(e.movementX || 0, e.movementY || 0) > 0 || !this.input.mouse.active) {
          this.input.mouse.active = true;
          this.input.mouse.lastMove = this.time;
        }
        return;
      }
      if (this.input.joy.active && e.pointerId === this.input.joy.id) {
        const pt = this.toCanvas(e);
        let dx = pt.x - this.input.joy.ox;
        let dy = pt.y - this.input.joy.oy;
        const m = Math.hypot(dx, dy);
        const max = 48;
        if (m > max) {
          dx = (dx / m) * max;
          dy = (dy / m) * max;
        }
        this.input.joy.dx = dx / max;
        this.input.joy.dy = dy / max;
        e.preventDefault();
      }
    });
    const endPointer = (e) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.input.mouse.down = false;
        return;
      }
      if (this.input.joy.active && e.pointerId === this.input.joy.id) {
        this.input.joy.active = false;
        this.input.joy.id = null;
        this.input.joy.dx = 0;
        this.input.joy.dy = 0;
      }
      if (this.input.touch.idAttack === e.pointerId) {
        this.input.touch.attack = false;
        this.input.touch.idAttack = null;
      }
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
  }

  onResize() {
    const size = computeLogicalSize(window.innerWidth || 1280, window.innerHeight || 720);
    if (size.W === W && size.H === H) return;
    W = size.W;
    H = size.H;
    this.W = W;
    this.H = H;
    this.canvas.width = W;
    this.canvas.height = H;
    if (this.lightCanvas) {
      this.lightCanvas.width = W;
      this.lightCanvas.height = H;
    }
    if (this.renderer3d) this.renderer3d.resize(W, H);
    this.motes = [];
    this.raindrops = [];
    this.toasts = [];
    if (this.world) {
      if (this.state === 'playing' && this.player) this.snapCamera();
      else {
        this.cam.x = clamp(this.cam.x, 0, Math.max(0, this.world.width - W));
        this.cam.y = clamp(this.cam.y, 0, Math.max(0, this.world.height - H));
      }
    }
  }

  toCanvas(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (W / Math.max(1, rect.width)),
      y: (e.clientY - rect.top) * (H / Math.max(1, rect.height)),
    };
  }

  updateMouse(e) {
    const pt = this.toCanvas(e);
    this.input.mouse.x = pt.x;
    this.input.mouse.y = pt.y;
  }

  touchButtons() {
    return [
      { id: 'attack', x: W - 92, y: H - 92, r: 44 },
      { id: 'dash', x: W - 176, y: H - 136, r: 32 },
      { id: 'interact', x: W - 66, y: H - 186, r: 27 },
    ];
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch (e) {
      /* ignore */
    }
    this.audio.ensure();
    this.audio.setMuted(this.muted);
    this.updateMuteButtons();
    if (this.state === 'playing') this.showToast(this.muted ? 'Sonido silenciado' : 'Sonido activado', 1.4);
  }

  updateMuteButtons() {
    if (this.ui && this.ui.btnPauseMute) {
      this.ui.btnPauseMute.textContent = `Sonido: ${this.muted ? 'silenciado' : 'activado'}`;
    }
  }

  // ------------------------------------------------------------------ mundo
  initWorld() {
    try {
      this.world = new World(20261215);
    } catch (err) {
      console.error(err);
      document.getElementById('loading-text').textContent = 'Error al generar Valdeluz: ' + err.message;
      return;
    }
    this.player = new Player(this.world.spawn.x, this.world.spawn.y);
    this.checkpoint = { x: this.world.spawn.x, y: this.world.spawn.y };
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = W;
    this.lightCanvas.height = H;
    this.lightCtx = this.lightCanvas.getContext('2d');
    if (this.renderMode === '3d') this.initRenderer3D();
    this.applyRenderModeUI();
    this.ui.loading.classList.add('hidden');
    this.enterTitle();
    requestAnimationFrame(this.frame);
  }

  initRenderer3D() {
    if (this.renderer3d) return true;
    try {
      this.renderer3d = new Renderer3D(this);
      return true;
    } catch (err) {
      console.warn('3D no disponible, se usará el modo 2D:', err);
      this.renderer3d = null;
      this.renderMode = '2d';
      return false;
    }
  }

  applyRenderModeUI() {
    const c3 = document.getElementById('scene3d');
    if (c3) c3.classList.toggle('hidden', this.renderMode !== '3d' || !this.renderer3d);
    this.updateGfxButtons();
  }

  updateGfxButtons() {
    const label = `Gráficos: ${this.renderMode === '3d' && this.renderer3d ? '3D' : '2D'}`;
    if (this.ui && this.ui.btnGfx) this.ui.btnGfx.textContent = label;
    if (this.ui && this.ui.btnPauseGfx) this.ui.btnPauseGfx.textContent = label;
  }

  setRenderMode(mode) {
    if (mode === '3d') {
      if (!this.initRenderer3D()) mode = '2d';
    }
    this.renderMode = mode;
    try {
      localStorage.setItem(RENDER_KEY, mode);
    } catch (e) {
      /* ignore */
    }
    this.applyRenderModeUI();
  }

  toggleRenderMode() {
    const next = this.renderMode === '3d' ? '2d' : '3d';
    this.setRenderMode(next);
    const real = this.renderMode === '3d' && this.renderer3d ? '3D (WebGL)' : '2D (Canvas)';
    if (this.state === 'playing') this.showToast(`Gráficos: ${real}`, 1.8);
  }

  enterTitle() {
    this.state = 'title';
    this.hideOverlays();
    this.ui.title.classList.remove('hidden');
    this.refreshTitle();
    this.enemies = [];
    this.boss = null;
    this.projectiles = [];
    this.pickups = [];
    this.ghosts = [];
    this.ringEffects = [];
    this.floaters = [];
    this.particles = [];
    this.toasts = [];
    this.banner = null;
    this.pendingIntro = false;
    this.endingTimer = null;
    this.camLead = { x: 0, y: 0 };
    this.whisperQueue = [];
    this.whisperTimer = 0;
    this.bossFight = { active: false };
    this.arenaActive = false;
    this.world.arenaActive = false;
    this.audio.setMood(0);
    if (this.player) {
      this.player = new Player(this.world.shrine.x - 54, this.world.shrine.y + 96);
      this.player.facing = 0.15;
      this.player.aim = 0.15;
    }
    this.cam.x = clamp(this.world.shrine.x - W / 2, 0, this.world.width - W);
    this.cam.y = clamp(this.world.shrine.y - H / 2 - 40, 0, this.world.height - H);
    this.ambientWeights = this.world.weightsAt(this.world.shrine.x, this.world.shrine.y);
    this.motes = [];
    this.raindrops = [];
  }

  refreshTitle() {
    this.saved = this.readSave();
    if (this.saved) {
      this.ui.btnContinue.classList.remove('hidden');
      const suffix = this.saved.bossDefeated ? ' · completado' : ` · ${(this.saved.shards || []).length}/16`;
      this.ui.btnContinue.textContent = 'Continuar' + suffix;
    } else {
      this.ui.btnContinue.classList.add('hidden');
    }
    this.updateMuteButtons();
  }

  readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || data.version !== 1 || !data.player) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  save() {
    if (!this.player || !this.world) return;
    if (!['playing', 'dead'].includes(this.state)) return;
    const data = {
      version: 1,
      player: { x: Math.round(this.player.x), y: Math.round(this.player.y), hp: Math.round(this.player.hp) },
      shards: this.world.shards.filter((s) => s.collected).map((s) => s.id),
      altars: this.world.altars.filter((a) => a.lit).map((a) => a.id),
      tablets: this.world.tablets.filter((t) => t.read).map((t) => t.id),
      bossDefeated: this.bossDefeated,
      checkpoint: this.checkpoint,
      stats: this.stats,
      playTime: Math.round(this.playTime),
      flags: this.flags,
      lore: Array.from(this.loreUnlocked || []),
      seenRegions: Array.from(this.seenRegions || []),
      lanterns: this.world ? this.world.lanterns.filter((l) => l.lit).map((l) => l.id) : [],
      savedAt: Date.now(),
    };
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (e) {
      /* almacenamiento no disponible */
    }
    this.saved = data;
  }

  hideOverlays() {
    const list = [this.ui.title, this.ui.intro, this.ui.dialogue, this.ui.pause, this.ui.dead, this.ui.ending, this.ui.codex, this.ui.cine, this.ui.map];
    for (const el of list) {
      if (el) el.classList.add('hidden');
    }
  }

  findAimAssist(p, ang, maxDist, maxDiff) {
    let best = null;
    let bestScore = 1e9;
    const consider = (t, assist = 1) => {
      if (!t || t.dead || (t.alive === false && t.maxHp !== undefined && t === this.boss)) return;
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > maxDist + (t.r || 0)) return;
      const diff = Math.abs(angleDiff(Math.atan2(dy, dx), ang));
      if (diff > maxDiff) return;
      const score = diff * 46 + d * 0.32 - (t === this.boss ? 10 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = { x: t.x, y: t.y, r: t.r || 20, assist, enemy: t };
      }
    };
    for (const e of this.enemies) if (!e.dead) consider(e, 1);
    if (this.boss && this.boss.active && this.boss.alive) consider(this.boss, 0.85);
    return best;
  }

  // ------------------------------------------------------------------ códice y cine
  ensureStartLore() {
    if (!this.loreUnlocked) this.loreUnlocked = new Set();
    for (const e of STORY.codex) if (e.unlock === 'start') this.loreUnlocked.add(e.id);
  }

  unlockLoreKey(key, announce = true) {
    if (!this.loreUnlocked) this.loreUnlocked = new Set();
    const added = [];
    for (const e of STORY.codex) {
      if (e.unlock === key && !this.loreUnlocked.has(e.id)) {
        this.loreUnlocked.add(e.id);
        added.push(e);
      }
    }
    if (added.length && announce && this.state === 'playing') {
      this.showToast(`✦ Códice: «${added[0].title}»`, 2.9);
      if (this.audio && this.audio.chime) this.audio.chime();
    }
    return added;
  }

  loreUnlockHint(entry) {
    const hints = {
      start: 'Disponible desde el principio.',
      shard4: 'Reúne 4 Esquirlas de Aurora.',
      shard8: 'Reúne 8 Esquirlas de Aurora.',
      shard12: 'Reúne 12 Esquirlas de Aurora.',
      shard16: 'Reúne las 16 Esquirlas de Aurora.',
      tablet1: 'Lee el monolito de la Pradera de Valdeluz.',
      tablet2: 'Lee el monolito del Brezal Violeta.',
      tablet3: 'Lee el monolito del Pastizal Dorado.',
      tablet4: 'Lee el monolito del Bosque Nocturno.',
      altar1: 'Enciende el primer Altar.',
      altar2: 'Enciende el segundo Altar.',
      altar3: 'Enciende el tercer Altar.',
      boss: 'Llega al claro del Guardián.',
      ending: 'Completa la travesía.',
    };
    return hints[entry.unlock] || 'Aún no recuperado.';
  }

  toggleCodex() {
    if (this.state === 'codex') this.closeCodex();
    else this.openCodex(this.state === 'title' ? 'title' : 'paused');
  }

  openCodex(returnTo = 'title') {
    if (returnTo === 'paused' && this.state === 'playing') this.pauseGame();
    if (returnTo === 'paused' && this.state !== 'paused') return;
    this.ensureStartLore();
    this.codexReturn = returnTo;
    this.ui.title.classList.add('hidden');
    this.ui.pause.classList.add('hidden');
    this.ui.codex.classList.remove('hidden');
    this.state = 'codex';
    this.input.keys.clear();
    this.input.mouse.down = false;
    this.input.attackHeld = false;
    if (this.audio.blip) this.audio.blip();
    this.renderCodex();
  }

  closeCodex() {
    if (this.state !== 'codex') return;
    this.ui.codex.classList.add('hidden');
    if (this.codexReturn === 'paused') {
      this.state = 'paused';
      this.ui.pause.classList.remove('hidden');
    } else {
      this.state = 'title';
      this.ui.title.classList.remove('hidden');
      this.refreshTitle();
    }
    if (this.audio.blip) this.audio.blip();
  }

  renderCodex() {
    const entries = STORY.codex;
    const unlocked = entries.filter((e) => this.loreUnlocked.has(e.id));
    if (this.ui.codexCount) this.ui.codexCount.textContent = `${unlocked.length} / ${entries.length}`;
    if (!this.codexTab) this.codexTab = 'all';
    const cats = ['all', ...STORY.codexCategories];
    this.ui.codexTabs.innerHTML = '';
    for (const c of cats) {
      const b = document.createElement('button');
      b.className = 'codex-tab' + (this.codexTab === c ? ' active' : '');
      b.textContent = c === 'all' ? 'Todas' : c;
      b.addEventListener('click', () => {
        this.codexTab = c;
        this.renderCodex();
      });
      this.ui.codexTabs.appendChild(b);
    }
    const list = entries.filter((e) => this.codexTab === 'all' || e.cat === this.codexTab);
    if (!list.find((e) => e.id === this.loreSelected)) {
      this.loreSelected = (list.find((e) => this.loreUnlocked.has(e.id)) || list[0] || entries[0]).id;
    }
    this.ui.codexList.innerHTML = '';
    for (const e of list) {
      const btn = document.createElement('button');
      const open = this.loreUnlocked.has(e.id);
      btn.className = 'codex-item' + (this.loreSelected === e.id ? ' active' : '') + (open ? '' : ' locked');
      btn.innerHTML = `<small>${e.cat}</small><span>${open ? e.title : '— por descubrir —'}</span>`;
      btn.addEventListener('click', () => {
        this.loreSelected = e.id;
        this.renderCodex();
        if (this.audio.blip) this.audio.blip();
      });
      this.ui.codexList.appendChild(btn);
    }
    const sel = entries.find((e) => e.id === this.loreSelected);
    if (sel) {
      const open = this.loreUnlocked.has(sel.id);
      this.ui.codexEntryCat.textContent = sel.cat;
      this.ui.codexEntryTitle.textContent = open ? sel.title : 'Entrada sin recuperar';
      this.ui.codexEntryText.textContent = open
        ? sel.text
        : 'La memoria aún duerme en algún rincón de Valdeluz. Escucha a las flores, lee las piedras y enciende los altares.';
      this.ui.codexEntryHint.textContent = open ? '' : `Cómo recuperarla: ${this.loreUnlockHint(sel)}`;
    }
  }

  openCine() {
    this.ui.title.classList.add('hidden');
    this.ui.cine.classList.remove('hidden');
    this.state = 'cine';
    this.renderCine();
    if (this.audio.blip) this.audio.blip();
  }

  closeCine() {
    if (this.state !== 'cine') return;
    this.ui.cine.classList.add('hidden');
    this.ui.title.classList.remove('hidden');
    this.state = 'title';
    this.refreshTitle();
    this.audio.startMusic();
    if (this.audio.blip) this.audio.blip();
  }

  renderCine() {
    if (!this.ui.cineGrid) return;
    const nums = ['I', 'II', 'III', 'IV'];
    this.ui.cineGrid.innerHTML = '';
    STORY.cinematics.forEach((c, i) => {
      const card = document.createElement('button');
      card.className = 'cine-card';
      card.innerHTML = `<div class="cine-num">${nums[i] || i + 1}</div><h3>${c.title}</h3><div class="cine-sub">${c.sub}</div><p>${c.blurb}</p><span class="cine-play">▸ Reproducir</span>`;
      card.addEventListener('click', () => {
        this.ui.cine.classList.add('hidden');
        this.audio.stopMusic();
        this.playCinema(
          c.kind,
          () => {
            this.audio.startMusic();
            this.state = 'cine';
            this.ui.cine.classList.remove('hidden');
            this.renderCine();
          },
          true
        );
      });
      this.ui.cineGrid.appendChild(card);
    });
  }

  lanternCount() {
    return this.world ? this.world.lanterns.filter((l) => l.lit).length : 0;
  }

  lanternMaxHpBonus() {
    const n = this.lanternCount();
    return n * 4 + (n >= 8 ? 16 : 0);
  }

  applyLanternVitals(heal = 0) {
    const p = this.player;
    if (!p) return;
    p.maxHp = 100 + this.lanternMaxHpBonus();
    if (heal > 0) p.hp = Math.min(p.maxHp, p.hp + heal);
    p.hp = Math.min(p.hp, p.maxHp);
  }

  onBossPhase(ph) {
    const info = STORY.bossPhases && STORY.bossPhases[ph - 1];
    if (!info) return;
    this.showToast(`Fase ${ph} · ${info.name}: ${info.hint}`, 5.0);
    if (this.boss) this.addFloater(this.boss.x, this.boss.y - 124, `FASE ${ph}`, '#ffcf8a', 28);
  }

  // ------------------------------------------------------------------ mapa de Valdeluz
  toggleMap() {
    if (this.state === 'map') this.closeMap();
    else this.openMap(this.state === 'title' ? 'title' : 'paused');
  }

  openMap(returnTo = 'paused') {
    if (returnTo === 'paused' && this.state === 'playing') this.pauseGame();
    if (returnTo === 'paused' && this.state !== 'paused') return;
    this.mapReturn = returnTo;
    this.ui.title.classList.add('hidden');
    this.ui.pause.classList.add('hidden');
    this.ui.codex.classList.add('hidden');
    this.ui.map.classList.remove('hidden');
    this.state = 'map';
    this.input.keys.clear();
    this.input.mouse.down = false;
    this.input.attackHeld = false;
    if (this.audio.blip) this.audio.blip();
    this.renderMap();
  }

  closeMap() {
    if (this.state !== 'map') return;
    this.ui.map.classList.add('hidden');
    if (this.mapReturn === 'title') {
      this.state = 'title';
      this.ui.title.classList.remove('hidden');
      this.refreshTitle();
    } else {
      this.state = 'paused';
      this.ui.pause.classList.remove('hidden');
    }
    if (this.audio.blip) this.audio.blip();
  }

  _mapIcon(ctx, kind, x, y, lit, time, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'shard') {
      const r = 4.6 * scale + (lit ? 0.7 * Math.sin(time * 4 + x) : 0);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = lit ? 'rgba(255,226,150,0.96)' : 'rgba(80,88,82,0.6)';
      ctx.strokeStyle = lit ? 'rgba(60,40,10,0.85)' : 'rgba(20,26,24,0.7)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
    } else if (kind === 'altar') {
      const r = 5 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = lit ? '#8ff0d4' : 'rgba(124,132,130,0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(12,20,18,0.85)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, TAU);
      ctx.fillStyle = lit ? '#fff4cf' : '#2a3232';
      ctx.fill();
    } else if (kind === 'tablet') {
      const r = 4.6 * scale;
      ctx.fillStyle = lit ? 'rgba(214,190,240,0.95)' : 'rgba(96,92,110,0.75)';
      ctx.strokeStyle = 'rgba(14,14,22,0.85)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-r * 0.72, -r, r * 1.44, r * 2);
      ctx.strokeRect(-r * 0.72, -r, r * 1.44, r * 2);
    } else if (kind === 'lantern') {
      const r = 4.8 * scale;
      if (lit) {
        ctx.globalAlpha = 0.32;
        ctx.beginPath();
        ctx.arc(0, 0, r * 2.1, 0, TAU);
        ctx.fillStyle = '#ffc86a';
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.25);
      ctx.quadraticCurveTo(r, -r * 0.2, r * 0.55, r);
      ctx.lineTo(-r * 0.55, r);
      ctx.quadraticCurveTo(-r, -r * 0.2, 0, -r * 1.25);
      ctx.closePath();
      ctx.fillStyle = lit ? '#ffd27a' : 'rgba(96,102,100,0.8)';
      ctx.fill();
      ctx.strokeStyle = lit ? '#7a4c16' : 'rgba(20,26,24,0.85)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    } else if (kind === 'gate') {
      ctx.strokeStyle = '#ffae8c';
      ctx.lineWidth = 2.2 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-5 * scale, -5 * scale);
      ctx.lineTo(5 * scale, 5 * scale);
      ctx.moveTo(5 * scale, -5 * scale);
      ctx.lineTo(-5 * scale, 5 * scale);
      ctx.stroke();
    } else if (kind === 'boss') {
      const r = 6 * scale + 0.7 * Math.sin(time * 5);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = '#ff6a52';
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,8,8,0.85)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#2a0c0c';
      ctx.beginPath();
      ctx.arc(-r * 0.34, -r * 0.12, r * 0.16, 0, TAU);
      ctx.arc(r * 0.34, -r * 0.12, r * 0.16, 0, TAU);
      ctx.fill();
    } else if (kind === 'shrine') {
      ctx.beginPath();
      ctx.arc(0, 0, 5.4 * scale, 0, TAU);
      ctx.fillStyle = 'rgba(255,246,214,0.95)';
      ctx.fill();
      ctx.strokeStyle = '#c97a3e';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (kind === 'player') {
      ctx.rotate(this.player ? this.player.aim + Math.PI / 2 : 0);
      ctx.beginPath();
      ctx.moveTo(0, -7.5 * scale);
      ctx.lineTo(5 * scale, 5 * scale);
      ctx.lineTo(0, 2.6 * scale);
      ctx.lineTo(-5 * scale, 5 * scale);
      ctx.closePath();
      ctx.fillStyle = '#fff6e2';
      ctx.fill();
      ctx.strokeStyle = '#b8323a';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawMapMarkers(ctx, mapX, mapY, mapW, mapH, big, time) {
    const w = this.world;
    const mx = (x) => mapX + (x / w.width) * mapW;
    const my = (y) => mapY + (y / w.height) * mapH;
    const s = big ? 1.55 : 0.82;
    if (big) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.font = '600 15px Georgia, "Times New Roman", serif';
      for (const b of BIOMES) {
        const bx = mx(b.cx * w.width);
        const by = my(b.cy * w.height);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(8,12,12,0.55)';
        ctx.strokeText(b.name.toUpperCase(), bx, by);
        ctx.fillStyle = 'rgba(255,246,226,0.78)';
        ctx.fillText(b.name.toUpperCase(), bx, by);
      }
      ctx.restore();
    }
    this._mapIcon(ctx, 'shrine', mx(w.shrine.x), my(w.shrine.y), true, time, s * 0.9);
    for (const sh of w.shards) this._mapIcon(ctx, 'shard', mx(sh.x), my(sh.y), !sh.collected, time, s);
    for (const a of w.altars) this._mapIcon(ctx, 'altar', mx(a.x), my(a.y), a.lit, time, s);
    for (const t of w.tablets) this._mapIcon(ctx, 'tablet', mx(t.x), my(t.y), t.read, time, s);
    for (const l of w.lanterns) this._mapIcon(ctx, 'lantern', mx(l.x), my(l.y), l.lit, time, s);
    if (w.barrierLocked && !this.arenaActive) this._mapIcon(ctx, 'gate', mx(w.gate.x), my(w.gate.y), true, time, s);
    if (!this.bossDefeated) {
      const bx = this.boss && this.arenaActive ? this.boss.x : w.arena.x;
      const by = this.boss && this.arenaActive ? this.boss.y : w.arena.y;
      this._mapIcon(ctx, 'boss', mx(bx), my(by), true, time, s);
    }
    if (this.player) this._mapIcon(ctx, 'player', mx(this.player.x), my(this.player.y), true, time, s);
    if (this.state === 'playing' || this.state === 'paused' || this.state === 'map') {
      const vx = mx(this.cam.x);
      const vy = my(this.cam.y);
      const vw = Math.min((W / w.width) * mapW, mapW);
      const vh = Math.min((H / w.height) * mapH, mapH);
      ctx.save();
      ctx.strokeStyle = big ? 'rgba(255,248,230,0.8)' : 'rgba(255,248,230,0.5)';
      ctx.lineWidth = big ? 2 : 1;
      ctx.strokeRect(clamp(vx, mapX, mapX + mapW - vw), clamp(vy, mapY, mapY + mapH - vh), vw, vh);
      ctx.restore();
    }
  }

  renderMap() {
    const cv = this.ui.mapCanvas;
    if (!cv) return;
    const w = this.world;
    const ctx = cv.getContext('2d');
    const Wc = cv.width;
    const Hc = cv.height;
    ctx.clearRect(0, 0, Wc, Hc);
    ctx.drawImage(w.miniBase, 0, 0, Wc, Hc);
    const vg = ctx.createRadialGradient(Wc / 2, Hc / 2, Hc * 0.35, Wc / 2, Hc / 2, Hc * 0.8);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4,8,8,0.5)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, Wc, Hc);
    const ax = (w.arena.x / w.width) * Wc;
    const ay = (w.arena.y / w.height) * Hc;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,150,120,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(ax, ay, (w.arena.r / w.width) * Wc, 0, TAU);
    ctx.stroke();
    ctx.restore();
    this._drawMapMarkers(ctx, 0, 0, Wc, Hc, true, this.time);

    const lanterns = w.lanterns.filter((l) => l.lit).length;
    const altars = w.altars.filter((a) => a.lit).length;
    const tablets = w.tablets.filter((t) => t.read).length;
    if (this.ui.mapProgress) {
      this.ui.mapProgress.innerHTML = `<b>${this.shardsCount}/16</b> Esquirlas · <b>${altars}/3</b> Altares<br><b>${tablets}/4</b> Monolitos · <b>${lanterns}/8</b> Faroles`;
    }
    if (this.ui.mapLegend) {
      const items = [
        ['dia', '#ffe28f', 'Esquirla'],
        ['dia', '#5c665e', 'Esquirla recogida'],
        ['dot', '#8ff0d4', 'Altar encendido'],
        ['dot', '#7c8482', 'Altar apagado'],
        ['sq', '#d6bef0', 'Monolito leído'],
        ['sq', '#5d5a6e', 'Monolito sin leer'],
        ['dot', '#ffd27a', 'Farol encendido'],
        ['dot', '#555f5f', 'Farol apagado'],
        ['dot', '#ff6a52', 'Guardián de Musgo'],
        ['dia', '#e9a27d', 'Barrera de espinas'],
        ['dot', '#fff6e2', 'Emma'],
        ['dot', '#ffe9b0', 'Santuario'],
      ];
      this.ui.mapLegend.innerHTML = items
        .map(([shape, col, label]) => {
          const style = shape === 'dia' ? `background:${col};transform:rotate(45deg)` : `background:${col}`;
          return `<span class="lg"><i class="${shape}" style="${style}"></i>${label}</span>`;
        })
        .join('');
    }
    if (this.ui.mapRegions) {
      const regions = [];
      for (let r = 0; r < 4; r++) {
        const b = BIOMES[r];
        const sh = w.shards.filter((s2) => s2.region === r && s2.collected).length;
        const al = w.altars.find((a) => a.id === r + 1);
        const tb = w.tablets.find((t) => t.id === r + 1);
        const ln = w.lanterns.filter((l) => l.region === r && l.lit).length;
        const bossRow = r === 3 ? `<span class="${this.bossDefeated ? 'ok' : 'no'}">${this.bossDefeated ? '✓' : '○'} Guardián</span><span></span>` : '';
        regions.push(`<div class="map-reg"><h4>${b.name}<span>${b.sub}</span></h4><div class="rows">
          <span class="${sh >= 4 ? 'ok' : 'no'}">${sh >= 4 ? '✓' : '○'} Esquirlas ${sh}/4</span>
          <span class="${al && al.lit ? 'ok' : 'no'}">${al && al.lit ? '✓' : '○'} Altar</span>
          <span class="${tb && tb.read ? 'ok' : 'no'}">${tb && tb.read ? '✓' : '○'} Monolito</span>
          <span class="${ln >= 2 ? 'ok' : 'no'}">${ln >= 2 ? '✓' : '○'} Faroles ${ln}/2</span>
          ${bossRow}
        </div></div>`);
      }
      this.ui.mapRegions.innerHTML = regions.join('');
    }
  }

  queueWhisper(region, delay = 1.2) {
    const txt = region === 'codex' ? STORY.hints.codex : STORY.regionWhispers && STORY.regionWhispers[region];
    if (!txt) return;
    this.whisperQueue.push(txt);
    if (this.whisperTimer <= 0) this.whisperTimer = delay;
  }

  // ------------------------------------------------------------------ flujo
  showIntroPanel() {
    this.hideOverlays();
    this.state = 'intro';
    this.ui.introTitle.textContent = STORY.introTitle;
    this.ui.introText.innerHTML = STORY.intro.map((p) => `<p>${p}</p>`).join('');
    this.ui.introHint.textContent = STORY.introHint;
    this.ui.intro.classList.remove('hidden');
  }

  onNewClick() {
    this.audio.ensure();
    this.hideOverlays();
    const goIntro = () => {
      this.audio.ensure();
      this.audio.startMusic();
      this.showIntroPanel();
    };
    if (this.skipCinema) {
      goIntro();
      return;
    }
    // Introducción del mundo y, después, retrato de Emma.
    // Si el jugador pulsa «Saltar» en la primera, va directo al prólogo.
    this.playCinema('intro', (skipped) => {
      if (skipped || this.skipCinema) {
        goIntro();
        return;
      }
      this.playCinema('emma', goIntro);
    });
  }

  playCinema(kind, onDone, force = false) {
    if (this.skipCinema && !force) {
      onDone();
      return;
    }
    const v = this.ui.cinemaVideo;
    this.cinema = { active: true, onDone, kind };
    this.state = 'cinema';
    this.input.keys.clear();
    this.input.mouse.down = false;
    this.input.attackHeld = false;
    this.input.joy.active = false;
    this.input.joy.dx = 0;
    this.input.joy.dy = 0;
    this.input.touch.attack = false;
    this.audio.stopMusic();
    this.ui.cinemaLoading.classList.remove('hidden');
    this.ui.cinema.classList.remove('hidden');
    v.muted = false;
    v.src = kind === 'boss' ? 'videos/intro_jefe.mp4' : kind === 'emma' ? 'videos/intro_emma.mp4' : 'videos/intro_juego.mp4';
    try {
      v.currentTime = 0;
    } catch (e) {
      /* ignore */
    }
    try {
      v.load();
    } catch (e) {
      /* ignore */
    }
    const p = v.play();
    if (p && p.catch) {
      p.catch(() => {
        // Si el navegador bloquea el audio, se reproduce en silencio.
        try {
          v.muted = true;
          const p2 = v.play();
          if (p2 && p2.catch) p2.catch(() => this.finishCinema());
        } catch (e) {
          this.finishCinema();
        }
      });
    }
  }

  skipCinemaNow() {
    if (this.cinema && this.cinema.active) this.finishCinema(true);
  }

  finishCinema(skipped = false) {
    if (!this.cinema || !this.cinema.active) return;
    const cb = this.cinema.onDone;
    this.cinema.active = false;
    this.cinema.onDone = null;
    const v = this.ui.cinemaVideo;
    try {
      v.pause();
      v.removeAttribute('src');
      v.load();
    } catch (e) {
      /* ignore */
    }
    this.ui.cinema.classList.add('hidden');
    this.state = 'playing';
    this.lastTs = 0;
    this.audio.ensure();
    if (cb) cb(skipped);
    else this.audio.startMusic();
  }

  onContinueClick() {
    this.audio.ensure();
    this.audio.startMusic();
    const data = this.readSave();
    if (!data) {
      this.refreshTitle();
      return;
    }
    this.applySave(data);
    this.hideOverlays();
    this.state = 'playing';
    this.resetEnemies();
    this.snapCamera();
    this.currentRegion = this.world.regionIndexAt(this.player.x, this.player.y);
    this.seenRegions.add(this.currentRegion);
    this.audio.setMood(0);
    this.setBanner(this.currentRegion, 3.0, 0.1);
    this.showToast('Bienvenida de nuevo a Valdeluz, Emma.', 3.2);
    this.saveTimer = 12;
  }

  applySave(data) {
    this.shardsCount = 0;
    this.world.shards.forEach((s) => {
      s.collected = (data.shards || []).includes(s.id);
      if (s.collected) this.shardsCount++;
    });
    this.world.altars.forEach((a) => {
      a.lit = (data.altars || []).includes(a.id);
    });
    this.world.tablets.forEach((t) => {
      t.read = (data.tablets || []).includes(t.id);
    });
    this.world.lanterns.forEach((l) => {
      l.lit = (data.lanterns || []).includes(l.id);
    });
    this.bossDefeated = !!data.bossDefeated;
    this.world.barrierLocked = !this.bossDefeated && this.shardsCount < 16;
    this.world.arenaActive = false;
    this.arenaActive = false;
    this.bossFight = { active: false };
    this.stats = data.stats || { kills: 0, deaths: 0 };
    this.playTime = data.playTime || 0;
    this.flags = data.flags || {};
    this.hintFlags = { kill: true, dash: true, shard: true };
    this.loreUnlocked = new Set(Array.isArray(data.lore) ? data.lore : []);
    if (this.loreUnlocked.has('nara')) this.loreUnlocked.add('emma');
    this.ensureStartLore();
    this.seenRegions = new Set(Array.isArray(data.seenRegions) ? data.seenRegions : []);
    this.camLead = { x: 0, y: 0 };
    this.whisperQueue = [];
    this.whisperTimer = 0;
    this.heartTimer = 0;
    const px = data.player.x || this.world.spawn.x;
    const py = data.player.y || this.world.spawn.y;
    this.player = new Player(px, py);
    this.applyLanternVitals(0);
    this.player.hp = clamp(data.player.hp ?? 100, 1, this.player.maxHp);
    const cp = data.checkpoint || { x: this.world.spawn.x, y: this.world.spawn.y };
    this.checkpoint = { x: cp.x, y: cp.y };
    this.ghosts = [];
    this.particles = [];
    this.floaters = [];
    this.pickups = [];
    this.projectiles = [];
    this.ringEffects = [];
    this.toasts = [];
    this.banner = null;
    this.endingTimer = null;
  }

  beginNewGame() {
    this.audio.ensure();
    this.audio.startMusic();
    this.world.shards.forEach((s) => (s.collected = false));
    this.world.altars.forEach((a) => (a.lit = false));
    this.world.tablets.forEach((t) => (t.read = false));
    this.world.lanterns.forEach((l) => (l.lit = false));
    this.world.barrierLocked = true;
    this.world.arenaActive = false;
    this.shardsCount = 0;
    this.bossDefeated = false;
    this.arenaActive = false;
    this.bossFight = { active: false };
    this.stats = { kills: 0, deaths: 0 };
    this.playTime = 0;
    this.hintFlags = {};
    this.flags = {};
    this.loreUnlocked = new Set();
    this.ensureStartLore();
    this.seenRegions = new Set();
    this.camLead = { x: 0, y: 0 };
    this.heartTimer = 0;
    this.whisperQueue = [];
    this.whisperTimer = 0;
    this.player = new Player(this.world.spawn.x, this.world.spawn.y);
    this.checkpoint = { x: this.world.spawn.x, y: this.world.spawn.y };
    this.ghosts = [];
    this.particles = [];
    this.floaters = [];
    this.pickups = [];
    this.projectiles = [];
    this.ringEffects = [];
    this.toasts = [];
    this.banner = null;
    this.endingTimer = null;
    this.resetEnemies();
    this.hideOverlays();
    this.state = 'playing';
    this.snapCamera();
    this.currentRegion = this.world.regionIndexAt(this.player.x, this.player.y);
    this.seenRegions.add(this.currentRegion);
    this.queueWhisper(this.currentRegion, 3.0);
    this.setBanner(this.currentRegion, 3.2, 0.15);
    this.showToast(
      this.input.isTouch
        ? 'Mueve con el joystick izquierdo · Ataca con el botón ATACAR · E interactúa'
        : STORY.hints.start,
      5
    );
    this.audio.setMood(0);
    this.saveTimer = 12;
    this.save();
  }

  snapCamera() {
    this.camLead = { x: 0, y: 0 };
    this.cam.x = clamp(this.player.x - W / 2, 0, this.world.width - W);
    this.cam.y = clamp(this.player.y - H / 2 - 20, 0, this.world.height - H);
  }

  resetEnemies() {
    this.enemies = [];
    this.projectiles = [];
    this.boss = null;
    this.arenaActive = false;
    this.world.arenaActive = false;
    if (!this.bossDefeated) {
      for (const sp of this.world.spawns) {
        if (sp.type === 'crawler') this.enemies.push(new Crawler(sp.x, sp.y, sp.region));
        else this.enemies.push(new Spitter(sp.x, sp.y, sp.region));
      }
      this.boss = new Boss(this.world.arena.x, this.world.arena.y - 8);
      if (this.boss.setupArena) this.boss.setupArena(this.world.arena);
    }
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.input.keys.clear();
    this.input.mouse.down = false;
    this.input.attackHeld = false;
    this.input.joy.active = false;
    this.input.joy.dx = 0;
    this.input.joy.dy = 0;
    this.input.touch.attack = false;
    this.updateMuteButtons();
    this.ui.pause.classList.remove('hidden');
    this.save();
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.ui.pause.classList.add('hidden');
    this.state = 'playing';
    this.audio.ensure();
    this.lastTs = 0;
  }

  quitToTitle() {
    if (this.state === 'playing' || this.state === 'paused' || this.state === 'dead') this.save();
    this.audio.setMood(0);
    this.enterTitle();
  }

  respawn() {
    this.ui.dead.classList.add('hidden');
    this.bossFight = { active: false };
    this.arenaActive = false;
    this.world.arenaActive = false;
    this.resetEnemies();
    this.player = new Player(this.checkpoint.x, this.checkpoint.y);
    this.applyLanternVitals(0);
    this.player.hp = this.player.maxHp;
    this.projectiles = [];
    this.ringEffects = [];
    this.ghosts = [];
    this.floaters = [];
    this.pickups = [];
    this.toasts = [];
    this.banner = null;
    this.endingTimer = null;
    this.slowmo = 0;
    this.hitStop = 0;
    this.flash = 0;
    this.state = 'playing';
    this.snapCamera();
    this.audio.setMood(0);
    this.audio.startMusic();
    this.currentRegion = this.world.regionIndexAt(this.player.x, this.player.y);
    this.setBanner(this.currentRegion, 2.6, 0.1);
    this.showToast('Despiertas junto al santuario. La niebla se aparta.', 3.2);
    this.saveTimer = 12;
    this.save();
  }

  freeRoam() {
    this.ui.ending.classList.add('hidden');
    this.state = 'playing';
    this.audio.ensure();
    this.audio.setMood(0);
    this.showToast('Puedes seguir explorando Valdeluz.', 3.2);
    this.lastTs = 0;
    this.save();
  }

  onPlayerDeath() {
    if (this.state !== 'playing') return;
    this.state = 'dead';
    this.stats.deaths++;
    this.audio.death();
    this.audio.setMood(0);
    this.shake(18);
    this.flash = 0.7;
    this.input.keys.clear();
    this.input.mouse.down = false;
    this.input.attackHeld = false;
    this.input.joy.active = false;
    this.input.joy.dx = 0;
    this.input.joy.dy = 0;
    this.input.touch.attack = false;
    this.save();
    setTimeout(() => {
      if (this.state === 'dead') this.ui.dead.classList.remove('hidden');
    }, 650);
  }

  onEnemyKilled(e) {
    this.stats.kills++;
    if (e.bulb && this.boss && this.boss.active && this.bossFight.active) this.boss.dropSeed(this, e.x, e.y);
    this.spawnBurst(e.x, e.y - 10, [160, 214, 146], 16, 170, 0.65, 0.35);
    this.ringEffects.push({ x: e.x, y: e.y - 8, r: 8, maxR: 44, life: 0.35, maxLife: 0.35, color: '190,230,170' });
    if (Math.random() < 0.42 || (this.player.hp < 45 && Math.random() < 0.8)) {
      this.pickups.push({ x: e.x, y: e.y - 2, life: 18, ph: Math.random() * TAU });
    }
    if (!this.hintFlags.dash) {
      this.hintFlags.dash = true;
      this.showToast(STORY.hints.dash, 4.2);
    }
  }

  onBossDefeated() {
    if (this.bossDefeated) return;
    this.bossDefeated = true;
    this.arenaActive = false;
    this.bossFight.active = false;
    this.world.arenaActive = false;
    this.world.barrierLocked = false;
    if (this.player) this.player.carryingSeed = false;
    if (this.boss) {
      this.boss.seeds = [];
      this.boss.thorns = [];
      this.boss.coreExposed = false;
    }
    this.showToast(STORY.bossVictoryToast, 3.2);
    this.projectiles = [];
    this.audio.setMood(0);
    this.audio.victory();
    this.shake(18);
    this.flash = 0.45;
    this.slowmo = 1.1;
    this.endingTimer = 3.0;
    const bx = this.boss ? this.boss.x : this.world.arena.x;
    const by = this.boss ? this.boss.y : this.world.arena.y;
    this.spawnBurst(bx, by - 26, [255, 230, 170], 46, 300, 1.4, 0.5);
    this.spawnBurst(bx, by - 26, [150, 236, 206], 30, 200, 1.2, 0.4);
    for (let i = 0; i < 4; i++) {
      this.ringEffects.push({ x: bx, y: by - 10, r: 20 + i * 10, maxR: 160 + i * 90, life: 0.7 + i * 0.25, maxLife: 0.7 + i * 0.25, color: '255,232,180' });
    }
    for (const e of this.enemies) {
      if (!e.dead) {
        e.dead = true;
        this.spawnBurst(e.x, e.y - 8, [180, 230, 170], 8, 110, 0.5, 0.25);
      }
    }
    this.addFloater(bx, by - 96, 'El Guardián descansa…', '#ffe9b8', 26);
    this.showToast('El Guardián de Musgo exhala y la niebla se abre.', 3.6);
    this.save();
  }

  showEnding() {
    this.state = 'ending';
    this.input.keys.clear();
    this.input.mouse.down = false;
    this.input.attackHeld = false;
    this.input.joy.active = false;
    this.input.joy.dx = 0;
    this.input.joy.dy = 0;
    this.input.touch.attack = false;
    this.ui.endTitle.textContent = STORY.ending.title;
    this.ui.endText.textContent = STORY.ending.text;
    this.ui.endThanks.textContent = STORY.ending.thanks;
    this.ui.endStats.innerHTML = [
      `<div><span>${this.fmtTime(this.playTime)}</span><small>Tiempo</small></div>`,
      `<div><span>${this.shardsCount}/16</span><small>Esquirlas</small></div>`,
      `<div><span>${this.stats.kills}</span><small>Criaturas</small></div>`,
      `<div><span>${this.stats.deaths}</span><small>Caídas</small></div>`,
    ].join('');
    this.ui.ending.classList.remove('hidden');
    this.unlockLoreKey('ending', false);
    this.save();
  }

  // ------------------------------------------------------------------ jefes / diálogo
  startBossIntro() {
    if (this.bossFight.active || this.bossDefeated || !this.boss || !this.boss.alive) return;
    this.input.mouse.down = false;
    this.input.keys.clear();
    this.input.attackHeld = false;
    this.input.joy.active = false;
    this.input.joy.dx = 0;
    this.input.joy.dy = 0;
    const proceed = () => {
      if (this.bossFight.active || this.bossDefeated || !this.boss || !this.boss.alive) return;
      if (this.flags.bossIntroSeen) {
        this.startBossFight();
        return;
      }
      this.flags.bossIntroSeen = true;
      this.openDialogue(STORY.bossIntro.title, STORY.bossIntro.pages, () => this.startBossFight());
    };
    if (!this.flags.bossCinemaSeen && !this.skipCinema) {
      this.flags.bossCinemaSeen = true;
      this.playCinema('boss', () => {
        this.audio.startMusic();
        proceed();
      });
      return;
    }
    proceed();
  }

  startBossFight() {
    if (this.bossDefeated || !this.boss || !this.boss.alive) return;
    this.arenaActive = true;
    this.world.arenaActive = true;
    this.bossFight.active = true;
    this.boss.activate(this);
    const g = this.world.gate;
    const a = this.world.arena;
    const dx = a.x - g.x;
    const dy = a.y - g.y;
    const dl = Math.hypot(dx, dy) || 1;
    this.checkpoint = { x: g.x - (dx / dl) * 96, y: g.y - (dy / dl) * 96 };
    this.audio.setMood(1);
    this.banner = { title: 'GUARDIÁN DE MUSGO', sub: 'La Danza del Corazón', t: 0, dur: 3.0 };
    this.showToast('¡El Guardián despierta! Sus golpes sueltan Semillas de Aurora: plántalas en los tres braseros con E.', 5.2);
    this.unlockLoreKey('boss', true);
    this.save();
  }

  openDialogue(title, pages, onClose = null) {
    this.dialogue = { pages: Array.isArray(pages) ? pages : [pages], idx: 0, onClose };
    this.state = 'dialogue';
    this.ui.dlgTitle.textContent = title;
    this.ui.dlgText.textContent = this.dialogue.pages[0];
    this.ui.dialogue.classList.remove('hidden');
    this.audio.blip();
    this.input.attackHeld = false;
    this.input.mouse.down = false;
    this.input.keys.clear();
  }

  advanceDialogue() {
    if (this.state !== 'dialogue') return;
    this.dialogue.idx++;
    if (this.dialogue.idx >= this.dialogue.pages.length) {
      this.ui.dialogue.classList.add('hidden');
      const cb = this.dialogue.onClose;
      this.dialogue.onClose = null;
      this.state = 'playing';
      this.lastTs = 0;
      this.audio.blip();
      if (cb) cb();
    } else {
      this.ui.dlgText.textContent = this.dialogue.pages[this.dialogue.idx];
      this.audio.blip();
    }
  }

  // ------------------------------------------------------------------ interacción
  getInteractable() {
    const p = this.player;
    if (!p) return null;
    let best = null;
    let bestD = 1e9;
    const consider = (kind, obj, x, y, range) => {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < range && d < bestD) {
        best = { kind, obj };
        bestD = d;
      }
    };
    const s = this.world.shrine;
    consider('shrine', s, s.x, s.y + 10, 112);
    for (const a of this.world.altars) consider('altar', a, a.x, a.y, 94);
    for (const t of this.world.tablets) consider('tablet', t, t.x, t.y, 84);
    for (const l of this.world.lanterns) if (!l.lit) consider('lantern', l, l.x, l.y, 76);
    if (this.boss && this.boss.active && this.bossFight.active && this.player.carryingSeed) {
      for (const b of this.boss.braziers || []) if (!b.lit) consider('brazier', b, b.x, b.y, 80);
    }
    if (this.world.barrierLocked && !this.arenaActive) consider('gate', this.world.gate, this.world.gate.x, this.world.gate.y, 100);
    return best;
  }

  promptText(it) {
    if (!it) return '';
    if (it.kind === 'shrine') return 'Descansar en el santuario · recuperar vida';
    if (it.kind === 'altar') return it.obj.lit ? `Descansar junto al ${it.obj.name}` : `Encender el ${it.obj.name}`;
    if (it.kind === 'tablet') return 'Leer el monolito';
    if (it.kind === 'lantern') return 'Encender el Farol de Aurora';
    if (it.kind === 'brazier') return 'Plantar la Semilla de Aurora';
    if (it.kind === 'gate') return `Barrera de espinas · faltan ${Math.max(0, 16 - this.shardsCount)}`;
    return '';
  }

  interact() {
    if (this.state !== 'playing' || !this.player || this.player.dead) return;
    const it = this.getInteractable();
    if (!it) return;
    if (it.kind === 'shrine') {
      this.restAt(this.world.shrine.x, this.world.shrine.y + 70, 'Descansas en el santuario. Vida restaurada y progreso guardado.');
    } else if (it.kind === 'altar') {
      const a = it.obj;
      const first = !a.lit;
      a.lit = true;
      this.restAt(a.x, a.y + 40, first ? `${a.name} se enciende. Vida restaurada y progreso guardado.` : `Descansas junto al ${a.name}.`);
      if (first) {
        this.spawnBurst(a.x, a.y - 44, [130, 236, 206], 20, 170, 0.9, 0.35);
        this.ringEffects.push({ x: a.x, y: a.y - 30, r: 10, maxR: 90, life: 0.6, maxLife: 0.6, color: '140,240,210' });
        this.unlockLoreKey('altar' + a.id, true);
      }
    } else if (it.kind === 'tablet') {
      const t = it.obj;
      const st = STORY.tablets[t.id];
      const added = this.unlockLoreKey('tablet' + t.id, false);
      this.openDialogue(st.title, [st.text], () => {
        if (added.length) {
          this.showToast(`✦ Códice actualizado: «${added[0].title}»`, 3.2);
          if (this.audio.chime) this.audio.chime();
        }
      });
      if (!t.read) {
        t.read = true;
        this.save();
      }
    } else if (it.kind === 'lantern') {
      const l = it.obj;
      if (l.lit) return;
      l.lit = true;
      const count = this.lanternCount();
      const added = this.unlockLoreKey('lantern1', count === 1 && !this.hintFlags.lantern);
      if (count === 1) this.hintFlags.lantern = true;
      this.applyLanternVitals(10);
      this.audio.interact();
      if (this.audio.chime) this.audio.chime();
      this.spawnBurst(l.x, l.y - 34, [255, 222, 150], 22, 180, 0.9, 0.35);
      this.ringEffects.push({ x: l.x, y: l.y - 30, r: 10, maxR: 96, life: 0.6, maxLife: 0.6, color: '255,220,150' });
      this.addFloater(l.x, l.y - 66, `FAROL ${count}/8`, '#ffe6ac', 20);
      if (count >= 8) {
        this.unlockLoreKey('lantern8', true);
        this.applyLanternVitals(24);
        this.showToast('✦ Los ocho Faroles de Aurora arden. Bendición de los Ocho: +24 vida máxima.', 4.8);
      } else {
        this.showToast(`Farol de Aurora ${count}/8 encendido · +4 vida máxima.`, 2.8);
      }
      if (added && added.length && count < 8 && count > 1) {
        this.showToast(`✦ Códice: «${added[0].title}»`, 2.8);
      }
      this.save();
    } else if (it.kind === 'brazier') {
      const b = it.obj;
      if (!this.player.carryingSeed || b.lit) return;
      this.player.carryingSeed = false;
      b.lit = true;
      this.audio.interact();
      if (this.audio.heavy) this.audio.heavy();
      this.spawnBurst(b.x, b.y - 34, [255, 214, 130], 24, 200, 0.9, 0.4);
      this.ringEffects.push({ x: b.x, y: b.y - 30, r: 10, maxR: 112, life: 0.6, maxLife: 0.6, color: '255,214,140' });
      const lit = this.boss.braziers.filter((z) => z.lit).length;
      this.addFloater(b.x, b.y - 72, `BRASERO ${lit}/3`, '#ffe6ac', 20);
      if (lit >= 3) {
        this.boss.onAllBraziersLit(this);
      } else {
        this.showToast(`Brasero encendido (${lit}/3). La coraza del Guardián humea… +8 vida.`, 3.0);
        this.player.heal(8);
      }
    } else if (it.kind === 'gate') {
      this.audio.blip();
      const missing = Math.max(0, 16 - this.shardsCount);
      this.showToast(`La barrera de espinas te impide el paso. Faltan ${missing} esquirla${missing === 1 ? '' : 's'} de Aurora.`, 3.2);
    }
  }

  restAt(x, y, msg) {
    this.player.hp = this.player.maxHp;
    this.player.dead = false;
    this.checkpoint = { x, y };
    this.audio.heal();
    this.spawnBurst(this.player.x, this.player.y - 20, [190, 240, 176], 18, 100, 0.9, 0.3);
    this.ringEffects.push({ x: this.player.x, y: this.player.y - 10, r: 10, maxR: 70, life: 0.55, maxLife: 0.55, color: '190,240,180' });
    this.addFloater(this.player.x, this.player.y - 50, '+VIDA', '#a6f0ae', 20);
    this.showToast(msg, 3.4);
    if (!this.hintFlags.codex) {
      this.hintFlags.codex = true;
      this.queueWhisper('codex', 1.2);
    }
    this.save();
  }

  // ------------------------------------------------------------------ esquirlas / objetos
  onShardCollected(s) {
    this.audio.pickup();
    this.spawnBurst(s.x, s.y - 20, [255, 232, 170], 24, 200, 0.95, 0.35);
    this.ringEffects.push({ x: s.x, y: s.y - 18, r: 8, maxR: 76, life: 0.55, maxLife: 0.55, color: '255,228,160' });
    this.addFloater(s.x, s.y - 52, `${this.shardsCount} / 16`, '#ffe9a8', 24);
    this.showToast(`✦ Esquirla de Aurora ${this.shardsCount}/16 — ${s.phrase}`, 3.2);
    this.unlockLoreKey('shard' + this.shardsCount, true);
    if (this.shardsCount >= 16 && this.world.barrierLocked && !this.arenaActive) {
      this.world.barrierLocked = false;
      this.audio.heal();
      this.showToast('Las 16 esquirlas brillan. La barrera de espinas del claro del sureste se ha abierto.', 5.2);
      this.setBanner(this.currentRegion, 3.0, 0);
    }
    this.save();
  }

  updateShards() {
    const p = this.player;
    for (const s of this.world.shards) {
      if (s.collected) continue;
      if (dist2(p.x, p.y, s.x, s.y) < 30 * 30) {
        s.collected = true;
        this.shardsCount++;
        this.onShardCollected(s);
      }
    }
  }

  updatePickups(dt) {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      if (pk.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      const d = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (d < 52) {
        const k = Math.min(1, dt * 6);
        pk.x += (p.x - pk.x) * k;
        pk.y += (p.y - pk.y) * k;
      }
      if (d < 24 && !p.dead && p.hp < p.maxHp) {
        const before = p.hp;
        p.heal(14);
        if (p.hp > before) {
          this.addFloater(p.x, p.y - 44, '+14', '#a6f0ae', 20);
          this.audio.heal();
          this.spawnBurst(pk.x, pk.y, [200, 244, 170], 8, 90, 0.5, 0.2);
        }
        this.pickups.splice(i, 1);
      }
    }
  }

  updateProjectiles(dt) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      let remove = false;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.life <= 0) remove = true;
      if (!remove && this.world.isBlocked(pr.x, pr.y, 2)) {
        remove = true;
        this.spawnBurst(pr.x, pr.y, [200, 230, 170], 4, 50, 0.3, 0.15);
      }
      if (!remove && !p.dead && Math.hypot(pr.x - p.x, pr.y - (p.y - 14)) < pr.r + p.r + 2) {
        const ok = p.takeDamage(pr.damage, this, pr.x - pr.vx * 0.1, pr.y - pr.vy * 0.1);
        if (ok) {
          remove = true;
          this.spawnBurst(pr.x, pr.y, [230, 220, 160], 6, 90, 0.35, 0.2);
        }
      }
      if (remove) this.projectiles.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------ efectos
  shake(amount) {
    this.shakeAmt = Math.max(this.shakeAmt, amount);
  }

  addFloater(x, y, text, color, size = 20) {
    this.floaters.push({ x, y, text, color, size, life: 0.95, maxLife: 0.95, vy: -48 });
  }

  spawnParticle(opts) {
    if (this.particles.length > 520) return;
    this.particles.push({
      x: opts.x,
      y: opts.y,
      vx: opts.vx || 0,
      vy: opts.vy || 0,
      life: opts.life || 0.5,
      maxLife: opts.maxLife || opts.life || 0.5,
      size: opts.size || 3,
      color: opts.color || 'rgba(255,240,210,',
      grav: opts.grav || 0,
      glow: !!opts.glow,
    });
  }

  spawnBurst(x, y, rgb, count, speed, life, size = 0.3) {
    const col = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},`;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const sp = speed * (0.35 + Math.random() * 0.85);
      const lf = life * (0.55 + Math.random() * 0.6);
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 10,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        life: lf,
        maxLife: lf,
        size: 1.6 + Math.random() * size * 11,
        color: col,
        grav: 70,
        glow: true,
      });
    }
  }

  showToast(text, dur = 3) {
    this.toasts.push({ text, dur, t: 0 });
    if (this.toasts.length > 4) this.toasts.shift();
  }

  setBanner(regionIdx, dur = 3, delay = 0) {
    const b = BIOMES[regionIdx] || BIOMES[0];
    this.banner = { title: b.name.toUpperCase(), sub: b.sub, t: -delay, dur };
  }

  objectiveText() {
    if (this.bossDefeated) return 'Valdeluz respira de nuevo';
    if (this.bossFight.active && this.boss && this.boss.alive) {
      if (this.boss.state === 'stagger' || this.boss.coreExposed) return '¡Ataca el núcleo expuesto del Guardián!';
      if (this.player && this.player.carryingSeed) return 'Planta la Semilla de Aurora en un brasero de raíz (E)';
      const lit = this.boss.braziers ? this.boss.braziers.filter((b) => b.lit).length : 0;
      return `Haz brotar Semillas con sus golpes y enciende los braseros (${lit}/3)`;
    }
    const lanterns = this.lanternCount();
    if (this.shardsCount < 16) return `Reúne las 16 Esquirlas (${this.shardsCount}/16) · Faroles ${lanterns}/8`;
    if (!this.bossFight.active) return 'Entra en el claro del Guardián (sureste)';
    return 'Derrota al Guardián de Musgo';
  }

  objectiveTextShort() {
    if (this.bossDefeated) return 'Valdeluz respira de nuevo';
    if (this.bossFight.active && this.boss && this.boss.alive) {
      if (this.boss.state === 'stagger' || this.boss.coreExposed) return '¡Ataca el núcleo expuesto!';
      if (this.player && this.player.carryingSeed) return 'Planta la semilla en un brasero (E)';
      const lit = this.boss.braziers ? this.boss.braziers.filter((b) => b.lit).length : 0;
      return `Semillas → braseros (${lit}/3)`;
    }
    const ln = this.lanternCount();
    if (this.shardsCount < 16) return `Esquirlas ${this.shardsCount}/16 · Faroles ${ln}/8`;
    return 'Claro del Guardián (sureste)';
  }

  fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  aimAngle(player) {
    const m = this.input.mouse;
    if (!this.input.isTouch && m.active && this.time - m.lastMove < 8) {
      return Math.atan2(m.y + this.cam.y - (player.y - 14), m.x + this.cam.x - player.x);
    }
    if (this.input.joy.active && Math.hypot(this.input.joy.dx, this.input.joy.dy) > 0.3) {
      return Math.atan2(this.input.joy.dy, this.input.joy.dx);
    }
    let best = null;
    let bd = 175;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    if (this.boss && this.boss.active && this.boss.alive) {
      const d = Math.hypot(this.boss.x - player.x, this.boss.y - player.y);
      if (d < bd) {
        bd = d;
        best = this.boss;
      }
    }
    if (best) return Math.atan2(best.y - (player.y - 14), best.x - player.x);
    return player.facing;
  }

  // ------------------------------------------------------------------ bucle
  frame(ts) {
    if (!this.lastTs) this.lastTs = ts;
    let dt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    if (!isFinite(dt) || dt < 0) dt = 0.016;
    dt = Math.min(dt, 0.05);
    try {
      this.update(dt);
      this.render(dt);
    } catch (err) {
      console.error(err);
    }
    requestAnimationFrame(this.frame);
  }

  update(dt) {
    this.time += dt;
    if (!this.world) return;

    if (this.state === 'playing') {
      let d = dt;
      if (this.hitStop > 0) {
        this.hitStop -= dt;
        d = dt * 0.12;
      }
      if (this.slowmo > 0) {
        this.slowmo -= dt;
        d *= 0.35;
      }
      this.playTime += d;

      const input = this.input;
      input.attackHeld =
        input.keys.has('Space') || input.keys.has('KeyJ') || input.mouse.down || input.touch.attack;

      this.player.update(d, this);
      const pl = this.player;

      // Latido de vida baja, tensión musical y susurros del Códice
      let tension = 0;
      if (this.bossFight.active) tension = 1;
      else {
        for (const e of this.enemies) {
          if (e.aggro && Math.hypot(e.x - pl.x, e.y - pl.y) < 480) {
            tension = 0.65;
            break;
          }
        }
      }
      if (this.audio.setTension) this.audio.setTension(tension);
      if (pl.hp > 0 && pl.hp <= pl.maxHp * 0.3) {
        this.heartTimer -= dt;
        if (this.heartTimer <= 0) {
          this.heartTimer = 0.92;
          if (this.audio.heartbeat) this.audio.heartbeat();
        }
      } else {
        this.heartTimer = 0;
      }
      if (!this.hintFlags.lowHp && pl.hp > 0 && pl.hp <= pl.maxHp * 0.26) {
        this.hintFlags.lowHp = true;
        this.showToast(STORY.hints.lowHp, 3.8);
      }
      if (this.whisperTimer > 0) {
        this.whisperTimer -= dt;
        if (this.whisperTimer <= 0 && this.whisperQueue.length) {
          this.showToast(this.whisperQueue.shift(), 4.4);
          this.whisperTimer = this.whisperQueue.length ? 4.6 : 0;
        }
      }

      if (this.arenaActive) {
        const ac = this.world.arena;
        const dx = this.player.x - ac.x;
        const dy = this.player.y - ac.y;
        const dd = Math.hypot(dx, dy) || 1;
        const maxR = ac.r - 24;
        if (dd > maxR) {
          this.player.x = ac.x + (dx / dd) * maxR;
          this.player.y = ac.y + (dy / dd) * maxR;
        }
      }

      for (const e of this.enemies) e.update(d, this);
      if (this.boss) this.boss.update(d, this);
      this.enemies = this.enemies.filter((e) => !e.dead);

      this.updateProjectiles(d);
      this.updatePickups(d);
      if (this.state === 'playing') this.updateShards();

      // Desbloqueo de la barrera
      if (this.shardsCount >= 16 && this.world.barrierLocked && !this.arenaActive) {
        this.world.barrierLocked = false;
      }

      // Entrada al claro del jefe
      if (
        this.state === 'playing' &&
        !this.bossDefeated &&
        this.boss &&
        this.boss.alive &&
        !this.arenaActive &&
        !this.world.barrierLocked
      ) {
        const dArena = Math.hypot(this.player.x - this.world.arena.x, this.player.y - this.world.arena.y);
        if (dArena < this.world.arena.r - 30) this.startBossIntro();
      }

      // Cambio de región
      if (this.state === 'playing') {
        const reg = this.world.regionIndexAt(this.player.x, this.player.y);
        if (reg !== this.currentRegion) {
          this.currentRegion = reg;
          this.setBanner(reg, 3.0, 0);
          const w = this.world.weightsAt(this.player.x, this.player.y);
          this.audio.setWind(clamp(w[3] * 0.8 + w[1] * 0.4 + w[0] * 0.15, 0, 1));
          if (!this.seenRegions.has(reg)) {
            this.seenRegions.add(reg);
            this.queueWhisper(reg, 3.4);
          }
        }
      }

      // Cámara con adelanto suave hacia el movimiento y la mirada
      const spdNow = Math.hypot(pl.vx || 0, pl.vy || 0);
      const leadTx = (pl.vx || 0) * 0.1 + Math.cos(pl.aim || 0) * (pl.attackAnim > 0 ? 20 : 9);
      const leadTy = (pl.vy || 0) * 0.1 + Math.sin(pl.aim || 0) * (pl.attackAnim > 0 ? 20 : 9);
      const lk = 1 - Math.exp(-4.2 * dt);
      this.camLead.x += (leadTx - this.camLead.x) * lk;
      this.camLead.y += (leadTy - this.camLead.y) * lk;
      const tx = clamp(pl.x + this.camLead.x - W / 2, 0, this.world.width - W);
      const ty = clamp(pl.y + this.camLead.y - H / 2 - 20, 0, this.world.height - H);
      const k = 1 - Math.exp(-(6.4 + (spdNow > 80 ? 1.4 : 0) + (pl.dashTime > 0 ? 3.0 : 0)) * dt);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;

      // Final
      if (this.endingTimer !== null) {
        this.endingTimer -= dt;
        if (this.endingTimer <= 0) {
          this.endingTimer = null;
          this.showEnding();
        }
      }

      // Autoguardado
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) {
        this.saveTimer = 12;
        this.save();
      }
    } else if (this.state === 'title' || this.state === 'intro') {
      const tx = clamp(this.world.shrine.x - W / 2 + Math.sin(this.time * 0.12) * 46, 0, this.world.width - W);
      const ty = clamp(this.world.shrine.y - H / 2 - 20 + Math.cos(this.time * 0.1) * 20, 0, this.world.height - H);
      const k = 1 - Math.exp(-1.4 * dt);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
    }

    if (this.state !== 'paused' && this.state !== 'loading') {
      this.updateVisuals(dt);
    }
  }

  updateVisuals(dt) {
    this.shakeAmt *= Math.exp(-6 * dt);
    if (this.shakeAmt < 0.08) this.shakeAmt = 0;
    this.flash = Math.max(0, this.flash - dt * 1.9);

    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const g = this.ghosts[i];
      g.life -= dt;
      if (g.life <= 0) this.ghosts.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.grav * dt;
      p.vx *= Math.exp(-1.1 * dt);
      p.vy *= Math.exp(-0.55 * dt);
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floaters.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt;
      f.vy *= Math.exp(-2.2 * dt);
    }
    for (let i = this.ringEffects.length - 1; i >= 0; i--) {
      const r = this.ringEffects[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.ringEffects.splice(i, 1);
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      r.r = r.maxR * easeOutQuad(p);
    }
    for (let i = this.toasts.length - 1; i >= 0; i--) {
      const t = this.toasts[i];
      t.t += dt;
      if (t.t > t.dur) this.toasts.splice(i, 1);
    }
    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t > this.banner.dur) this.banner = null;
    }

    // Pesos del bioma bajo la cámara (para ambiente y clima)
    const ccx = clamp(this.cam.x + W / 2, 0, this.world.width - 1);
    const ccy = clamp(this.cam.y + H / 2, 0, this.world.height - 1);
    this.ambientWeights = this.world.weightsAt(ccx, ccy);
    this.updateMotes(dt);
  }

  updateMotes(dt) {
    const w = this.ambientWeights;
    // Motes ambientales
    const maxMotes = 88;
    let guard = 0;
    while (this.motes.length < maxMotes && guard < 3) {
      guard++;
      const x = this.cam.x - 100 + Math.random() * (W + 220);
      const y = this.cam.y - 90 + Math.random() * (H + 200);
      let type = 0;
      const t = Math.random();
      if (t < w[3] * 0.9 + 0.05) type = 3;
      else if (t < w[3] * 0.9 + w[1] * 0.7 + 0.12) type = 1;
      else if (t < w[3] * 0.9 + w[1] * 0.7 + w[2] * 0.7 + 0.2) type = 2;
      else type = 0;
      const life = 5 + Math.random() * 7;
      const m = {
        x,
        y,
        type,
        life,
        maxLife: life,
        phase: Math.random() * TAU,
        tw: 1 + Math.random() * 2,
        size: type === 3 ? 2 + Math.random() * 1.6 : 1.4 + Math.random() * 2,
        vx: 0,
        vy: 0,
      };
      if (type === 0) {
        m.vx = -8 - Math.random() * 12;
        m.vy = -4 - Math.random() * 8;
      } else if (type === 1) {
        m.vx = -12 - Math.random() * 16;
        m.vy = 14 + Math.random() * 16;
      } else if (type === 2) {
        m.vx = 4 - Math.random() * 12;
        m.vy = -6 - Math.random() * 10;
      } else {
        m.vx = (Math.random() - 0.5) * 14;
        m.vy = (Math.random() - 0.5) * 10;
      }
      this.motes.push(m);
    }
    for (let i = this.motes.length - 1; i >= 0; i--) {
      const m = this.motes[i];
      m.life -= dt;
      if (
        m.life <= 0 ||
        m.x < this.cam.x - 260 ||
        m.x > this.cam.x + W + 260 ||
        m.y < this.cam.y - 220 ||
        m.y > this.cam.y + H + 240
      ) {
        this.motes.splice(i, 1);
        continue;
      }
      m.x += (m.vx + Math.sin(this.time * 0.8 + m.phase) * 6) * dt;
      m.y += (m.vy + Math.cos(this.time * 0.9 + m.phase) * 4) * dt;
    }

    // Lluvia en el bosque nocturno
    const darkW = w[3];
    const target = Math.round(clamp((darkW - 0.32) * 320, 0, 150));
    while (this.raindrops.length < target) {
      this.raindrops.push({
        x: Math.random() * (W + 220),
        y: Math.random() * H,
        len: 10 + Math.random() * 14,
        sp: 420 + Math.random() * 280,
      });
    }
    if (this.raindrops.length > target) this.raindrops.length = target;
    for (const r of this.raindrops) {
      r.y += r.sp * dt;
      r.x -= r.sp * 0.28 * dt;
      if (r.y > H + 24) {
        r.y = -20;
        r.x = Math.random() * (W + 220);
      }
    }
  }

  // ------------------------------------------------------------------ render
  render() {
    const ctx = this.ctx;
    if (!this.world) {
      ctx.fillStyle = '#070d10';
      ctx.fillRect(0, 0, W, H);
      return;
    }
    if (this.renderMode === '3d' && this.renderer3d) {
      this.renderer3d.render(this);
      ctx.clearRect(0, 0, W, H);
      this.drawProjectedFx(ctx);
      this.drawMotes(ctx, this.cam);
      this.drawRain(ctx);
      this.drawVignette(ctx);
      if (this.state === 'playing' || this.state === 'dialogue' || this.state === 'paused') {
        this.drawHUD(ctx, this.cam);
      } else if (this.state === 'title' || this.state === 'intro') {
        this.drawWatermark(ctx);
      }
      if (this.flash > 0) {
        ctx.fillStyle = `rgba(220,60,50,${this.flash * 0.35})`;
        ctx.fillRect(0, 0, W, H);
      }
      return;
    }
    const shakeX = (Math.random() - 0.5) * this.shakeAmt * 2;
    const shakeY = (Math.random() - 0.5) * this.shakeAmt * 2;
    const cam = { x: Math.round(this.cam.x + shakeX), y: Math.round(this.cam.y + shakeY) };

    ctx.save();
    ctx.clearRect(0, 0, W, H);
    ctx.translate(-cam.x, -cam.y);

    this.world.drawTerrain(ctx);
    this.drawGround(ctx, cam);
    if (this.boss && !this.bossDefeated) this.boss.drawGround(ctx, this);
    this.world.drawGate(ctx, this.time, this.arenaActive);

    // Ordenación por Y (profundidad)
    const items = [];
    const vx1 = cam.x - 220;
    const vy1 = cam.y - 300;
    const vx2 = cam.x + W + 140;
    const vy2 = cam.y + H + 160;
    for (const p of this.world.props) {
      if (p.x > vx1 && p.x < vx2 && p.y > vy1 && p.y < vy2) {
        items.push({ y: p.y, draw: (c) => this.world.drawProp(c, p, this.time) });
      }
    }
    for (const s of this.world.shards) {
      if (!s.collected && s.x > vx1 && s.x < vx2 && s.y > vy1 && s.y < vy2) {
        items.push({ y: s.y, draw: (c) => this.drawShard(c, s) });
      }
    }
    for (const pk of this.pickups) {
      if (pk.x > vx1 && pk.x < vx2 && pk.y > vy1 && pk.y < vy2) {
        items.push({ y: pk.y, draw: (c) => this.drawPickup(c, pk) });
      }
    }
    for (const g of this.ghosts) {
      items.push({ y: g.y, draw: (c) => this.drawGhost(c, g) });
    }
    for (const e of this.enemies) {
      if (!e.dead && e.x > vx1 && e.x < vx2 && e.y > vy1 && e.y < vy2) {
        items.push({ y: e.y, draw: (c) => e.draw(c, this) });
      }
    }
    if (this.boss && !this.bossDefeated && this.boss.x > vx1 && this.boss.x < vx2 && this.boss.y > vy1 && this.boss.y < vy2) {
      items.push({ y: this.boss.y, draw: (c) => this.boss.draw(c, this) });
    }
    if (this.player) {
      items.push({ y: this.player.y, draw: (c) => this.player.draw(c, this) });
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw(ctx);

    this.drawProjectiles(ctx);
    this.drawParticles(ctx);
    this.drawFloaters(ctx);
    ctx.restore();

    // Capas en espacio de pantalla
    this.drawLighting(ctx, cam);
    this.drawWeatherFront(ctx, cam);
    this.drawMotes(ctx, cam);
    this.drawRain(ctx);
    this.drawVignette(ctx);
    if (this.state === 'playing' || this.state === 'dialogue' || this.state === 'paused') {
      this.drawHUD(ctx, cam);
    } else if (this.state === 'title' || this.state === 'intro') {
      this.drawWatermark(ctx);
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(220,60,50,${this.flash * 0.35})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  drawProjectedFx(ctx) {
    const r = this.renderer3d;
    if (!r) return;
    for (const p of this.particles) {
      const s = r.project(p.x, p.y, 24);
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size * (0.55 + 0.45 * a) * 1.05, 0, TAU);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floaters) {
      const s = r.project(f.x, f.y, 80);
      const a = clamp(f.life / 0.35, 0, 1);
      const pop = 1 + 0.25 * Math.max(0, 1 - (f.maxLife - f.life) / 0.12);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(s.x, s.y);
      ctx.scale(pop, pop);
      ctx.font = `bold ${f.size}px "Trebuchet MS", "Segoe UI", sans-serif`;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(10,12,16,0.8)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.textBaseline = 'alphabetic';
  }

  drawGround(ctx, cam) {
    // Anillos expansivos
    for (const r of this.ringEffects) {
      const a = clamp(r.life / r.maxLife, 0, 1);
      ctx.strokeStyle = `rgba(${r.color},${0.75 * a})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, TAU);
      ctx.stroke();
    }
    // Telegraph del golpe del jefe
    const b = this.boss;
    if (b && b.active && b.alive && b.state === 'windup') {
      const prog = b.slamProg;
      const rr = 104;
      ctx.save();
      ctx.fillStyle = `rgba(255,90,70,${0.1 + 0.08 * prog})`;
      ctx.beginPath();
      ctx.arc(b.slamX, b.slamY, rr, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,126,96,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.slamX, b.slamY, rr, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,120,90,${0.16 + 0.14 * prog})`;
      ctx.beginPath();
      ctx.arc(b.slamX, b.slamY, rr * (1 - prog), 0, TAU);
      ctx.fill();
      // marcas
      ctx.strokeStyle = 'rgba(255,150,120,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(b.slamX + Math.cos(a) * (rr - 12), b.slamY + Math.sin(a) * (rr - 12));
        ctx.lineTo(b.slamX + Math.cos(a) * (rr + 8), b.slamY + Math.sin(a) * (rr + 8));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawShard(ctx, s) {
    const t = this.time;
    const pulse = 0.65 + 0.35 * Math.sin(t * 3.2 + s.id);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    blob(ctx, s.x, s.y - 22, 30 + pulse * 8, [255, 220, 140], 0.45);
    ctx.restore();
    // tallo
    ctx.strokeStyle = 'rgba(240,236,200,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.quadraticCurveTo(s.x + 2, s.y - 8, s.x, s.y - 18);
    ctx.stroke();
    // pétalos
    ctx.save();
    ctx.translate(s.x, s.y - 24 + Math.sin(t * 2 + s.id) * 2);
    ctx.rotate(Math.sin(t * 1.5 + s.id) * 0.25);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = i % 2 ? 'rgba(255,244,200,0.95)' : 'rgba(255,214,120,0.92)';
      ctx.beginPath();
      ctx.ellipse(0, -7, 3.6, 8, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,250,220,1)';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
    // destellos
    const tw = 0.5 + 0.5 * Math.sin(t * 5 + s.id * 2);
    ctx.fillStyle = `rgba(255,248,214,${0.4 + 0.5 * tw})`;
    for (const [dx, dy] of [[-14, -32], [13, -18], [8, -40]]) {
      ctx.beginPath();
      ctx.arc(s.x + dx, s.y + dy, 1.4, 0, TAU);
      ctx.fill();
    }
  }

  drawPickup(ctx, pk) {
    const bob = Math.sin(this.time * 3 + pk.ph) * 3;
    const fade = clamp(pk.life / 2, 0, 1);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = 'lighter';
    blob(ctx, pk.x, pk.y - 10 + bob, 16, [255, 120, 90], 0.3);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#e0504e';
    ctx.beginPath();
    ctx.arc(pk.x, pk.y - 10 + bob, 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,190,170,0.85)';
    ctx.beginPath();
    ctx.arc(pk.x - 2, pk.y - 12 + bob, 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5c8a4e';
    ctx.beginPath();
    ctx.ellipse(pk.x + 4, pk.y - 17 + bob, 4.5, 2.4, -0.6, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,60,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pk.x, pk.y - 16 + bob);
    ctx.lineTo(pk.x + 1, pk.y - 20 + bob);
    ctx.stroke();
    ctx.restore();
  }

  drawGhost(ctx, g) {
    const a = clamp(g.life / g.maxLife, 0, 1) * 0.4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(240,110,96,${a})`;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y - 16, 10, 17, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawProjectiles(ctx) {
    for (const pr of this.projectiles) {
      const bossKind = pr.kind === 'boss';
      const col = bossKind ? [255, 110, 90] : [200, 240, 140];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, pr.x, pr.y, pr.r * 3.1, col, 0.45);
      ctx.restore();
      ctx.fillStyle = bossKind ? '#ff7a62' : '#d8f2a0';
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r * 0.85, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,235,0.9)';
      ctx.beginPath();
      ctx.arc(pr.x - pr.r * 0.25, pr.y - pr.r * 0.25, pr.r * 0.4, 0, TAU);
      ctx.fill();
    }
  }

  drawParticles(ctx) {
    for (const p of this.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * a), 0, TAU);
      ctx.fill();
    }
  }

  drawFloaters(ctx) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.floaters) {
      const a = clamp(f.life / 0.35, 0, 1);
      const pop = 1 + 0.25 * Math.max(0, 1 - (f.maxLife - f.life) / 0.12);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(f.x, f.y);
      ctx.scale(pop, pop);
      ctx.font = `bold ${f.size}px "Trebuchet MS", "Segoe UI", sans-serif`;
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = 'rgba(10,12,16,0.8)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
    ctx.textBaseline = 'alphabetic';
  }

  drawLighting(ctx, cam) {
    const w = this.ambientWeights;
    const darkW = w ? w[3] : 0;
    if (darkW <= 0.02 || !this.lightCanvas) return;
    const lctx = this.lightCtx;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, W, H);
    lctx.fillStyle = `rgba(4,10,22,${0.74 * darkW})`;
    lctx.fillRect(0, 0, W, H);
    lctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      if (r <= 0 || a <= 0) return;
      const g = lctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(0.55, `rgba(0,0,0,${a * 0.72})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(x, y, r, 0, TAU);
      lctx.fill();
    };
    const sx = (x) => x - cam.x;
    const sy = (y) => y - cam.y;
    if (this.player) hole(sx(this.player.x), sy(this.player.y - 14), 285, 1);
    if (this.boss && this.boss.alive && !this.bossDefeated) {
      hole(sx(this.boss.x), sy(this.boss.y - 30), 215, 0.72);
    }
    for (const s of this.world.shards) {
      if (!s.collected && s.x > cam.x - 80 && s.x < cam.x + W + 80 && s.y > cam.y - 80 && s.y < cam.y + H + 80) {
        hole(sx(s.x), sy(s.y - 20), 95, 0.68);
      }
    }
    for (const a of this.world.altars) {
      if (a.lit && a.x > cam.x - 100 && a.x < cam.x + W + 100 && a.y > cam.y - 100 && a.y < cam.y + H + 100) {
        hole(sx(a.x), sy(a.y - 30), 130, 0.85);
      }
    }
    const sh = this.world.shrine;
    if (sh.x > cam.x - 160 && sh.x < cam.x + W + 160 && sh.y > cam.y - 160 && sh.y < cam.y + H + 160) {
      hole(sx(sh.x), sy(sh.y), 160, 0.75);
    }
    for (const pk of this.pickups) hole(sx(pk.x), sy(pk.y - 10), 45, 0.5);
    for (const pr of this.projectiles) hole(sx(pr.x), sy(pr.y), 46, 0.55);
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.lightCanvas, 0, 0);
  }

  drawWeatherFront(ctx, cam) {
    const w = this.ambientWeights;
    if (!w) return;
    const a = 0.04 + w[1] * 0.11 + w[3] * 0.14 + w[2] * 0.04;
    const t = this.time;
    const g1x = W * 0.3 + Math.sin(t * 0.05) * 160;
    const g1y = H * 0.35 + Math.cos(t * 0.04) * 60;
    const g = ctx.createRadialGradient(g1x, g1y, 10, g1x, g1y, 420);
    g.addColorStop(0, `rgba(214,230,240,${a})`);
    g.addColorStop(1, 'rgba(214,230,240,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const g2x = W * 0.72 + Math.cos(t * 0.037) * 140;
    const g2y = H * 0.7 + Math.sin(t * 0.045) * 70;
    const g2 = ctx.createRadialGradient(g2x, g2y, 10, g2x, g2y, 380);
    g2.addColorStop(0, `rgba(198,218,238,${a * 0.85})`);
    g2.addColorStop(1, 'rgba(198,218,238,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  }

  drawMotes(ctx, cam) {
    const t = this.time;
    ctx.save();
    for (const m of this.motes) {
      const x = m.x - cam.x;
      const y = m.y - cam.y;
      if (x < -30 || x > W + 30 || y < -30 || y > H + 30) continue;
      const fadeIn = clamp((m.maxLife - m.life) / 1.2, 0, 1);
      const fadeOut = clamp(m.life / 1.6, 0, 1);
      const tw = 0.65 + 0.35 * Math.sin(t * m.tw + m.phase);
      const a = fadeIn * fadeOut;
      if (m.type === 3) {
        ctx.globalCompositeOperation = 'lighter';
        blob(ctx, x, y, 11 * m.size, [130, 240, 210], 0.35 * a * tw);
        ctx.fillStyle = `rgba(220,255,238,${a * tw})`;
        ctx.beginPath();
        ctx.arc(x, y, m.size * 0.75, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (m.type === 1) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(t * 0.8 + m.phase);
        ctx.fillStyle = `rgba(206,168,232,${0.75 * a})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 1.5, m.size * 0.7, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      } else if (m.type === 2) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = `rgba(255,228,140,${0.8 * a * tw})`;
        ctx.beginPath();
        ctx.arc(x, y, m.size * 0.8, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.fillStyle = `rgba(255,247,214,${0.65 * a})`;
        ctx.beginPath();
        ctx.arc(x, y, m.size * 0.75, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawRain(ctx) {
    if (!this.raindrops.length) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(190,222,238,0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const r of this.raindrops) {
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x + r.len * 0.28, r.y - r.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawVignette(ctx) {
    const inner = Math.max(110, Math.min(W, H) * 0.38);
    const outer = Math.hypot(W / 2, H / 2) * 1.15;
    const g = ctx.createRadialGradient(W / 2, H / 2, inner, W / 2, H / 2, outer);
    g.addColorStop(0, 'rgba(4,8,14,0)');
    g.addColorStop(1, 'rgba(4,8,14,0.45)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------------ HUD
  drawWatermark(ctx) {
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = '600 10px "Trebuchet MS", "Segoe UI", sans-serif';
    try {
      ctx.letterSpacing = '2.4px';
    } catch (e) {
      /* opcional */
    }
    ctx.fillStyle = 'rgba(255,246,225,0.5)';
    ctx.fillText('EARLY DEVELOPMENT', W - 18, H - 16);
    try {
      ctx.letterSpacing = '0px';
    } catch (e) {
      /* opcional */
    }
    ctx.restore();
  }

  drawHeart(ctx, x, y, s, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 10, s / 10);
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-13, -2, -8, -12, 0, -5);
    ctx.bezierCurveTo(8, -12, 13, -2, 0, 7);
    ctx.closePath();
    ctx.fillStyle = filled ? '#e8555a' : 'rgba(70,60,64,0.6)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,232,214,0.6)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
    // brillo
  }

  drawHUD(ctx, cam) {
    const p = this.player;
    if (!p) return;
    const portrait = W < 600;
    ctx.save();

    // --- Viñeta de vida baja (latido)
    const hpRatio = clamp(p.hp / p.maxHp, 0, 1);
    if (hpRatio <= 0.32 && this.state === 'playing') {
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 6.2);
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.64);
      vg.addColorStop(0, 'rgba(140,20,26,0)');
      vg.addColorStop(1, `rgba(150,22,28,${(0.24 + 0.16 * pulse) * (1 - hpRatio * 1.6)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }

    // --- Vida
    this.drawHeart(ctx, portrait ? 28 : 32, portrait ? 30 : 32, portrait ? 11 : 12, p.hp / p.maxHp > 0.25);
    const bx = portrait ? 44 : 48;
    const by = portrait ? 22 : 24;
    const bw = portrait ? Math.min(148, W - 98) : 188;
    const bh = 13;
    roundRect(ctx, bx, by, bw, bh, 7);
    ctx.fillStyle = 'rgba(8,14,16,0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,220,0.3)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const frac = clamp(p.hp / p.maxHp, 0, 1);
    if (frac > 0) {
      ctx.save();
      roundRect(ctx, bx, by, bw, bh, 7);
      ctx.clip();
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, '#ff947c');
      g.addColorStop(0.5, '#e14b4b');
      g.addColorStop(1, '#a82b32');
      ctx.fillStyle = g;
      ctx.fillRect(bx, by, bw * frac, bh);
      ctx.restore();
    }
    // Esquiva
    const dw = 88;
    const dx = bx;
    const dy = by + bh + 6;
    roundRect(ctx, dx, dy, dw, 5, 2.5);
    ctx.fillStyle = 'rgba(8,14,16,0.5)';
    ctx.fill();
    const df = 1 - clamp(p.dashCd / 0.95, 0, 1);
    if (df > 0) {
      roundRect(ctx, dx, dy, Math.max(3, dw * df), 5, 2.5);
      ctx.fillStyle = df >= 0.999 ? 'rgba(214,190,250,0.95)' : 'rgba(166,136,214,0.78)';
      ctx.fill();
    }
    ctx.font = '9px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,246,225,0.55)';
    ctx.fillText('ESQUIVA', dx + dw + 8, dy + 5.5);

    // --- Esquirlas (centro; en vertical baja bajo vida/minimapa)
    ctx.textAlign = 'center';
    const cx = W / 2;
    const sY = portrait ? 86 : 30;
    ctx.save();
    ctx.translate(cx - 46, sY);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#ffe2a0';
    ctx.fillRect(-5, -5, 10, 10);
    ctx.fillStyle = 'rgba(255,250,225,0.9)';
    ctx.fillRect(-2.5, -2.5, 5, 5);
    ctx.restore();
    ctx.font = `bold ${portrait ? 22 : 25}px Georgia, "Times New Roman", serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(10,14,16,0.7)';
    ctx.strokeText(`${this.shardsCount} / 16`, cx + 10, sY + 10);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(`${this.shardsCount} / 16`, cx + 10, sY + 10);
    ctx.font = '600 9px "Trebuchet MS", "Segoe UI", sans-serif';
    try {
      ctx.letterSpacing = '2.5px';
    } catch (e) {
      /* opcional */
    }
    ctx.fillStyle = 'rgba(255,246,225,0.62)';
    ctx.fillText('ESQUIRLAS DE AURORA', cx, sY + 28);
    try {
      ctx.letterSpacing = '0px';
    } catch (e) {
      /* opcional */
    }
    // Objetivo
    const objLine = portrait ? this.objectiveTextShort() : this.objectiveText();
    ctx.font = `${portrait ? 12 : 13}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.fillStyle = 'rgba(255,246,225,0.86)';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(8,12,14,0.55)';
    ctx.strokeText(objLine, cx, sY + 48);
    ctx.fillText(objLine, cx, sY + 48);

    // --- Barra del jefe (La Danza del Corazón)
    if (this.bossFight.active && this.boss && this.boss.alive) {
      const b = this.boss;
      const bossNameY = portrait ? 158 : 106;
      ctx.font = `bold ${portrait ? 14 : 15}px Georgia, "Times New Roman", serif`;
      try {
        ctx.letterSpacing = '3px';
      } catch (e) {
        /* opcional */
      }
      ctx.fillStyle = 'rgba(255,236,214,0.95)';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(8,10,12,0.7)';
      ctx.strokeText('GUARDIÁN DE MUSGO', cx, bossNameY);
      ctx.fillText('GUARDIÁN DE MUSGO', cx, bossNameY);
      try {
        ctx.letterSpacing = '0px';
      } catch (e) {
        /* opcional */
      }
      const info = (STORY.bossPhases || [])[b.phase - 1];
      const exposed = b.state === 'stagger' || b.coreExposed;
      ctx.font = 'italic 12px Georgia, "Times New Roman", serif';
      ctx.fillStyle = exposed ? '#9ff5e0' : 'rgba(255,238,214,0.82)';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(8,10,12,0.65)';
      const sub = exposed
        ? `¡NÚCLEO EXPUESTO! ${Math.max(0, Math.ceil(b.timer))}s`
        : info
          ? `Fase ${b.phase} · ${info.name} · Coraza de musgo`
          : '';
      ctx.strokeText(sub, cx, bossNameY + 15);
      ctx.fillText(sub, cx, bossNameY + 15);

      const bwid = Math.min(430, W - 52);
      const bxx = cx - bwid / 2;
      const byy = bossNameY + 25;
      roundRect(ctx, bxx - 2, byy - 2, bwid + 4, 14, 7);
      ctx.fillStyle = 'rgba(8,10,12,0.66)';
      ctx.fill();
      ctx.strokeStyle = exposed ? 'rgba(150,245,220,0.75)' : 'rgba(255,230,210,0.32)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      const f = clamp(b.hp / b.maxHp, 0, 1);
      if (f > 0) {
        ctx.save();
        roundRect(ctx, bxx, byy, bwid, 10, 5);
        ctx.clip();
        const g = ctx.createLinearGradient(bxx, 0, bxx + bwid, 0);
        if (exposed) {
          g.addColorStop(0, '#b8f6e2');
          g.addColorStop(0.5, '#ffd98a');
          g.addColorStop(1, '#e08a52');
        } else {
          g.addColorStop(0, '#ff9a6e');
          g.addColorStop(0.5, '#e0483e');
          g.addColorStop(1, '#8f1f28');
        }
        ctx.fillStyle = g;
        ctx.fillRect(bxx, byy, bwid * f, 10);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(8,10,12,0.6)';
      ctx.lineWidth = 2;
      for (const thr of [0.33, 0.66]) {
        const mx2 = bxx + bwid * thr;
        ctx.beginPath();
        ctx.moveTo(mx2, byy);
        ctx.lineTo(mx2, byy + 10);
        ctx.stroke();
      }
      // pips de braseros + semilla en mano
      const pips = b.braziers || [];
      const by2 = byy + 23;
      const startX = portrait ? cx - 104 : cx - 142;
      ctx.font = '11px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      for (let i = 0; i < pips.length; i++) {
        const px2 = startX + i * 23;
        ctx.beginPath();
        ctx.arc(px2, by2, 6.2, 0, TAU);
        ctx.fillStyle = pips[i].lit ? '#ffd27a' : 'rgba(46,54,54,0.92)';
        ctx.fill();
        ctx.strokeStyle = pips[i].lit ? 'rgba(255,248,220,0.95)' : 'rgba(180,196,190,0.5)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        if (pips[i].lit) {
          ctx.beginPath();
          ctx.arc(px2, by2, 2.4, 0, TAU);
          ctx.fillStyle = '#fff7dc';
          ctx.fill();
        }
      }
      if (this.player && this.player.carryingSeed) {
        const sx2 = startX + 3 * 23 + 16;
        ctx.save();
        ctx.translate(sx2, by2);
        ctx.beginPath();
        ctx.ellipse(0, 0, 4.4, 6.6, 0.2, 0, TAU);
        ctx.fillStyle = '#ffe9a8';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#ffe9a8';
        ctx.fillText(portrait ? 'Semilla' : 'Semilla en mano', sx2 + 11, by2 + 4);
      } else {
        ctx.fillStyle = 'rgba(255,246,225,0.62)';
        ctx.fillText(`Braseros ${pips.filter((z) => z.lit).length}/3`, startX + 3 * 23 + 4, by2 + 4);
      }
      ctx.textAlign = 'center';
    }

    // --- Minimapa (todos los objetivos del mundo)
    const mw = portrait ? 142 : 216;
    const mh = Math.round((mw * this.world.height) / this.world.width);
    const mx = W - mw - (portrait ? 14 : 22);
    const my = portrait ? 12 : 16;
    ctx.save();
    roundRect(ctx, mx - 4, my - 4, mw + 8, mh + 8, 10);
    ctx.fillStyle = 'rgba(8,14,16,0.6)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,220,0.35)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    roundRect(ctx, mx, my, mw, mh, 7);
    ctx.clip();
    ctx.drawImage(this.world.miniBase, mx, my, mw, mh);
    this._drawMapMarkers(ctx, mx, my, mw, mh, false, this.time);
    ctx.restore();
    this.minimapRect = { x: mx - 6, y: my - 6, w: mw + 12, h: mh + 12 };
    if (!portrait) {
      const bio = this.world.regionAt(p.x, p.y);
      ctx.textAlign = 'right';
      ctx.font = 'italic 12px Georgia, "Times New Roman", serif';
      ctx.fillStyle = 'rgba(255,246,225,0.78)';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(8,12,14,0.6)';
      const mapCaption = bio.name + ' · Tab mapa';
      ctx.strokeText(mapCaption, mx + mw, my + mh + 20);
      ctx.fillText(mapCaption, mx + mw, my + mh + 20);
    }

    // --- Banner de región
    if (this.banner && this.banner.t >= 0) {
      const b = this.banner;
      const fadeIn = clamp(b.t / 0.4, 0, 1);
      const fadeOut = clamp((b.dur - b.t) / 0.8, 0, 1);
      const a = Math.min(fadeIn, fadeOut);
      const y = this.bossFight.active ? (portrait ? 224 : 166) : (portrait ? 176 : 122);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.font = `bold ${portrait ? 23 : 31}px Georgia, "Times New Roman", serif`;
      try {
        ctx.letterSpacing = portrait ? '1.5px' : '3px';
      } catch (e) {
        /* opcional */
      }
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(6,10,12,0.6)';
      ctx.strokeText(b.title, cx, y);
      ctx.fillStyle = '#fff2d6';
      ctx.fillText(b.title, cx, y);
      try {
        ctx.letterSpacing = '1.5px';
      } catch (e) {
        /* opcional */
      }
      ctx.font = `italic ${portrait ? 12.5 : 14}px Georgia, "Times New Roman", serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(6,10,12,0.55)';
      ctx.strokeText(b.sub, cx, y + (portrait ? 21 : 24));
      ctx.fillStyle = 'rgba(255,240,214,0.88)';
      ctx.fillText(b.sub, cx, y + (portrait ? 21 : 24));
      try {
        ctx.letterSpacing = '0px';
      } catch (e) {
        /* opcional */
      }
      // líneas decorativas (solo si hay ancho de sobra)
      if (!portrait) {
        ctx.strokeStyle = 'rgba(255,238,206,0.55)';
        ctx.lineWidth = 1.4;
        const lw = 150;
        ctx.beginPath();
        ctx.moveTo(cx - 40 - lw, y - 11);
        ctx.lineTo(cx - 40, y - 11);
        ctx.moveTo(cx + 40, y - 11);
        ctx.lineTo(cx + 40 + lw, y - 11);
        ctx.stroke();
      }
      ctx.restore();
    }

    // --- Prompt de interacción
    if (this.state === 'playing') {
      const it = this.getInteractable();
      if (it) {
        const label = this.promptText(it);
        ctx.font = '13px "Trebuchet MS", "Segoe UI", sans-serif';
        const tw = ctx.measureText(label).width;
        const pw = tw + 52;
        let anchorX = p.x - cam.x;
        let anchorY = p.y - cam.y - 78;
        if (this.renderMode === '3d' && this.renderer3d) {
          const pr = this.renderer3d.project(p.x, p.y, 82);
          anchorX = pr.x;
          anchorY = pr.y;
        }
        const mrg = pw / 2 + 8;
        const px = clamp(anchorX, mrg, W - mrg);
        const py = clamp(anchorY, 56, H - 70);
        ctx.save();
        roundRect(ctx, px - pw / 2, py - 16, pw, 30, 15);
        ctx.fillStyle = 'rgba(10,16,18,0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,240,210,0.4)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // tecla E
        roundRect(ctx, px - pw / 2 + 8, py - 10, 22, 18, 5);
        ctx.fillStyle = 'rgba(255,226,160,0.95)';
        ctx.fill();
        ctx.fillStyle = '#241a12';
        ctx.font = 'bold 12px "Trebuchet MS", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('E', px - pw / 2 + 19, py + 3);
        ctx.fillStyle = '#f6ecd8';
        ctx.font = '13px "Trebuchet MS", "Segoe UI", sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(label, px - pw / 2 + 38, py + 4);
        ctx.restore();
      }
    }

    // --- Toasts
    if (this.toasts.length) {
      const list = this.toasts.slice(-2);
      let ty = H - (this.input.isTouch ? (portrait ? 236 : 200) : 54);
      for (let i = list.length - 1; i >= 0; i--) {
        const t = list[i];
        const a = Math.min(clamp(t.t * 5, 0, 1), clamp((t.dur - t.t) * 2.2, 0, 1));
        ty = this.drawToast(ctx, t.text, a, ty);
        ty -= 10;
      }
    }

    // --- Ayuda de controles / marca de agua
    if (!this.input.isTouch) {
      ctx.font = '11px "Trebuchet MS", "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,246,225,0.48)';
      ctx.fillText('WASD mover · Espacio atacar · Shift esquivar · E interactuar · Tab mapa · C códice', 22, H - 18);
    }
    ctx.font = '600 10px "Trebuchet MS", "Segoe UI", sans-serif';
    try {
      ctx.letterSpacing = '2.4px';
    } catch (e) {
      /* opcional */
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,246,225,0.42)';
    ctx.fillText('EARLY DEVELOPMENT', W - 18, H - 18);
    try {
      ctx.letterSpacing = '0px';
    } catch (e) {
      /* opcional */
    }

    // --- Controles táctiles
    if (this.input.isTouch) this.drawTouchControls(ctx, p);

    ctx.restore();
  }

  drawToast(ctx, text, alpha, bottomY) {
    ctx.save();
    ctx.font = '13.5px "Trebuchet MS", "Segoe UI", sans-serif';
    const maxW = Math.min(640, W - 36);
    const words = String(text).split(' ');
    const lines = [];
    let line = '';
    for (const word of words) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    let w = 0;
    for (const l of lines) w = Math.max(w, ctx.measureText(l).width);
    const pw = w + 38;
    const ph = lines.length * 19 + 16;
    const x0 = W / 2 - pw / 2;
    const y0 = bottomY - ph;
    ctx.globalAlpha = alpha;
    roundRect(ctx, x0, y0, pw, ph, 12);
    ctx.fillStyle = 'rgba(9,15,17,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,238,206,0.3)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.fillStyle = '#f7eedb';
    ctx.textAlign = 'center';
    lines.forEach((l, i) => {
      ctx.fillText(l, W / 2, y0 + 22 + i * 19);
    });
    ctx.restore();
    return y0;
  }

  drawTouchControls(ctx, p) {
    const joy = this.input.joy;
    const jx = joy.active ? joy.ox : 112;
    const jy = joy.active ? joy.oy : H - 118;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(jx, jy, 52, 0, TAU);
    ctx.fillStyle = 'rgba(10,16,18,0.4)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.55)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // flechas suaves de dirección
    ctx.strokeStyle = 'rgba(255,240,210,0.35)';
    ctx.lineWidth = 2;
    for (let a = 0; a < 4; a++) {
      const ang = (a / 4) * TAU;
      ctx.beginPath();
      ctx.moveTo(jx + Math.cos(ang) * 36, jy + Math.sin(ang) * 36);
      ctx.lineTo(jx + Math.cos(ang) * 44, jy + Math.sin(ang) * 44);
      ctx.stroke();
    }
    const kx = jx + (joy.active ? joy.dx * 44 : 0);
    const ky = jy + (joy.active ? joy.dy * 44 : 0);
    ctx.beginPath();
    ctx.arc(kx, ky, 21, 0, TAU);
    ctx.fillStyle = 'rgba(255,244,222,0.46)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.6)';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    for (const btn of this.touchButtons()) {
      ctx.beginPath();
      ctx.arc(btn.x, btn.y, btn.r, 0, TAU);
      const pressed = btn.id === 'attack' && this.input.touch.attack;
      ctx.fillStyle = pressed ? 'rgba(190,70,60,0.62)' : 'rgba(10,16,18,0.48)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,210,0.58)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,246,226,0.95)';
      ctx.textAlign = 'center';
      ctx.font = btn.id === 'attack' ? 'bold 12px "Trebuchet MS", sans-serif' : 'bold 10px "Trebuchet MS", sans-serif';
      ctx.fillText(btn.id === 'attack' ? 'ATACAR' : btn.id === 'dash' ? 'ESQUIVA' : 'E', btn.x, btn.y + 4);
    }
    ctx.restore();
  }
}

window.addEventListener('load', () => {
  window.__game = new Game();
});
