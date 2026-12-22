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
uniform mat4 uA,uB; uniform vec4 uP; uniform vec4 uArc; uniform vec4 uMix; uniform vec4 uAmt; // uP: p, stagger, power, spin. uArc: xyz, swirl. uMix: texA texB roundA roundB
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
  gl_Position=project((uView*vec4(pc+co,1)).xyz);vC=gCoc;vL=g*h;vH=h;vUV=aUV.xy+(clamp(g,-1.,1.)*.5+.5)*aUV.zw;
  vCol=mix(c0,c1,e);vT=mix(uMix.x,uMix.y,e);vR=mix(uMix.z,uMix.w,e);}`,
  swarmF: HEAD + LIN + `
in vec2 vL,vH,vUV; in vec4 vCol; in float vC,vT,vR; out vec4 o; uniform sampler2D uTex; uniform vec4 uAmt; // size, opacity, emit
void main(){float d=box(vL,vH,vR*min(vH.x,vH.y));float w=max(length(vec2(dFdx(d),dFdy(d))),1e-4);float a=clamp(.5-d/(w*(1.+vC)),0.,1.);
  vec4 c=vCol;if(vT>.001){vec4 t=texel(uTex,vUV,log2(1.+vC));c=mix(vCol,t,vT);}a*=c.a*uAmt.y;o=vec4(c.rgb*uAmt.z*a,a);}`,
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
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uA,uB; uniform vec4 uT,uU; uniform vec2 uRes; uniform vec3 uEdge; // uT: type p soft angle, uU: centre, seed, width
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
const VIA = { fade: 0, wipe: 1, iris: 2, dissolve: 3, zoom: 4, leak: 5, glitch: 6, flash: 7 };

/* ---------------------------------------------------------------- the engine */
function create(canvas, opt = {}) {
  const W = canvas.width, H = canvas.height, FPS = opt.fps || 60;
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
  const P = { quad: prog(S.quadV, S.quadF), swarm: prog(S.swarmV, S.swarmF), line: prog(S.lineV, S.lineF) };
  for (const k of ["bg", "add", "mix", "bright", "blur", "post"]) P[k] = prog(S.fullV, S[k + "F"]);
  const unit = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, unit); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  function target(w, h, fmt) {
    const tex = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    const f = fmt === gl.RGBA32F ? gl.NEAREST : gl.LINEAR;
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); return { tex, fb, w, h };
  }
  const one = target(W, H, gl.RGBA16F), acc = target(W, H, F32 ? gl.RGBA32F : gl.RGBA16F), sA = target(W, H, gl.RGBA16F), sB = target(W, H, gl.RGBA16F), sC = target(W, H, gl.RGBA16F);
  const chain = []; for (let i = 1; i <= 6; i++) chain.push([target(Math.max(2, W >> i), Math.max(2, H >> i), gl.RGBA16F), target(Math.max(2, W >> i), Math.max(2, H >> i), gl.RGBA16F)]);
  const st = [target(W >> 2, H >> 2, gl.RGBA16F), target(W >> 2, H >> 2, gl.RGBA16F)];
  const bind = (unitNo, tex, loc) => { gl.activeTexture(gl.TEXTURE0 + unitNo); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unitNo); };
  const into = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, w || (t ? t.w : W), h || (t ? t.h : H)); };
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
  const b64 = async u => { const r = await fetch(u); if (!r.ok) fail(`${u} did not load (${r.status})`); const b = new Uint8Array(await r.arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
  /** Real HTML and CSS as a panel. css: string. fonts: [{family, url, weight}]. Images must be data: URLs. */
  function html(markup, w, h, o = {}) {
    const T = { tex: gl.createTexture(), w, h }, res = o.res || 2;
    waits.push((async () => {
      const faces = await Promise.all((o.fonts || opt.fonts || []).map(async f => `@font-face{font-family:"${f.family}";font-weight:${f.weight || 400};font-style:${f.style || "normal"};src:url(data:font/woff2;base64,${await b64(f.url)})}`));
      const d = document.createElement("div"); d.innerHTML = markup; const body = [...d.childNodes].map(n => new XMLSerializer().serializeToString(n)).join("");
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
      if (v.opacity > .002) kids.push({ tex: T.tex, uv: u.uv, w: u.w, h: u.h, x: u.x + v.x, y: u.y + v.y, z: v.z, rx: v.rx, ry: v.ry, rz: v.rz, scale: v.scale, opacity: clamp(v.opacity), blur: v.blur, emit: o.emit, wipe: o.wipe });
    }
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
      const w = (A.n.w || (A.n.tex && A.n.tex.w) || 0) / 2, h = (A.n.h || (A.n.tex && A.n.tex.h) || 0) / 2;
      for (const [x, y] of w ? [[-w, -h], [w, -h], [w, h], [-w, h]] : [[0, 0]]) { const p = screen(a.C, xf(A.m, x, y, 0)), r = screen(b.C, xf(B.m, x, y, 0)); if (p && r && Math.abs(p[0]) < W && Math.abs(p[1]) < H) m = Math.max(m, Math.hypot(p[0] - r[0], p[1] - r[1])); }
    } return Math.min(m, 4000);
  }
  function common(U, C, lens, jit, N) { gl.uniform4f(U.uCam, W / 2, H / 2, C.F, C.dist); gl.uniformMatrix4fv(U.uView, false, C.view); gl.uniform4f(U.uLens, lens[0] * C.lens, lens[1] * C.lens, C.focus, C.lens); gl.uniform3f(U.uJit, jit[0] * 2 / W, jit[1] * 2 / H, Math.sqrt(N)); }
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
      if (n.swarm) {
        const U = use("swarm"), sw = n.swarm, k = clamp(Math.floor(n.stage || 0), 0, sw.pairs.length - 1), q2 = sw.pairs[k]; gl.uniformMatrix4fv(U.uA, false, n.fromM ? mul(e.m, local(n.fromM)) : e.m); gl.uniformMatrix4fv(U.uB, false, n.toM ? mul(e.m, local(n.toM)) : e.m);
        const arc = n.arc || [0, 0, 0]; gl.uniform4f(U.uP, clamp(n.p || 0), n.stagger == null ? .6 : n.stagger, n.power || 3, n.spin || 0); gl.uniform4f(U.uArc, arc[0], arc[1], arc[2], n.swirl || 0); gl.uniform4f(U.uMix, q2.A.tex, q2.B.tex, q2.A.round, q2.B.round); gl.uniform4f(U.uAmt, n.size || 1, e.o, e.emit, 0);
        bind(0, sw.tex ? sw.tex.tex : blank, U.uTex); gl.bindVertexArray(q2.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sw.count); continue;
      }
      if (n.line) {
        const U = use("line"), pts = n.line, m = pts.length; if (m < 2) continue; const a = new Float32Array(m * 16); let len = [0]; for (let i = 1; i < m; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], (pts[i][2] || 0) - (pts[i - 1][2] || 0)));
        for (let i = 0; i < m; i++) { const p = pts[i], u = pts[Math.max(0, i - 1)], v = pts[Math.min(m - 1, i + 1)], d = [v[0] - u[0], v[1] - u[1], (v[2] || 0) - (u[2] || 0)], s = len[i] / (len[m - 1] || 1); a.set([p[0], p[1], p[2] || 0, ...d, -1, s, p[0], p[1], p[2] || 0, ...d, 1, s], i * 16); }
        gl.uniformMatrix4fv(U.uM, false, e.m); gl.uniform1f(U.uW, n.width || 3); setCol(U.uCol, color(n.color || "#fff"), e.o); gl.uniform4f(U.uRun, n.from || 0, n.to == null ? 1 : n.to, n.taper || 0, e.emit); gl.bindVertexArray(lineVao); gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf); gl.bufferData(gl.ARRAY_BUFFER, a, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, m * 2); continue;
      }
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
      into(chain[0][0]); gl.useProgram(P.bright.p); bind(0, src.tex, P.bright.u.uA); gl.uniform1f(P.bright.u.uK, p.threshold); full(); const U = P.blur.u; gl.useProgram(P.blur.p);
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
      const z = VIA[v.type]; gl.uniform4f(U.uT, z, p, v.soft == null ? (z === 3 ? .15 : .004) : v.soft, (v.angle || 0) * D); gl.uniform4f(U.uU, v.x || 0, v.y || 0, v.seed || 1, v.edge == null ? (z >= 5 ? 1 : 0) : v.edge); gl.uniform2f(U.uRes, W, H); const c = color(v.color || (z === 5 ? "#ff9a4d" : "#fff")); gl.uniform3f(U.uEdge, c[0], c[1], c[2]); full(); src = sC;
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
  return { W, H, gl, cfg, stats, layer, image, html, text, kinetic, swarm, tiles, shots, over, frame, show, report, ready, locate, timeline };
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
/* ---------------------------------------------------------------- drawing helpers for layers */
const draw = {
  box(x, a, b, w, h, r = 0, fill, line, lw = 1) { x.beginPath(); x.roundRect(a, b, w, h, r); if (fill) { x.fillStyle = fill; x.fill(); } if (line) { x.strokeStyle = line; x.lineWidth = lw; x.stroke(); } },
  text(x, s, a, b, o = {}) { x.font = FONT({ size: 16, weight: 500, ...o }); x.fillStyle = o.color || "#111"; x.textAlign = o.align || "left"; x.letterSpacing = (o.track || 0) + "px"; x.textBaseline = o.base || "alphabetic"; if (o.max) { let k = String(s); while (k.length > 1 && x.measureText(k).width > o.max) k = k.slice(0, -2) + "…"; s = k; } x.fillText(s, a, b); return x.measureText(s).width; },
  cursor(x, s = 1) { x.save(); x.scale(s, s); x.beginPath(); x.moveTo(3, 2); x.lineTo(3, 23); x.lineTo(8.4, 18.2); x.lineTo(11.9, 26); x.lineTo(15.6, 24.4); x.lineTo(12.2, 16.8); x.lineTo(19.3, 16.6); x.closePath(); x.fillStyle = "#111"; x.strokeStyle = "#fff"; x.lineWidth = 2; x.lineJoin = "round"; x.stroke(); x.fill(); x.restore(); },
};
window.Cine = { create, ease, seg, window: window_, keys, ramp, spring, path, hash, rng, noise, shake, beats, mix, clamp, arrange, draw, color };
})();
