// Renderizador 3D (Three.js) para Corazón de Musgo.
// Usa los mismos datos de mundo y juego que el render 2D: el terreno pintado se
// convierte en textura del suelo y los personajes son modelos low-poly articulados
// que rotan de verdad hacia donde miran.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { BIOMES } from './world.js';
import { Crawler, Spitter } from './entities.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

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

// Contorno estilo ilustración (Hollow Knight / Hades): copia en caras traseras
// ligeramente dilatada y sin luz.
let _outlineMat = null;
function outlineMaterial() {
  if (!_outlineMat) _outlineMat = new THREE.MeshBasicMaterial({ color: 0x0a0812, side: THREE.BackSide });
  return _outlineMat;
}
function addOutline(mesh, k = 1.07) {
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial());
  o.scale.setScalar(k);
  mesh.add(o);
  return mesh;
}
function makeToonGradient() {
  const data = new Uint8Array([62, 126, 194, 255]);
  const t = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter;
  t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    saturation: { value: 1.08 },
    contrast: { value: 1.05 },
    vignette: { value: 0.24 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float saturation; uniform float contrast; uniform float vignette; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      vec2 q = vUv - 0.5;
      float v = smoothstep(0.34, 0.86, length(q));
      c.rgb *= 1.0 - vignette * v;
      gl_FragColor = c;
    }`,
};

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
    this.toonGrad = makeToonGradient();
    this._setupComposer();

    this.glowTex = this._makeGlowTexture();
    this.dummy = new THREE.Object3D();
    this._buildSky();
    this._setupLights();
    this._buildTerrain();
    this._buildProps();
    this._buildStructures();
    this._buildShards();
    this._buildWorldTree();
    this._buildRuins();
    this._buildMotes3D();
    this._buildGhosts3D();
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

  _setupComposer() {
    const w = this.game.W;
    const h = this.game.H;
    this.composer = new EffectComposer(this.renderer);
    this.composer.setPixelRatio(this.pixelRatio);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.34, 0.55, 0.72);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.gradePass = new ShaderPass(GradeShader);
    this.composer.addPass(this.gradePass);
    this.fxaaPass = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaaPass);
    this._updateFxaa();
  }

  _updateFxaa() {
    if (!this.fxaaPass) return;
    const pr = this.pixelRatio || 1;
    const w = Math.max(1, this.game.W * pr);
    const h = Math.max(1, this.game.H * pr);
    this.fxaaPass.material.uniforms['resolution'].value.set(1 / w, 1 / h);
  }

  _toon(color, extra = {}) {
    return new THREE.MeshToonMaterial({ color, gradientMap: this.toonGrad, ...extra });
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

  // ------------------------------------------------------------------ cielo, árbol y ruinas (Elden Ring)
  _buildSky() {
    const geo = new THREE.SphereGeometry(2000, 32, 18);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x33506a) },
        horizonColor: { value: new THREE.Color(0xc9d8c0) },
        glowColor: { value: new THREE.Color(1.0, 0.72, 0.36) },
        glowStrength: { value: 0.35 },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 glowColor; uniform float glowStrength; varying vec3 vDir;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(horizonColor, topColor, smoothstep(-0.08, 0.58, h));
          float band = exp(-abs(h - 0.02) * 6.0) * glowStrength;
          col += glowColor * band * 0.55;
          vec2 sp = d.xz / (0.3 + abs(h));
          float star = step(0.997, hash(floor(sp * 95.0))) * smoothstep(0.22, 0.65, h);
          col += vec3(0.8, 0.88, 1.0) * star * max(0.0, 0.35 - glowStrength * 0.35);
          gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(geo, this.skyMat);
    this.sky.renderOrder = -10;
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  _buildWorldTree() {
    const g = new THREE.Group();
    const tx = 2045;
    const tz = 340;
    g.position.set(tx, 0, tz);
    const trunkParts = [];
    const rock = (geo, color, m) => trunkParts.push(this._part(geo, color, m));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.2;
      rock(new THREE.ConeGeometry(16, 86, 6), 0x4a3f30, this._mat4(Math.cos(a) * 42, 18, Math.sin(a) * 42, 0.9 * Math.sin(a), 0, -0.9 * Math.cos(a)));
    }
    rock(new THREE.CylinderGeometry(30, 48, 240, 10), 0x5a4a36, this._mat4(0, 120, 0, 0.02, 0.3, 0.04));
    rock(new THREE.CylinderGeometry(22, 31, 200, 10), 0x64513a, this._mat4(4, 325, 0, 0.02, 0.9, -0.05));
    rock(new THREE.CylinderGeometry(15, 23, 170, 9), 0x6c583e, this._mat4(0, 490, 0, 0.03, 0.4, 0.05));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.4;
      const bx = Math.cos(a);
      const bz = Math.sin(a);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 430 + (i % 2) * 40, 0),
        new THREE.Vector3(bx * 78, 480 + (i % 3) * 30, bz * 78),
        new THREE.Vector3(bx * 140, 520 + (i % 2) * 35, bz * 140),
        new THREE.Vector3(bx * 176, 548 + (i % 3) * 26, bz * 176),
      ]);
      rock(new THREE.TubeGeometry(curve, 10, 13 - (i % 2) * 2, 6, false), 0x6c583e, null);
    }
    const canopyParts = [];
    const canopyShadow = [];
    const goldCols = [0xf2b84a, 0xd99a34, 0xffcf66, 0xc9882a];
    const rng = seeded(7771);
    for (let i = 0; i < 34; i++) {
      const a = rng() * TAU;
      const rr = 30 + rng() * 150;
      const y = 520 + rng() * 120 - rr * 0.22;
      const r = 40 + rng() * 36;
      canopyParts.push(this._part(new THREE.IcosahedronGeometry(r, 1), goldCols[i % goldCols.length], this._mat4(Math.cos(a) * rr, y, Math.sin(a) * rr, rng(), rng() * 3, rng() * 0.4, 1, 0.82, 1)));
    }
    for (let i = 0; i < 14; i++) {
      const a = rng() * TAU;
      const rr = 20 + rng() * 120;
      const y = 470 + rng() * 60;
      canopyShadow.push(this._part(new THREE.IcosahedronGeometry(30 + rng() * 26, 1), 0x8a5a22, this._mat4(Math.cos(a) * rr, y, Math.sin(a) * rr, 0, rng() * 3, 0, 1.1, 0.8, 1.1)));
    }
    const trunkGeo = mergeGeometries(trunkParts, false);
    trunkGeo.computeVertexNormals();
    const trunkMesh = new THREE.Mesh(trunkGeo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.toonGrad }));
    trunkMesh.castShadow = true;
    addOutline(trunkMesh, 1.025);
    g.add(trunkMesh);
    const shadowGeo = mergeGeometries(canopyShadow, false);
    shadowGeo.computeVertexNormals();
    g.add(new THREE.Mesh(shadowGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })));
    const canopyGeo = mergeGeometries(canopyParts, false);
    canopyGeo.computeVertexNormals();
    const canopyMesh = new THREE.Mesh(canopyGeo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.toonGrad, emissive: 0x6a3c0c, emissiveIntensity: 0.6 }));
    addOutline(canopyMesh, 1.018);
    g.add(canopyMesh);
    const halo = this._glowSprite(0xffc864, 760, 0.42);
    halo.position.set(0, 560, -20);
    g.add(halo);
    const halo2 = this._glowSprite(0xfff0c0, 300, 0.5);
    halo2.position.set(0, 545, 20);
    g.add(halo2);
    const N = 170;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = rng() * TAU;
      const rr = 40 + rng() * 190;
      const y = 470 + rng() * 210;
      pos[i * 3] = Math.cos(a) * rr;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = Math.sin(a) * rr;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const motes = new THREE.Points(
      mg,
      new THREE.PointsMaterial({ map: this.glowTex, color: 0xffe09a, size: 22, sizeAttenuation: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    g.add(motes);
    const light = new THREE.PointLight(0xffc06a, 1700, 1500, 1.6);
    light.position.set(0, 520, 90);
    g.add(light);
    // Escala pensada para la cámara cenital: copa baja y enorme que domine el Pastizal
    g.scale.set(0.8, 0.25, 0.8);
    this.scene.add(g);
    if (this.world && this.world.colliders) this.world.colliders.push({ x: tx, y: tz, r: 42, type: 'tree' });
    this.worldTree = { group: g, motes, halo };
  }

  _buildRuins() {
    const stoneMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.toonGrad });
    const specs = [
      { type: 'arch', x: 560, y: 900, yaw: 0.5 },
      { type: 'arch', x: 1120, y: 960, yaw: -0.42 },
      { type: 'arch', x: 1320, y: 1660, yaw: 0.85 },
      { type: 'arch', x: 2420, y: 760, yaw: 2.2 },
      { type: 'obelisk', x: 1440, y: 420, yaw: 0.35 },
      { type: 'obelisk', x: 2640, y: 1240, yaw: 1.1 },
      { type: 'obelisk', x: 1220, y: 1880, yaw: 0.15 },
    ];
    this.ruinRunes = [];
    this.ruinGems = [];
    for (const sp of specs) {
      const g = new THREE.Group();
      g.position.set(sp.x, 0, sp.y);
      g.rotation.y = sp.yaw;
      const parts = [];
      const stoneCols = [0x4c5a60, 0x5d6c70, 0x3d4a50];
      if (sp.type === 'arch') {
        for (const sx of [-1, 1]) {
          const h = sx < 0 ? 104 : 82;
          parts.push(this._part(new THREE.CylinderGeometry(10, 14, h, 8), stoneCols[sx < 0 ? 0 : 1], this._mat4(sx * 28, h / 2, 0, 0, sx * 0.25, 0)));
          parts.push(this._part(new THREE.BoxGeometry(32, 12, 32), stoneCols[2], this._mat4(sx * 28, 6, 0, 0, sx * 0.2, 0)));
          parts.push(this._part(new THREE.BoxGeometry(34, 10, 32), stoneCols[sx < 0 ? 2 : 0], this._mat4(sx * 28, h + 5, 0, 0, sx * 0.2, 0)));
          parts.push(this._part(new THREE.IcosahedronGeometry(14, 1), 0x4c7a52, this._mat4(sx * 28, h + 13, 0, 0, sx, 0, 1, 0.4, 1)));
        }
        parts.push(this._part(new THREE.TorusGeometry(28, 9, 6, 16, Math.PI * 0.72), stoneCols[0], this._mat4(0, 104, 0, 0, 0, 0.12)));
        for (let k = 0; k < 4; k++) {
          parts.push(this._part(new THREE.BoxGeometry(20 + k * 4, 12, 16), stoneCols[(k + 1) % 3], this._mat4(38 + k * 17, 6, 20 - k * 14, 0.1 * k, 0.5 * k, 0.2 * k)));
        }
        if (this.world && this.world.colliders) {
          for (const sx of [-1, 1]) {
            const lx = sx * 28;
            this.world.colliders.push({ x: sp.x + Math.cos(sp.yaw) * lx, y: sp.y - Math.sin(sp.yaw) * lx, r: 15, type: 'ruin' });
          }
        }
      } else {
        const h = 128;
        parts.push(this._part(new THREE.BoxGeometry(40, 14, 40), stoneCols[2], this._mat4(0, 7, 0, 0, 0.3, 0)));
        parts.push(this._part(new THREE.CylinderGeometry(7, 17, h, 4), stoneCols[0], this._mat4(0, 14 + h / 2, 0, 0.03, Math.PI / 4, 0.05)));
        parts.push(this._part(new THREE.CylinderGeometry(0.5, 7, 20, 4), stoneCols[1], this._mat4(0, 14 + h + 10, 0, 0.03, Math.PI / 4, 0.05)));
        parts.push(this._part(new THREE.IcosahedronGeometry(16, 1), 0x4c7a52, this._mat4(4, 30, 6, 0, 0.5, 0, 1, 0.38, 1)));
        const runeMat = new THREE.MeshBasicMaterial({ color: 0x8ff2d8 });
        const rune = new THREE.Mesh(new THREE.PlaneGeometry(9, 34), runeMat);
        rune.position.set(0, 88, 14.6);
        g.add(rune);
        const gl = this._glowSprite(0x8ff2d8, 46, 0.32);
        gl.position.set(0, 88, 18);
        g.add(gl);
        this.ruinRunes.push({ runeMat, gl });
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(7, 0), new THREE.MeshBasicMaterial({ color: 0xb2ffe6 }));
        gem.position.set(0, 14 + h + 30, 0);
        g.add(gem);
        this.ruinGems.push(gem);
        if (this.world && this.world.colliders) this.world.colliders.push({ x: sp.x, y: sp.y, r: 22, type: 'ruin' });
      }
      const geo = mergeGeometries(parts, false);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, stoneMat);
      mesh.castShadow = true;
      addOutline(mesh, 1.03);
      g.add(mesh);
      this.scene.add(g);
    }
  }

  _buildMotes3D() {
    const N = 150;
    const rng = seeded(5511);
    const bases = [];
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      bases.push({
        x: (rng() - 0.5) * 1300,
        y: 14 + rng() * 240,
        z: (rng() - 0.5) * 900,
        vx: 8 + rng() * 26,
        vz: (rng() - 0.5) * 14,
        ph: rng() * TAU,
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: this.glowTex,
      color: 0xffd27a,
      size: 15,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.motes3D = { geo, points, bases };
  }

  _buildGhosts3D() {
    this.ghostSprites = [];
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xff7a66,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.scene.add(sp);
      this.ghostSprites.push(sp);
    }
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
        const ol = new THREE.InstancedMesh(geo, outlineMaterial(), list.length);
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        list.forEach((p, i) => {
          const s = p.scale || 1;
          this.dummy.position.set(p.x, 0, p.y);
          this.dummy.rotation.set(0, p.ph || 0, 0);
          this.dummy.scale.set(s, s, s);
          this.dummy.updateMatrix();
          mesh.setMatrixAt(i, this.dummy.matrix);
          const so = s * 1.04;
          this.dummy.scale.set(so, so, so);
          this.dummy.updateMatrix();
          ol.setMatrixAt(i, this.dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        ol.instanceMatrix.needsUpdate = true;
        this.scene.add(mesh, ol);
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
      const ol = new THREE.InstancedMesh(geo, outlineMaterial(), list.length);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      list.forEach((p, i) => {
        const s = p.scale || 1;
        const rr = seeded(v * 31 + i * 7 + 1);
        const sx = s * (0.85 + rr() * 0.4);
        const sy = s * (0.7 + rr() * 0.55);
        const sz = s * (0.85 + rr() * 0.4);
        this.dummy.position.set(p.x, 0, p.y);
        this.dummy.rotation.set(0, rr() * TAU, 0);
        this.dummy.scale.set(sx, sy, sz);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
        this.dummy.scale.set(sx * 1.07, sy * 1.07, sz * 1.07);
        this.dummy.updateMatrix();
        ol.setMatrixAt(i, this.dummy.matrix);
        _c.setHex(0x8a8f88).lerp(_c2.setHex(0x5c7658), rr() * 0.65 + (v === 2 ? 0.2 : 0));
        mesh.setColorAt(i, _c);
      });
      mesh.instanceMatrix.needsUpdate = true;
      ol.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.scene.add(mesh, ol);
    }

    // --- Arbustos por bioma
    for (let r = 0; r < 4; r++) {
      for (let v = 0; v < 2; v++) {
        const list = w.props.filter((p) => p.type === 'bush' && p.sprite === `bush_${r}_${v}`);
        if (!list.length) continue;
        const geo = this._bushGeometry(TREE_PAL[r], v, 77 + r * 13 + v * 5);
        const mat = this._vcolMat();
        const mesh = new THREE.InstancedMesh(geo, mat, list.length);
        const ol = new THREE.InstancedMesh(geo, outlineMaterial(), list.length);
        mesh.castShadow = true;
        list.forEach((p, i) => {
          const s = (p.scale || 1) * 0.72;
          this.dummy.position.set(p.x, 0, p.y);
          this.dummy.rotation.set(0, p.ph || 0, 0);
          this.dummy.scale.set(s, s, s);
          this.dummy.updateMatrix();
          mesh.setMatrixAt(i, this.dummy.matrix);
          const so = s * 1.06;
          this.dummy.scale.set(so, so, so);
          this.dummy.updateMatrix();
          ol.setMatrixAt(i, this.dummy.matrix);
        });
        mesh.instanceMatrix.needsUpdate = true;
        ol.instanceMatrix.needsUpdate = true;
        this.scene.add(mesh, ol);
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
    // aguja, emblema flotante, estandartes y anillo de runas
    const spire = new THREE.Mesh(new THREE.ConeGeometry(15, 40, 8), this._toon(0xd9c693));
    spire.position.set(0, 100, 0);
    spire.castShadow = true;
    addOutline(spire, 1.08);
    sg.add(spire);
    this.shrineCrest = new THREE.Mesh(new THREE.OctahedronGeometry(10, 0), new THREE.MeshBasicMaterial({ color: 0xffe2a4 }));
    this.shrineCrest.position.set(0, 130, 0);
    sg.add(this.shrineCrest);
    this.shrineCrestGlow = this._glowSprite(0xffdf9a, 62, 0.75);
    this.shrineCrestGlow.position.set(0, 130, 0);
    sg.add(this.shrineCrestGlow);
    for (const sx of [-1, 1]) {
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(19, 46), new THREE.MeshToonMaterial({ color: 0x9e222c, gradientMap: this.toonGrad, side: THREE.DoubleSide }));
      ban.position.set(sx * 54, 42, 40);
      ban.rotation.y = sx * -0.95;
      sg.add(ban);
    }
    const ringGeo = new THREE.RingGeometry(86, 90, 56);
    ringGeo.rotateX(-Math.PI / 2);
    this.shrineRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    this.shrineRing.position.set(0, 2.4, 0);
    sg.add(this.shrineRing);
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
      const orbiters = [];
      const orbMat = new THREE.MeshBasicMaterial({ color: 0xb2ffe6 });
      for (let k = 0; k < 2; k++) {
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(3.4, 0), orbMat);
        orb.visible = !!a.lit;
        g.add(orb);
        orbiters.push(orb);
      }
      this.scene.add(g);
      this.altarObjs[a.id] = { group: g, crystal, light, glow, bowl, orbiters };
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
    this.runeFloats = [];
    for (const t of w.tablets) {
      const fl = new THREE.Mesh(new THREE.OctahedronGeometry(4.2, 0), new THREE.MeshBasicMaterial({ color: 0x9ff4dc }));
      fl.position.set(t.x, 94, t.y);
      const fg = this._glowSprite(0x8ff0d8, 30, 0.5);
      fg.position.set(t.x, 94, t.y);
      this.scene.add(fl, fg);
      this.runeFloats.push({ mesh: fl, glow: fg });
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

  // ------------------------------------------------------------------ Emma
  _buildPlayer() {
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    root.add(tilt);
    const M = {
      cape: this._toon(0xb12a34),
      capeDS: new THREE.MeshToonMaterial({ color: 0xa8232d, gradientMap: this.toonGrad, side: THREE.DoubleSide }),
      capeDark: this._toon(0x711a23, { side: THREE.DoubleSide }),
      tunic: this._toon(0x932831),
      skin: this._toon(0xf7ddc5),
      hair: this._toon(0x2a2036),
      boot: this._toon(0x2a2432),
      leather: this._toon(0x4a3526),
      gold: new THREE.MeshStandardMaterial({ color: 0xf0c46a, metalness: 0.7, roughness: 0.32 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xece8dc, metalness: 0.6, roughness: 0.28 }),
      eye: new THREE.MeshBasicMaterial({ color: 0x241a2c }),
      rune: new THREE.MeshBasicMaterial({ color: 0xfff0c8 }),
      ribbon: new THREE.MeshToonMaterial({ color: 0xc73a44, gradientMap: this.toonGrad, side: THREE.DoubleSide }),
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
      const leg = mesh(new THREE.CylinderGeometry(3.8, 4.4, 18, 8), M.boot, 0, -10, 0);
      addOutline(leg, 1.1);
      const boot = mesh(new THREE.BoxGeometry(8.6, 6.5, 13.5), M.boot, 0, -21, 2.6);
      addOutline(boot, 1.09);
      const cuff = mesh(new THREE.CylinderGeometry(5.0, 4.6, 3.2, 8), M.leather, 0, -17.4, 0);
      pivot.add(leg, boot, cuff);
      tilt.add(pivot);
      legs.push(pivot);
    }

    // torso, falda, cinturón, cuello
    const torso = mesh(new THREE.CylinderGeometry(8.6, 12, 24, 10), M.tunic, 0, 36, 0);
    addOutline(torso, 1.08);
    const skirt = mesh(new THREE.ConeGeometry(15.5, 15, 10, 1, true), M.capeDS, 0, 23, 0);
    const belt = mesh(new THREE.CylinderGeometry(12.2, 12.8, 3.4, 10), M.leather, 0, 27, 0);
    const buckle = mesh(new THREE.BoxGeometry(5.2, 4, 1.8), M.gold, 0, 27, 12.6);
    const collar = mesh(new THREE.CylinderGeometry(7.5, 13.8, 8, 10), M.cape, 0, 47, 0);
    addOutline(collar, 1.08);
    tilt.add(torso, skirt, belt, buckle, collar);

    // tabardo frontal con emblema dorado
    const tabard = mesh(new THREE.PlaneGeometry(8.6, 27), M.capeDS, 0, 28, 13.1);
    tabard.rotation.x = 0.06;
    tabard.castShadow = false;
    const emblem = mesh(new THREE.OctahedronGeometry(3.3, 0), M.gold, 0, 34.5, 14.3);
    emblem.scale.set(0.75, 1.15, 0.35);
    tilt.add(tabard, emblem);

    // hombreras
    for (const sx of [-1, 1]) {
      const pauldron = mesh(new THREE.SphereGeometry(5.6, 12, 10), M.capeDark, sx * 12.4, 46.2, 0);
      pauldron.scale.set(1.15, 0.7, 1.12);
      addOutline(pauldron, 1.1);
      const stud = mesh(new THREE.SphereGeometry(1.7, 8, 8), M.gold, sx * 12.4, 49.6, 0);
      tilt.add(pauldron, stud);
    }

    // cabeza
    const head = new THREE.Group();
    head.position.set(0, 56, 0);
    const face = mesh(new THREE.SphereGeometry(8.2, 18, 14), M.skin, 0, 0, 0);
    head.add(face);
    // capucha roja detrás de la cabeza
    const hood = mesh(new THREE.SphereGeometry(9.5, 16, 12, 0, TAU, 0, Math.PI * 0.62), M.cape, 0, 2.4, -2.6);
    hood.rotation.x = -0.52;
    hood.scale.set(1.09, 1.02, 1.05);
    addOutline(hood, 1.05);
    const hoodTip = mesh(new THREE.ConeGeometry(3.6, 15, 7), M.capeDark, 0, 7.6, -10.4);
    hoodTip.rotation.x = 1.95;
    head.add(hood, hoodTip);
    const hairTop = mesh(new THREE.SphereGeometry(8.7, 16, 10, 0, TAU, 0, Math.PI * 0.55), M.hair, 0, 1.2, -1.4);
    hairTop.rotation.x = -0.52;
    const hairBack = mesh(new THREE.SphereGeometry(7.3, 12, 10), M.hair, 0, -1.6, -5.2);
    hairBack.scale.set(1.02, 1.18, 0.95);
    const ponytail = mesh(new THREE.ConeGeometry(3.3, 19, 6), M.hair, 0, -6, -11.8);
    ponytail.rotation.x = 2.05;
    const bangs = mesh(new THREE.SphereGeometry(6.0, 12, 8), M.hair, 0, 6.2, 3.4);
    bangs.scale.set(1.08, 0.4, 0.55);
    head.add(hairTop, hairBack, ponytail, bangs);
    addOutline(hairBack, 1.06);
    addOutline(ponytail, 1.07);
    // ojos, brillos, cejas, nariz, boca
    for (const sx of [-1, 1]) {
      const eye = mesh(new THREE.SphereGeometry(1.65, 10, 8), M.eye, sx * 3.1, 1.4, 7.95);
      eye.scale.set(1, 1.25, 0.55);
      head.add(eye);
      const shine = mesh(new THREE.SphereGeometry(0.55, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), sx * 3.1 - 0.5, 2.05, 8.82);
      head.add(shine);
      const brow = mesh(new THREE.BoxGeometry(3.7, 0.85, 1), M.hair, sx * 3.1, 3.75, 7.95);
      brow.rotation.z = -sx * 0.14;
      head.add(brow);
    }
    const nose = mesh(new THREE.ConeGeometry(1.15, 2.5, 5), M.skin, 0, -1.2, 8.55);
    nose.rotation.x = Math.PI / 2;
    const mouth = mesh(new THREE.BoxGeometry(2.7, 0.8, 0.8), new THREE.MeshToonMaterial({ color: 0xc0695c, gradientMap: this.toonGrad }), 0, -4.25, 7.7);
    head.add(nose, mouth);
    tilt.add(head);

    // brazos
    const arms = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 10.8, 44, 0);
      const arm = mesh(new THREE.CapsuleGeometry(3.1, 13, 4, 8), M.cape, 0, -9, 0);
      addOutline(arm, 1.11);
      const hand = mesh(new THREE.SphereGeometry(3.0, 9, 8), M.skin, 0, -19.5, 0);
      const cuff = mesh(new THREE.CylinderGeometry(3.4, 3.4, 2.2, 8), M.gold, 0, -16.2, 0);
      pivot.add(arm, hand, cuff);
      tilt.add(pivot);
      arms.push(pivot);
    }
    // espada con runa brillante
    const sword = new THREE.Group();
    sword.position.set(0, -20, 0);
    const blade = mesh(new THREE.BoxGeometry(2.3, 4.4, 42), M.metal, 0, 0, 22);
    addOutline(blade, 1.16);
    const tip = mesh(new THREE.ConeGeometry(3.15, 9.5, 4), M.metal, 0, 0, 47.5);
    tip.rotation.x = Math.PI / 2;
    const rune = mesh(new THREE.BoxGeometry(0.85, 4.7, 27), M.rune, 0, 0, 22);
    rune.castShadow = false;
    const guard = mesh(new THREE.BoxGeometry(11.5, 3.3, 3.3), M.gold, 0, 0, -1.2);
    const gem = mesh(new THREE.OctahedronGeometry(2.1, 0), new THREE.MeshBasicMaterial({ color: 0xff5a48 }), 0, 2.7, -1.2);
    const grip = mesh(new THREE.CylinderGeometry(1.65, 1.65, 11, 6), M.leather, 0, 0, -7.2);
    grip.rotation.x = Math.PI / 2;
    const pommel = mesh(new THREE.SphereGeometry(2.1, 8, 8), M.gold, 0, 0, -13.2);
    sword.add(blade, tip, rune, guard, gem, grip, pommel);
    sword.rotation.x = -1.05;
    arms[1].add(sword);

    // capa (cáscara de medio cono) + manto corto
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 46, -3.2);
    const cape = mesh(new THREE.CylinderGeometry(11, 28.5, 46, 14, 1, true, Math.PI * 0.5, Math.PI), M.capeDS, 0, -23, 0);
    addOutline(cape, 1.045);
    const mantle = mesh(new THREE.CylinderGeometry(11.5, 21, 19, 14, 1, true, Math.PI * 0.42, Math.PI * 1.16), M.capeDark, 0, -8, 0);
    addOutline(mantle, 1.05);
    capePivot.add(cape, mantle);
    tilt.add(capePivot);

    // cintas al viento
    const ribbons = [];
    for (const sx of [-1, 1]) {
      const rp = new THREE.Group();
      rp.position.set(sx * 4.6, 45.5, -10.5);
      const strip = mesh(new THREE.PlaneGeometry(4.0, 30), M.ribbon, 0, -15, 0);
      strip.castShadow = false;
      rp.add(strip);
      tilt.add(rp);
      ribbons.push(rp);
    }

    root.scale.setScalar(1.16);
    this.scene.add(root);
    this.playerVis = { root, tilt, legs, arms, head, capePivot, sword, M, yaw: 0, ribbons, tabard };
  }

  _buildBossVisual() {
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    root.add(tilt);
    const rockCols = [0x263a42, 0x304c56, 0x3c5e68, 0x4a727c];
    const mossCols = [0x2f5a3c, 0x264a34, 0x3a6a42];
    const parts = [];
    const rock = (x, y, z, r, c, sx = 1, sy = 1, sz = 1, ry = 0) =>
      parts.push(this._part(new THREE.IcosahedronGeometry(r, 1), c, this._mat4(x, y, z, 0, ry, 0, sx, sy, sz)));
    // cuerpo principal
    rock(0, 44, 0, 44, rockCols[0], 1.28, 1.0, 1.02);
    rock(-36, 38, 2, 28, rockCols[1], 1.02, 1.0, 1.0, 0.4);
    rock(36, 38, 2, 28, rockCols[2], 1.02, 1.0, 1.0, 0.9);
    rock(0, 72, -22, 32, rockCols[1], 1.08, 0.9, 1.0, 0.2);
    rock(0, 86, 2, 28, rockCols[2], 1.2, 0.84, 0.9, 0.7);
    rock(0, 76, -10, 26, rockCols[0], 1.15, 0.86, 0.85, 1.3);
    rock(0, 52, 28, 22, rockCols[3], 1.35, 0.72, 0.7, 0.1);
    // ceja rocosa sobre los ojos (visible desde la cámara alta)
    rock(0, 88, 28, 12, rockCols[0], 1.95, 0.5, 0.72, 0.05);
    // hombros fijos
    rock(-47, 62, 0, 23, rockCols[1], 1.0, 0.95, 1.0, 0.5);
    rock(47, 62, 0, 23, rockCols[2], 1.0, 0.95, 1.0, 0.2);
    // fragmentos rocosos
    const chunks = [[-29, 30, 33, 10], [29, 30, 34, 10], [-16, 84, 24, 7], [17, 82, 26, 8], [-48, 46, 16, 10], [49, 44, 16, 11], [0, 24, 38, 9], [-16, 34, 38, 8], [18, 32, 38, 8], [0, 100, -22, 8], [-26, 60, 26, 7], [27, 58, 27, 8]];
    chunks.forEach(([x, y, z, r], i) => rock(x, y, z, r, rockCols[(i + 1) % 4], 1, 0.8, 1, i * 0.8));
    // musgo (hacia la parte superior-trasera para no tapar la cara)
    rock(0, 103, -16, 29, mossCols[0], 1.2, 0.36, 0.82, 0.3);
    rock(-44, 90, -10, 20, mossCols[1], 1.0, 0.42, 0.95, 0.6);
    rock(44, 92, -8, 20, mossCols[0], 1.0, 0.42, 0.95, 0.1);
    rock(0, 100, -26, 22, mossCols[2], 1.0, 0.4, 0.85, 0.5);
    rock(-24, 102, -4, 12, mossCols[2], 1.2, 0.4, 0.9, 0.8);
    // costillas de piedra
    for (let k = 0; k < 4; k++) {
      const s = k < 2 ? -1 : 1;
      const z = 37 + (k % 2) * 13;
      parts.push(this._part(new THREE.ConeGeometry(4.5, 25, 6), 0x263c38, this._mat4(s * 17, 45 + (k % 2) * 12, z, Math.PI / 2, 0, s * 0.35)));
    }
    const bodyGeo = mergeGeometries(parts, false);
    bodyGeo.computeVertexNormals();
    const bodyMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.toonGrad });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = true;
    addOutline(bodyMesh, 1.035);
    tilt.add(bodyMesh);

    // flores y brotes luminosos
    const flowerCols = [0xe8587e, 0x56cfae, 0xe8b44a, 0x9375e8, 0x84c65c];
    const flowerMats = flowerCols.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    const flPos = [[-24, 107, -8], [-8, 111, -4], [14, 109, -6], [30, 103, -12], [-42, 95, -10], [44, 96, -10], [6, 103, -24], [-18, 100, -26], [26, 99, -24]];
    flPos.forEach(([x, y, z], i) => {
      const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 + (i % 3) * 0.55, 0), flowerMats[i % flowerMats.length]);
      fl.position.set(x, y, z);
      tilt.add(fl);
    });
    const flowerGlows = [];
    for (const [fx, fy, fz, size, col] of [[-42, 96, -10, 14, 0xffd166], [44, 97, -10, 14, 0x7af5cf], [0, 114, -14, 16, 0xff8aa8]]) {
      const gl = this._glowSprite(col, size, 0.28);
      gl.position.set(fx, fy, fz);
      tilt.add(gl);
      flowerGlows.push(gl);
    }

    // astas (antlers) con brotes luminosos
    const antlerGeo = [];
    const addCurve = (pts, radius) => {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const g = new THREE.TubeGeometry(curve, 12, radius, 5, false);
      g.deleteAttribute('uv');
      const nonIdx = g.index ? g.toNonIndexed() : g;
      const arr = new Float32Array(nonIdx.attributes.position.count * 3);
      const c = new THREE.Color(0x3c302a);
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] = c.r;
        arr[i + 1] = c.g;
        arr[i + 2] = c.b;
      }
      nonIdx.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      antlerGeo.push(nonIdx);
    };
    for (const s of [-1, 1]) {
      addCurve([[s * 18, 94, -6], [s * 28, 110, -5], [s * 42, 126, -3], [s * 46, 146, 2]], 4.4);
      addCurve([[s * 30, 114, -4], [s * 23, 130, -6], [s * 17, 142, -4]], 3.3);
      addCurve([[s * 42, 126, -2], [s * 58, 132, -6], [s * 65, 146, -3]], 3.0);
    }
    const antlerMerged = mergeGeometries(antlerGeo, false);
    antlerMerged.computeVertexNormals();
    const antlers = new THREE.Mesh(antlerMerged, this._vcolMat({ flatShading: true, roughness: 0.9 }));
    antlers.castShadow = true;
    tilt.add(antlers);
    const bloomCols = [0xff7aa2, 0x7af5cf, 0xffd166];
    const antlerBloom = [];
    [[-46, 146, 2], [46, 146, 2], [-17, 142, -4], [17, 142, -4], [-65, 146, -3], [65, 146, -3]].forEach(([x, y, z], i) => {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(3.0, 0), new THREE.MeshBasicMaterial({ color: bloomCols[i % 3] }));
      b.position.set(x, y, z);
      tilt.add(b);
      const gl = this._glowSprite(bloomCols[i % 3], 17, 0.32);
      gl.position.set(x, y, z);
      tilt.add(gl);
      antlerBloom.push({ b, gl });
    });

    // cuencas y ojos rojos
    const eyes = [];
    for (const sx of [-1, 1]) {
      const sock = new THREE.Mesh(new THREE.IcosahedronGeometry(8.6, 1), new THREE.MeshBasicMaterial({ color: 0x07090c }));
      sock.position.set(sx * 13, 76, 34);
      sock.scale.set(1.0, 0.86, 0.62);
      tilt.add(sock);
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c });
      const eye = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10), eyeMat);
      eye.position.set(sx * 13, 76, 39.6);
      eye.scale.set(1.15, 0.78, 0.5);
      tilt.add(eye);
      const gl = this._glowSprite(0xff5a3c, 22, 0.7);
      gl.position.set(sx * 13, 76, 42.5);
      tilt.add(gl);
      eyes.push({ eye, gl });
    }
    const eyeLight = new THREE.PointLight(0xff5a3c, 420, 320, 2);
    eyeLight.position.set(0, 78, 47);
    tilt.add(eyeLight);

    // núcleo del pecho
    const cavity = new THREE.Mesh(new THREE.IcosahedronGeometry(14, 1), new THREE.MeshBasicMaterial({ color: 0x070b0c }));
    cavity.position.set(0, 52, 34);
    cavity.scale.set(1.05, 1.15, 0.55);
    tilt.add(cavity);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(9.2, 0), new THREE.MeshBasicMaterial({ color: 0x9af5dc }));
    core.position.set(0, 52, 39.5);
    core.scale.set(0.8, 1.35, 0.55);
    tilt.add(core);
    const coreGlow = this._glowSprite(0x7af5d0, 28, 0.3);
    coreGlow.position.set(0, 52, 43);
    tilt.add(coreGlow);
    const coreLight = new THREE.PointLight(0x7af5d0, 240, 240, 2);
    coreLight.position.set(0, 54, 54);
    tilt.add(coreLight);

    // brazos (pivotes en hombros)
    const armGroups = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 48, 60, 2);
      const ap = [];
      ap.push(this._part(new THREE.IcosahedronGeometry(20, 1), rockCols[1], this._mat4(s * 8, -6, 0, 0, s * 0.4, 0, 0.95, 0.95, 1.05)));
      ap.push(this._part(new THREE.IcosahedronGeometry(22, 1), rockCols[2], this._mat4(s * 14, -34, 4, 0.2, s * 0.7, 0, 0.95, 0.95, 1.1)));
      ap.push(this._part(new THREE.IcosahedronGeometry(12, 1), mossCols[1], this._mat4(s * 12, -22, -4, 0, 0, 0, 1.0, 0.42, 1.0)));
      for (let k = -1; k <= 1; k++) {
        ap.push(this._part(new THREE.ConeGeometry(3.6, 15, 5), 0x3c302a, this._mat4(s * 14 + k * 7, -56, 8, Math.PI, 0, k * 0.12)));
      }
      const ag = mergeGeometries(ap, false);
      ag.computeVertexNormals();
      const armMesh = new THREE.Mesh(ag, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: this.toonGrad }));
      armMesh.castShadow = true;
      addOutline(armMesh, 1.045);
      const rune = new THREE.Mesh(new THREE.OctahedronGeometry(4.5, 0), new THREE.MeshBasicMaterial({ color: 0xff6a4a }));
      rune.position.set(s * 25, -38, 12);
      pivot.add(armMesh, rune);
      tilt.add(pivot);
      armGroups.push(pivot);
    }

    // enredaderas colgantes
    const vineMat = this._toon(0x2f5a3c);
    for (const pts of [[[-46, 70, -8], [-52, 44, -4], [-47, 16, 4]], [[46, 72, -6], [53, 46, -2], [49, 20, 6]], [[-20, 84, -22], [-24, 50, -22], [-16, 24, -18]], [[20, 88, -20], [25, 54, -18], [18, 26, -14]]]) {
      const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
      const v = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 2.3, 5, false), vineMat);
      v.castShadow = true;
      tilt.add(v);
    }

    root.visible = false;
    root.scale.setScalar(1.3);
    this.scene.add(root);
    this.bossVis = { root, tilt, armGroups, eyes, eyeLight, core, coreGlow, coreLight, flowerGlows, antlerBloom, yaw: 0, phase: 1, roarT: 0 };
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
    if (this.skyMat) {
      const u = this.skyMat.uniforms;
      const darkW = w[3] || 0;
      const warm = (w[2] || 0) * 0.62 + (w[0] || 0) * 0.26;
      u.topColor.value.setRGB(skyC[0] * 0.58, skyC[1] * 0.66, skyC[2] * 0.86);
      u.horizonColor.value.setRGB(
        Math.min(1, fogC[0] + warm * 0.3),
        Math.min(1, fogC[1] + warm * 0.16),
        Math.min(1, fogC[2] * (0.94 - darkW * 0.1))
      );
      u.glowStrength.value = 0.16 + warm * 0.56 - darkW * 0.06;
    }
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
    if (this.composer) {
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(w, h);
      this._updateFxaa();
    }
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
    const ambW = game.ambientWeights || [1, 0, 0, 0];
    this._applyAtmosphere(ambW);
    if (this.gradePass) {
      const dark = ambW[3] || 0;
      this.gradePass.uniforms.saturation.value = 1.06 + 0.06 * dark;
      this.gradePass.uniforms.vignette.value = 0.2 + 0.14 * dark;
    }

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
    if (this.sky) this.sky.position.set(camPosX, 0, camPosZ);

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
      if (ao.orbiters) ao.orbiters.forEach((o) => (o.visible = !!a.lit));
      if (a.lit) {
        ao.crystal.rotation.y = t * 1.2;
        ao.crystal.position.y = 60 + Math.sin(t * 2.4 + a.id) * 2.5;
        ao.light.intensity = 1800 + 350 * Math.sin(t * 5 + a.id);
        ao.glow.material.opacity = 0.5 + 0.14 * Math.sin(t * 4.2 + a.id);
        if (ao.orbiters) {
          ao.orbiters.forEach((o, k) => {
            const ang = t * 1.5 + k * Math.PI + a.id;
            o.position.set(Math.cos(ang) * 24, 58 + Math.sin(t * 2.2 + k * 2) * 5, Math.sin(ang) * 24);
            o.rotation.y = t * 2.4 + k;
            o.rotation.x = t * 1.4;
          });
        }
      } else {
        ao.light.intensity = 0;
        ao.glow.material.opacity = 0;
      }
    }

    // --- santuario / runas / anillos
    if (this.shrineGlow) this.shrineGlow.material.opacity = 0.45 + 0.12 * Math.sin(t * 2.1);
    if (this.shrineLight) this.shrineLight.intensity = 1350 + 250 * Math.sin(t * 2.3);
    if (this.shrineCrest) {
      this.shrineCrest.rotation.y = t * 0.9;
      const cy = 130 + Math.sin(t * 2.2) * 5;
      this.shrineCrest.position.y = cy;
      if (this.shrineCrestGlow) {
        this.shrineCrestGlow.position.y = cy;
        this.shrineCrestGlow.material.opacity = 0.6 + 0.18 * Math.sin(t * 2.6);
      }
    }
    if (this.shrineRing) this.shrineRing.material.opacity = 0.15 + 0.09 * Math.sin(t * 1.7);
    for (let i = 0; i < this.runeMats.length; i++) {
      this.runeMats[i].opacity = 0.6 + 0.3 * Math.sin(t * 2.6 + i * 1.7);
      this.runeSprites[i].material.opacity = 0.2 + 0.1 * Math.sin(t * 2.2 + i);
    }
    if (this.runeFloats) {
      for (let i = 0; i < this.runeFloats.length; i++) {
        const rf = this.runeFloats[i];
        const ry = 94 + Math.sin(t * 2.0 + i * 1.3) * 4;
        rf.mesh.position.y = ry;
        rf.mesh.rotation.y = t * 1.1 + i;
        rf.mesh.rotation.x = Math.sin(t * 0.9 + i) * 0.3;
        rf.glow.position.y = ry;
        rf.glow.material.opacity = 0.4 + 0.16 * Math.sin(t * 2.8 + i);
      }
    }
    this.arenaRing1.material.opacity = 0.2 + 0.1 * Math.sin(t * 1.8);
    this.arenaRing2.material.opacity = 0.12 + 0.06 * Math.sin(t * 2.2 + 1);

    // --- Árbol de Aurora y ruinas
    if (this.worldTree) {
      const wt = this.worldTree;
      wt.motes.rotation.y = t * 0.03;
      wt.motes.position.y = Math.sin(t * 0.5) * 6;
      if (wt.halo) wt.halo.material.opacity = 0.38 + 0.1 * Math.sin(t * 0.9);
    }
    if (this.ruinGems) {
      this.ruinGems.forEach((gem, i) => {
        gem.rotation.y = t * 0.8 + i;
        gem.position.y += Math.sin(t * 1.6 + i) * 0.02;
      });
    }
    if (this.ruinRunes) {
      this.ruinRunes.forEach((r, i) => {
        const a = 0.55 + 0.3 * Math.sin(t * 2.1 + i * 1.3);
        r.runeMat.opacity = 0.85;
        r.gl.material.opacity = a * 0.45;
      });
    }

    // --- motas doradas flotando alrededor de la cámara
    if (this.motes3D) {
      const mp = this.motes3D;
      const pos = mp.geo.attributes.position.array;
      for (let i = 0; i < mp.bases.length; i++) {
        const b = mp.bases[i];
        let x = b.x + t * b.vx + Math.sin(t * 0.5 + b.ph) * 26;
        let z = b.z + t * b.vz + Math.cos(t * 0.4 + b.ph) * 22;
        const y = b.y + Math.sin(t * 0.8 + b.ph) * 14;
        x = camX + ((((x - camX) % 1300) + 1950) % 1300) - 650;
        z = camZ + ((((z - camZ) % 900) + 1350) % 900) - 450;
        pos[i * 3] = x;
        pos[i * 3 + 1] = y;
        pos[i * 3 + 2] = z;
      }
      mp.geo.attributes.position.needsUpdate = true;
      const aw = game.ambientWeights || [1, 0, 0, 0];
      mp.points.material.opacity = 0.22 + 0.5 * ((aw[2] || 0) * 1.0 + (aw[0] || 0) * 0.55 + (aw[1] || 0) * 0.45 + (aw[3] || 0) * 0.14);
    }

    // --- barrera
    const barrierOn = w.barrierLocked || game.arenaActive;
    this.gateGroup.visible = barrierOn;
    if (barrierOn) {
      this.gateMesh.position.y = Math.sin(t * 1.4) * 2.5;
      this.gateGlow.material.opacity = 0.22 + 0.12 * Math.sin(t * 2.6);
    }

    // --- jugador (Emma) con rotación real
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
      if (pv.ribbons) {
        pv.ribbons[0].rotation.x = -0.55 - (moving ? 0.3 : 0.04) + Math.sin(t * 4.1 + walk * 0.5) * 0.2;
        pv.ribbons[1].rotation.x = -0.68 - (moving ? 0.3 : 0.04) + Math.sin(t * 4.6 + 1.2 + walk * 0.5) * 0.22;
        pv.ribbons[0].rotation.z = 0.28 + Math.sin(t * 3.2) * 0.12;
        pv.ribbons[1].rotation.z = -0.3 + Math.sin(t * 3.0 + 1.0) * 0.12;
      }
      if (pv.tabard) pv.tabard.rotation.x = 0.06 + (moving ? 0.14 : 0.02) + Math.sin(t * 3.4 + walk) * 0.05;

      // estela de esquiva también en 3D
      if (this.ghostSprites) {
        const gs = game.ghosts || [];
        for (let i = 0; i < this.ghostSprites.length; i++) {
          const sp = this.ghostSprites[i];
          const gg = gs[gs.length - 1 - i];
          if (gg) {
            const a = clamp(gg.life / gg.maxLife, 0, 1);
            sp.visible = true;
            sp.position.set(gg.x, 28, gg.y);
            sp.scale.setScalar(58 + 22 * (1 - a));
            sp.material.opacity = 0.45 * a;
          } else {
            sp.visible = false;
          }
        }
      }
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
      this.bossVis.phase = 1;
      this.bossVis.roarT = 0;
      this.bossVis.root.scale.setScalar(1.3);
    }
    const bv = this.bossVis;
    const boss = game.boss;
    const bossShow = !!(boss && boss.alive && !game.bossDefeated && game.state !== 'title');
    if (bossShow) {
      bv.root.visible = true;
      let targetYaw = player ? Math.atan2(player.x - boss.x, player.y - boss.y) : 0;
      // El cuerpo sigue a Emma, pero limitamos el giro para que los ojos rojos
      // sigan siendo legibles desde la cámara cenital.
      if (targetYaw > 0.8) targetYaw = 0.8;
      else if (targetYaw < -0.8) targetYaw = -0.8;
      bv.yaw = this._syncYaw(bv.root, bv.yaw, targetYaw, dt, 4.5);
      bv.root.rotation.y = bv.yaw;
      bv.root.position.set(boss.x, 0, boss.y);

      if (bv.phase !== boss.phase) {
        bv.phase = boss.phase;
        bv.roarT = 0.85;
      }
      if (bv.roarT > 0) bv.roarT = Math.max(0, bv.roarT - dt);
      const roar = bv.roarT > 0 ? Math.sin((1 - bv.roarT / 0.85) * Math.PI) : 0;

      const bob = Math.sin(t * 2.1 + boss.bob) * 3;
      let lift = 0;
      let armX = Math.sin(t * 1.6) * 0.1 + 0.04;
      let armZ = 0.05;
      let leanX = 0;
      if (boss.state === 'windup') {
        const prog = boss.slamProg || 0;
        const raise = easeOutCubic(Math.min(1, prog * 1.12));
        lift = -16 * raise + Math.sin(t * 46) * 0.8 * prog;
        armX = -1.9 * raise + Math.sin(t * 24) * 0.02;
        armZ = 0.24 * raise;
        leanX = -0.1 * raise;
      } else if (boss.state === 'recover') {
        const st = clamp(boss.timer / 0.42, 0, 1);
        armX = 0.52 * st - 0.1;
        armZ = 0.1;
        lift = -10 * st;
        leanX = 0.11 * Math.sin(st * Math.PI);
      }
      if (roar > 0) {
        armX = armX * (1 - roar) - 0.35 * roar;
        armZ += 0.6 * roar;
        lift += 6 * roar;
        leanX -= 0.14 * roar;
      }
      leanX += 0.03 * Math.sin(t * 2.1 + boss.bob);
      bv.tilt.position.y = bob + lift;
      bv.tilt.rotation.x = lerp(bv.tilt.rotation.x, leanX, 1 - Math.exp(-10 * dt));
      bv.tilt.rotation.z = Math.sin(t * 1.3) * 0.015 + (roar > 0 ? Math.sin(t * 38) * 0.014 * roar : 0);
      const hit = clamp(boss.hitFlash / 0.12, 0, 1);
      bv.tilt.scale.set(1 + 0.03 * hit, 1 - 0.05 * hit, 1 + 0.03 * hit);
      bv.armGroups[0].rotation.x = armX;
      bv.armGroups[1].rotation.x = armX + Math.sin(t * 2.3) * 0.035;
      bv.armGroups[0].rotation.z = armZ;
      bv.armGroups[1].rotation.z = -armZ;

      const glowPulse = 0.7 + 0.3 * Math.sin(t * 3.6);
      const phBoost = boss.phase === 3 ? 1.5 : boss.phase === 2 ? 1.22 : 1;
      const windProg = boss.state === 'windup' ? boss.slamProg || 0 : 0;
      const glowBoost = 1 + 0.4 * roar + 0.5 * windProg;
      const eyeHex = boss.phase === 3 ? 0xff7a48 : 0xff5a3c;
      bv.eyes.forEach(({ eye, gl }) => {
        eye.material.color.setHex(eyeHex);
        gl.material.color.setHex(eyeHex);
        const es = phBoost * glowBoost;
        eye.scale.set(1.15 * es, 0.72 * es, 0.5 * es);
        gl.material.opacity = Math.min(0.95, 0.5 + 0.18 * glowPulse + 0.18 * roar + 0.14 * windProg);
        gl.scale.setScalar((19 + 6 * glowPulse) * es);
      });
      bv.eyeLight.color.setHex(eyeHex);
      bv.eyeLight.intensity = (400 + 130 * glowPulse) * phBoost * glowBoost;

      const corePulse = 0.85 + 0.22 * Math.sin(t * 4.2) + 0.5 * windProg + 0.4 * roar;
      bv.core.scale.set(0.8 * corePulse, 1.35 * corePulse, 0.55 * corePulse);
      bv.coreGlow.material.opacity = Math.min(0.8, 0.22 + 0.16 * corePulse);
      bv.coreGlow.scale.setScalar(24 + 14 * (corePulse - 0.6));
      bv.coreLight.intensity = (210 + 230 * Math.max(0, corePulse - 0.6)) * (boss.phase === 3 ? 1.2 : 1);

      if (bv.flowerGlows) {
        bv.flowerGlows.forEach((gl, i) => {
          gl.material.opacity = 0.24 + 0.1 * Math.sin(t * 2.8 + i * 1.7) + 0.12 * roar + 0.08 * windProg;
        });
      }
      if (bv.antlerBloom) {
        bv.antlerBloom.forEach(({ gl }, i) => {
          gl.material.opacity = 0.28 + 0.12 * Math.sin(t * 3.1 + i) + 0.12 * roar;
        });
      }
    } else if (boss) {
      // desvanecer al derrotarlo
      const s = bv.root.scale.x;
      if (s > 0.05) {
        bv.root.scale.setScalar(s * Math.max(0.55, 1 - dt * 1.8));
        bv.root.position.y = (1 - s) * -24;
        bv.tilt.rotation.z += dt * 1.4;
        bv.roarT = 0;
        if (bv.coreGlow) bv.coreGlow.material.opacity *= Math.exp(-4 * dt);
        if (bv.coreLight) bv.coreLight.intensity *= Math.exp(-5 * dt);
        if (bv.eyeLight) bv.eyeLight.intensity *= Math.exp(-5 * dt);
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

    if (this.composer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);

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
          if (this.composer) {
            this.composer.setPixelRatio(1);
            this.composer.setSize(this.game.W, this.game.H);
            this._updateFxaa();
          }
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
    const cols = { 0: 0x357a5a, 1: 0x3d7a72, 2: 0x6a7a3e, 3: 0x2c6a68 };
    const base = cols[e.region] != null ? cols[e.region] : cols[0];
    const mat = this._toon(base);
    const moss = this._toon(0x7fc272);
    const spikeMat = this._toon(0x1c2c26);
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(12.5, 1), mat);
    body.scale.set(1.04, 0.82, 1.36);
    body.position.y = 12;
    body.castShadow = true;
    addOutline(body, 1.1);
    tilt.add(body);
    const top = new THREE.Mesh(new THREE.IcosahedronGeometry(8, 1), moss);
    top.scale.set(1.25, 0.62, 1.3);
    top.position.set(0, 19.5, -2);
    top.castShadow = true;
    addOutline(top, 1.1);
    tilt.add(top);
    // cresta de espinas
    for (let i = -2; i <= 2; i++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(2.2, 8.5 + (2 - Math.abs(i)) * 2.2, 4), spikeMat);
      sp.position.set(i * 4.6, 25.5, -4 - Math.abs(i) * 1.5);
      sp.rotation.x = -0.4;
      sp.castShadow = true;
      tilt.add(sp);
    }
    // ojos, pupilas, colmillos y antenas
    const eyes = [];
    for (const sx of [-1, 1]) {
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
      const eye = new THREE.Mesh(new THREE.SphereGeometry(2.5, 9, 8), eyeMat);
      eye.position.set(sx * 4.4, 12.8, 14.8);
      tilt.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(1.05, 6, 6), new THREE.MeshBasicMaterial({ color: 0x1a1e18 }));
      pupil.position.set(sx * 4.4, 12.8, 16.9);
      tilt.add(pupil);
      eyes.push(eye);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5.4, 4), this._toon(0xf4ecd6));
      fang.position.set(sx * 5.4, 5.0, 16.6);
      fang.rotation.x = Math.PI / 2;
      tilt.add(fang);
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 9, 5), spikeMat);
      ant.position.set(sx * 3.4, 22, 11.5);
      ant.rotation.x = 0.7;
      ant.rotation.z = sx * -0.25;
      tilt.add(ant);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(1.25, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffd45a }));
      tip.position.set(sx * 4.4, 25.2, 14.6);
      tilt.add(tip);
    }
    // patas articuladas
    const legs = [];
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 9.5, 9.5, sz * 7.5);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.8, 12, 6), spikeMat);
      leg.position.set(sx * 3.6, -5, 0);
      leg.rotation.z = sx * 0.78;
      leg.castShadow = true;
      addOutline(leg, 1.12);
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
    const green = this._toon(0x3f6a48);
    const leafMat = this._toon(0x548a52, { side: THREE.DoubleSide });
    const bulbMat = this._toon(0x79aa50);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 4.6, 30, 7), green);
    stalk.position.y = 15;
    stalk.castShadow = true;
    addOutline(stalk, 1.14);
    stem.add(stalk);
    // espinas del tallo
    for (let k = 0; k < 3; k++) {
      const th = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6.5, 4), green);
      th.position.set(k % 2 ? 3.4 : -3.4, 10 + k * 6, 0);
      th.rotation.z = k % 2 ? -1.1 : 1.1;
      stem.add(th);
    }
    const leaves = new THREE.Group();
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(5.6, 19, 5), leafMat);
      leaf.position.set(sx * 9.5, 5, 0);
      leaf.rotation.z = sx * -1.22;
      leaf.scale.set(1, 1, 0.42);
      leaf.castShadow = true;
      addOutline(leaf, 1.1);
      leaves.add(leaf);
    }
    stem.add(leaves);
    const bulb = new THREE.Group();
    bulb.position.y = 38;
    const pod = new THREE.Mesh(new THREE.IcosahedronGeometry(12, 1), bulbMat);
    pod.scale.set(1, 1.12, 1);
    pod.castShadow = true;
    addOutline(pod, 1.1);
    bulb.add(pod);
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(4.8, 10, 8), new THREE.MeshBasicMaterial({ color: 0x16221a }));
    mouth.position.set(0, 2, 10.4);
    bulb.add(mouth);
    const core = new THREE.Mesh(new THREE.SphereGeometry(2.9, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }));
    core.position.set(0, 2, 11.9);
    core.visible = false;
    bulb.add(core);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      const sep = new THREE.Mesh(new THREE.ConeGeometry(3.0, 13, 4), leafMat);
      sep.position.set(Math.sin(a) * 11.5, 12.5, Math.cos(a) * 11.5);
      sep.rotation.set(Math.cos(a) * 0.95, 0, -Math.sin(a) * 0.95);
      bulb.add(sep);
    }
    stem.add(bulb);
    const glow = this._glowSprite(0xffe88c, 36, 0.2);
    glow.position.set(0, 40, 6);
    stem.add(glow);
    return { root, stem, bulb, leaves, core, glow, yaw: 0 };
  }

}
