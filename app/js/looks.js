// Film looks and the WebGL renderer. The live view, the editor and the export all use the same shader,
// so what you see in the viewfinder is what you save.
export const PARAMS = ['light', 'contrast', 'warmth', 'color', 'fade', 'grain', 'corners', 'leak'];

// Values run from -1 to 1 (fade, grain, corners and leak from 0 to 1). shadow/high are colour tints.
export const FILMS = [
  { id: 'plain', name: 'Plain', label: '#d9dad5' },
  { id: 'sunday', name: 'Sunday', label: '#e3a83b', light: .08, contrast: -.06, warmth: .34, color: -.06, fade: .42, grain: .34, corners: .24, shadow: [.05, .02, -.03], high: [.05, .025, -.05] },
  { id: 'market', name: 'Market', label: '#cf4a32', light: .09, contrast: .2, warmth: .22, color: .3, fade: .06, grain: .14, corners: .16, shadow: [.02, 0, 0], high: [.03, .02, -.02] },
  { id: 'monsoon', name: 'Monsoon', label: '#3f7d74', contrast: .1, warmth: -.2, color: -.16, fade: .26, grain: .3, corners: .28, shadow: [-.05, .02, .04], high: [.02, .03, -.02] },
  { id: 'flash99', name: 'Flash 99', label: '#4f78b8', light: .16, contrast: .32, warmth: -.12, color: .12, fade: .04, grain: .26, corners: .42, shadow: [-.01, .0, .05], high: [.0, .015, .02] },
  { id: 'rosy', name: 'Rosy', label: '#dd8f97', light: .12, contrast: -.12, warmth: .1, color: -.08, fade: .3, grain: .2, corners: .1, shadow: [.05, .0, .03], high: [.04, .0, .01] },
  { id: 'expired', name: 'Expired', label: '#8b5a86', light: .05, contrast: .06, warmth: .16, color: -.12, fade: .4, grain: .55, corners: .35, leak: .75, shadow: [.05, -.02, .06], high: [.05, .03, -.05] },
  { id: 'silver', name: 'Silver', label: '#3a3b39', light: .04, contrast: .26, color: -1, fade: .14, grain: .5, corners: .3 },
];
export const film = id => FILMS.find(f => f.id === id) || FILMS[0];

export function mix(filmId, strength = 1, adjust = {}) {
  const f = film(filmId), out = {};
  for (const k of PARAMS) out[k] = (f[k] || 0) * strength + (adjust[k] || 0);
  for (const k of ['fade', 'grain', 'corners', 'leak']) out[k] = Math.max(0, Math.min(1, out[k]));
  out.color = Math.max(-1, Math.min(1, out.color));
  out.shadow = (f.shadow || [0, 0, 0]).map(v => v * strength);
  out.high = (f.high || [0, 0, 0]).map(v => v * strength);
  return out;
}

const VERT = `attribute vec2 p; varying vec2 v; void main(){ v = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FRAG = `precision highp float;
varying vec2 v; uniform sampler2D t; uniform vec4 crop; uniform float mirror, aspect, seed;
uniform float light, contrast, warmth, color, fade, grain, corners, leak; uniform vec3 shadow, high;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x), mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x), f.y); }
void main(){
  vec2 u = v; if(mirror>.5) u.x = 1.-u.x;
  vec3 c = texture2D(t, crop.xy + u*crop.zw).rgb;
  c *= pow(2., light*1.3);
  c *= vec3(1.+.2*warmth, 1.+.02*warmth, 1.-.24*warmth);
  c = mix(c, 1.-exp(-(c-.75)*4.)*.25, step(.75,c)*clamp(4.*(abs(light)+abs(warmth)+abs(contrast)),0.,1.));
  float k = 1.+contrast; c = (c-.46)*k+.46;
  float l = dot(c, vec3(.299,.587,.114));
  c = mix(vec3(l), c, 1.+color);
  float d = clamp(l,0.,1.);
  c += shadow*(1.-d)*(1.-d)*1.4 + high*d*1.2;
  c = mix(c, c*.8+.13, fade);
  vec2 q = (v-.5)*vec2(min(aspect,1.), min(1./aspect,1.))*2.;
  c *= 1.-corners*.75*smoothstep(.45,1.5,length(q));
  float s = v.x + .16*sin(v.y*5.+1.);
  vec3 glow = vec3(1.,.36,.1)*smoothstep(.36,0.,s) + vec3(1.,.7,.3)*smoothstep(.16,0.,s);
  c = 1.-(1.-clamp(c,0.,1.))*(1.-glow*leak*.85);
  vec2 g = v*vec2(aspect,1.)*(aspect>1.?900./aspect*1.15:900.)+seed*71.;
  float n = noise(mat2(.8,.6,-.6,.8)*g)*.6+noise(mat2(.39,.92,-.92,.39)*g*1.7+9.)*.4-.5;
  c += n*grain*.34*(1.-.55*d);
  gl_FragColor = vec4(clamp(c,0.,1.),1.);
}`;

export class Renderer {
  constructor(canvas = document.createElement('canvas')) {
    this.canvas = canvas;
    canvas.addEventListener('webglcontextlost', e => e.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => this.init());
    this.init();
  }
  init() {
    const gl = this.gl = this.canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('webgl');
    const make = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = this.prog = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(p, 'p');
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
    this.loc = {};
    for (const n of ['crop', 'mirror', 'aspect', 'seed', 'shadow', 'high', ...PARAMS]) this.loc[n] = gl.getUniformLocation(p, n);
    this.max = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096;
  }
  draw(source, w, h, look, { crop = [0, 0, 1, 1], mirror = false, seed = 0, upload = true } = {}) {
    const { gl, loc, canvas } = this;
    if (gl.isContextLost()) return canvas;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    if (upload) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    gl.uniform4fv(loc.crop, crop); gl.uniform1f(loc.mirror, mirror ? 1 : 0);
    gl.uniform1f(loc.aspect, w / h); gl.uniform1f(loc.seed, seed);
    for (const k of PARAMS) gl.uniform1f(loc[k], look[k]);
    gl.uniform3fv(loc.shadow, look.shadow); gl.uniform3fv(loc.high, look.high);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return canvas;
  }
}
