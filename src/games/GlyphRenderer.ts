// Draws a screen of characters in which every character is a particle.
//
// A game fills a grid of cells (cells.ts). A 3D game also has a scene: a shader that is run once per CHARACTER,
// not per pixel, so a whole ray-marched world costs about twenty thousand samples. The vertex shader looks up
// what each cell shows, picks a character for it (by brightness, or by the direction of an edge), and places it.
// Because nothing ties a character to its cell but that shader, they can be thrown, and one game's characters can
// fly over and become the next one's, even though the two grids have different sizes.

import { GLYPHS, INK, PALETTE, glyph, type Cells } from './cells';
import type { Hero, Shock, View } from './game';
import { Shader } from '../motion/Shader';

export interface Grid {
  cols: number;
  rows: number;
  /** a cell, device px */
  cw: number;
  ch: number;
  /** the grid's corner, device px */
  ox: number;
  oy: number;
}

interface Slot {
  grid: Grid;
  cells: WebGLTexture;
  scene: WebGLTexture;
  fbo: WebGLFramebuffer;
  atlas: WebGLTexture;
  has3d: boolean;
  sized: string;
  data: Uint8Array | null;
}

const TILES = 16;
/** from nothing to solid */
const RAMP = " .'`:-;~=+*cxoX#%W@█";
const SHOCKS = 6;

const VS = `
precision highp float;
attribute vec4 a; attribute vec2 r;
uniform sampler2D cA; uniform sampler2D sA; uniform sampler2D cB; uniform sampler2D sB;
uniform vec4 gA; uniform vec4 gB; uniform vec4 oA; uniform vec4 oB;
uniform vec2 uRes; uniform float uM; uniform float uT; uniform float uUnit; uniform vec2 uHA; uniform vec2 uLean;
uniform vec3 pal[16]; uniform float ramp[20]; uniform vec4 lean; uniform vec4 sh[${SHOCKS}];
varying vec4 vC; varying vec2 vG; varying float vW; varying float vB; varying float vS; varying float vO;
/** centre of the point for a cell whose left edge must sit on a whole pixel, whatever the parity of its size */
vec2 seat(vec2 o, vec2 cell, vec2 s){ return o + vec2(cell.x*s.x - floor((s.y - s.x)*.5) + s.y*.5, (cell.y + .5)*s.y); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)))*43758.5453); }
void look(sampler2D c, sampler2D s, vec2 cell, vec2 n, float has, out float g, out vec3 col, out float b, out float z){
  vec2 uv = (cell + .5)/n;
  vec4 q = texture2D(c, uv);
  g = 0.; col = vec3(0.); b = 0.; z = 1.;
  if (q.a > .5) {
    g = floor(q.r*255. + .5); b = q.b; col = pal[int(q.g*255. + .5)]; if (q.a < .9) z = 2.;
  } else if (has > .5) {
    vec4 t = texture2D(s, uv);
    float tone = t.a;
    if (tone > .02) {
      vec2 e = 1./n;
      float l = texture2D(s, uv - vec2(e.x, 0.)).a, ri = texture2D(s, uv + vec2(e.x, 0.)).a;
      float u = texture2D(s, uv - vec2(0., e.y)).a, d = texture2D(s, uv + vec2(0., e.y)).a;
      vec2 gr = vec2(ri - l, d - u);
      float m = length(gr);
      int k = tone > .985 ? 19 : int(clamp(floor(tone*18.6 + (hash(cell) - .5)*1.1 + .5), 0., 18.));
      g = ramp[k];
      if (m > .3 && tone < .9) {
        // an outline leans across the gradient
        float an = atan(gr.y, gr.x)/3.14159265*4.;
        float q4 = mod(floor(an + .5) + 8., 4.);
        g = q4 < .5 ? lean.x : q4 < 1.5 ? lean.y : q4 < 2.5 ? lean.z : lean.w;
      }
      col = t.rgb; b = .24 + .88*tone;
    }
  }
}
void main(){
  float g; vec3 col; float b; float z;
  vec2 pB = seat(oB.xy, a.zw, gB.zw);
  vec2 p = pB; float h = gB.w; float w = gB.z; float s = 1.; vS = 1.;
  if (uM < 1.) {
    // many more characters than places to land: the extra ones burn out on the way
    bool extra = r.y > 5.;
    float t = clamp((uM*1.62 - (extra ? r.y - 10. : r.y)*.62), 0., 1.);
    float e = t*t*(3. - 2.*t);
    vec2 pA = seat(oA.xy, a.xy, gA.zw);
    vec2 v = pB - pA;
    float bow = sin(3.14159265*e);
    float k = r.x;
    vec2 away = pA - uHA; away /= max(1., length(away));
    p = pA + v*e + bow*(vec2(-v.y, v.x)*(k - .5)*.7 + away*(40. + 190.*k)*uUnit);
    bool first = extra || t < .5;
    vS = first ? 0. : 1.;
    h = mix(gA.w, gB.w, e); w = mix(gA.z, gB.z, e);
    // most stay small, a few pass close by the reader's face
    s = 1. + bow*(.25 + 9.*pow(k, 26.));
    if (k > 1.5) s = 1. + bow*(gA.w > 1. ? 190.*uUnit/h : 6.);
    if (first) look(cA, sA, a.xy, gA.xy, oA.z, g, col, b, z); else look(cB, sB, a.zw, gB.xy, oB.z, g, col, b, z);
    // the screen ends lower down: nobody should see them cut off there
    b *= smoothstep(uRes.y, uRes.y - 110.*uUnit, p.y);
    if (extra) { float u = 1. - smoothstep(.25, .72, t); b *= u; s *= .3 + .7*u; }
    if (k > 1.5) { g = ${glyph('@')}.; col = pal[${INK.lime}]; b = 1.; }
    else if (g > .5 && bow > .35 && fract(k*37. + floor(uT*14.)*.37) < bow*.55) g = 33. + floor(fract(k*91.7 + floor(uT*14.)*.71)*60.);
  } else {
    look(cB, sB, a.zw, gB.xy, oB.z, g, col, b, z);
  }
  // a character set double covers the cells right and below
  s *= z; p += (z - 1.)*.5*vec2(w, h);
  if (g < .5 || b < .015) { gl_Position = vec4(2., 2., 0., 1.); gl_PointSize = 1.; return; }
  for (int i = 0; i < ${SHOCKS}; i++) {
    if (sh[i].w <= 0.) continue;
    vec2 d = p - sh[i].xy;
    float L = length(d) + .001;
    float R = sh[i].z*760.*uUnit;
    float f = exp(-pow((L - R)/(34.*uUnit + R*.16), 2.))*exp(-sh[i].z*4.2)*sh[i].w;
    // the last of a wave would only blur the grid
    f = max(0., f - .06);
    p += d/L*f*uUnit*7.;
    b += f*.09; s += f*.035;
  }
  p += uLean*(r.x - .5);
  float S = floor(h*s + .5);
  gl_Position = vec4(p/uRes*2. - 1., 0., 1.);
  gl_Position.y *= -1.;
  gl_PointSize = S;
  // set small, a character blurs when it comes close: those are taken from a large set
  if (s > 1.35) vS = 2.;
  vW = w/h; vO = floor((h - w)*.5)/h;
  vG = vec2(mod(g, ${TILES}.), floor(g/${TILES}.));
  vC = vec4(col, 1.); vB = b;
}`;

const FS = `
precision highp float;
uniform sampler2D aA; uniform sampler2D aB; uniform sampler2D aX;
varying vec4 vC; varying vec2 vG; varying float vW; varying float vB; varying float vS; varying float vO;
void main(){
  vec2 q = vec2((gl_PointCoord.x - vO)/vW, gl_PointCoord.y);
  if (q.x < 0. || q.x > 1.) discard;
  vec2 uv = (vG + clamp(q, .004, .996))/${TILES}.;
  float m = vS < .5 ? texture2D(aA, uv).a : vS < 1.5 ? texture2D(aB, uv).a : texture2D(aX, uv).a;
  if (m < .01) discard;
  gl_FragColor = vec4(min(vC.rgb*vB, vec3(1.))*m, m);
}`;

const QVS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
/** what every scene shader starts with. A scene defines `vec4 scene(vec3 ro, vec3 rd)`: colour (its hue at full strength) and tone 0..1 */
const SCENE_HEAD = `
precision highp float;
uniform vec3 uG; uniform vec3 uO; uniform vec3 uX; uniform vec3 uY; uniform vec3 uZ; uniform float uF; uniform float uH; uniform float uT;
uniform vec4 P[6]; uniform vec4 uAt[2]; uniform sampler2D uMap;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
float box(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float cap(vec3 p, vec3 a, vec3 b, float r){ vec3 q = p - a, d = b - a; return length(q - d*clamp(dot(q, d)/dot(d, d), 0., 1.)) - r; }
float cyl(vec3 p, float r, float h){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
/** light c to hue and tone */
vec4 ink(vec3 c){ float m = max(c.r, max(c.g, c.b)); float l = dot(c, vec3(.35, .5, .15)); return vec4(m > 0. ? c/m : vec3(0.), clamp(1.06*pow(max(l, 0.), .655) - .01, 0., 1.)); }
`;
const SCENE_MAIN = `
void main(){
  vec2 q = vec2((gl_FragCoord.x - .5*uG.x)*uG.z, (.5 + uH)*uG.y - gl_FragCoord.y)/(.5*uG.y);
  vec4 c = scene(uO, normalize(q.x*uX + q.y*uY + uF*uZ));
  // the world steps back a little behind whoever stands in it
  for (int i = 0; i < 2; i++) if (uAt[i].z > 0.) { vec2 d = (gl_FragCoord.xy - uAt[i].xy)/uAt[i].zw; c.a *= 1. - .78*exp(-pow(dot(d, d), 1.5)); }
  gl_FragColor = c;
}`;

interface Scene {
  shader: Shader;
  loc: Record<string, WebGLUniformLocation | null> | null;
}

export class GlyphRenderer {
  private gl: WebGLRenderingContext;
  private main: WebGLProgram | null = null;
  private boot: Shader;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private quad: WebGLBuffer;
  private rest: WebGLBuffer;
  private pairs: WebGLBuffer;
  private restFor = '';
  private nRest = 0;
  private nPairs = 0;
  private slots: Slot[] = [];
  private cur = 0;
  private scenes = new Map<string, Scene>();
  private map: WebGLTexture;
  private large: WebGLTexture;
  private pal = new Float32Array(48);
  private waves: { x: number; y: number; age: number; a: number }[] = [];
  private W = 1;
  private H = 1;
  /** CSS px to device px, times how big the stage is */
  private unit = 1;
  private heroA: [number, number] = [0, 0];
  lost = false;

  static create(c: HTMLCanvasElement): GlyphRenderer | null {
    const gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
    if (!gl || gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) < 4) return null;
    return new GlyphRenderer(c, gl);
  }
  private constructor(
    private c: HTMLCanvasElement,
    gl: WebGLRenderingContext,
  ) {
    this.gl = gl;
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.boot = new Shader(gl, VS, FS);
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.rest = gl.createBuffer()!;
    this.pairs = gl.createBuffer()!;
    this.map = this.texture();
    this.large = this.texture(true);
    for (let i = 0; i < 2; i++) {
      this.slots.push({ grid: { cols: 1, rows: 1, cw: 1, ch: 1, ox: 0, oy: 0 }, cells: this.texture(), scene: this.texture(), fbo: gl.createFramebuffer()!, atlas: this.texture(true), has3d: false, sized: '', data: null });
    }
  }
  /** True once the main shader is built; it is built in the background, so opening the reel never holds the page up. */
  up(): boolean {
    if (this.main) return true;
    if (!this.boot.ready()) return false;
    const gl = this.gl;
    this.main = this.boot.prog;
    this.loc = this.boot.uniforms(['cA', 'sA', 'cB', 'sB', 'aA', 'aB', 'aX', 'gA', 'gB', 'oA', 'oB', 'uRes', 'uM', 'uT', 'uUnit', 'uHA', 'uLean', 'pal', 'ramp', 'lean', 'sh']);
    gl.useProgram(this.main);
    gl.uniform1fv(this.loc.ramp, [...RAMP].map(glyph));
    gl.uniform4f(this.loc.lean, glyph('|'), glyph('/'), glyph('-'), glyph('\\'));
    this.inks({});
    return true;
  }
  /** the shader could not be built on this machine */
  get broken() {
    return this.boot.failed;
  }
  private texture(smooth = false) {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }

  /** the page's own colours for the greys and the lime */
  inks(own: Partial<Record<keyof typeof INK, readonly number[]>>) {
    if (!this.pal[3]) PALETTE.forEach((c, i) => this.pal.set(c, i * 3));
    for (const [k, v] of Object.entries(own)) this.pal.set(v!, INK[k as keyof typeof INK] * 3);
    if (!this.main) return;
    this.gl.useProgram(this.main);
    this.gl.uniform3fv(this.loc.pal, this.pal);
  }

  /** Starts building a scene in the background. */
  warm(id: string, src: string) {
    if (!this.scenes.has(id)) this.scenes.set(id, { shader: new Shader(this.gl, QVS, SCENE_HEAD + src + SCENE_MAIN), loc: null });
  }
  /** true once a scene can be drawn (or has failed, in which case the game goes on without it) */
  ready(id: string) {
    const p = this.scenes.get(id);
    return !!p && (p.shader.ready() || p.shader.failed);
  }

  resize(w: number, h: number, unit: number) {
    this.W = this.c.width = w;
    this.H = this.c.height = h;
    this.unit = unit;
  }

  /** the character set at exactly the size it will be shown */
  paintLarge() {
    // 1024 × 2048, so it can have mipmaps: the same set serves a doubled word and an @ that fills the screen
    const gl = this.gl;
    this.paintAtlas(this.large, 77, 128, 64);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  private paintAtlas(t: WebGLTexture, cw: number, ch: number, tile = cw) {
    const c = document.createElement('canvas');
    c.width = tile * TILES;
    c.height = ch * TILES;
    const g = c.getContext('2d')!;
    g.scale(tile / cw, 1);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.font = `500 ${(cw / 0.6) * 1.02}px "Geist Mono Variable", ui-monospace, Menlo, Consolas, monospace`;
    const base = ch * 0.76;
    const dots = (x: number, y: number, step: number, size: number) => {
      for (let j = 0; j * step < ch; j++) for (let i = 0; i * step < cw; i++) if ((i + j) % 2 === 0) g.fillRect(x + i * step, y + j * step, size, size);
    };
    [...GLYPHS].forEach((s, i) => {
      const x = (i % TILES) * cw;
      const y = Math.floor(i / TILES) * ch;
      const k = Math.max(1, Math.round(cw / 5));
      g.save();
      g.beginPath();
      g.rect(x, y, cw, ch);
      g.clip();
      // blocks are drawn, not typeset: a fallback font gives them other sizes and leaves gaps
      if (s === '█') g.fillRect(x, y, cw, ch);
      else if (s === '▀') g.fillRect(x, y, cw, Math.round(ch / 2));
      else if (s === '▄') g.fillRect(x, y + Math.round(ch / 2), cw, ch);
      else if (s === '▌') g.fillRect(x, y, Math.round(cw / 2), ch);
      else if (s === '▐') g.fillRect(x + Math.round(cw / 2), y, cw, ch);
      else if (s === '■') g.fillRect(x + Math.round(cw * 0.1), y + Math.round((ch - cw * 0.8) / 2), Math.round(cw * 0.8), Math.round(cw * 0.8));
      else if (s === '─' || s === '│' || '┌┐└┘═║'.includes(s)) {
        const w = Math.max(1, Math.round(cw / 9));
        const mx = x + Math.round((cw - w) / 2);
        const my = y + Math.round((ch - w) / 2);
        if ('─┐┘'.includes(s)) g.fillRect(x, my, Math.ceil(cw / 2) + w, w);
        if ('─┌└'.includes(s)) g.fillRect(mx, my, cw, w);
        if ('│└┘'.includes(s)) g.fillRect(mx, y, w, Math.ceil(ch / 2) + w);
        if ('│┌┐'.includes(s)) g.fillRect(mx, my, w, ch);
        if (s === '═') (g.fillRect(x, my - w * 1.5, cw, w), g.fillRect(x, my + w * 1.5, cw, w));
        if (s === '║') (g.fillRect(mx - w * 1.5, y, w, ch), g.fillRect(mx + w * 1.5, y, w, ch));
      } else if ('░▒▓'.includes(s)) {
        if (s === '▓') {
          g.globalAlpha = 0.6;
          g.fillRect(x, y, cw, ch);
          g.globalAlpha = 1;
        }
        dots(x, y, s === '░' ? k * 1.6 : k, s === '░' ? Math.max(1, k * 0.7) : k);
      } else if (s === '●') {
        g.beginPath();
        g.arc(x + cw / 2, y + ch / 2, cw * 0.42, 0, 7);
        g.fill();
      } else g.fillText(s, x + cw / 2, y + base);
      g.restore();
    });
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  }

  /** give the front screen a grid (and its own character set) */
  private setGrid(s: Slot, g: Grid) {
    const gl = this.gl;
    const key = `${g.cols}|${g.rows}|${g.cw}|${g.ch}`;
    const old = s.grid;
    s.grid = g;
    if (key === s.sized) return;
    if (old.cw !== g.cw || old.ch !== g.ch || !s.sized) this.paintAtlas(s.atlas, g.cw, g.ch);
    s.sized = key;
    for (const t of [s.cells, s.scene]) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, g.cols, g.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.scene, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** what the current screen shows this frame */
  put(grid: Grid, cells: Cells, scene?: { id: string; view: View; t: number }) {
    const gl = this.gl;
    const s = this.slots[this.cur];
    this.setGrid(s, grid);
    gl.bindTexture(gl.TEXTURE_2D, s.cells);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, grid.cols, grid.rows, gl.RGBA, gl.UNSIGNED_BYTE, cells.data);
    s.data = cells.data;
    const p = scene && this.scenes.get(scene.id);
    s.has3d = !!p?.shader.ready();
    if (!scene || !p || !s.has3d) return;
    const { view, t } = scene;
    const L = (p.loc ??= p.shader.uniforms(['uG', 'uO', 'uX', 'uY', 'uZ', 'uF', 'uH', 'uT', 'P', 'uAt', 'uMap']));
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
    gl.viewport(0, 0, grid.cols, grid.rows);
    gl.disable(gl.BLEND);
    gl.useProgram(p.shader.prog);
    gl.uniform3f(L.uG, grid.cols, grid.rows, grid.cw / grid.ch);
    gl.uniform3fv(L.uO, view.cam.pos);
    gl.uniform3fv(L.uX, view.cam.right);
    gl.uniform3fv(L.uY, view.cam.up);
    gl.uniform3fv(L.uZ, view.cam.fwd);
    gl.uniform1f(L.uF, view.cam.foc);
    gl.uniform1f(L.uH, view.cam.shift);
    gl.uniform1f(L.uT, t);
    gl.uniform4fv(L.P, view.p);
    gl.uniform4fv(L.uAt, view.focus);
    if (view.map) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.map);
      if (view.map.dirty) {
        const n = Math.sqrt(view.map.data.length);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, n, n, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, view.map.data);
        view.map.dirty = false;
      }
      gl.uniform1i(L.uMap, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const a = gl.getAttribLocation(p.shader.prog, 'p');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** every cell of a screen that shows something, as cell numbers */
  private lit(s: Slot): number[] {
    const { cols, rows } = s.grid;
    const n = cols * rows;
    const out: number[] = [];
    let px: Uint8Array | null = null;
    if (s.has3d) {
      const gl = this.gl;
      px = new Uint8Array(n * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
      gl.readPixels(0, 0, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    const d = s.data;
    for (let i = 0; i < n; i++) if (d && d[i * 4 + 3] ? d[i * 4] : px && px[i * 4 + 3] > 12) out.push(i);
    return out;
  }

  /** paint the character sets again (the typeface has arrived) */
  forget() {
    for (const s of this.slots) s.sized = '';
    this.paintLarge();
  }

  /** The current screen becomes the old one. Draw the next with `put`, then call `pair`. */
  flip() {
    this.cur ^= 1;
    this.slots[this.cur].data = null;
  }
  /** Decides which character of the old screen becomes which of the new one. The first pair is the @. */
  pair(heroA: Hero, heroB: Hero, rnd: () => number) {
    const A = this.slots[this.cur ^ 1];
    const B = this.slots[this.cur];
    const [la, lb] = [this.lit(A), this.lit(B)];
    const n = Math.max(la.length, lb.length, 1);
    const data = new Float32Array((n + 1) * 6);
    const at = (g: Grid, i: number) => [i % g.cols, Math.floor(i / g.cols)];
    // both lists run top to bottom; walking them in step sends each character to roughly the same height,
    // and a stride through the wider rows mixes left with right
    const ha = [heroA.x, heroA.y];
    const far = Math.hypot(A.grid.cols * A.grid.cw, A.grid.rows * A.grid.ch) || 1;
    let before = -1;
    for (let i = 0; i < n; i++) {
      const j = Math.floor((i / n) * la.length);
      const a = la.length ? at(A.grid, la[j]) : ha;
      const to = Math.floor((i / n) * lb.length);
      const extra = to === before;
      before = to;
      const b = lb.length ? at(B.grid, lb[to]) : [heroB.x, heroB.y];
      const d = Math.hypot((a[0] - ha[0]) * A.grid.cw, (a[1] - ha[1]) * A.grid.ch) / far;
      const k = rnd();
      data.set([a[0], a[1], b[0], b[1], k, Math.min(1, d * 0.85 + k * 0.2) + (extra ? 10 : 0)], i * 6);
    }
    data.set([heroA.x, heroA.y, heroB.x, heroB.y, 2, 0], n * 6);
    this.nPairs = n + 1;
    this.heroA = [A.grid.ox + (heroA.x + 0.5) * A.grid.cw, A.grid.oy + (heroA.y + 0.5) * A.grid.ch];
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pairs);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  shock(s: Shock) {
    const g = this.slots[this.cur].grid;
    this.waves.push({ x: g.ox + (s.x + 0.5) * g.cw, y: g.oy + (s.y + 0.5) * g.ch, age: 0, a: s.a });
    if (this.waves.length > SHOCKS) this.waves.shift();
  }

  /** `m` is the way from the old screen to the current one; 1 is there */
  render(m: number, t: number, dt: number, lean: number) {
    if (this.lost || !this.main) return;
    const gl = this.gl;
    const A = this.slots[this.cur ^ 1];
    const B = this.slots[this.cur];
    const { cols, rows } = B.grid;
    const key = `${cols}|${rows}`;
    if (this.restFor !== key) {
      this.restFor = key;
      this.nRest = cols * rows;
      const d = new Float32Array(this.nRest * 6);
      for (let i = 0; i < this.nRest; i++) {
        const [x, y] = [i % cols, Math.floor(i / cols)];
        const k = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
        d.set([x, y, x, y, k, 0], i * 6);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.rest);
      gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    }
    for (const w of this.waves) w.age += dt;
    this.waves = this.waves.filter((w) => w.age < 1.1);
    const sh = new Float32Array(SHOCKS * 4);
    this.waves.forEach((w, i) => sh.set([w.x, w.y, w.age, w.a], i * 4));

    gl.viewport(0, 0, this.W, this.H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.main);
    const L = this.loc;
    [A.cells, A.scene, B.cells, B.scene, A.atlas, B.atlas, this.large].forEach((x, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.uniform1i(L[['cA', 'sA', 'cB', 'sB', 'aA', 'aB', 'aX'][i]], i);
    });
    gl.activeTexture(gl.TEXTURE0);
    const grid = (s: Slot, g: WebGLUniformLocation | null, o: WebGLUniformLocation | null) => {
      gl.uniform4f(g, s.grid.cols, s.grid.rows, s.grid.cw, s.grid.ch);
      gl.uniform4f(o, s.grid.ox, s.grid.oy, s.has3d ? 1 : 0, 0);
    };
    grid(A, L.gA, L.oA);
    grid(B, L.gB, L.oB);
    gl.uniform2f(L.uRes, this.W, this.H);
    gl.uniform1f(L.uM, m);
    gl.uniform1f(L.uT, t);
    gl.uniform1f(L.uUnit, this.unit);
    gl.uniform2f(L.uHA, ...this.heroA);
    gl.uniform2f(L.uLean, 0, lean * this.unit);
    gl.uniform4fv(L.sh, sh);
    const flying = m < 1 && this.nPairs > 0;
    gl.bindBuffer(gl.ARRAY_BUFFER, flying ? this.pairs : this.rest);
    const a = gl.getAttribLocation(this.main, 'a');
    const r = gl.getAttribLocation(this.main, 'r');
    gl.enableVertexAttribArray(a);
    gl.enableVertexAttribArray(r);
    gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 24, 0);
    gl.vertexAttribPointer(r, 2, gl.FLOAT, false, 24, 16);
    gl.drawArrays(gl.POINTS, 0, flying ? this.nPairs : this.nRest);
  }

  dispose() {
    // not force-lost: StrictMode mounts again on the same canvas
    const gl = this.gl;
    for (const s of this.slots) {
      for (const t of [s.cells, s.scene, s.atlas]) gl.deleteTexture(t);
      gl.deleteFramebuffer(s.fbo);
    }
    gl.deleteTexture(this.map);
    gl.deleteTexture(this.large);
    for (const p of this.scenes.values()) gl.deleteProgram(p.shader.prog);
    gl.deleteProgram(this.boot.prog);
    for (const b of [this.quad, this.rest, this.pairs]) gl.deleteBuffer(b);
  }
}
