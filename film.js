import * as THREE from 'three';

const SITE = window.SITE;
const $ = (s) => document.querySelector(s);
const el = (t, a = {}, ...k) => { const n = document.createElement(t); for (const i in a) n.setAttribute(i, a[i]); n.append(...k); return n; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ───────── words ─────────
$('#home h1').textContent = SITE.name; $('#tagline').append(...SITE.tagline.flatMap((l, i) => (i ? [' ', el('span', {}, l)] : [el('span', {}, l)])));
$('#back').textContent = SITE.name; $('#workTitle').textContent = SITE.workTitle; $('#socialsTitle').textContent = SITE.socialsTitle;
const list = $('#list'); list.append(...SITE.work.map(([a, b]) => el('div', {}, el('dt', {}, a), el('dd', {}, b))));
$('#socials').append(...SITE.socials.map(([a, u]) => { const l = el('a', { href: u }, a); if (/^https?:/.test(u)) { l.target = '_blank'; l.rel = 'noopener'; } return el('li', {}, l); }));

// ───────── picture ─────────
const canvas = $('#film'), veil = $('#veil'), home = $('#home'), work = $('#work'), music = $('#music'), cisum = $('#cisum');
let gl = null; try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { document.body.classList.add('flat'); }
// if the graphics card lets go, fall back to the same pictures standing still
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; music.pause(); cisum.pause(); document.body.classList.add('flat'); words(1); go(scene === 'work' ? 'work' : 'home', false); });
const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { ptr.tx = e.clientX / innerWidth * 2 - 1; ptr.ty = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
const PHONE = matchMedia('(pointer:coarse)').matches; let cap = 2;
function size(k = 1) { const d = Math.min(devicePixelRatio || 1, cap) * k; if (Math.abs(gl.getPixelRatio() - d) > .01 || size.w !== innerWidth || size.h !== innerHeight) { gl.setPixelRatio(d); gl.setSize(innerWidth, innerHeight, false); size.w = innerWidth; size.h = innerHeight; } }

const GRAIN = `
float gh(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 film(vec3 c,vec2 f,float t){float s=floor(t*24.)*7.31;float g=gh(f+s)+gh(f*.5+s+31.7)-1.;float l=dot(c,vec3(.3,.6,.1));return c+g*(.008+.026*sqrt(clamp(l,0.,1.))*(1.-.6*l));}`;
const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(new Error(src)); i.src = src; });
const tex = (img, alpha) => { const t = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = !!alpha; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.needsUpdate = true; gl.initTexture(t); return t; };
const shape = () => (innerWidth / innerHeight >= .9 ? 'L' : 'P');

// A photographed set: the rendered frame wrapped onto its own depth, so the camera can really move through it
class Place {
  constructor(name, soft, far) { this.name = name; this.soft = soft; this.far = far; this.ready = false; }
  async load() {
    const o = shape(); if (this.want === o) return; this.want = o; const base = `${this.name}-${o}-`;
    const [cam, plate, depth, slab] = await Promise.all([fetch(base + 'camera.json').then((r) => r.json()), loadImg(base + 'plate.jpg'), loadImg(base + 'depth.png'), loadImg(base + 'slab.webp')]);
    const crew = this.name === 'moon' ? await Promise.all([fetch('chimp.json').then((r) => r.json()), loadImg(`chimp-${o}.webp`)]).catch(() => null) : null; // the chimp at work, standing in the dust at his own distance
    if (this.want !== o) return; this.c = cam;
    const A = cam.aspect, t = Math.tan(cam.fovx_deg * Math.PI / 360), big = A >= 1 ? 2 * t : 2 * t / A;
    this.sx = 2 * t; this.sy = 2 * t / A; this.cx = (cam.shift_x || 0) * big; this.cy = (cam.shift_y || 0) * big; this.D = cam.slab.depth;
    const k = document.createElement('canvas'), W = k.width = depth.width, H = k.height = depth.height, g = k.getContext('2d', { willReadFrequently: true }); g.drawImage(depth, 0, 0);
    const D = g.getImageData(0, 0, W, H).data; let Q = new Float32Array(W * H); for (let i = 0; i < Q.length; i++) Q[i] = (D[i * 4] * 256 + D[i * 4 + 1]) / 65535;
    const R = this.soft; for (let pass = 0; R && pass < 2; pass++) for (const hor of [1, 0]) { // soften the fine relief so mouldings don't tear as the camera moves
      const O = new Float32Array(Q.length), n = hor ? W : H, m = hor ? H : W, s = hor ? 1 : W, p = hor ? W : 1;
      for (let j = 0; j < m; j++) { let sum = 0; const b = j * p; for (let i = -R; i <= R; i++) sum += Q[b + Math.min(n - 1, Math.max(0, i)) * s]; for (let i = 0; i < n; i++) { O[b + i * s] = sum / (2 * R + 1); sum += Q[b + Math.min(n - 1, i + R + 1) * s] - Q[b + Math.max(0, i - R) * s]; } } Q = O; }
    const at = (u, v) => { const X = clamp(u * W - .5, 0, W - 1), Y = clamp(v * H - .5, 0, H - 1), x = Math.min(W - 2, X | 0), y = Math.min(H - 2, Y | 0), a = X - x, b = Y - y, i = y * W + x, q = (Q[i] * (1 - a) + Q[i + 1] * a) * (1 - b) + (Q[i + W] * (1 - a) + Q[i + W + 1] * a) * b; return Math.min(this.far, cam.near / Math.max(q, 1e-6)); };
    const nx = A >= 1 ? 320 : 220, ny = Math.round(nx / A), pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), idx = new Uint32Array(nx * ny * 6); let p = 0, q = 0, n = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = j / ny, P = this.point(u, v, at(u, v)); pos[p++] = P[0]; pos[p++] = P[1]; pos[p++] = P[2]; uv[q++] = u; uv[q++] = 1 - v; }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx[n++] = a; idx[n++] = c; idx[n++] = b; idx[n++] = b; idx[n++] = c; idx[n++] = d; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.u = { t: { value: tex(plate) }, s: { value: tex(slab, true) }, k: { value: crew ? tex(crew[1], true) : null }, time: { value: 0 }, lift: { value: 0 }, white: { value: 0 } };
    const add = (g, frag, r, extra) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;uniform sampler2D t,s,k;uniform float time,lift,white;' + GRAIN + frag, uniforms: this.u, side: THREE.DoubleSide, ...extra })); m.frustumCulled = false; m.renderOrder = r; this.scene.add(m); return m; };
    this.scene = new THREE.Scene();
    add(geo, 'void main(){vec3 c=texture2D(t,vUv).rgb;c=mix(c,vec3(1.),lift);c=mix(c,vec3(1.),white);gl_FragColor=vec4(film(c,gl_FragCoord.xy,time),1.);}', 0, {});
    const a = this.point(0, 0, this.D), b = this.point(1, 1, this.D);
    add(new THREE.PlaneGeometry(b[0] - a[0], a[1] - b[1]), 'void main(){vec4 c=texture2D(s,vUv);c.rgb=mix(c.rgb,vec3(c.a),white);gl_FragColor=vec4(film(c.rgb,gl_FragCoord.xy,time)*step(.004,c.a),c.a);}', 1, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }).position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -this.D);
    if (crew) { const z = crew[0][o].depth, a = this.point(0, 0, z), b = this.point(1, 1, z); add(new THREE.PlaneGeometry(b[0] - a[0], a[1] - b[1]), 'void main(){vec4 c=texture2D(k,vUv);gl_FragColor=vec4(film(c.rgb,gl_FragCoord.xy,time)*step(.004,c.a),c.a);}', 2, { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }).position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -z); }
    this.cam = new THREE.Camera(); this.ready = true;
  }
  point(u, v, z) { return [((u - .5) * this.sx + this.cx) * z, ((.5 - v) * this.sy + this.cy) * z, -z]; }
  lens() { const A = innerWidth / innerHeight, over = .965; let hw, hh; if (A > this.sx / this.sy) { hw = this.sx / 2; hh = hw / A; } else { hh = this.sy / 2; hw = hh * A; } return { hw: hw * over, hh: hh * over, cx: this.cx, cy: this.cy + (this.drop || 0) * hh }; }
  draw(x, y, z, t, lift = 0, white = 0) {
    const L = this.lens(), n = .02; this.u.time.value = t; this.u.lift.value = lift; this.u.white.value = white;
    this.cam.projectionMatrix.makePerspective((L.cx - L.hw) * n, (L.cx + L.hw) * n, (L.cy + L.hh) * n, (L.cy - L.hh) * n, n, this.far * 1.5); this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    this.cam.position.set(x, y, -z); this.cam.updateMatrixWorld(); gl.render(this.scene, this.cam);
  }
  flank(n, x, y, z) { // tell the page where the monolith's edges are
    const b = this.c.slab.box_uv, L = this.lens(), d = this.D - z, px = (u, v) => { const P = this.point(u, v, this.D); return [(((P[0] - x) / d - L.cx) / L.hw * .5 + .5) * innerWidth, (.5 - ((P[1] - y) / d - L.cy) / L.hh * .5) * innerHeight]; };
    const l = px(b[0], b[1]), r = px(b[2], b[3]), s = n.style; s.setProperty('--l', l[0].toFixed(1) + 'px'); s.setProperty('--r', (innerWidth - r[0]).toFixed(1) + 'px'); s.setProperty('--t', l[1].toFixed(1) + 'px'); s.setProperty('--h', (r[1] - l[1]).toFixed(1) + 'px');
  }
}

// The corridor: one photographed stretch of it, repeated for as long as the ride lasts, exposed like a moving camera would
const SHAFT = { L: { prof: [1.95, 1.38, .62], eye: -.04, tan: [.75, .75 * 9 / 16], from: 3.51 }, P: { prof: [1.18, 1.95, .52], eye: -.08, tan: [.6 * 9 / 16, .6], from: 4.43 } };
class Shaft {
  async load() {
    const o = shape(); if (this.want === o) return; this.want = o; const img = await loadImg(`corridor-${o}-plate.jpg`); if (this.want !== o) return; const K = SHAFT[o]; this.K = K;
    const [W, H, C] = K.prof, r = Math.SQRT1_2, dc = (W + H - C) * r, e = K.eye; // eight walls: normal (x, y) and distance from the eye
    const walls = [[1, 0, W], [-1, 0, W], [0, 1, H - e], [0, -1, H + e], [r, r, dc - e * r], [-r, r, dc - e * r], [r, -r, dc + e * r], [-r, -r, dc + e * r]].map((v) => new THREE.Vector3(...v));
    this.u = { t: { value: tex(img) }, walls: { value: walls }, half: { value: new THREE.Vector2() }, tan: { value: new THREE.Vector2(...K.tan) }, texel: { value: img.width }, res: { value: new THREE.Vector2() }, time: { value: 0 }, dist: { value: 0 }, smear: { value: 0 }, door: { value: 90 }, white: { value: 0 }, from: { value: K.from } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `
      uniform sampler2D t;uniform vec3 walls[8];uniform vec2 half_,tan;uniform vec2 res;uniform float texel,time,dist,smear,door,white,from;`.replace('half_', 'half').replace(/\bhalf\b/g, 'hlf') + GRAIN + `
      const float STRETCH=4.6, PORT=19.2;
      vec3 plate(vec2 T,float k,float lod){vec2 q=T*k/tan*.5+.5;return textureLod(t,clamp(q,.002,.998),lod).rgb;}
      void main(){
        vec2 T=(gl_FragCoord.xy/res*2.-1.)*hlf;float z=1e4;
        for(int i=0;i<8;i++){float d=dot(walls[i].xy,T);if(d>1e-5)z=min(z,walls[i].z/d);}
        float dens=texel/(2.*tan.x)/(res.x/(2.*hlf.x));vec3 c=vec3(0.);float w=0.,j=gh(gl_FragCoord.xy+floor(time*60.)*3.7);
        for(int i=0;i<22;i++){float a=(float(i)+j)/22.-.5;float zz=z+a*smear;float open=door+a*smear;float g=1.-abs(a)*.8;vec3 s;
          if(zz<open){float zs=from+mod(max(zz,.05)+dist-from,STRETCH);float k=z/zs;s=plate(T,k,log2(max(1.,k*dens)));s*=1.+1.7*exp(-(open-zz)/2.6);s+=vec3(.9,.86,.8)*.22*exp(-(open-zz)/1.1);}
          else{float k=max(door,.2)/PORT;s=plate(T,k,log2(max(1.,k*dens)));}
          c+=s*s*g;w+=g;}
        c=sqrt(c/w);c=mix(c,vec3(1.),white);gl_FragColor=vec4(film(c,gl_FragCoord.xy,time),1.);}` }));
    m.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(m); this.cam = new THREE.Camera(); this.ready = true;
  }
  draw(q, t) { // q: 0..1 through the ride
    const K = this.K, A = innerWidth / innerHeight, P = K.tan[0] / K.tan[1], wide = 1 + .16 * ss(.1, .9, q); let hw, hh; if (A > P) { hw = K.tan[0]; hh = hw / A; } else { hh = K.tan[1]; hw = hh * A; }
    const total = 168, run = (x) => total * (.30 * x + .70 * Math.pow(x, 2.5)), speed = total * (.30 + 1.75 * Math.pow(q, 1.5)) / RIDE, u = this.u;
    u.hlf = u.half; u.half.value.set(hw * wide, hh * wide); gl.getDrawingBufferSize(u.res.value); u.time.value = t; u.dist.value = run(q) % 4.6 + 4.6; u.smear.value = speed * .034; u.door.value = Math.max(.15, total - run(q) + .4); u.white.value = ss(.955, 1, q); gl.render(this.scene, this.cam);
  }
}
const moon = new Place('moon', 1, 400), room = new Place('room', 3, 200), shaft = new Shaft();

// ───────── the film ─────────
// The music starts on the click. Its great chord lands 8.5 s in, exactly as the ride bursts into the white room.
// Going back is the same film run backwards, picture and sound: SPAN is where the reversed music starts.
const DIVE = 1.05, RIDE = 7.45, BURST = DIVE + RIDE, SPAN = 9.35; let scene = 'home', t0 = performance.now(), clock = null, hover = 0, near = 0, last = t0;
let back = false, t1 = 0, keys = false; // keys: the visitor is using a keyboard, so keep focus with them
addEventListener('keydown', () => { keys = true; }, true); addEventListener('pointerdown', () => { keys = false; }, true);
const ride = () => { const s = back ? cisum : music; let a = (performance.now() - clock) / 1000; if (!s.paused && s.currentTime > .05 && Math.abs(s.currentTime - a) < 1.2) a = s.currentTime; return back ? SPAN - a : a; };
const play = (s) => { try { s.currentTime = 0; s.volume = 1; const p = s.play(); if (p) p.catch(() => {}); } catch (e) { /* silent */ } };
function go(s, push = true) {
  scene = s; t0 = performance.now(); $('meta[name=theme-color]').content = s === 'work' ? '#b9bdb6' : '#000000'; $('#stage').style.backgroundColor = s === 'work' ? '#e4e6e0' : '#000'; home.hidden = s !== 'home'; work.hidden = s !== 'work'; document.body.dataset.scene = s; work.classList.toggle('in', s === 'work'); if (s === 'work') { work.scrollTop = list.scrollTop = 0; requestAnimationFrame(edges); } if (keys) $(s === 'work' ? '#back' : '#monolith').focus({ preventScroll: true });
  if (push) try { history.pushState(null, '', s === 'work' ? '#work' : location.pathname + location.search); } catch (e) { /* framed */ }
}
function enter() {
  if (scene !== 'home') return; if (!gl || still || !shaft.ready || !room.ready) { go('work'); return; }
  back = false; clock = performance.now(); scene = 'ride'; cisum.pause(); play(music);
}
const land = () => go('work');
function arrive() { cisum.pause(); go('home'); t0 = performance.now() - 3000; } // already there: no fade from black
function leave() {
  if (scene === 'ride') { (back ? cisum : music).pause(); if (back) arrive(); else land(); return; }
  if (scene !== 'work') return; if (!gl || still || !shaft.ready || !moon.ready) { music.pause(); go('home'); return; }
  music.pause(); back = true; clock = performance.now(); t1 = t0; scene = 'ride'; work.classList.remove('in'); play(cisum);
}
// the work list scrolls in its own window beside the monolith; the wheel works anywhere on the page
const edges = () => { const m = list.scrollHeight - list.clientHeight; list.classList.toggle('up', list.scrollTop > 4); list.classList.toggle('down', m - list.scrollTop > 4); };
list.addEventListener('scroll', edges, { passive: true }); work.addEventListener('wheel', (e) => { if (shape() === 'L' && !list.contains(e.target)) list.scrollTop += e.deltaY * (e.deltaMode ? 24 : 1); }, { passive: true });
const M = $('#monolith'); M.addEventListener('click', enter); for (const [e, v] of [['pointerenter', 1], ['pointerleave', 0]]) M.addEventListener(e, () => { hover = v; });
$('#back').addEventListener('click', leave); $('#return').addEventListener('click', leave); canvas.addEventListener('click', () => { if (scene === 'ride') leave(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });
addEventListener('popstate', () => { music.pause(); cisum.pause(); go(location.hash === '#work' ? 'work' : 'home', false); });

const line = $('#tagline'), words = (o) => { line.style.opacity = o; };

function frame(now) {
  if (!gl) return; requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000, held = (now - t0) / 1000, par = still ? 0 : 1; if (document.hidden) return;
  ptr.x += (ptr.tx - ptr.x) * (1 - Math.exp(-dt * 2.4)); ptr.y += (ptr.ty - ptr.y) * (1 - Math.exp(-dt * 2.4)); near += (hover - near) * (1 - Math.exp(-dt * 3));
  let black = 0; const f = scene === 'ride' ? ride() : 0;
  if (scene === 'ride' && back && f <= 0) { arrive(); return; }
  if (scene === 'home' || (scene === 'ride' && f < DIVE)) {
    const dive = scene === 'ride' ? f / DIVE : 0, push = ss(0, 1, dive), in_ = scene === 'ride' ? 3 : held; if (!moon.ready) { veil.style.opacity = 1; return; }
    if (home.hidden) { home.hidden = false; work.hidden = true; } size(); moon.drop = (shape() === 'P' ? .26 : .12) * (1 - push); const D = moon.D, rest = still ? 0 : .035 * (1 - Math.exp(-in_ / 12)) + .02 * near, z = D * mix(rest, .985, push * push * .7 + push * .3), x = ptr.x * D * .006 * par * (1 - push), y = -ptr.y * D * .002 * par * (1 - push);
    moon.draw(x, y, z, t); if (!dive) moon.flank(home, x, y, z); words(dive ? 1 - ss(0, .28, dive) : ss(.2, 1.8, in_)); black = Math.max(dive ? 0 : 1 - ss(0, 1.3, in_), ss(.80, .97, dive));
  } else if (scene === 'ride' && f < BURST) {
    home.hidden = true; work.hidden = true; size(PHONE ? .6 : .8); shaft.draw(clamp((f - DIVE) / RIDE), t);
  } else if (scene === 'ride' && !back) { land(); return; } else {
    if (!room.ready) { veil.style.opacity = 1; return; } home.hidden = true; const since = back && scene === 'ride' ? (now - t1) / 1000 : held, gone = back && scene === 'ride' ? 1 - (f - BURST) / (SPAN - BURST) : 0;
    size(); const P = shape() === 'P', D = room.D; room.drop = P ? -.30 : 0; const z = D * ((still ? 0 : .03 * (1 - Math.exp(-since / 10))) - .03 * gone * gone), x = ptr.x * D * .006 * par, y = -ptr.y * D * .002 * par;
    const wash = Math.max(still ? 0 : Math.pow(1 - ss(0, 2.2, since), 2), ss(0, 1, gone)); gl.setClearColor(new THREE.Color().setRGB(mix(.89, 1, wash), mix(.90, 1, wash), mix(.88, 1, wash)), 1); room.draw(x, y, z, t, .28, wash); gl.setClearColor(0, 1); if (scene === 'work') room.flank(work, x, y, z); work.style.opacity = gone ? 1 - ss(0, .5, gone) : '';
  }
  canvas.style.opacity = scene === 'work' && shape() === 'P' ? 1 - ss(.12, .55, work.scrollTop / innerHeight) : 1; // on phones the room fades to paper as the list comes up
  veil.style.opacity = black;
  if (++seen > 90) { slow = slow * .97 + (dt > .030 ? .03 : 0); if (slow > .6 && cap > 1) { cap = cap > 1.5 ? 1.5 : 1; slow = 0; seen = 0; } }
}
let slow = 0, seen = 0;

async function start() {
  if (location.hash === '#work' || /^#(transmit|socials|communication|links|writing)$/.test(location.hash)) go('work', false);
  if (!gl) { veil.style.opacity = 0; words(1); return; }
  gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setClearColor(0, 1);
  const order = scene === 'work' ? [room, moon, shaft] : [moon, shaft, room];
  await Promise.all([order[0].load(), document.fonts.load('400 40px Jost')]).catch(() => {}); t0 = performance.now(); requestAnimationFrame(frame);
  for (const p of order.slice(1)) await p.load().catch(() => {});
}
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { for (const p of [moon, shaft, room]) p.load().catch(() => {}); }, 120); });
window.__film = { ready: () => moon.ready && shaft.ready && room.ready, scene: () => scene, at: (s, b) => { back = !!b; clock = performance.now() - (b ? SPAN - s : s) * 1000; scene = 'ride'; music.pause(); cisum.pause(); }, go };
start();
