// The page's ground: one full-screen canvas behind everything. It paints the surfaces (paper, near-black), the way
// one surface turns into the next (halftone dots that grow until they merge), a faint field that never stands
// still, and the river of dots. One quad and one draw of points per frame.

import { Shader } from './Shader';

export const MAX_EDGES = 4;
/** x, y (screen px), radius, r, g, b, alpha */
export const DOT_FLOATS = 7;

type RGB = readonly number[];
export interface GroundColors {
  paper: RGB;
  dark: RGB;
  /** the field's dots on each surface */
  pf: RGB;
  df: RGB;
}

export interface GroundState {
  scroll: number;
  t: number;
  /** −1..1, how fast the page is moving */
  vel: number;
  /** screen y of each change of surface, top to bottom, and whether the surface below it is dark */
  edges: { y: number; dark: boolean; band: number }[];
  /** the surface above the first edge */
  topDark: boolean;
  pointer: { x: number; y: number; amt: number };
}

const QVS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const QFS = `
precision highp float;
uniform vec2 uRes; uniform float uDpr; uniform float uScroll; uniform float uT; uniform float uVel;
uniform vec3 uE[${MAX_EDGES}]; uniform float uTop; uniform vec3 uPtr; uniform float uPitch;
uniform vec3 uPaper; uniform vec3 uDark; uniform vec3 uPF; uniform vec3 uDF;

float ss(float a, float b, float x){ float t = clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }

/* where surface i begins at column x: slow swell, and a bow that lags behind a moving page */
float edgeAt(float x, float y0, float band, float k){
  float u = x / uRes.x;
  float swell = sin(u*5.1 + uT*.55 + k*2.1)*.30 + sin(u*11.7 - uT*.8 + k*4.7)*.17 + sin(u*23. + uT*1.3 + k)*.06;
  float bow = uVel * (1. - pow(abs(u*2.-1.), 2.)) * 1.15;
  return y0 + (swell + bow) * band * .55;
}

/* one round dot of a 45-degree screen: returns ink 0..1 for a coverage read at the dot's own centre */
vec2 cellOf(vec2 q){ vec2 r = vec2(q.x+q.y, q.y-q.x)*.70710678/uPitch; return floor(r)+.5; }
vec2 centre(vec2 c){ vec2 r = c*uPitch; return vec2(r.x-r.y, r.x+r.y)*.70710678; }

void main(){
  vec2 s = vec2(gl_FragCoord.x, uRes.y*uDpr - gl_FragCoord.y)/uDpr;   // screen px from the top left
  float shift = mod(uScroll, uPitch*1.41421356);
  vec2 q = vec2(s.x, s.y + shift);
  vec2 cc = centre(cellOf(q));
  float d = distance(q, cc);
  vec2 at = vec2(cc.x, cc.y - shift);                                  // the dot's centre on screen
  float aa = .75/uDpr;

  float dark = uTop;
  float near = 1.;
  for (int i = 0; i < ${MAX_EDGES}; i++) {
    if (uE[i].y < -.5) break;
    float band = uE[i].z;
    float y0 = edgeAt(at.x, uE[i].x, band, float(i));
    float c = ss(-band, band*.10, at.y - y0);
    float r = c >= .999 ? 9. : sqrt(c)*.76;
    float ink = c <= .002 ? 0. : 1. - smoothstep(r*uPitch - aa, r*uPitch + aa, d);
    dark = mix(dark, uE[i].y, ink);
    near = min(near, ss(band*.4, band*1.5, abs(s.y - uE[i].x)));
  }
  vec3 col = mix(uPaper, uDark, dark);

  // the field: very faint, always drifting, parting around the pointer
  float gy = at.y + uScroll;
  float n = sin(at.x*.0062 + uT*.21 + sin(gy*.0047 - uT*.13)*2.1) + sin(gy*.0071 - uT*.17 + sin(at.x*.0053 + uT*.11)*1.7);
  float cov = ss(.55, 2.0, n)*.34;
  float pd = distance(at, uPtr.xy);
  float ring = exp(-pow((pd - 120.)/46., 2.))*uPtr.z;
  cov = cov*(1. - .9*uPtr.z*exp(-pow(pd/90., 2.))) + ring*.22;
  cov *= near;
  float fr = sqrt(cov)*.5*uPitch;
  float f = fr < .35 ? 0. : 1. - smoothstep(fr - aa, fr + aa, d);
  col = mix(col, mix(uPF, uDF, dark), f);
  gl_FragColor = vec4(col, 1.);
}`;

const PVS = `
attribute vec3 a; attribute vec4 c; uniform vec2 uRes; uniform float uDpr; varying vec4 vC; varying float vE;
void main(){ float px = (a.z*2. + 1.2)*uDpr; gl_PointSize = px; gl_Position = vec4(a.x/uRes.x*2.-1., 1.-a.y/uRes.y*2., 0., 1.); vC = c; vE = a.z*2.*uDpr/px; }`;
const PFS = `
precision mediump float; varying vec4 vC; varying float vE;
void main(){ float d = length(gl_PointCoord*2.-1.); float w = 1. - vE; float a = (1. - smoothstep(vE - w, vE + w, d))*vC.a; gl_FragColor = vec4(vC.rgb*a, a); }`;

export class GroundRenderer {
  private gl: WebGLRenderingContext;
  private quad!: Shader;
  private dots!: Shader;
  private up = false;
  private warm = false;
  private qb: WebGLBuffer | null = null;
  private db: WebGLBuffer | null = null;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private W = 1;
  private H = 1;
  private dpr = 1;
  private col: GroundColors = { paper: [1, 1, 1], dark: [0, 0, 0], pf: [1, 1, 1], df: [0, 0, 0] };
  private e = new Float32Array(MAX_EDGES * 3);
  private lost = false;
  onRestore: (() => void) | null = null;

  static create(c: HTMLCanvasElement): GroundRenderer | null {
    try {
      const gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false }) as WebGLRenderingContext | null;
      return gl ? new GroundRenderer(c, gl) : null;
    } catch {
      return null;
    }
  }

  private constructor(private c: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.gl = gl;
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    c.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
      this.onRestore?.();
    });
    this.init();
  }

  private init() {
    const gl = this.gl;
    this.up = this.warm = false;
    this.quad = new Shader(gl, QVS, QFS);
    this.dots = new Shader(gl, PVS, PFS);
    this.qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.db = gl.createBuffer();
  }
  /** both shaders are built; until then there is nothing to draw with */
  ready() {
    if (this.up) return true;
    if (!this.quad.ready() || !this.dots.ready()) return false;
    this.loc = this.quad.uniforms(['uRes', 'uDpr', 'uScroll', 'uT', 'uVel', 'uTop', 'uPtr', 'uPitch', 'uPaper', 'uDark', 'uPF', 'uDF']);
    this.loc.uE = this.gl.getUniformLocation(this.quad.prog, 'uE[0]');
    const d = this.dots.uniforms(['uRes', 'uDpr']);
    this.loc.pRes = d.uRes;
    this.loc.pDpr = d.uDpr;
    return (this.up = true);
  }
  get failed() {
    return this.quad.failed || this.dots.failed;
  }

  setColors(k: GroundColors) {
    this.col = k;
  }

  resize(w: number, h: number, dpr: number) {
    this.W = w;
    this.H = h;
    this.dpr = dpr;
    this.c.width = Math.round(w * dpr);
    this.c.height = Math.round(h * dpr);
  }

  render(s: GroundState, buf: Float32Array, n: number) {
    if (this.lost || !this.ready()) return false;
    const gl = this.gl;
    const L = this.loc;
    gl.viewport(0, 0, this.c.width, this.c.height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.quad.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.qb);
    const p = gl.getAttribLocation(this.quad.prog, 'p');
    gl.enableVertexAttribArray(p);
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(L.uRes, this.W, this.H);
    gl.uniform1f(L.uDpr, this.dpr);
    gl.uniform1f(L.uScroll, s.scroll);
    gl.uniform1f(L.uT, s.t);
    gl.uniform1f(L.uVel, s.vel);
    gl.uniform1f(L.uTop, s.topDark ? 1 : 0);
    gl.uniform1f(L.uPitch, this.W < 720 ? 8 : 11);
    gl.uniform3f(L.uPtr, s.pointer.x, s.pointer.y, s.pointer.amt);
    for (let i = 0; i < MAX_EDGES; i++) {
      this.e[i * 3] = s.edges[i]?.y ?? 0;
      this.e[i * 3 + 1] = s.edges[i] ? (s.edges[i].dark ? 1 : 0) : -1;
      this.e[i * 3 + 2] = s.edges[i]?.band ?? 1;
    }
    gl.uniform3fv(L.uE, this.e);
    const k = this.col;
    gl.uniform3f(L.uPaper, k.paper[0], k.paper[1], k.paper[2]);
    gl.uniform3f(L.uDark, k.dark[0], k.dark[1], k.dark[2]);
    gl.uniform3f(L.uPF, k.pf[0], k.pf[1], k.pf[2]);
    gl.uniform3f(L.uDF, k.df[0], k.df[1], k.df[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // a driver prepares a shader when it first draws with it. That took a tenth of a second in the middle of the dive,
    // so the very first frame, behind the opening, already draws one dot out of sight
    if (!n) {
      if (this.warm) return true;
      buf.fill(0, 0, DOT_FLOATS);
      buf[0] = -99;
      n = 1;
    }
    this.warm = true;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.dots.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.db);
    gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, n * DOT_FLOATS), gl.DYNAMIC_DRAW);
    const a = gl.getAttribLocation(this.dots.prog, 'a');
    const c = gl.getAttribLocation(this.dots.prog, 'c');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 3, gl.FLOAT, false, DOT_FLOATS * 4, 0);
    gl.enableVertexAttribArray(c);
    gl.vertexAttribPointer(c, 4, gl.FLOAT, false, DOT_FLOATS * 4, 12);
    gl.uniform2f(L.pRes, this.W, this.H);
    gl.uniform1f(L.pDpr, this.dpr);
    gl.drawArrays(gl.POINTS, 0, n);
    return true;
  }

  dispose() {
    // the context is not force-lost: StrictMode remounts onto the same canvas
    const gl = this.gl;
    gl.deleteBuffer(this.qb);
    gl.deleteBuffer(this.db);
    gl.deleteProgram(this.quad.prog);
    gl.deleteProgram(this.dots.prog);
  }
}
