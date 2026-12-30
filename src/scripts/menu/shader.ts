import type { TextField } from "./text-field";
import type { Geometry } from "./types";

const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.;
  uv = vec2(p.x, -p.y) * .5 + .5;
  gl_Position = vec4(p, 0, 1);
}`;

/** Uniforms and noise helpers shared by every fragment shader. */
const FRAGMENT_HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 o;
uniform sampler2D uSd;
uniform vec2 uRes, uM;
uniform float uEm, uT, uSeed;

float h1(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(h1(i), h1(i + vec2(1, 0)), f.x),
    mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x),
    f.y);
}
float fbm(vec2 p) {
  float s = 0., a = .5;
  for (int i = 0; i < 4; i++) {
    s += a * vn(p);
    p = p * 2.03 + 17.7;
    a *= .5;
  }
  return s / .9375;
}
float sd(vec2 q) { return texture(uSd, q / uRes).r; }
`;

const TEXTURE_UNITS = { uSd: 0, uAmt: 1, uDir: 2 } as const;
type TextureName = keyof typeof TEXTURE_UNITS;

/** A canvas filled by a single fragment shader. */
export class Shader {
  readonly el = document.createElement("canvas");
  failed = false;
  private readonly gl: WebGL2RenderingContext | null;
  private program: WebGLProgram | null = null;
  private readonly uniforms = new Map<string, WebGLUniformLocation | null>();
  private readonly textures = new Map<TextureName, WebGLTexture>();

  constructor(fragment: string) {
    this.gl = this.el.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    });
    if (!this.gl) {
      this.failed = true;
      return;
    }
    this.el.addEventListener("webglcontextlost", () => {
      this.failed = true;
    });
    this.link(this.gl, fragment);
  }

  private link(gl: WebGL2RenderingContext, fragment: string) {
    const compile = (type: GLenum, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram();
    const vs = compile(gl.VERTEX_SHADER, VERTEX);
    const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_HEAD + fragment);
    if (!program || !vs || !fs) {
      this.failed = true;
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (!gl.isContextLost())
        console.error("Menu shader failed:", gl.getShaderInfoLog(fs));
      this.failed = true;
      return;
    }
    gl.useProgram(program);
    this.program = program;
  }

  private location(name: string) {
    let location = this.uniforms.get(name);
    if (location === undefined) {
      location =
        this.gl && this.program
          ? this.gl.getUniformLocation(this.program, name)
          : null;
      this.uniforms.set(name, location);
    }
    return location;
  }

  set(name: string, x: number, y?: number, z?: number) {
    const { gl } = this;
    if (!gl) return;
    const location = this.location(name);
    if (z !== undefined) gl.uniform3f(location, x, y ?? 0, z);
    else if (y !== undefined) gl.uniform2f(location, x, y);
    else gl.uniform1f(location, x);
  }

  /** Uploads a grid of distances. */
  setField(data: Float32Array, w: number, h: number) {
    const { gl } = this;
    if (!gl) return;
    this.bind(gl, "uSd");
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, data);
  }

  setImage(name: TextureName, source: HTMLCanvasElement) {
    const { gl } = this;
    if (!gl) return;
    this.bind(gl, name);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      source,
    );
  }

  private bind(gl: WebGL2RenderingContext, name: TextureName) {
    const unit = TEXTURE_UNITS[name];
    gl.activeTexture(gl.TEXTURE0 + unit);
    const existing = this.textures.get(name);
    if (existing) {
      gl.bindTexture(gl.TEXTURE_2D, existing);
      return;
    }
    const texture = gl.createTexture();
    if (!texture) return;
    this.textures.set(name, texture);
    gl.uniform1i(this.location(name), unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  layout(g: Geometry, field: TextField) {
    const dpr = pixelRatio();
    this.el.width = Math.round(g.w * dpr);
    this.el.height = Math.round(g.h * dpr);
    this.gl?.viewport(0, 0, this.el.width, this.el.height);
    this.set("uRes", g.w, g.h);
    this.set("uEm", g.em);
    this.setField(field.data, field.w, field.h);
  }

  draw() {
    this.gl?.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.failed = true;
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

export const pixelRatio = () => Math.min(2, window.devicePixelRatio || 1);
