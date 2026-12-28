// The home page pitcher in 3D. One fragment shader traces the glass, handle, beer, foam and reflection.
// The beer's surface is a set of damped waves, so it lags, overshoots and settles when the pitcher leans.
// If anything here fails, the drawn SVG pitcher stays in place.

const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';

const FRAGMENT = `
precision highp float;
uniform vec2 uPour;    // the falling beer: its lower and upper end
uniform vec2 uBase;    // where the pitcher stands, in pixels
uniform float uUnit;   // pixels in one world unit
uniform float uPitch;  // camera height angle
uniform vec2 uLean;    // glass lean: right, towards the viewer
uniform float uFill;   // 0 empty, 1 full
uniform vec2 uSlope;   // first slosh mode
uniform vec2 uWave;    // second slosh mode
uniform float uRing;   // ripple from the centre
uniform float uTime;
uniform float uLight;  // light position, -1 to 1

const float H = 3.6;
const float FLOOR = .34;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// Pitcher outline: a gentle belly, a flared rim, and a spout on the left
float round_(float y) { float b = (y - 1.) / .9; return mix(1., 1.14, clamp(y / H, 0., 1.)) + .09 * exp(-b * b) + .05 * smoothstep(3.1, 3.6, y); }
float radius(vec3 p) {
  float side = max(-p.x / max(length(p.xz), .001), 0.);
  side *= side; side *= side;
  return round_(p.y) + .34 * side * side * smoothstep(2.5, 3.65, p.y);
}
float foamDepth() { return .46 * smoothstep(0., .16, uFill); }
float beerTop(vec2 q) {
  float r2 = dot(q, q);
  return FLOOR + uFill * 3. + dot(uSlope, q) + uWave.x * (q.x * q.x - q.y * q.y) + uWave.y * 2. * q.x * q.y + uRing * (1. - 1.6 * r2 + .3 * r2 * r2);
}
float bodyD(vec3 p) {
  vec2 d = vec2(length(p.xz) - radius(p), abs(p.y - H * .5) - H * .5) + .04;
  return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - .04;
}
float handleD(vec3 p) {
  vec2 q = abs(p.xy - vec2(1.36, 1.86)) - vec2(.56, .98) + .42;
  float loop = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .42;
  return max(length(vec2(loop, p.z * .72)) - .115, .95 - p.x);
}
float glassD(vec3 p) { return min(bodyD(p), handleD(p)); }
float drinkD(vec3 p) {
  return max(length(p.xz) - radius(p) + .065, max(FLOOR - p.y, (p.y - beerTop(p.xz) - foamDepth()) * .85));
}
// Four samples each, in a tetrahedron. Fewer samples keep the shader quick to compile.
vec3 glassN(vec3 p) {
  const vec2 e = vec2(1., -1.) * .003;
  return normalize(e.xyy * glassD(p + e.xyy) + e.yyx * glassD(p + e.yyx) + e.yxy * glassD(p + e.yxy) + e.xxx * glassD(p + e.xxx));
}
vec3 drinkN(vec3 p) {
  const vec2 e = vec2(1., -1.) * .004;
  return normalize(e.xyy * drinkD(p + e.xyy) + e.yyx * drinkD(p + e.yyx) + e.yxy * drinkD(p + e.yxy) + e.xxx * drinkD(p + e.xxx));
}
// Distances along a ray to an upright cylinder: near and far. Near is above far when it misses.
vec2 tube(vec3 o, vec3 d, float r) {
  float a = max(dot(d.xz, d.xz), 1e-5), b = dot(o.xz, d.xz), k = b * b - a * (dot(o.xz, o.xz) - r * r);
  return k < 0. ? vec2(1e3, -1e3) : (-b + vec2(-1., 1.) * sqrt(k)) / a;
}

// The room: a tall warm window, a cooler one opposite, and brass below
vec3 room(vec3 d) {
  float a = atan(d.x, d.z) - uLight * .35;
  float tall = smoothstep(-.35, -.1, d.y) * smoothstep(.75, .45, d.y);
  float warm = smoothstep(.17, .11, abs(a + .95)) * tall;
  warm *= .35 + .65 * smoothstep(.012, .022, abs(a + .95));
  float cool = smoothstep(.09, .05, abs(a - 1.25)) * tall;
  vec3 c = vec3(.034, .021, .014) * (1. + d.y);
  c += vec3(1.5, 1.22, .82) * warm + vec3(.72, .6, .46) * cool;
  return c + vec3(.42, .24, .06) * smoothstep(-.15, -.7, d.y);
}

vec3 foam(vec3 p, vec3 n, vec3 light) {
  vec2 s = n.y > .5 ? p.xz * 15. : vec2(atan(p.x, p.z) * 13., p.y * 14.);
  s += vec2(sin(uTime * .3) * .5, uTime * (n.y > .5 ? .2 : -.35)); // the head keeps working
  float grain = noise(s) * .55 + noise(s * 3.1) * .45;
  float lit = .52 + .48 * dot(n, light);
  return mix(vec3(.6, .43, .24), vec3(.95, .85, .66), clamp(lit * .95 + (grain - .5) * .3 + .1, 0., 1.)) * (.78 + .3 * lit);
}

vec3 beer(vec3 p, vec3 n, vec3 rd, vec3 light) {
  vec3 dir = refract(rd, n, 1. / 1.2);
  // Leaves through the back wall, the floor or the surface, whichever comes first
  float t = max(tube(p, dir, round_(p.y) - .065).y, .02);
  if (dir.y < 0.) t = min(t, (FLOOR - p.y) / dir.y);
  float climb = dir.y - dot(uSlope, dir.xz);
  float up = climb > 0. ? max(beerTop(p.xz) - p.y, 0.) / climb : 1e3;
  bool head = up < t;
  t = max(min(t, up), .02);
  vec3 through = exp(-(.55 + t * .8) * vec3(.3, .88, 3.));
  vec3 q = p + dir * t;
  // Window light arrives through the back of the glass
  float back = .72 + .55 * smoothstep(1.1, -.5, q.x - uLight * .5) + .25 * smoothstep(0., 3., p.y);
  vec3 c = through * vec3(.92, .8, .55) * back;
  if (head) c += through * vec3(.3, .2, .08);
  c *= mix(.42, 1., smoothstep(.04, .6, -dot(n, rd)));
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

  float t = far - 4.4, near = 1e3;
  bool hit = false;
  for (int i = 0; i < 56; i++) {
    float d = glassD(ro + rd * t);
    near = min(near, d);
    if (d < .002) { hit = true; break; }
    t += d * .85;
    if (t > far + 4.4) break;
  }

  // Shadow on the rail, with amber light thrown through the beer
  vec4 col = vec4(0.);
  if (ray.y < 0.) {
    vec3 g = eye - ray * (eye.y / ray.y);
    float d = length((g.xz - vec2(.18 - uLight * .14, .05)) / vec2(1.55, 1.4));
    float shade = .72 * smoothstep(1.05, .55, d);
    float glow = uFill * .9 * smoothstep(1.1, 0., length((g.xz - vec2(.95 - uLight * .4, .45)) * vec2(.8, 1.2)));
    // The polished table mirrors the pitcher faintly
    vec3 mo = toGlass(g + vec3(0., .01, 0.)), md = toGlass(vec3(ray.x, -ray.y, ray.z));
    vec2 span = tube(mo, md, 1.08);
    float s = max(span.x, 0.);
    float seen = step(span.x, span.y) * step(0., span.y);
    // It fades with height and stops before the front edge of the table
    seen *= smoothstep(2., .85, g.z) * smoothstep(1.25, .7, abs(g.x)) * exp(-s * .22);
    float y = mo.y + md.y * s;
    vec3 image = mix(vec3(.62, .3, .08), vec3(.95, .85, .7), smoothstep(-.03, .03, y - beerTop(vec2(0.)))) * step(y, beerTop(vec2(0.)) + foamDepth()) * step(FLOOR, y) * step(.01, uFill) + vec3(.09, .065, .045);
    col = vec4(vec3(1., .5, .12) * glow * .5 + image * seen * .42, max(shade * smoothstep(2.1, 1.5, g.z), seen * .4));
  }

  // Beer falling in from above, seen where the ray passes closest to it
  vec2 off = ro.xz - vec2(-.12, .1);
  float ts = -dot(off, rd.xz) / dot(rd.xz, rd.xz);
  float ys = ro.y + rd.y * ts;
  float wide = .085 - .012 * ys + .012 * sin(ys * 9. + uTime * 16.);
  float gap = length(off + rd.xz * ts);
  float pour = smoothstep(wide, wide - px * 1.5, gap) * step(uPour.x, ys) * step(ys, uPour.y) * smoothstep(4.2, 3.5, ys);
  vec3 flow = mix(vec3(.5, .19, .025), vec3(.86, .46, .12), pow(clamp(1. - gap / wide, 0., 1.), .6)) + vec3(.3, .24, .14) * smoothstep(.03, 0., abs(gap - wide * .45));

  vec3 hp = ro + rd * t;
  vec3 n = hit ? glassN(hp) : up;
  // Worked out once and shared by the handle, base and body. Each extra call makes the shader slower to start.
  vec3 shine = room(reflect(rd, n)), bent = room(refract(rd, n, .66));
  if (hit && handleD(hp) < bodyD(hp)) {
    // Solid glass handle
    float f = .04 + .96 * pow(1. - clamp(-dot(n, rd), 0., 1.), 3.);
    float glint = pow(max(dot(reflect(rd, n), light), 0.), 90.) * 1.2;
    vec3 c = bent * .55 + shine * (.2 + f) + vec3(.62, .48, .34) * f + glint;
    c += vec3(.5, .22, .04) * .3 * uFill * smoothstep(1.7, 1.1, hp.x);
    float a = clamp(.2 + f * .7 + max(c.r, c.g) * .6, 0., 1.);
    col.rgb = pow(max(c, 0.), vec3(1. / 2.2)) * a + col.rgb * (1. - a);
    col.a = a + col.a * (1. - a);
  } else if (hit) {
    vec3 p = hp;
    float r = length(p.xz);
    bool mouth = p.y > H - .03 && r < radius(p) - .075;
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
      float line = q.y - beerTop(q.xz) + (sin(q.x * 17. + q.z * 5.) + sin(q.x * 29. - q.z * 13.)) * .009;
      c = mix(beer(q, m, dir, light), foam(q, m, light), smoothstep(-.015, .03, line));
      a = 1.;
    } else {
      // Far inside wall of the empty part
      float w = tube(p, dir, round_(p.y) - .065).y;
      vec3 guess = p + dir * w;
      w = max(tube(p, dir, radius(guess) - .065).y, .02);
      vec3 z = p + dir * w;
      if (z.y < H && z.y > FLOOR) {
        vec3 m = normalize(vec3(-z.x, .08, -z.z));
        c = vec3(.012, .009, .006) + vec3(.1, .075, .05) * pow(1. - abs(dot(dir, m)), 2.);
        a = .1 + .2 * smoothstep(.09, .0, H - z.y);
        c += vec3(.55, .46, .36) * smoothstep(.07, .02, H - z.y) * .5;
      }
      if (p.y < FLOOR + .06) {
        // Thick base: picks up beer from above and brass from below
        float k = smoothstep(0., FLOOR, p.y);
        float across = clamp(p.x / radius(p), -1., 1.);
        c = mix(vec3(.1, .055, .012), vec3(.24, .085, .012) * min(1., uFill * 4.) + vec3(.03, .02, .014), k * k);
        c *= .55 + .6 * smoothstep(-1., .9, across);
        c += vec3(.55, .3, .07) * smoothstep(.1, .0, abs(p.y - .1 - .04 * across)) * .3;
        c += bent * .25;
        a = .9;
      }
    }

    c = mix(c, flow, wet ? 0. : pour);
    if (!wet) a = max(a, pour);
    if (!mouth) {
      float f = .035 + .965 * pow(1. - clamp(-dot(n, rd), 0., 1.), 4.);
      float glint = pow(max(dot(reflect(rd, n), light), 0.), 220.) * 1.4;
      vec3 rim = vec3(.55, .43, .31) * f * .75;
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
    col = mix(col, vec4(.6, .5, .4, .8), e);
    col = mix(col, vec4(pow(flow, vec3(1. / 2.2)), 1.), pour);
  }
  gl_FragColor = clamp(col, 0., 1.);
}`;

const HALF = 0.5;
const FLOOR_Y = 0.34;
const CAMERA = 0.21; // Matches the angle the table picture was drawn from
// Bubbles and splashes are points in the same space as the pitcher, drawn over it.
const DOT_VERTEX = `
attribute vec4 a;     // position in the pitcher, and radius
attribute vec2 b;     // brightness, and 1 for a splash of beer
uniform vec2 uBase, uLean, uSize;
uniform float uUnit, uPitch;
varying vec2 vLook;
void main() {
  vec3 p = a.xyz;
  float c = cos(uLean.y), s = sin(uLean.y);
  p.zy = vec2(c * p.z + s * p.y, c * p.y - s * p.z);
  c = cos(uLean.x); s = sin(uLean.x);
  p.xy = vec2(c * p.x + s * p.y, c * p.y - s * p.x);
  float cp = cos(uPitch), sp = sin(uPitch);
  p.y -= 2.;
  float near = 12. / (12. - p.y * sp - p.z * cp);
  vec2 at = vec2(p.x, p.y * cp - p.z * sp) * near + vec2(0., 2. * cp);
  gl_Position = vec4((uBase + at * uUnit) / uSize * 2. - 1., 0., 1.);
  gl_PointSize = max(a.w * 2. * uUnit * near, 2.);
  vLook = b;
}`;
const DOT_FRAGMENT = `
precision mediump float;
varying vec2 vLook;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float d = length(q), edge = smoothstep(1., .8, d);
  float ring = edge * smoothstep(.35, .95, d);
  float glint = smoothstep(.42, .1, length(q - vec2(-.32, -.36)));
  vec3 bubble = vec3(1., .82, .5) * (ring * .75 + edge * .16) + vec3(1., .97, .88) * glint;
  vec3 drop = vec3(.98, .62, .2) * edge + vec3(.5) * glint;
  gl_FragColor = vec4(mix(bubble, drop, vLook.y), mix(ring * .3 + glint * .6, edge, vLook.y)) * vLook.x;
}`;
const MOST = 700;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const IDLE_AFTER = 4000; // When nobody is moving anything, the bubbles carry on at half the frame rate to save power.

/** Builds the pitcher, empty. Resolves to a function that pours the beer (or, if late, shows it poured), or to nothing if 3D is not available. */
export async function startPitcher(svg) {
  const hero = svg.closest('.hero');
  const canvas = document.createElement('canvas');
  canvas.className = 'pitcher-3d';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  // Let the graphics driver work in the background where it can, so the page stays responsive.
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  while (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) await new Promise((r) => { setTimeout(r, 30); });
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    if (!gl.isContextLost()) console.warn('3D pitcher is off:', gl.getProgramInfoLog(program), gl.getShaderInfoLog(gl.getAttachedShaders(program)[1]));
    return;
  }
  const dots = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, DOT_VERTEX], [gl.FRAGMENT_SHADER, DOT_FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(dots, shader);
  }
  gl.linkProgram(dots);
  if (!gl.getProgramParameter(dots, gl.LINK_STATUS)) return;
  const screen = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, screen);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const place = gl.getAttribLocation(program, 'p');
  const points = new Float32Array(MOST * 6);
  const pointBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, points.byteLength, gl.DYNAMIC_DRAW);
  const dotA = gl.getAttribLocation(dots, 'a');
  const dotB = gl.getAttribLocation(dots, 'b');
  const du = Object.fromEntries(['Base', 'Size', 'Unit', 'Pitch', 'Lean'].map((n) => [n, gl.getUniformLocation(dots, `u${n}`)]));
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const u = Object.fromEntries(['Base', 'Unit', 'Pitch', 'Lean', 'Fill', 'Slope', 'Wave', 'Ring', 'Time', 'Light', 'Pour'].map((n) => [n, gl.getUniformLocation(program, `u${n}`)]));

  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const spring = (x = 0) => ({ x, v: 0 });
  const step = (s, target, freq, damping, dt) => { s.v += (freq * freq * (target - s.x) - 2 * damping * freq * s.v) * dt; s.x += s.v * dt; };
  const lean = [spring(), spring()];
  const slope = [spring(), spring()];
  const wave = [spring(), spring()];
  const ring = spring();
  const light = spring();
  const pitch = spring(CAMERA);
  const pour = { time: 0, low: 9, high: 9, fill: 0 };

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
  let pouring = false;
  let view = { unit: 1, x: 0, y: 0 };

  // Streams rise from tiny flaws in the base of the glass, as they do in a real pitcher.
  const bubbles = [];
  const wall = (y) => 1 + 0.14 * clamp(y / 3.6, 0, 1) + 0.09 * Math.exp(-(((y - 1) / 0.9) ** 2)) - 0.065;
  const surface = (x, z) => FLOOR_Y + pour.fill * 3 + slope[0].x * x + slope[1].x * z;
  const streams = Array.from({ length: 22 }, (_, i) => {
    const angle = i * 2.4;
    const r = 0.88 * Math.sqrt((i + 0.5) / 22);
    return { x: Math.cos(angle) * r, z: Math.sin(angle) * r, gap: 0.07 + Math.random() * 0.13, next: Math.random() * 0.2, size: 0.013 + Math.random() * 0.012 };
  });
  const add = (b) => { if (bubbles.length < MOST) bubbles.push({ vx: 0, vy: 0, vz: 0, age: 0, drop: 0, phase: Math.random() * 6.3, ...b }); };

  function fizz(dt) {
    if (pour.fill > 0.02) {
      for (const s of streams) {
        s.next -= dt;
        while (s.next <= 0) { s.next += s.gap * (0.8 + Math.random() * 0.4); add({ x: s.x, y: FLOOR_Y + 0.02, z: s.z, size: s.size }); }
      }
      // Loose bubbles let go of the walls anywhere in the beer
      if (Math.random() < dt * 45) {
        const y = FLOOR_Y + Math.random() * pour.fill * 2.6;
        const angle = Math.random() * 6.3;
        const r = wall(y) * (0.6 + Math.random() * 0.36);
        add({ x: Math.cos(angle) * r, y, z: Math.sin(angle) * r, size: 0.01 + Math.random() * 0.028 });
      }
      // The falling beer drags air down and throws drops up
      if (pour.high > pour.low && pour.time > 0.8) {
        const top = surface(-0.12, 0.1);
        for (let n = dt * 190; Math.random() < n; n--) add({ x: -0.12 + (Math.random() - 0.5) * 0.3, y: top - 0.05, z: 0.1 + (Math.random() - 0.5) * 0.3, vx: (Math.random() - 0.5) * 2, vy: -1.5 - Math.random() * 2.2, vz: (Math.random() - 0.5) * 2, size: 0.012 + Math.random() * 0.03 });
        if (Math.random() < dt * 42) add({ x: -0.12, y: top + foam() + 0.02, z: 0.1, vx: (Math.random() - 0.5) * 1.5, vy: 1.6 + Math.random() * 1.9, vz: (Math.random() - 0.5) * 1.5, size: 0.014 + Math.random() * 0.022, drop: 1 });
      }
    }
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.age += dt;
      if (b.drop) b.vy -= 9 * dt;
      else {
        // Bubbles speed up and swell as they rise, and the slosh carries them sideways
        const calmDown = Math.min(1, dt * 4);
        b.vy += (0.55 + b.size * 14 + (b.y - FLOOR_Y) * 0.16 - b.vy) * calmDown;
        b.vx += (Math.sin(b.phase + b.age * 7) * 0.09 - slope[0].v * 0.12 - b.vx) * calmDown;
        b.vz += (Math.cos(b.phase + b.age * 6) * 0.09 - slope[1].v * 0.12 - b.vz) * calmDown;
        b.size += b.size * 0.16 * dt;
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (!b.drop) b.y = Math.max(b.y, FLOOR_Y + 0.02);
      const r = Math.hypot(b.x, b.z);
      const most = wall(b.y) - 0.03;
      if (r > most) { b.x *= most / r; b.z *= most / r; }
      const top = surface(b.x, b.z);
      if (b.drop ? b.vy < 0 && b.y < top + foam() : b.y > top) { bubbles[i] = bubbles.at(-1); bubbles.pop(); }
    }
  }
  const foam = () => { const k = clamp(pour.fill / 0.16, 0, 1); return 0.46 * k * k * (3 - 2 * k); };

  const cameraGoal = () => CAMERA + 0.16 * clamp(scrollY / Math.max(1, hero.offsetHeight), 0, 1);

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
    const unit = glass.width / 3.4;
    // The body stands left of centre, which leaves room for the handle.
    // offsetLeft and offsetTop ignore the slide-in. Screen positions would not, and the pitcher would be drawn outside the canvas.
    const below = canvas.offsetTop + box.height - glass.height;
    view = { unit: unit * dpr, x: (glass.width * 0.426 - canvas.offsetLeft) * dpr, y: (below + glass.height * 0.03) * dpr };
  }

  function simulate(dt) {
    step(lean[0], aim[0] * 0.06 + Math.sin(clock * 0.9) * 0.006, 5.5, 0.62, dt);
    step(lean[1], aim[1] * 0.04, 5.5, 0.62, dt);
    step(light, aim[0], 3.5, 1, dt);
    step(pitch, cameraGoal(), 6, 1, dt);
    // The pour starts once the pitcher has slid into place: beer falls, the pitcher fills to half, then the stream runs out
    const before = pour.fill;
    if (pouring) pour.time += dt;
    const fallen = Math.max(0, pour.time - 0.25);
    pour.low = Math.max(FLOOR_Y + pour.fill * 3, 4.8 - 14 * fallen * fallen);
    const part = clamp((pour.time - 0.75) / 2.3, 0, 1);
    pour.fill = HALF * part * part * (3 - 2 * part) * (1 - 0.12 * Math.sin(part * Math.PI));
    const ended = Math.max(0, pour.time - 2.65);
    pour.high = pour.time > 3.3 ? -1 : 4.8 - 12 * ended * ended;
    const rising = (pour.fill - before) / dt;
    // Level beer follows gravity, not the glass. That difference is the slosh.
    for (const i of [0, 1]) {
      step(slope[i], Math.tan(lean[i].x), 7.5, 0.055, dt);
      slope[i].x = clamp(slope[i].x, -0.3, 0.3);
    }
    step(wave[0], (slope[0].x ** 2 - slope[1].x ** 2) * 0.5, 11, 0.07, dt);
    step(wave[1], slope[0].x * slope[1].x, 11, 0.07, dt);
    step(ring, 0, 13, 0.08, dt);
    ring.v += rising * Math.sin(clock * 11) * 5 * dt;
    ring.x = clamp(ring.x, -0.08, 0.08);
    clock += dt;
  }

  function drawBubbles() {
    let n = 0;
    const tilt = Math.tan(pitch.x);
    for (const b of bubbles) {
      let shown = Math.min(1, b.age * 6);
      if (!b.drop) {
        // Where we look through the front wall to see this bubble. Foam there hides it.
        const front = Math.sqrt(Math.max(0, wall(b.y) ** 2 - b.x * b.x));
        const deep = front - b.z;
        shown *= clamp((surface(b.x, front) - (b.y + deep * tilt)) / 0.07, 0, 1) * Math.max(0.3, 1 - deep * 0.34);
      }
      if (shown > 0.01) points.set([b.x, b.y, b.z, b.size, shown, b.drop], 6 * n++);
    }
    if (!n) return;
    gl.useProgram(dots);
    gl.enable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, points.subarray(0, n * 6));
    gl.enableVertexAttribArray(dotA);
    gl.enableVertexAttribArray(dotB);
    gl.vertexAttribPointer(dotA, 4, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(dotB, 2, gl.FLOAT, false, 24, 16);
    gl.uniform2f(du.Base, view.x, view.y);
    gl.uniform2f(du.Size, canvas.width, canvas.height);
    gl.uniform1f(du.Unit, view.unit);
    gl.uniform1f(du.Pitch, pitch.x);
    gl.uniform2f(du.Lean, lean[0].x, lean[1].x);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(dotA);
    gl.disableVertexAttribArray(dotB);
  }

  function draw() {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, screen);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1f(u.Unit, view.unit);
    gl.uniform2f(u.Base, view.x, view.y);
    gl.uniform1f(u.Pitch, pitch.x);
    gl.uniform2f(u.Lean, lean[0].x, lean[1].x);
    gl.uniform1f(u.Fill, pour.fill);
    gl.uniform2f(u.Pour, pour.low, pour.high);
    gl.uniform2f(u.Slope, slope[0].x, slope[1].x);
    gl.uniform2f(u.Wave, wave[0].x, wave[1].x);
    gl.uniform1f(u.Ring, ring.x);
    gl.uniform1f(u.Time, clock);
    gl.uniform1f(u.Light, light.x);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawBubbles();
    hero.style.setProperty('--light', light.x.toFixed(3));
  }

  function still() {
    Object.assign(pour, { time: 9, low: 9, high: -1, fill: HALF });
    pitch.x = CAMERA;
    for (const s of [...lean, ...slope, ...wave, ring, light, pitch]) s.v = 0;
    if (!bubbles.length) for (let i = 0; i < 180; i++) fizz(1 / 60);
    for (const s of [...lean, ...slope, ...wave, ring, light]) s.x = 0;
    draw();
  }

  function tick(now) {
    frame = 0;
    if (dead || !visible || document.hidden) return;
    const idle = now - lastInput > IDLE_AFTER && pour.time > 5;
    if (last && idle && now - last < 30) { frame = requestAnimationFrame(tick); return; }
    if (last) {
      const gap = now - last;
      // Drop the resolution on slower devices.
      if (gap < 250 && !idle) { timed++; if (gap > 26) slow++; }
      if (timed >= 40) {
        if (slow > 24 && quality > 0.4) { quality -= 0.2; resize(); }
        timed = slow = 0;
      }
      const dt = Math.min(gap / 1000, 0.05);
      for (let left = dt; left > 0; left -= 1 / 120) simulate(Math.min(left, 1 / 120));
      fizz(dt);
    }
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function wake() {
    if (dead) return;
    if (calm.matches) { still(); return; }
    lastInput = performance.now();
    if (!frame && visible && !document.hidden) { last = 0; frame = requestAnimationFrame(tick); }
  }

  // The drawing must stay where it is: moving it would restart its animations.
  const stage = svg.parentElement;
  stage.append(canvas);
  resize();
  if (calm.matches) still(); else draw();

  hero.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const box = hero.getBoundingClientRect();
    const from = aim;
    aim = [clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1), clamp(((e.clientY - box.top) / box.height) * 2 - 1, -1, 1)];
    // Moving the pitcher leaves the beer behind for a moment.
    if (!calm.matches) for (const i of [0, 1]) slope[i].v -= (aim[i] - from[i]) * 0.9;
    wake();
  });
  hero.addEventListener('pointerleave', () => { aim = [0, 0]; wake(); });
  // A tap knocks the pitcher.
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
  new ResizeObserver(() => { if (!dead) { resize(); draw(); } }).observe(canvas);
  // Watch the stage, not the canvas: the canvas slides in from off screen, which would pause it before it arrives.
  new IntersectionObserver((entries) => { visible = entries.at(-1).isIntersecting; if (visible) wake(); }).observe(stage);
  canvas.addEventListener('webglcontextlost', () => { dead = true; stage.classList.remove('ready'); });
  return (late) => {
    pouring = true;
    if (!dead) stage.classList.add('ready');
    if (late) {
      Object.assign(pour, { time: 9, low: 9, high: -1, fill: HALF });
      for (let i = 0; i < 180; i++) fizz(1 / 60);
    } else if (!calm.matches) {
      // It slides in along the table, leaning back, and rocks as it stops.
      stage.classList.add('arriving');
      pour.time = -0.75;
      lean[0].x = 0.13;
    }
    wake();
  };
}
