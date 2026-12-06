import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { STLExporter } from './vendor/STLExporter.js';
import { CSS2DRenderer, CSS2DObject } from './vendor/CSS2DRenderer.js';
import {
  P, PARTY_Y, CORE_HALF, LOT, TERRACE, LEVELS, PLAN_FRAME, OPENINGS, TREES, SHRUBS, ZERO_ABS,
} from './model.js';

const CX = 20, CY = 14; // מרכז המגרש בעולם
const W = (x, y) => [x - CX, y - CY];
const VERSION = '1.0 · 06.12.2026';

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
mat('veg', 'צמחייה וגג ירוק', '#6f8f52');
mat('wall', 'קירות פיתוח וגדרות', '#c4b596', { map: stoneTex });
mat('earth', 'קרקע (חתך)', '#9a856b');
mat('tree', 'עצים ושיחים', '#5d7d45', { roughness: 1 });
mat('street', 'מדרכה וכביש', '#a3a29d');
mat('trunk', 'גזע', '#7a5b3e', {}, false);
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

/* ---------- פונקציות קונטור ---------- */
const lerp = (a, b, t) => a + (b - a) * t;
const [A, Bp, C, D, E, F] = P;
const yTop = (x) => A[1] + (x - A[0]) * (Bp[1] - A[1]) / (Bp[0] - A[0]);
const yBot = (x) => (x < D[0] ? D[1] : D[1] + (x - D[0]) * (C[1] - D[1]) / (C[0] - D[0]));
const xEast = (y) => (y <= F[1] ? A[0] + (y - A[1]) * (F[0] - A[0]) / (F[1] - A[1]) : D[0]);
const xWest = (y) => Bp[0] + (y - Bp[1]) * (C[0] - Bp[0]) / (C[1] - Bp[1]);
// פרופיל הקשת: שטוח 9.00 ברצועת הליבה, יורד ל-7.54 בקיר החיצוני
function vaultH(d, Wd) {
  if (d <= CORE_HALF) return 9.0;
  const tt = (d - CORE_HALF) / (Wd - CORE_HALF);
  return 9.0 - 1.46 * tt * tt;
}
function vaultPoint(side, u, dFn, ext) {
  let x = 20, y = PARTY_Y, d = 0, Wd = 1;
  for (let k = 0; k < 4; k++) {
    Wd = Math.abs((side < 0 ? yTop(x) : yBot(x)) - PARTY_Y);
    d = dFn(Wd);
    y = PARTY_Y + side * d;
    const yc = side < 0 ? Math.max(y, A[1]) : Math.min(y, D[1]);
    const xa = xEast(Math.min(Math.max(yc, A[1]), D[1])) - ext, xb = xWest(yc) + ext;
    x = lerp(xa, xb, u);
  }
  return { x, y, d, Wd };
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
ground.rotation.x = -Math.PI / 2; ground.position.y = -4.02; ground.receiveShadow = true; scene.add(ground);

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

/* --- מפלסי המבנה --- */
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
const capPlain = mat('cap', 'חתך מפלס', '#e9e2d2', {}, false);
const levelCaps = [];
function levelBlock(id, poly, y0, y1, info, sideMat = M.stone) {
  const m = prism(poly, y0, y1, capPlain, sideMat);
  levelCaps.push({ mesh: m, id });
  add(id, m, info); edges(m, id);
  return m;
}

const lv = Object.fromEntries(LEVELS.map((l) => [l.id, l]));
// מרתף: קונטור המבנה ובלוק החניות המקורות לכיוון הרחוב
levelBlock('basement', P, -3.2, 0.0, { t: 'מרתף', d: 'מפלס −2.90 = 828.10, מחסנים ומרתף לשתי היחידות' });
levelBlock('basement', [[30.2, 7.6], [35.5, 7.6], [35.5, 20.6], [30.8, 20.6]], -4.0, -0.12,
  { t: 'חניות מקורות', d: 'שתי חניות, 40 ו-36.5 מ"ר, בגובה הרחוב. מעליהן גג ירוק ודק' });
levelBlock('entrance', P, 0.0, 3.38, { t: 'מפלס כניסה', d: '0.00 = 831.00, סלון, מטבח ופינת אוכל בכל יחידה. גובה 3.38' });
levelBlock('upper', P, 3.38, 6.5, { t: 'מפלס חדרים', d: '3.38 = 834.38, חדרי שינה ורחצה. גובה 3.12' });
levelBlock('attic', P, 6.5, 7.54, { t: 'עליית גג', d: '6.50 = 837.50, מעקה אבן עד 7.54 = 838.54' });

// גג: מילוי מתחת לקשת וקליפת רעפים, לכל יחידה
[-1, 1].forEach((side) => {
  const nu = 40, nv = 24;
  const mass = gridSolid(nu, nv, (i, j) => {
    const p = vaultPoint(side, i / nu, (Wd) => (j / nv) * Wd, 0);
    return { x: p.x, y: p.y, top: vaultH(p.d, p.Wd), bot: 7.54 };
  }, M.flat, M.stone);
  add('roof', mass, { t: 'גוף עליית הגג', d: 'גג שטוח +9.00 = 840.00 ברצועת הליבה' });
  edges(mass, 'roof', 35);
  const shell = gridSolid(nu, nv, (i, j) => {
    const p = vaultPoint(side, i / nu, (Wd) => CORE_HALF + (j / nv) * (Wd + 0.6 - CORE_HALF), 0.35);
    const h = vaultH(p.d, p.Wd);
    return { x: p.x, y: p.y, top: h + 0.16, bot: h - 0.06, u: p.x, v: p.d * 1.15 };
  }, M.tile, M.tile);
  add('roof', shell, { t: 'גג רעפי חרס קמור', d: 'מ-7.54 = 838.54 בקיר החיצוני עד 9.00 = 840.00. הטלה 60 ס"מ' });
  edges(shell, 'roof', 35);
});
// ארובות
[[23.2, 13.45], [24.4, 14.15]].forEach(([x, y]) => {
  const m = box(x - 0.3, x + 0.3, y - 0.3, y + 0.3, 8.9, 10.14, M.flat);
  add('roof', m, { t: 'ארובה', d: 'עד 10.14 = 841.14' }); edges(m, 'roof');
});

/* --- פתחים --- */
function edgeFrame(k) {
  const p = P[k], q = P[(k + 1) % P.length];
  const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy);
  // נורמל חיצוני: הקונטור עם כיוון השעון בתוכנית, לכן (dy,-dx) כלפי חוץ
  let area = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; area += a[0] * b[1] - b[0] * a[1]; });
  const s = area > 0 ? -1 : 1;
  return { p, ux: dx / len, uy: dy / len, nx: s * dy / len * -1, ny: s * -dx / len * -1, len };
}
function addOpening(levelId, o, base) {
  const f = edgeFrame(o.edge);
  const cx = f.p[0] + f.ux * o.t + f.nx * 0.03, cy = f.p[1] + f.uy * o.t + f.ny * 0.03;
  const g = new THREE.BoxGeometry(o.w, o.h, 0.09);
  const m = new THREE.Mesh(g, M.glass);
  const [X, Z] = W(cx, cy);
  m.position.set(X, base + o.s + o.h / 2, Z);
  m.rotation.y = Math.atan2(-f.uy, f.ux);
  add(levelId, m, { t: 'פתח', d: `רוחב ${o.w.toFixed(2)}, גובה ${o.h.toFixed(2)}. מיקום מקורב לפי החזיתות` });
  windowsGroup.push(m);
}
OPENINGS.entrance.forEach((o) => addOpening('entrance', o, 0.0));
OPENINGS.upper.forEach((o) => addOpening('upper', o, 3.38));
// חלונות בקצוות רצועת הליבה בעליית הגג
[[xWest(13.0) + 0.03, 13.0], [xWest(14.6) + 0.03, 14.6], [xEast(13.0) - 0.03, 13.0], [xEast(14.6) - 0.03, 14.6]].forEach(([x, y]) => {
  const m = box(x - 0.05, x + 0.05, y - 0.4, y + 0.4, 7.75, 8.75, M.glass);
  add('roof', m, { t: 'חלון עליית גג', d: 'בקצה רצועת הליבה' }); windowsGroup.push(m);
});
// שערי חניה ודלת בחזית לרחוב
[[8.1, 11.7, -3.25, -1.0, 'שער חניה דרומית'], [15.7, 19.8, -2.9, -0.65, 'שער חניה צפונית'], [13.0, 14.0, -3.35, -1.25, 'דלת מעבר']].forEach(([y0, y1, Y0, Y1, t]) => {
  const m = box(35.5, 35.58, y0, y1, Y0, Y1, M.door);
  add('basement', m, { t, d: 'בחזית לרחוב' }); windowsGroup.push(m);
});

/* --- פיתוח --- */
function offsetPoly(poly, dist) {
  let area = 0; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; });
  const s = area > 0 ? 1 : -1;
  const n = poly.length, lines = [];
  for (let i = 0; i < n; i++) {
    const p = poly[i], q = poly[(i + 1) % n];
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
    const nx = s * dy / L, ny = -s * dx / L;
    lines.push([[p[0] + nx * dist, p[1] + ny * dist], [dx, dy]]);
  }
  return lines.map((l1, i) => {
    const l0 = lines[(i - 1 + n) % n];
    const [p0, d0] = l0, [p1, d1] = l1;
    const den = d0[0] * d1[1] - d0[1] * d1[0];
    const t = ((p1[0] - p0[0]) * d1[1] - (p1[1] - p0[1]) * d1[0]) / den;
    return [p0[0] + d0[0] * t, p0[1] + d0[1] * t];
  });
}
const terrace = prism(TERRACE, -4.0, -0.08, M.lawn, M.earth);
add('dev', terrace, { t: 'גינה ומילוי', d: 'משטח גינה 830.98 עם ערוגות. הצד החשוף הוא חתך הקרקע' });
edges(terrace, 'dev');
// דק סביב המבנה
const deckOuter = offsetPoly(P, 1.4);
const deck = prism(deckOuter, -0.1, -0.02, M.deck, M.deck, [P.slice().reverse()]);
add('dev', deck, { t: 'דק עץ', d: 'רצועה ברוחב כ-1.40 סביב המבנה, −0.02 = 830.98' }); edges(deck, 'dev');
// גג ירוק מעל החניות
const greenRoof = box(30.2, 35.5, 7.6, 20.6, -0.12, -0.06, M.veg);
add('dev', greenRoof, { t: 'גג ירוק', d: 'מעל החניות המקורות, 830.98' });
// מעקה זכוכית בשפת גג החניות
const rail = box(35.42, 35.5, 7.6, 20.6, -0.06, 1.04, M.rail); rail.castShadow = false;
add('dev', rail, { t: 'מעקה זכוכית', d: 'עד +1.04 = 832.04' });
// רצועות צמחייה לאורך קו הקיר המשותף
[[3.3, 8.6], [31.8, 35.4]].forEach(([x0, x1]) => {
  const m = box(x0, x1, 13.45, 14.2, -0.1, 0.05, M.veg);
  add('dev', m, { t: 'רצועת צמחייה', d: 'בקו ההפרדה בין שתי היחידות' });
});
// שבילים מרוצפים מראש המדרגות אל הדק
[[22.4, 24.0, 4.28, 6.7], [24.4, 27.0, 22.0, 24.3]].forEach(([x0, x1, y0, y1]) => {
  const m = box(x0, x1, y0, y1, -0.1, -0.03, M.pave);
  add('dev', m, { t: 'שביל מרוצף', d: 'מראש המדרגות אל הדק' }); edges(m, 'dev');
});
// משטחי חניה ברחוב
const nePocket = prism([[30.2, 3.37], [35.4, 3.6], [35.5, 7.6], [30.2, 7.6]], -4.0, -3.75, M.pave, M.earth);
add('dev', nePocket, { t: 'משטח חניה דרומי', d: '−3.75 = 827.25' }); edges(nePocket, 'dev');
const sePocket = prism([[30.9, 20.6], [36.1, 20.6], [36.2, 23.85], [30.9, 24.2]], -4.0, -2.9, M.pave, M.earth);
add('dev', sePocket, { t: 'משטח חניה צפוני', d: '−2.90 = 828.10' }); edges(sePocket, 'dev');
// מדרגות
function stairs(xBottom, xTop, y0, y1, Ybottom, Ytop, n, info) {
  const g = new THREE.Group();
  const rise = (Ytop - Ybottom) / n, run = (xBottom - xTop) / n;
  const geos = [];
  for (let k = 1; k <= n; k++) {
    const xa = xBottom - k * run, xb = xBottom - (k - 1) * run;
    const m = box(xa, xb, y0, y1, -4.0, Ybottom + k * rise, M.stairs);
    add('dev', m, info); edges(m, 'dev');
  }
}
stairs(30.2, 24.0, 4.28, 6.0, -3.75, -0.02, 22, { t: 'מדרגות דרומיות', d: 'מהרחוב 827.25 אל הגינה 830.98, 22 רומים' });
stairs(30.9, 27.0, 23.05, 24.2, -2.9, -0.02, 17, { t: 'מדרגות צפוניות', d: 'מהחניה 828.10 אל הגינה 830.98, 17 רומים' });
// קירות וגדרות בגבול המגרש
function wallLine(p, q, thick, top, info) {
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
  const nx = -dy / L * thick, ny = dx / L * thick;
  const poly = [p, q, [q[0] + nx, q[1] + ny], [p[0] + nx, p[1] + ny]];
  const m = prism(poly, -4.0, top, M.wall, M.wall);
  add('dev', m, info); edges(m, 'dev');
}
const lotEdge = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
wallLine(LOT[4], LOT[0], 0.3, 2.43, { t: 'קיר פיתוח מזרחי', d: 'עד +2.43 = 833.43, לכיוון השביל' });
wallLine(LOT[3], LOT[4], 0.3, 2.43, { t: 'קיר פיתוח מזרחי', d: 'עד +2.43 = 833.43' });
const s1 = lotEdge(LOT[0], LOT[1], 0.42);
wallLine(LOT[0], s1, -0.3, 2.43, { t: 'גדר קיר דרומית', d: 'עד +2.43 = 833.43' });
wallLine(s1, LOT[1], -0.3, 1.2, { t: 'גדר דרומית', d: 'עד +1.20 = 832.20' });
const n1 = lotEdge(LOT[3], LOT[2], 0.36);
wallLine(LOT[3], n1, -0.3, 2.43, { t: 'גדר קיר צפונית', d: 'עד +2.43 = 833.43' });
wallLine(n1, LOT[2], -0.3, 1.2, { t: 'גדר צפונית', d: 'עד +1.20 = 832.20' });

/* --- הקשר: מדרכה, כביש, עמוד תאורה --- */
const walk = box(35.5, 38.0, -1, 29, -4.0, -3.6, M.street);
add('context', walk, { t: 'מדרכה', d: 'רחוב נוף הרים' }); edges(walk, 'context');
const road = box(38.0, 45.0, -1, 29, -4.0, -3.72, M.asphalt);
add('context', road, { t: 'כביש', d: 'רחוב נוף הרים' });
const pole = box(36.7, 36.85, 14.9, 15.05, -3.6, 1.2, M.door);
add('context', pole, { t: 'עמוד תאורה', d: 'מסומן בתוכנית' });

/* --- נטיעות --- */
function tree(t) {
  const [X, Z] = W(t.x, t.y);
  const baseY = t.real ? -3.6 : -0.08;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, t.h * 0.45, 8), M.trunk);
  trunk.position.set(X, baseY + t.h * 0.225, Z);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(t.r, 1), M.tree);
  crown.position.set(X, baseY + t.h - t.r * 0.8, Z); crown.scale.y = 0.9;
  const info = t.real ? { t: 'עץ רחוב', d: 'מסומן בתוכנית' } : { t: 'עץ בגינה', d: 'איור להמחשה, לא מתוך ההיתר' };
  add(t.real ? 'context' : 'plants', trunk, info); add(t.real ? 'context' : 'plants', crown, info);
}
TREES.forEach(tree);
SHRUBS.forEach(([x, y]) => {
  const [X, Z] = W(x, y);
  const onRoof = x > 30;
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), M.tree);
  m.position.set(X, (onRoof ? -0.06 : -0.08) + 0.3, Z); m.scale.y = 0.75;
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
const northObj = new CSS2DObject(north); northObj.position.set(...[W(6, 27.5)[0], -3.9, W(6, 27.5)[1]]);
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
  levelCaps.forEach(({ mesh, id }) => { mesh.material[0] = showPlans && planMats[id] ? planMats[id] : capPlain; });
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
  document.getElementById('scaleNote').innerHTML =
    `מודל שלם: <b>${(s.x * k).toFixed(0)} × ${(s.z * k).toFixed(0)} × ${(s.y * k).toFixed(0)} מ"מ</b>. קיר של 25 ס"מ יודפס ב-${(0.25 * k).toFixed(1)} מ"מ.`;
}

function collectMeshes(groupIds) {
  const out = [];
  groupIds.forEach((id) => {
    groups[id].updateMatrixWorld(true);
    groups[id].traverse((o) => {
      if (!o.isMesh || !o.visible || !visibleChain(o)) return;
      if (o.material === M.rail || o.material?.[0] === M.rail) return; // מעקה זכוכית דק מדי להדפסה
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
window.__model = { groups, setView, exportSTL, meshesToSTL, collectMeshes, animateExplode, setPlans, state, refreshVisibility };
