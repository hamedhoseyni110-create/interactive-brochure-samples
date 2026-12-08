// nebula-bg.js — سحابی H2 (نمونه‌ی تأییدشده‌ی ۶ دسامبر، threeui)
// کد شیدر/حرکت دقیقاً همان نمونه است؛ فقط این سیم‌کشی اضافه شده:
//  - بوم #nebula-canvas (به‌جای #bg-canvas نمونه)
//  - window.H2Nebula.setVisible(v): توقف رندر وقتی بوم فیلم رویش را پوشانده
//  - window.H2Nebula.failed: اگر WebGL در دسترس نباشد، سایت بدون سحابی ادامه می‌دهد
    // ---------- H2 nebula background ----------
    // Technique + motion math from threeui's Julian Vance nebula
    // (structure-flow / nebula variant, MIT) — a full-screen fragment
    // shader: 2D simplex noise + 4-octave fbm warping a dark base, an
    // indigo mass, a vertical tongue of light and a far glow, with a
    // breathing pulse and mouse drift. Re-paletted here to H2's own
    // palette (dark #050507, emerald/teal mass, gold ember tongue) and
    // re-laid-out for a centred Persian title (dark pocket in the middle
    // instead of the original's dark left side). Vanilla Three.js r128,
    // no React, no Tailwind, no GSAP.
    (function () {
      var canvas = document.getElementById('nebula-canvas');
      if (typeof THREE === 'undefined' || !canvas) {
        window.H2Nebula = { setVisible: function () {}, failed: true };
        return;
      }
      var isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768;
      var renderer;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: false });
      } catch (e) {
        window.H2Nebula = { setVisible: function () {}, failed: true };
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
      renderer.setSize(window.innerWidth, window.innerHeight);

      var scene = new THREE.Scene();
      var camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

      var uniforms = {
        u_time: { value: 0 },
        u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        u_mouse: { value: new THREE.Vector2(0.5, 0.5) }
      };

      var fragmentShader = [
        'precision highp float;',
        'uniform float u_time;',
        'uniform vec2 u_resolution;',
        'uniform vec2 u_mouse;',
        '',
        'vec3 mod289(vec3 x){return x - floor(x*(1.0/289.0))*289.0;}',
        'vec2 mod289(vec2 x){return x - floor(x*(1.0/289.0))*289.0;}',
        'vec3 permute(vec3 x){return mod289(((x*34.0)+1.0)*x);}',
        'float snoise(vec2 v){',
        '  const vec4 C = vec4(0.211324865405187,0.366025403784439,-0.577350269189626,0.024390243902439);',
        '  vec2 i = floor(v + dot(v, C.yy));',
        '  vec2 x0 = v - i + dot(i, C.xx);',
        '  vec2 i1 = (x0.x > x0.y) ? vec2(1.0,0.0) : vec2(0.0,1.0);',
        '  vec4 x12 = x0.xyxy + C.xxzz;',
        '  x12.xy -= i1;',
        '  i = mod289(i);',
        '  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));',
        '  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);',
        '  m = m*m; m = m*m;',
        '  vec3 x = 2.0 * fract(p * C.www) - 1.0;',
        '  vec3 h = abs(x) - 0.5;',
        '  vec3 ox = floor(x + 0.5);',
        '  vec3 a0 = x - ox;',
        '  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);',
        '  vec3 g;',
        '  g.x = a0.x * x0.x + h.x * x0.y;',
        '  g.yz = a0.yz * x12.xz + h.yz * x12.yw;',
        '  return 130.0 * dot(m, g);',
        '}',
        'float fbm(vec2 p){',
        '  float v = 0.0; float a = 0.55;',
        '  for(int i=0;i<4;i++){ v += a*snoise(p); p *= 2.05; a *= 0.5; }',
        '  return v;',
        '}',
        '',
        'void main(){',
        '  vec2 uv = gl_FragCoord.xy / u_resolution.xy;',
        '  vec2 p = uv;',
        '  p.x *= u_resolution.x / u_resolution.y;',
        '',
        '  float t = u_time * 0.05;',
        '  vec2 drift = (u_mouse - 0.5) * 0.12;',
        '',
        '  // warp coordinates for fluid motion',
        '  vec2 st = p * 0.85 + drift;',
        '  st += vec2(fbm(st + t), fbm(st - t)) * 0.35;',
        '',
        '  vec3 col = vec3(0.02, 0.02, 0.03); // H2 dark #050507',
        '',
        '  // main emerald mass, weighted to the upper-right',
        '  vec2 c1 = vec2(u_resolution.x / u_resolution.y * 0.62, 0.85) + drift;',
        '  float d1 = length(p - c1);',
        '  float n1 = fbm(st * 1.4 + t * 2.0);',
        '  float mass = smoothstep(1.15, 0.05, d1 + n1 * 0.32);',
        '',
        '  // vertical sweeping tongue of gold ember light',
        '  float tongue = smoothstep(0.55, 0.02, abs(p.x - (u_resolution.x/u_resolution.y*0.58) - n1*0.22)) * smoothstep(1.2, 0.1, abs(uv.y - 0.55));',
        '',
        '  // secondary far-right glow',
        '  vec2 c2 = vec2(u_resolution.x / u_resolution.y * 1.05, 0.5);',
        '  float d2 = length(p - c2);',
        '  float mass2 = smoothstep(0.9, 0.0, d2 + fbm(st*1.1 - t)*0.25);',
        '',
        '  vec3 deepEmerald = vec3(0.015, 0.09, 0.06);',
        '  vec3 teal = vec3(0.02, 0.38, 0.42);',
        '  vec3 hotGold = vec3(0.95, 0.68, 0.22);',
        '',
        '  col = mix(col, deepEmerald, clamp(mass*0.9 + mass2*0.7, 0.0, 1.0));',
        '  col = mix(col, teal, clamp(mass*mass*1.1 + mass2*0.55, 0.0, 1.0));',
        '  col += hotGold * tongue * mass * 0.85;',
        '',
        '  // breathing pulse',
        '  float pulse = 0.92 + 0.08 * sin(u_time * 0.4);',
        '  col *= pulse;',
        '',
        '  // vignette',
        '  float vig = smoothstep(1.6, 0.35, length(uv - vec2(0.45, 0.5)));',
        '  col *= mix(0.55, 1.0, vig);',
        '',
        '  // keep the middle dark for the centred title (dark pocket)',
        '  col *= mix(0.42, 1.0, smoothstep(0.22, 0.62, length(uv - vec2(0.5, 0.52))));',
        '',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n');

      var material = new THREE.ShaderMaterial({
        uniforms: uniforms,
        vertexShader: 'void main(){ gl_Position = vec4(position, 1.0); }',
        fragmentShader: fragmentShader
      });

      scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));

      var mouseTarget = { x: 0.5, y: 0.5 };
      window.addEventListener('pointermove', function (e) {
        mouseTarget.x = e.clientX / window.innerWidth;
        mouseTarget.y = 1.0 - e.clientY / window.innerHeight;
      });

      window.addEventListener('resize', function () {
        renderer.setSize(window.innerWidth, window.innerHeight);
        uniforms.u_resolution.value.set(window.innerWidth, window.innerHeight);
      });

      var nebulaVisible = true;
      window.H2Nebula = { setVisible: function (v) { nebulaVisible = !!v; }, failed: false };
      var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var clock = new THREE.Clock();
      (function animate() {
        requestAnimationFrame(animate);
        if (!nebulaVisible) return; // covered by the opaque film canvas: skip the shader
        uniforms.u_time.value = reduced ? 0 : clock.getElapsedTime();
        uniforms.u_mouse.value.x += (mouseTarget.x - uniforms.u_mouse.value.x) * 0.03;
        uniforms.u_mouse.value.y += (mouseTarget.y - uniforms.u_mouse.value.y) * 0.03;
        renderer.render(scene, camera);
      })();
    })();
