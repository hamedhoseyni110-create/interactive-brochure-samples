/**
 * Aria 3D Gallery World
 * One fixed WebGL scene behind the page:
 *  - cream gallery wall with a real recessed doorway (extruded geometry, lit reveal, floor, cove light)
 *  - scroll-scrubbed walkthrough frames play INSIDE the doorway (double-texture crossfade + 2.5D depth shader)
 *  - product stations: 6-card 3D ring (TUFT pattern) with glossy reflections, anchored to DOM rects
 *  - kitchen: 3D flip card (sink / hob / hood) with finish crossfade
 *  - floating dust motes + pointer/drift camera parallax for real geometric depth
 */
import * as THREE from "three";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
const mod = (n, m) => ((n % m) + m) % m;
const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const OPEN_W = 5.625;
const OPEN_H = 10;
const WALL_Z = 0.7;
const FILM_SCALE = 1.05;
const FOV = 38;

export const CLIPS = {
  vorood: { count: 82 },
  "rooshui-toilet": { count: 76 },
  "toilet-doosh": { count: 80 },
  "doosh-sink": { count: 76 },
};

/* ------------------------------------------------------------------ */
/* Shaders                                                             */
/* ------------------------------------------------------------------ */
const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// Walkthrough film: crossfade between two decoded frames + corridor depth parallax
// (one-point perspective: the vanishing point is far, walls near the edges are close)
const FILM_FRAG = /* glsl */ `
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uMix;
uniform vec2 uPar;
uniform float uDim;
uniform float uReady;
uniform vec3 uBase;
varying vec2 vUv;
void main() {
  vec2 vp = vec2(0.5, 0.56);
  float nearness = smoothstep(0.04, 0.62, length((vUv - vp) * vec2(1.0, 0.6)));
  vec2 uv = (vUv - 0.5) * 0.955 + 0.5;
  uv += uPar * nearness * 0.02;
  vec3 c = mix(texture2D(uA, uv).rgb, texture2D(uB, uv).rgb, uMix);
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(c, vec3(l) * vec3(1.03, 0.99, 0.92), uDim * 0.5);
  c *= mix(1.0, 0.62, uDim);
  float vig = smoothstep(1.1, 0.32, length((vUv - 0.5) * vec2(1.25, 1.0)));
  c *= mix(0.8, 1.0, vig);
  c = mix(uBase, c, uReady);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

// Product card: rounded corners (SDF), product-centred depth parallax, finish crossfade,
// controlled sheen sweep and warm rim. REFLECT variant fades into a glossy floor reflection.
const CARD_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform sampler2D uMap2;
uniform float uMix;
uniform vec2 uPar;
uniform float uSheen;
uniform float uOpacity;
uniform float uDim;
uniform float uAspect;
uniform float uLoaded;
uniform vec3 uBase;
varying vec2 vUv;
float sdRound(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float d = sdRound(p, vec2(0.5 * uAspect, 0.5), 0.05);
  float aa = fwidth(d) * 1.2;
  float mask = 1.0 - smoothstep(-aa, aa, d);
  float centre = 1.0 - smoothstep(0.0, 0.55, length((vUv - vec2(0.5, 0.46)) * vec2(1.0, 0.85)));
  vec2 uv = (vUv - 0.5) * 0.95 + 0.5 + uPar * centre * 0.022;
  vec3 c = mix(texture2D(uMap, uv).rgb, texture2D(uMap2, uv).rgb, uMix);
  c = mix(uBase, c, uLoaded);
  float s = exp(-pow((vUv.x * 0.8 + vUv.y * 0.55 - uSheen) * 6.0, 2.0));
  c += s * 0.08;
  float rim = smoothstep(-0.025, 0.0, d);
  c = mix(c, vec3(1.0, 0.95, 0.86), rim * 0.4);
  c *= (1.0 - uDim);
  float a = mask * uOpacity;
  #ifdef REFLECT
    a *= 0.2 * (1.0 - smoothstep(0.0, 0.42, vUv.y));
  #endif
  if (a < 0.003) discard;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`;

const DUST_VERT = /* glsl */ `
uniform float uTime;
uniform float uPx;
attribute float aSeed;
varying float vA;
void main() {
  vec3 p = position;
  p.y = mod(p.y + uTime * (0.08 + aSeed * 0.12) + 8.0, 16.0) - 8.0;
  p.x += sin(uTime * 0.25 + aSeed * 31.0) * 0.3;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(uPx * (0.7 + aSeed * 1.4) * (9.0 / -mv.z), 18.0 * uPx);
  vA = 0.3 + 0.55 * aSeed;
}`;

const DUST_FRAG = /* glsl */ `
uniform float uOpacity;
varying float vA;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vA * uOpacity;
  if (a < 0.01) discard;
  gl_FragColor = vec4(1.0, 0.94, 0.82, a);
}`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
function radialTexture(inner = "rgba(255,241,214,1)", outer = "rgba(255,241,214,0)") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeFrameTexture() {
  const t = new THREE.Texture();
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

function makeCardMaterial(aspect, base) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: null },
      uMap2: { value: null },
      uMix: { value: 0 },
      uPar: { value: new THREE.Vector2() },
      uSheen: { value: -2 },
      uOpacity: { value: 0 },
      uDim: { value: 0 },
      uAspect: { value: aspect },
      uLoaded: { value: 0 },
      uBase: { value: base },
    },
    vertexShader: VERT,
    fragmentShader: CARD_FRAG,
    transparent: true,
    toneMapped: false,
  });
}

function makeReflection(geo, mat) {
  const m = new THREE.ShaderMaterial({
    uniforms: mat.uniforms,
    defines: { REFLECT: 1 },
    vertexShader: VERT,
    fragmentShader: CARD_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.scale.y = -1;
  mesh.position.y = -1.035;
  mesh.renderOrder = -1;
  return mesh;
}

const texLoader = new THREE.TextureLoader();
const texCache = new Map();
function resolveTextureUrl(url) {
  const map = window.__ARIA_IMG_DATA__;
  if (!map) return url;
  if (map[url]) return map[url];
  const smUrl = url.replace(/-lg\.webp$/, "-sm.webp");
  if (map[smUrl]) return map[smUrl];
  return url;
}
function loadTexture(url, anisotropy) {
  const resolved = resolveTextureUrl(url);
  if (!texCache.has(resolved)) {
    texCache.set(
      resolved,
      texLoader.loadAsync(resolved).then((t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = anisotropy;
        return t;
      })
    );
  }
  return texCache.get(resolved);
}

/* ------------------------------------------------------------------ */
/* Frame sequences (lazy, coarse-to-fine)                              */
/* ------------------------------------------------------------------ */
class FrameSet {
  constructor(id, count, tier) {
    this.id = id;
    this.count = count;
    this.tier = tier;
    this.images = new Array(count);
    this.started = false;
    this.onFrame = null;
  }
  src(i) {
    return `assets/media/frames/${this.id}/${this.tier}/${String(i).padStart(3, "0")}.webp`;
  }
  load() {
    if (this.started) return;
    this.started = true;
    const order = [0, this.count - 1];
    for (let s = 16; s >= 1; s >>= 1) for (let i = 0; i < this.count; i += s) if (!order.includes(i)) order.push(i);
    let cur = 0;
    const worker = async () => {
      while (cur < order.length) {
        const i = order[cur++];
        const img = new Image();
        img.decoding = "async";
        img.src = this.src(i);
        try {
          await img.decode();
          this.images[i] = img;
          this.onFrame?.(i);
        } catch {
          /* nearest decoded frame covers it */
        }
      }
    };
    for (let k = 0; k < 4; k++) worker();
  }
  nearest(i) {
    i = clamp(Math.round(i), 0, this.count - 1);
    for (let d = 0; d < this.count; d++) {
      if (this.images[i - d]) return this.images[i - d];
      if (this.images[i + d]) return this.images[i + d];
    }
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* TUFT-style 3D product ring                                          */
/* ------------------------------------------------------------------ */
class ProductRing {
  constructor(world, id, anchor, items, onChange) {
    this.world = world;
    this.id = id;
    this.anchor = anchor;
    this.items = items;
    this.onChange = onChange;
    this.N = 6;
    this.step = (Math.PI * 2) / this.N;
    this.R = 0.8;
    this.target = 0;
    this.current = 0;
    this.drag = 0;
    this.vis = 0;
    this.lastFinish = 0;
    this.loading = false;

    this.group = new THREE.Group();
    this.spin = new THREE.Group();
    this.group.add(this.spin);
    this.group.visible = false;

    const geo = new THREE.PlaneGeometry(0.75, 1);
    this.cards = [];
    for (let k = 0; k < this.N; k++) {
      const mat = makeCardMaterial(0.75, world.baseColor);
      const mesh = new THREE.Mesh(geo, mat);
      const a = -k * this.step;
      mesh.position.set(Math.sin(a) * this.R, 0, Math.cos(a) * this.R);
      mesh.rotation.y = a;
      mesh.userData.k = k;
      mesh.add(makeReflection(geo, mat));
      this.spin.add(mesh);
      this.cards.push({ mesh, mat, finish: k % 3, loaded: 0 });
    }

    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({ map: world.glowTex, transparent: true, depthWrite: false, opacity: 0, toneMapped: false })
    );
    this.halo.position.set(0, 0.05, -0.2);
    this.group.add(this.halo);

    this.raycaster = new THREE.Raycaster();
    this.attachInput();
  }

  load(tier) {
    if (this.loading) return;
    this.loading = true;
    this.items.forEach((it, i) => {
      loadTexture(it[tier], this.world.anisotropy).then((tex) => {
        this.cards.forEach((c) => {
          if (c.finish !== i) return;
          c.mat.uniforms.uMap.value = tex;
          c.mat.uniforms.uMap2.value = tex;
          c.ready = true;
        });
      });
    });
  }

  setTarget(t) {
    this.target = t;
    const f = mod(t, 3);
    if (f !== this.lastFinish) {
      this.lastFinish = f;
      this.onChange?.(f);
    }
  }
  stepBy(d) {
    this.setTarget(this.target + d);
  }
  goToFinish(f) {
    let delta = mod(f - mod(this.target, 3), 3);
    if (delta === 2) delta = -1;
    this.setTarget(this.target + delta);
  }

  pick(e) {
    const r = this.world.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.world.camera);
    const hits = this.raycaster.intersectObjects(
      this.cards.map((c) => c.mesh),
      false
    );
    const hit = hits.find((h) => h.object.material.uniforms.uOpacity.value > 0.35);
    if (!hit) return;
    let diff = mod(hit.object.userData.k - mod(this.target, 6), 6);
    if (diff > 3) diff -= 6;
    if (diff !== 0) this.setTarget(this.target + diff);
  }

  attachInput() {
    const el = this.anchor;
    let pid = null;
    let sx = 0;
    let sy = 0;
    let axis = null;
    let moved = false;

    el.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pid = e.pointerId;
      sx = e.clientX;
      sy = e.clientY;
      axis = null;
      moved = false;
    });

    el.addEventListener("pointermove", (e) => {
      if (e.pointerId !== pid) return;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (!axis) {
        if (Math.hypot(dx, dy) < 8) return;
        // strict horizontal dominance: vertical phone scroll is never hijacked
        if (Math.abs(dx) > Math.abs(dy) * 1.3) {
          axis = "x";
          el.classList.add("is-dragging");
          try {
            el.setPointerCapture(pid);
          } catch {
            /* noop */
          }
        } else {
          axis = "y";
          pid = null;
          return;
        }
      }
      moved = true;
      const w = el.getBoundingClientRect().width || 300;
      this.drag = (dx / (w * 0.5)) * this.step;
    });

    const end = (e) => {
      if (e.pointerId !== pid) return;
      el.classList.remove("is-dragging");
      if (axis === "x") {
        this.current += this.drag / this.step;
        this.drag = 0;
        this.setTarget(Math.round(this.current));
      } else if (!moved && e.type === "pointerup") {
        this.pick(e);
      }
      pid = null;
      axis = null;
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);

    el.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        this.stepBy(1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        this.stepBy(-1);
      }
    });
  }

  update(dt, t) {
    const w = this.world;
    const active = w.state.activeId === this.id;
    this.vis = damp(this.vis, active ? 1 : 0, active ? 3 : 6, dt);
    this.group.visible = this.vis > 0.004;
    if (!this.group.visible) return;

    const lay = w.anchorLayout(this.anchor, 0.44, 0.76, 0.58 / 0.75);
    const scale = lay.h;
    this.group.scale.setScalar(scale);
    this.group.position.copy(lay.point).addScaledVector(w.forward, this.R * scale);
    const e = easeOut(this.vis);
    this.group.position.y -= (1 - e) * 0.5 * scale;

    this.current = damp(this.current, this.target, 6.5, dt);
    const scrollYaw = active ? (w.state.p - 0.5) * 0.45 : 0;
    const idle = w.reduced ? 0 : Math.sin(t * 0.55) * 0.03;
    this.spin.rotation.y = this.current * this.step + this.drag + scrollYaw + idle;
    this.group.rotation.x = -0.05 + w.state.par.y * 0.04;

    const sheen = w.reduced ? -2 : mod(t, 9) / 1.4 - 0.6;
    for (const c of this.cards) {
      const a = c.mesh.rotation.y + this.spin.rotation.y;
      const facing = Math.cos(a);
      c.loaded = damp(c.loaded, c.ready ? 1 : 0, 4, dt);
      const u = c.mat.uniforms;
      u.uOpacity.value = e * clamp((facing + 0.55) / 1.3, 0, 1);
      u.uDim.value = (1 - clamp(facing, 0, 1)) * 0.22;
      u.uLoaded.value = c.loaded;
      u.uPar.value.copy(w.state.par);
      u.uSheen.value = facing > 0.92 ? sheen : -2;
    }
    this.halo.material.opacity = e * 0.75;
  }
}

/* ------------------------------------------------------------------ */
/* Kitchen 3D flip card (sink / hob / hood)                            */
/* ------------------------------------------------------------------ */
class FlipCard {
  constructor(world, id, anchor, products, aspect = 1) {
    this.world = world;
    this.id = id;
    this.aspect = aspect;
    this.anchor = anchor;
    this.products = products; // [[{sm,lg}, {sm,lg}], ...]
    this.product = 0;
    this.finish = products.map(() => 0);
    this.flips = 0;
    this.rot = 0;
    this.vis = 0;
    this.mixing = null;
    this.bounce = 0;
    this.sheenT = 9;
    this.tier = "sm";

    this.group = new THREE.Group();
    this.pivot = new THREE.Group();
    this.group.add(this.pivot);
    this.group.visible = false;

    const geo = new THREE.PlaneGeometry(aspect, 1);
    this.faces = [0, 1].map((i) => {
      const mat = makeCardMaterial(aspect, world.baseColor);
      const mesh = new THREE.Mesh(geo, mat);
      if (i === 1) mesh.rotation.y = Math.PI;
      mesh.add(makeReflection(geo, mat));
      this.pivot.add(mesh);
      return { mesh, mat, key: null, loaded: 0 };
    });

    this.halo = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({ map: world.glowTex, transparent: true, depthWrite: false, opacity: 0, toneMapped: false })
    );
    this.halo.position.z = -0.4;
    this.group.add(this.halo);
  }

  url(p, f) {
    return this.products[p][f][this.tier];
  }
  load(tier) {
    if (this.loadingTier) return;
    this.loadingTier = true;
    this.tier = tier;
    this.products.forEach((fins, p) =>
      fins.forEach((_, f) => loadTexture(this.url(p, f), this.world.anisotropy).then(() => this.refresh()))
    );
    this.assign(this.faces[0], 0, 0);
  }
  assign(face, p, f) {
    const key = this.url(p, f);
    face.key = key;
    loadTexture(key, this.world.anisotropy).then((tex) => {
      if (face.key !== key) return;
      face.mat.uniforms.uMap.value = tex;
      face.mat.uniforms.uMap2.value = tex;
      face.mat.uniforms.uMix.value = 0;
      face.ready = true;
    });
  }
  refresh() {
    const showing = this.faces[this.flips % 2];
    if (!showing.ready && !this.mixing) this.assign(showing, this.product, this.finish[this.product]);
  }
  setProduct(p) {
    if (p === this.product) return;
    this.product = p;
    const hidden = this.faces[(this.flips + 1) % 2];
    hidden.ready = false;
    this.assign(hidden, p, this.finish[p]);
    this.flips += 1;
  }
  setFinish(f) {
    if (this.finish[this.product] === f) return;
    this.finish[this.product] = f;
    const face = this.faces[this.flips % 2];
    const key = this.url(this.product, f);
    face.key = key;
    loadTexture(key, this.world.anisotropy).then((tex) => {
      if (face.key !== key) return;
      face.mat.uniforms.uMap2.value = tex;
      face.mat.uniforms.uMix.value = 0;
      this.mixing = { face, tex, t: 0 };
      this.sheenT = -0.6;
      this.bounce = 1;
    });
  }

  update(dt, t) {
    const w = this.world;
    const active = w.state.activeId === this.id;
    this.vis = damp(this.vis, active ? 1 : 0, active ? 3 : 6, dt);
    this.group.visible = this.vis > 0.004;
    if (!this.group.visible) return;

    const lay = w.anchorLayout(this.anchor, 0.44, 0.72, 0.8 / this.aspect);
    this.group.scale.setScalar(lay.h);
    this.group.position.copy(lay.point);
    const e = easeOut(this.vis);
    this.group.position.y -= (1 - e) * 0.5 * lay.h;

    this.rot = damp(this.rot, this.flips * Math.PI, 5.5, dt);
    this.bounce = damp(this.bounce, 0, 3.5, dt);
    const idle = w.reduced ? 0 : Math.sin(t * 0.5) * 0.08;
    const scrollYaw = active ? (w.state.p - 0.5) * 0.3 : 0;
    this.pivot.rotation.y = this.rot + idle + scrollYaw + w.state.par.x * 0.06;
    this.pivot.rotation.x = -0.04 - w.state.par.y * 0.04 + Math.sin(this.bounce * Math.PI) * 0.06;

    if (this.mixing) {
      this.mixing.t += dt / 0.55;
      const m = easeInOut(clamp(this.mixing.t, 0, 1));
      this.mixing.face.mat.uniforms.uMix.value = m;
      if (this.mixing.t >= 1) {
        const u = this.mixing.face.mat.uniforms;
        u.uMap.value = this.mixing.tex;
        u.uMix.value = 0;
        this.mixing = null;
      }
    }
    this.sheenT = Math.min(this.sheenT + dt * 2.2, 9);

    for (const f of this.faces) {
      f.loaded = damp(f.loaded, f.ready ? 1 : 0, 5, dt);
      const u = f.mat.uniforms;
      u.uOpacity.value = e;
      u.uLoaded.value = f.loaded;
      u.uPar.value.copy(w.state.par);
      u.uSheen.value = this.sheenT < 3 ? this.sheenT : w.reduced ? -2 : mod(t, 10) / 1.5 - 0.6;
    }
    this.halo.material.opacity = e * 0.8;
  }
}

/* ------------------------------------------------------------------ */
/* World                                                               */
/* ------------------------------------------------------------------ */
export class World {
  constructor({ canvas, sections, outroEl, isSmall, reduced, onReady }) {
    this.canvas = canvas;
    this.sections = sections; // [{id, el, type, clip}]
    this.outroEl = outroEl;
    this.isSmall = isSmall;
    this.reduced = reduced;
    this.onReady = onReady;
    this.isFile = window.location.protocol === "file:";
    this.tier = isSmall || this.isFile ? "sm" : "lg";
    this.coarse = matchMedia("(pointer: coarse)").matches;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isSmall,
      alpha: this.isFile,
      powerPreference: "high-performance",
    });
    if (this.isFile) {
      this.renderer.setClearColor(0xefe8dc, 0);
    }
    this.maxPr = Math.min(window.devicePixelRatio || 1, isSmall ? 1.5 : 2);
    this.renderer.setPixelRatio(this.maxPr);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.baseColor = new THREE.Color("#e9e0d1");
    this.scene = new THREE.Scene();
    this.scene.background = this.isFile ? null : new THREE.Color("#efe8dc");
    this.scene.fog = new THREE.Fog("#efe8dc", 22, 60);

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);
    this.forward = new THREE.Vector3(0, 0, -1);
    this.glowTex = radialTexture();

    this.fileStage = this.isFile ? document.getElementById("file-stage") : null;
    this.fileImg = this.isFile ? document.getElementById("file-walk-img") : null;
    this.lastFileSrc = "";
    this._pTL = new THREE.Vector3();
    this._pBR = new THREE.Vector3();

    this.buildRoom();
    if (!this.isFile) this.buildFilm();
    this.buildDust();

    this.rings = new Map();
    this.flipCards = new Map();
    this.frameSets = {};
    for (const [id, c] of Object.entries(CLIPS)) this.frameSets[id] = new FrameSet(id, c.count, this.tier);

    this.state = {
      activeId: "entry",
      type: "hero",
      index: 0,
      p: 0,
      par: new THREE.Vector2(),
      parT: new THREE.Vector2(),
      camZ: 14,
      camY: 0,
      pitch: 0,
      dim: 0,
      ready: 0,
      clip: "vorood",
      frame: 0,
    };
    this.isReady = false;
    this.covered = false;
    this.time = 0;
    this.perf = { acc: 0, n: 0, level: 0 };

    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);

    if (!this.coarse && !reduced) {
      window.addEventListener(
        "pointermove",
        (e) => {
          this.state.parT.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
        },
        { passive: true }
      );
    }

    if (this.isFile) {
      if (this.fileStage) this.fileStage.hidden = false;
      this.isReady = true;
      this.showFrame("vorood", 0);
      this.frameSets.vorood.load();
    } else {
      const first = this.frameSets.vorood;
      first.onFrame = (i) => {
        if (i === 0 && !this.isReady) {
          this.isReady = true;
          this.showFrame("vorood", 0);
        }
      };
      first.load();
    }

    this.clock = new THREE.Clock();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  /* ---------------- scene construction ---------------- */
  buildRoom() {
    const outer = new THREE.Shape();
    outer.moveTo(-45, -OPEN_H / 2 - 4);
    outer.lineTo(45, -OPEN_H / 2 - 4);
    outer.lineTo(45, 34);
    outer.lineTo(-45, 34);
    outer.closePath();

    const hw = OPEN_W / 2;
    const hh = OPEN_H / 2;
    const r = 0.45;
    const hole = new THREE.Path();
    hole.moveTo(-hw + r, -hh);
    hole.lineTo(hw - r, -hh);
    hole.absarc(hw - r, -hh + r, r, -Math.PI / 2, 0, false);
    hole.lineTo(hw, hh - r);
    hole.absarc(hw - r, hh - r, r, 0, Math.PI / 2, false);
    hole.lineTo(-hw + r, hh);
    hole.absarc(-hw + r, hh - r, r, Math.PI / 2, Math.PI, false);
    hole.lineTo(-hw, -hh + r);
    hole.absarc(-hw + r, -hh + r, r, Math.PI, Math.PI * 1.5, false);
    outer.holes.push(hole);

    const wallGeo = new THREE.ExtrudeGeometry(outer, { depth: WALL_Z, bevelEnabled: false, curveSegments: 6 });
    const wallMat = new THREE.MeshStandardMaterial({ color: "#ece3d3", roughness: 0.92, metalness: 0 });
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.z = 0.02;
    this.scene.add(wall);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 70),
      new THREE.MeshStandardMaterial({ color: "#e2d5c0", roughness: 0.7, metalness: 0 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -OPEN_H / 2, 35);
    this.scene.add(floor);

    // Thin bronze threshold strip inside the doorway reveal
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(OPEN_W - 0.2, 0.05, WALL_Z),
      new THREE.MeshStandardMaterial({ color: "#b08a4f", roughness: 0.35, metalness: 0.8 })
    );
    sill.position.set(0, -OPEN_H / 2 + 0.025, WALL_Z / 2 + 0.02);
    this.scene.add(sill);

    // Warm cove wash above the doorway + spill pool on the floor
    const cove = new THREE.Mesh(
      new THREE.PlaneGeometry(OPEN_W * 2.4, 5),
      new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })
    );
    cove.position.set(0, OPEN_H / 2 + 1.2, WALL_Z + 0.04);
    this.scene.add(cove);

    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 6),
      new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, -OPEN_H / 2 + 0.01, WALL_Z + 2.4);
    this.scene.add(pool);

    this.scene.add(new THREE.HemisphereLight("#fff3e0", "#c8b190", 1.7));
    const key = new THREE.DirectionalLight("#ffe1b0", 2.1);
    key.position.set(-7, 12, 16);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight("#f3e6d2", 0.6);
    fill.position.set(8, 2, 10);
    this.scene.add(fill);
  }

  buildFilm() {
    this.ftex = [makeFrameTexture(), makeFrameTexture()];
    this.filmMat = new THREE.ShaderMaterial({
      uniforms: {
        uA: { value: this.ftex[0] },
        uB: { value: this.ftex[1] },
        uMix: { value: 0 },
        uPar: { value: new THREE.Vector2() },
        uDim: { value: 0 },
        uReady: { value: 0 },
        uBase: { value: new THREE.Color("#d9cdb9") },
      },
      vertexShader: VERT,
      fragmentShader: FILM_FRAG,
      toneMapped: false,
    });
    this.film = new THREE.Mesh(new THREE.PlaneGeometry(OPEN_W * FILM_SCALE, OPEN_H * FILM_SCALE), this.filmMat);
    this.film.position.z = 0;
    this.scene.add(this.film);
  }

  buildDust() {
    const n = this.isSmall ? 160 : 380;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() * 2 - 1) * 10;
      pos[i * 3 + 1] = (Math.random() * 2 - 1) * 8;
      pos[i * 3 + 2] = 1.2 + Math.random() * 11;
      seed[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    this.dustMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPx: { value: this.maxPr }, uOpacity: { value: this.reduced ? 0 : 0.9 } },
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      transparent: true,
      depthWrite: false,
    });
    this.dust = new THREE.Points(geo, this.dustMat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  /* ---------------- public API ---------------- */
  createRing(id, anchor, items, onChange) {
    const ring = new ProductRing(this, id, anchor, items, onChange);
    this.rings.set(id, ring);
    this.scene.add(ring.group);
    return ring;
  }
  createFlip(id, anchor, products, aspect) {
    const card = new FlipCard(this, id, anchor, products, aspect);
    this.flipCards.set(id, card);
    this.scene.add(card.group);
    return card;
  }

  /* ---------------- layout ---------------- */
  resize() {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    if (w === this.vw && h === this.vh) return;
    this.vw = w;
    this.vh = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const a = w / h;
    this.portrait = a < 0.85;
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const visH = this.portrait ? Math.min(OPEN_H, OPEN_W / a) * 0.985 : OPEN_H / 0.82;
    this.baseD = visH / (2 * tan);
    // Landscape: shift the doorway to the inline-end (left in RTL) so copy sits on the right
    this.camXBase = this.portrait ? 0 : visH * a * 0.2;
  }

  // Map a DOM rect to a world anchor at ~45% of the camera->wall distance
  anchorLayout(el, yFrac, hFrac, wRatio) {
    const r = el.getBoundingClientRect();
    const c = this.canvas.getBoundingClientRect();
    const cam = this.camera;
    const dist = Math.max(3, (cam.position.z - WALL_Z) * 0.46);
    const nx = ((r.left + r.width / 2 - c.left) / c.width) * 2 - 1;
    const ny = -(((r.top + r.height * yFrac - c.top) / c.height) * 2 - 1);
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
    const s = dist / v.dot(this.forward);
    const point = cam.position.clone().addScaledVector(v, s);
    const worldPerPx = (2 * dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / c.height;
    const hPx = Math.min(r.height * hFrac, r.width * wRatio);
    return { point, h: Math.max(0.2, hPx * worldPerPx) };
  }

  /* ---------------- scroll state ---------------- */
  updateActive() {
    const vh = innerHeight;
    const mid = vh * 0.5;
    let found = null;
    for (let i = 0; i < this.sections.length; i++) {
      const s = this.sections[i];
      const r = s.el.getBoundingClientRect();
      if (r.top <= mid && r.bottom > mid) {
        const run = r.height - vh;
        found = { s, i, p: run > 0 ? clamp(-r.top / run, 0, 1) : clamp((mid - r.top) / r.height, 0, 1) };
        break;
      }
    }
    if (!found) {
      const first = this.sections[0].el.getBoundingClientRect();
      found = first.top > mid ? { s: this.sections[0], i: 0, p: 0 } : { s: { id: "outro", type: "outro" }, i: this.sections.length, p: 1 };
    }
    const st = this.state;
    st.activeId = found.s.id;
    st.type = found.s.type;
    st.index = found.i;
    st.p = found.p;
    st.section = found.s;

    // Prefetch the current + next two sections' media
    for (let k = found.i; k < Math.min(this.sections.length, found.i + 3); k++) {
      const s = this.sections[k];
      if (s.clip) this.frameSets[s.clip].load();
      if (s.backClip) this.frameSets[s.backClip].load();
      this.rings.get(s.id)?.load(this.tier);
      this.flipCards.get(s.id)?.load(this.tier);
    }

    this.covered = this.outroEl ? this.outroEl.getBoundingClientRect().top <= 0 : false;
  }

  targets() {
    const st = this.state;
    const s = st.section || {};
    switch (st.type) {
      case "walk": {
        const n = CLIPS[s.clip].count;
        const f = clamp((st.p - 0.03) / 0.92, 0, 1);
        return { z: 1.03 - easeInOut(f) * 0.11, dim: 0, y: 0, pitch: 0, clip: s.clip, frame: f * (n - 1) };
      }
      case "station":
      case "kitchen": {
        const n = CLIPS[s.backClip].count;
        return { z: 1.24, dim: 0.42, y: 0.5, pitch: -0.035, clip: s.backClip, frame: n - 1 };
      }
      case "outro":
        return { z: 1.4, dim: 0.6, y: 0.6, pitch: -0.04, clip: "doosh-sink", frame: CLIPS["doosh-sink"].count - 1 };
      default:
        return { z: 1.06 + (this.reduced ? 0 : Math.sin(this.time * 0.35) * 0.012), dim: 0, y: 0, pitch: 0, clip: "vorood", frame: 0 };
    }
  }

  showFrame(clip, f) {
    const fs = this.frameSets[clip];
    const i0 = clamp(Math.floor(f), 0, fs.count - 1);
    if (this.isFile) {
      if (!this.fileImg) return false;
      const img = fs.images[i0] || fs.nearest(i0);
      const src = img ? img.src : fs.src(i0);
      if (src !== this.lastFileSrc) {
        this.lastFileSrc = src;
        this.fileImg.src = src;
      }
      return true;
    }
    const i1 = Math.min(i0 + 1, fs.count - 1);
    const img0 = fs.images[i0] || fs.nearest(i0);
    if (!img0) return false;
    const img1 = fs.images[i1] || img0;
    const [t0, t1] = this.ftex;
    let A = t0;
    let B = t1;
    if (t1.image === img0 || (t0.image !== img0 && t0.image === img1)) {
      A = t1;
      B = t0;
    }
    if (A.image !== img0) {
      A.image = img0;
      A.needsUpdate = true;
    }
    if (B.image !== img1) {
      B.image = img1;
      B.needsUpdate = true;
    }
    const u = this.filmMat.uniforms;
    u.uA.value = A;
    u.uB.value = B;
    u.uMix.value = img1 !== img0 && !this.reduced ? f - i0 : 0;
    return true;
  }

  syncFileDoorway(dim) {
    if (!this.fileStage || !this.vw || !this.vh) return;
    const hw = (OPEN_W * FILM_SCALE) / 2;
    const hh = (OPEN_H * FILM_SCALE) / 2;
    this._pTL.set(-hw, hh, 0).project(this.camera);
    this._pBR.set(hw, -hh, 0).project(this.camera);
    const x0 = (this._pTL.x * 0.5 + 0.5) * this.vw;
    const y0 = (-this._pTL.y * 0.5 + 0.5) * this.vh;
    const x1 = (this._pBR.x * 0.5 + 0.5) * this.vw;
    const y1 = (-this._pBR.y * 0.5 + 0.5) * this.vh;
    const s = this.fileStage.style;
    s.transform = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0)`;
    s.width = `${Math.max(1, x1 - x0).toFixed(1)}px`;
    s.height = `${Math.max(1, y1 - y0).toFixed(1)}px`;
    if (this.fileImg) {
      const bright = (1 - dim * 0.38).toFixed(3);
      const sat = (1 - dim * 0.35).toFixed(3);
      this.fileImg.style.filter = `brightness(${bright}) saturate(${sat})`;
    }
  }

  /* ---------------- frame loop ---------------- */
  loop() {
    requestAnimationFrame(this.loop);
    if (document.hidden) {
      this.clock.getDelta();
      return;
    }
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.time += dt;
    const t = this.time;
    this.updateActive();
    if (this.covered) return;

    const st = this.state;
    const tg = this.targets();

    // Parallax input: pointer on desktop, slow organic drift on touch
    if (this.coarse && !this.reduced) st.parT.set(Math.sin(t * 0.33) * 0.55, Math.cos(t * 0.27) * 0.35);
    st.par.x = damp(st.par.x, st.parT.x, 2.5, dt);
    st.par.y = damp(st.par.y, st.parT.y, 2.5, dt);

    st.camZ = damp(st.camZ, this.baseD * tg.z, 3, dt);
    st.camY = damp(st.camY, tg.y, 3, dt);
    st.pitch = damp(st.pitch, tg.pitch, 3, dt);
    st.dim = damp(st.dim, tg.dim, 3.2, dt);

    const cam = this.camera;
    cam.position.set(this.camXBase + st.par.x * 0.28, st.camY - st.par.y * 0.18, st.camZ);
    cam.rotation.set(st.pitch + st.par.y * 0.01, st.par.x * -0.012, 0);
    cam.updateMatrixWorld();
    cam.getWorldDirection(this.forward);

    // Film frames: scroll-locked with light smoothing; clip switch hides behind dim/camera move
    if (tg.clip !== st.clip) {
      st.clip = tg.clip;
      st.frame = tg.frame;
    } else {
      st.frame = this.reduced ? Math.round(tg.frame / 20) * 20 : damp(st.frame, tg.frame, 14, dt);
    }
    if (this.isReady) this.showFrame(st.clip, st.frame);
    st.ready = damp(st.ready, this.isReady ? 1 : 0, 4, dt);
    if (this.isFile) {
      this.syncFileDoorway(st.dim);
    } else {
      const fu = this.filmMat.uniforms;
      fu.uReady.value = st.ready;
      fu.uDim.value = st.dim;
      fu.uPar.value.copy(st.par);
    }

    for (const ring of this.rings.values()) ring.update(dt, t);
    for (const card of this.flipCards.values()) card.update(dt, t);
    this.dustMat.uniforms.uTime.value = this.reduced ? 0 : t;

    this.renderer.render(this.scene, cam);

    if (this.isReady && !this.readyFired && st.ready > 0.5) {
      this.readyFired = true;
      this.onReady?.();
    }
    this.monitor(dt);
  }

  // Adaptive quality: drop DPR, then dust, when the device can't keep ~40fps
  monitor(dt) {
    const p = this.perf;
    p.acc += dt;
    p.n += 1;
    if (p.n < 90) return;
    const avg = p.acc / p.n;
    p.acc = 0;
    p.n = 0;
    if (avg > 0.026 && p.level === 0 && this.maxPr > 1) {
      p.level = 1;
      this.renderer.setPixelRatio(1);
      this.dustMat.uniforms.uPx.value = 1;
    } else if (avg > 0.03 && p.level <= 1) {
      p.level = 2;
      this.dust.visible = false;
    }
    this.quality = p.level;
  }
}
