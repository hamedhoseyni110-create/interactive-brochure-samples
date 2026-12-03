
/**
 * particle-title.js — live particle typography for the H2 Studio site titles.
 *
 * Extracted from Neon's v5.2 motion-typography build
 * (~/workspace/h2-studio/work/typography-sample-2/index-v5.2.html),
 * approved by Hamed 2026-11-26 ("همینو بچسبون به تیترهای سایت").
 *
 * The letter system is Neon's code, copied verbatim, with only three
 * principled adaptations for a small title slot instead of a full 16:9
 * frame:
 *  1. Framing: v5.2 renders the 1920x1080 sample 1:1 onto a full frame.
 *     A title canvas is sized FROM the measured ink box so the particle
 *     title lands exactly on the DOM title's box (canvas width =
 *     1920 * DOM_W / inkW, height = 1080 * DOM_H / inkH). The geometry
 *     is built in a normalized space (aspect 1) and the mesh is scaled
 *     in X by the canvas aspect, with the camera at
 *     (left=-aspect, right=+aspect, top=1, bottom=-1) — so the sample
 *     maps 1:1 onto the canvas and the title is never small or offset.
 *     (Lesson 2026-11-26: building the geometry with the TEXT aspect
 *     while the camera used the CANVAS aspect zoomed the view ~5x into
 *     the middle of the title — a macro of dense dots. The aspect lives
 *     in exactly one place now: mesh.scale.x + the camera.)
 *  2. Point size: v5.2's 2.35px points are sized for a 540px-tall
 *     preview; a title canvas is taller in device pixels, so point size
 *     scales with uPointScale = deviceHeight / 540.
 *  3. Timeline: v5.2 plays a fixed 10s timeline (form 1.3-3.7s, hold to
 *     7.9s, dissolve 7.9-9.1s). A site title must hold while the visitor
 *     reads the section, so the controller drives uTime itself: form fast
 *     (1.5x), hold with a slow shimmer (0.06x), dissolve on exit (jump to
 *     7.9, play to 9.3). The DOM text stays the readable idle state.
 *     seek(t) jumps straight to a shader time (used for the hold state).
 *
 * No video files: titles render live in the browser (one small WebGL
 * context per title, created lazily on first entry, ~4-12k particles).
 * Text comes from the title element itself, so the trilingual i18n keeps
 * working; a language switch rebuilds the particles and replays the form.
 *
 * v6.3 (2026-11-29, Hamed's two verdicts on the lite file):
 *  4. Context-loss recovery + context-count control: a webglcontextlost
 *     listener falls back to the readable DOM text and rebuilds a fresh
 *     context on the next entry; the renderer is freed when a title
 *     dissolves to idle, so the page holds ~2 live contexts, not 8.
 *  5. Ember layer (Neon's direction): soft pre-rendered sprites +
 *     additive blending inside the same canvas — glowing letter points,
 *     5 drifting smoke blobs, an orbiting two-layer core + 12 sparks.
 *     Textures are built once, globally, and shared by all 7 titles.
 *
 * v6.4 (2026-11-29, Hamed's verdict on v6.3-lite: EN outro unreadable,
 *     fire still not v5.2):
 *  6. EN readability: FIT_WIDTH 1280 -> 1720 (long Latin titles were
 *     crushed to fit 0.30 and sampled at 60px); denser sampling
 *     (mobile /8, cap 9000; desktop /5, cap 16000); long titles
 *     (>15 letters) colour per WORD, not per letter, so a 23-letter
 *     sentence reads as 5 coloured words instead of rainbow noise;
 *     the canvas is re-measured after fonts settle (a stale textRect
 *     left the EN hero shifted left with the B clipped on mobile).
 *  7. Richer fire (closer to v5.2, still inside the live budget —
 *     only one title is live at a time): 9 smoke sprites with a
 *     mottled watercolor grain, a bigger core + halo, 20 sparks,
 *     stronger white-hot letter hearts.
 *
 * v6.5 (2026-11-29, Hamed's fire reference video: red-gold ember nebula
 *     + solid warm-white «H2 STUDIO» in a dark pocket):
 *  8. Letters are ONE warm white (the rainbow — per-letter AND per-word —
 *     is gone; the fire carries the colour now); the fire is ember
 *     red-gold only (14 sprites, circular swirl orbits); a soft dark
 *     pocket (black radial oval, renderOrder 1) sits behind the letters
 *     so the fire never eats them; denser letter dots (basePt 2.7) so
 *     the letters read near-solid like the reference.
 *
 * v6.6 (2026-11-29, Hamed: «اینو می‌خوام با رنگای خودمون»):
 *  9. Same fire FORM as v6.5 (swirling embers, dark pocket, solid
 *     single-colour letters) but the smoke is the site's own prism
 *     palette (turquoise/magenta/violet/emerald/gold), not the video's
 *     red-orange. The letters stay white-gold — the rainbow is what
 *     made EN unreadable; the prism lives in the fire around them.
 *
 * v6.7 (2026-12-01, Hamed: the fire must be EXACTLY like the reference):
 *  10. The reference's fire rebuilt in the live module, colours still
 *     the site's prism: a fine-grain ember layer (one full-canvas sprite
 *     of 2500+ dots — the reference's granular sandstorm); 26 smoke
 *     sprites in 3 layers (big mass / medium texture / small embers) so
 *     the nebula FILLS the frame; ONE shared angular speed so the mass
 *     turns coherently; a CRISP pocket (solid black to 0.68, short
 *     feather — the reference's capsule); the core is a flame TONGUE
 *     (1.8x wide, rotated along its path, wider orbit) with a white-hot
 *     inner heart; letters denser still (basePt 3.0).
 *
 * v6.8 (2026-12-01, Hamed's verdict on v6.7: a big shadow falls on the
 *  11. text below the title): the pocket is now a TIGHT capsule around
 *     the title only — height inkHWorld*1.0 (was 1.9, min 0.38). Measured
 *     on S3 mobile FA, the old pocket was 76px tall while the subtitle
 *     sits 8px below the title, so it covered the subtitle's top 14px.
 *     The 1.0x pocket covers the glyphs with a 4px margin and clears the
 *     subtitle; it also matches the reference's tight pocket better.
 */

import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Constants copied verbatim from v5.2
// ---------------------------------------------------------------------------

const PALETTE_HEX = ['#22d3ee', '#f472b6', '#a78bfa', '#34d399', '#d4af37'];
// v6.5 (fire reference, 2026-11-29): the letters are ONE warm white — the
// reference's «H2 STUDIO» is solid warm-white, never rainbow.
// v6.6 (Hamed, 2026-11-29: «با رنگای خودمون — می‌شه یا نه؟»): the fire's
// FORM stays the reference's (swirling embers + dark pocket + solid
// letters) but its COLOURS are the site's own prism, not the video's
// red-orange. The letters stay single white-gold (our gold + white core —
// the rainbow is what made EN unreadable); the smoke carries the prism.
const LETTER_HEX = '#fff8e6';
const ACCENT_HEX = '#d4af37'; // adaptation 12 (v7): gold accent word (typography plan rule 6)
const PRISM_COLS = [0x22d3ee, 0xf472b6, 0xa78bfa, 0x34d399, 0xd4af37];
const PALETTE_NAMES = ['turquoise', 'magenta', 'violet', 'emerald', 'gold'];
const PING_PONG_SEQ = [0, 1, 2, 3, 4, 3, 2, 1];

const SAMPLE_W = 1920;
const SAMPLE_H = 1080;
// The sample is fit to this width so the title lands on the DOM title box.
// v6.4: 1720 = the full usable sample width (1920 - 2x100 margins).
// At 1280 a long Latin title (rawW 4321) fit at 0.30 and sampled at
// 60px — thin strokes, 56px ink height, ~90 particles per letter.
const FIT_WIDTH = 1720;
const SAMPLE_FONT_SIZE = 200;

function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

function createPRNG(seedInit) {
  let state = seedInit >>> 0;
  return function nextRand() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Verbatim from v5.2 (GLSL_SIMPLEX_3D: simplex noise + 3-octave curl).
const GLSL_SIMPLEX_3D = `
      vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

      float snoise(vec3 v) {
        const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
        const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

        vec3 i  = floor(v + dot(v, C.yyy));
        vec3 x0 = v - i + dot(i, C.xxx);

        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min(g.xyz, l.zxy);
        vec3 i2 = max(g.xyz, l.zxy);

        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;

        i = mod(i, 289.0);
        vec4 p = permute(permute(permute(
                  i.z + vec4(0.0, i1.z, i2.z, 1.0))
                + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                + i.x + vec4(0.0, i1.x, i2.x, 1.0));

        float n_ = 1.0 / 7.0;
        vec3 ns = n_ * D.wyz - D.xzx;

        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_);

        vec4 x = x_ * ns.x + ns.yyyy;
        vec4 y = y_ * ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);

        vec4 b0 = vec4(x.xy, y.xy);
        vec4 b1 = vec4(x.zw, y.zw);

        vec4 s0 = floor(b0) * 2.0 + 1.0;
        vec4 s1 = floor(b1) * 2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));

        vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
        vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

        vec3 p0 = vec3(a0.xy, h.x);
        vec3 p1 = vec3(a0.zw, h.y);
        vec3 p2 = vec3(a1.xy, h.z);
        vec3 p3 = vec3(a1.zw, h.w);

        vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
        p0 *= norm.x;
        p1 *= norm.y;
        p2 *= norm.z;
        p3 *= norm.w;

        vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
        m = m * m;
        return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
      }

      vec3 fbmPot3(vec3 p) {
        vec3 acc = vec3(0.0);
        float amp = 0.56;
        float freq = 1.0;
        for (int oct = 0; oct < 3; oct++) {
          vec3 q = p * freq;
          acc.x += amp * snoise(q);
          acc.y += amp * snoise(q + vec3(31.416, -47.853, 12.793));
          acc.z += amp * snoise(q + vec3(-23.191, 19.472, 41.205));
          freq *= 2.03;
          amp *= 0.49;
        }
        return acc;
      }

      vec3 curlNoise3(vec3 p) {
        const float e = 0.065;
        vec3 dx = vec3(e, 0.0, 0.0);
        vec3 dy = vec3(0.0, e, 0.0);
        vec3 dz = vec3(0.0, 0.0, e);

        vec3 px1 = fbmPot3(p + dx);
        vec3 px0 = fbmPot3(p - dx);
        vec3 py1 = fbmPot3(p + dy);
        vec3 py0 = fbmPot3(p - dy);
        vec3 pz1 = fbmPot3(p + dz);
        vec3 pz0 = fbmPot3(p - dz);

        float inv2e = 0.5 / e;
        return vec3(
          (py1.z - py0.z) - (pz1.y - pz0.y),
          (pz1.x - pz0.x) - (px1.z - px0.z),
          (px1.y - px0.y) - (py1.x - py0.x)
        ) * inv2e;
      }
    `;

// ---------------------------------------------------------------------------
// Glyph sampling + letter geometry (v5.2 logic)
// ---------------------------------------------------------------------------

// One shared hidden canvas for glyph-mask sampling (synchronous use only).
const sampleCanvas = document.createElement('canvas');
sampleCanvas.width = SAMPLE_W;
sampleCanvas.height = SAMPLE_H;
const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });

// Per-letter spans with the fixed ping-pong spectrum, staggered in reading
// direction. Verbatim logic from v5.2 computeLetterSpans.
function computeLetterSpans(slot, fitScale, minX, maxX, titleW, pxToWorldX) {
  const text = slot.title.trim();
  const fontSpec = `${slot.fontWeight} ${slot.fontSize}px ${slot.fontFamily}`;
  const isRTL = slot.dir === 'rtl';

  sCtx.save();
  sCtx.font = fontSpec;
  sCtx.direction = slot.dir;
  const chars = Array.from(text);
  const rawAdvances = [];
  let prevCum = 0;

  for (let i = 0; i < chars.length; i++) {
    const prefix = chars.slice(0, i + 1).join('');
    const cum = sCtx.measureText(prefix).width * fitScale;
    const adv = Math.max(3, cum - prevCum);
    rawAdvances.push(adv);
    prevCum = cum;
  }
  sCtx.restore();

  const totalAdv = rawAdvances.reduce((a, b) => a + b, 0) || 1;
  const advScale = titleW / totalAdv;

  // v6.5: ALL letters are one warm white (the fire reference's «H2 STUDIO»
  // is solid warm-white; the rainbow — per-letter AND per-word — is what
  // made EN unreadable). The fire carries the colour, not the letters.
  // Adaptation 12 (v7): ONE accent word — the LAST word of the hero/ending
  // title («بساز» / "idea") — renders in solid gold per the typography plan
  // (rule 6: one accent colour for one word per hero line). A single solid
  // word, not a rainbow: readability is preserved.
  const lastSpace = text.lastIndexOf(' ');
  const spans = [];
  let cursor = isRTL ? maxX : minX;
  let letterIdx = 0;

  for (let i = 0; i < chars.length; i++) {
    const w = rawAdvances[i] * advScale;
    const x0 = cursor;
    const x1 = isRTL ? cursor - w : cursor + w;
    cursor = x1;

    if (chars[i].trim() === '') continue;

    const isAccent = slot.accentLastWord && i > lastSpace;
    spans.push({
      ch: chars[i],
      letterIdx,
      colorIdx: 0,
      colorHex: isAccent ? ACCENT_HEX : LETTER_HEX,
      colorName: isAccent ? 'gold-accent' : 'white-gold',
      xStart: x0,
      xEnd: x1,
      xMin: Math.min(x0, x1),
      xMax: Math.max(x0, x1),
      cx: (x0 + x1) * 0.5,
      worldX: pxToWorldX((x0 + x1) * 0.5),
      inStart: 1.30,
      inDur: 0.45,
      outStart: 7.90
    });
    letterIdx++;
  }

  const numLetters = Math.max(1, spans.length);
  const letterInDur = 0.45;
  const totalFormationSpan = 3.70 - 1.30 - letterInDur; // 1.95s
  const totalExitSpan = 8.68 - 7.90;                    // 0.78s (+0.42s = 9.10s)

  for (let k = 0; k < numLetters; k++) {
    const frac = numLetters > 1 ? k / (numLetters - 1) : 0;
    spans[k].inStart  = 1.30 + frac * totalFormationSpan;
    spans[k].inDur    = letterInDur;
    spans[k].outStart = 7.90 + frac * totalExitSpan;
  }

  return spans;
}

// Verbatim from v5.2 buildLetterParticleGeometry.
function buildLetterParticleGeometry(glyphPixels, spans, count, waveBandY, seedVal, pxToWorldX, pxToWorldY) {
  const rng = createPRNG(seedVal);
  const totalPixels = glyphPixels.length;

  const order = new Uint32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) order[i] = i;
  for (let i = totalPixels - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }

  const positions = new Float32Array(count * 3);
  const spawns    = new Float32Array(count * 3);
  const colors    = new Float32Array(count * 3);
  const timings   = new Float32Array(count * 4);
  const seeds     = new Float32Array(count * 3);

  function findSpanForX(px) {
    for (let k = 0; k < spans.length; k++) {
      if (px >= spans[k].xMin && px <= spans[k].xMax) return spans[k];
    }
    let best = spans[0];
    let bestDist = Infinity;
    for (let k = 0; k < spans.length; k++) {
      const d = Math.abs(px - spans[k].cx);
      if (d < bestDist) {
        bestDist = d;
        best = spans[k];
      }
    }
    return best;
  }

  for (let i = 0; i < count; i++) {
    const pix = glyphPixels[order[i % totalPixels]];
    const px = pix[0] + (rng() - 0.5) * 1.15;
    const py = pix[1] + (rng() - 0.5) * 1.15;
    const sp = findSpanForX(px);

    positions[i * 3]     = pxToWorldX(px);
    positions[i * 3 + 1] = pxToWorldY(py);
    positions[i * 3 + 2] = 0.0;

    spawns[i * 3]     = sp.worldX + (rng() - 0.5) * 0.24;
    spawns[i * 3 + 1] = waveBandY + (rng() - 0.5) * 0.14;
    spawns[i * 3 + 2] = 0.0;

    colors[i * 3]     = pix[2] / 255.0;
    colors[i * 3 + 1] = pix[3] / 255.0;
    colors[i * 3 + 2] = pix[4] / 255.0;

    const alphaNorm = clamp01(pix[5] / 255.0);
    timings[i * 4]     = sp.inStart;
    timings[i * 4 + 1] = sp.inDur;
    timings[i * 4 + 2] = sp.outStart;
    timings[i * 4 + 3] = Math.pow(alphaNorm, 0.72);

    seeds[i * 3]     = rng();
    seeds[i * 3 + 1] = rng() * 6.283185;
    seeds[i * 3 + 2] = rng();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSpawn', new THREE.BufferAttribute(spawns, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aTiming', new THREE.BufferAttribute(timings, 4));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
  return geo;
}

// Sample one title string into letter-particle geometry.
// The geometry is built in a NORMALIZED space (aspect 1): pxToWorldX maps
// the 1920 sample width onto world x in [-1, 1]. The controller scales
// the mesh in X by the canvas aspect, so the sample maps 1:1 onto the
// canvas; the controller sizes the canvas from the measured ink box so the
// particle title lands on the DOM title box.
// Returns { geometry, inkW, inkH } or null when nothing sampled.
// Adapted from v5.2 rebuildActiveTitleAssets (pocket/grade parts dropped:
// a small title needs no dark pocket).
function buildTitleGeometry(slot) {
  const text = slot.title.trim();
  const fontSpec = `${slot.fontWeight} ${slot.fontSize}px ${slot.fontFamily}`;
  const isRTL = slot.dir === 'rtl';

  const pxToWorldX = (px) => (px / SAMPLE_W - 0.5) * 2.0;
  const pxToWorldY = (py) => -(py / SAMPLE_H - 0.5) * 2.0;

  // Measure + fit-scale the whole shaped string, then render it centered.
  sCtx.clearRect(0, 0, SAMPLE_W, SAMPLE_H);
  sCtx.save();
  sCtx.font = fontSpec;
  sCtx.direction = slot.dir;
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  const rawFullW = sCtx.measureText(text).width;
  const fitScale = rawFullW > FIT_WIDTH ? FIT_WIDTH / rawFullW : 1.0;

  sCtx.translate(SAMPLE_W * 0.5, SAMPLE_H * 0.5);
  sCtx.scale(fitScale, fitScale);
  sCtx.fillStyle = PALETTE_HEX[0];
  sCtx.fillText(text, 0, 0);
  sCtx.restore();

  const firstData = sCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  let rawMinX = SAMPLE_W, rawMaxX = 0, rawMinY = SAMPLE_H, rawMaxY = 0;
  for (let y = 180; y < SAMPLE_H - 180; y += 2) {
    const row = y * SAMPLE_W;
    for (let x = 100; x < SAMPLE_W - 100; x += 2) {
      if (firstData[(row + x) * 4 + 3] > 24) {
        if (x < rawMinX) rawMinX = x;
        if (x > rawMaxX) rawMaxX = x;
        if (y < rawMinY) rawMinY = y;
        if (y > rawMaxY) rawMaxY = y;
      }
    }
  }

  if (rawMaxX <= rawMinX || rawMaxY <= rawMinY) {
    rawMinX = 480; rawMaxX = 1440; rawMinY = 460; rawMaxY = 620;
  }

  // Re-render centered so the ink bounding box sits exactly at (960, 540).
  const shiftX = SAMPLE_W * 0.5 - (rawMinX + rawMaxX) * 0.5;
  const shiftY = SAMPLE_H * 0.5 - (rawMinY + rawMaxY) * 0.5;

  sCtx.clearRect(0, 0, SAMPLE_W, SAMPLE_H);
  sCtx.save();
  sCtx.font = fontSpec;
  sCtx.direction = slot.dir;
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.translate(SAMPLE_W * 0.5 + shiftX, SAMPLE_H * 0.5 + shiftY);
  sCtx.scale(fitScale, fitScale);
  sCtx.fillStyle = PALETTE_HEX[0];
  sCtx.fillText(text, 0, 0);
  sCtx.restore();

  const minX = Math.max(80, Math.round(rawMinX + shiftX));
  const maxX = Math.min(SAMPLE_W - 80, Math.round(rawMaxX + shiftX));
  const minY = Math.max(120, Math.round(rawMinY + shiftY));
  const maxY = Math.min(SAMPLE_H - 120, Math.round(rawMaxY + shiftY));
  const titleW = Math.max(100, maxX - minX);
  const titleH = Math.max(60, maxY - minY);

  const spans = computeLetterSpans(slot, fitScale, minX, maxX, titleW, pxToWorldX);

  // One continuous prism gradient across the reading direction (v5.2).
  const gradStartX = isRTL ? maxX : minX;
  const gradEndX   = isRTL ? minX : maxX;
  const prismGrad = sCtx.createLinearGradient(gradStartX, SAMPLE_H * 0.5, gradEndX, SAMPLE_H * 0.5);
  for (let k = 0; k < spans.length; k++) {
    const sp = spans[k];
    const u0 = clamp01(Math.abs(sp.xStart - gradStartX) / titleW);
    const u1 = clamp01(Math.abs(sp.xEnd - gradStartX) / titleW);
    const halfEase = Math.max(0.002, (u1 - u0) * 0.05);
    const hex = sp.colorHex;
    if (k === 0) prismGrad.addColorStop(0.0, hex);
    else prismGrad.addColorStop(clamp01(u0 + halfEase), hex);
    if (k === spans.length - 1) prismGrad.addColorStop(1.0, hex);
    else prismGrad.addColorStop(clamp01(u1 - halfEase), hex);
  }

  sCtx.save();
  sCtx.globalCompositeOperation = 'source-atop';
  sCtx.fillStyle = prismGrad;
  sCtx.fillRect(minX - 20, minY - 20, titleW + 40, titleH + 40);
  sCtx.restore();

  const imgData = sCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  const glyphPixels = [];
  for (let y = minY; y <= maxY; y++) {
    const row = y * SAMPLE_W;
    for (let x = minX; x <= maxX; x++) {
      const idx4 = (row + x) * 4;
      const a = imgData[idx4 + 3];
      if (a > 28) glyphPixels.push([x, y, imgData[idx4], imgData[idx4 + 1], imgData[idx4 + 2], a]);
    }
  }

  if (glyphPixels.length === 0) return null;

  const topEdgeWorldY = pxToWorldY(minY);
  const letterHeightWorld = (titleH / SAMPLE_H) * 2.0;
  const waveBandY = Math.min(0.74, topEdgeWorldY + letterHeightWorld * 0.90);

  // Particle count scales with ink area: a small title needs far fewer
  // particles than v5.2's full-screen 18k/42k.
  // Neon (2026-11-27): on mobile halve the particles (double the sampling
  // step) so the title stays smooth on phones.
  const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
  // v6.4: denser (mobile /8 cap 9000, desktop /5 cap 16000). Only one
  // title is live at a time (dispose-on-idle), so the visible title can
  // afford v5.2-like density; the old mobile floor starved long titles.
  const count = isMobile
    ? Math.max(2500, Math.min(9000, Math.round(glyphPixels.length / 8)))
    : Math.max(5000, Math.min(16000, Math.round(glyphPixels.length / 5)));
  const geometry = buildLetterParticleGeometry(
    glyphPixels, spans, count, waveBandY, 55109, pxToWorldX, pxToWorldY
  );

  return { geometry, inkW: titleW, inkH: titleH, spans: spans.length };
}

// ---------------------------------------------------------------------------
// Letter material — v5.2 letterMat verbatim, plus uPointScale (adaptation #2)
// ---------------------------------------------------------------------------

// Fix 2 (2026-11-29, Neon's ember layer): the letter points use a soft
// pre-rendered radial texture (hot centre) + additive blending, so overlapping
// particles accumulate light like real embers instead of flat powder.
function createLetterMaterial(softTex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime:       { value: 0.0 },
      uWaveBreath: { value: 1.0 },
      uIsExport:   { value: 0.0 },
      uPointScale: { value: 1.0 },
      uMap:        { value: softTex || null }
    },
    vertexShader: `
      attribute vec3 aSpawn;
      attribute vec3 aColor;
      attribute vec4 aTiming; // x=inStart, y=inDur, z=outStart, w=edgeWeight
      attribute vec3 aSeed;   // x=delayJit, y=phase, z=sizeFactor

      uniform float uTime;
      uniform float uWaveBreath;
      uniform float uIsExport;
      uniform float uPointScale;

      varying vec3  vColor;
      varying float vAlpha;

      ${GLSL_SIMPLEX_3D}

      void main() {
        float inStart    = aTiming.x;
        float inDur      = aTiming.y;
        float outStart   = aTiming.z;
        float edgeWeight = aTiming.w;
        float delayJit   = aSeed.x;
        float phase      = aSeed.y;
        float sizeFactor = aSeed.z;

        // Staggered per-letter condensation in reading direction (1.3s - 3.7s)
        float localInStart = inStart + delayJit * 0.09;
        float inP = clamp((uTime - localInStart) / max(0.08, inDur), 0.0, 1.0);
        float easeIn = 1.0 - pow(1.0 - inP, 3.0);

        // Staggered per-letter dissolution back into smoke (7.9s - 9.1s)
        float outDur = 0.42;
        float localOutStart = outStart + delayJit * 0.06;
        float outP = clamp((uTime - localOutStart) / outDur, 0.0, 1.0);
        float easeOut = outP * outP * (3.0 - 2.0 * outP);

        vec3 curlIn  = curlNoise3(vec3(position.xy * 1.65, uTime * 0.35 + phase));
        vec3 curlOut = curlNoise3(vec3(position.xy * 1.45, uTime * 0.48 + phase * 1.3));

        vec2 pos = mix(aSpawn.xy, position.xy, easeIn);
        float flightArc = sin(easeIn * 3.14159265);
        // Kawai Wave (kawai-text-animation.pages.dev, anim23 «Wave», بچ ۴۱):
        // هر حرف موقع شکل‌گرفتن کمی بالا می‌پرد و می‌نشیند — چون inStart هر حرف
        // جداست، این بالا‌پرش به‌ترتیبِ حروف می‌آید و موجِ ورود تیتر را می‌سازد.
        // فقط زمانِ شکل‌گیری: در hold (easeIn=1) و خروج، flightArc صفر است.
        pos.y += flightArc * 0.08;
        pos += curlIn.xy * (flightArc * 0.16);

        if (outP > 0.0005) {
          pos += curlOut.xy * (easeOut * 0.34);
          pos.y += easeOut * (0.14 + sizeFactor * 0.14);
        }

        float appearAlpha = smoothstep(0.0, 0.14, inP);
        float exitAlpha   = 1.0 - smoothstep(0.32, 1.0, outP);

        // Fixed spectrum color with gentle HDR emission (0.98 - 1.10) for GPU Bloom
        float hdrPulse = 0.98 + 0.12 * clamp(uWaveBreath, 0.0, 1.0);
        float transitBoost = 1.0 + flightArc * 0.20;

        vColor = aColor * hdrPulse * transitBoost;
        vAlpha = appearAlpha * exitAlpha * edgeWeight;

        float basePt = mix(3.0, 3.55, uIsExport); // v6.7: 2.7 -> 3.0 (toward solid type)
        float ptSize = basePt * (0.85 + sizeFactor * 0.30) * (1.0 + flightArc * 0.32 - easeOut * 0.25) * uPointScale;

        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 0.0, 1.0);
        gl_PointSize = max(1.0, ptSize);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying vec3  vColor;
      varying float vAlpha;

      void main() {
        if (vAlpha <= 0.005) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        if (tex.a <= 0.01) discard;
        // Soft radial sprite: the palette colour, plus a white-hot heart at
        // the centre of each ember. Additive blending makes overlaps glow.
        vec3 col = vColor * tex.rgb + vec3(0.95, 0.88, 0.72) * pow(tex.a, 3.0) * 0.45; // v6.4: 0.35 -> 0.45, hotter letters
        gl_FragColor = vec4(col, tex.a * vAlpha);
      }
    `
  });
}

// ---------------------------------------------------------------------------
// Ember layer (Fix 2, 2026-11-29 — Neon's direction, model 4 Neon)
// One light layer inside the same title canvas: pre-rendered soft sprites
// (offscreen stamps) + additive ('lighter') blending. No extra canvas, no
// real blur/bloom. The textures are built ONCE, globally, and shared by all
// 7 title canvases; only the small sprite/point objects are per-title.
// ---------------------------------------------------------------------------

let sharedTex = null;

function makeRadialTexture(size, stops) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// v6.4: mottled watercolor grain on the smoke wash — v5.2's nebula has
// this texture; a clean radial blob reads as a blurry balloon.
function makeSmokeTexture(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const rng = createPRNG(777);
  for (let i = 0; i < 160; i++) { // v6.7: 60 -> 160, smaller/harder (grainy, not soft)
    const x = rng() * size, y = rng() * size, r = size * (0.02 + rng() * 0.05);
    const gg = g.createRadialGradient(x, y, 0, x, y, r);
    gg.addColorStop(0, 'rgba(255,255,255,' + (0.05 + rng() * 0.10).toFixed(2) + ')');
    gg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return new THREE.CanvasTexture(c);
}

// v6.7: the reference's nebula is GRANULAR — a fine sandstorm of embers
// filling the whole frame, not soft clouds. A 256px field of ~2500 tiny
// hard dots (1-2px, varying brightness) + a few brighter specks; one
// full-canvas sprite of this reads as the reference's grain at 1 draw call.
function makeGrainTexture(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const rng = createPRNG(4242);
  for (let i = 0; i < 4000; i++) { // v6.7b: 2500 -> 4000, finer (bokeh -> sand)
    const x = rng() * size, y = rng() * size, r = 0.4 + rng() * 0.6;
    const a = 0.08 + rng() * 0.30;
    g.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    g.beginPath();
    g.arc(x, y, r, 0, 6.283185);
    g.fill();
  }
  for (let i = 0; i < 80; i++) { // v6.7b: 120 -> 80, smaller specks
    const x = rng() * size, y = rng() * size, r = 0.8 + rng() * 0.6;
    const a = 0.35 + rng() * 0.45;
    g.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    g.beginPath();
    g.arc(x, y, r, 0, 6.283185);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function getSharedTextures() {
  if (sharedTex) return sharedTex;
  sharedTex = {
    // Soft white radial sprite (the ember stamp). Colour comes from the
    // particle's own palette colour; the hot white heart comes from additive
    // overlap in the shader. 64px: still tiny, crisper than 16px on hi-DPR.
    soft: makeRadialTexture(64, [
      [0.0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.9)'],
      [0.6, 'rgba(255,255,255,0.25)'], [1.0, 'rgba(255,255,255,0)']
    ]),
    // Very soft wide blob for the background smoke wash (v6.4: grainy).
    smoke: makeSmokeTexture(128),
    // v6.7: the fine ember grain (one full-canvas sprite, see createFX).
    grain: makeGrainTexture(256),
    // v6.7: the pocket is now CRISP like the reference's capsule — solid
    // black until 0.68, then a short feather (was a soft 0.92->0 gradient
    // with no visible edge). Normal blending: it DARKENS what is behind it.
    pocket: makeRadialTexture(128, [
      [0.0, 'rgba(0,0,0,0.96)'], [0.75, 'rgba(0,0,0,0.93)'],
      [0.90, 'rgba(0,0,0,0.35)'], [1.0, 'rgba(0,0,0,0)']
    ]),
    // Warm core sprite: white-hot centre fading to gold (core + halo share it).
    core: makeRadialTexture(64, [
      [0.0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,244,214,0.95)'],
      [0.45, 'rgba(212,175,55,0.45)'], [1.0, 'rgba(212,175,55,0)']
    ])
  };
  return sharedTex;
}

// Spark shaders: 20 tiny embers orbiting the glowing core, born at the core
// and drifting outwards while fading. Positions are computed on the GPU.
const SPARK_VERT = `
  attribute vec3 aSeed; // x=phase, y=angle, z=size
  uniform float uTReal;
  uniform vec2 uCorePos;
  uniform float uEnv;
  uniform float uPointScale;
  varying float vAlpha;
  void main() {
    float life = fract(uTReal * 0.22 + aSeed.x);
    float ang = aSeed.y + uTReal * (0.5 + aSeed.x * 0.8);
    float r = 0.10 + life * 0.38;
    vec2 pos = uCorePos + vec2(cos(ang), sin(ang)) * r;
    float a = smoothstep(0.0, 0.15, life) * (1.0 - smoothstep(0.55, 1.0, life));
    vAlpha = a * uEnv;
    vec4 mv = modelViewMatrix * vec4(pos, 0.0, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = max(1.0, (2.0 + aSeed.z * 2.0) * uPointScale);
  }
`;

const SPARK_FRAG = `
  uniform sampler2D uMap;
  varying float vAlpha;
  void main() {
    if (vAlpha <= 0.01) discard;
    vec4 tex = texture2D(uMap, gl_PointCoord);
    vec3 col = vec3(1.0, 0.85, 0.55) * tex.rgb + vec3(1.0) * pow(tex.a, 3.0) * 0.4;
    gl_FragColor = vec4(col, tex.a * vAlpha);
  }
`;

// ---------------------------------------------------------------------------
// Title controller
// ---------------------------------------------------------------------------

const REDUCED_MOTION = typeof matchMedia === 'function'
  && matchMedia('(prefers-reduced-motion: reduce)').matches;

const FORM_SPEED = 1.5;   // formation 1.3-3.7s of shader time in ~1.6s real
const HOLD_SPEED = 0.06;  // slow shimmer while the visitor reads
const EXIT_SPEED = 1.0;   // dissolve 7.9-9.1s at real speed
const HOLD_UTIME = 5.0;   // shader time where the title is fully formed
const EXIT_UTIME = 9.35;  // shader time where the dissolve is complete

export function createParticleTitle(el, opts = {}) {
  const api = {
    el,
    state: 'idle', // idle | forming | holding | exiting
    play,
    dissolve,
    seek,
    jumpTo,
    pause,
    resume,
    refresh,
    dispose,
    isActive: () => api.state !== 'idle',
    get metrics() {
      return { inkW: lastInkW, inkH: lastInkH, aspect: lastAspect, state: api.state, uTime };
    }
  };

  let renderer = null;
  let scene = null;
  let camera = null;
  let material = null;
  let mesh = null;
  let canvas = null;
  let geometry = null;
  let rafId = 0;
  let lastNow = 0;
  let uTime = 0;
  let lastText = '';
  let lastInkW = 0;
  let lastInkH = 0;
  let lastAspect = 0;
  let lastTextRect = { w: 0, h: 0, cx: 0, cy: 0 }; // v6.4: text box used for sizing
  let fontsListener = false; // v6.4: one document.fonts listener per title
  let paused = false;
  let resizeObs = null;
  let mutationObs = null;
  let disposed = false;
  // Fix 1 (2026-11-29): WebGL context-loss recovery + context-count control.
  let tReal = 0;          // real-time clock for the ember FX (keeps moving during hold)
  let fx = null;          // ember layer objects (smoke sprites, core, halo, sparks)
  let lastLossRetry = 0;  // throttle for the one delayed replay after a real context loss

  function slotFromElement() {
    const cs = getComputedStyle(el);
    const dir = (el.closest('[dir]')?.getAttribute('dir'))
      || document.documentElement.getAttribute('dir') || 'rtl';
    return {
      title: el.textContent || '',
      dir,
      fontFamily: cs.fontFamily,
      fontWeight: parseInt(cs.fontWeight, 10) || 900,
      fontSize: SAMPLE_FONT_SIZE,
      // Adaptation 12 (v7): hero + ending titles carry ONE gold accent word
      // (the last word: «بساز» / "idea") per the typography plan, rule 6.
      accentLastWord: el.classList.contains('hero-title') || el.id === 'outroTitle'
    };
  }

  // The DOM title's true ink box (the h1/h2 block is wider than its text).
  // Measure TEXT nodes only. The particle canvas is itself a child of el,
  // so a Range over the whole contents includes the visible canvas: every
  // rebuild then measures the canvas instead of the text and grows it
  // (w *= 1920/inkW, h *= 1080/inkH per rebuild), and uPointScale grows
  // with the canvas height — that is the coloured bars instead of letters
  // seen in the 2026-11-26 test (pt-hold.png): one rebuild inflates the
  // canvas, the next seek inflates it again. The first play() measures
  // cleanly only because the canvas is still display:none at that point.
  function textRect() {
    const range = document.createRange();
    const textNodes = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent.trim() !== '') textNodes.push(node);
    }
    if (textNodes.length) {
      range.setStart(textNodes[0], 0);
      const last = textNodes[textNodes.length - 1];
      range.setEnd(last, last.length);
    } else {
      range.selectNodeContents(el);
    }
    const r = range.getBoundingClientRect();
    range.detach();
    const elR = el.getBoundingClientRect();
    return {
      w: Math.max(20, r.width), h: Math.max(16, r.height),
      cx: r.left - elR.left + r.width / 2,
      cy: r.top - elR.top + r.height / 2
    };
  }

  // Size + position the canvas from the measured ink box so the particle
  // title lands exactly on the DOM title's box.
  function sizeCanvas(inkW, inkH) {
    if (!canvas) return null;
    const t = textRect();
    lastTextRect = { w: t.w, h: t.h, cx: t.cx, cy: t.cy };
    const w = Math.round(SAMPLE_W * t.w / inkW);
    const h = Math.round(SAMPLE_H * t.h / inkH);
    // Neon (2026-11-27): cap DPR at 1.5 on mobile (touch) so the canvas
    // stays cheap on phones.
    const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.style.left = t.cx + 'px';
    canvas.style.top = t.cy + 'px';
    if (renderer) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      if (material) material.uniforms.uPointScale.value = (h * dpr) / 540;
    }
    return { w, h, aspect: w / h };
  }

  function ensureRenderer() {
    // The host page can destroy the title's children (applyLanguage replaces
    // innerHTML/textContent on a language switch), which detaches the canvas
    // while the renderer object survives. A detached canvas must be rebuilt,
    // or play() would render into a canvas nobody sees.
    if (renderer && (!canvas || !el.contains(canvas))) resetGL();
    if (renderer) return true;
    try {
      canvas = document.createElement('canvas');
      canvas.className = 'particle-title-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText = [
        'position:absolute',
        'transform:translate(-50%,-50%)',
        'pointer-events:none', 'z-index:3',
        'display:none'
      ].join(';');
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.appendChild(canvas);

      renderer = new THREE.WebGLRenderer({
        canvas, alpha: true, antialias: false,
        powerPreference: 'low-power', preserveDrawingBuffer: false
      });
      scene = new THREE.Scene();
      material = createLetterMaterial(getSharedTextures().soft);
      mesh = new THREE.Points(new THREE.BufferGeometry(), material);
      mesh.renderOrder = 3; // v6.5: the letters draw AFTER the dark pocket (1)
      scene.add(mesh);
      camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
      // Fix 1: a lost WebGL context used to leave the title blank forever
      // (state 'holding', DOM text hidden, nothing drawn). On loss, fall back
      // to the readable DOM text immediately and tear the dead GL objects
      // down, so the next play() builds a fresh context.
      canvas.addEventListener('webglcontextlost', (e) => {
        if (disposed) return;
        e.preventDefault();
        onContextLost();
      });
      createFX();

      // Neon (2026-11-27): debounce ~200ms; on mobile only rebuild when the
      // viewport WIDTH changed, so the address bar showing/hiding on scroll
      // does not blow the particles away.
      // Fix 1: observers are created once — resetGL() (context free on idle)
      // reuses them instead of stacking a new pair per context.
      if (!resizeObs) {
        let resizeTimer = 0;
        let lastInnerWidth = window.innerWidth;
        resizeObs = new ResizeObserver(() => {
          if (api.state === 'idle' || !geometry) return;
          recheckLayout(); // v6.4: the text box may have drifted even when the element did not
          const w = window.innerWidth;
          const mobile = window.matchMedia('(pointer: coarse)').matches;
          if (mobile && w === lastInnerWidth) return;
          lastInnerWidth = w;
          clearTimeout(resizeTimer);
          resizeTimer = setTimeout(() => {
            if (!disposed && api.state !== 'idle' && geometry) rebuild();
          }, 200);
        });
        resizeObs.observe(el);
      }

      if (!fontsListener && document.fonts && document.fonts.addEventListener) {
        fontsListener = true;
        document.fonts.addEventListener('loadingdone', () => recheckLayout());
      }

      if (!mutationObs) {
        mutationObs = new MutationObserver(() => {
          const t = (el.textContent || '').trim();
          if (t && t !== lastText) refresh(true);
        });
        mutationObs.observe(el, { childList: true, characterData: true, subtree: true });
      }

      return true;
    } catch (err) {
      // No WebGL: leave the DOM text visible, fail silent and clean.
      if (canvas) canvas.remove();
      renderer = null;
      return false;
    }
  }

  // v6.4: the canvas is sized/positioned from the text box measured at
  // rebuild time — but the text box can move AFTER that (the language's
  // font loads lazily and the glyphs widen), while the element's own rect
  // never changes, so the ResizeObserver never fires. Re-measure and
  // rebuild when the text box has drifted (this left the EN hero shifted
  // left with the B clipped on mobile).
  function recheckLayout() {
    if (disposed || api.state === 'idle' || !geometry) return;
    const t = textRect();
    if (Math.abs(t.w - lastTextRect.w) > 2 || Math.abs(t.h - lastTextRect.h) > 2 ||
        Math.abs(t.cx - lastTextRect.cx) > 2 || Math.abs(t.cy - lastTextRect.cy) > 2) {
      rebuild();
    }
  }

  function rebuild() {
    const slot = slotFromElement();
    const built = buildTitleGeometry(slot);
    if (!built) return false;
    if (geometry) geometry.dispose();
    geometry = built.geometry;
    mesh.geometry = geometry;
    const size = sizeCanvas(built.inkW, built.inkH);
    // The one place the canvas aspect lives: mesh X scale + camera.
    mesh.scale.set(size.aspect, 1, 1);
    camera.left = -size.aspect;
    camera.right = size.aspect;
    camera.top = 1;
    camera.bottom = -1;
    camera.updateProjectionMatrix();
    lastText = slot.title.trim();
    lastInkW = built.inkW;
    lastInkH = built.inkH;
    lastAspect = size.aspect;
    return true;
  }

  // Fix 1: free the WebGL context while the title is off-screen (called when
  // the dissolve completes) and after a real context loss. The page then
  // holds ~2 live contexts (main scene + the visible title) instead of 8,
  // so the phone's GPU limit is never hit. Observers survive (guarded in
  // ensureRenderer); only GL objects are torn down. The shared ember
  // textures are global and are never disposed here.
  function resetGL() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    disposeFX();
    if (material) { try { material.dispose(); } catch (_) {} material = null; }
    if (renderer) {
      try { renderer.dispose(); } catch (_) {}
      renderer = null;
    }
    if (canvas) { canvas.remove(); canvas = null; }
    scene = null;
    camera = null;
    mesh = null;
    if (geometry) { try { geometry.dispose(); } catch (_) {} geometry = null; }
  }

  // Real (unplanned) context loss: the title must never stay blank. Show the
  // readable DOM text at once, tear the dead GL objects down, and — once,
  // throttled — retry the formation if the title is still in view.
  function onContextLost() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    showDomText();
    if (canvas) canvas.style.display = 'none';
    api.state = 'idle';
    disposeFX();
    if (material) { try { material.dispose(); } catch (_) {} material = null; }
    if (renderer) {
      try { renderer.dispose(); } catch (_) {}
      renderer = null;
    }
    scene = null;
    camera = null;
    mesh = null;
    if (geometry) { try { geometry.dispose(); } catch (_) {} geometry = null; }
    if (canvas) { canvas.remove(); canvas = null; }
    const now = performance.now();
    if (now - lastLossRetry > 10000) {
      lastLossRetry = now;
      setTimeout(() => {
        if (disposed || renderer) return;
        const r = el.getBoundingClientRect();
        if (r.bottom > window.innerHeight * 0.3 && r.top < window.innerHeight * 0.7) play();
      }, 1500);
    }
  }

  // Fix 2: the ember layer — 5 soft smoke blobs, a two-layer glowing core
  // (core + halo) on an elliptical orbit, and 12 GPU sparks around the core.
  // Textures are the shared global ones; only these small objects are
  // per-title. Confined to the title's own canvas by design (light).
  function createFX() {
    if (fx || !scene) return;
    const tex = getSharedTextures();
    // v6.7: 26 sprites in 3 layers — the reference's nebula FILLS the
    // frame (v6.6's 14 left black gaps). Layer 0-7: big soft mass;
    // 8-19: medium grainy texture; 20-25: small bright embers. All prism.
    const smoke = [];
    for (let i = 0; i < 26; i++) {
      const layer = i < 8 ? 0 : i < 20 ? 1 : 2;
      const m = new THREE.SpriteMaterial({
        map: tex.smoke, color: PRISM_COLS[i % PRISM_COLS.length], transparent: true, opacity: 0.12,
        blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
      });
      const s = new THREE.Sprite(m);
      s.renderOrder = 0;
      s.userData = { layer, ph: i * 1.7 };
      scene.add(s);
      smoke.push(s);
    }
    // v6.7: the grain layer — one full-canvas sprite of fine ember grain
    // (the reference's sandstorm). Warm gold-white; it drifts slowly.
    const grainMat = new THREE.SpriteMaterial({
      map: tex.grain, color: 0xffe9b0, transparent: true, opacity: 0.14,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    });
    const grain = new THREE.Sprite(grainMat);
    grain.renderOrder = 0;
    scene.add(grain);
    // v6.5: the dark pocket — a soft black oval behind the letters, the
    // reference's «eye» in the nebula. Normal blending (it DARKENS the
    // smoke behind the text); the letters (renderOrder 3) draw on top.
    const pocketMat = new THREE.SpriteMaterial({
      map: tex.pocket, transparent: true, opacity: 0.9,
      depthWrite: false, depthTest: false
    });
    const pocket = new THREE.Sprite(pocketMat);
    pocket.renderOrder = 1;
    pocket.visible = window.innerWidth >= 768; // ساختار B: روی موبایل لکه حذف می‌شود (اسکریم DOM جاش را می‌گیرد)
    scene.add(pocket);
    const coreMat = new THREE.SpriteMaterial({
      map: tex.core, color: 0xfff3c4, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    });
    const core = new THREE.Sprite(coreMat);
    core.renderOrder = 1;
    scene.add(core);
    // v6.7: the flame's white-hot heart — a small bright core riding the
    // same spot as the flame tongue (the reference's hottest point).
    const innerMat = new THREE.SpriteMaterial({
      map: tex.core, color: 0xffffff, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    });
    const innerCore = new THREE.Sprite(innerMat);
    innerCore.renderOrder = 1;
    scene.add(innerCore);
    const haloMat = new THREE.SpriteMaterial({
      map: tex.core, color: 0xd4af37, transparent: true, opacity: 0.30,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    });
    const halo = new THREE.Sprite(haloMat);
    halo.renderOrder = 1;
    scene.add(halo);
    const n = 20; // v6.4: 12 -> 20 sparks
    const seeds = new Float32Array(n * 3);
    const rng = createPRNG(99173);
    for (let i = 0; i < n; i++) {
      seeds[i * 3] = rng();
      seeds[i * 3 + 1] = rng() * 6.283185;
      seeds[i * 3 + 2] = 0.5 + rng() * 0.5;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    sparkGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 3));
    const sparkMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTReal: { value: 0 },
        uCorePos: { value: new THREE.Vector2(0, 0) },
        uEnv: { value: 0 },
        uPointScale: { value: 1 },
        uMap: { value: tex.soft }
      },
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG
    });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    sparks.frustumCulled = false; // positions are computed in the shader
    sparks.renderOrder = 2;
    scene.add(sparks);
    fx = { smoke, grain, pocket, core, innerCore, halo, sparks, sparkMat };
  }

  function disposeFX() {
    if (!fx) return;
    try { fx.sparks.geometry.dispose(); } catch (_) {}
    try { fx.sparks.material.dispose(); } catch (_) {}
    fx.smoke.forEach((s) => { try { s.material.dispose(); } catch (_) {} });
    try { fx.grain.material.dispose(); } catch (_) {}
    try { fx.core.material.dispose(); } catch (_) {}
    try { fx.innerCore.material.dispose(); } catch (_) {}
    try { fx.halo.material.dispose(); } catch (_) {}
    fx = null;
  }

  function hideDomText() {
    // Idempotent: a second hide before any show must not overwrite the
    // saved colour/opacity with the already-hidden values
    // ('transparent'/'0') — otherwise showDomText() restores 'transparent'
    // and the DOM text never comes back after dissolve.
    if (el.dataset.ptHidden !== '1') {
      el.querySelectorAll('span').forEach((s) => { s.dataset.ptOpacity = s.style.opacity || ''; s.style.opacity = '0'; });
      el.dataset.ptColor = el.style.color || '';
      el.dataset.ptHidden = '1';
    } else {
      // The host page may have replaced the title's children (a language
      // switch replaces innerHTML) after we hid them: the flag survives on
      // the element, but the NEW spans were never hidden. Re-hide any span
      // that is not already hidden, saving its opacity first.
      el.querySelectorAll('span').forEach((s) => {
        if (s.style.opacity !== '0') { s.dataset.ptOpacity = s.style.opacity || ''; s.style.opacity = '0'; }
      });
    }
    el.style.color = 'transparent';
    el.style.textShadow = 'none';
  }

  function showDomText() {
    el.querySelectorAll('span').forEach((s) => { s.style.opacity = s.dataset.ptOpacity || ''; });
    el.style.color = el.dataset.ptColor || '';
    el.style.textShadow = '';
    delete el.dataset.ptHidden;
  }

  function loop(now) {
    if (disposed || paused || api.state === 'idle') { rafId = 0; return; }
    const dt = Math.min(0.05, (now - lastNow) / 1000 || 0.016);
    lastNow = now;
    tReal += dt; // real-time clock: the ember FX keeps moving during hold

    if (api.state === 'forming') {
      uTime += dt * FORM_SPEED;
      if (uTime >= HOLD_UTIME) { uTime = HOLD_UTIME; api.state = 'holding'; }
    } else if (api.state === 'holding') {
      uTime += dt * HOLD_SPEED;
      if (uTime > 7.2) uTime = HOLD_UTIME; // stay inside the hold window
    } else if (api.state === 'exiting') {
      uTime += dt * EXIT_SPEED;
      if (uTime >= EXIT_UTIME) {
        api.state = 'idle';
        canvas.style.display = 'none';
        showDomText();
        rafId = 0;
        resetGL(); // Fix 1: free the WebGL context while off-screen
        return;
      }
    }

    material.uniforms.uTime.value = uTime;
    updateFX();
    try {
      renderer.render(scene, camera);
    } catch (err) {
      // A render failure must never silently kill the loop: fall back to the
      // readable DOM text and free the GL objects; the next play() rebuilds.
      showDomText();
      if (canvas) canvas.style.display = 'none';
      api.state = 'idle';
      rafId = 0;
      resetGL();
      return;
    }
    rafId = requestAnimationFrame(loop);
  }

  // Fix 2: drive the ember layer from the real-time clock (motion) and the
  // shader clock (visibility envelope: fade in with formation, out on exit).
  function updateFX() {
    if (!fx) return;
    const asp = lastAspect || 1;
    const s01 = (x) => { const t = x < 0 ? 0 : x > 1 ? 1 : x; return t * t * (3 - 2 * t); };
    const env = s01(uTime / 1.3) * (1 - s01((uTime - 7.9) / 1.2));
    // v6.7: the nebula turns as ONE mass — every sprite shares the same
    // angular speed (0.12), different radii/phases (v6.6's spread speeds
    // broke the coherence). Layers: big mass / medium texture / small embers.
    fx.smoke.forEach((s) => {
      const { layer, ph } = s.userData;
      const sp = 0.12;
      const rx = asp * (layer === 0 ? 0.55 : layer === 1 ? 0.75 : 0.95);
      const ry = layer === 0 ? 0.45 : layer === 1 ? 0.55 : 0.65;
      s.position.set(Math.cos(tReal * sp + ph) * rx, Math.sin(tReal * sp + ph) * ry, 0);
      const base = layer === 0 ? asp * 1.10 : layer === 1 ? asp * 0.75 : asp * 0.40;
      const sc = base + Math.sin(tReal * 0.07 + ph) * asp * 0.08;
      s.scale.set(sc, sc * 0.75, 1);
      const op = layer === 0 ? 0.10 : layer === 1 ? 0.14 : 0.20;
      const amp = layer === 0 ? 0.04 : layer === 1 ? 0.06 : 0.08;
      s.material.opacity = (op + amp * (0.5 + 0.5 * Math.sin(tReal * 0.13 + ph))) * env;
    });
    // v6.7: the grain layer drifts slowly (the reference's grain currents).
    if (fx.grain) {
      fx.grain.scale.set(asp * 3.0, 3.0, 1);
      fx.grain.position.set(Math.sin(tReal * 0.05) * 0.06, Math.cos(tReal * 0.04) * 0.05, 0);
      fx.grain.material.opacity = 0.14 * env;
    }
    // v6.5: the pocket follows the title's box — a soft oval, wider than
    // the text, taller than the ink height (min height so it reads as an
    // oval, not a slit, on thin titles like the outro).
    if (fx.pocket) {
      // ساختار B: لکه فقط روی دسکتاپ (>=768px) دیده می‌شود؛ روی موبایل اسکریم DOM تاریکی را می‌دهد.
      // روی دسکتاپ می‌ماند چون تیتر روشن روی کارت شیشه‌ای به آن نیاز دارد.
      fx.pocket.visible = window.innerWidth >= 768;
      if (fx.pocket.visible) {
        const inkHWorld = lastInkH > 0 ? (lastInkH / 1080) * 2 : 0.4;
        fx.pocket.scale.set(Math.min(asp * 2.0, (lastInkW / 1920) * 2 * asp * 1.5), Math.max(inkHWorld * 1.0, 0.08), 1); // v6.8: tight capsule = title only (was covering the subtitle below)
        fx.pocket.position.set(0, 0, 0);
        fx.pocket.material.opacity = 0.95 * env; // v6.7: 0.9 -> 0.95 (crisper eye)
      }
    }
    // v6.7: the flame TONGUE — elongated (1.8x wide) and rotated along its
    // path tangent, sweeping past the pocket's edge like the reference's
    // flame (was a round orb). Wider orbit so it rides the pocket's edge.
    const cx = Math.sin(tReal * 0.32) * asp * 0.80; // v6.7b: 0.95 -> 0.80 (stays in the title's band)
    const cy = Math.sin(tReal * 0.45 + 1.3) * 0.35; // v6.7b: 0.5 -> 0.35 (off the button)
    const vx = Math.cos(tReal * 0.32) * 0.32 * asp * 0.80;
    const vy = Math.cos(tReal * 0.45 + 1.3) * 0.45 * 0.35;
    const flameAngle = Math.atan2(vy, vx);
    fx.core.position.set(cx, cy, 0);
    fx.core.scale.set(0.78, 0.42, 1); // v6.7b: slightly smaller tongue
    fx.core.material.rotation = flameAngle;
    fx.innerCore.position.set(cx, cy, 0);
    fx.innerCore.scale.set(0.22, 0.22, 1);
    fx.halo.position.set(cx, cy, 0);
    fx.halo.scale.set(1.35, 1.35, 1); // v6.4: 0.95 -> 1.35
    const coreEnv = env * (0.55 + 0.45 * Math.sin(s01((uTime - 3.7) / 3.0) * Math.PI));
    fx.core.material.opacity = 0.85 * coreEnv;
    fx.innerCore.material.opacity = 0.9 * coreEnv;
    fx.halo.material.opacity = 0.30 * coreEnv;
    fx.sparkMat.uniforms.uTReal.value = tReal;
    fx.sparkMat.uniforms.uCorePos.value.set(cx, cy);
    fx.sparkMat.uniforms.uEnv.value = env;
    if (material) fx.sparkMat.uniforms.uPointScale.value = material.uniforms.uPointScale.value;
  }

  function startLoop() {
    if (!rafId && !paused) {
      lastNow = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  // Freeze the animation loop (keeps the last rendered frame). Used by
  // tests/screenshots and when the tab is hidden; resume() continues.
  function pause() {
    paused = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function resume() {
    if (!paused) return;
    paused = false;
    if (api.state !== 'idle') startLoop();
  }

  function play() {
    if (disposed || REDUCED_MOTION) return;
    // Neon (2026-11-27): wait for the title font before sampling, so a
    // language switch (or first paint) never samples fallback glyphs.
    if (document.fonts && document.fonts.status !== 'loaded') {
      document.fonts.ready.then(() => { if (!disposed) play(); });
      return;
    }
    if (!ensureRenderer()) return;
    if (!rebuild()) return;
    hideDomText();
    canvas.style.display = 'block';
    uTime = 0;
    api.state = 'forming';
    startLoop();
    // v6.4: the language's font may still be loading — re-measure once the
    // layout has settled so the canvas never stays on a stale text box.
    setTimeout(() => recheckLayout(), 700);
    if (opts.onPlay) opts.onPlay(api);
  }

  // Jump straight to a shader time (e.g. the hold state). Useful for tests
  // and for reduced-motion first paint.
  function seek(t) {
    if (disposed || REDUCED_MOTION) return;
    if (!ensureRenderer()) return;
    if (!rebuild()) return;
    hideDomText();
    canvas.style.display = 'block';
    uTime = t;
    api.state = t >= HOLD_UTIME ? 'holding' : 'forming';
    material.uniforms.uTime.value = uTime;
    updateFX();
    renderer.render(scene, camera);
    startLoop();
  }

  // Jump straight to a shader time WITHOUT rebuilding (geometry must already
  // exist — the title has played at least once). Fast: no sampling cost, so
  // recordings can step through formation deterministically. Returns false
  // when there is no geometry yet (call seek() instead).
  function jumpTo(t) {
    if (disposed || REDUCED_MOTION || !geometry) return false;
    hideDomText();
    canvas.style.display = 'block';
    uTime = t;
    api.state = t >= HOLD_UTIME ? 'holding' : 'forming';
    material.uniforms.uTime.value = uTime;
    updateFX();
    renderer.render(scene, camera);
    startLoop();
    return true;
  }

  function dissolve() {
    if (disposed || api.state === 'idle') return;
    if (api.state === 'forming' || api.state === 'holding') {
      uTime = Math.max(uTime, 7.9);
      api.state = 'exiting';
      startLoop();
    }
  }

  // Rebuild from the element's current text (e.g. after a language switch).
  // If the title is on screen, replay the formation with the new text.
  function refresh(replay) {
    const t = (el.textContent || '').trim();
    if (!t || t === lastText) return;
    if (api.state === 'idle') { lastText = t; return; }
    if (replay) play();
  }

  function dispose() {
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    if (resizeObs) resizeObs.disconnect();
    if (mutationObs) mutationObs.disconnect();
    if (geometry) geometry.dispose();
    disposeFX();
    if (material) { try { material.dispose(); } catch (_) {} }
    if (renderer) renderer.dispose();
    if (canvas) canvas.remove();
    showDomText();
    api.state = 'idle';
  }

  lastText = (el.textContent || '').trim();
  return api;
}

// ---------------------------------------------------------------------------
// Site wiring: attach to every title, play on section entry, dissolve on exit
// ---------------------------------------------------------------------------

export function attachParticleTitles(root = document) {
  const controllers = [];
  const targets = root.querySelectorAll('.hero-title, [data-motion-title], #outroTitle');
  targets.forEach((el) => {
    const c = createParticleTitle(el);
    controllers.push(c);
    const section = el.closest('.section') || el;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.35) c.play();
        else c.dissolve();
      });
    }, { threshold: [0, 0.35, 0.6] });
    io.observe(section);
  });
  return controllers;
}

// v6.8 wiring: live particle titles on all 7 titles (QC handle).
window.__pt62 = attachParticleTitles();
