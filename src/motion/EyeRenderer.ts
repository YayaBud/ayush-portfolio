// Draws the eye: one quad for the paper it is printed on, with the pupil (and the opening behind the iris) cut
// out of it as real holes onto the scene underneath, then one draw of points. All motion is computed in the
// vertex shader from a few uniforms, so a frame is a handful of writes whatever the number of dots.

import { EYE, LAYER, STRIDE, type EyeCloud } from '../graphics/eyeModel';
import { LAND_SPAN } from './landing';

type RGB = readonly number[];

export interface EyeState {
  /** screen px: centre of the eyeball and focal length (radius on screen × distance) */
  cx: number;
  cy: number;
  focal: number;
  /** camera distance along the axis, eyeball radii */
  cam: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** 0 assembled, 1 taken apart */
  apart: number;
  /** 0 one single dot at (fromX, fromY), 1 the whole eye */
  born: number;
  fromX: number;
  fromY: number;
  pupil: number;
  /** progress of the flight */
  fly: number;
  rays: number;
  t: number;
  /** light dots on a dark sheet */
  invert: boolean;
}

const f = (n: number) => n.toFixed(4);

/** plane tests shared by both shaders: how far from a disc's centre the ray through a pixel hits it */
const SHARED = `
precision highp float;
uniform vec2 uC; uniform float uFoc; uniform float uD; uniform mat3 uM; uniform float uX; uniform float uPup;
float hitR(vec2 p, float z){
  vec3 n = uM * vec3(0., 0., 1.);
  vec3 c = n * z;
  vec3 d = vec3((p.x - uC.x)/uFoc, -(p.y - uC.y)/uFoc, -1.);
  vec3 o = vec3(0., 0., uD);
  float dn = dot(d, n);
  if (dn > -.02) return 99.;
  float t = dot(c - o, n)/dn;
  if (t <= 0.) return 99.;
  return distance(o + d*t, c);
}
`;

const QVS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const QFS = `${SHARED}
uniform vec2 uRes; uniform float uDpr; uniform vec3 uPaper; uniform float uBorn; uniform float uIn;
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y*uDpr - gl_FragCoord.y)/uDpr;
  float dark = 0.;
  float w = 1.4*uD/uFoc;
  float open = hitR(p, ${f(EYE.openZ)});
  dark = 1. - smoothstep(${f(EYE.openR)} - w, ${f(EYE.openR)} + w, open);
  float iz = ${f(EYE.openZ)} + uX;
  float ir = hitR(p, iz);
  float iris = (1. - smoothstep(${f(EYE.irisR)} - w, ${f(EYE.irisR)} + w, ir)) * smoothstep(uPup - w, uPup + w, ir);
  dark *= 1. - iris;
  dark = max(dark * smoothstep(.55, .9, uBorn), uIn);
  float a = 1. - dark;
  gl_FragColor = vec4(uPaper*a, a);
}`;

const VS = `${SHARED}
attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; attribute float a3;
uniform vec2 uRes; uniform float uDpr; uniform float uT; uniform float uBorn; uniform vec2 uFrom; uniform float uFly;
uniform float uRays; uniform float uInv; uniform float uIn; uniform float uUnit;
uniform vec3 uGreen; uniform vec3 uInk; uniform vec3 uLime; uniform vec3 uPale;
varying vec4 vC; varying float vE;
float ss(float a, float b, float x){ float t = clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
bool is(float l, float k){ return abs(l - k) < .5; }

void main(){
  vec3 m = a0.xyz; float layer = a0.w; vec3 n = a1.xyz; float tone = a1.w; float seed = a2.x; float size = a2.y;
  float show = 1.; float ray = 0.;

  if (is(layer, ${LAYER.ray}.)) {
    // a ray: parallel up to the lens, then gathered into one point on the retina
    ray = 1.;
    float u = fract(a0.x + uT*.05);
    float z = mix(${f(EYE.rayZ)}, ${f(EYE.backZ)}, u);
    float lz = ${f(EYE.lensZ)} + uX*.5;
    float r = a0.y * (z > lz ? 1. : max(0., (z - (${f(EYE.backZ)}))/(lz - (${f(EYE.backZ)}))));
    m = vec3(cos(a0.z)*r, sin(a0.z)*r, z);
    show = uRays * ss(0., .1, u) * (1. - ss(.94, 1., u)) * (1. - ss(.5, .64, uFly));
  } else if (is(layer, ${LAYER.iris}.)) {
    // the pupil opens and closes: the fibres are drawn in with it
    float r = length(m.xy); float k = (r - ${f(EYE.pupil)})/(${f(EYE.irisR - EYE.pupil)});
    m.xy *= mix(uPup, ${f(EYE.irisR)}, clamp(k, 0., 1.))/r;
    m.z += uX;
  } else if (is(layer, ${LAYER.cornea}.)) { m.z += uX*1.62; show = .55 + .45*ss(0., .3, uX); }
  else if (is(layer, ${LAYER.lens}.)) m.z += uX*.5;
  else if (is(layer, ${LAYER.vitreous}.)) m.xy += .02*vec2(sin(uT*.5 + seed*40.), cos(uT*.4 + seed*31.));

  vec3 w = uM*m; vec3 wn = uM*n;
  float dist = uD - w.z;
  if (dist < .035) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
  float k = uFoc/dist;
  vec2 p = uC + vec2(w.x, -w.y)*k;
  float face = dot(wn, normalize(vec3(-w.xy, dist)));

  // ── what hides what ──
  float inside = uIn;
  float overHole = 0.;
  float iz = ${f(EYE.openZ)} + uX;
  float ir = hitR(p, iz);
  float irisOver = step(uPup, ir)*step(ir, ${f(EYE.irisR)});
  float open = step(hitR(p, ${f(EYE.openZ)}), ${f(EYE.openR)});
  bool inner = is(layer, ${LAYER.lens}.) || is(layer, ${LAYER.vitreous}.) || is(layer, ${LAYER.retina}.);
  if (inside < .5) {
    overHole = open*(1. - irisOver);
    if (layer < 1.5 || is(layer, ${LAYER.stalk}.)) show *= ss(-.02, .16, face)*(1. - irisOver);
    // the stalk is behind the ball
    if (is(layer, ${LAYER.stalk}.) && m.z < -.2) show *= ss(.985, 1.03, length((p - uC)/uFoc*uD*.985));
    if (is(layer, ${LAYER.iris}.)) show *= step(.02, wn.z);
    if (is(layer, ${LAYER.lens}.)) show *= irisOver > .5 ? 0. : ss(.1, .45, uX);
    if (is(layer, ${LAYER.vitreous}.) || is(layer, ${LAYER.retina}.)) show *= overHole;
    if (ray > .5 && m.z < iz) show *= m.z < ${f(EYE.openZ)} ? overHole : 1. - irisOver*step(m.z, iz);
  } else {
    overHole = 1.;
    if (layer < 3.5 || is(layer, ${LAYER.stalk}.)) show = 0.;
  }

  // ── print: how much of each dot's cell is inked ──
  float lit = clamp(dot(wn, normalize(vec3(-.45, .62, .64))), 0., 1.);
  float d = tone;
  if (layer < 1.5 || is(layer, ${LAYER.stalk}.)) d = clamp(tone*.8 + .74*(1. - lit)*(1. - lit) + .1, 0., 1.);
  if (is(layer, ${LAYER.lens}.) || is(layer, ${LAYER.cornea}.)) d = clamp(tone + .6*pow(1. - abs(face), 2.), 0., 1.);
  if (uInv > .5 && overHole < .5) d = is(layer, ${LAYER.iris}.) ? clamp(.52 - tone*.85, .015, 1.) : 1. - d*.86;
  float sz = size*uUnit*(ray > .5 || inner ? .95 : .3 + 1.05*sqrt(d))*clamp(${f(4.6)}/dist, .5, inner ? 2.7 : 3.4);
  if (is(layer, ${LAYER.vessel}.)) sz = size*uUnit*.8*clamp(${f(4.6)}/dist, .5, 3.);

  // ── landing: the retina's dots leave the eye and are the scan ──
  float home = 0.;
  if (a3 > 0.) {
    float e = clamp((uFly - (a3 - ${f(LAND_SPAN)}))/${f(LAND_SPAN)}, 0., 1.);
    home = e*e*(3. - 2.*e);
    p = mix(p, a2.zw, home) + sin(home*3.1416)*(seed - .5)*vec2(90., 46.);
    if (e >= 1.) show = 0.;
  } else if (is(layer, ${LAYER.retina}.) || is(layer, ${LAYER.vitreous}.)) show *= 1. - ss(.74, .93, uFly + seed*.05);
  if (is(layer, ${LAYER.lens}.)) show *= 1. - ss(.6, .7, uFly);

  // ── birth: everything comes out of one dot ──
  float b = clamp(uBorn*1.75 - seed*.45 - (layer < 1.5 ? .3 : layer*.03), 0., 1.);
  float be = 1. - pow(1. - b, 3.);
  vec2 arm = p - uFrom;
  float tw = (1. - be)*2.6;
  p = uFrom + mat2(cos(tw), sin(tw), -sin(tw), cos(tw))*arm*be;
  sz *= ss(0., .25, b);

  sz *= show;
  vec3 col = tone > .74 && !inner ? mix(uGreen, uInk, .8) : uGreen;
  if (ray > .5) col = tone < .5 ? uInk : uGreen;
  if (overHole > .5) col = mix(uPale, uLime, step(is(layer, ${LAYER.retina}.) ? .9 : .5, tone));
  col = mix(col, uPale, home);
  if (sz < .22) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.; return; }
  float px = (sz*2. + 1.2)*uDpr;
  gl_PointSize = px;
  gl_Position = vec4(p.x/uRes.x*2. - 1., 1. - p.y/uRes.y*2., 0., 1.);
  vC = vec4(col, 1.); vE = sz*2.*uDpr/px;
}`;
const FS = `
precision mediump float; varying vec4 vC; varying float vE;
void main(){ float d = length(gl_PointCoord*2. - 1.); float w = 1. - vE; float a = 1. - smoothstep(vE - w, vE + w, d); gl_FragColor = vec4(vC.rgb*a, a); }`;

export class EyeRenderer {
  private quad!: WebGLProgram;
  private pts!: WebGLProgram;
  private qb: WebGLBuffer | null = null;
  private pb: WebGLBuffer | null = null;
  private lq: Record<string, WebGLUniformLocation | null> = {};
  private lp: Record<string, WebGLUniformLocation | null> = {};
  private n = 0;
  private cloud: EyeCloud | null = null;
  private W = 1;
  private H = 1;
  private dpr = 1;
  private unit = 1;
  private pal: Record<'paper' | 'green' | 'ink' | 'lime' | 'pale', RGB> = { paper: [1, 1, 1], green: [0, 0, 0], ink: [0, 0, 0], lime: [1, 1, 1], pale: [1, 1, 1] };
  private lost = false;
  private m = new Float32Array(9);

  static create(c: HTMLCanvasElement): EyeRenderer | null {
    try {
      const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }) as WebGLRenderingContext | null;
      return gl ? new EyeRenderer(c, gl) : null;
    } catch {
      return null;
    }
  }

  private constructor(private c: HTMLCanvasElement, private gl: WebGLRenderingContext) {
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    c.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
      if (this.cloud) this.setCloud(this.cloud);
    });
    this.init();
  }

  private init() {
    const gl = this.gl;
    const make = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(t)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      return p;
    };
    this.quad = make(QVS, QFS);
    this.pts = make(VS, FS);
    for (const u of ['uC', 'uFoc', 'uD', 'uM', 'uX', 'uPup', 'uRes', 'uDpr', 'uPaper', 'uBorn', 'uIn']) this.lq[u] = gl.getUniformLocation(this.quad, u);
    for (const u of ['uC', 'uFoc', 'uD', 'uM', 'uX', 'uPup', 'uRes', 'uDpr', 'uT', 'uBorn', 'uFrom', 'uFly', 'uRays', 'uInv', 'uIn', 'uUnit', 'uGreen', 'uInk', 'uLime', 'uPale']) this.lp[u] = gl.getUniformLocation(this.pts, u);
    this.qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.pb = null;
  }

  setCloud(c: EyeCloud) {
    const gl = this.gl;
    this.cloud = c;
    this.n = c.n;
    this.pb ??= gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pb);
    gl.bufferData(gl.ARRAY_BUFFER, c.data, gl.STATIC_DRAW);
  }
  setPalette(p: Partial<EyeRenderer['pal']>) {
    Object.assign(this.pal, p);
  }
  /** `unit` scales the dots with the size of the eye on screen */
  resize(w: number, h: number, dpr: number, unit: number) {
    Object.assign(this, { W: w, H: h, dpr, unit });
    this.c.width = Math.round(w * dpr);
    this.c.height = Math.round(h * dpr);
  }

  /** column-major rotation: roll · pitch · yaw */
  rotation(yaw: number, pitch: number, roll: number) {
    const [cy, sy, cp, sp, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
    const y = [cy, 0, -sy, 0, 1, 0, sy, 0, cy];
    const p = [1, 0, 0, 0, cp, sp, 0, -sp, cp];
    const r = [cr, sr, 0, -sr, cr, 0, 0, 0, 1];
    const mul = (a: number[], b: number[]) => Array.from({ length: 9 }, (_, i) => a[i % 3] * b[((i / 3) | 0) * 3] + a[(i % 3) + 3] * b[((i / 3) | 0) * 3 + 1] + a[(i % 3) + 6] * b[((i / 3) | 0) * 3 + 2]);
    this.m.set(mul(r, mul(p, y)));
    return this.m;
  }

  render(s: EyeState) {
    if (this.lost || !this.pb) return;
    const gl = this.gl;
    const M = this.rotation(s.yaw, s.pitch, s.roll);
    const within = s.cam < EYE.openZ + s.apart + 0.012 ? 1 : 0;
    gl.viewport(0, 0, this.c.width, this.c.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const both = (L: typeof this.lq) => {
      gl.uniform2f(L.uC, s.cx, s.cy);
      gl.uniform1f(L.uFoc, s.focal);
      gl.uniform1f(L.uD, s.cam);
      gl.uniformMatrix3fv(L.uM, false, M);
      gl.uniform1f(L.uX, s.apart);
      gl.uniform1f(L.uPup, s.pupil);
      gl.uniform2f(L.uRes, this.W, this.H);
      gl.uniform1f(L.uDpr, this.dpr);
      gl.uniform1f(L.uBorn, s.born);
      gl.uniform1f(L.uIn, within);
    };
    const rgb = (l: WebGLUniformLocation | null, c: RGB) => gl.uniform3f(l, c[0], c[1], c[2]);
    if (!within) {
      gl.useProgram(this.quad);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.qb);
      const p = gl.getAttribLocation(this.quad, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      both(this.lq);
      rgb(this.lq.uPaper, this.pal.paper);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.useProgram(this.pts);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pb);
    ([['a0', 4, 0], ['a1', 4, 4], ['a2', 4, 8], ['a3', 1, 12]] as const).forEach(([name, size, at]) => {
      const l = gl.getAttribLocation(this.pts, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, STRIDE * 4, at * 4);
    });
    both(this.lp);
    const L = this.lp;
    gl.uniform1f(L.uT, s.t);
    gl.uniform2f(L.uFrom, s.fromX, s.fromY);
    gl.uniform1f(L.uFly, s.fly);
    gl.uniform1f(L.uRays, s.rays);
    gl.uniform1f(L.uInv, s.invert ? 1 : 0);
    gl.uniform1f(L.uUnit, this.unit);
    rgb(L.uGreen, this.pal.green);
    rgb(L.uInk, this.pal.ink);
    rgb(L.uLime, this.pal.lime);
    rgb(L.uPale, this.pal.pale);
    gl.drawArrays(gl.POINTS, 0, this.n);
  }

  dispose() {
    // the context is not force-lost: StrictMode remounts onto the same canvas
    const gl = this.gl;
    gl.deleteBuffer(this.qb);
    gl.deleteBuffer(this.pb);
    gl.deleteProgram(this.quad);
    gl.deleteProgram(this.pts);
  }
}
