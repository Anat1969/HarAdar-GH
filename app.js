import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { STLExporter } from './vendor/STLExporter.js';
import { CSS2DRenderer, CSS2DObject } from './vendor/CSS2DRenderer.js';
import {
  LOT, BASE_ALL, ENT_ALL, UP_ALL, PARTY_Y, CARPORTS, OPENINGS, ROOF, LEVELS, PLAN_FRAME, SITE, STAIRS, TREES, SHRUBS, ZERO_ABS, LIGHTWELLS, DECK_PADS, PARTY_FENCE, BASEMENT_ENTRY,
} from './model.js';

const CX = 20, CY = 14; // מרכז המגרש בעולם
const W = (x, y) => [x - CX, y - CY];
const VERSION = '2.2 · 06.12.2026';

/* ---------- חומרים ---------- */
function canvasTex(draw, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; return t;
}
// אבן מסותתת בנדבכים של 25 ס"מ, הטקסטורה מייצגת 2x2 מ'
const stoneTex = canvasTex((g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
  const rows = 8, h = s / rows;
  for (let r = 0; r < rows; r++) {
    const shade = 236 + ((r * 37) % 15);
    g.fillStyle = `rgb(${shade},${shade - 4},${shade - 12})`; g.fillRect(0, r * h, s, h);
    g.fillStyle = 'rgba(90,80,60,0.35)'; g.fillRect(0, r * h, s, 1.4);
    const off = (r % 2) * 40;
    for (let x = off; x < s; x += 80) g.fillRect(x, r * h, 1.2, h);
  }
});
stoneTex.repeat.set(0.5, 0.5);
const tileTex = canvasTex((g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
  const rows = 8, h = s / rows;
  for (let r = 0; r < rows; r++) {
    g.fillStyle = 'rgba(70,25,10,0.32)'; g.fillRect(0, r * h + h - 3, s, 3);
    const off = (r % 2) * 16;
    for (let x = off; x < s; x += 32) { g.fillStyle = 'rgba(70,25,10,0.18)'; g.fillRect(x, r * h, 1.5, h); }
  }
});
tileTex.repeat.set(0.5, 0.5);
const deckTex = canvasTex((g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(60,35,15,0.28)'; g.fillRect(0, i * 16, s, 1.5); }
});
deckTex.repeat.set(0.5, 0.5);
const paveTex = canvasTex((g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(60,60,55,0.3)';
  for (let i = 0; i < 8; i++) { g.fillRect(0, i * 32, s, 1.2); g.fillRect(i * 32 + ((i % 2) * 16), 0, 1.2, s); }
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.fillRect(x * 32 + (y % 2) * 16, y * 32, 1.2, 32);
});
paveTex.repeat.set(0.5, 0.5);

const M = {};
const LEGEND = [];
function mat(key, label, color, opts = {}, legend = true) {
  M[key] = new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, ...opts });
  M[key].userData = { key, label };
  if (legend) LEGEND.push({ key, label, color });
  return M[key];
}
mat('stone', 'חיפוי אבן טבעית מרובעת מסותתת', '#ddd0b5', { map: stoneTex });
mat('tile', 'רעפי חרס, גג קמור', '#b65a3c', { map: tileTex });
mat('flat', 'גג שטוח וארובות', '#cfc9bd');
mat('glass', 'זיגוג וחלונות', '#3e4b57', { roughness: 0.25, metalness: 0.1 });
mat('door', 'שערי חניה', '#77756e', { roughness: 0.6, metalness: 0.2 });
mat('deck', 'דק עץ', '#a87a4c', { map: deckTex });
mat('pave', 'ריצוף ומשטחי חניה', '#bdb7ab', { map: paveTex });
mat('stairs', 'מדרגות אבן', '#cbbfa6');
mat('lawn', 'ערוגות וגינה', '#9db077');
mat('veg', 'צמחייה וערוגות', '#6f8f52');
mat('wall', 'קירות פיתוח וגדרות', '#c4b596', { map: stoneTex });
mat('earth', 'קרקע (חתך)', '#9a856b');
mat('ground', 'קרקע טבעית, שביל ומגרשים שכנים', '#cdc3ab');
mat('tree', 'עצים ושיחים', '#5d7d45', { roughness: 1 });
mat('street', 'מדרכה וכביש', '#a3a29d');
mat('trunk', 'גזע', '#7a5b3e', {}, false);
mat('iron', 'מעקה סורג למדרגות', '#3a3936', { roughness: 0.5, metalness: 0.45 });
mat('grate', 'סורג מעל חצר אנגלית', '#55544f', { map: canvasTex((g, s) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.fillStyle = '#222'; for (let i = 0; i < s; i += 16) { g.fillRect(i, 0, 5, s); g.fillRect(0, i, s, 5); } }), roughness: 0.6, metalness: 0.4 });
mat('rail', 'מעקה זכוכית', '#bcd3dc', { transparent: true, opacity: 0.35, roughness: 0.1 }, false);
mat('asphalt', 'כביש', '#6f706c', {}, false);

/* ---------- גיאומטריה ---------- */
function shapeFrom(poly, holes = []) {
  const s = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x - CX, -(y - CY))));
  holes.forEach((h) => s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x - CX, -(y - CY))))));
  return s;
}
function prism(poly, y0, y1, capMat, sideMat, holes) {
  const g = new THREE.ExtrudeGeometry(shapeFrom(poly, holes), { depth: y1 - y0, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  const m = new THREE.Mesh(g, [capMat, sideMat || capMat]);
  return m;
}
function box(x0, x1, y0, y1, Y0, Y1, material) {
  return prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], Y0, Y1, material, material);
}

// מוצק משדה גבהים: fn(i,j) -> {x,y,top,bot}, עם מסלולי UV
function gridSolid(nu, nv, fn, topMat, sideMat, botMat) {
  const T = [], B = [], UV = [];
  for (let i = 0; i <= nu; i++) {
    T[i] = []; B[i] = []; UV[i] = [];
    for (let j = 0; j <= nv; j++) {
      const p = fn(i, j);
      const [X, Z] = W(p.x, p.y);
      T[i][j] = [X, p.top, Z]; B[i][j] = [X, p.bot, Z]; UV[i][j] = [p.u ?? X, p.v ?? Z];
    }
  }
  const pos = [], uv = [], groups = [[], [], []];
  const tri = (g, a, b, c, ua, ub, uc) => { groups[g].push([a, b, c, ua || [0, 0], ub || [0, 0], uc || [0, 0]]); };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    tri(0, T[i][j], T[i + 1][j], T[i + 1][j + 1], UV[i][j], UV[i + 1][j], UV[i + 1][j + 1]);
    tri(0, T[i][j], T[i + 1][j + 1], T[i][j + 1], UV[i][j], UV[i + 1][j + 1], UV[i][j + 1]);
    tri(2, B[i][j], B[i + 1][j + 1], B[i + 1][j]);
    tri(2, B[i][j], B[i][j + 1], B[i + 1][j + 1]);
  }
  const sideUV = (a, b, isTopA, isTopB) => null;
  for (let i = 0; i < nu; i++) {
    let j = 0;
    tri(1, T[i + 1][j], T[i][j], B[i][j]); tri(1, T[i + 1][j], B[i][j], B[i + 1][j]);
    j = nv;
    tri(1, T[i][j], T[i + 1][j], B[i + 1][j]); tri(1, T[i][j], B[i + 1][j], B[i][j]);
  }
  for (let j = 0; j < nv; j++) {
    let i = 0;
    tri(1, T[i][j], T[i][j + 1], B[i][j + 1]); tri(1, T[i][j], B[i][j + 1], B[i][j]);
    i = nu;
    tri(1, T[i][j + 1], T[i][j], B[i][j]); tri(1, T[i][j + 1], B[i][j], B[i][j + 1]);
  }
  // בדיקת כיוון לפי נפח מסומן
  let vol = 0;
  groups.flat().forEach(([a, b, c]) => {
    vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  });
  const flip = vol < 0;
  const geo = new THREE.BufferGeometry();
  let start = 0;
  groups.forEach((list, gi) => {
    list.forEach(([a, b, c, ua, ub, uc]) => {
      const vs = flip ? [a, c, b] : [a, b, c];
      const us = flip ? [ua, uc, ub] : [ua, ub, uc];
      vs.forEach((v, k) => {
        pos.push(...v);
        // בצדדים: UV לפי אורך אופקי וגובה, כדי שנדבכי האבן יהיו אופקיים
        if (gi === 1) uv.push(v[0] + v[2], v[1]); else uv.push(...us[k]);
      });
    });
    geo.addGroup(start, list.length * 3, gi);
    start += list.length * 3;
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, [topMat, sideMat, botMat || sideMat]);
}

/* ---------- הסצנה ---------- */
const view = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
view.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels';
view.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#f7f6f3');
scene.add(new THREE.HemisphereLight('#ffffff', '#b9b2a4', 1.15));
const sun = new THREE.DirectionalLight('#fff6e8', 1.9);
sun.position.set(-18, 42, -30); // מהדרום־מזרח (צפון = +Z)
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 140 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun);
const fill = new THREE.DirectionalLight('#e8eef5', 0.45); fill.position.set(30, 20, 25); scene.add(fill);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.12 }));
ground.rotation.x = -Math.PI / 2; ground.position.y = SITE.base - 0.02; ground.receiveShadow = true; scene.add(ground);

const root = new THREE.Group(); scene.add(root);
const groups = {};
['dev', 'context', 'plants', ...LEVELS.map((l) => l.id)].forEach((k) => { groups[k] = new THREE.Group(); groups[k].name = k; root.add(groups[k]); });
const windowsGroup = [];

function add(groupKey, mesh, info) {
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.userData.info = info;
  groups[groupKey].add(mesh);
  return mesh;
}
function edges(mesh, groupKey, angle = 28) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, angle), lineMat);
  e.position.copy(mesh.position); e.rotation.copy(mesh.rotation); e.userData.isEdge = true;
  groups[groupKey].add(e);
}
const lineMat = new THREE.LineBasicMaterial({ color: '#3a3833', transparent: true, opacity: 0.45 });

/* ---------- כלי גיאומטריה בתוכנית ---------- */
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function polyArea(poly) { let a = 0; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a / 2; }
function pip([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / L2, 0, 1);
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
function polyDist(p, poly) { let d = Infinity; poly.forEach((a, i) => { d = Math.min(d, segDist(p, a, poly[(i + 1) % poly.length])); }); return d; }
// גזירת מצולע בין שני קווים אנכיים x=x0..x1
function clipX(poly, x0, x1) {
  const cut = (pts, keep, xc) => {
    const out = [];
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const ip = keep(p[0]), iq = keep(q[0]);
      if (ip) out.push(p);
      if (ip !== iq) { const t = (xc - p[0]) / (q[0] - p[0]); out.push([xc, lerp(p[1], q[1], t)]); }
    });
    return out;
  };
  let r = cut(poly, (x) => x >= x0, x0);
  return cut(r, (x) => x <= x1, x1);
}
const lineY = ([a, b]) => (x) => a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);

/* ---------- רכיבי בניין חלולים ---------- */
const cutMat = mat('cap', 'חתך', '#e9e2d2', {}, false);
const levelCaps = [];
const planMats = {};
const texLoader = new THREE.TextureLoader();
LEVELS.forEach((L) => {
  if (!L.plan) return;
  const t = texLoader.load(L.plan);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const f = PLAN_FRAME;
  t.repeat.set(1 / f.w, 1 / f.h);
  t.offset.set((CX - f.x0) / f.w, 1 - (CY - f.y0) / f.h);
  planMats[L.id] = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, color: '#fbf8f1' });
});
function slab(id, poly, y0, y1, info, planId) {
  const m = prism(poly, y0, y1, cutMat, M.stone);
  if (planId) levelCaps.push({ mesh: m, id: planId });
  add(id, m, info); edges(m, id);
  return m;
}
function quadPrism(id, quad, y0, y1, material, info, edgeLines = true) {
  const m = prism(quad, y0, y1, material, material);
  add(id, m, info); if (edgeLines) edges(m, id);
  return m;
}
// קיר בודד p→q, עובי t לכיוון n (פנימה), עם פתחים
function wallEdge(id, p, q, n, t, y0, y1, ops, info, sideMat = M.stone) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
  const at = (s) => [p[0] + u[0] * s, p[1] + u[1] * s];
  const piece = (ta, tb, ya, yb) => {
    if (tb - ta < 0.01 || yb - ya < 0.01) return;
    const a = at(ta), b = at(tb);
    const quad = [a, b, [b[0] + n[0] * t, b[1] + n[1] * t], [a[0] + n[0] * t, a[1] + n[1] * t]];
    const m = prism(quad, ya, yb, cutMat, sideMat);
    add(id, m, info); edges(m, id);
  };
  const proj = (c) => (c[0] - p[0]) * u[0] + (c[1] - p[1]) * u[1];
  const mine = [];
  (ops || []).forEach((o) => {
    const mid = [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2];
    const perp = Math.abs((mid[0] - p[0]) * u[1] - (mid[1] - p[1]) * u[0]);
    const tm = proj(mid);
    if (perp < 0.35 && tm > 0 && tm < L) {
      const t0 = clamp(Math.min(proj(o.a), proj(o.b)), 0, L), t1 = clamp(Math.max(proj(o.a), proj(o.b)), 0, L);
      mine.push({ t0, t1, s: o.s, h: o.h });
    }
  });
  mine.sort((a, b) => a.t0 - b.t0);
  let cur = 0;
  mine.forEach((o) => {
    piece(cur, o.t0, y0, y1);
    piece(o.t0, o.t1, y0, y0 + o.s);
    piece(o.t0, o.t1, Math.min(y1, y0 + o.s + o.h), y1);
    // זיגוג במרכז עובי הקיר
    const a = at(o.t0), b = at(o.t1), k0 = t / 2 - 0.03, k1 = t / 2 + 0.03;
    const gq = [[a[0] + n[0] * k0, a[1] + n[1] * k0], [b[0] + n[0] * k0, b[1] + n[1] * k0], [b[0] + n[0] * k1, b[1] + n[1] * k1], [a[0] + n[0] * k1, a[1] + n[1] * k1]];
    if (o.noGlass) { cur = Math.max(cur, o.t1); return; }
    const g = prism(gq, y0 + o.s, Math.min(y1, y0 + o.s + o.h), M.glass, M.glass);
    add(id, g, { t: 'פתח', d: `רוחב ${(o.t1 - o.t0).toFixed(2)} מ', אדן ${o.s.toFixed(2)}, גובה ${o.h.toFixed(2)}. מיקום מהתוכנית, גובה מהחזיתות` });
    windowsGroup.push(g);
    cur = Math.max(cur, o.t1);
  });
  piece(cur, L, y0, y1);
}
function wallRing(id, ring, t, y0, y1, ops, info, sideMat) {
  const s = polyArea(ring) > 0 ? 1 : -1;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = [-s * (q[1] - p[1]) / L, s * (q[0] - p[0]) / L];
    wallEdge(id, p, q, n, t, y0, y1, ops, info, sideMat);
  });
}
const partyWall = (id, x0, x1, y0, y1, info) => quadPrism(id, [[x0, PARTY_Y - 0.1], [x1, PARTY_Y - 0.1], [x1, PARTY_Y + 0.1], [x0, PARTY_Y + 0.1]], y0, y1, M.stone, info);

/* --- מרתף --- */
slab('basement', BASE_ALL, -3.1, -2.9, { t: 'רצפת מרתף', d: '−2.90 = 828.10' }, 'basement');
wallRing('basement', BASE_ALL, 0.3, -2.9, -0.2, [
  { a: [11.05, 6.67], b: [12.5, 6.81], s: 0, h: 2.3 }, { a: [13.75, 17.4], b: [14.65, 17.4], s: 0, h: 2.3 }, { a: [14.7, 17.5], b: [14.7, 18.86], s: 0, h: 2.3 },
  { a: [14.88, 7.08], b: [16.39, 7.23], s: 0, h: 2.3 }, { a: [10.06, 10.75], b: [10.66, 12.13], s: 0, h: 2.3 },
  { a: BASEMENT_ENTRY.door.a, b: BASEMENT_ENTRY.door.b, s: 0, h: BASEMENT_ENTRY.door.h, noGlass: true },
], { t: 'קירות מרתף', d: 'מתחת למפלס הגינה. היחידה הדרומית נגמרת ב-x=28.22, לפניה החניה' });
partyWall('basement', 11.45, 28.25, -2.9, -0.2, { t: 'קיר משותף', d: 'בין שתי היחידות' });

/* --- מפלס כניסה --- */
slab('entrance', ENT_ALL, -0.2, 0.0, { t: 'רצפת מפלס הכניסה', d: '0.00 = 831.00' }, 'entrance');
wallRing('entrance', ENT_ALL, 0.3, 0.0, 3.18, OPENINGS.entrance, { t: 'קיר חוץ, מפלס כניסה', d: 'חיפוי אבן טבעית. היחידה הצפונית נסוגה ל-x=30.11 ויוצרת מרפסת מקורה' });
partyWall('entrance', 11.45, 30.3, 0.0, 3.18, { t: 'קיר משותף', d: 'בין שתי היחידות' });

/* --- מפלס חדרים --- */
slab('upper', UP_ALL, 3.18, 3.38, { t: 'רצפת מפלס החדרים', d: '+3.38 = 834.38. בולטת מעל המרפסת המקורה' }, 'upper');
wallRing('upper', UP_ALL, 0.3, 3.38, 6.3, OPENINGS.upper, { t: 'קיר חוץ, מפלס חדרים', d: 'קיר הרחוב של הצפונית משופע ובולט עד 86 ס"מ מעל המרפסת' });
partyWall('upper', 11.45, 30.6, 3.38, 6.3, { t: 'קיר משותף', d: 'בין שתי היחידות' });
// מרפסת בשקע המזרחי, מול הדלת בקיר הצפוני של השקע
quadPrism('upper', [[12.91, 17.41], [14.71, 17.41], [14.71, 19.11], [12.91, 19.11]], 3.18, 3.38, M.deck, { t: 'מרפסת בשקע המזרחי', d: 'מעל החצר האנגלית. פרשנות של הדלת והקירות בתוכנית' });
[[[12.91, 17.41], [12.91, 19.11]], [[12.91, 19.11], [14.71, 19.11]]].forEach(([a, b]) => railLine('upper', a, b, 3.38, 4.38));

/* --- עליית גג ומרפסות גג --- */
const SU = [[8.28, 6.4], [30.36, 8.58], [30.42, 13.82], [11.4, 13.82]];
const NU = UP_ALL.slice(2);
slab('attic', UP_ALL, 6.3, 6.5, { t: 'רצפת עליית הגג', d: '+6.50 = 837.50' }, 'attic');
wallRing('attic', UP_ALL, 0.25, 6.5, 7.54, [], { t: 'מעקה אבן ומרפסות גג', d: 'קיר החוץ ממשיך עד 7.54 = 838.54 סביב כל הקומה' });
const ySouthWall = lineY([[8.28, 6.4], [30.36, 8.58]]);
const yNorthWall = lineY([[14.71, 21.58], [30.97, 20.41]]);
const yCoreS = lineY(ROOF.S.core), yCoreN = lineY(ROOF.N.core);
const atticInfo = { t: 'קיר עליית הגג', d: 'סוגר את החלל שמתחת לקשת. מחוץ לו מרפסות גג ב-6.48' };
const W_ = ROOF.wallWest;
quadPrism('attic', [[W_ - 0.25, ySouthWall(W_) + 0.2], [W_, ySouthWall(W_) + 0.2], [W_, yNorthWall(W_) - 0.2], [W_ - 0.25, yNorthWall(W_) - 0.2]], 6.5, 7.54, M.stone, atticInfo);
quadPrism('attic', [[ROOF.S.wallEast, ySouthWall(ROOF.S.wallEast) + 0.2], [ROOF.S.wallEast + 0.25, ySouthWall(ROOF.S.wallEast) + 0.2], [ROOF.S.wallEast + 0.25, PARTY_Y], [ROOF.S.wallEast, PARTY_Y]], 6.5, 7.54, M.stone, atticInfo);
quadPrism('attic', [[ROOF.N.wallEast, PARTY_Y], [ROOF.N.wallEast + 0.25, PARTY_Y], [ROOF.N.wallEast + 0.25, yNorthWall(ROOF.N.wallEast) - 0.2], [ROOF.N.wallEast, yNorthWall(ROOF.N.wallEast) - 0.2]], 6.5, 7.54, M.stone, atticInfo);
// משטחי המרפסות: מחוץ לקירות עליית הגג
const terraces = [clipX(SU, 0, ROOF.S.wallEast), clipX(NU, 0, ROOF.N.wallEast), clipX(SU, W_, 99), clipX(NU, W_, 99)];
terraces.forEach((poly) => quadPrism('attic', poly, 6.5, 6.52, M.deck, { t: 'מרפסת גג', d: '+6.48 = 837.48, בשני קצות עליית הגג. החלק הקרוב לקיר מקורה בשולי הקשת' }, false));

/* --- גג --- */
function vaultH(dist, Wd) { const tt = dist / Wd; return 9.0 - 1.46 * tt * tt; }
function unitVault(side, xE, wallE, yCore, yOuter) {
  const nu = 56, nv = 26, R = ROOF;
  const pt = (i, j) => {
    const x = lerp(xE, R.hipEnd, i / nu);
    const yc = yCore(x), yo = yOuter(x), Wd = Math.abs(yo - yc);
    const dist = (j / nv) * (Wd + R.overhang);
    const k = 1; // פרופיל אחיד לכל האורך, בלי שבירה בקצה
    const h = 7.54 + (vaultH(dist, Wd) - 7.54) * k;
    return { x, y: yc + side * dist, h, d: dist };
  };
  const shell = gridSolid(nu, nv, (i, j) => { const p = pt(i, j); return { x: p.x, y: p.y, top: p.h + 0.16, bot: p.h, u: p.x, v: p.d * 1.15 }; }, M.tile, M.tile);
  add('roof', shell, { t: 'גג רעפי חרס קמור', d: 'מ-7.54 = 838.54 בקיר החוץ עד 9.00 = 840.00 בליבה. פרופיל קשת אחיד לכל האורך, הטלה 55 ס"מ' });
  edges(shell, 'roof', 35);
  // גמלונות: קירות עליית הגג עולים עד פרופיל הקשת
  [[wallE, 'גמלון מזרחי', false], [ROOF.wallWest - 0.25, 'גמלון לרחוב', true]].forEach(([xg, name, windows]) => {
    const yo = yOuter(xg), yc = yCore(xg), Wd = Math.abs(yo - yc);
    const pts = [];
    for (let j = 0; j <= 20; j++) { const dist = Wd * (1 - j / 20); pts.push([yc + side * dist, vaultH(dist, Wd)]); }
    pts.push([yc, 7.54], [yo, 7.54]);
    const shape = new THREE.Shape(pts.map(([y, h]) => new THREE.Vector2(-(y - CY), h)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false });
    g.rotateY(Math.PI / 2); g.translate(xg - CX, 0, 0);
    const gm = new THREE.Mesh(g, [cutMat, M.stone]);
    add('roof', gm, { t: name, d: 'קיר עליית הגג עולה עד קו הקשת' }); edges(gm, 'roof');
    const mid = (yc + PARTY_Y) / 2;
    const win = windows ? [{ a: [xg, mid - 0.35], b: [xg, mid + 0.35], s: 0.25, h: 0.95 }] : [];
    wallEdge('roof', [xg, yc], [xg, PARTY_Y], [1, 0], 0.25, 7.54, 8.82, win, { t: windows ? 'חזית הליבה לרחוב' : 'קיר הליבה', d: windows ? 'עם חלון עליית הגג, מעל המרפסת המקורה' : 'רצועת הליבה' });
  });
  // גג שטוח ברצועת הליבה
  const x1 = R.coreWest;
  const core = side < 0 ? [[xE, yCore(xE)], [x1, yCore(x1)], [x1, PARTY_Y], [xE, PARTY_Y]] : [[xE, PARTY_Y], [x1, PARTY_Y], [x1, yCore(x1)], [xE, yCore(xE)]];
  quadPrism('roof', core, 8.82, 9.0, M.flat, { t: 'גג שטוח', d: '+9.00 = 840.00, רצועת הליבה' });
}
unitVault(-1, ROOF.S.xEast, ROOF.S.wallEast, yCoreS, ySouthWall);
unitVault(1, ROOF.N.xEast, ROOF.N.wallEast, yCoreN, yNorthWall);
ROOF.chimneys.forEach(([x, y]) => quadPrism('roof', [[x - 0.22, y - 0.22], [x + 0.22, y - 0.22], [x + 0.22, y + 0.22], [x - 0.22, y + 0.22]], 8.9, 10.14, M.flat, { t: 'ארובה', d: 'עד 10.14 = 841.14' }));

/* ---------- פיתוח ושטח ---------- */
const streetX = (y) => LOT[1][0] + (y - LOT[1][1]) * (LOT[2][0] - LOT[1][0]) / (LOT[2][1] - LOT[1][1]);
const streetH = (y) => lerp(SITE.street[0], SITE.street[1], clamp((y - 5) / 19, 0, 1));
const stairLin = (st) => (x) => st.yb + (st.xb - x) / (st.xb - st.xt) * (st.yt - st.yb);
const stairLine = STAIRS.map((st) => lineY(st.line));
const TMATS = ['lawn', 'deck', 'pave', 'veg', 'stairs', 'street', 'asphalt', 'ground'];
function site(x, y) {
  const p = [x, y];
  const sx = streetX(y);
  if (x > sx) return x > sx + 4.2 ? { h: streetH(y) - 0.15, m: 'asphalt' } : { h: streetH(y), m: 'street' };
  if (!pip(p, LOT)) {
    // הצד הקרוב: דרום, צפון או מזרח
    const ds = segDist(p, LOT[0], LOT[1]), dn = segDist(p, LOT[2], LOT[3]);
    const de = Math.min(segDist(p, LOT[3], LOT[4]), segDist(p, LOT[4], LOT[0]));
    const toStreet = smooth(clamp((x - 25) / Math.max(1, sx - 25), 0, 1));
    if (de <= ds && de <= dn) return { h: SITE.eastPath, m: 'ground' };
    if (ds <= dn) return { h: lerp(SITE.southNeighbor, streetH(y), toStreet), m: 'ground' };
    return { h: lerp(SITE.northNeighbor, streetH(y), toStreet), m: 'ground' };
  }
  for (const cp of CARPORTS) if (pip(p, cp.poly)) return { h: carportFloor(cp, x), m: 'pave' };
  if (pip(p, BASE_ALL) && polyDist(p, BASE_ALL) > 0.12) return { h: -2.9, m: 'pave' };
  for (const lw of LIGHTWELLS) if (pip(p, lw.inner)) return { h: -2.9, m: 'pave' };
  for (let k = 0; k < STAIRS.length; k++) {
    const st = STAIRS[k], ly = stairLine[k](x), lin = stairLin(st)(x);
    if (x >= st.xt && x <= st.xb) {
      if (!st.north && y <= ly + st.width) return { h: lin - 0.3, m: 'stairs' };
      if (st.north && y >= ly) return { h: lin - 0.3, m: 'stairs' };
      if (x >= st.planterFrom && (st.north ? y >= st.planterTo : y <= st.planterTo)) return { h: lin, m: 'veg' };
    }
  }
  // מעל החלל החדש שליד המדרגות: שביל מרוצף במפלס הגינה
  if (x >= BASEMENT_ENTRY.room.x0 && x < BASEMENT_ENTRY.room.x1 && y < BASEMENT_ENTRY.room.yN) return x >= 30.0 ? { h: SITE.southPad, m: 'pave' } : { h: SITE.garden, m: 'pave' };
  if (x >= 30.3 && y < 7.13) return { h: SITE.southPad, m: 'pave' };
  if (x >= 30.6 && y > 21.47) return { h: SITE.northPad, m: 'pave' };
  // ריצוף בחזית: רצועת הרחוב, המרפסת המקורה, שבילי הכניסה מראש המדרגות
  if ((x >= 28.3 && y > 12.7 && y < 14.85) || (x >= 25.42 && x <= 30.3 && y >= 19.3 && y < 21.6) || (x >= 22.4 && x <= 28.3 && y >= 6.8 && y <= ySouthWall(x) + 0.2)) return { h: SITE.garden, m: 'pave' };
  if ((x >= 22.4 && x < 24.0 && y < 6.8) || (x >= 24 && x <= 30.3 && y >= 21.6 && y <= 22.6) || (x >= 24 && x < 27 && y > 22.6)) return { h: SITE.garden, m: 'pave' };
  // ערוגות צמחייה משני צדי קיר הגדר בחצר האחורית (מהתוכנית)
  if (x > 3.3 && x < 12.5 && y > 13.0 && y < 14.6) return { h: SITE.garden, m: 'veg' };
  return { h: SITE.garden, m: 'lawn' };
}
function carportFloor(cp, x) {
  if (cp.floorIn === undefined) return cp.floor;
  return lerp(cp.floorIn, cp.floor, smooth(clamp((x - 30) / 5.3, 0, 1)));
}
function smooth(t) { return t * t * (3 - 2 * t); }
function terrainShell() {
  const X0 = -0.5, X1 = 44, Y0 = -1.5, Y1 = 28.5, S = 0.25;
  const nu = Math.round((X1 - X0) / S), nv = Math.round((Y1 - Y0) / S);
  const H = [], B = [];
  for (let i = 0; i <= nu; i++) { H[i] = []; for (let j = 0; j <= nv; j++) H[i][j] = site(X0 + i * S, Y0 + j * S).h; }
  const r = 2, th = 0.3;
  for (let i = 0; i <= nu; i++) {
    B[i] = [];
    for (let j = 0; j <= nv; j++) {
      if (i === 0 || j === 0 || i === nu || j === nv) { B[i][j] = SITE.base; continue; }
      let mn = Infinity;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) mn = Math.min(mn, H[clamp(i + a, 0, nu)][clamp(j + b, 0, nv)]);
      B[i][j] = Math.max(SITE.base + 0.02, mn - th);
    }
  }
  const P3 = (i, j, top) => { const [X, Z] = W(X0 + i * S, Y0 + j * S); return [X, top ? H[i][j] : B[i][j], Z]; };
  const lists = TMATS.map(() => []); const sides = [], bots = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const m = TMATS.indexOf(site(X0 + (i + 0.5) * S, Y0 + (j + 0.5) * S).m);
    const a = P3(i, j, 1), b = P3(i + 1, j, 1), c = P3(i + 1, j + 1, 1), d = P3(i, j + 1, 1);
    lists[m].push([a, c, b], [a, d, c]);
    const A = P3(i, j, 0), Bq = P3(i + 1, j, 0), C = P3(i + 1, j + 1, 0), Dq = P3(i, j + 1, 0);
    bots.push([A, Bq, C], [A, C, Dq]);
  }
  for (let i = 0; i < nu; i++) {
    sides.push([P3(i, 0, 1), P3(i + 1, 0, 1), P3(i + 1, 0, 0)], [P3(i, 0, 1), P3(i + 1, 0, 0), P3(i, 0, 0)]);
    sides.push([P3(i + 1, nv, 1), P3(i, nv, 1), P3(i, nv, 0)], [P3(i + 1, nv, 1), P3(i, nv, 0), P3(i + 1, nv, 0)]);
  }
  for (let j = 0; j < nv; j++) {
    sides.push([P3(0, j + 1, 1), P3(0, j, 1), P3(0, j, 0)], [P3(0, j + 1, 1), P3(0, j, 0), P3(0, j + 1, 0)]);
    sides.push([P3(nu, j, 1), P3(nu, j + 1, 1), P3(nu, j + 1, 0)], [P3(nu, j, 1), P3(nu, j + 1, 0), P3(nu, j, 0)]);
  }
  const all = [...lists, sides, bots];
  // כיוון הנורמלים לפי נפח מסומן
  let vol = 0;
  all.flat().forEach(([a, b, c]) => { vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); });
  const flip = vol < 0;
  const pos = [], uv = [], geo = new THREE.BufferGeometry();
  let start = 0;
  all.forEach((list, gi) => {
    list.forEach((t) => { (flip ? [t[0], t[2], t[1]] : t).forEach((v) => { pos.push(...v); uv.push(gi === TMATS.length ? v[0] + v[2] : v[0], gi === TMATS.length ? v[1] : v[2]); }); });
    geo.addGroup(start, list.length * 3, gi); start += list.length * 3;
  });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, [...TMATS.map((k) => M[k]), M.earth, M.earth]);
  add('dev', mesh, { t: 'שטח ופיתוח', d: 'קליפה חלולה בעובי 30 ס"מ, פתוחה לחלל פנימי. מדרון טבעי מהשביל המזרחי 833.00 אל הרחוב 827.25' });
  return mesh;
}
const terrain = terrainShell();

// חניות מקורות: קירות, שער לרחוב, ומעליהן החצר הקדמית מרוצפת כולה
CARPORTS.forEach((cp) => {
  const s = cp.poly, sxa = s[1], sxb = s[2];
  const gx = (y) => sxa[0] + (y - sxa[1]) * (sxb[0] - sxa[0]) / (sxb[1] - sxa[1]);
  const gate = { a: [gx(cp.gate[0]), cp.gate[0]], b: [gx(cp.gate[1]), cp.gate[1]], s: 0, h: cp.gateTop - cp.floor, noGlass: true };
  const ops = [gate];
  if (cp.id === 'S') {
    const E = BASEMENT_ENTRY;
    // מעבר ברוחב 1.00 בקיר הדרומי, מראש משטח החניה הפתוח; ודלת הכניסה למרתף בפינה הצפונית־מזרחית
    ops.push({ a: E.passage.a, b: E.passage.b, s: 0, h: -0.32 - cp.floor, noGlass: true });
    ops.push({ a: E.door.a, b: E.door.b, s: 0, h: E.steps.to + E.door.h - cp.floor, noGlass: true });
  }
  wallRing('dev', s, 0.3, cp.floor, -0.32, ops, { t: cp.name, d: `${cp.area} מ"ר, בגובה הרחוב. מעליה החצר הקדמית, מרוצפת, ב-830.98` });
  const dg = quadPrism('dev', [[gate.a[0] - 0.05, gate.a[1]], [gate.a[0] + 0.05, gate.a[1]], [gate.b[0] + 0.05, gate.b[1]], [gate.b[0] - 0.05, gate.b[1]]], cp.floor, cp.gateTop, M.door, { t: 'שער חניה', d: cp.name });
  windowsGroup.push(dg);
  quadPrism('dev', s, -0.32, -0.02, M.pave, { t: 'חצר קדמית מרוצפת', d: 'מעל החניה המקורה, במפלס 830.98. אין בה גינון' });
});
// הכניסה למרתף הדרומי: דלת בפינת החניה ושלוש מדרגות
{
  const E = BASEMENT_ENTRY, st = E.steps, run = (st.x1 - st.x0) / st.n, rise = (st.to - st.from) / st.n;
  for (let i = 0; i < st.n; i++) {
    quadPrism('dev', [[27.95, st.y0], [st.x1 - i * run, st.y0], [st.x1 - i * run, st.y1], [27.95, st.y1]], st.from - 0.3, st.from + (i + 1) * rise, M.stairs,
      { t: 'מדרגות הכניסה למרתף', d: `${st.n} רומים מ-${(st.from + ZERO_ABS).toFixed(2)} אל ${(st.to + ZERO_ABS).toFixed(2)}, בפינת החניה` });
  }
  const dd = quadPrism('dev', [[27.98, E.door.a[1]], [28.04, E.door.a[1]], [28.04, E.door.b[1]], [27.98, E.door.b[1]]], st.to, st.to + E.door.h, M.door, { t: 'דלת הכניסה לדירת המרתף', d: 'מתוך החניה הדרומית, רוחב 90 ס"מ' });
  windowsGroup.push(dd);
}
// דק רק בכניסה האחורית ובכניסות הצידיות, בקווים מדויקים מעל הגינון
DECK_PADS.forEach((dp) => quadPrism('dev', dp.poly, -0.08, 0.02, M.deck, { t: dp.name, d: 'דק עץ במפלס הגינה 830.98, מול הפתח' }));
// חצרות אנגליות: קירות הפיר וסורג מעליו
LIGHTWELLS.forEach((lw) => {
  const r = lw.outer, s = polyArea(r) > 0 ? 1 : -1;
  r.forEach((p, i) => {
    if (lw.house.includes(i)) return;
    const q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]);
    wallEdge('dev', p, q, [-s * (q[1] - p[1]) / L, s * (q[0] - p[0]) / L], 0.15, -2.9, -0.03, [], { t: lw.name, d: 'פיר אור למרתף, תחתית −2.90' });
  });
  quadPrism('dev', r, -0.03, 0.02, M.grate, { t: 'סורג מעל ' + lw.name, d: 'רשת פלדה במפלס הגינה, במקום דק' });
});

function railLine(id, a, b, y0, y1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = [-(b[1] - a[1]) / L * 0.05, (b[0] - a[0]) / L * 0.05];
  const m = prism([a, b, [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]], y0, y1, M.rail, M.rail);
  m.castShadow = false; add(id, m, { t: 'מעקה זכוכית', d: `עד ${(y1 + ZERO_ABS).toFixed(2)}` });
}
[[[26.0, 7.08], [35.34, 7.13]], [[35.34, 7.13], [35.41, 12.73]], [[35.41, 12.73], [35.51, 14.83]], [[35.51, 14.83], [36.04, 21.04]], [[36.04, 21.04], [30.6, 21.45]]]
  .forEach(([a, b]) => railLine('dev', a, b, -0.02, 1.04));
function wallLine(p, q, thick, bot, top, info) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n = [-(q[1] - p[1]) / L * thick, (q[0] - p[0]) / L * thick];
  quadPrism('dev', [p, q, [q[0] + n[0], q[1] + n[1]], [p[0] + n[0], p[1] + n[1]]], bot, top, M.wall, info);
}
const lotAt = (a, b, x) => [x, a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0])];
const existing = { t: 'קיר פיתוח קיים', d: 'עד +2.43 = 833.43, תומך את השביל המזרחי' };
const fence = { t: 'גדר', d: 'עד +1.20 = 832.20' };
wallLine(LOT[4], LOT[0], 0.3, -0.6, 2.43, existing);
wallLine(LOT[3], LOT[4], 0.3, -0.6, 2.43, existing);
wallLine(LOT[0], lotAt(LOT[0], LOT[1], 7.0), -0.25, -1.2, 2.43, existing);
wallLine(lotAt(LOT[0], LOT[1], 7.0), lotAt(LOT[0], LOT[1], 24.0), -0.2, -1.2, 1.2, fence);
wallLine(lotAt(LOT[3], LOT[2], 15.0), LOT[3], -0.25, -2.4, 2.43, existing);
wallLine(lotAt(LOT[3], LOT[2], 27.0), lotAt(LOT[3], LOT[2], 15.0), -0.2, -2.4, 1.2, fence);
const partyInfo = { t: 'קיר גדר בין שתי היחידות', d: 'חוצה את המגרש לשניים בהמשך הקיר המשותף, עד +1.20 = 832.20' };
wallLine(PARTY_FENCE.back[0], PARTY_FENCE.back[1], 0.2, -0.6, PARTY_FENCE.top, partyInfo);
wallLine(PARTY_FENCE.front[0], PARTY_FENCE.front[1], 0.2, -0.3, PARTY_FENCE.top, partyInfo);

// החלל החדש שליד המדרגות הדרומיות (אדום בתוכנית המרתף): קיר צמוד למדרגות, קיר מערבי וקיר צפוני
// בהמשך הקיר הדרומי של החניה. הקיר הישן שבראש המשטח נהרס, ובמקומו פתח
{
  const R = BASEMENT_ENTRY.room, st = STAIRS[0], ly = stairLine[0];
  const e = (x) => [x, ly(x) + st.width];
  const roomInfo = { t: 'קיר החלל שליד המדרגות', d: 'בנייה חדשה לפי ההיתר. מעליו שביל מרוצף במפלס 830.98' };
  wallLine(e(R.x0), e(R.x1), R.wall, -3.9, SITE.garden, roomInfo);
  wallLine([R.x0, R.yN], [R.x0 + R.wall, R.yN], e(R.x0)[1] - R.yN, -3.3, SITE.garden, roomInfo);
  wallLine([R.x0, R.yN], [28.21, R.yN], R.wall, -3.6, SITE.garden, roomInfo);
  // הפתח לרחוב: משקוף מעל, ודלת
  const y0 = e(30.0)[1] + R.wall, y1 = R.yN;
  quadPrism('dev', [[29.72, y0], [30.0, y0], [30.0, y1], [29.72, y1]], SITE.southPad + 2.2, SITE.garden, M.wall, roomInfo);
  const rd = quadPrism('dev', [[30.0, y0], [30.04, y0], [30.04, y1], [30.0, y1]], SITE.southPad, SITE.southPad + 2.2, M.door, { t: 'פתח החלל שליד המדרגות', d: 'בראש משטח החניה הפתוח, 827.25' });
  windowsGroup.push(rd);
  // מעקה סורג אופקי על הקיר, לאורך השביל
  const beams = [], P = (x, h) => { const [X, Z] = W(x, ly(x) + st.width + 0.1); return [X, h, Z]; };
  const n = Math.round((R.x1 - R.x0) / 0.12);
  for (let i = 0; i <= n; i++) { const x = R.x0 + (i / n) * (R.x1 - R.x0); beams.push([P(x, SITE.garden), P(x, SITE.garden + 0.95), 0.025]); }
  beams.push([P(R.x0, SITE.garden + 0.95), P(R.x1, SITE.garden + 0.95), 0.05]);
  barsMesh('dev', beams, M.iron, { t: 'מעקה סורג', d: 'בראש הקיר שמעל המדרגות, גובה 95 ס"מ' });
}

// מדרגות: רום אחר רום, יושבות על קליפת השטח
STAIRS.forEach((st, k) => {
  const rise = (st.yt - st.yb) / st.n, run = (st.xb - st.xt) / st.n, ly = stairLine[k], lin = stairLin(st);
  for (let i = 1; i <= st.n; i++) {
    const xa = st.xb - i * run, xb = st.xb - (i - 1) * run;
    const q = st.north
      ? [[xa, ly(xa)], [xb, ly(xb)], [xb, ly(xb) + st.width], [xa, ly(xa) + st.width]]
      : [[xa, ly(xa)], [xb, ly(xb)], [xb, ly(xb) + st.width], [xa, ly(xa) + st.width]];
    quadPrism('dev', q, lin(xb) - 0.35, st.yb + i * rise, M.stairs, { t: st.name, d: `${st.n} רומים של ${(rise * 100).toFixed(1)} ס"מ, מ-${(st.yb + ZERO_ABS).toFixed(2)} אל ${(st.yt + ZERO_ABS).toFixed(2)}` });
  }
});

// מעקה סורג בצד הפתוח של כל מדרגות: עמודים כל 12 ס"מ ומאחז עליון
function barsMesh(id, beams, material, info) {
  const pos = [], nor = [], o = new THREE.Object3D();
  beams.forEach(([p0, p1, t]) => {
    const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1), len = a.distanceTo(b);
    const g = new THREE.BoxGeometry(t, t, len).toNonIndexed();
    o.position.copy(a).add(b).multiplyScalar(0.5); o.lookAt(b); o.updateMatrix();
    g.applyMatrix4(o.matrix);
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return add(id, new THREE.Mesh(geo, material), info);
}
STAIRS.forEach((st, k) => {
  const rise = (st.yt - st.yb) / st.n, run = (st.xb - st.xt) / st.n, ly = stairLine[k];
  const edgeY = (x) => (st.north ? ly(x) + 0.04 : ly(x) + st.width - 0.04);
  const tread = (x) => st.yb + Math.min(st.n, Math.ceil((st.xb - x) / run - 1e-6)) * rise;
  const top = (x) => st.yb + (st.xb - x) / run * rise + 0.95;
  const P = (x, h) => { const [X, Z] = W(x, edgeY(x)); return [X, h, Z]; };
  const beams = [];
  const n = Math.round((st.xb - st.xt) / 0.12);
  for (let i = 0; i <= n; i++) { const x = st.xb - (i / n) * (st.xb - st.xt); beams.push([P(x, tread(Math.min(st.xb - 0.01, x + 0.001))), P(x, top(x)), 0.025]); }
  beams.push([P(st.xb, top(st.xb)), P(st.xt, top(st.xt)), 0.05]);
  beams.push([P(st.xb, top(st.xb) - 0.8), P(st.xt, top(st.xt) - 0.8), 0.03]);
  barsMesh('dev', beams, M.iron, { t: 'מעקה סורג', d: `לאורך ${st.name}, גובה 95 ס"מ מעל קו השלחים` });
});

/* --- הקשר --- */
const pole = box(37.2, 37.35, 14.9, 15.05, streetH(15), streetH(15) + 4.5, M.door);
add('context', pole, { t: 'עמוד תאורה', d: 'מסומן בתוכנית' });

/* --- נטיעות --- */
function tree(t) {
  const [X, Z] = W(t.x, t.y);
  const baseY = site(t.x, t.y).h;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, t.h * 0.5, 10), M.trunk);
  trunk.position.set(X, baseY + t.h * 0.25 - 0.05, Z);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(t.r, 1), M.tree);
  crown.position.set(X, baseY + t.h - t.r * 0.8, Z); crown.scale.y = 0.9;
  const info = t.real ? { t: 'עץ רחוב', d: 'מסומן בתוכנית' } : { t: 'עץ בגינה', d: 'איור להמחשה, לא מתוך ההיתר' };
  add(t.real ? 'context' : 'plants', trunk, info); add(t.real ? 'context' : 'plants', crown, info);
}
TREES.forEach(tree);
SHRUBS.forEach(([x, y]) => {
  const [X, Z] = W(x, y);
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), M.tree);
  m.position.set(X, site(x, y).h + 0.28, Z); m.scale.y = 0.75;
  add('plants', m, { t: 'שיח', d: 'איור להמחשה בערוגות, לא מתוך ההיתר' });
});


/* --- תוויות מפלסים --- */
const levelLabels = {};
LEVELS.forEach((L) => {
  const div = document.createElement('div');
  div.className = 'lvl-label';
  div.innerHTML = `<div><b>${L.name}</b><span>${L.y0.toFixed(2)} = ${L.abs.toFixed(2)}</span></div>`;
  const o = new CSS2DObject(div);
  const [X, Z] = W(L.id === 'basement' ? 36.6 : 32.2, 14);
  o.position.set(X, (L.y0 + L.y1) / 2, Z);
  groups[L.id].add(o);
  levelLabels[L.id] = o;
});
// חץ צפון על הקרקע
const north = document.createElement('div'); north.className = 'north3d'; north.textContent = 'צ';
const northObj = new CSS2DObject(north); northObj.position.set(W(6, 27.5)[0], site(6, 27.5).h + 0.1, W(6, 27.5)[1]);
groups.context.add(northObj);

/* ---------- מצלמות ---------- */
const persp = new THREE.PerspectiveCamera(32, 1, 0.5, 500);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
let camera = ortho;
let controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.12;
controls.target.set(0, 1.5, 0);
let orthoSpan = 46;

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h); labelRenderer.setSize(w, h);
  persp.aspect = w / h; persp.updateProjectionMatrix();
  const a = w / h;
  ortho.left = -orthoSpan * a / 2; ortho.right = orthoSpan * a / 2; ortho.top = orthoSpan / 2; ortho.bottom = -orthoSpan / 2;
  ortho.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

function useCamera(cam) {
  const t = controls.target.clone();
  controls.dispose();
  camera = cam;
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12;
  controls.target.copy(t);
  controls.addEventListener('change', () => { userMoved = true; });
}
let userMoved = false;

const VIEWS = {
  top: { cam: 'ortho', dir: [0, 1, 0.0001], up: [0, 0, -1], span: 40, label: 'מבט על' },
  iso: { cam: 'ortho', dir: [1, 0.82, 1], up: [0, 1, 0], span: 44, label: 'איזומטרי' },
  street: { cam: 'ortho', dir: [1, 0.02, 0], up: [0, 1, 0], span: 30, label: 'חזית לרחוב' },
  south: { cam: 'ortho', dir: [0, 0.02, -1], up: [0, 1, 0], span: 30, label: 'חזית דרום' },
  persp: { cam: 'persp', dir: [0.9, 0.55, 1.15], up: [0, 1, 0], dist: 78, label: 'פרספקטיבה' },
};
let currentView = 'iso';
function setView(key, animate = true) {
  currentView = key;
  const v = VIEWS[key];
  const target = new THREE.Vector3(0, explodeTargetY(), 0);
  const dir = new THREE.Vector3(...v.dir).normalize();
  if (v.cam === 'ortho') {
    if (camera !== ortho) useCamera(ortho);
    orthoSpan = v.span + explode * 3.2 * (key === 'top' ? 0 : 1);
    resize();
    ortho.zoom = 1; ortho.updateProjectionMatrix();
  } else if (camera !== persp) useCamera(persp);
  camera.up.set(...v.up);
  const dist = v.dist || 120;
  const to = target.clone().add(dir.multiplyScalar(dist + explode * 4));
  if (animate) tweenCam(to, target); else { camera.position.copy(to); controls.target.copy(target); controls.update(); }
  controls.enableRotate = key !== 'top';
  document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === key));
}
let tween = null;
function tweenCam(toPos, toTarget) {
  const fromPos = camera.position.clone(), fromT = controls.target.clone();
  const t0 = performance.now(), dur = 650;
  tween = (now) => {
    let k = Math.min(1, (now - t0) / dur); k = 1 - Math.pow(1 - k, 3);
    camera.position.lerpVectors(fromPos, toPos, k);
    controls.target.lerpVectors(fromT, toTarget, k);
    camera.lookAt(controls.target);
    if (k >= 1) tween = null;
  };
}

/* ---------- הפרדת קומות ---------- */
let explode = 0;
const ORDER = LEVELS.map((l) => l.id);
function explodeTargetY() { return 1.5 + explode * 2.4; }
function applyExplode() {
  ORDER.forEach((id, i) => { groups[id].position.y = explode * (i + 1); });
  // תוכנית הקומה על החתך: מוצגת כשהקומות מופרדות או לפי בחירה
  const showPlans = state.plans === 'on' || (state.plans === 'auto' && explode > 0.6);
  levelCaps.forEach(({ mesh, id }) => { mesh.material[0] = showPlans && planMats[id] ? planMats[id] : cutMat; });
  Object.entries(levelLabels).forEach(([id, o]) => { o.visible = state.labels && groups[id].visible && (explode > 0.3 || !!state.isolate); });
}

/* ---------- בחירה ---------- */
const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
let picked = null; const pickedEmissive = new THREE.Color('#6a5a20');
function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const hits = ray.intersectObjects(root.children, true).filter((h) => h.object.isMesh && h.object.visible && visibleChain(h.object) && h.object.userData.info);
  clearPick();
  const out = document.getElementById('pick');
  if (!hits.length) { out.innerHTML = '<span class="muted">לחיצה על רכיב במודל מציגה את החומר, המפלס והגובה שלו.</span>'; return; }
  const h = hits[0]; picked = h.object;
  const mats = Array.isArray(picked.material) ? picked.material : [picked.material];
  picked.userData.saved = mats.map((m) => m);
  const hl = mats.map((m) => { const c = m.clone(); c.emissive = pickedEmissive; c.emissiveIntensity = 0.55; return c; });
  picked.material = Array.isArray(picked.material) ? hl : hl[0];
  const gi = h.face && Array.isArray(picked.userData.saved) ? (picked.geometry.groups.find((g) => h.faceIndex * 3 >= g.start && h.faceIndex * 3 < g.start + g.count)?.materialIndex ?? 0) : 0;
  const m = picked.userData.saved[gi] || picked.userData.saved[0];
  const abs = (h.point.y - (picked.parent?.position.y || 0) + ZERO_ABS).toFixed(2);
  const lvl = LEVELS.find((l) => l.id === picked.parent?.name);
  out.innerHTML = `<b>${picked.userData.info.t}</b><br>${picked.userData.info.d}<div class="pick-meta"><span class="sw" style="background:${'#' + (m.color?.getHexString() || 'ccc')}"></span>${m.userData?.label || ''}${lvl ? ' · ' + lvl.name : ''} · נקודה ${abs}</div>`;
}
function clearPick() {
  if (picked && picked.userData.saved) {
    picked.material = Array.isArray(picked.material) ? picked.userData.saved : picked.userData.saved[0];
  }
  picked = null;
}
function visibleChain(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5) pick(e);
});

/* ---------- ממשק ---------- */
const state = { plans: 'auto', labels: true, isolate: null };
function levelVisible(id) { return state.isolate ? state.isolate === id : document.querySelector(`[data-level="${id}"]`).classList.contains('on'); }
function refreshVisibility() {
  ORDER.forEach((id) => { groups[id].visible = levelVisible(id); });
  ['dev', 'context', 'plants'].forEach((k) => { groups[k].visible = !state.isolate && document.querySelector(`[data-layer="${k}"]`).classList.contains('on'); });
  const win = document.querySelector('[data-layer="windows"]').classList.contains('on');
  windowsGroup.forEach((m) => { m.visible = win; });
  root.traverse((o) => { if (o.userData.isEdge) o.visible = document.querySelector('[data-layer="edges"]').classList.contains('on'); });
  applyExplode();
  document.querySelectorAll('[data-iso]').forEach((b) => b.classList.toggle('on', b.dataset.iso === state.isolate));
}

function buildPanel() {
  const lvBox = document.getElementById('levels');
  LEVELS.slice().reverse().forEach((L) => {
    const row = document.createElement('div'); row.className = 'lvl-row';
    row.innerHTML = `<button class="tog on" data-level="${L.id}" title="הצג או הסתר"><i></i>${L.name}</button>
      <span class="elev">${L.abs.toFixed(2)}</span>
      <button class="mini" data-iso="${L.id}" title="הצג רק את המפלס הזה">בודד</button>`;
    lvBox.appendChild(row);
  });
  lvBox.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.level) { t.classList.toggle('on'); state.isolate = null; }
    if (t.dataset.iso) {
      state.isolate = state.isolate === t.dataset.iso ? null : t.dataset.iso;
      if (state.isolate) { setPlans('on'); setView('top'); }
    }
    refreshVisibility();
  });
  document.querySelectorAll('[data-layer]').forEach((b) => b.addEventListener('click', () => { b.classList.toggle('on'); refreshVisibility(); }));
  document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  const ex = document.getElementById('explode'); const exv = document.getElementById('explodeVal');
  ex.addEventListener('input', () => { explode = +ex.value; exv.textContent = explode ? `${explode.toFixed(1)} מ'` : 'צמודות'; applyExplode(); });
  ex.addEventListener('change', () => setView(currentView));
  document.querySelectorAll('[data-plans]').forEach((b) => b.addEventListener('click', () => setPlans(b.dataset.plans)));
  document.getElementById('sepBtn').addEventListener('click', () => {
    const target = explode > 0 ? 0 : 3.5; animateExplode(target);
  });
  // מקרא
  const lg = document.getElementById('legend');
  LEGEND.forEach((l) => {
    const d = document.createElement('div'); d.className = 'lg';
    d.innerHTML = `<span class="sw" style="background:${l.color}"></span>${l.label}`;
    lg.appendChild(d);
  });
  // ייצוא
  document.getElementById('stlAll').addEventListener('click', () => exportSTL(false));
  document.getElementById('stlParts').addEventListener('click', () => exportSTL(true));
  document.getElementById('scale').addEventListener('change', updateScaleNote);
  updateScaleNote();
  // תפריט לוגו
  const menu = document.getElementById('aiMenu');
  document.getElementById('logo').addEventListener('click', (e) => { e.stopPropagation(); menu.classList.toggle('open'); });
  document.addEventListener('click', () => menu.classList.remove('open'));
  menu.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'png') savePNG();
    if (a.dataset.act === 'reset') { explode = 0; ex.value = 0; exv.textContent = 'צמודות'; state.isolate = null; document.querySelectorAll('[data-level]').forEach((b) => b.classList.add('on')); refreshVisibility(); setView('iso'); }
    if (a.dataset.act === 'stl') exportSTL(false);
  });
  document.getElementById('ver').textContent = VERSION;
}
function setPlans(v) {
  state.plans = v;
  document.querySelectorAll('[data-plans]').forEach((b) => b.classList.toggle('on', b.dataset.plans === v));
  applyExplode();
}
function animateExplode(to) {
  const from = explode, t0 = performance.now(), dur = 700;
  const ex = document.getElementById('explode'), exv = document.getElementById('explodeVal');
  const step = (now) => {
    let k = Math.min(1, (now - t0) / dur); k = 1 - Math.pow(1 - k, 3);
    explode = from + (to - from) * k; ex.value = explode;
    exv.textContent = explode > 0.05 ? `${explode.toFixed(1)} מ'` : 'צמודות';
    applyExplode();
    if (k < 1) requestAnimationFrame(step); else setView(currentView);
  };
  requestAnimationFrame(step);
  document.getElementById('sepBtn').textContent = to > 0 ? 'חבר את הקומות' : 'הפרד את הקומות';
}

function updateScaleNote() {
  const den = +document.getElementById('scale').value;
  const k = 1000 / den;
  const box3 = new THREE.Box3();
  ['dev', ...ORDER].forEach((id) => box3.expandByObject(groups[id]));
  const s = box3.getSize(new THREE.Vector3());
  const v = printVolume() * k * k * k / 1000; // סמ"ק
  const solid = s.x * s.z * (s.y * 0.45) * k * k * k / 1000;
  document.getElementById('scaleNote').innerHTML =
    `מודל שלם: <b>${(s.x * k).toFixed(0)} × ${(s.z * k).toFixed(0)} × ${(s.y * k).toFixed(0)} מ"מ</b>. קיר חוץ של 30 ס"מ יודפס ב-${(0.3 * k).toFixed(1)} מ"מ.<br>נפח חומר משוער: <b>${v.toFixed(0)} סמ"ק</b>, כ-${Math.round(100 * v / solid)}% ממודל מלא.`;
}

function printVolume() {
  let vol = 0; const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  collectMeshes(['dev', ...ORDER]).forEach((m) => {
    const p = m.geometry.attributes.position, idx = m.geometry.index;
    const n = idx ? idx.count : p.count; let mv = 0;
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(p, i0).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, i1).applyMatrix4(m.matrixWorld); c.fromBufferAttribute(p, i2).applyMatrix4(m.matrixWorld);
      mv += a.dot(b.clone().cross(c)) / 6;
    }
    vol += Math.abs(mv);
  });
  return Math.abs(vol);
}
function collectMeshes(groupIds) {
  const out = [];
  groupIds.forEach((id) => {
    groups[id].updateMatrixWorld(true);
    groups[id].traverse((o) => {
      if (!o.isMesh || !o.visible || !visibleChain(o)) return;
      const m0 = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m0 === M.rail || m0 === M.glass || m0 === M.door || m0 === M.iron) return; // זכוכית ושערים: הפתח נשאר פתוח בהדפסה
      out.push(o);
    });
  });
  return out;
}
function meshesToSTL(meshes, den, liftTo0) {
  const k = 1000 / den;
  const sc = new THREE.Scene();
  const rot = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const box3 = new THREE.Box3();
  const clones = meshes.map((m) => {
    const g = m.geometry.clone();
    const mw = m.matrixWorld.clone();
    // ביטול ההפרדה: מחזירים את הרכיב לגובהו האמיתי
    const lift = new THREE.Matrix4().makeTranslation(0, -(m.parent?.position.y || 0), 0);
    if (ORDER.includes(m.parent?.name)) mw.premultiply(lift);
    g.applyMatrix4(mw);
    g.applyMatrix4(rot);
    g.scale(k, k, k);
    const mesh = new THREE.Mesh(g); box3.expandByObject(mesh); return mesh;
  });
  // ראשית משותפת לכל הקבצים (מרכז המגרש), והבסיס של כל קובץ על z=0
  clones.forEach((m) => { m.geometry.translate(0, 0, -box3.min.z); sc.add(m); });
  return new STLExporter().parse(sc, { binary: true });
}
function download(data, name) {
  const blob = new Blob([data], { type: 'model/stl' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportSTL(parts) {
  const den = +document.getElementById('scale').value;
  const note = document.getElementById('exportNote');
  if (!parts) {
    const ids = ['dev', 'plants', ...ORDER].filter((id) => groups[id].visible);
    download(meshesToSTL(collectMeshes(ids), den), `nof-harim-61_1-${den}.stl`);
    note.textContent = `הורד קובץ אחד: ${ids.length} שכבות גלויות, קנ"מ 1:${den}.`;
  } else {
    const ids = ORDER.filter((id) => groups[id].visible);
    ids.forEach((id, i) => setTimeout(() => download(meshesToSTL(collectMeshes([id]), den), `nof-harim-61_${i + 1}-${id}_1-${den}.stl`), i * 400));
    if (groups.dev.visible) setTimeout(() => download(meshesToSTL(collectMeshes(['dev', 'plants']), den), `nof-harim-61_0-site_1-${den}.stl`), ids.length * 400);
    note.textContent = `הורדו ${ids.length} קומות${groups.dev.visible ? ' ובסיס פיתוח' : ''}, כל אחת בקובץ, ממורכזות על אותו ציר להרכבה.`;
  }
}
function savePNG() {
  renderer.render(scene, camera);
  const a = document.createElement('a'); a.href = renderer.domElement.toDataURL('image/png'); a.download = 'nof-harim-61.png'; a.click();
}

/* ---------- לולאה ---------- */
const compass = document.getElementById('compass');
function loop(now) {
  if (tween) tween(now);
  controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
  // מצפן: כיוון הצפון (+Z) על המסך
  const p0 = new THREE.Vector3(0, 0, 0).project(camera), p1 = new THREE.Vector3(0, 0, 5).project(camera);
  const ang = Math.atan2(-(p1.y - p0.y), p1.x - p0.x) * 180 / Math.PI + 90;
  compass.style.transform = `rotate(${ang}deg)`;
  requestAnimationFrame(loop);
}

buildPanel();
resize();
refreshVisibility();
setView('iso', false);
requestAnimationFrame(loop);
window.__model = { camera: () => camera, controls: () => controls, groups, setView, exportSTL, meshesToSTL, collectMeshes, animateExplode, setPlans, state, refreshVisibility };
