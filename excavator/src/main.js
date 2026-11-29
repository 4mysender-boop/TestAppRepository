// CYBERDIG '99 — first-person excavator simulator, 90s retro cyberpunk style.
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Controls. Keys use KeyboardEvent.code so they work with any keyboard layout
// (including Ukrainian). Edit this table to remap.
// ---------------------------------------------------------------------------
const KEYMAP = {
  KeyQ: 'leftFwd',      // ліва гусениця вперед
  KeyA: 'leftBack',     // ліва гусениця назад
  KeyW: 'rightFwd',     // права гусениця вперед
  KeyS: 'rightBack',    // права гусениця назад
  KeyZ: 'swingCCW',     // башта проти годинникової
  KeyX: 'swingCW',      // башта за годинниковою
  ArrowLeft: 'boomUp',  // підняти стрілу
  ArrowRight: 'boomDown', // опустити стрілу
  ArrowUp: 'bucketUp',  // підняти (підгорнути) ковш
  ArrowDown: 'bucketDown', // опустити (відкрити) ковш
  KeyE: 'stickOut',     // рукоять від себе (додатково)
  KeyD: 'stickIn',      // рукоять до себе (додатково)
};

// ---------------------------------------------------------------------------
// Renderer — low internal resolution, upscaled with nearest filtering.
// ---------------------------------------------------------------------------
const INTERNAL_WIDTH = 640;
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const FOG_COLOR = new THREE.Color(0x2a0b3d);
scene.fog = new THREE.Fog(FOG_COLOR, 25, 150);
scene.background = FOG_COLOR;

const camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 900);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const iw = INTERNAL_WIDTH, ih = Math.round(INTERNAL_WIDTH * h / w);
  renderer.setSize(iw, ih, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// Lights
scene.add(new THREE.HemisphereLight(0x8a5cff, 0x2a0830, 1.1));
const sunLight = new THREE.DirectionalLight(0xff7ad9, 1.6);
sunLight.position.set(-0.3, 0.5, -1).multiplyScalar(100);
scene.add(sunLight);
const fillLight = new THREE.DirectionalLight(0x29e6ff, 0.7);
fillLight.position.set(1, 0.6, 0.8).multiplyScalar(100);
scene.add(fillLight);

// ---------------------------------------------------------------------------
// Sky dome, synthwave sun, mountains, city skyline
// ---------------------------------------------------------------------------
{
  const skyGeo = new THREE.SphereGeometry(800, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform float uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        float y = vDir.y;
        vec3 horizon = vec3(1.0,0.28,0.55);
        vec3 mid = vec3(0.35,0.06,0.45);
        vec3 top = vec3(0.03,0.01,0.12);
        vec3 c = mix(horizon, mid, smoothstep(0.0,0.18,y));
        c = mix(c, top, smoothstep(0.15,0.6,y));
        if (y < 0.0) c = vec3(0.16,0.04,0.24);
        vec2 sp = floor(vec2(atan(vDir.z, vDir.x)*180.0, y*180.0));
        float s = step(0.995, hash(sp)) * smoothstep(0.12,0.4,y);
        s *= 0.6 + 0.4*sin(uTime*3.0 + hash(sp)*30.0);
        c += vec3(s);
        gl_FragColor = vec4(c,1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'sky';
  scene.add(sky);
  scene.userData.skyMat = skyMat;

  // Sun
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const g = sc.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#fff36b'); grad.addColorStop(0.5, '#ff9a3c'); grad.addColorStop(1, '#ff2a8a');
  g.fillStyle = grad; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 9; i++) {
    const y = 140 + i * 13, hgt = 2 + i * 1.1;
    g.fillRect(0, y, 256, hgt);
  }
  const sunTex = new THREE.CanvasTexture(sc); sunTex.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(170, 170),
    new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, fog: false, depthWrite: false }));
  sun.position.set(-120, 60, -560);
  sun.lookAt(0, 0, 0);
  sun.renderOrder = -1;
  scene.add(sun);

  // Wireframe mountain ring
  const seg = 90, R = 420;
  const pos = [];
  const rnd = mulberry32(7);
  const peaks = [];
  for (let i = 0; i <= seg; i++) peaks.push(15 + rnd() * 55 * (0.5 + 0.5 * Math.sin(i * 0.7)));
  peaks[seg] = peaks[0];
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const p0 = [Math.cos(a0) * R, -2, Math.sin(a0) * R];
    const p1 = [Math.cos(a1) * R, -2, Math.sin(a1) * R];
    const pk = [Math.cos(am) * (R + 20), Math.max(peaks[i], peaks[i + 1]), Math.sin(am) * (R + 20)];
    pos.push(...p0, ...pk, ...p1);
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mFill = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: 0x14031f, side: THREE.DoubleSide, fog: false }));
  const mWire = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: 0xff2bd6, wireframe: true, fog: false }));
  scene.add(mFill, mWire);

  // City skyline (off to the right, so the sun stays visible)
  const winC = document.createElement('canvas'); winC.width = 32; winC.height = 64;
  const wg = winC.getContext('2d');
  wg.fillStyle = '#0b0614'; wg.fillRect(0, 0, 32, 64);
  for (let y = 4; y < 64; y += 8) for (let x = 4; x < 32; x += 8) {
    if (rnd() < 0.4) { wg.fillStyle = ['#29e6ff', '#ff2bd6', '#ffd23f'][Math.floor(rnd() * 3)]; wg.fillRect(x, y, 4, 3); }
  }
  const winTex = new THREE.CanvasTexture(winC); winTex.colorSpace = THREE.SRGBColorSpace;
  winTex.wrapS = winTex.wrapT = THREE.RepeatWrapping;
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI * 0.42 + (i / 26) * Math.PI * 0.8 + rnd() * 0.03;
    const r = 340 + rnd() * 40;
    const w = 14 + rnd() * 16, h = 25 + rnd() * 75;
    const t = winTex.clone(); t.repeat.set(Math.max(1, Math.round(w / 12)), Math.max(1, Math.round(h / 16))); t.needsUpdate = true;
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshBasicMaterial({ map: t, fog: false }));
    b.position.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r);
    b.rotation.y = -a;
    addEdgesTo(b, rnd() < 0.5 ? 0xff2bd6 : 0x29e6ff);
    scene.add(b);
    if (rnd() < 0.35) {
      const ant = new THREE.Mesh(new THREE.BoxGeometry(0.8, 14, 0.8), new THREE.MeshBasicMaterial({ color: 0xff2bd6, fog: false }));
      ant.position.set(b.position.x, h + 5, b.position.z);
      scene.add(ant);
    }
  }
}
function addEdgesTo(mesh, color) {
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color, fog: false })));
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Deformable terrain (heightmap)
// ---------------------------------------------------------------------------
const T_SIZE = 120;            // metres
const T_N = 240;               // cells per side
const CELL = T_SIZE / T_N;     // 0.5 m
const CELL_AREA = CELL * CELL;
const T_HALF = T_SIZE / 2;
const VN = T_N + 1;
const heights = new Float32Array(VN * VN);
const origHeights = new Float32Array(VN * VN);
const MIN_H = -7;

function baseHeight(x, z) {
  let h = 0.35 * Math.sin(x * 0.11) * Math.cos(z * 0.09) + 0.2 * Math.sin(x * 0.31 + z * 0.17);
  const mound = (cx, cz, r, hh) => hh * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
  h += mound(3, -12, 4.5, 2.6);
  h += mound(-6, -18, 6, 3.5);
  h += mound(14, 4, 5, 2.2);
  h += mound(18, -14, 7, 4.5);
  // flatten pad under the start position
  const d = Math.hypot(x, z);
  h *= THREE.MathUtils.smoothstep(d, 3, 7);
  // fade to 0 near edges so the outer ground plane meets it
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h *= 1 - THREE.MathUtils.smoothstep(edge, T_HALF - 12, T_HALF - 1);
  return h;
}

for (let iz = 0; iz < VN; iz++) for (let ix = 0; ix < VN; ix++) {
  const x = -T_HALF + ix * CELL, z = -T_HALF + iz * CELL;
  const h = baseHeight(x, z);
  heights[iz * VN + ix] = h; origHeights[iz * VN + ix] = h;
}

const terrainPos = new Float32Array(VN * VN * 3);
const terrainDug = new Float32Array(VN * VN);
for (let iz = 0; iz < VN; iz++) for (let ix = 0; ix < VN; ix++) {
  const i = iz * VN + ix;
  terrainPos[i * 3] = -T_HALF + ix * CELL;
  terrainPos[i * 3 + 1] = heights[i];
  terrainPos[i * 3 + 2] = -T_HALF + iz * CELL;
}
const idx = new Uint32Array(T_N * T_N * 6);
{
  let k = 0;
  for (let iz = 0; iz < T_N; iz++) for (let ix = 0; ix < T_N; ix++) {
    const a = iz * VN + ix, b = a + 1, c = a + VN, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b;
    idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
}
const terrainGeo = new THREE.BufferGeometry();
const posAttr = new THREE.BufferAttribute(terrainPos, 3);
const dugAttr = new THREE.BufferAttribute(terrainDug, 1);
posAttr.setUsage(THREE.DynamicDrawUsage); dugAttr.setUsage(THREE.DynamicDrawUsage);
terrainGeo.setAttribute('position', posAttr);
terrainGeo.setAttribute('aDug', dugAttr);
terrainGeo.setIndex(new THREE.BufferAttribute(idx, 1));
terrainGeo.computeBoundingSphere();

const groundUniforms = {
  uTime: { value: 0 },
  uFogColor: { value: FOG_COLOR },
  uFogNear: { value: 25 }, uFogFar: { value: 150 },
  uSunDir: { value: sunLight.position.clone().normalize() },
  uZone: { value: new THREE.Vector3(-7.5, -2.5, 4.0) }, // (x, z, radius)
};
const groundMat = new THREE.ShaderMaterial({
  uniforms: groundUniforms,
  vertexShader: `
    attribute float aDug;
    varying vec3 vWorld; varying float vDug; varying float vDist;
    void main(){
      vec4 wp = modelMatrix * vec4(position,1.0);
      vWorld = wp.xyz; vDug = aDug;
      vec4 mv = viewMatrix * wp; vDist = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    uniform float uTime; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;
    uniform vec3 uSunDir; uniform vec3 uZone;
    varying vec3 vWorld; varying float vDug; varying float vDist;
    float gridLine(vec2 p, float spacing, float width){
      vec2 g = abs(fract(p/spacing - 0.5) - 0.5) / fwidth(p/spacing);
      return 1.0 - clamp(min(g.x,g.y) - width, 0.0, 1.0);
    }
    void main(){
      vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
      if (n.y < 0.0) n = -n;
      float diff = max(dot(n, normalize(uSunDir)), 0.0);
      float amb = 0.35 + 0.25*n.y;
      vec3 base = vec3(0.17,0.06,0.26);
      vec3 soil = vec3(0.55,0.20,0.16);
      vec3 deep = vec3(0.30,0.08,0.10);
      float d = abs(vDug);
      vec3 col = mix(base, soil, smoothstep(0.03, 0.35, d));
      col = mix(col, deep, smoothstep(1.5, 4.0, vDug));
      col *= amb + diff*0.9;
      // dithered height bands
      float band = step(0.5, fract(vWorld.y*2.0)) * 0.05;
      col += band;
      // neon grid
      float g1 = gridLine(vWorld.xz, 4.0, 0.2);
      float g2 = gridLine(vWorld.xz, 1.0, 0.0) * 0.25;
      float pulse = 0.75 + 0.25*sin(uTime*2.0 - length(vWorld.xz)*0.15);
      vec3 gridCol = mix(vec3(0.15,0.9,1.0), vec3(1.0,0.2,0.85), smoothstep(0.1, 0.6, d));
      col = mix(col, gridCol, max(g1*pulse, g2) * (1.0 - smoothstep(60.0, 140.0, vDist)));
      // dump zone ring
      float zr = length(vWorld.xz - uZone.xy);
      float ring = smoothstep(0.25, 0.0, abs(zr - uZone.z)) + smoothstep(0.12, 0.0, abs(zr - uZone.z*0.6))*0.6;
      float zfill = step(zr, uZone.z) * (0.08 + 0.06*sin(uTime*4.0));
      col = mix(col, vec3(1.0,0.85,0.2), clamp(ring*(0.7+0.3*sin(uTime*5.0)) + zfill, 0.0, 1.0));
      float f = smoothstep(uFogNear, uFogFar, vDist);
      col = mix(col, uFogColor, f);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
});
const terrain = new THREE.Mesh(terrainGeo, groundMat);
scene.add(terrain);

// Outer ground around the dig site
{
  const og = new THREE.PlaneGeometry(1200, 1200, 1, 1);
  og.rotateX(-Math.PI / 2);
  og.setAttribute('aDug', new THREE.Float32BufferAttribute(new Float32Array(4), 1));
  // cut-out is unnecessary; just sit slightly lower
  const outer = new THREE.Mesh(og, groundMat);
  outer.position.y = -0.03;
  scene.add(outer);
}

function hIndex(ix, iz) { return iz * VN + ix; }
function terrainHeight(x, z) {
  const fx = (x + T_HALF) / CELL, fz = (z + T_HALF) / CELL;
  if (fx < 0 || fz < 0 || fx >= T_N || fz >= T_N) return 0;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const tx = fx - ix, tz = fz - iz;
  const h00 = heights[hIndex(ix, iz)], h10 = heights[hIndex(ix + 1, iz)];
  const h01 = heights[hIndex(ix, iz + 1)], h11 = heights[hIndex(ix + 1, iz + 1)];
  return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
}

let dirtyMin = Infinity, dirtyMax = -Infinity;
function markDirty(i) { if (i < dirtyMin) dirtyMin = i; if (i > dirtyMax) dirtyMax = i; }
function flushTerrain() {
  if (dirtyMin > dirtyMax) return;
  for (let i = dirtyMin; i <= dirtyMax; i++) {
    terrainPos[i * 3 + 1] = heights[i];
    terrainDug[i] = origHeights[i] - heights[i];
  }
  posAttr.clearUpdateRanges(); dugAttr.clearUpdateRanges();
  posAttr.addUpdateRange(dirtyMin * 3, (dirtyMax - dirtyMin + 1) * 3);
  dugAttr.addUpdateRange(dirtyMin, dirtyMax - dirtyMin + 1);
  posAttr.needsUpdate = true; dugAttr.needsUpdate = true;
  dirtyMin = Infinity; dirtyMax = -Infinity;
}

function cellRange(x, z, r) {
  const ix0 = Math.max(1, Math.floor((x - r + T_HALF) / CELL));
  const ix1 = Math.min(T_N - 1, Math.ceil((x + r + T_HALF) / CELL));
  const iz0 = Math.max(1, Math.floor((z - r + T_HALF) / CELL));
  const iz1 = Math.min(T_N - 1, Math.ceil((z + r + T_HALF) / CELL));
  return [ix0, ix1, iz0, iz1];
}

// Remove soil above a bowl-shaped surface centred at (x, y, z). Returns m³ removed.
function digAt(x, y, z, radius, maxVol) {
  const [ix0, ix1, iz0, iz1] = cellRange(x, z, radius);
  let removed = 0;
  const cuts = [];
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    const vx = -T_HALF + ix * CELL, vz = -T_HALF + iz * CELL;
    const d = Math.hypot(vx - x, vz - z);
    if (d > radius) continue;
    const target = Math.max(MIN_H, y + (d / radius) ** 2 * 0.6);
    const i = hIndex(ix, iz);
    if (heights[i] > target) { const dv = (heights[i] - target) * CELL_AREA; cuts.push(i, target, dv); removed += dv; }
  }
  if (removed <= 0) return 0;
  const k = Math.min(1, maxVol / removed);
  for (let c = 0; c < cuts.length; c += 3) {
    const i = cuts[c];
    heights[i] -= (heights[i] - cuts[c + 1]) * k;
    markDirty(i);
  }
  relax(x, z, radius + 2);
  return removed * k;
}

// Deposit volume as a little heap.
function depositAt(x, z, vol, radius = 1.1) {
  const [ix0, ix1, iz0, iz1] = cellRange(x, z, radius);
  let wsum = 0;
  const ws = [];
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    const vx = -T_HALF + ix * CELL, vz = -T_HALF + iz * CELL;
    const d2 = (vx - x) ** 2 + (vz - z) ** 2;
    if (d2 > radius * radius) continue;
    const w = Math.exp(-d2 / (radius * radius * 0.35));
    ws.push(hIndex(ix, iz), w); wsum += w;
  }
  if (wsum <= 0) return;
  for (let c = 0; c < ws.length; c += 2) {
    const i = ws[c];
    heights[i] += vol * ws[c + 1] / wsum / CELL_AREA;
    markDirty(i);
  }
  relax(x, z, radius + 2.5);
}

// Angle-of-repose relaxation (volume-preserving).
const MAX_SLOPE = 0.38; // per 0.5 m cell → ~37°
function relax(x, z, r, iters = 3) {
  const [ix0, ix1, iz0, iz1] = cellRange(x, z, r);
  for (let it = 0; it < iters; it++) {
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const i = hIndex(ix, iz);
      const nb = [i + 1, i - 1, i + VN, i - VN];
      for (const j of nb) {
        const diff = heights[i] - heights[j];
        if (diff > MAX_SLOPE) {
          const m = (diff - MAX_SLOPE) * 0.25;
          heights[i] -= m; heights[j] += m;
          markDirty(i); markDirty(j);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Props: lamps, barrels, dump-zone pylons
// ---------------------------------------------------------------------------
const neonMats = {};
function neonLine(color) {
  if (!neonMats[color]) neonMats[color] = new THREE.LineBasicMaterial({ color });
  return neonMats[color];
}
function box(w, h, d, color, edge, opts = {}) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = opts.mat || new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: opts.emissive || 0x000000 });
  const m = new THREE.Mesh(geo, mat);
  if (edge !== undefined && edge !== null) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), neonLine(edge)));
  return m;
}
function addEdges(mesh, color, thresh = 20) {
  mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, thresh), neonLine(color)));
  return mesh;
}

const ZONE = { x: groundUniforms.uZone.value.x, z: groundUniforms.uZone.value.y, r: groundUniforms.uZone.value.z };
{
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    const p = box(0.3, 3, 0.3, 0x1a0b25, 0xffd23f);
    const px = ZONE.x + Math.cos(a) * (ZONE.r + 0.5), pz = ZONE.z + Math.sin(a) * (ZONE.r + 0.5);
    p.position.set(px, terrainHeight(px, pz) + 1.5, pz);
    const top = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    top.position.y = 1.8; p.add(top);
    scene.add(p);
  }
  // sign
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#12051c'; g.fillRect(0, 0, 256, 64);
  g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.strokeRect(3, 3, 250, 58);
  g.fillStyle = '#ffd23f'; g.font = 'bold 30px monospace'; g.textAlign = 'center'; g.fillText('DUMP ZONE', 128, 43);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
  sign.position.set(ZONE.x, 4.2, ZONE.z - ZONE.r - 0.5);
  scene.add(sign);
  scene.userData.zoneSign = sign;
}
{
  const rnd = mulberry32(42);
  const lampColors = [0xff2bd6, 0x29e6ff];
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2;
    const r = 34 + rnd() * 10;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const col = lampColors[i % 2];
    const pole = box(0.25, 7, 0.25, 0x120818, col);
    pole.position.set(x, terrainHeight(x, z) + 3.5, z);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.4), new THREE.MeshBasicMaterial({ color: col }));
    head.position.set(0, 3.5, 0); pole.add(head);
    scene.add(pole);
  }
  for (let i = 0; i < 10; i++) {
    const x = (rnd() - 0.5) * 70, z = (rnd() - 0.5) * 70;
    if (Math.hypot(x, z) < 12) continue;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1, 8), new THREE.MeshLambertMaterial({ color: 0x3a1050, flatShading: true }));
    addEdges(b, rnd() < 0.5 ? 0x8cff5a : 0xff2bd6);
    b.position.set(x, terrainHeight(x, z) + 0.5, z);
    scene.add(b);
  }
}

// ---------------------------------------------------------------------------
// Excavator model
// ---------------------------------------------------------------------------
const C_BODY = 0x2b1640, C_DARK = 0x150a1f, C_ACCENT = 0xffb000, C_METAL = 0x3a3350;
const E_CYAN = 0x29e6ff, E_PINK = 0xff2bd6, E_YEL = 0xffd23f;

const machine = new THREE.Group();     // undercarriage (tracks)
scene.add(machine);
const turret = new THREE.Group();      // upper structure (swings)
turret.position.y = 1.2;
machine.add(turret);

// --- Tracks
function makeTrackTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 16;
  const g = c.getContext('2d');
  g.fillStyle = '#1a1424'; g.fillRect(0, 0, 64, 16);
  for (let x = 0; x < 64; x += 8) { g.fillStyle = '#4a4060'; g.fillRect(x, 0, 4, 16); g.fillStyle = '#29e6ff'; g.fillRect(x, 7, 1, 2); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(8, 1);
  return t;
}
const tracks = [];
for (const side of [-1, 1]) {
  const tex = makeTrackTexture();
  const tr = box(0.75, 0.9, 4.6, 0xffffff, E_CYAN, { mat: new THREE.MeshLambertMaterial({ map: tex, flatShading: true }) });
  tr.position.set(side * 1.25, 0.45, 0);
  machine.add(tr);
  for (const zz of [-1.9, 1.9]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.8, 10), new THREE.MeshLambertMaterial({ color: C_METAL, flatShading: true }));
    wheel.rotation.z = Math.PI / 2; wheel.position.set(side * 1.25, 0.45, zz);
    addEdges(wheel, E_PINK);
    machine.add(wheel);
  }
  tracks.push(tex);
}
{
  const frame = box(1.8, 0.5, 3.2, C_DARK, E_PINK);
  frame.position.set(0, 0.7, 0); machine.add(frame);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.3, 16), new THREE.MeshLambertMaterial({ color: C_METAL, flatShading: true }));
  ring.position.y = 1.05; addEdges(ring, E_CYAN); machine.add(ring);
}

// --- Upper structure
{
  const deck = box(2.6, 0.9, 3.8, C_BODY, E_PINK);
  deck.position.set(0, 0.45, 0.4); turret.add(deck);
  const counter = box(2.6, 1.0, 0.8, C_DARK, E_YEL);
  counter.position.set(0, 1.0, 2.0); turret.add(counter);
  const hood = box(1.3, 0.6, 2.4, C_BODY, E_CYAN);
  hood.position.set(0.6, 1.2, 0.9); turret.add(hood);
  for (let i = 0; i < 5; i++) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.02, 0.08), new THREE.MeshBasicMaterial({ color: E_PINK }));
    v.position.set(0.6, 1.51, 0.2 + i * 0.3); turret.add(v);
  }
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.8, 8), new THREE.MeshLambertMaterial({ color: C_METAL }));
  exhaust.position.set(1.0, 1.8, 1.4); turret.add(exhaust);
  scene.userData.exhaust = exhaust;
  // stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.08, 3.82), new THREE.MeshBasicMaterial({ color: C_ACCENT }));
  stripe.position.set(0, 0.75, 0.4); turret.add(stripe);
}

// --- Cab (operator sits here)
const cab = new THREE.Group();
cab.position.set(-0.7, 0.9, -0.8); // cab centre on top of deck, left-front
turret.add(cab);
{
  const W = 1.1, H = 1.65, D = 1.7;
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x1c0f28, flatShading: true });
  const pillar = (x, z) => {
    const p = box(0.07, H, 0.07, 0, E_CYAN, { mat: frameMat });
    p.position.set(x, H / 2, z); cab.add(p);
  };
  pillar(-W / 2, -D / 2); pillar(W / 2, -D / 2); pillar(-W / 2, D / 2); pillar(W / 2, D / 2);
  pillar(W / 2, -0.15);
  const roof = box(W + 0.1, 0.08, D + 0.1, 0, E_PINK, { mat: frameMat });
  roof.position.set(0, H, 0); cab.add(roof);
  // roof underside with lights
  const roofLight = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: E_PINK }));
  roofLight.position.set(0, H - 0.05, -0.3); cab.add(roofLight);
  // floor
  const floor = box(W, 0.06, D, 0, null, { mat: frameMat });
  floor.position.set(0, 0.03, 0); cab.add(floor);
  // front bar & dashboard
  const bar = box(W, 0.06, 0.06, 0, E_CYAN, { mat: frameMat });
  bar.position.set(0, 0.55, -D / 2); cab.add(bar);
  const lowerGlassBar = box(W, 0.04, 0.04, 0, E_PINK, { mat: frameMat });
  lowerGlassBar.position.set(0, 0.25, -D / 2); cab.add(lowerGlassBar);
  // side rails
  for (const s of [-1, 1]) {
    const rail = box(0.05, 0.05, D, 0, E_CYAN, { mat: frameMat });
    rail.position.set(s * W / 2, 0.6, 0); cab.add(rail);
    const lower = box(0.04, 0.5, D, 0, null, { mat: frameMat });
    lower.position.set(s * W / 2, 0.3, 0); cab.add(lower);
  }
  // glass (tinted)
  const glassMat = new THREE.MeshBasicMaterial({ color: 0x29e6ff, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(W, H - 0.6), glassMat);
  front.position.set(0, 0.6 + (H - 0.6) / 2, -D / 2); cab.add(front);
  // dashboard console with screen
  const dash = box(0.9, 0.12, 0.3, 0, E_PINK, { mat: frameMat });
  dash.position.set(0, 0.55, -D / 2 + 0.2); dash.rotation.x = 0.3; cab.add(dash);
  const sC = document.createElement('canvas'); sC.width = 128; sC.height = 64;
  const screenTex = new THREE.CanvasTexture(sC); screenTex.magFilter = THREE.NearestFilter; screenTex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), new THREE.MeshBasicMaterial({ map: screenTex }));
  screen.position.set(0.22, 0.66, -D / 2 + 0.22); screen.rotation.x = -0.6; screen.rotation.y = -0.25;
  cab.add(screen);
  scene.userData.cabScreen = { canvas: sC, tex: screenTex };
  // seat
  const seat = box(0.5, 0.12, 0.5, 0x351a4a, E_PINK);
  seat.position.set(0, 0.45, 0.25); cab.add(seat);
  const back = box(0.5, 0.7, 0.1, 0x351a4a, E_PINK);
  back.position.set(0, 0.85, 0.52); cab.add(back);
}
// Levers (visible from the seat): track levers + two joysticks
const levers = {};
function makeLever(name, x, y, z, color) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 6), new THREE.MeshLambertMaterial({ color: 0x777788 }));
  rod.position.y = 0.15; g.add(rod);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color }));
  knob.position.y = 0.31; g.add(knob);
  cab.add(g);
  levers[name] = g;
}
makeLever('trackL', -0.1, 0.42, -0.55, E_CYAN);
makeLever('trackR', 0.1, 0.42, -0.55, E_CYAN);
makeLever('joyL', -0.36, 0.55, -0.05, E_PINK);
makeLever('joyR', 0.36, 0.55, -0.05, E_PINK);

// Operator eye point
const eye = new THREE.Object3D();
eye.position.set(0, 1.28, 0.2);
cab.add(eye);

// Cab work lights
{
  const wl = new THREE.SpotLight(0xffe9c0, 30, 30, 0.6, 0.5, 1.5);
  wl.position.set(0, 1.6, -0.9);
  cab.add(wl);
  const tgt = new THREE.Object3D(); tgt.position.set(0.8, -1.5, -8); cab.add(tgt);
  wl.target = tgt;
}

// --- Boom / stick / bucket
const boomPivot = new THREE.Group();
boomPivot.position.set(0.5, 1.0, -1.45);
turret.add(boomPivot);
const BOOM_LEN = 5.4;
const BOOM_KNEE = new THREE.Vector3(0, 1.0, -2.8);
function beam(from, to, w, h, color, edge) {
  const len = from.distanceTo(to);
  const m = box(w, h, len, color, edge);
  m.position.copy(from).add(to).multiplyScalar(0.5);
  m.lookAt(m.position.clone().add(new THREE.Vector3().subVectors(to, from)));
  return m;
}
{
  // lookAt on a child works in parent space only if parent is identity at build time — build while pivots are unrotated.
  boomPivot.add(beam(new THREE.Vector3(0, 0, 0.2), BOOM_KNEE, 0.5, 0.6, C_ACCENT, E_PINK));
  boomPivot.add(beam(BOOM_KNEE, new THREE.Vector3(0, 0, -BOOM_LEN), 0.45, 0.55, C_ACCENT, E_PINK));
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.04, 1.6), new THREE.MeshBasicMaterial({ color: E_CYAN }));
  tag.position.copy(BOOM_KNEE).multiplyScalar(0.55); tag.position.y += 0.31;
  tag.lookAt(tag.position.clone().add(BOOM_KNEE)); boomPivot.add(tag);
}
const stickPivot = new THREE.Group();
stickPivot.position.set(0, 0, -BOOM_LEN);
boomPivot.add(stickPivot);
const STICK_LEN = 3.0;
stickPivot.add(beam(new THREE.Vector3(0, 0.15, 0.6), new THREE.Vector3(0, 0, -STICK_LEN), 0.36, 0.42, C_ACCENT, E_CYAN));
const bucketPivot = new THREE.Group();
bucketPivot.position.set(0, 0, -STICK_LEN);
stickPivot.add(bucketPivot);

// Bucket: J-profile extruded across its width. Profile X = distance along -Z, Y = local Y.
const BUCKET_TIP = new THREE.Vector3(0, -0.2, -1.3);
const BUCKET_CENTER = new THREE.Vector3(0, 0.12, -0.7);
{
  const outer = [[0, 0], [0.15, 0.35], [0.5, 0.55], [0.95, 0.5], [1.25, 0.2], [1.38, -0.2]];
  const inner = [[1.28, -0.18], [1.15, 0.14], [0.9, 0.42], [0.5, 0.47], [0.22, 0.3], [0.1, 0.02]];
  const shell = new THREE.Shape();
  shell.moveTo(...outer[0]); outer.slice(1).forEach(p => shell.lineTo(...p));
  inner.forEach(p => shell.lineTo(...p)); shell.closePath();
  const W = 1.0;
  const g = new THREE.ExtrudeGeometry(shell, { depth: W, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-W / 2, 0, 0);
  const shellMesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: C_METAL, flatShading: true, side: THREE.DoubleSide }));
  addEdges(shellMesh, E_YEL, 30);
  bucketPivot.add(shellMesh);
  const side = new THREE.Shape();
  side.moveTo(...outer[0]); outer.slice(1).forEach(p => side.lineTo(...p)); side.closePath();
  for (const s of [-1, 1]) {
    const sg = new THREE.ExtrudeGeometry(side, { depth: 0.05, bevelEnabled: false });
    sg.rotateY(Math.PI / 2); sg.translate(s * W / 2 - (s > 0 ? 0.05 : 0), 0, 0);
    const sm = new THREE.Mesh(sg, new THREE.MeshLambertMaterial({ color: 0x4a3f66, flatShading: true }));
    addEdges(sm, E_YEL, 30);
    bucketPivot.add(sm);
  }
  // teeth
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 4), new THREE.MeshBasicMaterial({ color: E_CYAN }));
    t.position.set(-0.4 + i * 0.2, -0.24, -1.42);
    t.rotation.x = -Math.PI / 2 - 0.3;
    bucketPivot.add(t);
  }
}
const dirtInBucket = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0),
  new THREE.MeshLambertMaterial({ color: 0x8a3524, flatShading: true }));
addEdges(dirtInBucket, 0xff7a3c, 1);
dirtInBucket.position.copy(BUCKET_CENTER);
dirtInBucket.scale.set(1.6, 0.6, 1.1);
bucketPivot.add(dirtInBucket);

// --- Hydraulic cylinders
const pistons = [];
function makePiston(parentA, a, parentB, b, r = 0.09) {
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 8), new THREE.MeshLambertMaterial({ color: 0x2a2238, flatShading: true }));
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 1, 6), new THREE.MeshBasicMaterial({ color: 0xc8f6ff }));
  addEdges(barrel, E_PINK);
  scene.add(barrel, rod);
  pistons.push({ parentA, a, parentB, b, barrel, rod });
}
makePiston(turret, new THREE.Vector3(0.5, 0.55, -1.2), boomPivot, new THREE.Vector3(0, -0.15, -2.4), 0.11);
makePiston(boomPivot, new THREE.Vector3(0, 1.4, -2.6), stickPivot, new THREE.Vector3(0, 0.45, 0.6));
makePiston(stickPivot, new THREE.Vector3(0, 0.4, -0.2), bucketPivot, new THREE.Vector3(0, 0.45, 0.15), 0.07);
const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _dir = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function updatePistons() {
  for (const p of pistons) {
    p.parentA.localToWorld(_pa.copy(p.a));
    p.parentB.localToWorld(_pb.copy(p.b));
    _dir.subVectors(_pb, _pa);
    const len = _dir.length(); _dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(_up, _dir);
    const bl = Math.min(len * 0.62, 2.2);
    p.barrel.quaternion.copy(q); p.barrel.scale.set(1, bl, 1);
    p.barrel.position.copy(_pa).addScaledVector(_dir, bl / 2);
    p.rod.quaternion.copy(q); p.rod.scale.set(1, len, 1);
    p.rod.position.copy(_pa).add(_pb).multiplyScalar(0.5);
  }
}

// ---------------------------------------------------------------------------
// Dirt particles
// ---------------------------------------------------------------------------
const P_MAX = 400;
const pPos = new Float32Array(P_MAX * 3).fill(-999);
const pVel = new Float32Array(P_MAX * 3);
const pLife = new Float32Array(P_MAX);
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xff7a3c, size: 0.12, sizeAttenuation: true }));
particles.frustumCulled = false;
scene.add(particles);
let pNext = 0;
function spawnParticle(p, spread = 0.4) {
  const i = pNext; pNext = (pNext + 1) % P_MAX;
  pPos[i * 3] = p.x + (Math.random() - 0.5) * spread;
  pPos[i * 3 + 1] = p.y + (Math.random() - 0.5) * spread * 0.5;
  pPos[i * 3 + 2] = p.z + (Math.random() - 0.5) * spread;
  pVel[i * 3] = (Math.random() - 0.5) * 0.8; pVel[i * 3 + 1] = Math.random() * 0.5; pVel[i * 3 + 2] = (Math.random() - 0.5) * 0.8;
  pLife[i] = 3;
}
function updateParticles(dt) {
  for (let i = 0; i < P_MAX; i++) {
    if (pLife[i] <= 0) continue;
    pLife[i] -= dt;
    pVel[i * 3 + 1] -= 9.8 * dt;
    pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
    if (pPos[i * 3 + 1] < terrainHeight(pPos[i * 3], pPos[i * 3 + 2]) || pLife[i] <= 0) { pLife[i] = 0; pPos[i * 3 + 1] = -999; }
  }
  pGeo.attributes.position.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// State & input
// ---------------------------------------------------------------------------
const state = {
  x: 0, z: 0, heading: 0, y: 0, pitch: 0, roll: 0,
  vL: 0, vR: 0,
  swing: 0, swingVel: 0,
  boom: 0.35, stick: -1.9, bucket: -0.5,
  load: 0, dug: 0, delivered: 0,
  lookYaw: 0, lookPitch: 0, external: false, mute: false, help: true,
  activity: 0,
};
const LIM = { boom: [-0.55, 1.05], stick: [-2.75, -0.45], bucket: [-2.3, 0.9] };
const CAPACITY = 1.2; // m³
const MAX_TRACK = 2.4; // m/s
const TRACK_W = 2.5;

const input = {};
const started = { v: false };
window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) { input[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'KeyV') state.external = !state.external;
  if (e.code === 'KeyH') { state.help = !state.help; document.getElementById('help').classList.toggle('hidden', !state.help); }
  if (e.code === 'KeyM') { state.mute = !state.mute; }
  if (e.code === 'KeyR') { state.lookYaw = 0; state.lookPitch = 0; }
  if (!started.v) startGame();
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false; });
window.addEventListener('blur', () => { for (const k in input) input[k] = false; });

// Mouse-look inside the cab (drag)
let dragging = false, lastMX = 0, lastMY = 0;
canvas.addEventListener('mousedown', (e) => { dragging = true; lastMX = e.clientX; lastMY = e.clientY; if (!started.v) startGame(); });
window.addEventListener('mouseup', () => { dragging = false; });
window.addEventListener('mousemove', (e) => {
  if (!dragging) return;
  state.lookYaw -= (e.clientX - lastMX) * 0.004;
  state.lookPitch -= (e.clientY - lastMY) * 0.004;
  state.lookYaw = THREE.MathUtils.clamp(state.lookYaw, -2.2, 2.2);
  state.lookPitch = THREE.MathUtils.clamp(state.lookPitch, -1.1, 0.8);
  lastMX = e.clientX; lastMY = e.clientY;
});
canvas.addEventListener('dblclick', () => { state.lookYaw = 0; state.lookPitch = 0; });

// ---------------------------------------------------------------------------
// Audio (WebAudio synth: diesel drone + hydraulic whine)
// ---------------------------------------------------------------------------
let audio = null;
function initAudio() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(); master.gain.value = 0.25; master.connect(ctx.destination);
    const eng = ctx.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 42;
    const eng2 = ctx.createOscillator(); eng2.type = 'square'; eng2.frequency.value = 21;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    const engGain = ctx.createGain(); engGain.gain.value = 0.5;
    eng.connect(lp); eng2.connect(lp); lp.connect(engGain); engGain.connect(master);
    const hyd = ctx.createOscillator(); hyd.type = 'triangle'; hyd.frequency.value = 300;
    const hydGain = ctx.createGain(); hydGain.gain.value = 0;
    hyd.connect(hydGain); hydGain.connect(master);
    // noise for dirt
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 600;
    const noiseGain = ctx.createGain(); noiseGain.gain.value = 0;
    noise.connect(nf); nf.connect(noiseGain); noiseGain.connect(master);
    eng.start(); eng2.start(); hyd.start(); noise.start();
    audio = { ctx, master, eng, eng2, lp, hyd, hydGain, noiseGain };
  } catch (e) { audio = null; }
}
function updateAudio(drive, hydr, dirt) {
  if (!audio) return;
  const t = audio.ctx.currentTime;
  audio.master.gain.setTargetAtTime(state.mute ? 0 : 0.25, t, 0.05);
  const rpm = 0.3 + 0.7 * Math.min(1, drive + hydr);
  audio.eng.frequency.setTargetAtTime(38 + rpm * 30, t, 0.15);
  audio.eng2.frequency.setTargetAtTime(19 + rpm * 15, t, 0.15);
  audio.lp.frequency.setTargetAtTime(160 + rpm * 400, t, 0.15);
  audio.hydGain.gain.setTargetAtTime(hydr * 0.08, t, 0.08);
  audio.hyd.frequency.setTargetAtTime(260 + hydr * 180, t, 0.1);
  audio.noiseGain.gain.setTargetAtTime(dirt * 0.5, t, 0.05);
}

function startGame() {
  started.v = true;
  document.getElementById('title').classList.add('hidden');
  if (!audio) initAudio();
  else if (audio.ctx.state === 'suspended') audio.ctx.resume();
}

// ---------------------------------------------------------------------------
// Simulation
// ---------------------------------------------------------------------------
const tipWorld = new THREE.Vector3(), centerWorld = new THREE.Vector3(), openDir = new THREE.Vector3();
const _q = new THREE.Quaternion();
const axisDown = new THREE.Vector3(0, -1, 0);

function applyPose() {
  machine.position.set(state.x, state.y, state.z);
  machine.rotation.set(state.pitch, state.heading, state.roll, 'YXZ');
  turret.rotation.y = state.swing;
  boomPivot.rotation.x = state.boom;
  stickPivot.rotation.x = state.stick;
  bucketPivot.rotation.x = state.bucket;
  machine.updateMatrixWorld(true);
}

function groundUnder() {
  // sample heights under the tracks
  const cos = Math.cos(state.heading), sin = Math.sin(state.heading);
  const sample = (lx, lz) => terrainHeight(state.x + lx * cos + lz * sin, state.z - lx * sin + lz * cos);
  const fl = sample(-1.25, -2), fr = sample(1.25, -2), bl = sample(-1.25, 2), br = sample(1.25, 2);
  const c = sample(0, 0);
  const y = Math.max((fl + fr + bl + br) / 4, c - 0.3);
  const pitch = Math.atan2((fl + fr) - (bl + br), 2 * 4);      // nose up positive
  const roll = Math.atan2((fl + bl) - (fr + br), 2 * 2.5);
  return { y, pitch, roll };
}

function step(dt) {
  // --- Tracks
  const tL = (input.leftFwd ? 1 : 0) - (input.leftBack ? 1 : 0);
  const tR = (input.rightFwd ? 1 : 0) - (input.rightBack ? 1 : 0);
  const acc = 2.5 * dt;
  state.vL += THREE.MathUtils.clamp(tL * MAX_TRACK - state.vL, -acc, acc);
  state.vR += THREE.MathUtils.clamp(tR * MAX_TRACK - state.vR, -acc, acc);
  const v = (state.vL + state.vR) / 2;
  const omega = (state.vR - state.vL) / TRACK_W * 0.7;
  state.heading += omega * dt;
  const nx = state.x - Math.sin(state.heading) * v * dt;
  const nz = state.z - Math.cos(state.heading) * v * dt;
  const lim = T_HALF - 6;
  state.x = THREE.MathUtils.clamp(nx, -lim, lim);
  state.z = THREE.MathUtils.clamp(nz, -lim, lim);
  tracks[0].offset.x -= state.vL * dt * 0.35;
  tracks[1].offset.x -= state.vR * dt * 0.35;
  const g = groundUnder();
  const k = 1 - Math.exp(-dt * 6);
  state.y += (g.y - state.y) * k;
  state.pitch += (g.pitch - state.pitch) * k;
  state.roll += (g.roll - state.roll) * k;

  // --- Swing
  const sIn = (input.swingCCW ? 1 : 0) - (input.swingCW ? 1 : 0);
  state.swingVel += THREE.MathUtils.clamp(sIn * 0.7 - state.swingVel, -1.4 * dt, 1.4 * dt);

  // --- Joints
  const prev = { swing: state.swing, boom: state.boom, stick: state.stick, bucket: state.bucket };
  const bIn = (input.boomUp ? 1 : 0) - (input.boomDown ? 1 : 0);
  const stIn = (input.stickOut ? 1 : 0) - (input.stickIn ? 1 : 0);
  const kIn = (input.bucketDown ? 1 : 0) - (input.bucketUp ? 1 : 0); // up arrow = curl in
  state.swing += state.swingVel * dt;
  state.boom = THREE.MathUtils.clamp(state.boom + bIn * 0.45 * dt, ...LIM.boom);
  state.stick = THREE.MathUtils.clamp(state.stick + stIn * 0.6 * dt, ...LIM.stick);
  state.bucket = THREE.MathUtils.clamp(state.bucket + kIn * 1.0 * dt, ...LIM.bucket);
  applyPose();

  // --- Digging / soil interaction
  bucketPivot.localToWorld(tipWorld.copy(BUCKET_TIP));
  bucketPivot.localToWorld(centerWorld.copy(BUCKET_CENTER));
  openDir.set(0, -1, 0).applyQuaternion(bucketPivot.getWorldQuaternion(_q)); // opening faces local -Y
  const ground = terrainHeight(tipWorld.x, tipWorld.z);
  let dirtNoise = 0;
  const dumping = openDir.y < -0.35;
  if (tipWorld.y < ground) {
    if (!dumping && state.load < CAPACITY) {
      const got = digAt(tipWorld.x, tipWorld.y, tipWorld.z, 0.75, CAPACITY - state.load);
      state.load += got; state.dug += got;
      if (got > 0.0005) { dirtNoise = 1; for (let i = 0; i < 2; i++) spawnParticle(tipWorld, 0.6); }
    }
    // Ground resists: when full (or dumping) and pushing deeper, refuse the move.
    if ((state.load >= CAPACITY - 1e-4 || dumping) && tipWorld.y < ground - 0.25) {
      state.swing = prev.swing; state.boom = prev.boom; state.stick = prev.stick; state.bucket = prev.bucket;
      state.swingVel = 0;
      applyPose();
    }
  }
  // tip can't punch below the hard floor
  if (tipWorld.y < MIN_H) { state.boom = prev.boom; state.stick = prev.stick; state.bucket = prev.bucket; applyPose(); }

  // Spill when the bucket opening faces down
  if (state.load > 0 && openDir.y < -0.2) {
    const rate = THREE.MathUtils.clamp((-openDir.y - 0.2) * 3.0, 0, 2.0);
    const vol = Math.min(state.load, rate * dt);
    if (vol > 0) {
      state.load -= vol;
      const dx = centerWorld.x, dz = centerWorld.z;
      depositAt(dx, dz, vol);
      if (Math.hypot(dx - ZONE.x, dz - ZONE.z) < ZONE.r) state.delivered += vol;
      for (let i = 0; i < 4; i++) spawnParticle(centerWorld, 0.7);
      dirtNoise = Math.max(dirtNoise, 0.7);
    }
  }
  if (state.load < 1e-4) state.load = 0;
  flushTerrain();

  // Bucket content visual
  const f = state.load / CAPACITY;
  dirtInBucket.visible = f > 0.02;
  const s = Math.cbrt(f);
  dirtInBucket.scale.set(1.6 * s, 0.7 * s + 0.05, 1.1 * s);

  // Levers follow inputs
  const lerp = (o, tgt) => o + (tgt - o) * (1 - Math.exp(-dt * 12));
  levers.trackL.rotation.x = lerp(levers.trackL.rotation.x, -tL * 0.4);
  levers.trackR.rotation.x = lerp(levers.trackR.rotation.x, -tR * 0.4);
  levers.joyL.rotation.z = lerp(levers.joyL.rotation.z, sIn * 0.35);
  levers.joyL.rotation.x = lerp(levers.joyL.rotation.x, -stIn * 0.35);
  levers.joyR.rotation.z = lerp(levers.joyR.rotation.z, -kIn * 0.35);
  levers.joyR.rotation.x = lerp(levers.joyR.rotation.x, bIn * 0.35);

  const drive = (Math.abs(state.vL) + Math.abs(state.vR)) / (2 * MAX_TRACK);
  const hydr = Math.min(1, Math.abs(bIn) * 0.5 + Math.abs(stIn) * 0.4 + Math.abs(kIn) * 0.4 + Math.abs(state.swingVel));
  state.activity = Math.max(drive, hydr);
  updateAudio(drive, hydr, dirtNoise);
  return { tL, tR };
}

// ---------------------------------------------------------------------------
// Camera
// ---------------------------------------------------------------------------
const eyeWorld = new THREE.Vector3();
const camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const camQ = new THREE.Quaternion();
const extPos = new THREE.Vector3(10, 8, 12);
function updateCamera(t) {
  if (!state.external) {
    eye.getWorldPosition(eyeWorld);
    // engine vibration
    const vib = 0.004 + state.activity * 0.008;
    eyeWorld.x += Math.sin(t * 61) * vib; eyeWorld.y += Math.sin(t * 47) * vib;
    camera.position.copy(eyeWorld);
    cab.getWorldQuaternion(camQ);
    camEuler.set(-0.22 + state.lookPitch, -0.12 + state.lookYaw, 0);
    camera.quaternion.copy(camQ).multiply(new THREE.Quaternion().setFromEuler(camEuler));
  } else {
    const h = state.heading + state.swing;
    const target = new THREE.Vector3(state.x, state.y + 2, state.z);
    const desired = new THREE.Vector3(state.x + Math.sin(h + 0.7 + state.lookYaw) * 13, state.y + 7 + state.lookPitch * -6, state.z + Math.cos(h + 0.7 + state.lookYaw) * 13);
    extPos.lerp(desired, 0.05);
    camera.position.copy(extPos);
    camera.lookAt(target);
  }
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
const hud = {
  l: document.getElementById('barL'), r: document.getElementById('barR'),
  boom: document.getElementById('vBoom'), stick: document.getElementById('vStick'), bucket: document.getElementById('vBucket'),
  swing: document.getElementById('vSwing'), load: document.getElementById('barLoad'), loadV: document.getElementById('vLoad'),
  dug: document.getElementById('vDug'), del: document.getElementById('vDel'), speed: document.getElementById('vSpeed'),
  depth: document.getElementById('vDepth'), clock: document.getElementById('vClock'), msg: document.getElementById('msg'),
  radar: document.getElementById('radar'),
};
const radarCtx = hud.radar.getContext('2d');
const deg = (r) => Math.round(THREE.MathUtils.radToDeg(r));
let lastMilestone = 0, msgTimer = 0;
function setBar(el, v) { // v in -1..1
  const p = Math.abs(v) * 50;
  el.style.left = v >= 0 ? '50%' : (50 - p) + '%';
  el.style.width = p + '%';
  el.style.background = v >= 0 ? 'var(--cyan)' : 'var(--pink)';
}
function updateHUD(dt, t) {
  setBar(hud.l, state.vL / MAX_TRACK); setBar(hud.r, state.vR / MAX_TRACK);
  hud.boom.textContent = String(deg(state.boom)).padStart(4, ' ') + '°';
  hud.stick.textContent = String(deg(state.stick)).padStart(4, ' ') + '°';
  hud.bucket.textContent = String(deg(state.bucket)).padStart(4, ' ') + '°';
  let sw = deg(state.swing) % 360; if (sw > 180) sw -= 360; if (sw < -180) sw += 360;
  hud.swing.textContent = String(sw).padStart(4, ' ') + '°';
  const f = state.load / CAPACITY;
  hud.load.style.width = (f * 100) + '%';
  hud.load.style.background = f > 0.95 ? 'var(--yel)' : 'var(--orange)';
  hud.loadV.textContent = state.load.toFixed(2) + ' / ' + CAPACITY.toFixed(1) + ' m³';
  hud.dug.textContent = state.dug.toFixed(2) + ' m³';
  hud.del.textContent = state.delivered.toFixed(2) + ' m³';
  hud.speed.textContent = (Math.abs((state.vL + state.vR) / 2) * 3.6).toFixed(1) + ' km/h';
  const groundAtTip = terrainHeight(tipWorld.x, tipWorld.z);
  hud.depth.textContent = (tipWorld.y - groundAtTip).toFixed(2) + ' m';
  const now = new Date();
  hud.clock.textContent = '2099-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0') + ' ' + now.toTimeString().slice(0, 8);

  const m = Math.floor(state.delivered / 2);
  if (m > lastMilestone) { lastMilestone = m; showMsg(`>> ДОСТАВЛЕНО ${m * 2} м³ // BONUS +${m * 100} CR`); }
  if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) hud.msg.classList.add('hidden'); }

  // radar
  const R = hud.radar.width, c = radarCtx, sc = 1.6;
  c.fillStyle = 'rgba(10,2,20,0.85)'; c.fillRect(0, 0, R, R);
  c.strokeStyle = 'rgba(41,230,255,0.35)'; c.lineWidth = 1;
  for (const rr of [20, 40, 60]) { c.beginPath(); c.arc(R / 2, R / 2, rr, 0, Math.PI * 2); c.stroke(); }
  c.beginPath(); c.moveTo(R / 2, 0); c.lineTo(R / 2, R); c.moveTo(0, R / 2); c.lineTo(R, R / 2); c.stroke();
  const sweep = (t * 2) % (Math.PI * 2);
  c.strokeStyle = 'rgba(41,230,255,0.9)'; c.beginPath(); c.moveTo(R / 2, R / 2); c.lineTo(R / 2 + Math.cos(sweep) * R / 2, R / 2 + Math.sin(sweep) * R / 2); c.stroke();
  // rotate world so machine heading is up
  const toRadar = (wx, wz) => {
    const dx = wx - state.x, dz = wz - state.z;
    const ch = Math.cos(state.heading), sh = Math.sin(state.heading);
    const rx = dx * ch - dz * sh, rz = dx * sh + dz * ch;
    return [R / 2 + rx * sc, R / 2 + rz * sc];
  };
  const [zx, zy] = toRadar(ZONE.x, ZONE.z);
  c.strokeStyle = '#ffd23f'; c.beginPath(); c.arc(zx, zy, ZONE.r * sc, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#ffd23f'; c.font = '9px monospace'; c.fillText('DUMP', zx - 11, zy + 3);
  // machine + boom direction
  c.fillStyle = '#ff2bd6'; c.fillRect(R / 2 - 3, R / 2 - 4, 6, 8);
  c.strokeStyle = '#ff2bd6'; c.beginPath(); c.moveTo(R / 2, R / 2);
  c.lineTo(R / 2 - Math.sin(state.swing) * 14, R / 2 - Math.cos(state.swing) * 14); c.stroke();
  // north
  const [nx, ny] = toRadar(state.x, state.z - 40);
  c.fillStyle = '#8cff5a'; c.fillText('N', nx - 3, ny + 3);
}
function showMsg(text) { hud.msg.textContent = text; hud.msg.classList.remove('hidden'); msgTimer = 3; }

function updateCabScreen(t) {
  const { canvas: sc, tex } = scene.userData.cabScreen;
  const g = sc.getContext('2d');
  g.fillStyle = '#05010a'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#29e6ff'; g.font = '9px monospace';
  g.fillText('CYBERDIG OS v9.9', 4, 10);
  g.fillStyle = '#ff2bd6'; g.fillText('LOAD', 4, 24);
  g.fillStyle = '#ff7a3c'; g.fillRect(32, 17, 90 * state.load / CAPACITY, 8);
  g.strokeStyle = '#ff2bd6'; g.strokeRect(32, 17, 90, 8);
  g.fillStyle = '#8cff5a'; g.fillText('DEL ' + state.delivered.toFixed(1) + 'm3', 4, 38);
  g.fillText('RPM ' + Math.round(900 + state.activity * 1300), 4, 50);
  if (Math.floor(t * 2) % 2) { g.fillStyle = '#ffd23f'; g.fillText('_', 70, 50); }
  tex.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Main loop
// ---------------------------------------------------------------------------
applyPose();
{ const g = groundUnder(); state.y = g.y; state.pitch = g.pitch; state.roll = g.roll; applyPose(); }
let screenTimer = 0, lastT = performance.now(), t = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(Math.max((now - lastT) / 1000, 0), 1 / 20);
  lastT = now; t += dt;
  step(dt);
  updatePistons();
  updateParticles(dt);
  groundUniforms.uTime.value = t;
  scene.userData.skyMat.uniforms.uTime.value = t;
  scene.userData.zoneSign.rotation.y = t * 0.6;
  // cab is hidden from outside? keep visible in both views
  updateCamera(t);
  updateHUD(dt, t);
  screenTimer -= dt; if (screenTimer <= 0) { updateCabScreen(t); screenTimer = 0.25; }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// for automated testing
window.__game = { state, input, KEYMAP };
