// A shader program that is built in the background. Asking a driver for the result of a compile makes the page
// wait for it (100 ms and more for each); here nobody asks until the browser says it is done.

export class Shader {
  readonly prog: WebGLProgram;
  failed = false;
  private done = false;
  private parts: WebGLShader[];
  private par: { COMPLETION_STATUS_KHR: number } | null;

  constructor(
    private gl: WebGLRenderingContext,
    vs: string,
    fs: string,
  ) {
    this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.prog = gl.createProgram()!;
    this.parts = ([[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const).map(([type, src]) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(this.prog, s);
      return s;
    });
    gl.linkProgram(this.prog);
  }

  /** usable now? Where the browser cannot say without waiting, the first call waits. */
  ready(): boolean {
    if (this.done || this.failed) return this.done;
    const { gl, prog } = this;
    if (this.par && !gl.getProgramParameter(prog, this.par.COMPLETION_STATUS_KHR)) return false;
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) this.done = true;
    else {
      this.failed = true;
      if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(prog), ...this.parts.map((s) => gl.getShaderInfoLog(s)));
    }
    for (const s of this.parts) gl.deleteShader(s);
    return this.done;
  }

  /** the places of its uniforms, by name */
  uniforms<K extends string>(names: readonly K[]): Record<K, WebGLUniformLocation | null> {
    return Object.fromEntries(names.map((n) => [n, this.gl.getUniformLocation(this.prog, n)])) as Record<K, WebGLUniformLocation | null>;
  }
}
