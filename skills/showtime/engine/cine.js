/*! Showtime Cine, a small deterministic film engine for WebGL2. MIT, Showtime by jimme.xyz.
 *
 * Every frame is a pure function of time. A scene function returns a camera, a backdrop and
 * nodes (panels, letters, swarms, lines). The engine evaluates it many times inside one
 * shutter interval and across the lens, so motion blur and depth of field are real.
 *
 * Space: pixels. Origin at the centre of the frame, x right, y DOWN, z towards the viewer.
 * At zoom 1 a node on the focus plane is drawn at its own size, like in CSS.
 */
(function () {
"use strict";

/* ---------------------------------------------------------------- time and motion */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, p) => Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * p) : a + (b - a) * p;
const ease = {
  linear: p => p,
  in: p => p * p * p, out: p => 1 - (1 - p) ** 3,
  inOut: p => p < .5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2,
  inExpo: p => p <= 0 ? 0 : 2 ** (10 * p - 10), outExpo: p => p >= 1 ? 1 : 1 - 2 ** (-10 * p),
  inOutExpo: p => p <= 0 ? 0 : p >= 1 ? 1 : p < .5 ? 2 ** (20 * p - 10) / 2 : (2 - 2 ** (10 - 20 * p)) / 2,
  inOutQuint: p => p < .5 ? 16 * p ** 5 : 1 - (2 - 2 * p) ** 5 / 2,
  smooth: p => p * p * p * (p * (6 * p - 15) + 10),
  back: p => 1 + 2.70158 * (p - 1) ** 3 + 1.70158 * (p - 1) ** 2,
};
const fnEase = e => typeof e === "function" ? e : ease[e || "smooth"] || fail(`unknown ease "${e}"`);
/** Progress 0..1 of t between a and b. */
const seg = (t, a, b, e = "smooth") => fnEase(e)(clamp((t - a) / Math.max(1e-6, b - a)));
/** Goes in at a..b and out again at c..d. */
const window_ = (t, a, b, c, d, e = "smooth") => seg(t, a, b, e) * (1 - seg(t, c, d, e));
/** Keyframes: [[time, value, easeIntoThisKey?], ...]. Values are numbers or arrays. */
const keys = (t, k) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t < k[i][0]) return mix(k[i - 1][1], k[i][1], seg(t, k[i - 1][0], k[i][0], k[i][2]));
  return k[k.length - 1][1];
};
/** Damped spring from 0 to 1, t seconds after release. hz = speed, damp < 1 overshoots. */
const spring = (t, hz = 3, damp = .55) => {
  if (t <= 0) return 0;
  const w = 2 * Math.PI * hz;
  if (damp >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const d = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * t) * (Math.cos(d * t) + damp * w / d * Math.sin(d * t));
};
/** Smooth path through points: [[x,y,z],...], p 0..1. */
const path = (pts, p) => {
  const n = pts.length - 1, u = clamp(p) * n, i = Math.min(n - 1, Math.floor(u)), f = u - i;
  const P = j => pts[clamp(j, 0, n)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
  return b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3));
};
const hash = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7 + 74.7) * 43758.5453; return x - Math.floor(x); };
const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
/** Even steps along a curve: curve(points) => (px along) => [x, y, degrees]. Feed it to kinetic({along}). */
const curve = (pts, n = 240) => {
  const q = []; let L = 0; for (let i = 0; i <= n; i++) { const p = path(pts, i / n); if (i) L += Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]); q.push([p[0], p[1], L]); }
  const f = s => { let i = 1; while (i < n && q[i][2] < s) i++; const a = q[i - 1], b = q[i], k = (s - a[2]) / Math.max(1e-6, b[2] - a[2]); return [mix(a[0], b[0], k), mix(a[1], b[1], k), Math.atan2(b[1] - a[1], b[0] - a[0]) / Math.PI * 180]; }; f.len = L; return f;
};
/** Smooth noise -1..1 over time, for handheld drift. */
const noise = (t, seed = 0) => { const i = Math.floor(t), f = ease.smooth(t - i); return mix(hash(i, seed), hash(i + 1, seed), f) * 2 - 1; };
/** Decaying shake after each hit time. Returns [x, y, roll]. */
const shake = (t, hits, amp = 14, decay = 7, hz = 13) => {
  let e = 0; for (const h of hits) if (t >= h) e += Math.exp(-(t - h) * decay);
  return [noise(t * hz, 1) * amp * e, noise(t * hz, 2) * amp * e, noise(t * hz, 3) * amp * e * .05];
};
/** Beat grid: b(8) is the time of beat 8. b.at(t) is the beat number at t. b.pulse(t) decays after each beat. */
const beats = (bpm, zero = 0) => {
  const s = 60 / bpm, b = n => zero + n * s;
  b.len = s; b.at = t => (t - zero) / s;
  b.pulse = (t, every = 1, decay = 6) => { const x = b.at(t) / every; return x < 0 ? 0 : Math.exp(-(x - Math.floor(x)) * every * s * decay); };
  return b;
};
/** Speed ramp: keyframes of source time, so action can rush, hang and snap. [[film, source, ease?], ...] */
const ramp = keys;

/* ---------------------------------------------------------------- small helpers */
function fail(m) { throw new Error("[cine] " + m); }
const srgb = c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
const colorCache = new Map(); let probe;
/** CSS colour to linear premultiplied-free rgba. */
function color(c) {
  if (Array.isArray(c)) return c.length === 4 ? c : [...c, 1];
  let v = colorCache.get(c); if (v) return v;
  probe = probe || new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  probe.fillStyle = "#010203"; probe.fillStyle = c;
  if (probe.fillStyle === "#010203" && c !== "#010203") fail(`"${c}" is not a colour`);
  probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  v = [srgb(d[0] / 255), srgb(d[1] / 255), srgb(d[2] / 255), d[3] / 255];
  colorCache.set(c, v); return v;
}
const I = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const xf = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
const D = Math.PI / 180;
/** Local transform of a node, angles in degrees. Order: move, rotate z y x, scale. */
function local(n) {
  const cx = Math.cos((n.rx || 0) * D), sx = Math.sin((n.rx || 0) * D), cy = Math.cos((n.ry || 0) * D), sy = Math.sin((n.ry || 0) * D), cz = Math.cos((n.rz || 0) * D), sz = Math.sin((n.rz || 0) * D);
  const s = n.scale == null ? 1 : n.scale, a = s * (n.sx == null ? 1 : n.sx), b = s * (n.sy == null ? 1 : n.sy);
  return [cz * cy * a, sz * cy * a, -sy * a, 0, (cz * sy * sx - sz * cx) * b, (sz * sy * sx + cz * cx) * b, cy * sx * b, 0,
    (cz * sy * cx + sz * sx) * s, (sz * sy * cx - cz * sx) * s, cy * cx * s, 0, n.x || 0, n.y || 0, n.z || 0, 1];
}
const FONT = (o) => `${o.style ? o.style + " " : ""}${o.weight || 600} ${o.size}px ${o.font || "sans-serif"}`;

/* ---------------------------------------------------------------- shaders */
const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec4 uCam;   // half width, half height, focal length px, camera distance
uniform mat4 uView;  // world to camera, target at the origin
uniform vec4 uLens;  // lens offset x, y, focus depth, aperture radius
uniform vec3 uJit;   // sub-pixel jitter in ndc, sqrt(samples)
`;
const PROJ = `
float gCoc;
vec4 project(vec3 c){            // c in camera space
  float d=uCam.w-c.z;
  gCoc=uCam.z*uLens.w*abs(1./uLens.z-1./max(d,1.))*1.8/uJit.z;
  c.xy+=uLens.xy*(d/uLens.z-1.);
  const float n=8.,f=60000.;
  return vec4(uCam.z*c.x/uCam.x+uJit.x*d,-uCam.z*c.y/uCam.y+uJit.y*d,(f+n)/(f-n)*d-2.*f*n/(f-n),d);
}`;
const LIN = `
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec4 texel(sampler2D s,vec2 uv,float bias){vec4 c=texture(s,uv,bias);if(c.a<.002)return vec4(0);c.rgb=lin(clamp(c.rgb/c.a,0.,1.));return c;}
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`;
const NOISE = `
float n1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*f*(f*(6.*f-15.)+10.);return mix(mix(mix(n1(i),n1(i+vec3(1,0,0)),f.x),mix(n1(i+vec3(0,1,0)),n1(i+vec3(1,1,0)),f.x),f.y),mix(mix(n1(i+vec3(0,0,1)),n1(i+vec3(1,0,1)),f.x),mix(n1(i+vec3(0,1,1)),n1(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n3(p);p=p*2.03+vec3(3.1,1.7,5.3);a*=.5;}return s;}
float fs(vec3 p){return n3(p)*.72+n3(p*2.1+vec3(4.7,1.3,8.1))*.28;}`;
/* A splash of ink: q = 1 at the final reach, p = growth. Returns coverage (>0 inside), paint height, colour mix, tip. */
const INK = `
vec4 splash(vec2 q,float p,float s){float r=length(q)+1e-4;vec2 d=q/r;
  vec2 wv=vec2(fb(vec3(q*2.4,s)),fb(vec3(q*2.4,s+7.)))-.5;float w=wv.x;d=normalize(q+wv*.7*smoothstep(.05,.55,r)+1e-4);vec3 k=vec3(d,s*.37);
  float ray=n3(k*2.1)*.6+pow(n3(k*6.+3.),2.)*.62+pow(n3(k*17.+7.),4.)*.9;
  float R=p*(.24+.62*ray)+w*.22*p;float cov=R-r;
  float fl=fb(vec3(d*6.+w*3.,r*2.6+s)),hue=fb(vec3(d*2.6+w*2.2,r*1.3+s+11.));
  for(int i=0;i<4;i++){float c=.03+.028*float(i);vec2 g=floor(q/c),o=vec2(n1(vec3(g,s+float(i))),n1(vec3(g,s+5.+float(i))));vec2 e=(g+.36+.28*o)*c;float er=length(e);
    float keep=step(.66+.26*er,n1(vec3(g,s+9.+float(i))))*step(er,p*1.05)*step(.2*p,er);vec2 v=q-e,u=e/max(er,1e-3);float al=dot(v,u),ac=dot(v,vec2(-u.y,u.x));
    float sz=c*(.03+.17*o.x*o.x);cov=max(cov,keep>0.?sz-length(vec2(al*(al<0.?.55:.8),ac)):-.05);}
  return vec4(cov,fl,hue,smoothstep(.0,.34*p,cov));}`;
const S = {
  quadV: HEAD + PROJ + `
layout(location=0) in vec2 aP; uniform mat4 uM; uniform vec4 uBox; // half size, pad, z
out vec2 vL; out float vC;
void main(){vec3 o=(uView*uM*vec4(0,0,uBox.w,1)).xyz;project(o);float px=max(uCam.w-o.z,1.)/uCam.z;
  float s=max(length(uM[0].xyz),1e-4);vec2 h=uBox.xy+uBox.z+(1.5+gCoc)*px/s;vL=aP*h;
  gl_Position=project((uView*uM*vec4(vL,uBox.w,1)).xyz);vC=gCoc;}`,
  quadF: HEAD + LIN + `
in vec2 vL; in float vC; out vec4 o;
uniform vec4 uBox,uUV,uCol,uWipe,uFx; uniform vec4 uKind; uniform sampler2D uTex; // uKind: mode, radius, blur, texture amount
void main(){vec2 h=uBox.xy;float r=min(uKind.y,min(h.x,h.y));float d=box(vL,h,r);float w=max(length(vec2(dFdx(d),dFdy(d))),1e-4);
  if(uKind.x>.5){float b=uKind.z;float a=pow(1.-smoothstep(-b,b,d),1.25);o=vec4(uCol.rgb*uCol.a*a,uCol.a*a);return;}
  float a=clamp(.5-d/(w*(1.+vC)),0.,1.);vec2 uv=vL/(2.*h)+.5;vec4 c=uCol;
  if(uKind.w>.5){vec4 t=texel(uTex,uUV.xy+clamp(uv,0.,1.)*uUV.zw,log2(1.+vC)+uKind.z);c=vec4(mix(t.rgb,uCol.rgb,uFx.z),t.a*uCol.a);}
  if(uWipe.w>0.){vec2 n=uWipe.xy;float m=dot(uv-.5,n)/(abs(n.x)+abs(n.y))+.5;a*=1.-smoothstep(uWipe.z*(1.+uWipe.w)-uWipe.w,uWipe.z*(1.+uWipe.w),m);}
  c.rgb*=uFx.x;if(uFx.y>-.5){float s=uv.x*.8+uv.y*.35-uFx.y*1.6+.2;c.rgb+=exp(-s*s*90.)*.5*uFx.w;}
  a*=c.a;o=vec4(c.rgb*a,a);}`,
  swarmV: HEAD + PROJ + `
layout(location=0) in vec2 aP;
layout(location=1) in vec3 a0; layout(location=2) in vec2 s0; layout(location=3) in vec4 c0;
layout(location=4) in vec3 b0; layout(location=5) in vec2 s1; layout(location=6) in vec4 c1;
layout(location=7) in vec4 aUV; layout(location=8) in vec2 aR; // delay, random
uniform mat4 uA,uB; uniform vec4 uP; uniform vec4 uArc; uniform vec4 uMix; uniform vec4 uAmt; uniform vec2 uShift; // uP: p, stagger, power, spin. uArc: xyz, swirl. uMix: texA texB roundA roundB
out vec2 vL; out vec2 vH; out vec2 vUV; out vec4 vCol; out float vC; out float vT; out float vR;
float hs(float n){return fract(sin(n*91.3458+aR.y*47.13)*47453.5453);}
void main(){float x=clamp(uP.x*(1.+uP.y)-aR.x*uP.y,0.,1.);float k=uP.z;
  float e=x<.5?.5*pow(2.*x,k):1.-.5*pow(2.-2.*x,k);float air=sin(3.14159265*e);
  vec2 hA=s0*.5*uAmt.x,hB=s1*.5*uAmt.x;vec2 h=mix(hA,hB,e);
  vec3 pc=mix((uA*vec4(a0,1)).xyz,(uB*vec4(b0,1)).xyz,e);
  vec3 q=(uView*vec4(pc,1)).xyz;project(q);float px=max(uCam.w-q.z,1.)/uCam.z;vec2 g=aP*(1.+(1.2+gCoc)*px/max(h,vec2(1e-3)));
  vec3 cA=mat3(uA)*vec3(g*hA,0),cB=mat3(uB)*vec3(g*hB,0),co=mix(cA,cB,e);
  float an=air*uP.w*(hs(1.)-.5)*6.2831853;vec3 ax=normalize(vec3(hs(2.),hs(3.),hs(4.))-.5+1e-3);
  co=co*cos(an)+cross(ax,co)*sin(an)+ax*dot(ax,co)*(1.-cos(an));
  float ph=hs(5.)*6.2831853+e*3.;
  pc+=air*(uArc.xyz*(.35+hs(6.)*1.3)+uArc.w*(.3+hs(7.))*vec3(cos(ph),sin(ph),sin(ph*1.7)));
  gl_Position=project((uView*vec4(pc+co,1)).xyz);vC=gCoc;vL=g*h;vH=h;vUV=aUV.xy+uShift+(clamp(g,-1.,1.)*.5+.5)*aUV.zw;
  vCol=mix(c0,c1,e);vT=mix(uMix.x,uMix.y,e);vR=mix(uMix.z,uMix.w,e);}`,
  swarmF: HEAD + LIN + `
in vec2 vL,vH,vUV; in vec4 vCol; in float vC,vT,vR; out vec4 o; uniform sampler2D uTex; uniform vec4 uAmt; // size, opacity, emit
void main(){float d=box(vL,vH,vR*min(vH.x,vH.y));float w=max(length(vec2(dFdx(d),dFdy(d))),1e-4);float a=clamp(.5-d/(w*(1.+vC)),0.,1.);
  vec4 c=vCol;if(vT>.001){vec4 t=texel(uTex,vUV,log2(1.+vC));c=mix(vCol,t,vT);}a*=c.a*uAmt.y;o=vec4(c.rgb*uAmt.z*a,a);}`,
  meshV: HEAD + PROJ + NOISE + `
layout(location=0) in vec2 aP; uniform mat4 uM; uniform vec4 uS0,uS1,uK,uWave; // uK: kindA kindB morph waveKind. uWave: amp size phase -
out vec3 vN,vP,vO; out vec2 vUV;
vec3 shape(float k,vec4 a,vec2 u){
  if(k<.5){if(abs(a.z)<.001)return vec3((u.x-.5)*a.x,(u.y-.5)*a.y,0);float R=a.x/a.z,t=(u.x-.5)*a.z;return vec3(R*sin(t),(u.y-.5)*a.y,R*cos(t)-R*(1.-a.w));}
  float t=(u.x-.5)*6.2831853;
  if(k<1.5){float f=(u.y-.5)*3.14159265;t*=a.y;return a.x*vec3(cos(f)*sin(t),sin(f),cos(f)*cos(t));}
  float f=(u.y-.5)*6.2831853;return vec3((a.x+a.y*cos(f))*sin(t),a.y*sin(f),(a.x+a.y*cos(f))*cos(t));}
vec3 base(vec2 u){return mix(shape(uK.x,uS0,u),shape(uK.y,uS1,u),uK.z);}
vec3 nrm(vec3 a,vec3 b,vec3 c){vec3 n=cross(c-a,b-a);return n/max(length(n),1e-6);}
vec3 bent(vec2 u){vec3 p=base(u);if(uWave.x==0.)return p;const float e=.004;vec3 n=nrm(p,base(u+vec2(e,0)),base(u+vec2(0,e)));vec3 q=p/uWave.y;float w;
  if(uK.w<.5)w=fs(q+vec3(0,0,uWave.z))*2.-1.;
  else if(uK.w<1.5)w=sin((length(p.xy)/uWave.y-uWave.z)*6.2831853);
  else {float o=fs(vec3(q.x*.6,q.y*.35,uWave.z*.5));w=sin((q.x+o*1.6+q.y*.15+uWave.z*.3)*6.2831853)*.75+sin((q.x*2.3+o*3.)*6.2831853)*.25;}
  return p+n*w*uWave.x;}
void main(){vec2 u=aP;if(uK.x>.5&&uK.x<1.5)u.y=clamp(u.y,.002,.998);const float e=.004;vec3 p=bent(u);vec3 n=nrm(p,bent(u+vec2(e,0)),bent(u+vec2(0,e)));
  vO=base(u);vN=mat3(uView)*mat3(uM)*n;vP=(uView*uM*vec4(p,1)).xyz;vUV=aP;gl_Position=project(vP);}`,
  meshF: HEAD + NOISE + `
in vec3 vN,vP,vO; in vec2 vUV; out vec4 o;
uniform sampler2D uTex,uBack; uniform vec4 uCol,uMat,uLight,uRim,uUV,uOp,uHot; uniform vec2 uRes; uniform vec4 uCut; // uMat: kind gloss ambient emit. uOp: opacity texture time refraction. uCut: p size seed glow
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 env(vec3 r){float s=smoothstep(.55,.92,-r.y)*1.1+exp(-pow((r.x+.62)/.1,2.))*smoothstep(-.7,.2,-r.y)*1.5+exp(-pow((r.x-.8)/.05,2.))*.8+smoothstep(.75,1.,r.y)*.12;return vec3(s)*vec3(.95,.98,1.05);}
void main(){vec3 N=normalize(vN),V=normalize(vec3(0,0,uCam.w)-vP);float side=dot(N,V);if(side<0.)N=-N;float nv=clamp(abs(side),0.,1.),f=pow(1.-nv,3.);
  vec3 L=normalize(mat3(uView)*uLight.xyz),R=reflect(-V,N);float edge=0.;
  if(uCut.x>0.){float x=clamp((fb(vO/uCut.y+uCut.z)-.22)/.56,0.,1.),k=uCut.x*1.04;if(x<k)discard;edge=exp(-pow((x-k)/.03,2.))*uCut.w;}
  vec4 c=uCol;if(uOp.y>.5){vec2 q=uUV.xy+vUV*uUV.zw;vec4 t=textureGrad(uTex,fract(q),dFdx(q),dFdy(q));c=vec4(t.a>.002?lin(t.rgb/t.a):vec3(0),t.a)*vec4(uCol.rgb,uCol.a);}
  float a=c.a*uOp.x;vec3 g=c.rgb;int k=int(uMat.x+.5);
  if(k==1){vec2 s=gl_FragCoord.xy/vec2(textureSize(uBack,0)),d=vec2(-N.x,N.y)*uOp.w*(1.-nv*nv);vec3 b=vec3(texture(uBack,s+d).r,texture(uBack,s+d*1.06).g,texture(uBack,s+d*1.12).b);
    g=b*mix(vec3(1),uCol.rgb,.55)*(1.-f*.5)+env(R)*(.1+.9*f)*uMat.y+uRim.rgb*f*uRim.a;o=vec4(g*uMat.w*uOp.x,uOp.x);return;}
  if(k==2){float th=1.3+vO.y/max(length(vO),1.)*.7+fb(vO/uCut.y*1.7+vec3(0,uOp.z*.25,uOp.z*.1))*1.9;vec3 ir=.5+.5*cos(6.2831853*(th*vec3(1.,1.22,1.5)*(.55+.45*nv)+vec3(0,.05,.12)));
    g=ir*ir*(.1+1.1*pow(1.-nv,1.6))*uCol.rgb+env(R)*(.12+f)*uMat.y+edge*uHot.rgb;float w=(.04+.3*f)*uOp.x;o=vec4(g*uMat.w*uOp.x,w);return;}
  if(k==3){vec3 q=vO/uCut.y;float t=uOp.z,w=fb(q*2.+t*.15),n=fb(q*6.+w*3.+vec3(0,0,t*.3)),m=pow(n3(q*3.+w*2.),3.);float h=clamp(n*1.5+m*.9-.15,0.,1.4);
    g=mix(uCol.rgb*.35,uCol.rgb,smoothstep(.15,.6,h));g=mix(g,uHot.rgb,smoothstep(.62,1.15,h));g*=(.45+.75*nv)*(1.+f*.6);o=vec4(g*uMat.w*a,a);return;}
  float d=max(dot(N,L),0.),lit=uMat.z+(1.-uMat.z)*d;g*=mix(1.,lit,uLight.w);
  if(k==4){float sh=pow(clamp(1.-abs(dot(N,normalize(L+vec3(0,1,.4)))),0.,1.),5.);g+=uCol.rgb*sh*.7*uMat.y+vec3(1)*pow(max(dot(R,L),0.),18.)*.35*uMat.y;}
  else g+=(vec3(pow(max(dot(R,L),0.),70.))*.9+env(R)*(.04+f)*.5)*uMat.y;
  g+=uRim.rgb*uRim.a*pow(1.-nv,2.2)*mix(1.,.15+.85*smoothstep(-.35,.5,dot(N,L)),uLight.w)+edge*uHot.rgb;o=vec4(g*uMat.w*a,a);}`,
  blockV: HEAD + PROJ + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec3 a0; layout(location=3) in vec3 s0; layout(location=4) in vec4 c0;
layout(location=5) in vec3 a1; layout(location=6) in vec3 s1; layout(location=7) in vec4 c1; layout(location=8) in vec2 aR; // delay, random
uniform mat4 uM; uniform vec4 uP; uniform vec4 uArc; // uP: p, stagger, power, size
out vec3 vN,vW; out vec2 vF,vH; out vec4 vC; out vec3 vI; // face px, face half size, colour, (height above the foot, random, distance)
void main(){float x=clamp(uP.x*(1.+uP.y)-aR.x*uP.y,0.,1.),k=uP.z;float e=x<.5?.5*pow(2.*x,k):1.-.5*pow(2.-2.*x,k);
  vec3 h=mix(s0,s1,e)*.5*uP.w,p=mix(a0,a1,e)+sin(3.14159265*e)*uArc.xyz*(.4+aR.y*1.2);vec3 l=aP*h,q=(uView*uM*vec4(p+l,1)).xyz;
  if(abs(aN.x)>.5){vF=l.zy;vH=h.zy;}else if(abs(aN.y)>.5){vF=l.xz;vH=h.xz;}else{vF=l.xy;vH=h.xy;}
  vN=aN;vW=mat3(uM)*aN;vC=mix(c0,c1,e);if(min(h.x,min(h.y,h.z))<.01)vC.a=0.;gl_Position=project(q);vI=vec3(h.y-l.y,aR.y,uCam.w-q.z);}`,
  blockF: HEAD + LIN + `
in vec3 vN,vW; in vec2 vF,vH; in vec4 vC; in vec3 vI; out vec4 o;
uniform vec4 uLight,uAmt,uTop,uEdge,uPane,uGlass,uFog,uFar; // uLight: xyz ambient. uAmt: opacity emit foot edge-width. uPane: w h share seed. uFog: rgb amount, uFar: near far
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){if(vC.a<.004)discard;vec3 N=normalize(vW),g=vC.rgb;bool top=vN.y<-.5,side=abs(vN.y)<.5;
  if(top)g=mix(g,uTop.rgb,uTop.a);
  float lit=uLight.w+(1.-uLight.w)*max(dot(N,normalize(uLight.xyz)),0.);
  if(side)lit*=mix(1.-uAmt.z,1.,smoothstep(0.,1.,clamp(vI.x/140.,0.,1.)));vec3 add=vec3(0);
  if(side&&uPane.x>0.){vec2 n=max(floor(2.*vH/uPane.xy),1.),c=(vF+vH)/(2.*vH)*n,i=floor(c),f=abs(fract(c)-.5);float w=max(fwidth(c.x),fwidth(c.y)),b=smoothstep(.31+w*.5,.31-w*.5,f.x)*smoothstep(.33+w*.5,.33-w*.5,f.y);b=mix(b,.4,smoothstep(.5,1.6,w));
    float on=step(1.-uPane.z,hs(i+floor(vI.y*917.)+vec2(vN.x*3.+vN.z,uPane.w)));g=mix(g,g*.45,b*(1.-on)*.8);add=uGlass.rgb*uGlass.a*b*on;}
  if(uAmt.w>0.){vec2 d=vH-abs(vF);float m=min(d.x,d.y),w=max(fwidth(vF.x),fwidth(vF.y));add+=uEdge.rgb*uEdge.a*(1.-smoothstep(uAmt.w-w*.5,uAmt.w+w,m));}
  vec3 r=(g*lit+add)*uAmt.y;r=mix(r,uFog.rgb,uFog.a*smoothstep(uFar.x,uFar.y,vI.z));float a=vC.a*uAmt.x;o=vec4(r*a,a);}`,
  inkF: HEAD + NOISE + INK + `
in vec2 vL; in float vC; out vec4 o; uniform vec4 uBox,uInk; uniform vec3 uC[4]; uniform vec4 uAmt; // uInk: p seed relief -
void main(){vec2 q=vL/min(uBox.x,uBox.y);vec4 k=splash(q,uInk.x,uInk.y);float w=max(length(vec2(dFdx(q.x),dFdy(q.y))),1e-5),a=clamp(.5+k.x/(w*(1.+vC)),0.,1.)*uAmt.x;if(a<=0.){o=vec4(0);return;}
  float t=smoothstep(.44,.56,k.z),u=smoothstep(.55,.62,k.z+.25*(1.-k.w)-.08);vec3 c=mix(uC[0],uC[1],t);c=mix(c,uC[2],u);c=mix(c,uC[3],smoothstep(.62,.7,k.y)*.55);
  vec2 g=vec2(dFdx(k.y),dFdy(k.y))/max(length(vec2(dFdx(q.x),dFdy(q.y))),1e-5);float s=clamp(dot(g,vec2(-.6,.8))*.13*uInk.z,-1.,1.);
  c*=1.+s*.8;c+=pow(max(s,0.),2.)*.55*uInk.z;c*=.8+.35*smoothstep(0.,.06,k.x);o=vec4(c*uAmt.y*a,a);}`,
  glowF: HEAD + NOISE + `
in vec2 vL; in float vC; out vec4 o; uniform vec4 uBox,uCol,uGl; uniform vec4 uAmt; // uGl: radius, rays, falloff, time
void main(){float r=length(vL),R=uGl.x;vec2 d=vL/max(r,1e-3);float x=max(r-R,0.)/max(min(uBox.x,uBox.y)-R,1.);
  float ray=pow(fb(vec3(d*2.3,uGl.w*.05+x*.25)),2.)*2.4*(.35+1.3*pow(n3(vec3(d*22.,uGl.w*.08+x*.6)),2.));
  float g=exp(-x*uGl.z)*mix(1.,ray*1.7,uGl.y)*pow(max(1.-x,0.),1.5);g+=exp(-pow((r-R)/max(R*.012,1.5),2.))*.9*step(.5,R);g*=smoothstep(R-2.,R+1.,r+.001);
  o=vec4(uCol.rgb*g*uAmt.x*uAmt.y*uCol.a,0);}`,
  lineV: HEAD + PROJ + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aD; layout(location=2) in vec2 aS; uniform mat4 uM; uniform float uW; out vec2 vS; out float vW;
void main(){vec3 c=(uView*uM*vec4(aP,1)).xyz,d=mat3(uView)*mat3(uM)*aD;vec2 n=normalize(vec2(-d.y,d.x)+1e-6);project(c);
  float px=max(uCam.w-c.z,1.)/uCam.z;vW=uW*.5;float w=uW*.5+(1.+gCoc)*px;c.xy+=n*w*aS.x;vS=vec2(aS.x*w,aS.y);gl_Position=project(c);}`,
  lineF: HEAD + `in vec2 vS; in float vW; out vec4 o; uniform vec4 uCol; uniform vec4 uRun; // from, to, taper, emit
void main(){float d=abs(vS.x)-vW;float a=clamp(.5-d/max(fwidth(vS.x),1e-4),0.,1.);float u=(vS.y-uRun.x)/max(uRun.y-uRun.x,1e-4);
  a*=step(0.,u)*step(u,1.)*mix(1.,u*u,uRun.z)*uCol.a;o=vec4(uCol.rgb*uRun.w*a,a);}`,
  fullV: `#version 300 es
layout(location=0) in vec2 aP; out vec2 uv; void main(){uv=aP*.5+.5;gl_Position=vec4(aP,0,1);}`,
  bgF: `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform vec3 uTop,uBot; uniform vec4 uL[6],uLC[6]; uniform vec2 uRes; uniform float uAng;
void main(){vec2 p=(uv-.5)*vec2(uRes.x,-uRes.y);vec2 n=vec2(sin(uAng),cos(uAng));float g=dot(p,n)/(abs(n.x)*uRes.x+abs(n.y)*uRes.y)+.5;
  vec3 c=mix(uTop,uBot,smoothstep(0.,1.,g));for(int i=0;i<6;i++){vec2 q=(p-uL[i].xy)/max(uL[i].z,1.);c=mix(c,uLC[i].rgb,uLC[i].a*exp(-dot(q,q)*2.2));}o=vec4(c,1);}`,
  addF: `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uA; uniform float uK; void main(){o=texture(uA,uv)*uK;}`,
  mixF: `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uA,uB; uniform vec4 uT,uU; uniform vec2 uRes; uniform vec3 uEdge; uniform float uN; // uT: type p soft angle, uU: centre, seed, width. uN: cells or bands
` + NOISE + INK + `
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7))+uU.z)*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
vec3 zoom(sampler2D s,vec2 c,float a,float b){vec3 r=vec3(0);for(int i=0;i<24;i++){float k=mix(a,b,(float(i)+.5)/24.);r+=texture(s,clamp(c+(uv-c)*k,.001,.999)).rgb;}return r/24.;}
void main(){float p=uT.y,m=0.;int ty=int(uT.x+.5);vec2 c=vec2(uU.x/uRes.x+.5,.5-uU.y/uRes.y),q=(uv-c)*uRes;vec3 A=texture(uA,uv).rgb,B=texture(uB,uv).rgb;
  float s=max(uT.z,.0005),band=0.;
  if(ty==1){vec2 n=vec2(cos(uT.w),-sin(uT.w));float x=dot(uv-.5,n)/(abs(n.x)+abs(n.y))+.5;m=1.-smoothstep(p*(1.+s)-s,p*(1.+s),x);band=exp(-pow((x-p*(1.+s)+s*.5)/.02,2.));}
  else if(ty==2){float R=length(max(abs(c),abs(1.-c))*uRes)*(1.+s);float x=length(q)/R;m=1.-smoothstep(p*(1.+s)-s,p*(1.+s),x);band=exp(-pow((x-p*(1.+s)+s*.5)/.012,2.));}
  else if(ty==3){float x=vn(uv*uRes/180.)*.6+vn(uv*uRes/60.)*.3+vn(uv*uRes/18.)*.1;x=clamp((x-.2)/.6,0.,1.);m=1.-smoothstep(p*(1.+s)-s,p*(1.+s),x);band=exp(-pow((x-p*(1.+s)+s*.5)/.03,2.))*step(.001,p);}
  else if(ty==4){float z=p*p*p,y=1.-pow(1.-p,3.);A=zoom(uA,c,1.-z*.55,1.-z*.75);B=zoom(uB,c,1.9-.9*y,1.+(1.-y)*.45);m=smoothstep(.32,.68,p);}
  else if(ty==5){float x=(uv.x-.5)*cos(uT.w)+(uv.y-.5)*sin(uT.w)+.5;float l=exp(-pow((x-mix(-.5,1.5,p))/.42,2.));m=smoothstep(.35,.65,p);band=l*1.5*sin(3.14159*p);}
  else if(ty==6){float a=sin(3.14159*p);vec2 g=vec2(floor(uv.y*mix(9.,34.,h(vec2(floor(p*9.),3.)))),floor(p*14.));float r=h(g);float sh=(r-.5)*a*.35*step(.45,h(g+7.));vec2 e=vec2(.012*a,0);
    vec2 u2=vec2(fract(uv.x+sh),uv.y);A=vec3(texture(uA,u2+e).r,texture(uA,u2).g,texture(uA,u2-e).b);B=vec3(texture(uB,u2+e).r,texture(uB,u2).g,texture(uB,u2-e).b);m=step(1.-p,h(g+3.)*.9+.05);if(p>=.999)m=1.;}
  else if(ty==7){m=step(.5,p);band=pow(sin(3.14159*p),2.)*3.;}
  else if(ty==8){float g=1.-abs(2.*p-1.);float z=max(1.,exp2(floor(g*log2(uRes.x/uN)+.5)));vec2 u2=(floor((uv*uRes-c*uRes)/z)+.5)*z/uRes+c;u2=z<1.5?uv:clamp(u2,.001,.999);A=textureLod(uA,u2,0.).rgb;B=textureLod(uB,u2,0.).rgb;m=step(.5,p);}
  else if(ty==9){vec2 n=vec2(cos(uT.w),-sin(uT.w)),v=vec2(-n.y,n.x);float x=dot(q,n),y=dot(q,v),L=uRes.x*abs(n.x)+uRes.y*abs(n.y);float e=p*p*p;float wob=(fb(vec3(y/420.,uU.z,0.))-.5)*140.+sin(y/uRes.x*4.+uU.z)*26.;
    float o2=e*L*.72+smoothstep(0.,.12,p)*uN,sd=sign(x-wob);float gap=o2-abs(x-wob);vec2 u2=uv-n*sd*o2/uRes;A=texture(uA,clamp(u2,.001,.999)).rgb;B=zoom(uB,c,1.-.12*(1.-p),1.-.12*(1.-p));B*=1.-.45*(1.-p)*exp(-max(gap,0.)/46.);m=smoothstep(-1.,1.,gap)*step(1e-4,p);band=exp(-pow(gap/2.2,2.));}
  else if(ty==10){vec2 n=vec2(cos(uT.w),-sin(uT.w));bool hz=abs(n.x)>.5;float id=floor((hz?uv.y:uv.x)*uN);float lag=h(vec2(id,2.))*.42;float x=clamp((p*1.42-lag),0.,1.);float e=x<.5?8.*x*x*x*x:1.-8.*pow(1.-x,4.);float sp=x<.5?32.*x*x*x:32.*pow(1.-x,3.);float dir=mod(id,2.)<1.?1.:-1.;if(uT.z>.5)dir=1.;
    vec3 r=vec3(0);for(int i=0;i<24;i++){float k=e+((float(i)+h(uv*917.))/24.-.5)*sp*.05;vec2 u2=uv+n*dir*k;float s1=hz?u2.x:u2.y;r+=(s1>=0.&&s1<=1.)?texture(uA,u2).rgb:texture(uB,fract(u2)).rgb;}A=B=r/24.;}
  else if(ty==11){float R=length(max(c,1.-c)*uRes);vec2 k2=q/min(uRes.x,uRes.y)*2.;float g=p*p*(3.-2.*p)*R/min(uRes.x,uRes.y)*9.;vec4 k=splash(k2/max(1.,g*.55),min(g,1.8),uU.z);float full=smoothstep(.72,1.,p);float ed=smoothstep(-.004,.004,k.x);
    vec3 pt=uEdge*(.45+.9*smoothstep(.3,.7,k.y))*mix(1.,.55,smoothstep(.45,.6,k.z));A=mix(A,mix(A,pt,min(uU.w,1.)),ed);m=max(smoothstep(.1,.13,k.x-.05+.12*k.y),full);} // paint first, the new picture behind it
  else if(ty==12){vec2 n=vec2(cos(uT.w),-sin(uT.w));float z=uRes.x/uN;vec2 g=floor(q/z),l=fract(q/z)-.5;float o2=dot(g*z/uRes,n)/(abs(n.x)+abs(n.y))+.5;float x=clamp((p*1.5-(o2*.8+h(g)*.2)*1.05)/.4,0.,1.);m=step(max(abs(l.x),abs(l.y)),.5*x+(x>=1.?.01:0.))*step(1e-4,x);band=(1.-x)*m*step(.001,x);}
  else if(ty==13){vec2 n=vec2(cos(uT.w),-sin(uT.w));float e=p<.5?8.*p*p*p*p:1.-8.*pow(1.-p,4.),sp=p<.5?32.*p*p*p:32.*pow(1.-p,3.);vec3 r=vec3(0);for(int i=0;i<40;i++){float k=e+((float(i)+h(uv*917.))/40.-.5)*sp*.09;vec2 u2=uv+n*k;bool in1=u2.x>=0.&&u2.x<=1.&&u2.y>=0.&&u2.y<=1.;r+=in1?texture(uA,u2).rgb:texture(uB,fract(u2)).rgb;}A=B=r/40.;}
  else if(ty==14){float R=length(max(abs(c),abs(1.-c))*uRes)+260.;float x=length(q)-p*R;float w=exp(-pow(x/95.,2.));vec2 dv=normalize(q+1e-4)*w*.055*sin(x/34.);A=texture(uA,clamp(uv+dv,.001,.999)).rgb;B=texture(uB,clamp(uv+dv,.001,.999)).rgb;m=smoothstep(8.,-8.,x);band=w*.12*smoothstep(0.,.25,p)+exp(-pow(x/6.,2.))*.35;}
  else m=p;
  o=vec4(mix(A,B,m)+uEdge*band*uU.w,1);}`,
  brightF: `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uA; uniform float uK; void main(){vec3 c=min(texture(uA,uv).rgb,vec3(24.));float l=max(c.r,max(c.g,c.b));o=vec4(c*max(l-uK,0.)/max(l,1e-4),1);}`,
  blurF: `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uA; uniform vec2 uD; uniform float uK;
void main(){vec3 c=texture(uA,uv).rgb*.227;float w[3]=float[3](.194,.121,.071);for(int i=0;i<3;i++){vec2 d=uD*(float(i)*1.6+1.4);c+=(texture(uA,uv+d).rgb+texture(uA,uv-d).rgb)*w[i];}o=vec4(c*uK,1);}`,
  postF: `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uA,uG,uS; uniform vec2 uRes; uniform vec4 uF1,uF2,uF3,uF4; uniform vec4 uFade,uTint;
// F1 bloom streak aberration vignette, F2 grain exposure zoomBlur bars, F3 contrast saturation distort frame, F4 blur centre x y
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 enc(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
vec3 get(vec2 p){vec2 q=p-.5;float r=dot(q,q);p=.5+q*(1.+uF3.z*r);vec2 a=q*r*uF1.z*.06;
  return vec3(texture(uA,p+a).r,texture(uA,p).g,texture(uA,p-a).b);}
void main(){vec3 c;if(uF2.z>.001){c=vec3(0);vec2 z=vec2(uF4.x/uRes.x+.5,.5-uF4.y/uRes.y);float j=h(gl_FragCoord.xy);for(int i=0;i<20;i++){c+=get(z+(uv-z)*(1.-uF2.z*(float(i)+j)/20.));}c/=20.;}else c=get(uv);
  c+=texture(uG,uv).rgb*uF1.x+texture(uS,uv).rgb*uF1.y;c*=uF2.y;c*=uTint.rgb;
  float l=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(l),c,uF3.y),0.);if(uF3.x!=1.)c=pow(c/.18,vec3(uF3.x))*.18;
  vec2 q=(uv-.5)*vec2(1.,uRes.y/uRes.x)*1.25;c*=1.-uF1.w*smoothstep(.12,.62,length(q));
  c=mix(c,uFade.rgb,uFade.a);vec3 e=enc(c);float n=h(gl_FragCoord.xy+fract(uF3.w*.6180339)*917.)+h(gl_FragCoord.yx+fract(uF3.w*.7548776)*613.)-1.;
  float L=dot(e,vec3(.3,.6,.1));e+=n*(uF2.x*.09*(1.-abs(L*2.-1.)*.75)+.6/255.);if(uF2.w>0.&&abs(uv.y-.5)>.5-uF2.w)e=vec3(0);o=vec4(e,1);}`,
};
const VIA = { fade: 0, wipe: 1, iris: 2, dissolve: 3, zoom: 4, leak: 5, glitch: 6, flash: 7, pixel: 8, seam: 9, bands: 10, ink: 11, cells: 12, whip: 13, ripple: 14 };

/* ---------------------------------------------------------------- the engine */
function create(canvas, opt = {}) {
  // Scenes are always written in W x H. SS is how many real pixels go in one of those: a 4K render (a HyperFrames render at device ratio 2) draws every shot at twice the size, same picture.
  const W = canvas.width, H = canvas.height, FPS = opt.fps || 60, SS = Math.max(1, Math.round(opt.scale || (navigator.webdriver ? devicePixelRatio : 1) || 1)), PW = W * SS, PH = H * SS; if (SS > 1) { canvas.width = PW; canvas.height = PH; }
  const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, alpha: false });
  if (!gl) fail("WebGL2 is not available in this browser");
  gl.getExtension("EXT_color_buffer_float") || fail("float render targets are not available");
  const F32 = !!gl.getExtension("EXT_float_blend"), aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const cfg = { samples: opt.samples || 16, maxSamples: opt.maxSamples || 96, shutter: opt.shutter == null ? .5 : opt.shutter };
  const q = new URLSearchParams(location.search).get("samples") || window.CINE_SAMPLES; if (q) cfg.samples = cfg.maxSamples = +q;
  const waits = [], live = [], stats = { samples: 0, nodes: 0 };

  function prog(v, f) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) fail("shader: " + gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) fail("program: " + gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n.replace("[0]", "")] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  const P = { quad: prog(S.quadV, S.quadF), swarm: prog(S.swarmV, S.swarmF), line: prog(S.lineV, S.lineF), mesh: prog(S.meshV, S.meshF), block: prog(S.blockV, S.blockF), ink: prog(S.quadV, S.inkF), glow: prog(S.quadV, S.glowF) };
  for (const k of ["bg", "add", "mix", "bright", "blur", "post"]) P[k] = prog(S.fullV, S[k + "F"]);
  const unit = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, unit); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  function target(w, h, fmt) {
    const tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    const f = fmt === gl.RGBA32F ? gl.NEAREST : gl.LINEAR;
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fb, w, h };
  }
  const one = target(PW, PH, gl.RGBA16F), acc = target(PW, PH, F32 ? gl.RGBA32F : gl.RGBA16F), sA = target(PW, PH, gl.RGBA16F), sB = target(PW, PH, gl.RGBA16F), sC = target(PW, PH, gl.RGBA16F), base = SS > 1 ? target(W, H, gl.RGBA16F) : null; // base: glow is measured at W x H, so it is the same size in every resolution
  const depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, PW, PH); gl.bindFramebuffer(gl.FRAMEBUFFER, one.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  const grab = target(PW, PH, gl.RGBA16F); // copy of the picture so far, for glass
  const NX = 180, NY = 90, gridVao = gl.createVertexArray(), gridN = NX * NY * 6; gl.bindVertexArray(gridVao); {
    const v = new Float32Array((NX + 1) * (NY + 1) * 2), e = new Uint16Array(gridN); let k = 0; for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) { v[k++] = x / NX; v[k++] = y / NY; } k = 0; for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const a = y * (NX + 1) + x, b = a + NX + 1; e.set([a, b, a + 1, a + 1, b, b + 1], k); k += 6; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, e, gl.STATIC_DRAW); gl.bindVertexArray(null);
  }
  const chain = []; for (let i = 1; i <= 6; i++) chain.push([target(Math.max(2, W >> i), Math.max(2, H >> i), gl.RGBA16F), target(Math.max(2, W >> i), Math.max(2, H >> i), gl.RGBA16F)]);
  const st = [target(W >> 2, H >> 2, gl.RGBA16F), target(W >> 2, H >> 2, gl.RGBA16F)];
  const bind = (unitNo, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unitNo); };
  const into = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, w || (t ? t.w : PW), h || (t ? t.h : PH)); };
  const full = () => { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  const setCol = (l, c, a = 1) => gl.uniform4f(l, c[0], c[1], c[2], c[3] * a);

  const blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

  /* ---- textures */
  function upload(T, src) {
    gl.bindTexture(gl.TEXTURE_2D, T.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  /** A drawing: draw(ctx, t) in CSS pixels. res = texture pixels per CSS pixel. live = redraw every frame. */
  function layer(w, h, draw, o = {}) {
    const res = o.res || 2, c = new OffscreenCanvas(Math.ceil(w * res), Math.ceil(h * res));
    if (Math.max(c.width, c.height) > 8192) fail(`layer ${w}x${h} at res ${res} is larger than 8192 px; lower res or split it`);
    const T = { tex: gl.createTexture(), w, h, canvas: c, res };
    T.paint = t => { const x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(res, 0, 0, res, 0, 0); x.textBaseline = "alphabetic"; draw(x, t); upload(T, c); };
    T.paint(0); if (o.live) { T.key = o.key; T.last = null; live.push(T); } return T;
  }
  /** An image or screenshot. Size is known after `await cine.ready()`. */
  function image(url, o = {}) {
    const T = { tex: gl.createTexture(), w: o.w || 1, h: o.h || 1 };
    waits.push((async () => {
      const im = new Image(); im.src = url; try { await im.decode(); } catch (e) { fail(`image ${url} did not load`); }
      const w = im.naturalWidth || o.w, h = im.naturalHeight || o.h; T.w = o.w || w; T.h = o.h || T.w * h / w; const c = new OffscreenCanvas(w, h); c.getContext("2d").drawImage(im, 0, 0, w, h); T.canvas = c; T.res = w / T.w; upload(T, c);
    })()); return T;
  }
  /** Moving pictures: a sheet made by scripts/reel.py, one clip per row, one frame per column. clip(row, t) gives uv for a panel or mesh; shift(t) moves every tile of a swarm. */
  function reel(url, o) {
    const T = image(url), { clips, frames, fps = 12 } = o, f = t => { const k = Math.floor(Math.max(0, t) * fps) % (2 * frames - 2); return k < frames ? k : 2 * frames - 2 - k; }; // plays back and forth: no jump at the loop
    return Object.assign(T, { clips, frames, tile: i => [0, (i % clips) / clips, 1 / frames, 1 / clips], clip: (i, t) => [f(t) / frames, (i % clips) / clips, 1 / frames, 1 / clips], shift: t => [f(t) / frames, 0] });
  }
  const b64 = async u => { const r = await fetch(u); if (!r.ok) fail(`${u} did not load (${r.status})`); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  /** Real HTML and CSS as a panel. css: string. fonts: [{family, url, weight}]. Images must be data: URLs. */
  function html(markup, w, h, o = {}) {
    const T = { tex: gl.createTexture(), w, h }, res = o.res || 2;
    waits.push((async () => {
      const faces = await Promise.all((o.fonts || opt.fonts || []).map(async f => `@font-face{font-family:"${f.family}";font-weight:${f.weight || 400};font-style:${f.style || "normal"};src:url(data:font/woff2;base64,${await b64(f.url)})}`));
      const d = new DOMParser().parseFromString(markup, "text/html").body; d.querySelectorAll("script,iframe,object,embed").forEach(n => n.remove()); // inert document: nothing in the markup runs
      const body = [...d.childNodes].map(n => new XMLSerializer().serializeToString(n)).join("");
      const css = (faces.join("") + (o.css || "")).replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * res}" height="${h * res}" viewBox="0 0 ${w} ${h}"><foreignObject width="${w}" height="${h}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px"><style>*{box-sizing:border-box}${css}</style>${body}</div></foreignObject></svg>`;
      const im = new Image(); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      try { await im.decode(); } catch (e) { fail("html panel did not render; check that the markup is valid XHTML and images are data: URLs"); }
      await new Promise(r => setTimeout(r, 60)); // embedded fonts settle one task after decode
      const c = new OffscreenCanvas(w * res, h * res); c.getContext("2d").drawImage(im, 0, 0, w * res, h * res); T.canvas = c; T.res = res; upload(T, c);
    })()); return T;
  }
  const measure = new OffscreenCanvas(1, 1).getContext("2d");
  /** Type set as separate pieces. by: letter, word, line or block. Wrap words in *stars* for the accent colour. */
  function text(str, o = {}) {
    o = { size: 96, weight: 700, color: "#fff", accent: o.color || "#fff", lead: 1.12, track: 0, by: "letter", align: "center", ...o };
    const f = FONT(o), pad = Math.ceil(o.size * .3), res = o.res || 2; measure.font = f; measure.letterSpacing = o.track * o.size + "px";
    let on = false; const lines = [];
    for (const raw of String(str).split("\n")) {
      let line = []; for (const tok of raw.split(/\s+/).filter(Boolean)) {
        let s = "", col = []; for (const ch of tok) { if (ch === "*") on = !on; else { s += ch; for (let i = 0; i < ch.length; i++) col.push(on); } }
        const wide = measure.measureText([...line.map(w => w.s), s].join(" ")).width; if (o.maxWidth && line.length && wide > o.maxWidth) { lines.push(line); line = []; } line.push({ s, col });
      } lines.push(line);
    }
    const units = [], widths = lines.map(l => measure.measureText(l.map(w => w.s).join(" ")).width - o.track * o.size), w = Math.max(...widths), lh = o.size * o.lead, h = lh * lines.length; let word = 0;
    lines.forEach((l, li) => {
      const x0 = o.align === "left" ? -w / 2 : o.align === "right" ? w / 2 - widths[li] : -widths[li] / 2, y = (li + .5) * lh - h / 2; let pre = "";
      const put = (s, before, hot) => { const x = measure.measureText(before + s).width - measure.measureText(s).width, uw = measure.measureText(s).width - o.track * o.size; units.push({ s, w: uw, x: x0 + x + uw / 2, y, line: li, word, hot }); };
      if (o.by === "line" || o.by === "block") { let at = 0; l.forEach(wd => { put(wd.s, pre, wd.col[0]); units[units.length - 1].join = li; pre += wd.s + " "; word++; }); }
      else for (const wd of l) { if (o.by === "word") put(wd.s, pre, wd.col[0]); else { let k = 0; for (const ch of wd.s) { put(ch, pre + wd.s.slice(0, k), wd.col[k]); k += ch.length; } } pre += wd.s + " "; word++; }
    });
    // atlas: each piece gets its own cell so neighbours never bleed in
    let cx = 0, cy = 0; const cell = Math.ceil(o.size * 1.3) + pad * 2, maxW = Math.max(2048 / res, ...units.map(u => u.w + pad * 2 + 2));
    for (const u of units) { const cw = Math.ceil(u.w) + pad * 2; if (cx + cw > maxW) { cx = 0; cy += cell; } u.cx = cx; u.cy = cy; u.cw = cw; cx += cw; }
    const aw = Math.ceil(maxW), ah = cy + cell;
    const T = layer(aw, ah, x => { x.font = f; x.letterSpacing = o.track * o.size + "px"; x.textBaseline = "middle"; for (const u of units) { let c = u.hot ? o.accent : o.color; if (Array.isArray(c)) { const g = x.createLinearGradient(u.cx, u.cy + cell * .25, u.cx, u.cy + cell * .75); c.forEach((k, i) => g.addColorStop(i / (c.length - 1), k)); c = g; } x.fillStyle = c; x.fillText(u.s, u.cx + pad, u.cy + cell / 2 + o.size * .03); } }, { res });
    return { tex: T, units: units.map((u, i) => ({ i, char: u.s, x: u.x, y: u.y, w: u.cw, h: cell, line: u.line, word: u.word, uv: [u.cx / aw, u.cy / ah, u.cw / aw, cell / ah] })), w, h, by: o.by, size: o.size };
  }
  /** Moves type in and out. inn/out: {at, dur, stagger, from:{x,y,z,rx,ry,rz,scale,opacity,blur}, ease, order}. */
  function kinetic(T, t, o = {}) {
    const inn = o.in || {}, out = o.out, n = T.units.length, idx = T.by === "line" ? u => u.line : T.by === "block" ? () => 0 : u => u.i, count = T.by === "line" ? Math.max(...T.units.map(u => u.line)) + 1 : T.by === "block" ? 1 : n;
    const ord = (u, k) => { const i = idx(u); return k === "end" ? count - 1 - i : k === "centre" || k === "center" ? Math.abs(i - (count - 1) / 2) : k === "random" ? hash(i, 5) * count : i; };
    const kids = [];
    for (const u of T.units) {
      let v = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, opacity: 1, blur: 0 };
      const go = (g, def, inward) => {
        const a = g.at || 0, d = g.dur || def.dur, s = g.stagger == null ? def.stagger : g.stagger, e = g.ease || def.ease, st0 = a + ord(u, g.order) * s;
        let p = g.spring && inward ? spring(t - st0, ...(g.spring === true ? [] : g.spring)) : seg(t, st0, st0 + d, e); if (!inward) p = 1 - p;
        const fr = g[inward ? "from" : "to"] || def.v; for (const k in fr) { const base = k === "scale" || k === "opacity" ? 1 : 0; v[k] += (fr[k] - base) * (1 - p); }
        if (fr.opacity == null) v.opacity *= inward ? seg(t, st0, st0 + d * .35, "linear") : 1 - seg(t, st0 + d * .5, st0 + d, "linear");
      };
      go(inn, { dur: .7, stagger: .03, ease: "outExpo", v: { y: T.size * .9, rx: -70 } }, true); if (out) go(out, { dur: .4, stagger: .012, ease: "in", v: { y: -T.size * .7, blur: 3 } }, false);
      const al = o.along ? o.along(u.x + v.x, u) : null; // letters on a curve: x along the line => [x, y, degrees]
      if (al) { v.x = al[0] - u.x; v.y += al[1]; v.rz += al[2] || 0; }
      if (v.opacity > .002) kids.push({ tex: T.tex, uv: u.uv, w: u.w, h: u.h, x: u.x + v.x, y: u.y + v.y, z: v.z, rx: v.rx, ry: v.ry, rz: v.rz, scale: v.scale, opacity: clamp(v.opacity), blur: v.blur, emit: o.emit, wipe: o.wipe });
    }
    return { ...o.place, kids };
  }

  /** Typing with a caret: {at, cps, caret:css, until}. T must be set by letter. */
  function typed(T, t, o = {}) {
    const n = Math.floor(clamp((t - (o.at || 0)) * (o.cps || 18), 0, T.units.length)), kids = T.units.slice(0, n).map(u => ({ tex: T.tex, uv: u.uv, w: u.w, h: u.h, x: u.x, y: u.y, emit: o.emit })), pad = Math.ceil(T.size * .3), last = T.units[Math.max(0, n - 1)];
    const busy = n > 0 && n < T.units.length, blink = busy || Math.floor((t - (o.at || 0)) * 2.2) % 2 === 0; if (blink && t < (o.until == null ? 1e9 : o.until)) kids.push({ fill: o.caret || "#fff", w: Math.max(2, T.size * .05), h: T.size * 1.05, x: n ? last.x + last.w / 2 - pad + T.size * .06 : T.units[0].x - T.units[0].w / 2 + pad - T.size * .06, y: last.y, emit: o.emit });
    return { ...o.place, kids };
  }

  /* ---- swarms */
  /** Thousands of pieces that fly from one arrangement to the next.
   *  stages: [{pos:Float32Array xyz, size:[w,h]|fn(i), color:css|fn(i), tex:bool, round:0..1}], uv: fn(i)=>[x,y,w,h], delay: fn(i)=>0..1 */
  function swarm(o) {
    const n = o.count, stages = o.stages.map((s, k) => {
      if (!s.pos || s.pos.length < n * 3) fail(`swarm stage ${k} has ${s.pos ? s.pos.length / 3 : 0} positions, needs ${n}`);
      const a = new Float32Array(n * 9), fixed = s.color != null && typeof s.color !== "function" ? color(s.color) : null; let r = 0;
      for (let i = 0; i < n; i++) { const z = typeof s.size === "function" ? s.size(i) : s.size || 4, c = fixed || (s.color ? color(s.color(i)) : [1, 1, 1, 1]); a.set([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2], z.length ? z[0] : z, z.length ? z[1] : z, c[0], c[1], c[2], c[3]], i * 9); }
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return { b, a, tex: s.tex ? 1 : 0, round: s.round == null ? (s.tex ? 0 : 1) : s.round };
    });
    const ex = new Float32Array(n * 6); for (let i = 0; i < n; i++) { ex.set(o.uv ? o.uv(i) : [0, 0, 1, 1], i * 6); ex[i * 6 + 4] = o.delay ? clamp(o.delay(i)) : hash(i, 9); ex[i * 6 + 5] = hash(i, 12); }
    const xb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, xb); gl.bufferData(gl.ARRAY_BUFFER, ex, gl.STATIC_DRAW);
    const pairs = []; for (let k = 0; k < Math.max(1, stages.length - 1); k++) {
      const A = stages[k], B = stages[Math.min(k + 1, stages.length - 1)], v = gl.createVertexArray(); gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, unit); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const at = (loc, size, stride, off) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, 1); };
      gl.bindBuffer(gl.ARRAY_BUFFER, A.b); at(1, 3, 9, 0); at(2, 2, 9, 3); at(3, 4, 9, 5); gl.bindBuffer(gl.ARRAY_BUFFER, B.b); at(4, 3, 9, 0); at(5, 2, 9, 3); at(6, 4, 9, 5); gl.bindBuffer(gl.ARRAY_BUFFER, xb); at(7, 4, 6, 0); at(8, 2, 6, 4);
      let far = 0; for (let i = 0; i < n; i += Math.max(1, n >> 8)) far = Math.max(far, Math.hypot(A.a[i * 9] - B.a[i * 9], A.a[i * 9 + 1] - B.a[i * 9 + 1], A.a[i * 9 + 2] - B.a[i * 9 + 2]));
      pairs.push({ v, A, B, far });
    } gl.bindVertexArray(null);
    return { count: n, pairs, tex: o.tex || null };
  }
  const cube = gl.createBuffer(); { const v = []; for (const [n, u, w] of [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, 1]], [[0, 1, 0], [1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [1, 0, 0], [0, 1, 0]]]) for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]]) v.push(...[0, 1, 2].map(i => n[i] + u[i] * a + w[i] * b), ...n); gl.bindBuffer(gl.ARRAY_BUFFER, cube); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW); }
  /** Thousands of solid boxes that change place, size and colour: a city, a stack of containers, a skyline of bars.
   *  stages: [{pos: Float32Array xyz (centre), size:[w,h,d]|fn(i), color:css|fn(i)}], delay: fn(i)=>0..1. A side of 0 hides a box. */
  function blocks(o) {
    const n = o.count, stages = o.stages.map((s, k) => {
      if (!s.pos || s.pos.length < n * 3) fail(`blocks stage ${k} has ${s.pos ? s.pos.length / 3 : 0} positions, needs ${n}`);
      const a = new Float32Array(n * 10); for (let i = 0; i < n; i++) { const z = typeof s.size === "function" ? s.size(i) : s.size || [40, 40, 40], c = color((typeof s.color === "function" ? s.color(i) : s.color) || "#9aa4b8"); a.set([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2], z[0], z[1], z[2], c[0], c[1], c[2], c[3]], i * 10); }
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return { b, a };
    });
    const ex = new Float32Array(n * 2); for (let i = 0; i < n; i++) { ex[i * 2] = o.delay ? clamp(o.delay(i)) : hash(i, 9); ex[i * 2 + 1] = hash(i, 12); } const xb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, xb); gl.bufferData(gl.ARRAY_BUFFER, ex, gl.STATIC_DRAW);
    const pairs = []; for (let k = 0; k < Math.max(1, stages.length - 1); k++) {
      const A = stages[k], B = stages[Math.min(k + 1, stages.length - 1)], v = gl.createVertexArray(); gl.bindVertexArray(v);
      const at = (loc, size, stride, off, div) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, div); };
      gl.bindBuffer(gl.ARRAY_BUFFER, cube); at(0, 3, 6, 0, 0); at(1, 3, 6, 3, 0); gl.bindBuffer(gl.ARRAY_BUFFER, A.b); at(2, 3, 10, 0, 1); at(3, 3, 10, 3, 1); at(4, 4, 10, 6, 1); gl.bindBuffer(gl.ARRAY_BUFFER, B.b); at(5, 3, 10, 0, 1); at(6, 3, 10, 3, 1); at(7, 4, 10, 6, 1); gl.bindBuffer(gl.ARRAY_BUFFER, xb); at(8, 2, 2, 0, 1);
      let far = 0; const see = []; for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 48))) { const g = q => [0, 1, 2, 4].map(j => q.a[i * 10 + j]), a = g(A), b = g(B); far = Math.max(far, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + Math.abs(a[3] - b[3]) / 2); see.push([a, b]); }
      pairs.push({ v, far, see });
    } gl.bindVertexArray(null);
    return { count: n, pairs };
  }
  /** Cuts a panel into tiles for a swarm: returns count, pos, uv and size that start exactly on the panel. */
  function tiles(tex, cols, rows, w = tex.w, h = tex.h) {
    const n = cols * rows, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) pos.set([((i % cols) + .5) / cols * w - w / 2, (Math.floor(i / cols) + .5) / rows * h - h / 2, 0], i * 3);
    return { count: n, pos, uv: i => [(i % cols) / cols, Math.floor(i / cols) / rows, 1 / cols, 1 / rows], size: [w / cols + .6, h / rows + .6] };
  }

  /* ---- drawing */
  const lineBuf = gl.createBuffer(), lineVao = gl.createVertexArray(); gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); [[0, 3, 0], [1, 3, 3], [2, 2, 6]].forEach(([l, s, f]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 32, f * 4); }); gl.bindVertexArray(null);
  function camera(c = {}) {
    const fov = c.fov || 32, F = H / 2 / Math.tan(fov * D / 2), dist = F / (c.zoom || 1), sh = c.shake || [0, 0, 0];
    const at = [(c.x || 0) + sh[0], (c.y || 0) + sh[1], c.z || 0], r = local({ rx: c.pitch || 0, ry: c.yaw || 0, rz: (c.roll || 0) + sh[2] });
    const inv = [r[0], r[4], r[8], 0, r[1], r[5], r[9], 0, r[2], r[6], r[10], 0, 0, 0, 0, 1], view = mul(inv, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -at[0], -at[1], -at[2], 1]);
    let focus = dist - (c.focus || 0); if (c.focusAt) focus = dist - xf(view, ...c.focusAt)[2]; focus = Math.max(20, focus);
    return { F, dist, view, focus, lens: 2 * (c.aperture || 0) * focus / F };
  }
  const screen = (C, p) => { const v = xf(C.view, ...p), d = C.dist - v[2]; return d < 8 ? null : [C.F * v[0] / d, C.F * v[1] / d]; };
  /** Flattens groups into a draw list with world matrices. */
  function flatten(nodes, M, op, out, flags) {
    for (const n of nodes) {
      if (!n) continue; const o = op * (n.opacity == null ? 1 : n.opacity); if (o <= .001) continue; const m = mul(M, local(n));
      if (n.kids) { const from = out.length; flatten(n.kids, m, o, out, { blend: n.blend || flags.blend, emit: (n.emit == null ? 1 : n.emit) * flags.emit }); if (n.sort) { const part = out.splice(from).map(e => (e.z = xf(sortView, e.m[12], e.m[13], e.m[14])[2], e)); part.sort((a, b) => a.z - b.z); out.push(...part); } }
      else out.push({ n, m, o, blend: n.blend || flags.blend, emit: (n.emit == null ? 1 : n.emit) * flags.emit });
    } return out;
  }
  let sortView = I();
  const evalScene = (shot, t) => { const s = shot.scene(t) || fail(`the scene at ${t.toFixed(2)}s returned nothing`); const C = camera(s.cam); sortView = C.view; return { s, C, list: flatten(s.nodes || [], I(), 1, [], { emit: 1 }) }; };
  const evalHud = (E, t) => ({ C: flat, list: flatten([...(E.s.hud || []), ...(hud ? hud(t) || [] : [])], I(), 1, [], { emit: 1 }) });
  function speed(a, b) { // largest on-screen travel in one shutter, in px
    let m = 0; const n = Math.min(a.list.length, b.list.length);
    for (let i = 0; i < n; i++) {
      const A = a.list[i], B = b.list[i]; if (A.n.swarm) { const p = A.n, r = B.n.p || 0, far = Math.max(...p.swarm.pairs.map(x => x.far)); const wide = far + 3.2 * ((p.swirl || 0) * 1.3 + Math.hypot(...(p.arc || [0])) * 1.6 + (p.spin || 0) * 12); m = Math.max(m, Math.abs(r - (p.p || 0)) * (1 + (p.stagger == null ? .6 : p.stagger)) * (p.power || 3) * wide * a.C.F / a.C.dist); }
      if (A.n.blocks) { const p = A.n, q = B.n, k = clamp(Math.floor(p.stage || 0), 0, p.blocks.pairs.length - 1), P2 = p.blocks.pairs[k]; m = Math.max(m, Math.abs((q.p || 0) - (p.p || 0)) * (1 + (p.stagger == null ? .6 : p.stagger)) * (p.power || 3) * (P2.far + 2 * Math.hypot(...(p.arc || [0]))) * a.C.F / a.C.dist); for (const s of P2.see) { const c = s[(p.p || 0) < .5 ? 0 : 1], u = screen(a.C, xf(A.m, c[0], c[1], c[2])), v = screen(b.C, xf(B.m, c[0], c[1], c[2])); if (u && v && Math.abs(u[0]) < W && Math.abs(u[1]) < H) m = Math.max(m, Math.hypot(u[0] - v[0], u[1] - v[1])); } continue; }
      if (A.n.mesh) { const r = solid(A.n.mesh)[2] * .8, w = A.n.wave ? Math.abs(((B.n.wave || {}).phase || 0) - (A.n.wave.phase || 0)) * (A.n.wave.amp || 0) * 6 : 0; m = Math.max(m, w); for (const c of [[-r, -r, r], [r, -r, r], [r, r, r], [-r, r, r], [0, 0, -r]]) { const p = screen(a.C, xf(A.m, ...c)), q = screen(b.C, xf(B.m, ...c)); if (p && q && Math.abs(p[0]) < W && Math.abs(p[1]) < H) m = Math.max(m, Math.hypot(p[0] - q[0], p[1] - q[1])); } continue; }
      const w = (A.n.w || (A.n.tex && A.n.tex.w) || 0) / 2, h = (A.n.h || (A.n.tex && A.n.tex.h) || 0) / 2;
      for (const [x, y] of w ? [[-w, -h], [w, -h], [w, h], [-w, h]] : [[0, 0]]) { const p = screen(a.C, xf(A.m, x, y, 0)), r = screen(b.C, xf(B.m, x, y, 0)); if (p && r && Math.abs(p[0]) < W && Math.abs(p[1]) < H) m = Math.max(m, Math.hypot(p[0] - r[0], p[1] - r[1])); }
    } return Math.min(m, 4000);
  }
  function common(U, C, lens, jit, N) { gl.uniform4f(U.uCam, W / 2, H / 2, C.F, C.dist); gl.uniformMatrix4fv(U.uView, false, C.view); gl.uniform4f(U.uLens, lens[0] * C.lens, lens[1] * C.lens, C.focus, C.lens); gl.uniform3f(U.uJit, jit[0] * 2 / PW, jit[1] * 2 / PH, Math.sqrt(N)); }
  function backdrop(b = {}) {
    if (typeof b === "string") b = { top: b, bottom: b }; const top = color(b.top || "#0b0d12"), bot = color(b.bottom || b.top || "#0b0d12"), U = P.bg.u; gl.useProgram(P.bg.p); gl.disable(gl.BLEND);
    gl.uniform3f(U.uTop, ...top.slice(0, 3)); gl.uniform3f(U.uBot, ...bot.slice(0, 3)); gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uAng, (b.angle || 0) * D);
    const L = new Float32Array(24), K = new Float32Array(24); (b.lights || []).slice(0, 6).forEach((l, i) => { const c = color(l.color); L.set([l.x || 0, l.y || 0, l.r || 600, 0], i * 4); K.set([c[0], c[1], c[2], l.a == null ? .5 : l.a], i * 4); }); gl.uniform4fv(U.uL, L); gl.uniform4fv(U.uLC, K); full();
  }
  function drawList(E, lens, jit, N) {
    gl.enable(gl.BLEND); let cur = "";
    const use = k => { if (cur !== k) { cur = k; gl.useProgram(P[k].p); common(P[k].u, E.C, lens, jit, N); } return P[k].u; };
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, blank); // never leave our own target bound while drawing into it
    for (const e of E.list) {
      const n = e.n; e.blend === "add" ? gl.blendFunc(gl.ONE, gl.ONE) : gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (n.mesh) { drawMesh(e, use("mesh")); continue; }
      if (n.blocks) { drawBlocks(e, use("block")); continue; }
      if (n.behind) { gl.enable(gl.DEPTH_TEST); gl.depthMask(false); } else gl.disable(gl.DEPTH_TEST); // hidden where it passes behind the last mesh
      if (n.ink || n.glow) {
        const U = use(n.ink ? "ink" : "glow"), g = n.ink || n.glow, w = n.w || fail("ink and glow need w"), h = n.h || w; gl.bindVertexArray(vao); gl.uniformMatrix4fv(U.uM, false, e.m); gl.uniform4f(U.uBox, w / 2, h / 2, 0, 0); gl.uniform4f(U.uAmt, e.o, e.emit, 0, 0);
        if (n.ink) { gl.uniform4f(U.uInk, g.p == null ? 1 : g.p, g.seed || 1, g.relief == null ? 1 : g.relief, 0); const c = g.colors || ["#1238d6", "#0a1f8f", "#ff5a1f", "#4f8dff"]; gl.uniform3fv(U.uC, new Float32Array([0, 1, 2, 3].flatMap(i => color(c[i % c.length]).slice(0, 3)))); }
        else { setCol(U.uCol, color(g.color || "#fff")); gl.uniform4f(U.uGl, g.r || 0, g.rays == null ? .7 : g.rays, g.falloff || 5, g.time || 0); } gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); continue;
      }
      if (n.swarm) {
        const U = use("swarm"), sw = n.swarm, k = clamp(Math.floor(n.stage || 0), 0, sw.pairs.length - 1), q2 = sw.pairs[k]; gl.uniformMatrix4fv(U.uA, false, n.fromM ? mul(e.m, local(n.fromM)) : e.m); gl.uniformMatrix4fv(U.uB, false, n.toM ? mul(e.m, local(n.toM)) : e.m);
        const arc = n.arc || [0, 0, 0]; gl.uniform4f(U.uP, clamp(n.p || 0), n.stagger == null ? .6 : n.stagger, n.power || 3, n.spin || 0); gl.uniform4f(U.uArc, arc[0], arc[1], arc[2], n.swirl || 0); gl.uniform4f(U.uMix, q2.A.tex, q2.B.tex, q2.A.round, q2.B.round); gl.uniform4f(U.uAmt, n.size || 1, e.o, e.emit, 0); const sh = n.shift || [0, 0]; gl.uniform2f(U.uShift, sh[0], sh[1]);
        bind(0, sw.tex ? sw.tex.tex : blank, U.uTex); gl.bindVertexArray(q2.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sw.count); continue;
      }
      if (n.line) {
        const U = use("line"), pts = n.line, m = pts.length; if (m < 2) continue; const a = new Float32Array(m * 16); let len = [0]; for (let i = 1; i < m; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], (pts[i][2] || 0) - (pts[i - 1][2] || 0)));
        for (let i = 0; i < m; i++) { const p = pts[i], u = pts[Math.max(0, i - 1)], v = pts[Math.min(m - 1, i + 1)], d = [v[0] - u[0], v[1] - u[1], (v[2] || 0) - (u[2] || 0)], s = len[i] / (len[m - 1] || 1); a.set([p[0], p[1], p[2] || 0, ...d, -1, s, p[0], p[1], p[2] || 0, ...d, 1, s], i * 16); }
        gl.uniformMatrix4fv(U.uM, false, e.m); gl.uniform1f(U.uW, n.width || 3); setCol(U.uCol, color(n.color || "#fff"), e.o); gl.uniform4f(U.uRun, n.from || 0, n.to == null ? 1 : n.to, n.taper || 0, e.emit); gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, m * 2); continue;
      }
      if (n.w === 0 || n.h === 0) continue; // a bar that has not started growing
      const U = use("quad"), w = n.w || (n.tex ? n.w || n.tex.w : fail("a node needs w and h, a tex, a swarm, a line or kids")), h = n.h || (n.tex ? w * n.tex.h / n.tex.w * (n.uv ? n.uv[3] / n.uv[2] : 1) : w), R = n.radius || 0; gl.bindVertexArray(vao); gl.uniformMatrix4fv(U.uM, false, e.m);
      const quad = (kind, blur, pad, z, col, a) => { gl.uniform4f(U.uBox, w / 2, h / 2, pad, z); gl.uniform4f(U.uKind, kind, R, blur, kind ? 0 : (n.tex && col == null ? 1 : 0)); setCol(U.uCol, col || (n.fill ? color(n.fill) : [1, 1, 1, 1]), a); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
      gl.uniform4f(U.uWipe, 1, 0, 1, 0); gl.uniform4f(U.uFx, 1, -1, 0, 1);
      if (n.shadow) { const s = n.shadow === true ? {} : n.shadow, b = s.blur || 60; gl.uniformMatrix4fv(U.uM, false, mul(e.m, local({ x: s.x || 0, y: s.y == null ? b * .5 : s.y, z: -(s.z || 1) }))); quad(1, b, b, 0, color(s.color || "#000"), (s.opacity == null ? .35 : s.opacity) * e.o); gl.uniformMatrix4fv(U.uM, false, e.m); }
      if (n.thick) { const k = Math.min(24, Math.ceil(n.thick / 2)), c = color(n.edge || "#8a8f98"); for (let i = k; i > 0; i--) quad(0, 0, 0, -n.thick * i / k, c, e.o); }
      if (n.wipe) { const a = (n.wipe.angle || 0) * D; gl.uniform4f(U.uWipe, Math.cos(a), Math.sin(a), n.wipe.p, Math.max(.001, n.wipe.soft == null ? .08 : n.wipe.soft)); }
      let lit = e.emit; if (n.shade) { const z = xf(E.C.view, e.m[12] + e.m[8], e.m[13] + e.m[9], e.m[14] + e.m[10])[2] - xf(E.C.view, e.m[12], e.m[13], e.m[14])[2]; lit *= mix(1, .35 + .65 * Math.abs(z) / Math.hypot(e.m[8], e.m[9], e.m[10]), n.shade); }
      const tint = n.tint ? color(n.tint) : null; gl.uniform4f(U.uFx, lit, n.sheen == null ? -1 : n.sheen, tint ? (n.tintAmount == null ? 1 : n.tintAmount) : 0, n.sheenAmount == null ? 1 : n.sheenAmount);
      if (n.tex) { const u = n.uv || [0, 0, 1, 1]; gl.uniform4f(U.uUV, u[0], u[1], u[2], u[3]); bind(0, n.tex.tex, U.uTex); gl.uniform4f(U.uBox, w / 2, h / 2, 0, 0); gl.uniform4f(U.uKind, 0, R, n.blur || 0, 1); setCol(U.uCol, tint || [1, 1, 1, 1], e.o / (tint ? tint[3] : 1)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      else quad(0, 0, 0, 0, null, e.o);
    }
    gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
  }
  /** sheet {w, h, curl}, ring {r, h, arc}, sphere {r, span}, torus {r, tube}. A ring with inside:true is read from within. */
  function solid(m) {
    if (m.sphere) return [1, [m.sphere, m.span || 1, 0, 0], m.sphere]; if (m.torus) return [2, [m.torus, m.tube || m.torus * .3, 0, 0], m.torus * 1.3];
    if (m.ring) { const a = (m.arc || 360) * D * (m.inside ? -1 : 1); return [0, [m.ring * Math.abs(a), m.h || m.ring * .5, a, 1], m.ring]; }
    if (m.w) return [0, [m.w, m.h || m.w, (m.curl || 0) * D, 0], Math.max(m.w, m.h || m.w) / 2]; return fail("a mesh needs w and h, ring, sphere or torus");
  }
  const MATTER = { matte: 0, glass: 1, soap: 2, sun: 3, satin: 4 };
  function drawMesh(e, U) {
    const n = e.n, a = solid(n.mesh), b = n.to ? solid(n.to) : a, w = n.wave || {}, kind = MATTER[n.matter || "matte"], L = n.light || [-.55, -.7, .6], c = n.cut || {}, u = n.uv || [0, 0, 1, 1], rp = n.repeat || [1, 1]; if (kind == null) fail(`unknown matter "${n.matter}"; use ${Object.keys(MATTER).join(", ")}`);
    if (kind === 1) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, grab.tex); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, PW, PH); }
    bind(0, n.tex ? n.tex.tex : blank, U.uTex); bind(1, kind === 1 ? grab.tex : blank, U.uBack); gl.uniform2f(U.uRes, W, H); gl.uniformMatrix4fv(U.uM, false, e.m); gl.uniform4f(U.uS0, ...a[1]); gl.uniform4f(U.uS1, ...b[1]);
    gl.uniform4f(U.uK, a[0], b[0], n.to ? n.morph || 0 : 0, { noise: 0, ripple: 1, folds: 2 }[w.type || "noise"]); gl.uniform4f(U.uWave, w.amp || 0, w.size || 400, w.phase || 0, 0); setCol(U.uCol, color(n.fill || (n.tex ? "#fff" : "#9aa4b8")));
    gl.uniform4f(U.uMat, kind, n.gloss == null ? (kind === 1 || kind === 2 || kind === 4 ? 1 : 0) : n.gloss, n.ambient == null ? .18 : n.ambient, e.emit); gl.uniform4f(U.uLight, L[0], L[1], L[2], n.lit == null ? 1 : n.lit); const r = color(n.rim || "#fff"), hot = color(n.hot || "#fff4d0"); gl.uniform4f(U.uRim, r[0], r[1], r[2], n.rim ? (n.rimAmount == null ? 1 : n.rimAmount) : 0); gl.uniform4f(U.uHot, ...hot);
    gl.uniform4f(U.uUV, u[0], u[1], u[2] * rp[0], u[3] * rp[1]); gl.uniform4f(U.uOp, e.o, n.tex ? 1 : 0, n.time || 0, n.refract == null ? .12 : n.refract); gl.uniform4f(U.uCut, clamp(c.p || 0), c.size || a[2], c.seed || 1, c.glow == null ? 1 : c.glow);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); if (!n.join) gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(gridVao); const go = () => gl.drawElements(gl.TRIANGLES, gridN, gl.UNSIGNED_SHORT, 0), closed = a[0] > 0 && b[0] > 0; gl.frontFace(gl.CW);
    if (closed && (kind === 1 || kind === 2)) { gl.enable(gl.CULL_FACE); if (kind === 2) { gl.cullFace(gl.FRONT); go(); gl.clear(gl.DEPTH_BUFFER_BIT); } gl.cullFace(gl.BACK); go(); gl.disable(gl.CULL_FACE); } else go(); // see-through solids: far side first
    gl.disable(gl.DEPTH_TEST);
  }
  function drawBlocks(e, U) {
    const n = e.n, k = clamp(Math.floor(n.stage || 0), 0, n.blocks.pairs.length - 1), L = n.light || [-.55, -.8, .5], arc = n.arc || [0, 0, 0], pn = n.panes, fg = n.fog, four = (l, c, a) => { const x = color(c); gl.uniform4f(l, x[0], x[1], x[2], a); };
    gl.uniformMatrix4fv(U.uM, false, e.m); gl.uniform4f(U.uP, clamp(n.p || 0), n.stagger == null ? .6 : n.stagger, n.power || 3, n.size || 1); gl.uniform4f(U.uArc, arc[0], arc[1], arc[2], 0); gl.uniform4f(U.uLight, L[0], L[1], L[2], n.ambient == null ? .25 : n.ambient);
    gl.uniform4f(U.uAmt, e.o, e.emit, n.foot || 0, n.edge ? n.edgeWidth || 1.5 : 0); four(U.uTop, n.top || "#fff", n.top ? (n.topAmount == null ? 1 : n.topAmount) : 0); four(U.uEdge, n.edge || "#fff", n.edgeAmount == null ? 1 : n.edgeAmount);
    gl.uniform4f(U.uPane, pn ? pn.w || 14 : 0, pn ? pn.h || 18 : 0, pn ? (pn.share == null ? .4 : pn.share) : 0, pn ? pn.seed || 1 : 0); four(U.uGlass, pn && pn.color || "#ffd9a0", pn ? (pn.amount == null ? 1 : pn.amount) : 0); four(U.uFog, fg && fg.color || "#000", fg ? (fg.amount == null ? 1 : fg.amount) : 0); gl.uniform4f(U.uFar, fg ? fg.near : 0, fg ? fg.far : 1, 0, 0);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); if (!n.join) gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(n.blocks.pairs[k].v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n.blocks.count); gl.disable(gl.DEPTH_TEST);
  }
  const G = Math.PI * (3 - Math.sqrt(5));
  function expose(shot, t, out) {
    const len = (shot.shutter == null ? cfg.shutter : shot.shutter) / FPS, a = evalScene(shot, t), b = evalScene(shot, t + len), px = Math.max(speed(a, b), speed(evalHud(a, t), evalHud(b, t + len))), C = a.C, blurPx = (a.s.cam && a.s.cam.aperture || 0) * 2;
    const N = Math.round(clamp(Math.max(px / 2.2, blurPx / 1.6), cfg.samples, cfg.maxSamples)); stats.samples = Math.max(stats.samples, N); stats.nodes += a.list.length; stats.speed = px;
    gl.disable(gl.BLEND); into(acc); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < N; i++) {
      const E = px > .02 ? evalScene(shot, t + len * (i + .5) / N) : a, k = (i * 7 + 3) % N, r = Math.sqrt((k + .5) / N), lens = [Math.cos(k * G) * r, Math.sin(k * G) * r], jit = [(((i + .5) * .7548776662) % 1 - .5) * .8, (((i + .5) * .5698402909) % 1 - .5) * .8];
      into(one); backdrop(E.s.bg); drawList(E, lens, jit, N);
      const top = [...(E.s.hud || []), ...(hud ? hud(t + len * (i + .5) / N) || [] : [])]; if (top.length) { sortView = flat.view; drawList({ C: flat, list: flatten(top, I(), 1, [], { emit: 1 }) }, [0, 0], jit, N); }
      into(acc); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.add.p); bind(0, one.tex, P.add.u.uA); gl.uniform1f(P.add.u.uK, 1 / N); full();
    }
    gl.disable(gl.BLEND); into(out); gl.useProgram(P.add.p); bind(0, acc.tex, P.add.u.uA); gl.uniform1f(P.add.u.uK, 1); full(); return a.s;
  }
  function finish(src, p, t) {
    p = { bloom: 0, threshold: 1, streak: 0, aberration: 0, vignette: 0, grain: .25, exposure: 1, zoomBlur: 0, bars: 0, contrast: 1, saturation: 1, distort: 0, fade: 0, fadeColor: "#000", tint: "#fff", ...p };
    gl.disable(gl.BLEND);
    if (p.bloom > 0 || p.streak > 0) {
      if (base) { into(base); gl.useProgram(P.add.p); bind(0, src.tex, P.add.u.uA); gl.uniform1f(P.add.u.uK, 1); full(); } into(chain[0][0]); gl.useProgram(P.bright.p); bind(0, (base || src).tex, P.bright.u.uA); gl.uniform1f(P.bright.u.uK, p.threshold); full(); const U = P.blur.u; gl.useProgram(P.blur.p);
      const pass = (a, b, dx, dy, k) => { into(b); bind(0, a.tex, U.uA); gl.uniform2f(U.uD, dx, dy); gl.uniform1f(U.uK, k); full(); };
      for (let i = 0; i < chain.length; i++) { const [a, b] = chain[i]; if (i) { into(a); gl.useProgram(P.add.p); bind(0, chain[i - 1][0].tex, P.add.u.uA); gl.uniform1f(P.add.u.uK, 1); full(); gl.useProgram(P.blur.p); } pass(a, b, 1 / a.w, 0, 1); pass(b, a, 0, 1 / a.h, 1); }
      into(st[0]); gl.useProgram(P.add.p); bind(0, chain[1][0].tex, P.add.u.uA); gl.uniform1f(P.add.u.uK, 1); full(); gl.useProgram(P.blur.p); for (const s of [2, 6, 18, 40]) { pass(st[0], st[1], s / st[0].w, 0, 1.03);[st[0], st[1]] = [st[1], st[0]]; }
      gl.useProgram(P.add.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.uniform1f(P.add.u.uK, .85); for (let i = chain.length - 1; i > 0; i--) { into(chain[i - 1][0]); bind(0, chain[i][0].tex, P.add.u.uA); full(); } gl.disable(gl.BLEND);
    }
    const U = P.post.u, f = color(p.fadeColor), ti = color(p.tint), zc = p.zoomAt || [0, 0]; into(null); gl.useProgram(P.post.p); bind(0, src.tex, U.uA); bind(1, chain[0][0].tex, U.uG); bind(2, st[0].tex, U.uS); gl.uniform2f(U.uRes, W, H);
    gl.uniform4f(U.uF1, p.bloom, p.streak, p.aberration, p.vignette); gl.uniform4f(U.uF2, p.grain, p.exposure, p.zoomBlur, p.bars); gl.uniform4f(U.uF3, p.contrast, p.saturation, p.distort, Math.round(t * FPS)); gl.uniform4f(U.uF4, zc[0], zc[1], 0, 0); gl.uniform4f(U.uFade, f[0], f[1], f[2], p.fade); gl.uniform4f(U.uTint, ...ti); full();
  }
  let film = null, hud = null; const flat = camera({ zoom: 1 });
  /** shots: [{at, scene(t), via:{type, dur, angle, x, y, soft, edge, color}, shutter}], post(t) for the whole film. */
  /** Nodes that stay glued to the frame, over every shot and through every transition: over(t => nodes). */
  const over = f => { hud = f; };
  function shots(list, post) { if (!list.length || list[0].at > 0) fail("the first shot must start at 0"); list.forEach((s, i) => { if (i && s.at <= list[i - 1].at) fail(`shot ${i} starts before the previous one`); if (s.via && !(s.via.type in VIA)) fail(`unknown transition "${s.via.type}"; use ${Object.keys(VIA).join(", ")}`); }); film = { list, post }; }
  function frame(t) {
    if (!film) fail("call cine.shots([...]) before drawing"); t = Math.max(0, Math.round(t * FPS) / FPS); stats.samples = stats.nodes = 0;
    for (const T of live) { const k = T.key ? T.key(t) : t; if (k !== T.last) { T.last = k; T.paint(t); } }
    let i = film.list.length - 1; while (i > 0 && film.list[i].at > t + 1e-6) i--; const s = film.list[i], v = s.via, dur = v ? v.dur || .5 : 0; let src = sB, sc = expose(s, t, sB), post = { ...sc.post };
    if (v && i > 0 && t < s.at + dur) {
      const old = expose(film.list[i - 1], t, sA).post || {}, raw = clamp((t - s.at) / dur), p = fnEase(v.ease || (v.type === "wipe" || v.type === "iris" ? "inOut" : "linear"))(raw), U = P.mix.u; gl.disable(gl.BLEND); into(sC); gl.useProgram(P.mix.p); bind(0, sA.tex, U.uA); bind(1, sB.tex, U.uB);
      const z = VIA[v.type]; gl.uniform4f(U.uT, z, p, v.soft == null ? (z === 3 ? .15 : .004) : v.soft, (v.angle || 0) * D); gl.uniform4f(U.uU, v.x || 0, v.y || 0, v.seed || 1, v.edge == null ? (z >= 5 && z <= 7 || z === 11 || z === 14 ? 1 : 0) : v.edge); gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uN, v.count || { 8: 22, 9: 26, 10: 7, 12: 26 }[z] || 1); const c = color(v.color || (z === 5 ? "#ff9a4d" : "#fff")); gl.uniform3f(U.uEdge, c[0], c[1], c[2]); full(); src = sC;
      for (const k of new Set([...Object.keys(old), ...Object.keys(post)])) { const a = old[k], b = post[k], d = { exposure: 1, contrast: 1, saturation: 1, threshold: 1, grain: .25 }[k] || 0; if (typeof (a == null ? b : a) === "number") post[k] = mix(a == null ? d : a, b == null ? d : b, raw); }
    }
    if (film.post) post = { ...post, ...film.post(t) }; finish(src, post, t); const er = gl.getError(); if (er) fail(`WebGL error ${er} at ${t.toFixed(3)}s`); return stats;
  }
  async function ready(fonts = []) { for (const f of fonts) { const r = await document.fonts.load(f, "AaBb0123€"); if (!r.length && !/(sans-serif|serif|monospace|system-ui)\s*$/.test(f)) fail(`font "${f}" did not load; check its @font-face`); } while (waits.length) await Promise.all(waits.splice(0)); }
  /** Puts any error on screen and in the console, so a broken film can never render quietly. */
  function report(e) {
    console.error(e); let b = document.getElementById("cine-error"); if (!b) { b = document.createElement("pre"); b.id = "cine-error"; b.style.cssText = "position:absolute;inset:0;margin:0;padding:60px;background:#7a0010;color:#fff;font:36px/1.4 monospace;white-space:pre-wrap;z-index:99"; canvas.parentNode.appendChild(b); } b.textContent = String(e && e.message || e);
  }
  const show = t => { try { frame(t); } catch (e) { report(e); } };
  /** Where a world point lands on screen, for lining up a match cut. */
  const locate = (cam, p) => screen(camera(cam), p);
  /** The seekable clock HyperFrames drives: window.__timelines["main"] = cine.timeline(seconds). Also plays by itself in a plain browser. */
  function timeline(length) {
    let now = 0, on = false, rate = 1, last = 0, drawn = -1; // HyperFrames nudges the clock with quiet calls before the real one: only the real one draws
    const set = (t, quiet) => { now = clamp(+t || 0, 0, length); if (quiet !== true && now !== drawn) { drawn = now; show(now); } return api; };
    const step = ms => { if (!on) return; set(now + (ms - last) / 1000 * rate); last = ms; if (now < length) requestAnimationFrame(step); else on = false; };
    const clock = (t, quiet) => t === undefined ? now : set(t, quiet);
    const api = { duration: () => length, totalDuration: () => length, time: clock, totalTime: clock, progress: (p, quiet) => p === undefined ? now / length : set(p * length, quiet), seek: set, render: set,
      play: () => { if (!on) { on = true; last = performance.now(); requestAnimationFrame(step); } return api; }, pause: t => { on = false; return typeof t === "number" ? set(t) : api; },
      paused: v => v === undefined ? !on : v ? api.pause() : api.play(), timeScale: v => v === undefined ? rate : (rate = v, api), getChildren: () => [], add: () => api, eventCallback: () => api, invalidate: () => api, startTime: () => 0, kill: () => { on = false; return api; } };
    set(0); return api;
  }
  return { W, H, scale: SS, gl, cfg, stats, layer, image, reel, html, text, kinetic, typed, swarm, blocks, tiles, shots, over, frame, show, report, ready, locate, timeline };
}

/* ---------------------------------------------------------------- arrangements for swarms */
const arrange = {
  grid(n, cols, dx, dy, o = {}) { const p = new Float32Array(n * 3), rows = Math.ceil(n / cols); for (let i = 0; i < n; i++) p.set([(o.x || 0) + ((i % cols) - (cols - 1) / 2) * dx, (o.y || 0) + (Math.floor(i / cols) - (rows - 1) / 2) * dy, o.z || 0], i * 3); return p; },
  sphere(n, r, o = {}) { const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, s = Math.sqrt(1 - y * y), a = i * Math.PI * (3 - Math.sqrt(5)); p.set([(o.x || 0) + Math.cos(a) * s * r, (o.y || 0) + y * r, (o.z || 0) + Math.sin(a) * s * r], i * 3); } return p; },
  cloud(n, w, h, d, seed = 1) { const r = rng(seed), p = new Float32Array(n * 3); for (let i = 0; i < n * 3; i += 3) { p[i] = (r() - .5) * w; p[i + 1] = (r() - .5) * h; p[i + 2] = (r() - .5) * d; } return p; },
  ring(n, r, o = {}) { const p = new Float32Array(n * 3), k = rng(o.seed || 3); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, q = r + (k() - .5) * (o.spread || 0); p.set([Math.cos(a) * q, (k() - .5) * (o.thick || 0), Math.sin(a) * q], i * 3); } return p; },
  spiral(n, r, turns, depth) { const p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = i / n, a = u * turns * Math.PI * 2; p.set([Math.cos(a) * r, Math.sin(a) * r, (u - .5) * depth], i * 3); } return p; },
  /** Points spread over whatever is drawn: draw(ctx, w, h). Great for text and logos. */
  shape(n, w, h, draw, o = {}) {
    const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#fff"; draw(x, w, h); const a = x.getImageData(0, 0, w, h).data, on = []; for (let i = 3, k = 0; i < a.length; i += 4, k++) if (a[i] > 128) on.push(k);
    if (!on.length) fail("arrange.shape: nothing was drawn"); const r = rng(o.seed || 7), p = new Float32Array(n * 3), s = o.scale || 1; for (let i = 0; i < n; i++) { const k = on[Math.min(on.length - 1, Math.floor((i + r()) / n * on.length))]; p.set([(o.x || 0) + (k % w + r() - w / 2) * s, (o.y || 0) + (Math.floor(k / w) + r() - h / 2) * s, (o.z || 0) + (r() - .5) * (o.depth || 0)], i * 3); } return p;
  },
};
/** The world. Matches the sphere mesh: longitude 0 faces the viewer, east is right. arc() rises above the surface. */
const globe = {
  point(lat, lon, r) { const a = lat * D, o = lon * D; return [r * Math.cos(a) * Math.sin(o), -r * Math.sin(a), r * Math.cos(a) * Math.cos(o)]; },
  arc(a, b, r, lift = .18, n = 64) { const p = globe.point(...a, 1), q = globe.point(...b, 1), w = Math.acos(clamp(p[0] * q[0] + p[1] * q[1] + p[2] * q[2], -1, 1)), s = Math.sin(w) || 1e-6; return Array.from({ length: n + 1 }, (_, i) => { const u = i / n, k = Math.sin((1 - u) * w) / s, m = Math.sin(u * w) / s, h = r * (1 + lift * Math.sin(Math.PI * u)); return p.map((v, j) => (v * k + q[j] * m) * h); }); },
  /** Even dots on land. mask: cine.image("assets/land.png") after cine.ready(). Returns {count, pos}. */
  dots(mask, n, r) { const c = mask.canvas, d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, out = []; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, lat = Math.asin(y), lon = ((i * Math.PI * (3 - Math.sqrt(5)) + Math.PI) % (2 * Math.PI)) - Math.PI, k = (Math.floor((.5 - lat / Math.PI) * c.height) * c.width + Math.floor((lon / (2 * Math.PI) + .5) * c.width)) * 4; if (d[k] > 127) out.push(...globe.point(lat / D, lon / D, r)); } return { count: out.length / 3, pos: new Float32Array(out) }; },
};
/* ---------------------------------------------------------------- drawing helpers for layers */
const draw = {
  box(x, a, b, w, h, r = 0, fill, line, lw = 1) { x.beginPath(); x.roundRect(a, b, w, h, r); if (fill) { x.fillStyle = fill; x.fill(); } if (line) { x.strokeStyle = line; x.lineWidth = lw; x.stroke(); } },
  text(x, s, a, b, o = {}) { x.font = FONT({ size: 16, weight: 500, ...o }); x.fillStyle = o.color || "#111"; x.textAlign = o.align || "left"; x.letterSpacing = (o.track || 0) + "px"; x.textBaseline = o.base || "alphabetic"; if (o.max) { let k = String(s); while (k.length > 1 && x.measureText(k).width > o.max) k = k.slice(0, -2) + "…"; s = k; } x.fillText(s, a, b); return x.measureText(s).width; },
  cursor(x, s = 1) { x.save(); x.scale(s, s); x.beginPath(); x.moveTo(3, 2); x.lineTo(3, 23); x.lineTo(8.4, 18.2); x.lineTo(11.9, 26); x.lineTo(15.6, 24.4); x.lineTo(12.2, 16.8); x.lineTo(19.3, 16.6); x.closePath(); x.fillStyle = "#111"; x.strokeStyle = "#fff"; x.lineWidth = 2; x.lineJoin = "round"; x.stroke(); x.fill(); x.restore(); },
};
window.Cine = { create, ease, seg, window: window_, keys, ramp, spring, path, curve, hash, rng, noise, shake, beats, mix, clamp, arrange, globe, draw, color };
})();
