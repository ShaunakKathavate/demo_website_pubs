// The home page glass in 3D. One fragment shader traces the glass, beer and foam.
// The beer's surface is a set of damped waves, so it lags, overshoots and settles when the glass leans.
// If anything here fails, the drawn SVG glass stays in place.

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';

const FRAGMENT = `
precision highp float;
uniform vec2 uBase;    // where the glass stands, in pixels
uniform float uUnit;   // pixels in one world unit
uniform float uPitch;  // camera height angle
uniform vec2 uLean;    // glass lean: right, towards the viewer
uniform float uFill;   // 0 empty, 1 full
uniform vec2 uSlope;   // first slosh mode
uniform vec2 uWave;    // second slosh mode
uniform float uRing;   // ripple from the centre
uniform float uTime;
uniform float uLight;  // light position, -1 to 1

const float H = 4.08;
const float FLOOR = .3;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Pub glass outline: a straight taper that swells below the rim
float radius(float y) { return mix(.8, 1.01, clamp(y / 2.5, 0., 1.)) + .15 * smoothstep(2.35, 3.5, y); }
float foamDepth() { return .46 * smoothstep(0., .16, uFill); }
float beerTop(vec2 q) {
  float r2 = dot(q, q);
  return FLOOR + uFill * 3. + dot(uSlope, q) + uWave.x * (q.x * q.x - q.y * q.y) + uWave.y * 2. * q.x * q.y + uRing * (1. - 2. * r2 + .4 * r2 * r2);
}
float glassD(vec3 p) {
  vec2 d = vec2(length(p.xz) - radius(p.y), abs(p.y - H * .5) - H * .5) + .035;
  return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - .035;
}
float drinkD(vec3 p) {
  return max(length(p.xz) - radius(p.y) + .065, max(FLOOR - p.y, (p.y - beerTop(p.xz) - foamDepth()) * .85));
}
vec3 glassN(vec3 p) {
  vec2 e = vec2(.004, 0.);
  return normalize(vec3(glassD(p + e.xyy) - glassD(p - e.xyy), glassD(p + e.yxy) - glassD(p - e.yxy), glassD(p + e.yyx) - glassD(p - e.yyx)));
}
vec3 drinkN(vec3 p) {
  vec2 e = vec2(.006, 0.);
  return normalize(vec3(drinkD(p + e.xyy) - drinkD(p - e.xyy), drinkD(p + e.yxy) - drinkD(p - e.yxy), drinkD(p + e.yyx) - drinkD(p - e.yyx)));
}

// The room: a tall warm window, a cooler one opposite, and brass below
vec3 room(vec3 d) {
  float a = atan(d.x, d.z) - uLight * .35;
  float tall = smoothstep(-.35, -.1, d.y) * smoothstep(.75, .45, d.y);
  float warm = smoothstep(.17, .11, abs(a + .95)) * tall;
  warm *= .35 + .65 * smoothstep(.012, .022, abs(a + .95));
  float cool = smoothstep(.09, .05, abs(a - 1.25)) * tall;
  vec3 c = vec3(.012, .035, .027) * (1. + d.y);
  c += vec3(1.5, 1.22, .82) * warm + vec3(.42, .72, .6) * cool;
  return c + vec3(.42, .24, .06) * smoothstep(-.15, -.7, d.y);
}

float bubbles(vec3 p, float scale, float speed) {
  float a = atan(p.x, p.z);
  vec2 g = vec2(a * scale, p.y * 3.2);
  float col = floor(g.x);
  g.y -= uTime * speed * (.6 + .8 * hash(vec2(col, 3.)));
  vec2 id = floor(g), f = fract(g) - .5;
  float h = hash(id + scale);
  f -= vec2(h - .5, hash(id + 9.) - .5) * .6;
  float r = .035 + .05 * hash(id + 4.);
  float d = length(f * vec2(1.05, 1.));
  return step(.62, h) * (smoothstep(r, r * .7, d) * .35 + smoothstep(r * .5, 0., length(f + vec2(r * .3, -r * .3))) * .9);
}

vec3 foam(vec3 p, vec3 n, vec3 light) {
  vec2 s = n.y > .5 ? p.xz * 15. : vec2(atan(p.x, p.z) * 13., p.y * 14.);
  float grain = noise(s) * .5 + noise(s * 2.3) * .3 + noise(s * 5.) * .2;
  float lit = .52 + .48 * dot(n, light);
  return mix(vec3(.6, .43, .24), vec3(.95, .85, .66), clamp(lit * .95 + (grain - .5) * .3 + .1, 0., 1.)) * (.78 + .3 * lit);
}

vec3 beer(vec3 p, vec3 rd, vec3 light) {
  vec3 n = drinkN(p);
  vec3 dir = refract(rd, n, 1. / 1.2);
  float t = .03;
  bool head = false;
  for (int i = 0; i < 22; i++) {
    vec3 q = p + dir * t;
    float d = -max(length(q.xz) - radius(q.y) + .065, FLOOR - q.y);
    float up = beerTop(q.xz) - q.y;
    if (up < .015) { head = true; break; }
    d = min(d, up * .8);
    if (d < .008) break;
    t += d;
  }
  vec3 through = exp(-(.55 + t * .8) * vec3(.3, .88, 3.));
  vec3 q = p + dir * t;
  // Window light arrives through the back of the glass
  float back = .72 + .55 * smoothstep(1.1, -.5, q.x - uLight * .5) + .25 * smoothstep(0., 3., p.y);
  vec3 c = through * vec3(.8, .72, .55) * back;
  if (head) c += through * vec3(.3, .2, .08);
  c *= mix(.42, 1., smoothstep(.04, .6, -dot(n, rd)));
  c += vec3(.8, .45, .14) * (bubbles(p, 9., .55) * .55 + bubbles(p + dir * t * .45, 14., .4) * .3);
  // A little glow just under the foam
  c += vec3(.16, .07, .012) * smoothstep(.4, 0., beerTop(p.xz) - p.y);
  return c;
}

vec3 toGlass(vec3 p) {
  float c = cos(uLean.x), s = sin(uLean.x);
  p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  c = cos(uLean.y); s = sin(uLean.y);
  p.zy = vec2(c * p.z - s * p.y, s * p.z + c * p.y);
  return p;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uBase) / uUnit - vec2(0., 2. * cos(uPitch));
  float cp = cos(uPitch), sp = sin(uPitch), far = 12.;
  vec3 back = vec3(0., sp, cp), up = vec3(0., cp, -sp);
  vec3 eye = vec3(0., 2., 0.) + back * far;
  vec3 ray = normalize(vec3(uv.x, 0., 0.) + up * uv.y - back * far);
  vec3 ro = toGlass(eye), rd = toGlass(ray);
  vec3 light = normalize(vec3(-.75 + uLight * .5, .75, .6));
  float px = 1. / uUnit;

  float t = far - 4.2, near = 1e3;
  bool hit = false;
  for (int i = 0; i < 56; i++) {
    float d = glassD(ro + rd * t);
    near = min(near, d);
    if (d < .002) { hit = true; break; }
    t += d * .95;
    if (t > far + 4.2) break;
  }

  // Shadow on the rail, with amber light thrown through the beer
  vec4 col = vec4(0.);
  if (ray.y < 0.) {
    vec3 g = eye - ray * (eye.y / ray.y);
    float d = length((g.xz - vec2(.12 - uLight * .12, 0.)) / vec2(1.25, 1.1));
    float shade = .75 * smoothstep(1.05, .5, d);
    float glow = uFill * .5 * smoothstep(.75, 0., length(g.xz - vec2(.75 - uLight * .3, .25)));
    col = vec4(vec3(.9, .42, .08) * glow, shade);
  }

  if (hit) {
    vec3 p = ro + rd * t, n = glassN(p);
    float r = length(p.xz);
    bool mouth = p.y > H - .03 && r < radius(H) - .075;
    vec3 c = vec3(0.);
    float a = 0.;

    vec3 dir = mouth ? rd : normalize(mix(rd, refract(rd, n, 1. / 1.35), .35));
    float s = .02;
    bool wet = false;
    vec3 q = p;
    if (uFill > .004) for (int i = 0; i < 48; i++) {
      q = p + dir * s;
      float d = drinkD(q);
      if (d < .003) { wet = true; break; }
      s += d * .9;
      if (s > 4.5) break;
    }
    if (wet) {
      vec3 m = drinkN(q);
      float line = q.y - beerTop(q.xz) + (noise(vec2(atan(q.x, q.z) * 9., 2.)) - .5) * .05;
      c = mix(beer(q, dir, light), foam(q, m, light), smoothstep(-.015, .03, line));
      a = 1.;
    } else {
      // Far inside wall of the empty part
      float w = .06;
      for (int i = 0; i < 20; i++) {
        vec3 z = p + dir * w;
        float d = radius(z.y) - .065 - length(z.xz);
        if (d < .004 || z.y > H || z.y < FLOOR) break;
        w += max(d, .02);
      }
      vec3 z = p + dir * w;
      if (z.y < H && z.y > FLOOR) {
        vec3 m = normalize(vec3(-z.x, .08, -z.z));
        c = room(reflect(dir, m)) * .16 + vec3(.05, .09, .075) * pow(1. - abs(dot(dir, m)), 2.);
        a = .1 + .2 * smoothstep(.09, .0, H - z.y);
        c += vec3(.4, .5, .44) * smoothstep(.07, .02, H - z.y) * .5;
      }
      if (p.y < FLOOR + .06) {
        // Thick base: picks up beer from above and brass from below
        float k = smoothstep(0., FLOOR, p.y);
        float across = clamp(p.x / radius(p.y), -1., 1.);
        c = mix(vec3(.1, .055, .012), vec3(.24, .085, .012) * min(1., uFill * 4.) + vec3(.012, .03, .024), k * k);
        c *= .55 + .6 * smoothstep(-1., .9, across);
        c += vec3(.55, .3, .07) * smoothstep(.1, .0, abs(p.y - .1 - .04 * across)) * .3;
        c += room(refract(rd, n, .66)) * .25;
        a = .9;
      }
    }

    if (!mouth) {
      float f = .035 + .965 * pow(1. - clamp(-dot(n, rd), 0., 1.), 4.);
      vec3 shine = room(reflect(rd, n));
      float glint = pow(max(dot(reflect(rd, n), light), 0.), 220.) * 1.4;
      vec3 rim = vec3(.36, .5, .43) * f * .75;
      vec3 add = shine * (.16 + f * .8) + rim + glint;
      c = c * (1. - f * .7) + add;
      a = clamp(max(a, .07) + max(add.r, add.g) * .9, 0., 1.);
      a = max(a, f * .75);
    }
    col.rgb = pow(max(c, 0.), vec3(1. / 2.2)) * a + col.rgb * (1. - a);
    col.a = a + col.a * (1. - a);
  } else {
    // Soften the outline
    float e = clamp(1. - near / px, 0., 1.) * .5;
    col = mix(col, vec4(.42, .54, .48, .8), e);
  }
  gl_FragColor = clamp(col, 0., 1.);
}`;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const IDLE_AFTER = 4000; // Motion stops when nobody is moving anything, so it never distracts or drains a battery.

export function startPint(svg) {
  const hero = svg.closest('.hero');
  const canvas = document.createElement('canvas');
  canvas.className = 'pint-3d';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) console.warn('3D glass is off:', gl.getProgramInfoLog(program), gl.getShaderInfoLog(gl.getAttachedShaders(program)[1]));
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.bindAttribLocation(program, 0, 'p');
  const place = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(place);
  gl.vertexAttribPointer(place, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['Base', 'Unit', 'Pitch', 'Lean', 'Fill', 'Slope', 'Wave', 'Ring', 'Time', 'Light'].map((n) => [n, gl.getUniformLocation(program, `u${n}`)]));

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const spring = (x = 0) => ({ x, v: 0 });
  const step = (s, target, freq, damping, dt) => { s.v += (freq * freq * (target - s.x) - 2 * damping * freq * s.v) * dt; s.x += s.v * dt; };
  const lean = [spring(), spring()];
  const slope = [spring(), spring()];
  const wave = [spring(), spring()];
  const ring = spring();
  const light = spring();
  const fill = spring();
  const pitch = spring(0.08);

  let level = clamp(Number(svg.dataset.level) || 0, 0, 1);
  let aim = [0, 0];
  let quality = 1;
  let visible = true;
  let frame = 0;
  let last = 0;
  let lastInput = performance.now();
  let clock = 0;
  let slow = 0;
  let timed = 0;
  let dead = false;

  const cameraGoal = () => 0.08 + 0.34 * clamp(scrollY / Math.max(1, hero.offsetHeight), 0, 1);

  function resize() {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const glass = canvas.parentElement.getBoundingClientRect();
    // Drawn larger than shown, which smooths the edges.
    const dpr = clamp((devicePixelRatio || 1) * 1.6, 1.6, 2) * quality;
    const w = Math.round(box.width * dpr);
    const h = Math.round(box.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const unit = glass.width / 2.6;
    gl.uniform1f(u.Unit, unit * dpr);
    // Lifted a little, so the front of the base rests on the brass rail.
    gl.uniform2f(u.Base, (glass.left - box.left + glass.width / 2) * dpr, (box.bottom - glass.bottom + glass.height * (13 / 420)) * dpr);
  }

  function simulate(dt) {
    step(lean[0], aim[0] * 0.06, 5.5, 0.62, dt);
    step(lean[1], aim[1] * 0.04, 5.5, 0.62, dt);
    step(light, aim[0], 3.5, 1, dt);
    step(pitch, cameraGoal(), 6, 1, dt);
    const before = fill.v;
    step(fill, level, 2.6, 1, dt);
    // Level beer follows gravity, not the glass. That difference is the slosh.
    for (const i of [0, 1]) {
      step(slope[i], Math.tan(lean[i].x), 7.5, 0.055, dt);
      slope[i].x = clamp(slope[i].x, -0.3, 0.3);
    }
    step(wave[0], (slope[0].x ** 2 - slope[1].x ** 2) * 0.5, 11, 0.07, dt);
    step(wave[1], slope[0].x * slope[1].x + (fill.v - before) * 0.2, 11, 0.07, dt);
    step(ring, 0, 13, 0.08, dt);
    ring.v += Math.abs(fill.v) * Math.sin(clock * 9) * 1.6 * dt;
    ring.x = clamp(ring.x, -0.08, 0.08);
    clock += dt;
  }

  function draw() {
    gl.uniform1f(u.Pitch, pitch.x);
    gl.uniform2f(u.Lean, lean[0].x, lean[1].x);
    gl.uniform1f(u.Fill, clamp(fill.x, 0, 1));
    gl.uniform2f(u.Slope, slope[0].x, slope[1].x);
    gl.uniform2f(u.Wave, wave[0].x, wave[1].x);
    gl.uniform1f(u.Ring, ring.x);
    gl.uniform1f(u.Time, clock);
    gl.uniform1f(u.Light, light.x);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    hero.style.setProperty('--light', light.x.toFixed(3));
  }

  function still() {
    fill.x = level;
    pitch.x = 0.08;
    for (const s of [...lean, ...slope, ...wave, ring, light, fill, pitch]) s.v = 0;
    for (const s of [...lean, ...slope, ...wave, ring, light]) s.x = 0;
    draw();
  }

  function tick(now) {
    frame = 0;
    if (dead || !visible || document.hidden) return;
    if (last) {
      const gap = now - last;
      // Drop the resolution on slower devices.
      if (gap < 250) { timed++; if (gap > 26) slow++; }
      if (timed >= 40) {
        if (slow > 24 && quality > 0.4) { quality -= 0.2; resize(); }
        timed = slow = 0;
      }
      let dt = Math.min(gap / 1000, 0.05);
      for (; dt > 0; dt -= 1 / 120) simulate(Math.min(dt, 1 / 120));
    }
    last = now;
    draw();
    const settled = Math.abs(fill.x - level) < 0.002 && Math.abs(pitch.x - cameraGoal()) < 0.002;
    if (now - lastInput < IDLE_AFTER || !settled) frame = requestAnimationFrame(tick);
    else last = 0;
  }

  function wake(touched = true) {
    if (dead) return;
    if (calm.matches) { still(); return; }
    if (touched) lastInput = performance.now();
    if (!frame && visible && !document.hidden) { last = 0; frame = requestAnimationFrame(tick); }
  }

  const stage = document.createElement('div');
  stage.className = 'pint-stage';
  svg.replaceWith(stage);
  stage.append(svg, canvas);
  resize();
  if (calm.matches) still(); else draw();
  stage.classList.add('ready');

  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const box = hero.getBoundingClientRect();
    const from = aim;
    aim = [clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1), clamp(((e.clientY - box.top) / box.height) * 2 - 1, -1, 1)];
    // Moving the glass leaves the beer behind for a moment.
    if (!calm.matches) for (const i of [0, 1]) slope[i].v -= (aim[i] - from[i]) * 0.9;
    wake();
  });
  hero.addEventListener('pointerleave', () => { aim = [0, 0]; wake(); });
  // A tap knocks the glass.
  hero.addEventListener('pointerdown', (e) => {
    if (calm.matches) return;
    const box = stage.getBoundingClientRect();
    const side = clamp((e.clientX - box.left - box.width / 2) / box.width, -1, 1);
    slope[0].v -= side * 1.6;
    ring.v += 0.45;
    wake();
  });
  let lastY = scrollY;
  addEventListener('scroll', () => {
    if (calm.matches) return;
    ring.v += clamp((scrollY - lastY) * 0.004, -0.25, 0.25);
    slope[1].v += clamp((scrollY - lastY) * 0.006, -0.35, 0.35);
    lastY = scrollY;
    wake();
  }, { passive: true });
  document.addEventListener('visibilitychange', () => wake());
  calm.addEventListener('change', () => wake());
  new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(canvas);
  canvas.addEventListener('webglcontextlost', () => { dead = true; stage.classList.remove('ready'); });

  return {
    pour: () => wake(),
    setLevel(next) { level = clamp(next, 0, 1); wake(false); },
  };
}
