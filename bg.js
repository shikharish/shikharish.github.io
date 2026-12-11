// The home page's living background for the project pages: grain that morphs at an even pace, with a slow
// brighter drift through it, and small dots wandering in the margins, each drawn out of noise now and then.
// Same maths as js/gl.js (grain, print screen, dots), without the picture and the words.
// 30 frames a second at most; one still frame with reduced motion; the static CSS grain stays if WebGL2 is missing.
const MAX_SP = 24;
const FS = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform float uPx, uTime, uSigma, uFloor, uNoiseRate; uniform vec3 uBg, uInk;
uniform int uNS; uniform vec4 uSp[${MAX_SP}]; uniform float uSpT[${MAX_SP}];
out vec4 o;
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(uvec3 p){ return float(pcg((p.x * 1973u) ^ (p.y * 9277u) ^ pcg(p.z + 26699u))) * (1.0 / 4294967295.0); }
float gauss(uvec2 g, uint k){ return (rnd(uvec3(g, k * 2u)) + rnd(uvec3(g, k * 2u + 1u)) - 1.0) * 2.449; }
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  uvec2 u = uvec2(ivec2(i) + 65536);
  float a = rnd(uvec3(u, 7u)), b = rnd(uvec3(u + uvec2(1, 0), 7u)), c = rnd(uvec3(u + uvec2(0, 1), 7u)), d = rnd(uvec3(u + uvec2(1, 1), 7u));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float abar1(float t){ float c = cos((t + 0.008) / 1.008 * 1.5707963); return max(c * c, 1e-4); }
void main(){
  vec2 css = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx;
  float br = smoothstep(0.62, 0.95, vnoise(css * 0.004 + vec2(uTime * 0.04, -uTime * 0.025)));
  float sig = 0.0, nz = uFloor * (0.8 + 0.4 * br);
  for (int i = 0; i < ${MAX_SP}; i++) {
    if (i >= uNS) break; vec4 sp = uSp[i]; float d = length(css - sp.xy);
    if (d > sp.z * 3.0 + 40.0) continue;
    float ab = abar1(uSpT[i]); float bl = min(7.0, 3.0 * sqrt((1.0 - ab) / ab));
    float disc = 1.0 - smoothstep(sp.z - 0.6 - bl * 0.5, sp.z + 0.6 + bl, d);
    sig = max(sig, sqrt(ab) * sp.w * disc);
    float rr = sp.z + bl * 0.5 + 1.5; nz = max(nz, sqrt(1.0 - ab) * sp.w * exp(-d * d / (rr * rr * 2.0)));
  }
  uvec2 g = uvec2(gl_FragCoord.xy);
  float ft = uTime * uNoiseRate; float k = floor(ft); float f = ft - k;
  float nrm = inversesqrt((1.0 - f) * (1.0 - f) + f * f);
  uint ki = uint(k);
  float e = mix(gauss(g, ki), gauss(g, ki + 1u), f) * nrm;
  float d = clamp(sig + uSigma * nz * e, 0.0, 1.0);
  float scr = clamp(0.5 + (mix(rnd(uvec3(g, ki * 7u + 911u)), rnd(uvec3(g, (ki + 1u) * 7u + 911u)), f) - 0.5) * nrm, 0.0, 1.0);
  float ink = clamp((pow(d, 0.85) - scr * 0.85) * 5.0, 0.0, 1.0);
  ink = mix(d, ink, 0.62);
  o = vec4(mix(uBg, uInk, ink), 1.0);
}`;
const VS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const cv = Object.assign(document.createElement('canvas'), { ariaHidden: 'true' });
cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block';
const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' });
if (gl) start();

function start() {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return;
  const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindVertexArray(gl.createVertexArray());
  const U = {}; for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const nm = gl.getActiveUniform(prog, i).name.replace(/\[0\]$/, ''); U[nm] = gl.getUniformLocation(prog, nm); }
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  gl.uniform3fv(U.uBg, hex('#0b0b12')); gl.uniform3fv(U.uInk, hex('#e8e4da'));
  gl.uniform1f(U.uSigma, 0.62); gl.uniform1f(U.uFloor, 0.055); gl.uniform1f(U.uNoiseRate, reduce ? 0 : 6);
  document.body.prepend(cv);
  document.documentElement.classList.add('bg-live');   // projects.css hides the static grain

  const rand = (a, b) => a + Math.random() * (b - a);
  const smooth = (a, b, v) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
  const specks = [...Array(22).keys()].map((k) => ({ x: Math.random(), y: Math.random(), a: rand(0, 6.28), sp: rand(7, 20), turn: rand(-0.25, 0.25), wob: rand(0.15, 0.5), r: k < 6 ? rand(2, 3.4) : rand(1.2, 2.4), next: rand(1, 7), phase: 0 }));
  const sp = new Float32Array(MAX_SP * 4), spt = new Float32Array(MAX_SP);
  const sheet = document.querySelector('.sheet');
  const coarse = matchMedia('(pointer: coarse)').matches;
  let px = 1, vw = 0, vh = 0;
  const size = () => {
    vw = innerWidth; vh = innerHeight;
    px = Math.min(devicePixelRatio || 1, coarse ? 2.0 : 1.5, Math.sqrt(2.4e6 / (vw * vh)));
    cv.width = Math.round(vw * px); cv.height = Math.round(vh * px);
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform1f(U.uPx, px);
  };
  size(); addEventListener('resize', () => { size(); if (reduce) draw(0, 0); });

  let time = 0, last = performance.now(), lastDraw = -1;
  function draw(t, dt) {
    if (innerWidth !== vw || innerHeight !== vh) size();
    // dots wander on a slowly turning heading, off one side and back on the other; they keep to the margins
    // beside the demo (never over its text) and fade at the screen's edges
    const r = sheet ? sheet.getBoundingClientRect() : { left: vw, right: vw };
    let ns = 0;
    if (!reduce) for (const s of specks) {
      s.a += dt * (s.turn + 0.5 * Math.sin(t * s.wob + s.r * 7));
      s.x += Math.cos(s.a) * s.sp * dt / vw; s.y += Math.sin(s.a) * s.sp * dt / vh;
      s.x -= Math.floor(s.x); s.y -= Math.floor(s.y);
      const X = s.x * vw, Y = s.y * vh;
      s.next -= dt; if (s.next <= 0) { s.next = rand(3, 7); s.phase = 1; }
      if (s.phase > 0) s.phase = Math.max(0, s.phase - dt / 1.6);
      const out = Math.max(r.left - X, X - r.right, 0);
      const pres = smooth(8, 28, out) * smooth(0, 24, Math.min(X, vw - X, Y, vh - Y));
      if (pres <= 0) continue;
      sp.set([X, Y, s.r, 0.9 * pres], ns * 4); spt[ns] = s.phase > 0 ? Math.sin(s.phase * Math.PI) * 0.8 : 0; ns++;
    }
    gl.uniform1i(U.uNS, ns); if (ns) { gl.uniform4fv(U.uSp, sp); gl.uniform1fv(U.uSpT, spt); }
    gl.uniform1f(U.uTime, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  if (reduce) { draw(0, 0); return; }
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.1, (now - last) / 1000); last = now; time += dt;
    if (time - lastDraw < 1 / 30 - 0.002) return;   // 30 fps is plenty for grain that changes 6 times a second
    draw(time, time - Math.max(0, lastDraw)); lastDraw = time;
  }
  requestAnimationFrame(frame);
}
