// Renderizador 3D (Three.js) para Corazón de Musgo.
// Usa los mismos datos de mundo y juego que el render 2D: el terreno pintado se
// convierte en textura del suelo y los personajes son modelos low-poly articulados
// que rotan de verdad hacia donde miran.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BIOMES } from './world.js';
import { Crawler, Spitter } from './entities.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const _c = new THREE.Color();
const _c2 = new THREE.Color();
const _v3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _q = new THREE.Quaternion();

function srgb(rgb, mul = 1) {
  return new THREE.Color((rgb[0] / 255) * mul, (rgb[1] / 255) * mul, (rgb[2] / 255) * mul);
}

// Paletas de árboles 3D por bioma (se inspiran en los sprites 2D)
const TREE_PAL = [
  { trunk: 0xcdb894, trunkDark: 0x8d7a63, dark: 0x2c603a, mid: 0x4a883f, light: 0x84b45a, accent: 0xd6e084 },
  { trunk: 0xa896bc, trunkDark: 0x584c70, dark: 0x3a3270, mid: 0x5c4894, light: 0x9670ba, accent: 0xd6b0e2 },
  { trunk: 0xb0885c, trunkDark: 0x644a34, dark: 0x7c5428, mid: 0xb27a32, light: 0xe4aa4a, accent: 0xfcdc84 },
  { trunk: 0x485c60, trunkDark: 0x223038, dark: 0x123036, mid: 0x1c4644, light: 0x366c5e, accent: 0x76c4a8 },
];

const AMBIENT = {
  meadow: { fog: 0xbcd6b4, sky: 0xa8cab2, sun: 0xfff0d0, sunI: 2.85, hemiSky: 0xdff2ff, hemiGround: 0x3d5232, hemiI: 1.28, fogNear: 980, fogFar: 2500, exposure: 1.12 },
  purple: { fog: 0x9c90c4, sky: 0x7c70a8, sun: 0xf2dcff, sunI: 2.45, hemiSky: 0xd8ccff, hemiGround: 0x3c3454, hemiI: 1.2, fogNear: 900, fogFar: 2350, exposure: 1.1 },
  golden: { fog: 0xe8d2a2, sky: 0xd8ba82, sun: 0xffe6aa, sunI: 2.95, hemiSky: 0xfff0d0, hemiGround: 0x5c4828, hemiI: 1.24, fogNear: 950, fogFar: 2450, exposure: 1.11 },
  dark: { fog: 0x14232c, sky: 0x0a141c, sun: 0x9cc0e0, sunI: 1.05, hemiSky: 0x54748e, hemiGround: 0x10201c, hemiI: 0.72, fogNear: 620, fogFar: 1650, exposure: 1.0 },
};

export class Renderer3D {
  constructor(game) {
    this.game = game;
    this.world = game.world;
    this.canvas = document.getElementById('scene3d');
    if (!this.canvas) throw new Error('No hay canvas 3D');

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    let dpr = 1;
    try {
      dpr = window.devicePixelRatio || 1;
    } catch (e) {
      /* ignore */
    }
    const coarse = game.input && game.input.isTouch;
    this.pixelRatio = Math.min(dpr, coarse ? 1.35 : 1.8);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(game.W, game.H, false);
    this.renderer.shadowMap.enabled = !coarse;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this._perf = { frames: 0, acc: 0, last: 0, downgraded: false };
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(AMBIENT.meadow.fog, 520, 1320);
    this.scene.background = new THREE.Color(AMBIENT.meadow.sky);

    this.camera = new THREE.PerspectiveCamera(36, game.W / game.H, 10, 3400);
    this.time = 0;
    this._lastNow = 0;

    this.glowTex = this._makeGlowTexture();
    this.dummy = new THREE.Object3D();

    this._setupLights();
    this._buildTerrain();
    this._buildProps();
    this._buildStructures();
    this._buildShards();
    this._buildArenaFx();
    this._buildPlayer();
    this._buildBossVisual();

    this.enemyVisuals = new Map();
    this.pickupVisuals = new Map();
    this.projectileVisuals = new Map();
    this.ringMeshes = [];
    this.boss = { ref: null };

    this._applyAtmosphere([1, 0, 0, 0]);
  }

  // ------------------------------------------------------------------ utils
  _makeGlowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.6)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  _glowSprite(color, size, opacity = 1) {
    const mat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.scale.setScalar(size);
    return s;
  }

  _mat4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    return m;
  }

  _part(geo, color, matrix) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    // asegurar mismos atributos que el resto
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  }

  _merge(parts, material) {
    const merged = mergeGeometries(parts, false);
    if (!merged) throw new Error('mergeGeometries falló');
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  _vcolMat(opts = {}) {
    return new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
      flatShading: true,
      ...opts,
    });
  }

  // ------------------------------------------------------------------ luces
  _setupLights() {
    this.hemi = new THREE.HemisphereLight(0xdff2ff, 0x3d5232, 1.15);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -320;
    sc.right = 320;
    sc.top = 320;
    sc.bottom = -320;
    sc.near = 20;
    sc.far = 1100;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 1.2;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
  }

  // ------------------------------------------------------------------ terreno
  _buildTerrain() {
    const w = this.world;
    const tex = new THREE.CanvasTexture(w.terrain);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const geo = new THREE.PlaneGeometry(w.width, w.height);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.96, metalness: 0 });
    const ground = new THREE.Mesh(geo, mat);
    ground.position.set(w.width / 2, 0, w.height / 2);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Suelo exterior para que no se vea el vacío tras la niebla
    const base = new THREE.Mesh(
      new THREE.PlaneGeometry(16000, 16000),
      new THREE.MeshStandardMaterial({ color: 0x16281f, roughness: 1 })
    );
    base.rotation.x = -Math.PI / 2;
    base.position.set(w.width / 2, -2, w.height / 2);
    this.scene.add(base);

    // Estanque
    const pond = new THREE.Mesh(
      new THREE.CircleGeometry(70, 28),
      new THREE.MeshStandardMaterial({ color: 0x2a5f6b, roughness: 0.18, metalness: 0.35, transparent: true, opacity: 0.88 })
    );
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(1.34, 0.98, 1);
    pond.position.set(w.pond.x, 0.9, w.pond.y);
    this.scene.add(pond);
    const pondGlow = this._glowSprite(0x9fe0d8, 130, 0.22);
    pondGlow.position.set(w.pond.x, 8, w.pond.y);
    this.scene.add(pondGlow);
  }

  // ------------------------------------------------------------------ props
  _buildProps() {
    const w = this.world;
    const rng = seeded(4242);

    // --- Árboles por bioma y variante
    for (let r = 0; r < 4; r++) {
      for (let v = 0; v < 2; v++) {
        const list = w.props.filter((p) => p.type === 'tree' && p.sprite === `tree_${r}_${v}`);
        if (!list.length) continue;
        const geo = this._treeGeometry(TREE_PAL[r], v, r * 17 + v * 5 + 3);
        const mat = this._vcolMat({ roughness: 0.95 });
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        list.forEach((p, i) => {
          const s = p.scale || 1;
          this.dummy.position.set(p.x, 0, p.y);
          this.dummy.rotation.set(0, p.ph || 0, 0);
          this.dummy.scale.set(s, s, s);
          this.dummy.updateMatrix();
          mesh.setMatrixAt(i, this.dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        this.scene.add(mesh);
      }
    }

    // --- Rocas
    for (let v = 0; v < 3; v++) {
      const list = w.props.filter((p) => p.type === 'rock' && p.sprite === `rock_${v}`);
      if (!list.length) continue;
      const geo = new THREE.IcosahedronGeometry(24, 1);
      geo.translate(0, 17, 0);
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      list.forEach((p, i) => {
        const s = p.scale || 1;
        const rr = seeded(v * 31 + i * 7 + 1);
        this.dummy.position.set(p.x, 0, p.y);
        this.dummy.rotation.set(0, rr() * TAU, 0);
        this.dummy.scale.set(s * (0.85 + rr() * 0.4), s * (0.7 + rr() * 0.5), s * (0.85 + rr() * 0.4));
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
        _c.setHex(0x8a8f88).lerp(_c2.setHex(0x5c7658), rr() * 0.65 + (v === 2 ? 0.2 : 0));
        mesh.setColorAt(i, _c);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.scene.add(mesh);
    }

    // --- Arbustos por bioma
    for (let r = 0; r < 4; r++) {
      for (let v = 0; v < 2; v++) {
        const list = w.props.filter((p) => p.type === 'bush' && p.sprite === `bush_${r}_${v}`);
        if (!list.length) continue;
        const geo = this._bushGeometry(TREE_PAL[r], v, 77 + r * 13 + v * 5);
        const mat = this._vcolMat();
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        mesh.castShadow = true;
        list.forEach((p, i) => {
          const s = (p.scale || 1) * 0.72;
          this.dummy.position.set(p.x, 0, p.y);
          this.dummy.rotation.set(0, p.ph || 0, 0);
          this.dummy.scale.set(s, s, s);
          this.dummy.updateMatrix();
          mesh.setMatrixAt(i, this.dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        this.scene.add(mesh);
      }
    }

    // --- Hierba y flores instanciadas
    this._buildMeadowDressing(rng);
  }

  _treeGeometry(pal, variant, seed) {
    const rnd = seeded(seed);
    const parts = [];
    // tronco
    parts.push(this._part(new THREE.CylinderGeometry(6.5, 10.5, 76, 6), pal.trunk, this._mat4(0, 38, 0)));
    parts.push(this._part(new THREE.CylinderGeometry(4.2, 6.5, 40, 5), pal.trunkDark, this._mat4(3, 82, 2, 0.08, 0, 0.12)));
    // raíces
    for (const s of [-1, 1]) {
      parts.push(this._part(new THREE.ConeGeometry(5.5, 24, 5), pal.trunkDark, this._mat4(s * 15, 6, 4, 0.2 * s, 0, s * -1.15)));
    }
    // copa en 3 capas
    const blobs = [
      [0, 120, 0, 40],
      [-30 + (variant ? 6 : 0), 110, 8, 32],
      [32, 112, -4, 33],
      [-12, 142, -10, 30],
      [18, 148, 10, 28],
      [0, 100, -26, 30],
    ];
    for (const [x, y, z, r] of blobs) {
      parts.push(this._part(new THREE.IcosahedronGeometry(r, 1), pal.dark, this._mat4(x, y, z, 0, rnd() * TAU, 0, 1, 0.82, 1)));
    }
    for (const [x, y, z, r] of blobs.slice(0, 5)) {
      parts.push(this._part(new THREE.IcosahedronGeometry(r * 0.72, 1), pal.mid, this._mat4(x - 6, y + 8, z + 3, 0, rnd() * TAU, 0, 1, 0.8, 1)));
    }
    for (const [x, y, z, r] of blobs.slice(0, 3)) {
      parts.push(this._part(new THREE.IcosahedronGeometry(r * 0.42, 1), pal.light, this._mat4(x - 12, y + 16, z + 6, 0, rnd() * TAU, 0, 1, 0.8, 1)));
    }
    for (let i = 0; i < 7; i++) {
      const a = rnd() * TAU;
      const rr = 26 + rnd() * 24;
      parts.push(this._part(new THREE.IcosahedronGeometry(4.5, 0), pal.accent, this._mat4(Math.cos(a) * rr, 112 + rnd() * 36, Math.sin(a) * rr * 0.9, 0, 0, 0)));
    }
    return mergeGeometries(parts, false);
  }

  _bushGeometry(pal, variant, seed) {
    const rnd = seeded(seed);
    const parts = [];
    const n = 4 + (variant ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd();
      const rr = 8 + rnd() * 8;
      parts.push(this._part(new THREE.IcosahedronGeometry(10 + rnd() * 4, 1), pal.dark, this._mat4(Math.cos(a) * rr, 9 + rnd() * 3, Math.sin(a) * rr * 0.8, 0, rnd() * TAU, 0, 1, 0.85, 1)));
    }
    parts.push(this._part(new THREE.IcosahedronGeometry(12, 1), pal.mid, this._mat4(-2, 17, 2, 0, rnd() * TAU, 0, 1.1, 0.7, 1)));
    parts.push(this._part(new THREE.IcosahedronGeometry(6, 1), pal.light, this._mat4(-5, 23, 3)));
    if (variant) {
      for (let i = 0; i < 4; i++) {
        parts.push(this._part(new THREE.IcosahedronGeometry(2.4, 0), pal.accent, this._mat4(-8 + rnd() * 16, 18 + rnd() * 6, -4 + rnd() * 12)));
      }
    }
    return mergeGeometries(parts, false);
  }

  _buildMeadowDressing(rng) {
    const w = this.world;
    // Recolectar posiciones válidas
    const blades = [];
    const flowers = [];
    const glowDots = [];
    const tree = (x, y) => {
      if (w._onPath(x, y)) return false;
      if (w._onPondEllipse(x, y, 6)) return false;
      if ((x - w.arena.x) ** 2 + (y - w.arena.y) ** 2 < (w.arena.r + 6) ** 2) return false;
      if (x < 50 || y < 50 || x > w.width - 50 || y > w.height - 50) return false;
      return true;
    };

    // Matas: 6500 briznas
    let guard = 0;
    while (blades.length < 6500 && guard < 14000) {
      guard++;
      const x = 40 + rng() * (w.width - 80);
      const y = 40 + rng() * (w.height - 80);
      if (!tree(x, y)) continue;
      const wx = w.weightsAt(x, y);
      const t = rng();
      let bi = 0;
      let acc = 0;
      for (let i = 0; i < 4; i++) {
        acc += wx[i];
        if (t <= acc) {
          bi = i;
          break;
        }
      }
      // menos densidad en caminos y zonas despejadas
      if (rng() < 0.18) continue;
      const h = bi === 2 ? 1.5 + rng() * 1.0 : bi === 1 ? 1.25 + rng() * 0.9 : 0.8 + rng() * 0.9;
      const col = BIOMES[bi].tuft[Math.floor(rng() * BIOMES[bi].tuft.length)];
      blades.push({
        x,
        z: y,
        y: (14 * h) / 2,
        sx: 0.85 + rng() * 0.55,
        sy: h,
        ry: rng() * TAU,
        rz: (rng() - 0.5) * 0.25,
        color: srgb(col, bi === 3 ? 0.85 : 1),
      });
    }
    const bladeGeo = new THREE.ConeGeometry(2.3, 14, 3, 1, true);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true, side: THREE.DoubleSide });
    const bladeMesh = new THREE.InstancedMesh(bladeGeo, bladeMat, blades.length);
    blades.forEach((b, i) => {
      this.dummy.position.set(b.x, b.y, b.z);
      this.dummy.rotation.set(b.rz, b.ry, b.rz * 0.4);
      this.dummy.scale.set(b.sx, b.sy, b.sx);
      this.dummy.updateMatrix();
      bladeMesh.setMatrixAt(i, this.dummy.matrix);
      bladeMesh.setColorAt(i, b.color);
    });
    bladeMesh.instanceMatrix.needsUpdate = true;
    if (bladeMesh.instanceColor) bladeMesh.instanceColor.needsUpdate = true;
    this.scene.add(bladeMesh);

    // Flores: 1400
    guard = 0;
    while (flowers.length < 1400 && guard < 5000) {
      guard++;
      const x = 50 + rng() * (w.width - 100);
      const y = 50 + rng() * (w.height - 100);
      if (!tree(x, y)) continue;
      const wx = w.weightsAt(x, y);
      const t = rng();
      let bi = 0;
      let acc = 0;
      for (let i = 0; i < 4; i++) {
        acc += wx[i];
        if (t <= acc) {
          bi = i;
          break;
        }
      }
      if (rng() > 0.42 + wx[bi] * 0.7) continue;
      const palettes = [
        [[250, 248, 236], [246, 206, 96], [236, 228, 190], [228, 98, 82]],
        [[206, 174, 236], [150, 112, 192], [224, 186, 240]],
        [[248, 216, 130], [255, 232, 160], [226, 178, 84]],
        [[126, 226, 206], [180, 250, 226], [96, 190, 176]],
      ];
      const col = palettes[bi][Math.floor(rng() * palettes[bi].length)];
      const item = {
        x,
        z: y,
        y: 14 + rng() * 8,
        s: 3.4 + rng() * 3.2,
        color: srgb(col),
        bi,
      };
      if (bi === 3) glowDots.push(item);
      else flowers.push(item);
    }
    const flowerGeo = new THREE.IcosahedronGeometry(1, 0);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, flatShading: true });
    const flowerMesh = new THREE.InstancedMesh(flowerGeo, flowerMat, flowers.length);
    flowers.forEach((f, i) => {
      this.dummy.position.set(f.x, f.y, f.z);
      this.dummy.rotation.set(0, rng() * TAU, 0);
      this.dummy.scale.set(f.s, f.s * 0.55, f.s);
      this.dummy.updateMatrix();
      flowerMesh.setMatrixAt(i, this.dummy.matrix);
      flowerMesh.setColorAt(i, f.color);
    });
    flowerMesh.instanceMatrix.needsUpdate = true;
    if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
    this.scene.add(flowerMesh);

    if (glowDots.length) {
      const glowGeo = new THREE.IcosahedronGeometry(1, 0);
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const glowMesh = new THREE.InstancedMesh(glowGeo, glowMat, glowDots.length);
      glowDots.forEach((f, i) => {
        this.dummy.position.set(f.x, f.y, f.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(f.s, f.s * 0.55, f.s);
        this.dummy.updateMatrix();
        glowMesh.setMatrixAt(i, this.dummy.matrix);
        glowMesh.setColorAt(i, f.color);
      });
      glowMesh.instanceMatrix.needsUpdate = true;
      if (glowMesh.instanceColor) glowMesh.instanceColor.needsUpdate = true;
      this.scene.add(glowMesh);
    }
  }

  // ------------------------------------------------------------------ estructuras
  _buildStructures() {
    const w = this.world;
    const stoneMat = this._vcolMat();
    const yellowMat = this._glowSprite(0xffcc88, 60, 0.5);

    // --- Santuario (ruina circular crema con bandas y banderines)
    const sg = new THREE.Group();
    sg.position.set(w.shrine.x, 0, w.shrine.y + 14);
    const shrineParts = [];
    shrineParts.push(this._part(new THREE.CylinderGeometry(64, 74, 16, 14), 0xcdbb96, this._mat4(0, 8, 0)));
    shrineParts.push(this._part(new THREE.CylinderGeometry(58, 64, 6, 14), 0xe4d4ae, this._mat4(0, 19, 0)));
    // cúpula
    const dome = new THREE.SphereGeometry(56, 20, 12, 0, TAU, 0, Math.PI * 0.5);
    shrineParts.push(this._part(dome, 0xe6d6ae, this._mat4(0, 22, 0, 0, 0, 0, 1.02, 0.95, 1.02)));
    shrineParts.push(this._part(new THREE.SphereGeometry(10, 10, 8), 0xd8c69c, this._mat4(0, 78, 0)));
    // nervaduras
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0, 78, 0),
        new THREE.Vector3(Math.sin(a) * 40, 58, Math.cos(a) * 40),
        new THREE.Vector3(Math.sin(a) * 58, 22, Math.cos(a) * 58)
      );
      const tube = new THREE.TubeGeometry(curve, 10, 1.7, 4, false);
      shrineParts.push(this._part(tube, 0xb6a078, null));
    }
    // bandas horizontales
    for (const [y, rr] of [[34, 57.5], [48, 52], [62, 41]]) {
      const torus = new THREE.TorusGeometry(rr, 1.6, 4, 28);
      shrineParts.push(this._part(torus, 0xb6a078, this._mat4(0, y, 0, Math.PI / 2, 0, 0)));
    }
    // entrada (fuera del radio de la cúpula para que se vea desde el sur)
    shrineParts.push(this._part(new THREE.BoxGeometry(28, 34, 12), 0x15111a, this._mat4(0, 17, 62)));
    shrineParts.push(this._part(new THREE.CircleGeometry(14, 16, 0, Math.PI), 0x15111a, this._mat4(0, 34, 68.2)));
    shrineParts.push(this._part(new THREE.BoxGeometry(36, 4, 8), 0x8f7a56, this._mat4(0, 7, 63)));
    // banderines
    for (const [fx, fy, fz, col] of [[-40, 40, 52, 0xc33a36], [42, 42, 50, 0xe4b84c], [-58, 32, 24, 0x5e8f80], [62, 30, 20, 0xc33a36]]) {
      shrineParts.push(this._part(new THREE.ConeGeometry(6, 14, 3), col, this._mat4(fx, fy, fz, 0, 0, 0, 1, 1, 0.25)));
    }
    const shrineMesh = this._merge(shrineParts, stoneMat);
    sg.add(shrineMesh);
    sg.scale.setScalar(0.84);
    // luz cálida de la entrada
    this.shrineLight = new THREE.PointLight(0xffc27a, 1600, 300, 2);
    this.shrineLight.position.set(0, 24, 64);
    sg.add(this.shrineLight);
    this.shrineGlow = this._glowSprite(0xffc888, 120, 0.55);
    this.shrineGlow.position.set(0, 22, 62);
    sg.add(this.shrineGlow);
    this.scene.add(sg);

    // --- Altares
    this.altarObjs = {};
    for (const a of w.altars) {
      const g = new THREE.Group();
      g.position.set(a.x, 0, a.y);
      const parts = [];
      parts.push(this._part(new THREE.CylinderGeometry(19, 27, 34, 8), 0x8d9188, this._mat4(0, 17, 0)));
      parts.push(this._part(new THREE.CylinderGeometry(26, 20, 8, 8), 0x6f746e, this._mat4(0, 38, 0)));
      parts.push(this._part(new THREE.CylinderGeometry(26, 17, 11, 10, 1, true), 0x9a9d92, this._mat4(0, 47, 0)));
      const bowl = new THREE.Mesh(new THREE.CircleGeometry(17, 16), new THREE.MeshStandardMaterial({ color: 0x202628, roughness: 0.9 }));
      bowl.rotation.x = -Math.PI / 2;
      bowl.position.y = 51.5;
      g.add(bowl);
      // runas talladas
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * TAU + 0.4;
        parts.push(this._part(new THREE.BoxGeometry(4, 10, 2), 0x5a605a, this._mat4(Math.sin(ang) * 24, 24, Math.cos(ang) * 24, 0, ang, 0)));
      }
      g.add(this._merge(parts, stoneMat));
      // cristal y llama
      const crystalMat = new THREE.MeshStandardMaterial({ color: 0x9ff0d6, emissive: 0x66e8c4, emissiveIntensity: 1.6, roughness: 0.35, flatShading: true });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(8, 0), crystalMat);
      crystal.position.y = 60;
      crystal.visible = !!a.lit;
      g.add(crystal);
      const light = new THREE.PointLight(0x84e8ca, a.lit ? 1900 : 0, 340, 2);
      light.position.set(0, 64, 0);
      g.add(light);
      const glow = this._glowSprite(0x8af0d2, 95, a.lit ? 0.6 : 0);
      glow.position.set(0, 60, 0);
      g.add(glow);
      this.scene.add(g);
      this.altarObjs[a.id] = { group: g, crystal, light, glow, bowl };
    }

    // --- Monolitos
    const monoParts = [];
    for (const t of w.tablets) {
      const ry = (t.id * 1.3) % TAU;
      monoParts.push(this._part(new THREE.BoxGeometry(22, 62, 15), 0x556466, this._mat4(t.x, 31, t.y, 0, ry, 0.04)));
      monoParts.push(this._part(new THREE.CylinderGeometry(11, 14, 10, 5), 0x445254, this._mat4(t.x, 64, t.y, 0, ry, 0)));
    }
    this.scene.add(this._merge(monoParts, stoneMat));
    this.runeMats = [];
    this.runeSprites = [];
    for (const t of w.tablets) {
      const ry = (t.id * 1.3) % TAU;
      const runeMat = new THREE.MeshBasicMaterial({ color: 0x7ee8cc, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const rune = new THREE.Mesh(new THREE.PlaneGeometry(9, 30), runeMat);
      rune.position.set(t.x + Math.sin(ry) * 8.1, 34, t.y + Math.cos(ry) * 8.1);
      rune.rotation.y = ry;
      this.scene.add(rune);
      this.runeMats.push(runeMat);
      const gl = this._glowSprite(0x7ee8cc, 46, 0.28);
      gl.position.set(t.x, 36, t.y);
      this.scene.add(gl);
      this.runeSprites.push(gl);
    }

    // --- Piedras del claro y de la barrera
    const stoneParts = [];
    const arenaStones = w.props.filter((p) => p.sprite === 'arenaStone');
    arenaStones.forEach((p, i) => {
      const s = p.scale || 1;
      stoneParts.push(this._part(new THREE.BoxGeometry(26, 74, 24), 0x46585a, this._mat4(p.x, 37 * s, p.y, 0, p.ph || 0, 0.04, s, s, s)));
      stoneParts.push(this._part(new THREE.CylinderGeometry(13, 18, 12, 6), 0x3a4a4c, this._mat4(p.x, 74 * s, p.y, 0, p.ph || 0, 0, s, s, s)));
      stoneParts.push(this._part(new THREE.ConeGeometry(4, 8, 4), 0xc85048, this._mat4(p.x, 54 * s, p.y, 0, p.ph || 0, Math.PI / 4, s, s, s)));
    });
    const gateStones = w.props.filter((p) => p.sprite === 'gateStone');
    gateStones.forEach((p) => {
      stoneParts.push(this._part(new THREE.BoxGeometry(26, 84, 22), 0x3c4e50, this._mat4(p.x, 42, p.y, 0, p.ph || 0, 0.03)));
      stoneParts.push(this._part(new THREE.CylinderGeometry(13, 18, 12, 6), 0x2f3e40, this._mat4(p.x, 84, p.y, 0, p.ph || 0, 0)));
    });
    this.scene.add(this._merge(stoneParts, stoneMat));

    // --- Barrera de espinas del claro
    this.gateGroup = new THREE.Group();
    this.gateGroup.position.set(w.gate.x, 0, w.gate.y);
    const gdx = w.arena.x - w.gate.x;
    const gdy = w.arena.y - w.gate.y;
    const gdl = Math.hypot(gdx, gdy) || 1;
    const ang = Math.atan2(gdx, gdy); // yaw para que +Z apunte al claro
    this.gateGroup.rotation.y = ang;
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x284734, roughness: 0.9, flatShading: true });
    const vineParts = [];
    for (let k = 0; k < 5; k++) {
      const off = (k - 2) * 16;
      const pts = [];
      for (let j = 0; j <= 6; j++) {
        const t = j / 6;
        pts.push(new THREE.Vector3(-46 + t * 92, 8 + Math.sin(t * Math.PI) * (40 + k * 6) + (k % 2) * 8, off * 0.3 + Math.sin(t * Math.PI * 2 + k) * 8));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      vineParts.push(this._part(new THREE.TubeGeometry(curve, 14, 5.5 - Math.abs(k - 2), 5, false), k % 2 ? 0x284734 : 0x3a5c42, null));
    }
    for (let k = 0; k < 10; k++) {
      const bx = -44 + (k / 9) * 88;
      vineParts.push(this._part(new THREE.ConeGeometry(4.5, 18, 4), 0xc85656, this._mat4(bx, 20 + (k % 3) * 12, 12, 0.2, 0, (k % 2 ? 0.25 : -0.25))));
    }
    this.gateMesh = this._merge(vineParts, this._vcolMat());
    this.gateGroup.add(this.gateMesh);
    this.gateGlow = this._glowSprite(0xe06666, 150, 0.3);
    this.gateGlow.position.set(0, 28, 0);
    this.gateGroup.add(this.gateGlow);
    this.scene.add(this.gateGroup);
  }

  _buildShards() {
    const w = this.world;
    this.shardObjs = [];
    const geo = new THREE.OctahedronGeometry(8.5, 0);
    for (const s of w.shards) {
      const g = new THREE.Group();
      g.position.set(s.x, 0, s.y);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffe6a8 });
      const crystal = new THREE.Mesh(geo, mat);
      crystal.position.y = 26;
      crystal.scale.set(0.85, 1.25, 0.85);
      g.add(crystal);
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(4.2, 0), new THREE.MeshBasicMaterial({ color: 0xfffbe8 }));
      core.position.y = 26;
      g.add(core);
      const glow = this._glowSprite(0xffd98c, 86, 0.72);
      glow.position.y = 26;
      g.add(glow);
      g.visible = !s.collected;
      this.scene.add(g);
      this.shardObjs.push({ group: g, crystal, core, glow });
    }
  }

  _buildArenaFx() {
    const w = this.world;
    const mkRing = (rIn, rOut, color, opacity) => {
      const geo = new THREE.RingGeometry(rIn, rOut, 72);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      return mesh;
    };
    this.arenaRing1 = mkRing(176, 182, 0x76e0c4, 0.28);
    this.arenaRing1.position.set(w.arena.x, 1.5, w.arena.y);
    this.scene.add(this.arenaRing1);
    this.arenaRing2 = mkRing(116, 120, 0x76e0c4, 0.16);
    this.arenaRing2.position.set(w.arena.x, 1.3, w.arena.y);
    this.scene.add(this.arenaRing2);

    // Telegraph del golpe del jefe
    this.telGroup = new THREE.Group();
    const telFillMat = new THREE.MeshBasicMaterial({ color: 0xff6a50, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const telFill = new THREE.Mesh(new THREE.CircleGeometry(1, 40), telFillMat);
    telFill.rotation.x = -Math.PI / 2;
    this.telGroup.add(telFill);
    const telRingMat = new THREE.MeshBasicMaterial({ color: 0xff8a6a, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const telRing = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.0, 48), telRingMat);
    telRing.rotation.x = -Math.PI / 2;
    telRing.position.y = 0.5;
    this.telGroup.add(telRing);
    const telInnerMat = new THREE.MeshBasicMaterial({ color: 0xff9a7a, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const telInner = new THREE.Mesh(new THREE.CircleGeometry(1, 32), telInnerMat);
    telInner.rotation.x = -Math.PI / 2;
    telInner.position.y = 0.8;
    this.telGroup.add(telInner);
    this.telGroup.visible = false;
    this.tel = { group: this.telGroup, fillMat: telFillMat, ringMat: telRingMat, innerMat: telInnerMat, inner: telInner };
    this.scene.add(this.telGroup);

    // Arco de espada
    const slashGeo = new THREE.RingGeometry(24, 60, 30, 1, -1.05, 2.1);
    slashGeo.rotateX(Math.PI / 2);
    this.slashMat = new THREE.MeshBasicMaterial({ color: 0xfff0c4, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.slashMesh = new THREE.Mesh(slashGeo, this.slashMat);
    this.slashMesh.visible = false;
    this.scene.add(this.slashMesh);
  }

  // ------------------------------------------------------------------ Nara
  _buildPlayer() {
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    root.add(tilt);
    const M = {
      cape: new THREE.MeshStandardMaterial({ color: 0xa8262f, roughness: 0.82 }),
      capeDS: new THREE.MeshStandardMaterial({ color: 0xb22a34, roughness: 0.85, side: THREE.DoubleSide }),
      tunic: new THREE.MeshStandardMaterial({ color: 0x8e2830, roughness: 0.85 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xf7dcc2, roughness: 0.72 }),
      hair: new THREE.MeshStandardMaterial({ color: 0x2b2236, roughness: 0.7 }),
      boot: new THREE.MeshStandardMaterial({ color: 0x2a2432, roughness: 0.8 }),
      leather: new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.85 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xe9e4d8, metalness: 0.55, roughness: 0.3 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xe8bf6a, metalness: 0.65, roughness: 0.35 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x2a1e2c }),
    };
    const mesh = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      return m;
    };

    // piernas
    const legs = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 5.2, 24, 0);
      const leg = mesh(new THREE.CylinderGeometry(3.8, 4.4, 18, 7), M.boot, 0, -10, 0);
      const boot = mesh(new THREE.BoxGeometry(8.4, 6.5, 13), M.boot, 0, -21, 2.6);
      pivot.add(leg, boot);
      tilt.add(pivot);
      legs.push(pivot);
    }

    // torso, falda, cinturón, cuello
    const torso = mesh(new THREE.CylinderGeometry(8.6, 12, 24, 10), M.tunic, 0, 36, 0);
    const skirt = mesh(new THREE.ConeGeometry(15.5, 15, 10, 1, true), M.capeDS, 0, 23, 0);
    skirt.material.side = THREE.DoubleSide;
    const belt = mesh(new THREE.CylinderGeometry(12.2, 12.8, 3.4, 10), M.leather, 0, 27, 0);
    const buckle = mesh(new THREE.BoxGeometry(5, 4, 1.6), M.gold, 0, 27, 12.6);
    const collar = mesh(new THREE.CylinderGeometry(7.5, 13.5, 8, 10), M.cape, 0, 47, 0);
    tilt.add(torso, skirt, belt, buckle, collar);

    // cabeza
    const head = new THREE.Group();
    head.position.set(0, 56, 0);
    const face = mesh(new THREE.SphereGeometry(8.2, 16, 12), M.skin, 0, 0, 0);
    head.add(face);
    // casquete de pelo (parte superior y trasera, peinado hacia atrás para dejar ver la cara)
    const hairTop = mesh(new THREE.SphereGeometry(8.9, 16, 10, 0, TAU, 0, Math.PI * 0.55), M.hair, 0, 1.2, -1.4);
    hairTop.rotation.x = -0.52;
    const hairBack = mesh(new THREE.SphereGeometry(7.4, 12, 10), M.hair, 0, -1.6, -5.2);
    hairBack.scale.set(1.02, 1.18, 0.95);
    const ponytail = mesh(new THREE.ConeGeometry(3.3, 18, 6), M.hair, 0, -6, -11.5);
    ponytail.rotation.x = 2.05;
    const bangs = mesh(new THREE.SphereGeometry(6.0, 12, 8), M.hair, 0, 6.2, 3.4);
    bangs.scale.set(1.08, 0.4, 0.55);
    head.add(hairTop, hairBack, ponytail, bangs);
    // ojos, brillos, cejas y nariz (mirando a +Z)
    for (const sx of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(1.55, 10, 8), M.eye, sx * 3.1, 1.4, 7.9);
      eye.scale.set(1, 1.2, 0.55);
      head.add(eye);
      const shine = mesh(new THREE.SphereGeometry(0.5, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), sx * 3.1 - 0.5, 1.95, 8.72);
      head.add(shine);
      const brow = mesh(new THREE.BoxGeometry(3.6, 0.8, 1), M.hair, sx * 3.1, 3.6, 7.9);
      brow.rotation.z = -sx * 0.12;
      head.add(brow);
    }
    const nose = mesh(new THREE.ConeGeometry(1.1, 2.4, 5), M.skin, 0, -1.2, 8.5);
    nose.rotation.x = Math.PI / 2;
    head.add(nose);
    const mouth = mesh(new THREE.BoxGeometry(2.6, 0.8, 0.8), new THREE.MeshStandardMaterial({ color: 0xb86458, roughness: 0.8 }), 0, -4.2, 7.6);
    head.add(mouth);
    tilt.add(head);

    // brazos
    const arms = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 10.5, 44, 0);
      const arm = mesh(new THREE.CapsuleGeometry(3.1, 13, 4, 7), M.cape, 0, -9, 0);
      const hand = mesh(new THREE.SphereGeometry(3.0, 8, 8), M.skin, 0, -19.5, 0);
      pivot.add(arm, hand);
      tilt.add(pivot);
      arms.push(pivot);
    }
    // espada en la mano derecha (+X)
    const sword = new THREE.Group();
    sword.position.set(0, -20, 0);
    const blade = mesh(new THREE.BoxGeometry(2.2, 4.4, 40), M.metal, 0, 0, 20);
    const tip = mesh(new THREE.ConeGeometry(3.1, 8, 4), M.metal, 0, 0, 44);
    tip.rotation.x = Math.PI / 2;
    const guard = mesh(new THREE.BoxGeometry(10, 3, 3), M.gold, 0, 0, -1.5);
    const grip = mesh(new THREE.CylinderGeometry(1.6, 1.6, 10, 6), M.leather, 0, 0, -6);
    grip.rotation.x = Math.PI / 2;
    sword.add(blade, tip, guard, grip);
    sword.rotation.x = -1.05;
    arms[1].add(sword);

    // capa (media cáscara de cono hacia atrás, -Z)
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 46, -3);
    const capeGeo = new THREE.CylinderGeometry(11, 28, 46, 12, 1, true, Math.PI * 0.5, Math.PI);
    const cape = mesh(capeGeo, M.capeDS, 0, -23, 0);
    cape.castShadow = true;
    capePivot.add(cape);
    tilt.add(capePivot);

    root.scale.setScalar(1.16);
    this.scene.add(root);

    // arco de espada se dibuja en el escena principal
    this.playerVis = { root, tilt, legs, arms, head, capePivot, sword, M, yaw: 0, attackWas: 0 };
  }

  // ------------------------------------------------------------------ jefe
  _buildBossVisual() {
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    root.add(tilt);
    const parts = [];
    const rockCols = [0x33504a, 0x3f5e50, 0x4e725e, 0x5f8a6c];
    const blobs = [
      [0, 44, 0, 46, 1.15, 0.95, 1.0],
      [-36, 34, 4, 30, 1, 0.9, 1],
      [36, 34, 2, 30, 1, 0.9, 1],
      [0, 70, -6, 29, 1, 0.85, 1],
      [0, 50, -24, 34, 1, 0.9, 0.9],
      [-20, 62, 4, 24, 1, 0.85, 1],
      [22, 64, 2, 23, 1, 0.85, 1],
    ];
    blobs.forEach(([x, y, z, r, sx, sy, sz], i) => {
      parts.push(this._part(new THREE.IcosahedronGeometry(r, 1), rockCols[i % 3], this._mat4(x, y, z, i * 0.3, i * 0.5, 0, sx, sy, sz)));
    });
    // musgo superior
    blobs.slice(0, 5).forEach(([x, y, z, r], i) => {
      parts.push(this._part(new THREE.IcosahedronGeometry(r * 0.6, 1), i % 2 ? 0x5d9160 : 0x4a7d54, this._mat4(x - 5, y + r * 0.55, z, 0, i, 0, 1.05, 0.5, 1.05)));
    });
    // brotes y flores
    const flowerCols = [0xe896b4, 0x96e6c8, 0xe8d078, 0xc8a0e6, 0xbee89a];
    for (let i = 0; i < 9; i++) {
      const a = i * 1.9;
      const rr = 12 + (i % 4) * 9;
      parts.push(this._part(new THREE.IcosahedronGeometry(4.6, 0), flowerCols[i % 5], this._mat4(Math.cos(a) * rr, 84 + (i % 3) * 10, Math.sin(a) * rr * 0.7 - 6)));
    }
    const bodyMesh = this._merge(parts, this._vcolMat());
    tilt.add(bodyMesh);

    // brazos con garras
    const armGroups = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 50, 48, 4);
      const armParts = [];
      armParts.push(this._part(new THREE.IcosahedronGeometry(17, 1), 0x405a4e, this._mat4(sx * 6, -8, 0, 0, 0, 0, 1, 1.1, 1)));
      armParts.push(this._part(new THREE.IcosahedronGeometry(21, 1), 0x4c6e5a, this._mat4(sx * 16, -36, 8, 0.2, 0.4, 0, 1, 1.0, 1.05)));
      for (let k = -1; k <= 1; k++) {
        armParts.push(this._part(new THREE.ConeGeometry(5, 18, 5), 0x22342e, this._mat4(sx * 16 + k * 9, -58, 14, Math.PI, 0, k * 0.15)));
      }
      armParts.push(this._part(new THREE.IcosahedronGeometry(7, 0), 0x4f7a4c, this._mat4(sx * 4, 0, -6, 0, 0, 0, 1.1, 0.6, 1)));
      const armMesh = this._merge(armParts, this._vcolMat());
      pivot.add(armMesh);
      tilt.add(pivot);
      armGroups.push(pivot);
    }

    // ojos rojos frontales (+Z)
    const eyes = [];
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a44 });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(5.2, 12, 10), eyeMat);
      eye.position.set(sx * 13.5, 55, 40.5);
      eye.scale.set(1.15, 0.8, 0.6);
      tilt.add(eye);
      const gl = this._glowSprite(0xff6048, 46, 0.85);
      gl.position.set(sx * 13.5, 55, 44);
      tilt.add(gl);
      eyes.push({ eye, gl });
    }
    const eyeLight = new THREE.PointLight(0xff5a40, 900, 420, 2);
    eyeLight.position.set(0, 58, 34);
    tilt.add(eyeLight);

    root.visible = false;
    root.scale.setScalar(1.3);
    this.scene.add(root);
    this.bossVis = { root, tilt, armGroups, eyes, eyeLight, yaw: 0 };
  }

  // ------------------------------------------------------------------ render
  _applyAtmosphere(w) {
    const keys = ['meadow', 'purple', 'golden', 'dark'];
    const fogC = [0, 0, 0];
    const skyC = [0, 0, 0];
    const sunC = [0, 0, 0];
    const hemiSkyC = [0, 0, 0];
    const hemiGroundC = [0, 0, 0];
    let sunI = 0;
    let hemiI = 0;
    let fogNear = 0;
    let fogFar = 0;
    let exposure = 0;
    for (let i = 0; i < 4; i++) {
      const a = AMBIENT[keys[i]];
      const k = w[i];
      const fc = new THREE.Color(a.fog);
      const sc = new THREE.Color(a.sky);
      const sn = new THREE.Color(a.sun);
      const hs = new THREE.Color(a.hemiSky);
      const hg = new THREE.Color(a.hemiGround);
      fogC[0] += fc.r * k;
      fogC[1] += fc.g * k;
      fogC[2] += fc.b * k;
      skyC[0] += sc.r * k;
      skyC[1] += sc.g * k;
      skyC[2] += sc.b * k;
      sunC[0] += sn.r * k;
      sunC[1] += sn.g * k;
      sunC[2] += sn.b * k;
      hemiSkyC[0] += hs.r * k;
      hemiSkyC[1] += hs.g * k;
      hemiSkyC[2] += hs.b * k;
      hemiGroundC[0] += hg.r * k;
      hemiGroundC[1] += hg.g * k;
      hemiGroundC[2] += hg.b * k;
      sunI += a.sunI * k;
      hemiI += a.hemiI * k;
      fogNear += a.fogNear * k;
      fogFar += a.fogFar * k;
      exposure += a.exposure * k;
    }
    this.scene.fog.color.setRGB(fogC[0], fogC[1], fogC[2]);
    this.scene.fog.near = fogNear * (this._fogScale || 1);
    this.scene.fog.far = fogFar * (this._fogScale || 1);
    this.scene.background.setRGB(skyC[0], skyC[1], skyC[2]);
    this.sun.color.setRGB(sunC[0], sunC[1], sunC[2]);
    this.sun.intensity = sunI;
    this.hemi.color.setRGB(hemiSkyC[0], hemiSkyC[1], hemiSkyC[2]);
    this.hemi.groundColor.setRGB(hemiGroundC[0], hemiGroundC[1], hemiGroundC[2]);
    this.hemi.intensity = hemiI;
    this.renderer.toneMappingExposure = exposure;
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  project(x, z, h = 30) {
    _v3.set(x, h, z).project(this.camera);
    return { x: (_v3.x * 0.5 + 0.5) * this.game.W, y: (-_v3.y * 0.5 + 0.5) * this.game.H };
  }

  _syncYaw(obj, currentYaw, targetYaw, dt, speed = 16) {
    let d = targetYaw - currentYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return currentYaw + d * (1 - Math.exp(-speed * dt));
  }

  render(game) {
    const now = performance.now() / 1000;
    let dt = this._lastNow ? now - this._lastNow : 0.016;
    this._lastNow = now;
    dt = clamp(dt, 0, 0.05);
    this.time += dt;
    const t = this.time;
    const w = game.world;
    const player = game.player;
    const inTitle = game.state === 'title' || game.state === 'intro';

    // En pantallas verticales/estrechas alejamos la cámara para conservar un ancho
    // de mundo jugable; la niebla se escala con la misma distancia.
    const aspect = game.W / Math.max(1, game.H);
    const cf = aspect < 1.05 ? clamp(0.82 / aspect, 1, 2.4) : 1;
    this._fogScale = cf;
    const farNeed = 3400 * cf;
    if (Math.abs(this.camera.far - farNeed) > 1) {
      this.camera.far = farNeed;
      this.camera.updateProjectionMatrix();
    }

    // --- atmósfera
    this._applyAtmosphere(game.ambientWeights || [1, 0, 0, 0]);

    // --- cámara
    const focusX = game.cam.x + game.W / 2;
    const focusZ = game.cam.y + game.H / 2 + 20;
    let camX = focusX;
    let camZ = focusZ;
    let camPosX = focusX;
    let camPosZ = focusZ + 425 * cf;
    let camH = 655 * cf;
    if (inTitle) {
      camPosX = focusX + Math.sin(t * 0.11) * 130 * cf;
      camPosZ = focusZ + (430 + Math.cos(t * 0.09) * 50) * cf;
      camH = 600 * cf;
    }
    const sh = (game.shakeAmt || 0) * 0.55;
    camPosX += (Math.random() - 0.5) * sh;
    camH += (Math.random() - 0.5) * sh;
    this.camera.position.set(camPosX, camH, camPosZ);
    this.camera.lookAt(camX, inTitle ? 42 : 26, camZ - 8);

    // --- luz solar siguiendo el foco (sombras nítidas cerca del jugador)
    this.sun.position.set(focusX + 190, 420, focusZ + 230);
    this.sun.target.position.set(focusX, 0, focusZ);

    // --- animación de shards
    const darkW = (game.ambientWeights || [1, 0, 0, 0])[3] || 0;
    for (let i = 0; i < this.shardObjs.length; i++) {
      const so = this.shardObjs[i];
      const s = w.shards[i];
      so.group.visible = !s.collected;
      if (s.collected) continue;
      const y = 26 + Math.sin(t * 2.1 + i) * 4;
      so.crystal.position.y = y;
      so.core.position.y = y;
      so.crystal.rotation.y = t * 1.4 + i;
      so.core.rotation.y = -t * 1.9;
      const pulse = 0.72 + 0.25 * Math.sin(t * 3.1 + i);
      so.glow.material.opacity = pulse;
      so.glow.scale.setScalar(84 + 12 * Math.sin(t * 2.6 + i));
    }

    // --- altares
    for (const a of w.altars) {
      const ao = this.altarObjs[a.id];
      if (!ao) continue;
      ao.crystal.visible = !!a.lit;
      if (a.lit) {
        ao.crystal.rotation.y = t * 1.2;
        ao.crystal.position.y = 60 + Math.sin(t * 2.4 + a.id) * 2.5;
        ao.light.intensity = 1800 + 350 * Math.sin(t * 5 + a.id);
        ao.glow.material.opacity = 0.5 + 0.14 * Math.sin(t * 4.2 + a.id);
      } else {
        ao.light.intensity = 0;
        ao.glow.material.opacity = 0;
      }
    }

    // --- santuario / runas / anillos
    if (this.shrineGlow) this.shrineGlow.material.opacity = 0.45 + 0.12 * Math.sin(t * 2.1);
    if (this.shrineLight) this.shrineLight.intensity = 1350 + 250 * Math.sin(t * 2.3);
    for (let i = 0; i < this.runeMats.length; i++) {
      this.runeMats[i].opacity = 0.6 + 0.3 * Math.sin(t * 2.6 + i * 1.7);
      this.runeSprites[i].material.opacity = 0.2 + 0.1 * Math.sin(t * 2.2 + i);
    }
    this.arenaRing1.material.opacity = 0.2 + 0.1 * Math.sin(t * 1.8);
    this.arenaRing2.material.opacity = 0.12 + 0.06 * Math.sin(t * 2.2 + 1);

    // --- barrera
    const barrierOn = w.barrierLocked || game.arenaActive;
    this.gateGroup.visible = barrierOn;
    if (barrierOn) {
      this.gateMesh.position.y = Math.sin(t * 1.4) * 2.5;
      this.gateGlow.material.opacity = 0.22 + 0.12 * Math.sin(t * 2.6);
    }

    // --- jugador (Nara) con rotación real
    if (player) {
      const pv = this.playerVis;
      const moving = player.moving || (Math.hypot(player.dashVx || 0, player.dashVy || 0) > 0 && player.dashTime > 0);
      const aim = player.aim || 0;
      const targetYaw = Math.atan2(Math.cos(aim), Math.sin(aim));
      pv.yaw = this._syncYaw(pv.root, pv.yaw, targetYaw, dt, 18);
      pv.root.position.set(player.x, 0, player.y);
      pv.root.rotation.y = pv.yaw;
      pv.root.visible = !player.dead || game.state === 'title';
      const walk = player.walkPhase || 0;
      const sw = moving ? Math.sin(walk) : 0;
      const idle = Math.sin(t * 2.1);
      pv.tilt.position.y = (moving ? Math.abs(Math.sin(walk)) * 2.2 : idle * 0.7) + 1;
      // piernas
      pv.legs[0].rotation.x = sw * 0.62;
      pv.legs[1].rotation.x = -sw * 0.62;
      // brazos
      pv.arms[0].rotation.x = -sw * 0.45;
      pv.arms[0].rotation.z = 0.12;
      pv.arms[1].rotation.z = -0.12;
      let armR = sw * 0.32 - 0.12;
      let swordRot = -1.05;
      let lean = 0;
      // ataque
      if (player.attackAnim > 0) {
        const p = 1 - player.attackAnim / player.attackAnimMax; // 0..1
        const e = p < 0.35 ? p / 0.35 : 1;
        armR = -2.5 + e * 3.3;
        swordRot = -0.5 + e * 1.2;
        lean = 0.14 * Math.sin(p * Math.PI);
      }
      // esquivar
      if (player.dashTime > 0) {
        lean = 0.42;
        pv.legs[0].rotation.x = -0.7;
        pv.legs[1].rotation.x = 0.85;
        armR = -0.7;
      }
      pv.arms[1].rotation.x = armR;
      pv.sword.rotation.x = swordRot;
      pv.tilt.rotation.x = lerp(pv.tilt.rotation.x, lean, 1 - Math.exp(-14 * dt));
      // capa
      const leanCape = -0.12 - (moving ? 0.26 : 0.03) - (player.dashTime > 0 ? 0.35 : 0);
      pv.capePivot.rotation.x = lerp(pv.capePivot.rotation.x, leanCape + Math.sin(t * 3.1 + walk) * 0.07, 1 - Math.exp(-10 * dt));
      pv.capePivot.rotation.z = Math.sin(t * 2.3 + walk * 0.5) * 0.06 + Math.cos(walk) * (moving ? 0.08 : 0);
      pv.head.rotation.x = Math.sin(t * 1.4) * 0.03;
    }

    // --- arco de espada
    if (player && player.attackAnim > 0) {
      const p = 1 - player.attackAnim / player.attackAnimMax;
      const sweep = player.slashDir * (-0.85 + p * 1.7);
      const ang = player.attackAngle + sweep;
      this.slashMesh.visible = true;
      this.slashMesh.position.set(player.x, 26, player.y);
      this.slashMesh.rotation.y = -ang;
      this.slashMesh.scale.setScalar(0.95 + 0.12 * Math.sin(p * Math.PI));
      this.slashMat.opacity = (1 - p) * 0.85;
    } else {
      this.slashMesh.visible = false;
    }

    // --- enemigos
    const active = new Set();
    const near = (x, z, range = 1000) => Math.abs(x - camX) < range && Math.abs(z - camZ) < range;
    for (const e of game.enemies) {
      if (e.dead) continue;
      let v = this.enemyVisuals.get(e);
      if (!v) {
        v = e instanceof Crawler ? this._buildCrawler(e) : this._buildSpitter(e);
        this.enemyVisuals.set(e, v);
        this.scene.add(v.root);
      }
      active.add(e);
      const vis = near(e.x, e.y);
      v.root.visible = vis;
      if (!vis) continue;
      v.root.position.set(e.x, 0, e.y);
      if (e instanceof Crawler) {
        const face = e.facing != null ? e.facing : e.wanderAng || 0;
        const ty = Math.atan2(Math.cos(face), Math.sin(face));
        v.yaw = this._syncYaw(v.root, v.yaw, ty, dt, 12);
        v.root.rotation.y = v.yaw;
        const sp = e.spawnT > 0 ? 1 - e.spawnT / 0.35 : 1;
        v.root.scale.setScalar(0.35 + 0.65 * sp);
        const ph = t * (e.aggro ? 12 : 6) + e.bob;
        v.body.position.y = 11 + Math.sin(ph * 0.5) * 1.2;
        v.legs.forEach((L, i) => {
          L.rotation.x = Math.sin(ph + (i < 2 ? 0 : Math.PI) + (i % 2 ? Math.PI : 0)) * 0.6;
        });
        v.eyes.forEach((eye) => {
          eye.material.color.setHex(e.aggro ? 0xffc050 : 0xffe9a8);
        });
        v.headBob = Math.sin(ph) * 0.04;
        v.tilt.rotation.z = Math.sin(ph * 0.5) * 0.03;
      } else {
        // Esporero
        const p = game.player;
        const aimA = p ? Math.atan2(p.x - e.x, p.y - e.y) : 0;
        v.yaw = this._syncYaw(v.root, v.yaw, aimA, dt, 8);
        v.root.rotation.y = v.yaw;
        const sp = e.spawnT > 0 ? 1 - e.spawnT / 0.3 : 1;
        v.root.scale.setScalar(0.35 + 0.65 * sp);
        v.bulb.position.y = 38 + Math.sin(t * 2 + e.sway) * 1.6;
        v.bulb.scale.setScalar(1 + e.charge * 0.16);
        v.core.visible = e.charge > 0.12;
        v.core.scale.setScalar(0.5 + e.charge * 1.2);
        v.glow.material.opacity = 0.15 + e.charge * 0.55 + 0.06 * Math.sin(t * 6);
        v.glow.scale.setScalar(34 + e.charge * 26);
        v.stem.rotation.z = Math.sin(t * 1.8 + e.sway) * 0.05;
        v.leaves.rotation.y = Math.sin(t * 1.5 + e.sway) * 0.1;
      }
    }
    for (const [e, v] of this.enemyVisuals) {
      if (!active.has(e)) {
        this.scene.remove(v.root);
        v.root.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) {
            if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
            else o.material.dispose();
          }
        });
        this.enemyVisuals.delete(e);
      }
    }

    // --- jefe
    if (game.boss && game.boss !== this.boss.ref) {
      this.boss.ref = game.boss;
      this.bossVis.yaw = 0;
      this.bossVis.root.scale.setScalar(1.3);
    }
    const bv = this.bossVis;
    const boss = game.boss;
    const bossShow = !!(boss && boss.alive && !game.bossDefeated && game.state !== 'title');
    if (bossShow) {
      bv.root.visible = true;
      let targetYaw = player ? Math.atan2(player.x - boss.x, player.y - boss.y) : 0;
      // El cuerpo sigue a Nara, pero limitamos el giro para que los ojos rojos
      // sigan siendo legibles desde la cámara cenital.
      if (targetYaw > 0.8) targetYaw = 0.8;
      else if (targetYaw < -0.8) targetYaw = -0.8;
      bv.yaw = this._syncYaw(bv.root, bv.yaw, targetYaw, dt, 4.5);
      bv.root.rotation.y = bv.yaw;
      bv.root.position.set(boss.x, 0, boss.y);
      const bob = Math.sin(t * 2.1 + boss.bob) * 3;
      let lift = 0;
      let armAngle = Math.sin(t * 1.6) * 0.14;
      if (boss.state === 'windup') {
        const prog = boss.slamProg || 0;
        const raise = Math.sin(Math.min(1, prog * 1.15) * Math.PI * 0.5);
        lift = raise * 14;
        armAngle = -1.95 * raise;
      } else if (boss.state === 'recover') {
        armAngle = 0.55;
        lift = -4;
      }
      bv.tilt.position.y = bob + lift;
      bv.armGroups[0].rotation.x = armAngle;
      bv.armGroups[1].rotation.x = armAngle;
      bv.armGroups[0].rotation.z = 0.12 + Math.sin(t * 1.7) * 0.05;
      bv.armGroups[1].rotation.z = -0.12 - Math.sin(t * 1.7) * 0.05;
      const glowPulse = 0.7 + 0.3 * Math.sin(t * 3.6);
      const phBoost = boss.phase === 3 ? 1.35 : boss.phase === 2 ? 1.15 : 1;
      bv.eyes.forEach(({ eye, gl }) => {
        eye.material.color.setHex(boss.phase === 3 ? 0xff7850 : 0xff5a44);
        eye.scale.set(1.15 * phBoost, 0.8 * phBoost, 0.6);
        gl.material.opacity = 0.65 + 0.25 * glowPulse;
        gl.scale.setScalar((44 + 10 * glowPulse) * phBoost);
      });
      bv.eyeLight.intensity = (850 + 350 * glowPulse) * phBoost;
      if (boss.hitFlash > 0) {
        bv.tilt.rotation.z = Math.sin(t * 60) * 0.02;
      } else {
        bv.tilt.rotation.z = 0;
      }
    } else if (boss) {
      // desvanecer al derrotarlo
      const s = bv.root.scale.x;
      if (s > 0.05) {
        bv.root.scale.setScalar(s * Math.max(0.6, 1 - dt * 1.6));
        bv.root.position.y = (1 - s) * -20;
      } else {
        bv.root.visible = false;
      }
    } else {
      bv.root.visible = false;
    }

    // --- telegraph del golpe
    if (boss && boss.active && boss.alive && boss.state === 'windup') {
      const prog = boss.slamProg || 0;
      this.telGroup.visible = true;
      this.telGroup.position.set(boss.slamX, 2.2, boss.slamY);
      this.telGroup.scale.setScalar(104);
      this.tel.inner.scale.setScalar(Math.max(0.02, 1 - prog));
      this.tel.fillMat.opacity = 0.12 + 0.08 * prog;
      this.tel.ringMat.opacity = 0.7 + 0.2 * Math.sin(t * 14);
      this.tel.innerMat.opacity = 0.24 + 0.16 * prog;
    } else {
      this.telGroup.visible = false;
    }

    // --- proyectiles
    const pjActive = new Set();
    for (const pr of game.projectiles) {
      pjActive.add(pr);
      let v = this.projectileVisuals.get(pr);
      if (!v) {
        const isBoss = pr.kind === 'boss';
        const g = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(pr.r * 0.95, 10, 8),
          new THREE.MeshBasicMaterial({ color: isBoss ? 0xff8a70 : 0xd8f2a0 })
        );
        const gl = this._glowSprite(isBoss ? 0xff7058 : 0xc8f290, pr.r * 6.2, 0.7);
        g.add(core, gl);
        this.scene.add(g);
        v = { g, core, gl };
        this.projectileVisuals.set(pr, v);
      }
      v.g.position.set(pr.x, 26, pr.y);
      const pulse = 0.85 + 0.2 * Math.sin(t * 18 + pr.x * 0.1);
      v.gl.scale.setScalar(pr.r * 6.2 * pulse);
    }
    for (const [pr, v] of this.projectileVisuals) {
      if (!pjActive.has(pr)) {
        this.scene.remove(v.g);
        v.core.geometry.dispose();
        v.core.material.dispose();
        this.projectileVisuals.delete(pr);
      }
    }

    // --- bayas
    const pkActive = new Set();
    for (const pk of game.pickups) {
      pkActive.add(pk);
      let v = this.pickupVisuals.get(pk);
      if (!v) {
        const g = new THREE.Group();
        const berry = new THREE.Mesh(new THREE.IcosahedronGeometry(6.2, 1), new THREE.MeshStandardMaterial({ color: 0xe0504e, roughness: 0.5 }));
        berry.castShadow = true;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(3.6, 9, 4), new THREE.MeshStandardMaterial({ color: 0x5c8a4e, roughness: 0.8 }));
        leaf.position.set(2.5, 8.5, 0);
        leaf.rotation.z = -0.6;
        const gl = this._glowSprite(0xff7a62, 30, 0.4);
        g.add(berry, leaf, gl);
        this.scene.add(g);
        v = { g, berry, leaf, gl };
        this.pickupVisuals.set(pk, v);
      }
      const bob = Math.sin(t * 3 + pk.ph) * 3;
      v.g.position.set(pk.x, 12 + bob, pk.y);
      v.berry.rotation.y = t * 1.5;
      const fade = clamp(pk.life / 2, 0, 1);
      v.g.scale.setScalar(Math.max(0.05, fade));
    }
    for (const [pk, v] of this.pickupVisuals) {
      if (!pkActive.has(pk)) {
        this.scene.remove(v.g);
        v.berry.geometry.dispose();
        v.berry.material.dispose();
        this.pickupVisuals.delete(pk);
      }
    }

    // --- anillos de efecto
    while (this.ringMeshes.length < game.ringEffects.length) {
      const geo = new THREE.RingGeometry(0.9, 1.0, 56);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.ringMeshes.push(m);
    }
    for (let i = 0; i < this.ringMeshes.length; i++) {
      const m = this.ringMeshes[i];
      const r = game.ringEffects[i];
      if (!r) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      m.position.set(r.x, 3 + i * 0.25, r.y);
      m.scale.setScalar(Math.max(1, r.r));
      m.material.color.set(`rgb(${r.color})`);
      m.material.opacity = clamp(r.life / r.maxLife, 0, 1) * 0.8;
    }

    this.renderer.render(this.scene, this.camera);

    // Calidad adaptativa: si el equipo va lento, baja resolución y sombras.
    if (!this._perf.downgraded) {
      const nowPerf = performance.now();
      if (this._perf.last) this._perf.acc += nowPerf - this._perf.last;
      this._perf.last = nowPerf;
      this._perf.frames++;
      if (this._perf.frames >= 70) {
        const avg = this._perf.acc / this._perf.frames;
        this._perf.frames = 0;
        this._perf.acc = 0;
        if (avg > 38) {
          this._perf.downgraded = true;
          this.pixelRatio = 1;
          this.renderer.setPixelRatio(1);
          this.renderer.setSize(this.game.W, this.game.H, false);
          this.renderer.shadowMap.enabled = false;
          this.sun.castShadow = false;
          this.scene.traverse((o) => {
            if (o.material) {
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              mats.forEach((m) => (m.needsUpdate = true));
            }
          });
        }
      }
    }
  }

  _buildCrawler(e) {
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    root.add(tilt);
    const cols = { 0: 0x365c46, 1: 0x3d5856, 2: 0x525c3a, 3: 0x264c4c };
    const base = cols[e.region] != null ? cols[e.region] : cols[0];
    const mat = new THREE.MeshStandardMaterial({ color: base, roughness: 0.9, flatShading: true });
    const moss = new THREE.MeshStandardMaterial({ color: 0x6a9a5e, roughness: 0.95, flatShading: true });
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0x1c2c26, roughness: 0.9, flatShading: true });
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(12, 1), mat);
    body.scale.set(1.05, 0.82, 1.35);
    body.position.y = 12;
    body.castShadow = true;
    tilt.add(body);
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(7.5, 1), moss);
    top.scale.set(1.25, 0.6, 1.25);
    top.position.set(0, 19, -2);
    top.castShadow = true;
    tilt.add(top);
    // espinas
    for (let i = -1; i <= 1; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(2.4, 9, 4), spikeMat);
      sp.position.set(i * 6, 25, -3 - Math.abs(i) * 2);
      sp.rotation.x = -0.35;
      tilt.add(sp);
    }
    // ojos frontales (+Z)
    const eyes = [];
    for (const sx of [-1, 1]) {
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
      const eye = new THREE.Mesh(new THREE.SphereGeometry(2.3, 8, 8), eyeMat);
      eye.position.set(sx * 4.3, 12.5, 14.4);
      tilt.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(1.0, 6, 6), new THREE.MeshBasicMaterial({ color: 0x1a1e18 }));
      pupil.position.set(sx * 4.3, 12.5, 16.3);
      tilt.add(pupil);
      eyes.push(eye);
      // colmillos
      const fang = new THREE.Mesh(new THREE.ConeGeometry(1.5, 5, 4), new THREE.MeshStandardMaterial({ color: 0xf4ecd6, roughness: 0.6 }));
      fang.position.set(sx * 5.2, 5.2, 16.2);
      fang.rotation.x = Math.PI / 2;
      tilt.add(fang);
    }
    // patas
    const legs = [];
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 9.5, 9, sz * 7.5);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.6, 12, 5), spikeMat);
      leg.position.set(sx * 3.5, -5, 0);
      leg.rotation.z = sx * 0.75;
      leg.castShadow = true;
      pivot.add(leg);
      tilt.add(pivot);
      legs.push(pivot);
    }
    return { root, tilt, body, legs, eyes, yaw: 0 };
  }

  _buildSpitter(e) {
    const root = new THREE.Group();
    const stem = new THREE.Group();
    root.add(stem);
    const green = new THREE.MeshStandardMaterial({ color: 0x3c5c42, roughness: 0.9, flatShading: true });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4c7448, roughness: 0.9, flatShading: true });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x6f9a4a, roughness: 0.7, flatShading: true });
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 4.4, 30, 6), green);
    stalk.position.y = 15;
    stalk.castShadow = true;
    stem.add(stalk);
    const leaves = new THREE.Group();
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(5, 18, 4), leafMat);
      leaf.position.set(sx * 9, 5, 0);
      leaf.rotation.z = sx * -1.25;
      leaf.scale.set(1, 1, 0.5);
      leaves.add(leaf);
    }
    stem.add(leaves);
    const bulb = new THREE.Group();
    bulb.position.y = 38;
    const pod = new THREE.Mesh(new THREE.IcosahedronGeometry(12, 1), bulbMat);
    pod.scale.set(1, 1.1, 1);
    pod.castShadow = true;
    bulb.add(pod);
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(4.6, 10, 8), new THREE.MeshBasicMaterial({ color: 0x16221a }));
    mouth.position.set(0, 2, 10.2);
    bulb.add(mouth);
    const core = new THREE.Mesh(new THREE.SphereGeometry(2.6, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }));
    core.position.set(0, 2, 11.6);
    core.visible = false;
    bulb.add(core);
    // sépalos
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      const sep = new THREE.Mesh(new THREE.ConeGeometry(3, 11, 4), leafMat);
      sep.position.set(Math.sin(a) * 11, 12, Math.cos(a) * 11);
      sep.rotation.set(Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9);
      bulb.add(sep);
    }
    stem.add(bulb);
    const glow = this._glowSprite(0xffe88c, 36, 0.2);
    glow.position.set(0, 40, 6);
    stem.add(glow);
    return { root, stem, bulb, leaves, core, glow, yaw: 0 };
  }
}
