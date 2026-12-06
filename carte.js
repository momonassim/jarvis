/* =========================================================
   Jarvis — ESSAI « carte réelle » (page à part, l'app n'est pas touchée).
   Le vrai quartier autour de chez lui (bâtiments et routes de l'IGN, avec leurs vraies
   hauteurs), dans le style maquette de sa ville, avec les vrais bus TCL en direct.
   ========================================================= */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { creerTuiles } from "./tuiles.js?v=1";


const ICON={
 home:'<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
 garage:'<path d="M3.5 15.5v-3l2.2-4.2h12.6l2.2 4.2v3z"/><path d="M3.5 12.5h17"/><circle cx="7.5" cy="16.5" r="1.6"/><circle cx="16.5" cy="16.5" r="1.6"/>',
 usine:'<path d="M3 20V11l5 3v-3l5 3v-3l5 3V4h3v16z"/><path d="M3 20h18"/>',
 impots:'<path d="M3.5 9L12 4.5 20.5 9z"/><path d="M6 9.5v7M10 9.5v7M14 9.5v7M18 9.5v7"/><path d="M4.5 17h15M3.5 20h17"/>',
 clinique:'<path d="M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5z"/>',
 mairie:'<rect x="3" y="6" width="18" height="12" rx="1.5"/><circle cx="8.5" cy="11" r="1.8"/><path d="M5.8 15.3c.8-1.4 4.6-1.4 5.4 0"/><path d="M14 10h4.5M14 13h3"/>',
 banque:'<circle cx="12" cy="12" r="8"/><path d="M15 9.4a3.6 3.6 0 1 0 0 5.2"/><path d="M8 11h5M8 13h5"/>',
 medecin:'<path d="M4 11h10.5a5.5 5.5 0 0 1-5.5 5.5H8.5A4.5 4.5 0 0 1 4 12z"/><path d="M14.5 11V5.5A5.5 5.5 0 0 1 20 11z"/><circle cx="7.5" cy="19.5" r="1.3"/><circle cx="14" cy="19.5" r="1.3"/>',
 orange:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
 energie:'<path d="M13 3L5.5 13.5h5.5L10 21l8-11h-5.5z"/>',
};
const svg=id=>`<svg viewBox="0 0 24 24">${ICON[id]}</svg>`;

export async function creerCarte(canvas, HK = null, OPT = {}) {
// un élément de la page d'essai absent dans l'app : on renvoie une boîte vide (cachée), jamais d'erreur
const $ = id => document.getElementById(id) || Object.assign(document.createElement("div"), { hidden: true });
const APP = !!HK;   // dans l'app Jarvis : ses fiches et ses boutons ; sur la page d'essai : les siens
const TEST = OPT.test || window.__JARVIS_TEST || null;
const LIEU = /[?&]lieu=usine/.test(location.search) ? "usine" : "maison";   // chez toi, ou ton travail (même carte, autre quartier)          // seulement pour les essais hors ligne

/* ---------- accès aux données (même connexion que l'app Jarvis) ---------- */
let fn = OPT.fn || null, PERSO = OPT.perso || null, modele = OPT.modele || null;
if (fn) { /* fourni par l'app (déjà connectée) */ }
else if (TEST) { fn = async (nom, body) => TEST[nom](body); PERSO = TEST.perso || {}; modele = TEST.modele || null; }
else {
  const { createClient } = await import("@supabase/supabase-js");
  const sb = createClient("https://uaprtibscyepsabyqcyl.supabase.co", "sb_publishable_qjJRK71zrG1ETae5SBY4Dg_ofD8oeYl", { auth: { persistSession: true, autoRefreshToken: true } });
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { $("msg").textContent = "Ouvre d'abord Jarvis et connecte-toi, puis reviens ici."; throw new Error("pas connecté"); }
  fn = async (nom, body) => { const { data, error } = await sb.functions.invoke(nom, { body }); if (error) throw error; return data; };
  PERSO = (await sb.rpc("jarvis_perso")).data || {};
  modele = async (nom) => { const { data } = await sb.storage.from("modeles").createSignedUrl(nom, 3600); return data && data.signedUrl; };
}
// tes infos perso (adresses, arrêt de bus…) : gardées dans ton coffre Supabase, jamais dans ce code public
PERSO = PERSO || {}; const ARRET = PERSO.arret || "";

/* ---------- la scène : même ambiance que la ville (crème, blanc, ombres douces) ---------- */
const FOND = 0xebe6dc;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: !!TEST });
renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia("(pointer:coarse)").matches ? 1.5 : 1.75));   // plus léger : la carte reste fluide
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(FOND);
scene.fog = new THREE.Fog(FOND, 650, 1500);
const camera = new THREE.PerspectiveCamera(38, 1, 2, 5000);
camera.position.set(-260, 330, 380);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0, 0);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.maxPolarAngle = 1.45; controls.minDistance = 8; controls.maxDistance = 1300; controls.zoomToCursor = true;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.screenSpacePanning = false;

scene.add(new THREE.HemisphereLight(0xfffbf2, 0xcfc6b6, 1.15));
const soleil = new THREE.DirectionalLight(0xfff1dc, 2.1);
soleil.position.set(-300, 420, 220); soleil.castShadow = true;
soleil.shadow.mapSize.set(matchMedia("(pointer:coarse)").matches ? 1024 : 2048, matchMedia("(pointer:coarse)").matches ? 1024 : 2048);
Object.assign(soleil.shadow.camera, { left: -720, right: 720, top: 720, bottom: -720, near: 50, far: 1600 });
soleil.shadow.bias = -0.0004; soleil.shadow.normalBias = 0.6;
scene.add(soleil);

const sol = new THREE.Mesh(new THREE.CircleGeometry(2400, 64), new THREE.MeshStandardMaterial({ color: 0xebe7e0, roughness: 1 }));
sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; scene.add(sol);   // même teinte et même grain que le sol détaillé : pas de cercle visible

// x = est, z = -nord (les données arrivent en mètres autour de la maison)
const V = (x, y) => new THREE.Vector2(x, y);   // après la rotation du sol, (x, y) tombe en (x, 0, -y), comme les routes
const pts = flat => { const a = []; for (let i = 0; i < flat.length; i += 2) a.push([flat[i], flat[i + 1]]); return a; };

/* ---------- construction du quartier ---------- */
function dansPoly(x, y, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }

function ruban(ligne, largeur, hauteur) {
  // un ruban plat le long d'une ligne + un disque à chaque coude (pas de trou entre les morceaux)
  const g = [];
  for (let i = 0; i < ligne.length - 1; i++) {
    const [x1, y1] = ligne[i], [x2, y2] = ligne[i + 1], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy); if (L < 0.2) continue;
    const s = new THREE.PlaneGeometry(L, largeur); s.rotateX(-Math.PI / 2); s.rotateY(Math.atan2(dy, dx));   // dans le bon sens : (x, y) → (x, 0, -y)
    s.translate((x1 + x2) / 2, hauteur, -(y1 + y2) / 2); g.push(s);
  }
  for (const [x, y] of ligne) { const d = new THREE.CircleGeometry(largeur / 2, 12); d.rotateX(-Math.PI / 2); d.translate(x, hauteur, -y); g.push(d); }
  return g;
}

let maisonPoly = null, maisonH = 15, maisonCentre = null;
/* index des rues (pour recaler lignes, arrêts et bus pile sur la chaussée) */
const RUES = new Map(); const CR = 25;
function indexerRues(routes) {
  for (const r of routes) { const l = pts(r.p); for (let i = 0; i < l.length - 1; i++) { const sg = [l[i][0], l[i][1], l[i + 1][0], l[i + 1][1], r.w, r];
    for (let gx = Math.floor((Math.min(sg[0], sg[2]) - 5) / CR); gx <= Math.floor((Math.max(sg[0], sg[2]) + 5) / CR); gx++) for (let gy = Math.floor((Math.min(sg[1], sg[3]) - 5) / CR); gy <= Math.floor((Math.max(sg[1], sg[3]) + 5) / CR); gy++) { const k = gx + "|" + gy; (RUES.get(k) || RUES.set(k, []).get(k)).push(sg); } } }
}
// le point de chaussée le plus proche (à moins de « max » mètres), avec la direction de la rue
function surLaRue(x, y, max = 20) {
  let best = null, bd = max;
  for (let gx = Math.floor((x - max) / CR); gx <= Math.floor((x + max) / CR); gx++) for (let gy = Math.floor((y - max) / CR); gy <= Math.floor((y + max) / CR); gy++)
    for (const [x1, y1, x2, y2, w] of RUES.get(gx + "|" + gy) || []) {
      const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy; let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
      const px = x1 + t * dx, py = y1 + t * dy, d = Math.hypot(x - px, y - py);
      if (d < bd) { bd = d; best = { x: px, y: py, d, w, ang: Math.atan2(dy, dx) }; }
    }
  return best;
}
// ce point est-il sur la chaussée d'une AUTRE rue que « sauf » ? (pour ne pas tracer bordures et marquages à travers un carrefour)
function surAutreRue(x, y, sauf, marge = 0.2) {
  const gx = Math.floor(x / CR), gy = Math.floor(y / CR);
  for (const [x1, y1, x2, y2, w, r] of RUES.get(gx + "|" + gy) || []) { if (r === sauf || w < 4) continue;
    const dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy; let t = L ? ((x - x1) * dx + (y - y1) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
    if (Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < w / 2 - marge) return true; }
  return false;
}
// un bâtiment : des murs jusqu'à la gouttière, puis le toit posé exactement sur les murs (jamais plus large)
function etoile(p, cx, cy) {   // tout le contour est « visible » depuis le centre : on peut monter un toit en pyramide sans sortir des murs
  if (!dansPoly(cx, cy, p)) return false;
  let sg = 0; for (let i = 0; i < p.length - 1; i++) { const c = (p[i][0] - cx) * (p[i + 1][1] - cy) - (p[i][1] - cy) * (p[i + 1][0] - cx); if (Math.abs(c) < 1e-6) continue; const s = Math.sign(c); if (!sg) sg = s; else if (s !== sg) return false; }
  return true;
}
function batiment(p, h, t) {
  const sh = new THREE.Shape(p.map(([x, y]) => V(x, y)));
  const murs = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false }); murs.rotateX(-Math.PI / 2);
  const ni = g => g.index ? g.toNonIndexed() : g;
  const parts = [ni(murs)];
  const [cx, cy] = p.slice(0, -1).reduce((a, [x, y]) => [a[0] + x / (p.length - 1), a[1] + y / (p.length - 1)], [0, 0]);
  if (t > h + 0.6 && etoile(p, cx, cy)) {
    const k = 0.25, v = [];  // pans du toit : du haut du mur vers un petit plateau au-dessus du centre
    const q = p.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
    for (let i = 0; i < p.length - 1; i++) {
      const A = [p[i][0], h, -p[i][1]], B = [p[i + 1][0], h, -p[i + 1][1]], C = [q[i + 1][0], t, -q[i + 1][1]], D = [q[i][0], t, -q[i][1]];
      v.push(...A, ...B, ...C, ...A, ...C, ...D);
    }
    for (let i = 0; i < q.length - 1; i++) v.push(cx, t, -cy, q[i][0], t, -q[i][1], q[i + 1][0], t, -q[i + 1][1]);
    const r = new THREE.BufferGeometry(); r.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    // les faces regardent vers l'extérieur / le haut, quel que soit le sens du contour
    const pos = r.attributes.position.array;
    for (let i = 0; i < pos.length; i += 9) { const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], bx = pos[i + 3] - ax, by = pos[i + 4] - ay, bz = pos[i + 5] - az, cx2 = pos[i + 6] - ax, cy2 = pos[i + 7] - ay, cz = pos[i + 8] - az;
      const ny = bz * cx2 - bx * cz; if (ny < 0) for (let j = 0; j < 3; j++) { const tmp = pos[i + 3 + j]; pos[i + 3 + j] = pos[i + 6 + j]; pos[i + 6 + j] = tmp; } }
    r.computeVertexNormals(); r.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
    parts.push(r);
  } else if (t > h + 0.6) {
    // forme trop tordue pour une pyramide propre : toit plat à mi-hauteur du faîtage
    const m2 = new THREE.ExtrudeGeometry(sh, { depth: h + (t - h) * 0.5, bevelEnabled: false }); m2.rotateX(-Math.PI / 2); parts[0] = ni(m2);
  }
  return parts.length > 1 ? mergeGeometries(parts) : parts[0];
}

/* ---------- toit mesuré au laser (LiDAR HD), rangé en grands plateaux nets ----------
   Les mesures (une par m²) sont regroupées en zones de même hauteur (écart < 0,5 m entre voisins) :
   toit principal, attique, aile basse, cage d'ascenseur… Chaque zone devient un plateau plat à sa hauteur mesurée,
   avec une marche verticale entre deux plateaux. Résultat : la vraie silhouette, sans l'aspect « pâte fondue ». */
function batimentLidar(p, L) {
  const W = L.w, H = L.h, z = L.z, reg = new Int32Array(W * H).fill(-1), hauts = [];
  for (let k0 = 0; k0 < W * H; k0++) { if (reg[k0] >= 0) continue; const id = hauts.length, pile = [k0], vals = []; reg[k0] = id;
    while (pile.length) { const k = pile.pop(), u = k % W, v = (k / W) | 0; vals.push(z[k]);
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = u + du, b = v + dv; if (a < 0 || b < 0 || a >= W || b >= H) continue; const q = b * W + a; if (reg[q] >= 0 || Math.abs(z[q] - z[k]) > 5) continue; reg[q] = id; pile.push(q); } }
    vals.sort((x, y) => x - y); hauts.push({ h: vals[vals.length >> 1] / 10, n: vals.length }); }
  // les toutes petites zones (bruit, antenne) rejoignent leur voisine la plus proche en hauteur
  for (let pass = 0; pass < 3; pass++) for (let k = 0; k < W * H; k++) { const r = reg[k]; if (hauts[r].n >= 6) continue; const u = k % W, v = (k / W) | 0; let best = -1, bd = 1e9;
    for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = u + du, b = v + dv; if (a < 0 || b < 0 || a >= W || b >= H) continue; const r2 = reg[b * W + a]; if (r2 === r || hauts[r2].n < 6) continue; const d = Math.abs(hauts[r2].h - hauts[r].h); if (d < bd) { bd = d; best = r2; } }
    if (best >= 0) { reg[k] = best; hauts[best].n++; hauts[r].n--; } }
  const hCell = (a, b) => hauts[reg[Math.max(0, Math.min(H - 1, b)) * W + Math.max(0, Math.min(W - 1, a))]].h;
  const hAt = (x, y) => hCell(Math.floor(x - L.x0), Math.floor(y - L.y0));
  const poly = p.slice(0, -1), v = [];
  const clip = (pts, dedans, coupe) => { const o = []; for (let k = 0; k < pts.length; k++) { const A = pts[k], B = pts[(k + 1) % pts.length], ia = dedans(A), ib = dedans(B); if (ia) o.push(A); if (ia !== ib) o.push(coupe(A, B)); } return o; };
  const surX = (X) => (A, B) => [X, A[1] + (B[1] - A[1]) * (X - A[0]) / (B[0] - A[0])];
  const surY = (Y) => (A, B) => [A[0] + (B[0] - A[0]) * (Y - A[1]) / (B[1] - A[1]), Y];
  // un pan vertical de P à Q, tourné vers le point (vx, vy) : les faces regardent toujours vers l'extérieur (ombres propres)
  const quad = (P, Q, h1, h2, vx, vy) => {
    if (vx !== undefined) { const ex = Q[0] - P[0], ey = Q[1] - P[1], mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2; if (ey * (vx - mx) - ex * (vy - my) < 0) { const t = P; P = Q; Q = t; } }
    v.push(P[0], h1, -P[1], Q[0], h1, -Q[1], Q[0], h2, -Q[1], P[0], h1, -P[1], Q[0], h2, -Q[1], P[0], h2, -P[1]); };
  // dessus : chaque case d'1 m découpée par le contour, posée à la hauteur de sa zone
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) {
    const x0 = L.x0 + a, x1 = x0 + 1, y0 = L.y0 + b, y1 = y0 + 1;
    let q = clip(poly, P => P[0] >= x0, surX(x0)); if (q.length < 3) continue;
    q = clip(q, P => P[0] <= x1, surX(x1)); if (q.length < 3) continue;
    q = clip(q, P => P[1] >= y0, surY(y0)); if (q.length < 3) continue;
    q = clip(q, P => P[1] <= y1, surY(y1)); if (q.length < 3) continue;
    const h = hCell(a, b);
    for (const t of THREE.ShapeUtils.triangulateShape(q.map(([x, y]) => new THREE.Vector2(x, y)), [])) {
      const P3 = t.map(k => [q[k][0], h, -q[k][1]]); const ny = (P3[1][2] - P3[0][2]) * (P3[2][0] - P3[0][0]) - (P3[1][0] - P3[0][0]) * (P3[2][2] - P3[0][2]);
      if (ny < 0) P3.reverse(); for (const w of P3) v.push(...w); }
  }
  // marches entre deux plateaux, seulement à l'intérieur du contour
  const morceauxDedans = (A, B) => {   // le segment AB découpé par le contour : on garde les bouts à l'intérieur
    const ts = [0, 1];
    for (let k = 0; k < poly.length; k++) { const C = poly[k], D = poly[(k + 1) % poly.length], r = [B[0] - A[0], B[1] - A[1]], s2 = [D[0] - C[0], D[1] - C[1]], den = r[0] * s2[1] - r[1] * s2[0]; if (Math.abs(den) < 1e-9) continue;
      const t = ((C[0] - A[0]) * s2[1] - (C[1] - A[1]) * s2[0]) / den, u = ((C[0] - A[0]) * r[1] - (C[1] - A[1]) * r[0]) / den; if (t > 0 && t < 1 && u >= 0 && u <= 1) ts.push(t); }
    ts.sort((x, y) => x - y); const o = [];
    for (let m = 0; m + 1 < ts.length; m++) { const tm = (ts[m] + ts[m + 1]) / 2; if (dansPoly(A[0] + (B[0] - A[0]) * tm, A[1] + (B[1] - A[1]) * tm, p)) o.push([[A[0] + (B[0] - A[0]) * ts[m], A[1] + (B[1] - A[1]) * ts[m]], [A[0] + (B[0] - A[0]) * ts[m + 1], A[1] + (B[1] - A[1]) * ts[m + 1]]]); }
    return o;
  };
  for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { const h = hCell(a, b);
    if (a + 1 < W) { const h2 = hCell(a + 1, b); if (Math.abs(h2 - h) > 0.05) for (const [P, Q] of morceauxDedans([L.x0 + a + 1, L.y0 + b], [L.x0 + a + 1, L.y0 + b + 1])) quad(P, Q, Math.min(h, h2), Math.max(h, h2), L.x0 + a + (h < h2 ? 0.5 : 1.5), P[1]); }
    if (b + 1 < H) { const h2 = hCell(a, b + 1); if (Math.abs(h2 - h) > 0.05) for (const [P, Q] of morceauxDedans([L.x0 + a, L.y0 + b + 1], [L.x0 + a + 1, L.y0 + b + 1])) quad(P, Q, Math.min(h, h2), Math.max(h, h2), P[0], L.y0 + b + (h < h2 ? 0.5 : 1.5)); } }
  // murs : découpés aux lignes de la grille, chaque morceau monte jusqu'au plateau qui le touche
  for (let k = 0; k < poly.length; k++) {
    const A = poly[k], B = poly[(k + 1) % poly.length], ts = [0, 1];
    for (let X = Math.ceil(Math.min(A[0], B[0])); X <= Math.floor(Math.max(A[0], B[0])); X++) if (B[0] !== A[0]) ts.push((X - A[0]) / (B[0] - A[0]));
    for (let Y = Math.ceil(Math.min(A[1], B[1])); Y <= Math.floor(Math.max(A[1], B[1])); Y++) if (B[1] !== A[1]) ts.push((Y - A[1]) / (B[1] - A[1]));
    ts.sort((x, y) => x - y);
    for (let m = 0; m + 1 < ts.length; m++) { if (ts[m + 1] - ts[m] < 1e-6) continue;
      const P = [A[0] + (B[0] - A[0]) * ts[m], A[1] + (B[1] - A[1]) * ts[m]], Q = [A[0] + (B[0] - A[0]) * ts[m + 1], A[1] + (B[1] - A[1]) * ts[m + 1]];
      // le plateau de la case juste à l'intérieur du mur
      const mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2, nx = -(Q[1] - P[1]), ny = Q[0] - P[0], ln = Math.hypot(nx, ny) || 1;
      let ix = mx + nx / ln * 0.3, iy = my + ny / ln * 0.3; if (!dansPoly(ix, iy, p)) { ix = mx - nx / ln * 0.3; iy = my - ny / ln * 0.3; }
      quad(P, Q, 0, hAt(ix, iy), 2 * mx - ix, 2 * my - iy); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(v.length / 3 * 2).fill(0), 2));
  g.userData.hAt = hAt;
  return g;
}
function aireDe(p) { let s = 0; for (let i = 0; i < p.length - 1; i++) s += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1]; return Math.abs(s / 2); }

/* ---------- sol détaillé (PCRS du Grand Lyon) : chaussée en bas, trottoirs surélevés, bordures ---------- */
const HSOL = [0.12, 0.12, 0.12, 0.12], CSOL = [0xebe7e0, 0xa4a4a2, 0xa4a4a2, 0xc9d6b8];
/* ---------- marquages au sol : lignes de milieu de rue et passages piétons ---------- */
let SOL = null;
function cellSol(x, y) { if (!SOL) return 9; const i = Math.floor((x + SOL.R0) / SOL.P), j = Math.floor((SOL.R0 - y) / SOL.P); return i < 0 || j < 0 || i >= SOL.N || j >= SOL.N ? 9 : SOL.cls[j * SOL.N + i]; }
function peindreMarquages() {
  if (!SOL) return; const { S, k, R0, gx } = SOL;
  gx.globalCompositeOperation = "source-over"; gx.drawImage(SOL.fondCv, 0, 0);
  const calque = document.createElement("canvas"); calque.width = calque.height = S; const c = calque.getContext("2d");
  const X = x => (x + R0) * k, Y = y => (R0 - y) * k;
  // bord de trottoir net : côté trottoir une bande couleur trottoir, côté route un caniveau clair (cache les petites vagues)
  const tc = new THREE.Color(), hex = h => { tc.setHex(h); return `rgb(${Math.round(tc.r * 255)},${Math.round(tc.g * 255)},${Math.round(tc.b * 255)})`; };   // même calcul de teinte que le fond
  gx.lineCap = "round"; gx.lineJoin = "round";
  for (const { pts: l, w } of ruesSansBordure()) {
    const ligne = (pl, larg, col) => { gx.strokeStyle = col; gx.lineWidth = larg * k; gx.beginPath(); pl.forEach(([x, y], i) => i ? gx.lineTo(X(x), Y(y)) : gx.moveTo(X(x), Y(y))); gx.stroke(); };
    ligne(l, w + 3.2, hex(CSOL[0])); ligne(l, w, hex(CSOL[1])); }
  for (const f of SOL.bordures) { const l = pts(f); if (l.length < 2) continue;
    // de quel côté est la route ? on regarde au milieu du trait
    const m = Math.floor((l.length - 1) / 2), [x1, y1] = l[m], [x2, y2] = l[m + 1], L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
    const sg = cellSol((x1 + x2) / 2 + nx * 1.2, (y1 + y2) / 2 + ny * 1.2) === 1 ? 1 : cellSol((x1 + x2) / 2 - nx * 1.2, (y1 + y2) / 2 - ny * 1.2) === 1 ? -1 : 0; if (!sg) continue;
    const decal = (d) => l.map(([x, y], i) => { const A = l[Math.max(0, i - 1)], B = l[Math.min(l.length - 1, i + 1)], dx = B[0] - A[0], dy = B[1] - A[1], LL = Math.hypot(dx, dy) || 1; return [x - dy / LL * d * sg, y + dx / LL * d * sg]; });
    const trait = (pl, w, col) => { gx.strokeStyle = col; gx.lineWidth = w * k; gx.beginPath(); pl.forEach(([x, y], i) => i ? gx.lineTo(X(x), Y(y)) : gx.moveTo(X(x), Y(y))); gx.stroke(); };
    trait(decal(-0.45), 0.8, hex(CSOL[0]));      // trottoir
    trait(decal(0.55), 0.9, hex(CSOL[1]));       // bitume jusqu'au caniveau
    trait(decal(0.22), 0.3, "#b9b7b1");          // caniveau
  }
  c.strokeStyle = c.fillStyle = "#ffffff"; c.lineCap = "butt";
  // ligne de milieu en tirets (3 m de trait, 3,5 m d'espace) sur les rues assez larges pour deux voies
  c.lineWidth = Math.max(1.5, 0.2 * k); c.setLineDash([3 * k, 3.5 * k]);
  for (const r of SOL.routes) { if (r.w < 6) continue; const l = pts(r.p); c.beginPath(); l.forEach(([x, y], i) => i ? c.lineTo(X(x), Y(y)) : c.moveTo(X(x), Y(y))); c.stroke(); }
  c.setLineDash([]);
  c.globalCompositeOperation = "destination-in"; c.imageSmoothingEnabled = false; c.drawImage(SOL.mcv, 0, 0, S, S);
  gx.drawImage(calque, 0, 0); SOL.tex.needsUpdate = true;
}

/* rues sans bordure dans le plan officiel : on leur donne des bords nets et des bordures « logiques » */
function ruesSansBordure() {
  if (SOL.synth) return SOL.synth;
  const G = new Map(), C = 4, cle = (x, y) => Math.floor(x / C) + "|" + Math.floor(y / C);
  for (const f of SOL.bordures) { const l = pts(f); for (let i = 0; i < l.length - 1; i++) { const L = Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]); for (let t = 0; t <= L; t += 1) { const x = l[i][0] + (l[i + 1][0] - l[i][0]) * (L ? t / L : 0), y = l[i][1] + (l[i + 1][1] - l[i][1]) * (L ? t / L : 0); (G.get(cle(x, y)) || G.set(cle(x, y), []).get(cle(x, y))).push([x, y]); } } }
  const bordProche = (x, y, d) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const [px, py] of G.get((Math.floor(x / C) + a) + "|" + (Math.floor(y / C) + b)) || []) if (Math.hypot(px - x, py - y) < d) return true; return false; };
  const out = [];
  for (const r of SOL.routes) { if (r.i <= 4 || r.w > 7) continue;   // grands axes : jamais traités comme « petite rue »
    const l = pts(r.p), w = r.w; let cur = [];
    const pousser = () => { if (cur.length > 1) out.push({ pts: cur, w }); cur = []; };
    for (let i = 0; i < l.length - 1; i++) { const [x1, y1] = l[i], [x2, y2] = l[i + 1], L = Math.hypot(x2 - x1, y2 - y1);
      for (let t = 0; t < L; t += 2) { const x = x1 + (x2 - x1) * t / L, y = y1 + (y2 - y1) * t / L;
        const ok = Math.hypot(x, y) < SOL.R0 - 3 && !bordProche(x, y, w / 2 + 4) && cellSol(x, y) !== 9;
        if (ok) cur.push([x, y]); else pousser(); } }
    pousser(); }
  return (SOL.synth = out);
}

let passages3D = null;
function poserPassages() {
  if (!SOL) return; if (passages3D) { scene.remove(passages3D); passages3D.geometry.dispose(); }
  // aux carrefours : un passage sur chaque branche, à 6 m du croisement, s'il n'y en a pas déjà un tout près (placé « à la logique »)
  const liste = [], noeuds = new Map();   // pas deux passages l'un sur l'autre (ex. de part et d'autre d'un îlot)
  for (const q of SOL.passages) if (!liste.some(([a, c]) => Math.hypot(a - q[0], c - q[1]) < 8)) liste.push(q);
  for (const r of SOL.routes) { const l = pts(r.p); for (const [x, y] of [l[0], l[l.length - 1]]) { const k = Math.round(x) + "|" + Math.round(y); const n = noeuds.get(k) || { x, y, b: [] }; n.b.push(l[0][0] === x && l[0][1] === y ? l[1] : l[l.length - 2]); noeuds.set(k, n); } }
  for (const n of noeuds.values()) { if (n.b.length < 3 || Math.hypot(n.x, n.y) > SOL.R0 - 10) continue;
    for (const [bx, by] of n.b) { const L = Math.hypot(bx - n.x, by - n.y) || 1, px = n.x + (bx - n.x) / L * 9, py = n.y + (by - n.y) / L * 9;
      if (cellSol(px, py) === 1 && !liste.some(([a, c]) => Math.hypot(a - px, c - py) < 12)) liste.push([px, py]); } }
  const bandes = [], poses = []; SOL.zebras = liste;
  for (const [px, py] of liste) {
    const r = surLaRue(px, py, 15); if (!r) continue;
    const ux = Math.cos(r.ang), uy = Math.sin(r.ang), nx = -uy, ny = ux;
    const bout = (sg) => { let t = 0, dernier = 0, trou = 0; while (t < 18) { t += 0.3; if (cellSol(px + sg * nx * t, py + sg * ny * t) === 1) { dernier = t; trou = 0; } else if ((trou += 0.3) > 6) break; } return dernier; };
    const lim = r.w / 2 + 1.5, a = Math.min(lim, bout(-1)), b = Math.min(lim, bout(1)); if (a + b < 5) continue;   // jamais plus large que la rue (pas à travers tout le carrefour)
    // ce passage ne doit pas croiser ni toucher un passage déjà posé
    const seg = []; for (let t = -a; t <= b; t += 0.5) seg.push([px + nx * t, py + ny * t]);
    if (poses.some(s2 => seg.some(([x1, y1]) => s2.some(([x2, y2]) => Math.hypot(x1 - x2, y1 - y2) < 1.1)))) continue;
    poses.push(seg);
    for (let t = -a + 0.45; t < b - 0.3; t += 1) { const cx = px + nx * t, cy = py + ny * t; if (cellSol(cx, cy) !== 1) continue;
      const g = new THREE.BoxGeometry(2.8, 0.025, 0.5); g.rotateY(r.ang); g.translate(cx, 0.135, -cy); bandes.push(g.toNonIndexed()); }
  }
  if (!bandes.length) return;
  passages3D = new THREE.Mesh(mergeGeometries(bandes), new THREE.MeshStandardMaterial({ color: 0xfafaf7, roughness: 0.7 })); passages3D.receiveShadow = true; scene.add(passages3D);
}
async function chercherPassages() {   // les vrais passages piétons (OpenStreetMap), chargés après coup pour ne pas ralentir l'ouverture
  try {
    const q = `[out:json][timeout:20];node["highway"="crossing"](around:${Math.round(SOL.R0 + 20)},${centre.lat},${centre.lon});out;`;
    const rep = await fetch("https://overpass-api.de/api/interpreter?data=" + encodeURIComponent(q), { signal: AbortSignal.timeout(20000) });
    const j = await rep.json(); SOL.passages = (j.elements || []).map(e => local(e.lat, e.lon, centre)); poserPassages();
  } catch (_) { /* pas grave : la carte reste sans passages piétons */ }
}
function construireSol(sol) {
  const N = sol.n, P = sol.pas, R0 = sol.r, cls = new Uint8Array(N * N);
  sol.lignes.split("|").forEach((l, j) => { let i = 0; for (const t of l.match(/[a-z]\d+/g) || []) { const c = t[0] === "z" ? 9 : t.charCodeAt(0) - 97, n = +t.slice(1); cls.fill(c, j * N + i, j * N + i + n); i += n; } });
  // nettoyage : les petites taches isolées (moins de 5 m²) prennent la couleur de ce qui les entoure
  { const vu = new Uint8Array(N * N), pile = [], comp = [];
    for (let k0 = 0; k0 < N * N; k0++) { if (vu[k0] || cls[k0] === 9) continue; const c0 = cls[k0] === 2 ? 1 : cls[k0]; comp.length = 0; pile.push(k0); vu[k0] = 1; const voisins = new Map();
      while (pile.length) { const k = pile.pop(); comp.push(k); const i = k % N, j = (k / N) | 0;
        for (const q of [i > 0 ? k - 1 : -1, i < N - 1 ? k + 1 : -1, j > 0 ? k - N : -1, j < N - 1 ? k + N : -1]) { if (q < 0) continue; const cq = cls[q] === 2 ? 1 : cls[q]; if (cq === c0) { if (!vu[q]) { vu[q] = 1; pile.push(q); } } else if (cq !== 9) voisins.set(cq, (voisins.get(cq) || 0) + 1); } }
      if (comp.length < 32 && voisins.size) { let best = -1, bn = -1; for (const [c, n] of voisins) if (n > bn) { bn = n; best = c; } for (const k of comp) cls[k] = best; } } }
  // le sol est peint comme une image (un point = 40 cm) puis lissé : les limites restent nettes mais sans « escalier »
  const cv = document.createElement("canvas"); cv.width = N; cv.height = N; const cx = cv.getContext("2d"), img = cx.createImageData(N, N), c3 = new THREE.Color();
  const teintes = CSOL.map(h => { c3.setHex(h); return [Math.round(c3.r * 255), Math.round(c3.g * 255), Math.round(c3.b * 255)]; });
  for (let k = 0; k < N * N; k++) { const c = cls[k], t = teintes[c === 9 ? 0 : c]; img.data[k * 4] = t[0]; img.data[k * 4 + 1] = t[1]; img.data[k * 4 + 2] = t[2]; img.data[k * 4 + 3] = c === 9 ? 0 : 255; }
  cx.putImageData(img, 0, 0);
  // agrandie et adoucie : les bords en biais deviennent des lignes douces
  const grand = document.createElement("canvas"); grand.width = grand.height = Math.min(3072, N * 3); const gx = grand.getContext("2d");   // taille limitée pour les iPhone
  gx.imageSmoothingEnabled = true; gx.imageSmoothingQuality = "high"; gx.filter = `blur(${(grand.width / N * 0.55).toFixed(1)}px)`; gx.drawImage(cv, 0, 0, grand.width, grand.height);
  // grain du bitume (chaussée plus marquée, trottoir très fin) — toujours le même dessin d'une ouverture à l'autre
  const S = grand.width, k = S / (2 * R0), fond = gx.getImageData(0, 0, S, S), d = fond.data; let graine = 12345;
  const alea = () => { graine = (graine * 1103515245 + 12345) & 0x7fffffff; return graine / 0x7fffffff; };
  for (let py = 0; py < S; py++) { const j = Math.min(N - 1, (py / S * N) | 0);
    for (let px = 0; px < S; px++) { const c = cls[j * N + Math.min(N - 1, (px / S * N) | 0)], o = (py * S + px) * 4; if (c === 9) continue;
      const amp = c === 1 || c === 2 ? 14 : 6, n = (alea() - 0.5) * amp + (alea() < 0.01 ? -10 : 0); d[o] += n; d[o + 1] += n; d[o + 2] += n; } }
  gx.filter = "none"; gx.putImageData(fond, 0, 0);
  const fondCv = document.createElement("canvas"); fondCv.width = fondCv.height = S; fondCv.getContext("2d").drawImage(grand, 0, 0);
  // masque « chaussée » : les marquages ne débordent jamais sur le trottoir
  const mcv = document.createElement("canvas"); mcv.width = mcv.height = N; const mctx = mcv.getContext("2d"), mimg = mctx.createImageData(N, N);
  for (let q = 0; q < N * N; q++) mimg.data[q * 4 + 3] = cls[q] === 1 ? 255 : 0; mctx.putImageData(mimg, 0, 0);
  const tex = new THREE.CanvasTexture(grand);
  SOL = { cls, N, P, R0, S, k, grand, gx, fondCv, mcv, tex, routes: [], passages: [], bordures: sol.bordures || [] };
  tex.colorSpace = THREE.SRGBColorSpace; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const g = new THREE.CircleGeometry(R0 - 0.5, 128); g.rotateX(-Math.PI / 2); g.translate(0, HSOL[0], 0);
  const uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) + R0) / (2 * R0), 1 - (R0 + ps.getZ(i)) / (2 * R0) );
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 1, transparent: true })); m.receiveShadow = true; scene.add(m);
  // les bordures de trottoir, tracées au centimètre (PCRS) : un petit muret de 20 cm de large, 15 cm au-dessus de la chaussée
  const bg = [];
  for (const f of sol.bordures || []) { const l = pts(f); for (let i = 0; i < l.length - 1; i++) { const [x1, y1] = l[i], [x2, y2] = l[i + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.05) continue;
    const b = new THREE.BoxGeometry(L + 0.2, 0.15, 0.2); b.rotateY(Math.atan2(y2 - y1, x2 - x1)); b.translate((x1 + x2) / 2, 0.195, -(y1 + y2) / 2); bg.push(b.toNonIndexed()); } }
  if (bg.length) { const mb = new THREE.Mesh(mergeGeometries(bg), new THREE.MeshStandardMaterial({ color: 0xe4ded3, roughness: 0.9 })); mb.castShadow = true; mb.receiveShadow = true; scene.add(mb); }
  return R0;
}

/* ---------- le plan « logique » des rues (remplace le plan officiel au centimètre) ----------
   Chaque rue a sa chaussée (largeur de la rue), un trottoir de chaque côté et ses bordures : d'un trottoir à l'autre,
   sans morceaux de route ni bouts de trottoir au milieu. Ce plan sert à tout ce qui se pose au sol
   (voitures garées, rampe du garage, jardin, passages piétons). Le dessin, lui, est fait par dessinerRues. */
function construireSolSimple(R0, routes) {
  const P = 0.5, N = Math.ceil(2 * R0 / P), cls = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = -R0 + (i + 0.5) * P, y = R0 - (j + 0.5) * P; if (x * x + y * y > R0 * R0) cls[j * N + i] = 9; }
  const larges = routes.filter(r => r.w >= 4);
  for (const r of larges) { const l = pts(r.p), hw = r.w / 2;
    for (let k = 0; k < l.length - 1; k++) { const [x1, y1] = l[k], [x2, y2] = l[k + 1], dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x2) - hw + R0) / P)), i1 = Math.min(N - 1, Math.ceil((Math.max(x1, x2) + hw + R0) / P));
      const j0 = Math.max(0, Math.floor((R0 - Math.max(y1, y2) - hw) / P)), j1 = Math.min(N - 1, Math.ceil((R0 - Math.min(y1, y2) + hw) / P));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * N + i; if (cls[q] === 9) continue;
        const x = -R0 + (i + 0.5) * P, y = R0 - (j + 0.5) * P; let t = L2 ? ((x - x1) * dx + (y - y1) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
        if (Math.hypot(x - x1 - t * dx, y - y1 - t * dy) <= hw) cls[q] = 1; } } }
  SOL = { cls, N, P, R0, routes: [], passages: [], zebras: [], bordures: [], synth: [] };
  // les bordures : le bord de chaque chaussée, sauf là où une autre rue arrive (le carrefour reste ouvert)
  for (const r of larges) { const l = pts(r.p), hw = r.w / 2;
    for (const sg of [-1, 1]) { let cur = [];
      const pousser = () => { if (cur.length >= 4) SOL.bordures.push(cur); cur = []; };
      for (let k = 0; k < l.length - 1; k++) { const [x1, y1] = l[k], [x2, y2] = l[k + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.2) continue;
        const nx = -(y2 - y1) / L * sg, ny = (x2 - x1) / L * sg;
        for (let t = 0; t <= L; t += 1) { const x = x1 + (x2 - x1) * t / L + nx * hw, y = y1 + (y2 - y1) * t / L + ny * hw;
          if (Math.hypot(x, y) < R0 - 2 && cellSol(x + nx * 0.4, y + ny * 0.4) === 0) cur.push(x, y); else pousser(); } }
      pousser(); } }
  return R0;
}

/* ---------- deuxième couche : l'habillage (placé « à la logique », pour un rendu vivant) ---------- */
function habiller(sol) {
  if (!SOL) return;
  // les rues sans bordure officielle : la chaussée devient nette (pour les passages piétons) et reçoit deux bordures
  const synth = ruesSansBordure(), kb = [];
  for (const { pts: l, w } of synth) {
    for (const [x, y] of l) for (let dx = -w / 2; dx <= w / 2; dx += SOL.P) for (let dy = -w / 2; dy <= w / 2; dy += SOL.P) { if (dx * dx + dy * dy > w * w / 4) continue; const i = Math.floor((x + dx + SOL.R0) / SOL.P), j = Math.floor((SOL.R0 - y - dy) / SOL.P); if (i >= 0 && j >= 0 && i < SOL.N && j < SOL.N && SOL.cls[j * SOL.N + i] !== 9) SOL.cls[j * SOL.N + i] = 1; }
    for (const sg of [-1, 1]) for (let i = 0; i < l.length - 1; i++) { const [x1, y1] = l[i], [x2, y2] = l[i + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.1) continue; const nx = -(y2 - y1) / L * sg * (w / 2 + 0.1), ny = (x2 - x1) / L * sg * (w / 2 + 0.1);
      const b = new THREE.BoxGeometry(L + 0.25, 0.15, 0.2); b.rotateY(Math.atan2(y2 - y1, x2 - x1)); b.translate((x1 + x2) / 2 + nx, 0.195, -((y1 + y2) / 2 + ny)); kb.push(b.toNonIndexed()); } }
  if (kb.length) { const mb = new THREE.Mesh(mergeGeometries(kb), new THREE.MeshStandardMaterial({ color: 0xe4ded3, roughness: 0.9 })); mb.castShadow = mb.receiveShadow = true; scene.add(mb); }
  let graine = 777; const alea = () => { graine = (graine * 1103515245 + 12345) & 0x7fffffff; return graine / 0x7fffffff; };
  const lamp = [], autos = [];
  const passageProche = (x, y, d) => SOL.passages.some(([a, b]) => Math.hypot(a - x, b - y) < d);
  // (les lampadaires sont posés par habillerRues, partout de la même façon)
  // voitures garées : le long des bordures des rues calmes (pas sur la grande rue ni près des passages piétons)
  for (const f of SOL.bordures) {
    const l = pts(f);
    for (let i = 0; i < l.length - 1; i++) {
      const [x1, y1] = l[i], [x2, y2] = l[i + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 5) continue;
      const ux = (x2 - x1) / L, uy = (y2 - y1) / L;
      for (let t = 3; t < L - 3; t += 5.6) {
        if (alea() < 0.45) continue;
        const x = x1 + ux * t, y = y1 + uy * t;
        const g = cellSol(x - uy * 1.2, y + ux * 1.2) === 1, d = cellSol(x + uy * 1.2, y - ux * 1.2) === 1; if (g === d) continue;
        const s2 = g ? 1 : -1, cx = x - uy * 1.15 * s2, cy = y + ux * 1.15 * s2;
        const r = surLaRue(cx, cy, 12); if (r && r.w >= 9) continue;                     // grands axes : pas de stationnement
        if (passageProche(cx, cy, 8)) continue;
        let libre = true; for (const [a, b] of [[2.2, 0.9], [-2.2, 0.9], [2.2, -0.9], [-2.2, -0.9]]) if (cellSol(cx + ux * a - uy * b, cy + uy * a + ux * b) !== 1) libre = false;
        if (!libre || autos.some(([a, b]) => Math.hypot(a - cx, b - cy) < 5)) continue;
        autos.push([cx, cy, Math.atan2(uy, ux)]);
      }
    }
  }
  // petites rues (sans bordure officielle) : des voitures garées d'un côté, et quelques lampadaires
  for (const { pts: l, w } of ruesSansBordure()) {
    if (w < 5) continue;
    for (let i = 0; i < l.length - 1; i++) { const [x1, y1] = l[i], [x2, y2] = l[i + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.5) continue;
      const ux = (x2 - x1) / L, uy = (y2 - y1) / L, cx = (x1 + x2) / 2 - uy * (w / 2 - 1.0), cy = (y1 + y2) / 2 + ux * (w / 2 - 1.0);
      if (alea() < 0.55 && !passageProche(cx, cy, 8) && !autos.some(([a, b]) => Math.hypot(a - cx, b - cy) < 5.2)) autos.push([cx, cy, Math.atan2(uy, ux)]);
      const lx = (x1 + x2) / 2 + uy * (w / 2 + 0.6), ly = (y1 + y2) / 2 - ux * (w / 2 + 0.6);
      if (!lamp.some(([a, b]) => Math.hypot(a - lx, b - ly) < 22)) lamp.push([lx, ly, Math.atan2(ux, -uy)]); }
  }
  const o = new THREE.Object3D();
  // un banc à côté de chaque abribus
  { const bancs = [];
    for (const ab of ABRIS) { const b1 = new THREE.BoxGeometry(1.8, 0.08, 0.45); b1.translate(0, 0.45, 0.1); const b2 = new THREE.BoxGeometry(1.8, 0.45, 0.06); b2.translate(0, 0.7, 0.33);
      for (const b of [b1, b2]) { b.rotateY(ab.ang); b.translate(ab.x + Math.cos(ab.ang) * 3.6, 0.12, -(ab.y + Math.sin(ab.ang) * 3.6)); bancs.push(b.toNonIndexed()); } }
    if (bancs.length) { const m = new THREE.Mesh(mergeGeometries(bancs), new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.8 })); m.castShadow = true; scene.add(m); } }
  if (autos.length) {
    const teintes = [0xf4f2ee, 0x2e3237, 0x9aa1a8, 0x6f7b86, 0xb8442f, 0x2f4d6e, 0xd9d4c7, 0x55606a];
    const caisse = new THREE.BoxGeometry(4.2, 0.75, 1.75); caisse.translate(0, 0.62, 0);
    const toit = new THREE.BoxGeometry(2.2, 0.55, 1.5); toit.translate(-0.2, 1.25, 0);
    const vitres = new THREE.BoxGeometry(2.25, 0.4, 1.53); vitres.translate(-0.2, 1.2, 0);
    const ic = new THREE.InstancedMesh(caisse, new THREE.MeshStandardMaterial({ roughness: 0.45 }), autos.length);
    const ir = new THREE.InstancedMesh(toit, new THREE.MeshStandardMaterial({ roughness: 0.45 }), autos.length);
    const iv = new THREE.InstancedMesh(vitres, new THREE.MeshStandardMaterial({ color: 0x2b333b, roughness: 0.2 }), autos.length);
    const col = new THREE.Color();
    autos.forEach(([x, y, a], i) => { o.position.set(x, 0.12, -y); o.rotation.set(0, a, 0); o.updateMatrix(); ic.setMatrixAt(i, o.matrix); ir.setMatrixAt(i, o.matrix); iv.setMatrixAt(i, o.matrix);
      col.setHex(teintes[Math.floor(alea() * teintes.length)]); ic.setColorAt(i, col); ir.setColorAt(i, col); });
    ic.castShadow = ir.castShadow = true; ic.receiveShadow = true; scene.add(ic, ir, iv);
  }
}


/* ---------- ton immeuble en détail (d'après tes photos : approximatif, mais ressemblant) ----------
   façades gris très clair, fenêtres à volets roulants, balcons à garde-corps en verre, panneaux blancs ajourés,
   garde-corps vitré en toiture, porte de garage et boîtes aux lettres au rez-de-chaussée,
   jardin avec haie, muret en béton surmonté d'un grillage vert. */
function motifAjoure() {   // panneau blanc découpé (motif « branches ») : dessiné une fois, utilisé partout
  const c = document.createElement("canvas"); c.width = 128; c.height = 512; const x = c.getContext("2d");
  x.fillStyle = "#f4f3ef"; x.fillRect(0, 0, 128, 512); x.globalCompositeOperation = "destination-out"; x.strokeStyle = "#000"; x.lineCap = "round";
  let g = 99; const a = () => { g = (g * 16807) % 2147483647; return g / 2147483647; };
  for (let i = 0; i < 70; i++) { const px = 14 + a() * 100, py = 14 + a() * 484, ang = a() * Math.PI; x.lineWidth = 5 + a() * 7; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(ang) * (18 + a() * 30), py + Math.sin(ang) * (30 + a() * 60)); x.stroke(); }
  x.globalCompositeOperation = "source-over"; x.strokeStyle = "#f4f3ef"; x.lineWidth = 10; x.strokeRect(0, 0, 128, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const ZONES_LIBRES = []; let ABRI_VELOS = null, COIN_JARDIN = null;
function lames(c1, c2, n) {   // lames horizontales (volets roulants, porte de garage)
  const c = document.createElement("canvas"); c.width = 32; c.height = 64; const x = c.getContext("2d"), col = new THREE.Color();
  x.fillStyle = "#" + col.setHex(c1).getHexString(); x.fillRect(0, 0, 32, 64); x.fillStyle = "#" + col.setHex(c2).getHexString();
  for (let i = 0; i < n; i++) x.fillRect(0, Math.floor(i * 64 / n), 32, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function grilleBoites() {   // façade du bloc de boîtes aux lettres
  const c = document.createElement("canvas"); c.width = 128; c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#5d666c"; x.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { x.fillStyle = "#8a949a"; x.fillRect(3 + i * 21, 3 + j * 20, 18, 17); x.fillStyle = "#3a4146"; x.fillRect(6 + i * 21, 8 + j * 20, 12, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function detaillerMaison(pp, hAt, voisins) {
  const poly = pp.slice(0, -1), n = poly.length;
  let aire = 0; for (let i = 0; i < n; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n]; aire += x1 * y2 - x2 * y1; }
  const sens = aire > 0 ? 1 : -1;   // pour trouver « l'extérieur » de chaque façade
  const vitres = [], volets = [], cadres = [], dalles = [], verres = [], ajoures = [], garage = [], beton = [], rails = [], socle = [], portes = [], boites = [], lampes = [], metal = [], bois = [];
  let entreeGarage = null;
  const boite = (arr, w, h, d, x, y, z, ang) => { const b = new THREE.BoxGeometry(w, h, d); b.rotateY(ang); b.translate(x, z, -y); arr.push(b.toNonIndexed()); };
  const ETAGE = 2.9, RDC = 3.1;
  let garagePose = false, boitesPosees = false, k = 0;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n], L = Math.hypot(x2 - x1, y2 - y1); if (L < 2.4) continue;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = uy * sens, ny = -ux * sens, ang = Math.atan2(uy, ux);   // n : vers l'extérieur
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, hF = hAt(mx - nx * 0.6, my - ny * 0.6);                     // hauteur de cette façade
    const niveaux = Math.max(0, Math.floor((hF - RDC - 0.6) / ETAGE));
    const versRue = ny < -0.55;                                                                               // façade côté rue
    const balcons = L >= 6 && ny < 0.5 && niveaux >= 2;                                                       // façades au soleil : balcons
    const nb = Math.max(1, Math.floor((L - 1.2) / 2.7));
    for (let w = 0; w < nb; w++) {
      const t = (w + 0.5) * L / nb, px = x1 + ux * t, py = y1 + uy * t, ox = px + nx * 0.04, oy = py + ny * 0.04;
      // rez-de-chaussée : une porte de garage sur la façade côté rue, des fenêtres ailleurs
      if (versRue && !garagePose && L >= 8 && w === 0) {
        // porte de garage (lames horizontales), encadrement blanc, et l'accès qui descend jusqu'à la route
        const gx0 = x1 + ux * 2.4, gy0 = y1 + uy * 2.4;
        boite(cadres, 3.7, 2.55, 0.12, gx0 + nx * 0.03, gy0 + ny * 0.03, 1.27, ang);
        boite(garage, 3.4, 2.35, 0.14, gx0 + nx * 0.05, gy0 + ny * 0.05, 1.17, ang);
        entreeGarage = { x: gx0, y: gy0, nx, ny, ux, uy, ang };
        // à côté du garage (vu sur Street View) : l'entrée piétonne est un portillon en métal, au bout de l'immeuble,
        // sous un auvent plat qui couvre aussi un abri en lattes de bois sombre ; boîtes aux lettres blanches devant
        const ex = x1 - ux * 0.95, ey = y1 - uy * 0.95;
        boite(metal, 0.08, 2.0, 0.08, ex - ux * 0.62, ey - uy * 0.62, 1.0, ang);
        boite(metal, 0.08, 2.0, 0.08, ex + ux * 0.62, ey + uy * 0.62, 1.0, ang);
        for (let b = -0.5; b <= 0.51; b += 0.1) boite(metal, 0.025, 1.8, 0.025, ex + ux * b, ey + uy * b, 1.05, ang);
        boite(metal, 1.2, 0.06, 0.05, ex, ey, 1.95, ang); boite(metal, 1.2, 0.06, 0.05, ex, ey, 0.2, ang); boite(metal, 1.2, 0.06, 0.05, ex, ey, 1.05, ang);
        boite(rails, 0.05, 0.16, 0.08, ex + ux * 0.42 + nx * 0.05, ey + uy * 0.42 + ny * 0.05, 1.05, ang);   // poignée
        // l'abri à vélos, juste à côté du portillon : un toit arrondi transparent (comme un petit chapiteau) sur des arceaux, des vélos dessous
        const ax = x1 - ux * 4.4 + nx * 0.6, ay = y1 - uy * 4.4 + ny * 0.6;
        ABRI_VELOS = { x: ax, y: ay, ang };
        // le petit auvent plat au-dessus du portillon
        boite(dalles, 2.2, 0.16, 1.8, ex + nx * 0.7, ey + ny * 0.7, 2.62, ang);
        boite(lampes, 0.25, 0.06, 0.25, ex + nx * 0.4, ey + ny * 0.4, 2.6, ang);
        entreeGarage.porte = [ex, ey];
        ZONES_LIBRES.push([ax, ay, 3.4], [ex, ey, 1.3]);
        // boîtes aux lettres et interphone : deux blocs blancs bas devant, entre le portillon et le garage
        const bx = x1 + ux * 0.0 + nx * 2.3, by = y1 + uy * 0.0 + ny * 2.3;
        boite(beton, 1.5, 1.15, 0.55, bx, by, 0.72, ang);
        boite(boites, 1.3, 0.75, 0.04, bx + nx * 0.29, by + ny * 0.29, 0.8, ang);
        boite(beton, 0.45, 1.45, 0.45, bx - ux * 1.05, by - uy * 1.05, 0.87, ang);   // pilier de l'interphone
        boite(rails, 0.22, 0.3, 0.04, bx - ux * 1.05 + nx * 0.24, by - uy * 1.05 + ny * 0.24, 1.25, ang);
        // à droite du garage : bloc blanc (local poubelles) et deux grandes portes-fenêtres à volets
        const cx2 = x1 + ux * 5.0 + nx * 1.2, cy2 = y1 + uy * 5.0 + ny * 1.2;
        boite(beton, 1.6, 1.0, 0.9, cx2, cy2, 0.65, ang);
        for (const tt of [5.4, 7.3]) { const qx = x1 + ux * tt + nx * 0.04, qy = y1 + uy * tt + ny * 0.04;
          boite(cadres, 1.25, 2.45, 0.05, qx, qy, 1.4, ang); boite(vitres, 1.05, 2.25, 0.07, qx, qy, 1.35, ang);
          boite(volets, 1.05, tt > 6 ? 2.2 : 1.6, 0.09, qx, qy, tt > 6 ? 1.38 : 1.68, ang); }
        garagePose = true; boitesPosees = true;
      }
      if (versRue && garagePose && t < 8.2) { /* rez-de-chaussée : place du garage et de l'entrée */ }
      else { boite(vitres, 1.0, 1.25, 0.06, ox, oy, 1.35, ang); boite(volets, 1.0, 0.35, 0.08, ox, oy, 2.05, ang); }
      for (let e = 0; e < niveaux; e++) {
        const z = RDC + e * ETAGE;
        const loggia = balcons && w % 2 === 0 && t > 1.5 && t < L - 1.5;
        if (loggia) {
          // balcon : dalle débordante, garde-corps en verre, baie vitrée derrière
          const dx = px + nx * 0.75, dy = py + ny * 0.75;
          boite(dalles, 2.7, 0.22, 1.55, dx, dy, z - 0.11, ang);
          boite(verres, 2.6, 1.0, 0.05, px + nx * 1.48, py + ny * 1.48, z + 0.5, ang);
          boite(rails, 2.62, 0.05, 0.08, px + nx * 1.48, py + ny * 1.48, z + 1.02, ang);
          boite(verres, 0.05, 1.0, 1.45, px + nx * 0.75 + ux * 1.3, py + ny * 0.75 + uy * 1.3, z + 0.5, ang);
          boite(verres, 0.05, 1.0, 1.45, px + nx * 0.75 - ux * 1.3, py + ny * 0.75 - uy * 1.3, z + 0.5, ang);
          boite(vitres, 1.8, 2.1, 0.06, ox, oy, z + 1.05, ang);
          if ((e + w) % 3 !== 1) { boite(ajoures, 0.55, ETAGE - 0.25, 0.05, dx + ux * 1.0 + nx * 0.72, dy + uy * 1.0 + ny * 0.72, z + ETAGE / 2, ang); boite(ajoures, 0.55, ETAGE - 0.25, 0.05, dx - ux * 1.0 + nx * 0.72, dy - uy * 1.0 + ny * 0.72, z + ETAGE / 2, ang); }
        } else {
          const paire = !balcons && L >= 5 ? [-0.62, 0.62] : [0];   // façades pleines : fenêtres par deux, rapprochées
          for (const dec of paire) { const qx = ox + ux * dec, qy = oy + uy * dec, lw = paire.length > 1 ? 0.78 : 0.96;
            boite(cadres, lw + 0.18, 1.62, 0.05, qx, qy, z + 1.33, ang);
            boite(vitres, lw, 1.36, 0.07, qx, qy, z + 1.27, ang);
            const desc = 0.25 + ((e * 7 + w * 3 + k + (dec > 0 ? 2 : 0)) % 5) * 0.15;   // chaque volet plus ou moins descendu, comme en vrai
            boite(volets, lw, desc, 0.09, qx, qy, z + 1.95 - desc / 2, ang); }
        }
      }
    }
    // socle un peu plus foncé au pied de la façade
    boite(socle, L + 0.06, 0.55, 0.06, mx + nx * 0.03, my + ny * 0.03, 0.4, ang);
    // garde-corps vitré en haut de chaque façade (toit-terrasse), avec sa lisse métallique
    boite(verres, L, 0.95, 0.05, mx - nx * 0.1, my - ny * 0.1, hF + 0.47, ang);
    boite(rails, L, 0.05, 0.08, mx - nx * 0.1, my - ny * 0.1, hF + 0.97, ang);
    // boîtes aux lettres près de l'entrée côté rue
    if (versRue && !boitesPosees && L >= 6) { boite(beton, 1.8, 1.3, 0.5, mx + nx * 1.2, my + ny * 1.2, 0.77, ang); boitesPosees = true; }
    k++;
  }
  const mat = {
    vitres: new THREE.MeshStandardMaterial({ color: 0x7d8f99, roughness: 0.12, metalness: 0.45 }),
    volets: new THREE.MeshStandardMaterial({ map: lames(0xdcdcda, 0xc9c9c6, 10), roughness: 0.6 }),
    rails: new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.4, metalness: 0.6 }),
    socle: new THREE.MeshStandardMaterial({ color: 0xd4d1ca, roughness: 0.95 }),
    portes: new THREE.MeshStandardMaterial({ color: 0x9fb4bd, roughness: 0.08, metalness: 0.35 }),
    lampes: new THREE.MeshStandardMaterial({ color: 0xfff3d6, emissive: 0xffe0a0, emissiveIntensity: 0.8 }),
    boites: new THREE.MeshStandardMaterial({ map: grilleBoites(), roughness: 0.5, metalness: 0.4 }),
    cadres: new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.5 }),
    dalles: new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.8 }),
    verres: new THREE.MeshStandardMaterial({ color: 0xbfd2d8, roughness: 0.1, transparent: true, opacity: 0.55 }),
    ajoures: new THREE.MeshStandardMaterial({ map: motifAjoure(), alphaTest: 0.5, transparent: true, side: THREE.DoubleSide, roughness: 0.6 }),
    garage: new THREE.MeshStandardMaterial({ map: lames(0xc4c8cb, 0xa9aeb2, 9), roughness: 0.45, metalness: 0.3 }),
    beton: new THREE.MeshStandardMaterial({ color: 0xe6e2d9, roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x6e7376, roughness: 0.5, metalness: 0.6 }),
    bois: new THREE.MeshStandardMaterial({ map: (() => { const t = lames(0x5b4a3c, 0x2e2620, 22); t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; return t; })(), roughness: 0.85 }),
  };
  for (const [nom, arr] of Object.entries({ vitres, volets, cadres, dalles, verres, ajoures, garage, beton, rails, socle, portes, boites, lampes, metal, bois })) {
    if (!arr.length) continue; const m = new THREE.Mesh(mergeGeometries(arr), mat[nom]); m.castShadow = nom !== "verres"; m.receiveShadow = true; scene.add(m);
  }
  if (ABRI_VELOS) poserAbriVelos(ABRI_VELOS);
  // le coin jardin : au bout de la façade côté rue, à l'opposé de l'entrée (pelouse, deux arbres, un banc, un massif)
  if (entreeGarage) { const { nx, ny, ux, uy, ang } = entreeGarage;
    let best = null;   // le bout de façade le plus loin du garage, côté rue
    for (const [px, py] of poly) { const d = (px - entreeGarage.x) * ux + (py - entreeGarage.y) * uy; if (!best || d > best.d) best = { d, px, py }; }
    if (best && best.d > 8) { const cx = best.px - ux * 3.2 + nx * 3.6, cy = best.py - uy * 3.2 + ny * 3.6;
      if (cellSol(cx, cy) === 0 && cellSol(cx + nx * 2.5, cy + ny * 2.5) === 0) { COIN_JARDIN = { x: cx, y: cy, ang, ux, uy, nx, ny }; ZONES_LIBRES.push([cx, cy, 3.8]); poserCoinJardin(COIN_JARDIN); } } }
  // l'accès au garage : une rampe en enrobé du garage jusqu'à la chaussée, qui passe par-dessus la bordure (bateau)
  if (entreeGarage) { const { x, y, nx, ny, ux, uy } = entreeGarage; let d = 0.3; while (d < 16 && cellSol(x + nx * d, y + ny * d) !== 1) d += 0.3;
    if (d < 16) { const prof = [[0, 0.15], [Math.max(0.5, d - 1.1), 0.2], [d - 0.4, 0.3], [d + 0.3, 0.13]], v = [];
      for (let i = 0; i < prof.length - 1; i++) { const [a, ha] = prof[i], [b, hb] = prof[i + 1];
        const P = (t, sg) => [x + nx * t + ux * 1.8 * sg, y + ny * t + uy * 1.8 * sg];
        const [A1, A2, B1, B2] = [P(a, -1), P(a, 1), P(b, -1), P(b, 1)];
        v.push(A1[0], ha, -A1[1], B1[0], hb, -B1[1], B2[0], hb, -B2[1], A1[0], ha, -A1[1], B2[0], hb, -B2[1], A2[0], ha, -A2[1]); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x8f8c87, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 })); m.receiveShadow = true; scene.add(m);
      ZONES_LIBRES.push([x + nx * d / 2, y + ny * d / 2, d / 2 + 2]);
      // le parvis de l'entrée : dalles claires de la porte jusqu'au trottoir (pas de pelouse devant)
      if (entreeGarage.porte) { const [ex, ey] = entreeGarage.porte, L2 = Math.max(1, d - 0.8), cx = ex + nx * L2 / 2, cy = ey + ny * L2 / 2;
        const pv = new THREE.BoxGeometry(1.7, 0.05, L2); pv.rotateY(Math.atan2(nx, ny)); pv.translate(cx, 0.16, -cy);
        const mp = new THREE.Mesh(pv, new THREE.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.9 })); mp.receiveShadow = true; scene.add(mp);
        ZONES_LIBRES.push([cx, cy, L2 / 2 + 1.5]); } } }
  window.MAISON_GARAGE = entreeGarage;
  if (TEST || location.search.includes("regard")) window.MAISON = { poly, garage: entreeGarage };
  // le jardin : pelouse, haie et clôture (muret + grillage vert) autour de l'immeuble, sans jamais déborder sur la route ni chez les voisins
  const env = [...poly].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const bas = [], haut = []; for (const p of env) { while (bas.length >= 2 && cr(bas[bas.length - 2], bas[bas.length - 1], p) <= 0) bas.pop(); bas.push(p); }
  for (const p of env.slice().reverse()) { while (haut.length >= 2 && cr(haut[haut.length - 2], haut[haut.length - 1], p) <= 0) haut.pop(); haut.push(p); }
  const coque = bas.slice(0, -1).concat(haut.slice(0, -1));
  const [gx0, gy0] = coque.reduce((a, [x, y]) => [a[0] + x / coque.length, a[1] + y / coque.length], [0, 0]);
  const jardin = coque.map(([x, y]) => { const dx = x - gx0, dy = y - gy0, d = Math.hypot(dx, dy) || 1; return [x + dx / d * 3.5, y + dy / d * 3.5]; });
  const libre = (x, y) => cellSol(x, y) !== 1 && cellSol(x, y) !== 9 && !voisins.some(b => dansPoly(x, y, b.pp)) && !ZONES_LIBRES.some(([a, b, r]) => Math.hypot(a - x, b - y) < r);
  const pel = new THREE.ShapeGeometry(new THREE.Shape(jardin.map(([x, y]) => V(x, y)))); pel.rotateX(-Math.PI / 2); pel.translate(0, 0.135, 0);
  scene.add(Object.assign(new THREE.Mesh(pel, new THREE.MeshStandardMaterial({ color: 0x9fb784, roughness: 1 })), { receiveShadow: true }));
  const muret = [], grillage = [], haies = [];
  for (let i = 0; i < jardin.length; i++) {
    const [x1, y1] = jardin[i], [x2, y2] = jardin[(i + 1) % jardin.length], L = Math.hypot(x2 - x1, y2 - y1), ang = Math.atan2(y2 - y1, x2 - x1);
    for (let t = 0; t < L; t += 1) { const s1 = Math.min(1, L - t), x = x1 + (x2 - x1) * (t + s1 / 2) / L, y = y1 + (y2 - y1) * (t + s1 / 2) / L; if (!libre(x, y)) continue;
      boite(muret, s1 + 0.02, 0.6, 0.22, x, y, 0.42, ang); boite(grillage, s1 + 0.02, 1.25, 0.03, x, y, 1.35, ang);
      if (Math.floor(t) % 2 === 0) { const hx = x - (x - gx0) / Math.hypot(x - gx0, y - gy0) * 0.9, hy = y - (y - gy0) / Math.hypot(x - gx0, y - gy0) * 0.9; if (!poly.length || !dansPoly(hx, hy, pp)) haies.push([hx, hy]); } }
  }
  if (muret.length) { const m = new THREE.Mesh(mergeGeometries(muret), mat.beton); m.castShadow = m.receiveShadow = true; scene.add(m);
    scene.add(new THREE.Mesh(mergeGeometries(grillage), new THREE.MeshStandardMaterial({ color: 0x2f4b3b, roughness: 0.8, transparent: true, opacity: 0.85 }))); }
  if (haies.length) { const geo = new THREE.IcosahedronGeometry(0.9, 1); geo.scale(1, 1.15, 1); geo.translate(0, 1.0, 0);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x5f8a4a, roughness: 1, flatShading: true }), haies.length), o = new THREE.Object3D();
    haies.forEach(([x, y], i) => { o.position.set(x, 0.12, -y); const sc = 0.85 + ((i * 37) % 10) / 25; o.scale.set(sc, sc * (1 + ((i * 13) % 7) / 10), sc); o.rotation.y = i; o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
    im.castShadow = true; scene.add(im); }
}

function poserAbriVelos({ x, y, ang }) {
  const g = new THREE.Group(); g.position.set(x, 0.12, -y); g.rotation.y = ang; scene.add(g);
  const metal = new THREE.MeshStandardMaterial({ color: 0x5f6468, roughness: 0.45, metalness: 0.6 });
  const toitM = new THREE.MeshStandardMaterial({ color: 0xdfe9ec, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  const LONG = 5.2, R = 1.35, HB = 1.15;   // longueur, rayon de l'arrondi, hauteur des montants
  const toit = new THREE.Mesh(new THREE.CylinderGeometry(R, R, LONG, 24, 1, true, 0, Math.PI), toitM);
  toit.rotation.z = Math.PI / 2; toit.position.y = HB; g.add(toit);   // demi-cylindre couché : le dos arrondi en haut
  for (const u of [-LONG / 2, -LONG / 6, LONG / 6, LONG / 2]) {
    const arc = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 6, 20, Math.PI), metal); arc.rotation.y = Math.PI / 2; arc.position.set(u, HB, 0); g.add(arc);
    for (const z of [-R, R]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, HB, 6), metal); m.position.set(u, HB / 2, z); g.add(m); } }
  const sol2 = new THREE.Mesh(new THREE.BoxGeometry(LONG + 0.4, 0.06, 2 * R + 0.4), new THREE.MeshStandardMaterial({ color: 0xcfcac1, roughness: 0.95 })); sol2.position.y = 0.03; sol2.receiveShadow = true; g.add(sol2);
  // les vélos, rangés côte à côte
  const coul = [0x2f5f8a, 0xb8442f, 0x2e3237, 0x6b8f5a, 0xe9e4d6, 0x2e3237];
  const pneu = new THREE.TorusGeometry(0.32, 0.035, 6, 20), noir = new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.8 });
  for (let i = 0; i < 6; i++) { const v = new THREE.Group(), cm = new THREE.MeshStandardMaterial({ color: coul[i], roughness: 0.5, metalness: 0.3 });
    for (const z of [-0.52, 0.52]) { const r = new THREE.Mesh(pneu, noir); r.position.set(0, 0.36, z); r.rotation.y = Math.PI / 2; v.add(r); }
    const cadre = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.95), cm); cadre.position.y = 0.62; v.add(cadre);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.04), cm); tube.position.set(0, 0.5, -0.12); tube.rotation.x = 0.35; v.add(tube);
    const selle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.24), noir); selle.position.set(0, 0.78, -0.22); v.add(selle);
    const guidon = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.04), noir); guidon.position.set(0, 0.86, 0.42); v.add(guidon);
    v.position.set(-LONG / 2 + 0.55 + i * ((LONG - 1.1) / 5), 0.06, 0.15); v.rotation.y = (i % 2 ? 0.06 : -0.06); g.add(v); }
  g.traverse(o => { if (o.isMesh && o.material !== toitM) { o.castShadow = true; o.receiveShadow = true; } });
}
function poserCoinJardin({ x, y, ang }) {
  const g = new THREE.Group(); g.position.set(x, 0.12, -y); g.rotation.y = ang; scene.add(g);
  const herbe = new THREE.Mesh(new THREE.BoxGeometry(6, 0.08, 5), new THREE.MeshStandardMaterial({ color: 0x93b277, roughness: 1 })); herbe.position.y = 0.04; herbe.receiveShadow = true; g.add(herbe);
  const bord = new THREE.MeshStandardMaterial({ color: 0xe6e2d9, roughness: 0.9 });
  for (const [w, d, px, pz] of [[6.2, 0.15, 0, -2.55], [6.2, 0.15, 0, 2.55], [0.15, 5.2, -3.05, 0], [0.15, 5.2, 3.05, 0]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), bord); b.position.set(px, 0.11, pz); b.castShadow = true; g.add(b); }
  const massif = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.12, 0.9), new THREE.MeshStandardMaterial({ color: 0x6d5644, roughness: 1 })); massif.position.set(0, 0.1, 1.9); g.add(massif);
  const fleurs = ["#e07a8a", "#f2c14e", "#f4f1ea", "#b07cc6"]; for (let i = 0; i < 14; i++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ color: fleurs[i % 4], roughness: 0.8, flatShading: true })); f.position.set(-2.5 + i * 0.38, 0.3, 1.75 + ((i * 7) % 3) * 0.12); g.add(f); }
  const feuil = new THREE.MeshStandardMaterial({ color: 0x6f9a55, roughness: 1, flatShading: true }), tr = new THREE.MeshStandardMaterial({ color: 0x8a7462, roughness: 1 });
  for (const [px, pz, h] of [[-1.9, -0.9, 3.2], [1.8, -1.2, 2.6]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, h, 6), tr); t.position.set(px, h / 2, pz); g.add(t);
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), feuil); c.position.set(px, h + 0.5, pz); c.scale.set(1, 1.15, 1); g.add(c); }
  const bois = new THREE.MeshStandardMaterial({ color: 0x8a6a4c, roughness: 0.8 });
  const assise = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.07, 0.42), bois); assise.position.set(0.2, 0.45, 0.4); g.add(assise);
  const dos = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.06), bois); dos.position.set(0.2, 0.72, 0.62); g.add(dos);
  for (const px of [-0.5, 0.9]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 0.42), new THREE.MeshStandardMaterial({ color: 0x3a3f45 })); p.position.set(px, 0.22, 0.4); g.add(p); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
}
let RDETAIL = 0, RCALME = 0;   // RDETAIL reste à 0 : toutes les rues sont dessinées pareil ; RCALME = le quartier calme autour de chez toi
function construireQuartier(q) {
  if (q.sol) RCALME = construireSolSimple(q.sol.r, q.routes || []);   // plan logique : mêmes rues partout, d'un trottoir à l'autre
  indexerRues(q.routes || []);
  // verdure : taches vert sauge
  const vg = [];
  for (const v of q.verdure || []) {
    const p = pts(v.p); if (p.length < 3) continue;
    const g = new THREE.ShapeGeometry(new THREE.Shape(p.map(([x, y]) => V(x, y)))); g.rotateX(-Math.PI / 2); g.translate(0, 0.05, 0); vg.push(g);
  }
  if (vg.length) { const m = new THREE.Mesh(mergeGeometries(vg), new THREE.MeshStandardMaterial({ color: 0xd3dcc6, roughness: 1 })); m.receiveShadow = true; scene.add(m); }
  // arbres : déjà placés proprement par Jarvis (hors des murs, hors des chaussées, sans se marcher dessus)
  const arbres = q.arbres || [];
  if (arbres.length) {
    const geo = new THREE.IcosahedronGeometry(1, 0); geo.translate(0, 1, 0);       // couronne unité
    const tronc = new THREE.CylinderGeometry(0.3, 0.4, 1, 5); tronc.translate(0, 0.5, 0);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xa9bb98, roughness: 1, flatShading: true }), arbres.length);
    const it = new THREE.InstancedMesh(tronc, new THREE.MeshStandardMaterial({ color: 0x9c8b78, roughness: 1 }), arbres.length);
    const o = new THREE.Object3D();
    arbres.forEach(([x, y, h, r], i) => {
      const hc = Math.min(h * 0.6, r * 2.2), ht = Math.max(1.2, h - hc);           // tronc jusqu'à la couronne, couronne de rayon r
      o.position.set(x, ht, -y); o.scale.set(r, hc / 2, r); o.rotation.set(0, (x * 7 + y * 13) % 6, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
      o.position.set(x, 0, -y); o.scale.set(1, ht + 0.4, 1); o.updateMatrix(); it.setMatrixAt(i, o.matrix);
    });
    im.castShadow = true; it.castShadow = true; scene.add(im, it); ARBRES = { im, it, arbres };
  }
  // routes au-delà du quartier détaillé : chaussée, trottoirs et bordures, comme au centre
  dessinerRues(q.routes || []);
  // bâtiments : un seul volume chacun, toit compris ; le sien ressort
  const bg = []; let maison = null, maisonT = 0;
  const liste = (q.batiments || []).map(b => ({ ...b, pp: pts(b.p) })).filter(b => b.pp.length >= 4); BATS = liste;
  let mb = liste.find(b => dansPoly(0, 0, b.pp));
  if (!mb) { let bd = 1e9; for (const b of liste) for (const [x, y] of b.pp) { const d = Math.hypot(x, y); if (d < bd) { bd = d; mb = b; } } }
  for (const b of liste) {
    const pente = b.l && aireDe(b.pp) < 250 && b.t - b.h > 1.5;   // petite maison au toit en pente : un vrai toit en pente, aux hauteurs du laser
    const g = b.l && !pente ? batimentLidar(b.pp, b.l) : batiment(b.pp, Math.max(2.5, b.h), Math.max(b.h, b.t || b.h));
    if (b === mb) { b.estMaison = true; maison = g; maisonPoly = b.pp; maisonH = Math.max(b.h, b.t || b.h); } else bg.push(g);
  }
  if (bg.length) {
    const all = mergeGeometries(bg.map(x => { if (!x.attributes.normal) x.computeVertexNormals(); return x; }));
    const m = new THREE.Mesh(all, new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.92, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(all, 35), new THREE.LineBasicMaterial({ color: 0xc8c0b3, transparent: true, opacity: 0.55 })));
  }
  const n0 = scene.children.length;   // ce qui suit (ton immeuble dessiné à la main) s'efface quand ton vrai modèle est chargé
  if (maison) {
    // ton immeuble : gris très clair comme en vrai, avec tous ses détails (s'il a ses hauteurs mesurées)
    const m = new THREE.Mesh(maison, new THREE.MeshStandardMaterial({ color: maison.userData.hAt ? 0xeeedea : 0xf2c48a, roughness: 0.85, side: THREE.DoubleSide })); m.castShadow = true; m.receiveShadow = true; scene.add(m);
    scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(maison, 35), new THREE.LineBasicMaterial({ color: 0xc9c6bf })));
    if (maison.userData.hAt && LIEU === "maison") detaillerMaison(maisonPoly, maison.userData.hAt, liste.filter(b => b !== mb && b.pp.some(([x, y]) => Math.hypot(x, y) < 60)));
    const [cx, cy] = maisonPoly.slice(0, -1).reduce((a, [x, y]) => [a[0] + x / (maisonPoly.length - 1), a[1] + y / (maisonPoly.length - 1)], [0, 0]);
    maisonCentre = [cx, cy];
    MAISON_VIEUX = scene.children.slice(n0);
    // l'anneau suit le pied de l'immeuble (un liseré autour des murs), au lieu d'un cercle qui traverse les voisins
    const ligne = new THREE.BufferGeometry().setFromPoints(maisonPoly.map(([x, y]) => new THREE.Vector3(x, 0.3, -y)));
    const anneau = new THREE.Line(ligne, new THREE.LineBasicMaterial({ color: 0xe9a23b, transparent: true, opacity: 0.9 })); scene.add(anneau);
  }
}
const anneaux = []; // (gardé pour la boucle)

/* ---------- ton vrai immeuble (modèle 3D détaillé : façades, loggias, cour, jardin, entrée du garage) ----------
   Le modèle est dessiné dans le repère de l'immeuble : x le long de la façade côté rue, à partir de son coin ouest,
   et le nord vers le fond de la parcelle. On le cale sur ce coin et sur l'angle de cette façade (données IGN), puis il
   remplace l'immeuble dessiné à la main, son jardin et les arbres qui tombaient dedans. */
let ARBRES = null, MAISON_VIEUX = [], IMMEUBLE = null;
async function chargerImmeuble() {
  if (IMMEUBLE || LIEU !== "maison" || !maisonPoly) return;
  const poly = maisonPoly.slice(0, -1), n = poly.length;
  let aire = 0; for (let i = 0; i < n; i++) { const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n]; aire += x1 * y2 - x2 * y1; }
  const sens = aire > 0 ? 1 : -1; let A = null, B = null, best = 0;
  for (let i = 0; i < n; i++) { const p1 = poly[i], p2 = poly[(i + 1) % n], L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); if (L < 1) continue;
    const ny = -(p2[0] - p1[0]) / L * sens; if (ny < -0.55 && L > best) { best = L; [A, B] = p1[0] < p2[0] ? [p1, p2] : [p2, p1]; } }   // la façade côté rue la plus longue, de l'ouest vers l'est
  if (!A) return;
  const th = Math.atan2(B[1] - A[1], B[0] - A[0]), c = Math.cos(th), s = Math.sin(th);
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js"), { MeshoptDecoder } = await import("three/addons/libs/meshopt_decoder.module.js");
  const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
  const url = modele && await modele(PERSO.immeuble || "immeuble.glb"); if (!url) return;
  const mod = (await gl.loadAsync(url)).scene; if (IMMEUBLE) return;
  mod.updateMatrixWorld(true); const v = new THREE.Vector3();
  mod.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true;
    // le bout de dalle qui débordait sur le trottoir : retiré (le trottoir de la carte reste)
    const g = o.geometry, pos = g.attributes.position, idx = g.index; if (!idx) return;
    const garde = []; for (let i = 0; i < idx.count; i += 3) { let dehors = true;
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, idx.getX(i + k)).applyMatrix4(o.matrixWorld); if (v.z < 7.9 || v.y > 0.3) { dehors = false; break; } }
      if (!dehors) garde.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)); }
    if (garde.length < idx.count) g.setIndex(garde); });
  const grp = new THREE.Group(); grp.add(mod); grp.position.set(A[0], 0.13, -A[1]); grp.rotation.y = th; grp.name = "Immeuble"; scene.add(grp); IMMEUBLE = grp;
  for (const o of MAISON_VIEUX) o.visible = false;
  // les arbres de la carte qui tombaient dans la cour ou le jardin : le modèle a les siens
  if (ARBRES) { const m = new THREE.Matrix4().makeScale(0, 0, 0); let k = 0;
    ARBRES.arbres.forEach(([x, y], i) => { const dx = x - A[0], dy = y - A[1], u = dx * c + dy * s, w = -dx * s + dy * c;
      if (u > -11 && u < 42 && w > -6 && w < 51) { ARBRES.im.setMatrixAt(i, m); ARBRES.it.setMatrixAt(i, m); k++; } });
    if (k) { ARBRES.im.instanceMatrix.needsUpdate = ARBRES.it.instanceMatrix.needsUpdate = true; } }
  if (TEST || location.search.includes("regard")) window.IMMEUBLE = { grp, A, th };
}

/* ---------- étiquettes (taille fixe à l'écran, comme la ville) ---------- */
function etiquette(texte, fond, encre, pos, taille = 0.045, sous = "") {
  const c = document.createElement("canvas"), x = c.getContext("2d"), dpr = 3;
  x.font = `800 ${15 * dpr}px "Plus Jakarta Sans", Arial`;
  const w1 = x.measureText(texte).width; x.font = `600 ${13 * dpr}px "Plus Jakarta Sans", Arial`; const w2 = sous ? x.measureText(sous).width : 0;
  const W = Math.ceil(Math.max(w1, w2) + 22 * dpr), H = (sous ? 44 : 28) * dpr;
  c.width = W; c.height = H;
  x.fillStyle = fond; x.fillRect(0, 0, W, H);
  x.fillStyle = encre; x.font = `800 ${15 * dpr}px "Plus Jakarta Sans", Arial`; x.textBaseline = "middle"; x.fillText(texte, 11 * dpr, (sous ? 15 : 14) * dpr);
  if (sous) { x.globalAlpha = 0.85; x.font = `600 ${13 * dpr}px "Plus Jakarta Sans", Arial`; x.fillText(sous, 11 * dpr, 32 * dpr); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, transparent: true }));
  s.center.set(0.5, 0); s.scale.set(taille * W / H, taille, 1); s.position.set(pos.x, pos.y, pos.z); s.renderOrder = 10;
  return s;
}

/* ---------- les lignes TCL, les arrêts ---------- */
const COUL = {};
const local = (lat, lon, c) => [(lon - c.lon) * Math.cos(c.lat * Math.PI / 180) * 111320, (lat - c.lat) * 110574];
let centre = null;
function poserLignes(carte) {
  const R = 760, g = {};
  for (const l of carte.lignes || []) {
    COUL[l.ligne] = l.couleur;
    for (const t of l.traits) {
      let seg = [];
      const rang = Math.max(0, (carte.lignes || []).findIndex(x => x.ligne === l.ligne)), dec = (rang - ((carte.lignes || []).length - 1) / 2) * 0.55;   // chaque ligne sur son propre « rail », 55 cm d'écart
      const decaler = (pl) => pl.map(([x, y], i) => { const A = pl[Math.max(0, i - 1)], B = pl[Math.min(pl.length - 1, i + 1)]; let dx = B[0] - A[0], dy = B[1] - A[1]; if (dx < 0 || (dx === 0 && dy < 0)) { dx = -dx; dy = -dy; } const L = Math.hypot(dx, dy) || 1; return [x - dy / L * dec, y + dx / L * dec]; });   // même côté quel que soit le sens du bus
      const flush = () => { if (seg.length > 1) (g[l.couleur] ||= []).push(...ruban(decaler(seg), 0.32, 0.3 + rang * 0.03)); seg = []; };
      // tracé redécoupé tous les 3 m, puis chaque point posé sur la rue la plus proche
      const brut = t.map(([la, lo]) => local(la, lo, centre)), fin = [];
      for (let i = 0; i < brut.length; i++) { if (i) { const [x1, y1] = brut[i - 1], [x2, y2] = brut[i], n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 3); for (let k = 1; k < n; k++) fin.push([x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n]); } fin.push(brut[i]); }
      for (let [x, y] of fin) { const r = surLaRue(x, y, 14); if (r) { x = r.x; y = r.y; } const surRoute = false; /* les tracés TCL ne servent que de guide : on ne les dessine plus, les bus roulent sur les rues */ if (x * x + y * y < R * R && surRoute) seg.push([x, y]); else flush(); }
      // chaque ligne décalée sur le côté (comme des rails parallèles), pour ne jamais se superposer à une autre

      flush();
    }
  }
  for (const [c, gs] of Object.entries(g)) scene.add(new THREE.Mesh(mergeGeometries(gs), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
  // abribus : petit toit + poteau, aux vrais emplacements
  const vus = new Set();
  for (const a of carte.arrets || []) {
    let [x, y] = local(a.lat, a.lon, centre); let ang = 0;
    const r = surLaRue(x, y, 25);
    if (r) { // posé sur le trottoir, du côté où il est vraiment, juste au bord de la chaussée
      const nx = -Math.sin(r.ang), ny = Math.cos(r.ang), cote = ((x - r.x) * nx + (y - r.y) * ny) >= 0 ? 1 : -1, off = r.w / 2 + 1.6;
      x = r.x + nx * off * cote; y = r.y + ny * off * cote; ang = r.ang + (cote > 0 ? 0 : Math.PI);
    }
    const abri = new THREE.Group();
    const toit = new THREE.Mesh(new THREE.BoxGeometry(5, 0.25, 1.8), new THREE.MeshStandardMaterial({ color: 0x2b3138 })); toit.position.y = 2.6;
    const vitre = new THREE.Mesh(new THREE.BoxGeometry(5, 2.4, 0.12), new THREE.MeshStandardMaterial({ color: 0xcfe0e6, transparent: true, opacity: 0.55 })); vitre.position.set(0, 1.3, -0.8);  // la vitre du fond est côté trottoir
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.6, 6), new THREE.MeshStandardMaterial({ color: 0x2b3138 })); pot.position.set(3.2, 1.8, 0);
    abri.add(toit, vitre, pot); abri.position.set(x, 0.12, -y); abri.rotation.y = ang; ABRIS.push({ x, y, ang }); abri.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(abri);
    if (!vus.has(a.nom)) { vus.add(a.nom); if (ARRET && a.nom === ARRET) { arretLabel = etiquette(ARRET, "#2b3138", "#f5f1e8", { x, y: 9, z: -y }, 0.03, "…"); scene.add(arretLabel); arretPos = [x, y]; } }
  }
}
let arretLabel = null, arretPos = null; const ABRIS = [];

/* ---------- les bus : une petite maquette par bus, à sa vraie position GPS ---------- */
const BUS = new Map();
function maquetteBus(ligne) {
  const g = new THREE.Group(), coul = new THREE.Color(COUL[ligne] || "#2b3138");
  const caisse = new THREE.Mesh(new THREE.BoxGeometry(2.55, 2.7, 12), new THREE.MeshStandardMaterial({ color: coul, roughness: 0.6 })); caisse.position.y = 1.75;
  const toit = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.25, 11.4), new THREE.MeshStandardMaterial({ color: 0xf5f3ee })); toit.position.y = 3.22;
  const vitres = new THREE.Mesh(new THREE.BoxGeometry(2.62, 1.0, 10.6), new THREE.MeshStandardMaterial({ color: 0x27303a, roughness: 0.3 })); vitres.position.y = 2.35;
  const avant = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.3, 0.1), new THREE.MeshStandardMaterial({ color: 0x27303a })); avant.position.set(0, 2.25, -6.02);
  const roues = new THREE.CylinderGeometry(0.5, 0.5, 2.6, 10); roues.rotateZ(Math.PI / 2);
  g.userData.roues = [];
  for (const z of [-4, 3.6]) { const r = new THREE.Mesh(roues, new THREE.MeshStandardMaterial({ color: 0x22262b })); r.position.set(0, 0.5, z); g.add(r); g.userData.roues.push(r);
    const jante = new THREE.Mesh(new THREE.BoxGeometry(2.64, 0.5, 0.12), new THREE.MeshStandardMaterial({ color: 0xc9ccce })); r.add(jante); }
  g.add(caisse, toit, vitres, avant);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // taille réelle : un bus de 12 m tient dans sa voie
  return g;
}
/* la position d'un bus arrive en retard (son âge + les ~8 s de l'animation) : on l'avance d'autant le long de sa rue, dans son sens de marche */
/* les virages des bus arrondis (on coupe les angles deux fois), pour qu'ils tournent comme de vrais bus et pas à angle droit */
function lisser(P) { if (P.length < 3) return P; let Q = P;
  for (let it = 0; it < 2; it++) { const R = [Q[0]];
    for (let i = 0; i < Q.length - 1; i++) { const a = Q[i], b = Q[i + 1], h = a[2] || b[2] || 3;
      R.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25, h], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75, h]); }
    R.push(Q[Q.length - 1]); Q = R; }
  return Q; }
function avancerBus(B, b) {
  if (!B || !Number.isFinite(b.cap)) return B;
  const ext = Math.min(350, ((b.age || 0) + 8) * 6.5); if (ext < 5) return B;   // ≈ 23 km/h, la vitesse moyenne d'un bus en ville
  const a = RESEAU.aretes[B.e], q = surArete(a, B.s), cx = Math.sin(b.cap * Math.PI / 180), cy = Math.cos(b.cap * Math.PI / 180), sens = cx * q.tx + cy * q.ty >= 0 ? 1 : -1;
  return { e: B.e, s: Math.max(0, Math.min(a.L, B.s + sens * ext)), d: B.d };
}
function majBus(liste) {
  const vu = new Set(), t = performance.now();
  for (const b of liste) {
    let [x, y] = local(b.lat, b.lon, centre); if (x * x + y * y > 1100 * 1100) continue;
    // on rattache au bus le plus proche de la même ligne (les identifiants ne sont pas toujours fournis)
    let k = null, dmin = 260;
    for (const [kk, o] of BUS) { if (o.ligne !== b.ligne || vu.has(kk)) continue; const d = Math.hypot(o.cible[0] - x, o.cible[1] - y); if (d < dmin) { dmin = d; k = kk; } }
    const B = avancerBus(accrocher(x, y, 30), b);   // remis là où il est vraiment (sa position arrive en retard)
    if (!k) {   // nouveau bus : posé sur la rue, tourné dans le sens de sa marche
      k = (b.id || b.ligne) + "|" + Math.random(); const m = maquetteBus(b.ligne); scene.add(m);
      const lab = etiquette(b.ligne, COUL[b.ligne] || "#2b3138", /^#(D3D8|FFF)/i.test(COUL[b.ligne] || "") ? "#2b3138" : "#ffffff", { x: 0, y: 4.5, z: 0 }, 0.018); m.add(lab);
      let tr;
      if (B) { const a = RESEAU.aretes[B.e], q = surArete(a, B.s); let sens = 1;
        if (Number.isFinite(b.cap)) { const cx = Math.sin(b.cap * Math.PI / 180), cy = Math.cos(b.cap * Math.PI / 180); sens = cx * q.tx + cy * q.ty >= 0 ? 1 : -1; }
        const s0 = Math.max(0, Math.min(a.L, B.s - sens * 4)), s1 = Math.max(0, Math.min(a.L, B.s)); tr = trajet(troncon(a, s0, s1 === s0 ? s0 + 0.01 * sens : s1)); }
      else tr = trajet([[x, y, 3], [x + 0.01, y, 3]]);
      BUS.set(k, { ligne: b.ligne, m, cible: [x, y], tr, t0: t - 15000, ang: null });
    } else {
      const o = BUS.get(k);
      const A = o.axe ? accrocher(o.axe[0], o.axe[1], 30) : null;
      if (A && B) {
        const pts = cheminRue(A, B), droit = Math.hypot(x - o.axe[0], y - o.axe[1]);
        if (pts) { const tr = trajet(lisser(pts));
          // le GPS a sauté un peu en arrière : on ne recule pas, on attend la prochaine position
          const recule = A.e === B.e && o.sens && Math.sign(B.s - A.s) === -o.sens && Math.abs(B.s - A.s) < 30;
          // jamais de demi-tour sur place : si le nouveau trajet part à l'opposé de là où le bus regarde, c'est un saut du GPS
          const p0 = pointA(tr, 0), p1 = pointA(tr, 5), demi = o.ang != null && tr.L < 120 && ((p1[0] - p0[0]) * -Math.sin(o.ang) + (p1[1] - p0[1]) * Math.cos(o.ang)) < -2;
          if (!recule && !demi && tr.L < droit * 2.5 + 40) { o.tr = tr; o.t0 = t; o.dPrec = null; if (A.e === B.e && B.s !== A.s) o.sens = Math.sign(B.s - A.s); else o.sens = 0; }
          else if (droit > 200) { const a = RESEAU.aretes[B.e]; o.tr = trajet(troncon(a, B.s, Math.min(a.L, B.s + 0.01))); o.t0 = t - 15000; o.dPrec = null; } }
      }
      o.cible = [x, y];
    }
    vu.add(k);
  }
  for (const [k, o] of BUS) if (!vu.has(k)) { scene.remove(o.m); BUS.delete(k); }
}
function animerBus(t) {
  for (const o of BUS.values()) {
    // le bus roule le long des rues de la carte, sur sa voie de droite : démarre doucement, roule régulier, freine en douceur
    // vitesse régulière jusqu'à la prochaine position (≈ 16 s) : plus d'arrêt-départ toutes les 15 s
    let d = o.tr.L * Math.min(1, (t - o.t0) / 16000), p = surTrajet(o.tr, d);
    // un chantier ferme sa voie ? il passe sur l'autre voie, en douceur (comme les voitures), et revient après
    { const A = accrocher(p.x, p.y, 8); let v = 1; if (A) { const a = RESEAU.aretes[A.e], q = surArete(a, A.s), meme = p.tx * q.tx + p.ty * q.ty > 0; if (a.ferme[q.k] === (meme ? -1 : 1)) v = -1; }
      o.voie = o.voie == null ? v : o.voie + (v - o.voie) * Math.min(1, (o.tp == null ? 0.016 : (t - o.tp) / 1000) * 1.5);
      if (Math.abs(o.voie - 1) > 0.01) { const P = o.tr.pts, hw = (P[0] && P[0][2]) || 3, dec = hw >= 2.6 ? Math.min(hw / 2, 3.2) : 0; p = surTrajet(o.tr, d, dec * o.voie); } }
    o.axe = pointA(o.tr, d);
    if (o.px == null) { o.px = p.x; o.py = p.y; } const k = o.tp == null ? 1 : 1 - Math.exp(-Math.min(0.1, (t - o.tp) / 1000) * 10); o.tp = t;
    o.px += (p.x - o.px) * k; o.py += (p.y - o.py) * k;   // lissé : le changement de trajet ne fait jamais sauter le bus
    o.m.position.set(o.px, 0.125, -o.py);
    if (p.tx || p.ty) { const vise = Math.atan2(-p.tx, p.ty);   // l'avant du bus (vers -z) dans le sens de la marche
      if (o.ang == null) o.ang = vise; let dd = vise - o.ang; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); o.ang += dd * Math.min(1, k * 0.6); o.m.rotation.y = o.ang; }
    const avance = o.dPrec == null ? 0 : Math.abs(d - o.dPrec); o.dPrec = d;
    for (const r of o.m.userData.roues || []) r.rotation.x -= avance / 0.5;
  }
}

/* ---------- les chantiers réels du Grand Lyon, mis en scène (symbolique) ----------
   Autour de chaque zone de travaux : barrières de chantier vertes et blanches (comme dans les vraies rues),
   et à quelques endroits un « atelier » : pelleteuse qui creuse, deux ouvriers en gilet orange, cônes, panneau « travaux »,
   et une petite file de voitures qui avance au ralenti à côté (le bouchon). Rien de tout ça n'est exact : ça montre où ça bouge. */
const ANIMS = [];
const TAPS = [];   // les petits panneaux qu'on peut toucher (travaux, trafic) : le détail ne s'affiche qu'au toucher
function panneauTravaux() {   // triangle rouge, pictogramme « travaux »
  const c = document.createElement("canvas"); c.width = 128; c.height = 128; const x = c.getContext("2d");
  x.fillStyle = "#d8262f"; x.beginPath(); x.moveTo(64, 6); x.lineTo(124, 116); x.lineTo(4, 116); x.closePath(); x.fill();
  x.fillStyle = "#ffffff"; x.beginPath(); x.moveTo(64, 30); x.lineTo(104, 104); x.lineTo(24, 104); x.closePath(); x.fill();
  x.fillStyle = "#1d1d1d"; x.beginPath(); x.arc(58, 56, 7, 0, 7); x.fill(); x.fillRect(52, 64, 10, 22); x.fillRect(46, 70, 26, 5); x.fillRect(70, 62, 4, 28);
  x.beginPath(); x.moveTo(64, 98); x.lineTo(90, 98); x.lineTo(80, 84); x.closePath(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function pelleteuse() {
  const g = new THREE.Group(), jaune = new THREE.MeshStandardMaterial({ color: 0xf2b215, roughness: 0.55 }), noir = new THREE.MeshStandardMaterial({ color: 0x2a2d30, roughness: 0.8 });
  const vitre = new THREE.MeshStandardMaterial({ color: 0x33424d, roughness: 0.2, metalness: 0.3 });
  for (const s of [-1, 1]) { const ch = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.75, 0.6), noir); ch.position.set(0, 0.38, s * 1.0); g.add(ch); }
  const tour = new THREE.Group(); tour.position.y = 0.85; g.add(tour);
  const corps = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 2.2), jaune); corps.position.set(-0.3, 0.5, 0); tour.add(corps);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, 1.0), jaune); cab.position.set(0.45, 1.65, 0.55); tour.add(cab);
  const vit = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.75, 0.9), vitre); vit.position.set(0.47, 1.85, 0.55); tour.add(vit);
  const bras = new THREE.Group(); bras.position.set(0.8, 1.0, -0.4); tour.add(bras);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 0.32), jaune); b1.position.x = 1.3; bras.add(b1);
  const coude = new THREE.Group(); coude.position.x = 2.6; bras.add(coude);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.9, 0.28), jaune); b2.position.y = -0.95; coude.add(b2);
  const godet = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.75), noir); godet.position.set(0.2, -1.95, 0); coude.add(godet);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { g, tour, bras, coude };
}
function ouvrier(gilet) {
  const g = new THREE.Group(), peau = new THREE.MeshStandardMaterial({ color: 0xc89b7b, roughness: 0.8 });
  const jambes = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.85, 0.24), new THREE.MeshStandardMaterial({ color: 0x2f3a4a })); jambes.position.y = 0.43;
  const buste = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.62, 0.28), new THREE.MeshStandardMaterial({ color: gilet, roughness: 0.6, emissive: gilet, emissiveIntensity: 0.15 })); buste.position.y = 1.17;
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), peau); tete.position.y = 1.62;
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f4f0 })); casque.position.y = 1.66;
  const bras = new THREE.Group(); bras.position.set(0.27, 1.42, 0); const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.6, 0.12), new THREE.MeshStandardMaterial({ color: gilet })); b.position.y = -0.28; bras.add(b);
  const pelle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.1, 0.05), new THREE.MeshStandardMaterial({ color: 0x7a5a3a })); pelle.position.set(0, -0.6, 0.15); pelle.rotation.x = 0.5; bras.add(pelle);
  g.add(jambes, buste, tete, casque, bras); g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { g, bras };
}
function rayures() {   // barrière de chantier pleine : bandes rouges et blanches en biais, bien visibles de loin
  const c = document.createElement("canvas"); c.width = 128; c.height = 64; const x = c.getContext("2d");
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, 128, 64); x.fillStyle = "#e0262e";
  for (let i = -64; i < 160; i += 32) { x.beginPath(); x.moveTo(i, 64); x.lineTo(i + 16, 64); x.lineTo(i + 48, 0); x.lineTo(i + 32, 0); x.closePath(); x.fill(); }
  x.strokeStyle = "#b8b8b4"; x.lineWidth = 4; x.strokeRect(2, 2, 124, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* ---------- au-delà du quartier détaillé : les rues dessinées comme dans le centre ----------
   chaussée en bitume (même grain), trottoirs clairs, bordures en relief ; puis (une fois le réseau des rues prêt)
   marquage au milieu, passages piétons aux carrefours et lampadaires — sur toute la carte. */
function grainBitume(base, amp) {
  const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"), col = new THREE.Color(base);
  const img = x.createImageData(256, 256); let g = 777; const al = () => { g = (g * 1103515245 + 12345) & 0x7fffffff; return g / 0x7fffffff; };
  for (let i = 0; i < 256 * 256; i++) { const n = (al() - 0.5) * amp + (al() < 0.01 ? -10 : 0); img.data[i * 4] = col.r * 255 + n; img.data[i * 4 + 1] = col.g * 255 + n; img.data[i * 4 + 2] = col.b * 255 + n; img.data[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function uvMonde(g, k) { const p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) / k; uv[i * 2 + 1] = p.getZ(i) / k; } g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); return g; }
function dessinerRues(routes) {
  { const g = sol.geometry.clone(); g.rotateX(-Math.PI / 2); uvMonde(g, 6); sol.geometry = g; sol.rotation.x = 0; sol.material.map = grainBitume(CSOL[0], 6); sol.material.color.set(0xffffff); sol.material.needsUpdate = true; }
  const chaussee = [], trottoir = [], bord = [];
  for (const r of routes) { const l = pts(r.p);
    let seg = [];
    const vider = () => { if (seg.length > 1) {
        chaussee.push(...ruban(seg, r.w, 0.125)); if (r.w >= 4) trottoir.push(...ruban(seg, r.w + 4.4, 0.118));
        if (r.w >= 4) for (const sg of [-1, 1]) for (let i = 0; i < seg.length - 1; i++) { const [x1, y1] = seg[i], [x2, y2] = seg[i + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.3) continue;
          const nx = -(y2 - y1) / L * sg * (r.w / 2 + 0.1), ny = (x2 - x1) / L * sg * (r.w / 2 + 0.1), n = Math.ceil(L), ang = Math.atan2(y2 - y1, x2 - x1);
          for (let j = 0; j < n; j++) { const f = (j + 0.5) / n, x = x1 + (x2 - x1) * f + nx, y = y1 + (y2 - y1) * f + ny; if (surAutreRue(x, y, r, -0.3)) continue;
            const b = new THREE.BoxGeometry(L / n + 0.02, 0.15, 0.2); b.rotateY(ang); b.translate(x, 0.195, -y); bord.push(b.toNonIndexed()); } } }
      seg = []; };
    for (let k = 0; k < l.length; k++) { const [x, y] = l[k], dedans = RDETAIL && Math.hypot(x, y) < RDETAIL - 2;
      if (dedans) { if (seg.length) { seg.push(l[k]); vider(); } } else { if (!seg.length && k > 0) seg.push(l[k - 1]); seg.push(l[k]); } }
    vider(); }
  const poser = (arr, mat) => { if (!arr.length) return; const g = mergeGeometries(arr.map(x => x.index ? x.toNonIndexed() : x)); uvMonde(g, 6); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m); };
  poser(trottoir, new THREE.MeshStandardMaterial({ map: grainBitume(CSOL[0], 6), roughness: 1 }));
  poser(chaussee, new THREE.MeshStandardMaterial({ map: grainBitume(CSOL[1], 14), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
  if (bord.length) { const m = new THREE.Mesh(mergeGeometries(bord), new THREE.MeshStandardMaterial({ color: 0xe4ded3, roughness: 0.9 })); m.castShadow = m.receiveShadow = true; scene.add(m); }
}
function habillerRues() {   // une fois le réseau prêt : marquages, passages piétons et lampadaires hors du quartier détaillé
  if (!RESEAU) return; const { aretes, noeuds } = RESEAU, hors = (x, y) => !RDETAIL || Math.hypot(x, y) > RDETAIL + 1;
  const tirets = [], bandes = [], lamp = [], passagesPoses = [];
  const deg = n => n.a.length + (n.bout || 0);
  for (const a of aretes) {
    const libre = s => !((s < 12 && deg(a.n0) >= 3) || (a.L - s < 12 && deg(a.n1) >= 3));
    if (a.w >= 7) for (let s = 4; s < a.L - 3; s += 8) { if (!libre(s)) continue; const q = surArete(a, s); if (!hors(q.x, q.y) || surAutreRue(q.x, q.y, a.src, -1.5)) continue;
      const b = new THREE.BoxGeometry(3, 0.02, 0.15); b.rotateY(Math.atan2(q.ty, q.tx)); b.translate(q.x, 0.135, -q.y); tirets.push(b); }
    let cote = 1;
    for (let s = 10; s < a.L - 6; s += 28) { const q = surArete(a, s); if (!hors(q.x, q.y)) continue; cote = -cote;
      const v = cote * (q.hw + 1.4); lamp.push([q.x - q.ty * v, q.y + q.tx * v, Math.atan2(-cote * q.tx, cote * q.ty)]); }
  }
  const lampOk = ([x, y]) => { const r = surLaRue(x, y, 15); return !(r && r.d < r.w / 2 + 0.4) && !(SOL && cellSol(x, y) === 1) && !passagesPoses.some(([px, py]) => Math.hypot(px - x, py - y) < 4); };
  // passages piétons : sur chaque branche d'un carrefour, à 7 m du centre, sur toute la largeur de la chaussée
  const dansQ = (x, y) => REELS && Math.hypot(x, y) < REELS.r - 10;   // dans le quartier : les vrais passages, pas ceux « à la logique »
  for (const n of noeuds) { if (deg(n) < 3 || !hors(n.x, n.y) || dansQ(n.x, n.y)) continue;
    const large = Math.max(...n.a.map(e => aretes[e].w)) / 2;   // le passage se pose juste après la chaussée de la plus grande rue du carrefour
    for (const e of n.a) { const a = aretes[e], d0 = (a.w / 2 >= large ? Math.max(...n.a.filter(f => f !== e).map(f => aretes[f].w / 2), 3) : large) + 2.2; if (a.L < d0 + 8 || a.w < 5) continue;
      const s = a.n0 === n ? d0 : a.L - d0, q = surArete(a, s), ang = Math.atan2(q.ty, q.tx);
      if (passagesPoses.some(([px, py]) => Math.hypot(px - q.x, py - q.y) < 6)) continue;   // jamais deux passages l'un sur l'autre
      passagesPoses.push([q.x, q.y]);
      for (let v = -q.hw + 0.45; v <= q.hw - 0.3; v += 1) { const zx = q.x - q.ty * v, zy = q.y + q.tx * v; if (surAutreRue(zx, zy, a.src, 0)) continue; const g = new THREE.BoxGeometry(2.6, 0.025, 0.5); g.rotateY(ang); g.translate(q.x - q.ty * v, 0.135, -(q.y + q.tx * v)); bandes.push(g); } } }
  if (REELS) for (const o of REELS.l) { if (o.t !== "crossing" || !dansQ(o.x, o.y)) continue;
    const A = accrocher(o.x, o.y, 9); if (!A) continue; const a = aretes[A.e]; if (a.w < 4) continue;
    const q = surArete(a, A.s), ang = Math.atan2(q.ty, q.tx); if (passagesPoses.some(([px, py]) => Math.hypot(px - q.x, py - q.y) < 4.5)) continue;
    passagesPoses.push([q.x, q.y]); o.q = { ...q, a };
    for (let v = -q.hw + 0.45; v <= q.hw - 0.3; v += 1) { const zx = q.x - q.ty * v, zy = q.y + q.tx * v; if (surAutreRue(zx, zy, a.src, 0)) continue; const g = new THREE.BoxGeometry(2.6, 0.025, 0.5); g.rotateY(ang); g.translate(zx, 0.135, -zy); bandes.push(g); } }
  const blanc = new THREE.MeshStandardMaterial({ color: 0xfafaf7, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });   // toujours au-dessus du bitume, même de loin
  if (tirets.length) scene.add(new THREE.Mesh(mergeGeometries(tirets), blanc));
  if (bandes.length) { const m = new THREE.Mesh(mergeGeometries(bandes), blanc); m.receiveShadow = true; scene.add(m); }
  if (SOL) { SOL.passages = passagesPoses; SOL.zebras = passagesPoses; }
  for (let i = lamp.length - 1; i >= 0; i--) if (!lampOk(lamp[i])) lamp.splice(i, 1);
  if (lamp.length) {
    const o = new THREE.Object3D(), pied = new THREE.CylinderGeometry(0.07, 0.1, 6, 6); pied.translate(0, 3.1, 0); const tete = new THREE.BoxGeometry(0.9, 0.12, 0.3); tete.translate(0.35, 6.05, 0);
    const ip = new THREE.InstancedMesh(pied, new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.6 }), lamp.length), it = new THREE.InstancedMesh(tete, new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffe2a0, emissiveIntensity: 0.6 }), lamp.length);
    lamp.forEach(([x, y, a], i) => { o.position.set(x, 0, -y); o.rotation.set(0, a, 0); o.updateMatrix(); ip.setMatrixAt(i, o.matrix); it.setMatrixAt(i, o.matrix); }); ip.castShadow = true; scene.add(ip, it);
  }
}

/* ---------- les vrais passages piétons, feux et panneaux (OpenStreetMap), gardés sur le téléphone ---------- */
let REELS = null;
async function lireReels(c, r) {
  const k = "jarvis_osm_" + LIEU + "_v1";
  try { const m = JSON.parse(localStorage.getItem(k) || "null"); if (m && m.l && Math.abs(m.lat - c.lat) < 1e-5) return m; } catch (_) { /* rien en mémoire */ }
  const q = `[out:json][timeout:20];node["highway"~"^(crossing|traffic_signals|stop|give_way)$"](around:${Math.round(r)},${c.lat},${c.lon});out;`;
  let j = null;
  for (const srv of ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]) {   // le premier est parfois saturé
    try { const r = await fetch(srv + "?data=" + encodeURIComponent(q), { signal: AbortSignal.timeout(7000) }); if (r.ok) { j = await r.json(); break; } } catch (_) { /* serveur suivant */ } }
  if (!j) throw new Error("OpenStreetMap ne répond pas");
  const m = { r, lat: c.lat, l: (j.elements || []).map(e => { const [x, y] = local(e.lat, e.lon, c); return { x, y, t: e.tags.highway }; }) };
  try { localStorage.setItem(k, JSON.stringify(m)); } catch (_) { /* plein : tant pis */ }
  return m;
}
function texturePanneau(dessin) { const c = document.createElement("canvas"); c.width = c.height = 128; dessin(c.getContext("2d")); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const DESSINS = {
  stop: x => { x.fillStyle = "#c8202a"; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 6.2832; x.lineTo(64 + Math.cos(a) * 60, 64 + Math.sin(a) * 60); } x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 5; x.stroke();
    x.fillStyle = "#fff"; x.font = "900 38px Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("STOP", 64, 66); },
  give_way: x => { x.fillStyle = "#c8202a"; x.beginPath(); x.moveTo(6, 14); x.lineTo(122, 14); x.lineTo(64, 120); x.fill(); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(30, 28); x.lineTo(98, 28); x.lineTo(64, 92); x.fill(); },
  crossing: x => { x.fillStyle = "#1f5fb5"; x.fillRect(4, 4, 120, 120); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(64, 14); x.lineTo(118, 112); x.lineTo(10, 112); x.fill();
    x.fillStyle = "#111"; x.fillRect(30, 92, 68, 8); x.beginPath(); x.arc(64, 46, 7, 0, 6.3); x.fill(); x.fillRect(60, 54, 8, 24); x.fillRect(52, 76, 7, 16); x.fillRect(69, 76, 7, 16); },
  traffic_signals: x => { x.fillStyle = "#23262b"; x.fillRect(34, 0, 60, 128); for (const [y, c] of [[22, "#ff3b30"], [64, "#ffb020"], [106, "#2bd15f"]]) { x.fillStyle = c; x.beginPath(); x.arc(64, y, 17, 0, 6.3); x.fill(); } },
};
function poserPanneaux() {
  if (!REELS || !RESEAU) return; const mats = {}, faces = {}, mats0 = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.6 }), dos = [], poteaux = [];
  const deja = [];
  for (const o of REELS.l) {
    let q = o.q; if (!q) { const A = accrocher(o.x, o.y, 9); if (!A) continue; const a = RESEAU.aretes[A.e]; q = { ...surArete(a, A.s), a }; }
    if (!DESSINS[o.t] || deja.some(([x, y, t]) => t === o.t && Math.hypot(x - q.x, y - q.y) < 8)) continue; deja.push([q.x, q.y, o.t]);
    // le poteau au bord du trottoir, côté droit de la rue (sinon l'autre côté s'il tombe sur une autre chaussée)
    let px = 0, py = 0; for (const sg of [1, -1]) { px = q.x + q.ty * sg * (q.hw + 0.8); py = q.y - q.tx * sg * (q.hw + 0.8); const r = surLaRue(px, py, 12); if (!r || r.d > r.w / 2 + 0.4) break; }
    const feu = o.t === "traffic_signals", h = feu ? 3.2 : 2.3, s = feu ? 0.42 : 0.62, ang = Math.atan2(q.ty, q.tx);
    const p = new THREE.CylinderGeometry(0.05, 0.05, h, 6); p.translate(px, h / 2 + 0.12, -py); poteaux.push(p);
    const f = new THREE.PlaneGeometry(feu ? s : s, feu ? s * 2.1 : s); f.rotateY(ang - Math.PI / 2); f.translate(px - q.tx * 0.07, h + 0.12 - (feu ? s * 1.05 : s / 2) + 0.05, -(py - q.ty * 0.07)); (faces[o.t] || (faces[o.t] = [])).push(f);
    const d = new THREE.BoxGeometry(0.04, feu ? s * 2.1 : s, feu ? s : s); d.rotateY(ang); d.translate(px - q.tx * 0.02, h + 0.12 - (feu ? s * 1.05 : s / 2) + 0.05, -(py - q.ty * 0.02)); dos.push(d);
  }
  if (poteaux.length) { const m = new THREE.Mesh(mergeGeometries(poteaux), mats0); m.castShadow = true; scene.add(m); }
  if (dos.length) scene.add(new THREE.Mesh(mergeGeometries(dos), mats0));
  for (const [t, l] of Object.entries(faces)) { const tx = texturePanneau(DESSINS[t]);
    scene.add(new THREE.Mesh(mergeGeometries(l), new THREE.MeshBasicMaterial({ map: tx, transparent: true, alphaTest: 0.3, toneMapped: false }))); }
}

/* ---------- le réseau des rues : la ligne directrice de tout ce qui bouge ----------
   Chaque rue de la carte devient un « fil » échantillonné tous les 2 m, recentré sur la vraie chaussée dessinée
   (dans le quartier détaillé), avec sa demi-largeur. Les voitures, les bus et les chantiers suivent ces fils. */
let RESEAU = null;
function construireReseau(routes) {
  const aretes = [], noeuds = [], gN = new Map(), gS = new Map();
  const noeud = (x, y) => {
    const ix = Math.floor(x / 4), iy = Math.floor(y / 4);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of gN.get((ix + i) + "|" + (iy + j)) || []) if (Math.hypot(n.x - x, n.y - y) < 1.5) return n;
    const n = { x, y, a: [], id: noeuds.length }; noeuds.push(n); const k = ix + "|" + iy; (gN.get(k) || gN.set(k, []).get(k)).push(n); return n;
  };
  for (const r of routes) {
    const l = pts(r.p); if (l.length < 2) continue;
    if (r.w < 4) { if (l.length <= 12) { noeud(l[0][0], l[0][1]).bout = (noeud(l[0][0], l[0][1]).bout || 0) + 1; const f = l[l.length - 1]; noeud(f[0], f[1]).bout = (noeud(f[0], f[1]).bout || 0) + 1; } continue; }   // petites rues : pas de circulation, mais elles font des carrefours
    if (!l.some(([x, y]) => x * x + y * y < 650 * 650)) continue;
    const P = []; let t0 = 0;
    for (let i = 0; i < l.length - 1; i++) { const [x1, y1] = l[i], [x2, y2] = l[i + 1], L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.01) continue;
      let t = t0; for (; t < L; t += 2) P.push([x1 + (x2 - x1) * t / L, y1 + (y2 - y1) * t / L]); t0 = t - L; }
    const fin = l[l.length - 1]; if (P.length && Math.hypot(P[P.length - 1][0] - fin[0], P[P.length - 1][1] - fin[1]) < 0.8) P.pop(); P.push(fin.slice());
    if (P.length < 2) continue;
    const n = P.length, c = new Float32Array(n), hw = new Float32Array(n).fill(r.w / 2), T = [];
    for (let k = 0; k < n; k++) { const a = P[Math.max(0, k - 1)], b = P[Math.min(n - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; T.push([(b[0] - a[0]) / L, (b[1] - a[1]) / L]); }
    // recentrage sur la chaussée réellement dessinée (bordures du Grand Lyon) : on cherche, en travers, la bande de chaussée qui contient l'axe
    if (SOL) for (let k = 0; k < n; k++) { const [x, y] = P[k], nx = -T[k][1], ny = T[k][0]; if (Math.hypot(x, y) > RDETAIL - 4) continue;
      let best = null, a = null; const lim = r.w + 3;
      for (let v = -lim; v <= lim + 0.01; v += 0.4) { const dedans = cellSol(x + nx * v, y + ny * v) === 1;
        if (dedans && a === null) a = v; if ((!dedans || v + 0.4 > lim) && a !== null) { const b = dedans ? v : v - 0.4, d = Math.max(0, a - 0, 0 - b); if (b - a >= 2.8 && (!best || d < best.d)) best = { a, b, d }; a = null; } }
      if (best && best.d < 2.5) { c[k] = (best.a + best.b) / 2; hw[k] = (best.b - best.a) / 2; } }
    const lisse = (f) => { const g = f.slice(); for (let k = 0; k < n; k++) { let s = 0, m = 0; for (let j = Math.max(0, k - 3); j <= Math.min(n - 1, k + 3); j++) { s += f[j]; m++; } g[k] = s / m; } return g; };
    const cc = lisse(c), hh = lisse(hw);
    const p = P.map(([x, y], k) => [x - T[k][1] * cc[k], y + T[k][0] * cc[k]]);
    const cum = [0]; for (let k = 1; k < n; k++) cum.push(cum[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
    const a = { src: r, p, cum, hw: hh, w: r.w, nom: r.n || "", L: cum[n - 1], ferme: new Int8Array(n), n0: noeud(l[0][0], l[0][1]), n1: noeud(fin[0], fin[1]), id: aretes.length };
    if (a.L < 1) continue;
    a.n0.a.push(a.id); a.n1.a.push(a.id); aretes.push(a);
    for (let k = 0; k < n; k++) { const key = Math.floor(p[k][0] / 20) + "|" + Math.floor(p[k][1] / 20); (gS.get(key) || gS.set(key, []).get(key)).push([a.id, k]); }
  }
  return { aretes, noeuds, gS };
}
function surArete(a, s) {   // position, direction et demi-largeur à la distance s le long d'une rue
  s = Math.max(0, Math.min(a.L, s)); const n = a.p.length;
  let k = Math.min(n - 2, Math.max(0, Math.floor(s / 2))); while (k > 0 && a.cum[k] > s) k--; while (k < n - 2 && a.cum[k + 1] < s) k++;
  const L = (a.cum[k + 1] - a.cum[k]) || 1, f = Math.max(0, Math.min(1, (s - a.cum[k]) / L)), [x1, y1] = a.p[k], [x2, y2] = a.p[k + 1];
  return { x: x1 + (x2 - x1) * f, y: y1 + (y2 - y1) * f, tx: (x2 - x1) / L, ty: (y2 - y1) / L, k, hw: a.hw[k] + (a.hw[k + 1] - a.hw[k]) * f };
}
function accrocher(x, y, max = 25) {   // le point de rue le plus proche
  if (!RESEAU) return null; let best = null;
  const r = Math.ceil(max / 20), ix = Math.floor(x / 20), iy = Math.floor(y / 20);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const [e, k] of RESEAU.gS.get((ix + i) + "|" + (iy + j)) || []) {
    const a = RESEAU.aretes[e], [px, py] = a.p[k], d = Math.hypot(px - x, py - y); if (d < max && (!best || d < best.d)) best = { e, k, d }; }
  if (!best) return null;
  const a = RESEAU.aretes[best.e], k = best.k, k2 = k < a.p.length - 1 ? k + 1 : k - 1, [x1, y1] = a.p[Math.min(k, k2)], [x2, y2] = a.p[Math.max(k, k2)];
  const L = Math.hypot(x2 - x1, y2 - y1) || 1, f = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / (L * L)));
  return { e: best.e, s: a.cum[Math.min(k, k2)] + f * L, d: best.d };
}
function troncon(a, s0, s1) {   // les points d'une rue entre s0 et s1, dans le sens du trajet
  const out = [], q = surArete(a, s0); out.push([q.x, q.y, q.hw]);
  if (s1 > s0) { for (let k = 0; k < a.p.length; k++) if (a.cum[k] > s0 && a.cum[k] < s1) out.push([a.p[k][0], a.p[k][1], a.hw[k]]); }
  else { for (let k = a.p.length - 1; k >= 0; k--) if (a.cum[k] < s0 && a.cum[k] > s1) out.push([a.p[k][0], a.p[k][1], a.hw[k]]); }
  const r = surArete(a, s1); out.push([r.x, r.y, r.hw]); return out;
}
function cheminRue(A, B) {   // le plus court chemin par les rues, de A à B (points accrochés)
  const { aretes, noeuds } = RESEAU, ea = aretes[A.e], eb = aretes[B.e];
  if (A.e === B.e) return troncon(ea, A.s, B.s);
  const dist = new Map(), prev = new Map(), ouverts = new Set();
  const poser = (n, d, pr) => { if (!dist.has(n.id) || d < dist.get(n.id)) { dist.set(n.id, d); prev.set(n.id, pr); ouverts.add(n); } };
  poser(ea.n0, A.s, null); poser(ea.n1, ea.L - A.s, null);
  const fini = new Set();
  while (ouverts.size) { let n = null; for (const o of ouverts) if (!n || dist.get(o.id) < dist.get(n.id)) n = o; ouverts.delete(n); fini.add(n.id);
    const d = dist.get(n.id); if (d > 900) break;
    for (const e of n.a) { if (e === A.e) continue; const a = aretes[e], m = a.n0 === n ? a.n1 : a.n0; if (fini.has(m.id)) continue; poser(m, d + a.L, { n, e }); } }
  const c0 = dist.has(eb.n0.id) ? dist.get(eb.n0.id) + B.s : Infinity, c1 = dist.has(eb.n1.id) ? dist.get(eb.n1.id) + eb.L - B.s : Infinity;
  if (!Number.isFinite(Math.min(c0, c1))) return null;
  const entree = c0 <= c1 ? eb.n0 : eb.n1, seq = []; let n = entree;
  while (prev.get(n.id)) { const pr = prev.get(n.id); seq.unshift({ e: pr.e, de: pr.n }); n = pr.n; }
  const depart = n, out = troncon(ea, A.s, depart === ea.n0 ? 0 : ea.L);
  for (const { e, de } of seq) { const a = aretes[e]; out.push(...troncon(a, de === a.n0 ? 0 : a.L, de === a.n0 ? a.L : 0).slice(1)); }
  out.push(...troncon(eb, entree === eb.n0 ? 0 : eb.L, B.s).slice(1));
  return out;
}
// un trajet : points + longueurs cumulées ; position et direction à la distance d, décalé sur la voie de droite
function trajet(pts) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, L: cum[cum.length - 1] }; }
function surTrajet(tr, d, voie) {
  const { pts: P, cum } = tr; if (P.length === 1) return { x: P[0][0], y: P[0][1], tx: 0, ty: 0 };
  d = Math.max(0, Math.min(tr.L, d)); let i = 0; while (i < P.length - 2 && cum[i + 1] < d) i++;
  const L = (cum[i + 1] - cum[i]) || 1, f = (d - cum[i]) / L, x = P[i][0] + (P[i + 1][0] - P[i][0]) * f, y = P[i][1] + (P[i + 1][1] - P[i][1]) * f;
  // direction lissée (on regarde 3 m devant et derrière) : pas de virage sec, pas de « patinage »
  const av = pointA(tr, d + 3), ar = pointA(tr, d - 3); let tx = av[0] - ar[0], ty = av[1] - ar[1]; const n = Math.hypot(tx, ty) || 1; tx /= n; ty /= n;
  const hw = P[i][2] || 3, dec = voie != null ? voie : (hw >= 2.6 ? Math.min(hw / 2, 3.2) : 0);
  return { x: x + ty * dec, y: y - tx * dec, tx, ty };
}
function pointA(tr, d) { const { pts: P, cum } = tr; d = Math.max(0, Math.min(tr.L, d)); let i = 0; while (i < P.length - 2 && cum[i + 1] < d) i++; const L = (cum[i + 1] - cum[i]) || 1, f = (d - cum[i]) / L; return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; }

/* ---------- la circulation : des voitures qui roulent sur la voie de droite, qui suivent les rues,
   ralentissent aux chantiers (et passent sur l'autre voie si la leur est fermée), et gardent leurs distances ---------- */
const VOITURES = [];
function lancerCirculation() {
  if (!RESEAU) return; const { aretes, noeuds } = RESEAU;
  // grands axes partout ; petites rues seulement hors du quartier détaillé (là où il y a des voitures garées, on n'en fait pas rouler)
  const ok = aretes.map(a => a.w >= 9 || (a.w >= 5 && a.p.every(([x, y]) => Math.hypot(x, y) > RCALME + 5)));
  const pool = aretes.filter((a, i) => ok[i] && a.p.some(([x, y]) => Math.hypot(x, y) < 650));
  const total = pool.reduce((s, a) => s + a.L * (a.w >= 9 ? 2 : 0.6), 0), nb = Math.min(110, Math.round(total / 45));
  if (!nb) return;
  let graine = 4242; const alea = () => { graine = (graine * 1103515245 + 12345) & 0x7fffffff; return graine / 0x7fffffff; };
  const tire = () => { let r = alea() * total; for (const a of pool) { r -= a.L * (a.w >= 9 ? 2 : 0.6); if (r <= 0) return a; } return pool[pool.length - 1]; };
  const teintes = [0xf4f2ee, 0x2e3237, 0x9aa1a8, 0x6f7b86, 0xb8442f, 0x2f4d6e, 0xd9d4c7, 0x55606a, 0x8a1f2b, 0xe9e4d6];
  for (let i = 0; i < nb; i++) { const a = tire(); VOITURES.push({ e: a.id, s: alea() * a.L, dir: alea() < 0.5 ? 1 : -1, v: 6, vmax: (a.w >= 9 ? 11 : 8) * (0.85 + alea() * 0.3), off: null, x: 0, y: 0, ang: 0 }); }
  const caisse = new THREE.BoxGeometry(4.2, 0.78, 1.8); caisse.translate(0, 0.62, 0);
  const toit = new THREE.BoxGeometry(2.2, 0.55, 1.58); toit.translate(-0.25, 1.27, 0);
  const feux = new THREE.BoxGeometry(0.06, 0.16, 1.5); feux.translate(-2.12, 0.78, 0);
  const phares = new THREE.BoxGeometry(0.06, 0.14, 1.4); phares.translate(2.12, 0.72, 0);
  const ic = new THREE.InstancedMesh(caisse, new THREE.MeshStandardMaterial({ roughness: 0.4 }), nb);
  const it = new THREE.InstancedMesh(toit, new THREE.MeshStandardMaterial({ color: 0x27303a, roughness: 0.2 }), nb);
  const ifx = new THREE.InstancedMesh(feux, new THREE.MeshStandardMaterial({ color: 0xff2a2a, emissive: 0xff2a2a, emissiveIntensity: 1.2 }), nb);
  const iph = new THREE.InstancedMesh(phares, new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff2c8, emissiveIntensity: 0.8 }), nb);
  const col = new THREE.Color(); for (let i = 0; i < nb; i++) { col.setHex(teintes[Math.floor(alea() * teintes.length)]); ic.setColorAt(i, col); }
  for (const m of [ic, it, ifx, iph]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; }
  ic.castShadow = true; scene.add(ic, it, ifx, iph);
  const o = new THREE.Object3D(); let avant = null;
  ANIMS.push(t => {
    const dt = avant == null ? 0 : Math.min(0.1, (t - avant) / 1000); avant = t;
    // distances de sécurité : chaque voiture regarde celle de devant (même rue, même sens) et ralentit en douceur,
    // au lieu d'être recollée d'un coup derrière elle (c'est ce qui faisait les à-coups)
    const files = new Map(); for (const c of VOITURES) { c.gap = 1e9; const k = c.e + (c.dir > 0 ? "+" : "-"); (files.get(k) || files.set(k, []).get(k)).push(c); }
    for (const [, f] of files) { f.sort((p, q) => (q.s - p.s) * q.dir); for (let i = 1; i < f.length; i++) f[i].gap = (f[i - 1].s - f[i].s) * f[i].dir; }
    for (const c of VOITURES) {
      let a = aretes[c.e], q = surArete(a, c.s);
      const cote = c.dir > 0 ? -1 : 1, ferme = a.ferme[q.k];   // ma voie (côté droit) est-elle fermée par un chantier ?
      const lent = a.lent ? a.lent[q.k] : 0;   // un bouchon signalé par TomTom à cet endroit
      let cible = ferme === cote ? 2.5 : ferme ? 4 : lent ? Math.min(c.vmax, lent) : c.vmax;
      if (c.gap < 40) cible = Math.min(cible, Math.max(0, (c.gap - 7) * 0.7));
      c.v += Math.max(-7 * dt, Math.min(2.5 * dt, cible - c.v)); if (c.v < 0) c.v = 0;
      c.s += c.v * dt * c.dir;
      if (c.s < 0 || c.s > a.L) {   // bout de la rue : on continue sur une autre rue du carrefour (jamais demi-tour sauf impasse)
        const n = c.dir > 0 ? a.n1 : a.n0, reste = c.dir > 0 ? c.s - a.L : -c.s, choix = n.a.filter(e => e !== c.e && ok[e]);
        if (choix.length) { const e = choix[Math.floor(alea() * choix.length)], b = aretes[e]; c.e = e; c.dir = b.n0 === n ? 1 : -1; c.s = c.dir > 0 ? reste : b.L - reste; }
        else { c.dir = -c.dir; c.s = Math.max(0, Math.min(a.L, c.s)); }
        a = aretes[c.e];
      }
    }
    VOITURES.forEach((c, i) => {
      const a = aretes[c.e], q = surArete(a, c.s), cote = c.dir > 0 ? -1 : 1, ferme = a.ferme[q.k];
      const voie = Math.min(q.hw / 2, 3.2) * (ferme === cote ? -0.6 : 1);
      c.off = c.off == null ? voie : c.off + (voie - c.off) * Math.min(1, dt * 1.5);
      // direction lissée : on vise un point 4 m devant (les virages s'arrondissent, la voiture ne pivote plus sur place)
      const qa = surArete(a, c.s + 4 * c.dir), qb = surArete(a, c.s - 2 * c.dir);
      let tx = (qa.x - qb.x) * c.dir, ty = (qa.y - qb.y) * c.dir; const nl = Math.hypot(tx, ty); if (nl > 0.01) { tx /= nl; ty /= nl; } else { tx = q.tx * c.dir; ty = q.ty * c.dir; }
      const x = q.x + q.ty * c.dir * c.off, y = q.y - q.tx * c.dir * c.off;
      if (c.px == null) { c.px = x; c.py = y; } const lis = 1 - Math.exp(-dt * 12); c.px += (x - c.px) * lis; c.py += (y - c.py) * lis;   // aucun saut de position, même au carrefour
      c.x = c.px; c.y = c.py;
      const ang = Math.atan2(ty, tx); let d = ang - c.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); c.ang += d * (1 - Math.exp(-dt * 7));
      o.position.set(c.px, 0.12, -c.py); o.rotation.set(0, c.ang, 0); o.updateMatrix();
      ic.setMatrixAt(i, o.matrix); it.setMatrixAt(i, o.matrix); ifx.setMatrixAt(i, o.matrix); iph.setMatrixAt(i, o.matrix);
    });
    for (const m of [ic, it, ifx, iph]) m.instanceMatrix.needsUpdate = true;
  });
}

/* ---------- les chantiers : on prend l'info du Grand Lyon (où, jusqu'à quand, quelle gêne)
   et on simule le chantier SUR la rue de la carte : une voie fermée tout du long, barrières sur la ligne du milieu,
   barrières en travers aux deux bouts, rien sur les carrefours (on laisse 9 m libres), trottoirs jamais touchés. ---------- */
function poserChantiers(liste) {
  if (!RESEAU) return null; const { aretes } = RESEAU;
  const zones = [];
  for (const c of liste.filter(c => c.en_cours)) for (const f of c.l) { const p = pts(f); if (p.length < 4) continue;
    let b = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of p) b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]; zones.push({ c, p, b }); }
  const dans = (x, y) => { for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (x < z.b[0] || y < z.b[1] || x > z.b[2] || y > z.b[3]) continue; if (dansPoly(x, y, z.p)) return i; } return -1; };
  const libre = (a, s) => { const q = surArete(a, s);
    if ((s < 10 && a.n0.a.length + (a.n0.bout || 0) >= 3) || (a.L - s < 10 && a.n1.a.length + (a.n1.bout || 0) >= 3)) return false;
    return !(SOL && (SOL.zebras || SOL.passages || []).some(([px, py]) => Math.hypot(px - q.x, py - q.y) < 7.5)); };
  const runs = [];
  for (const a of aretes) {
    if (a.w < 5) continue;
    const n = a.p.length, z = new Int16Array(n).fill(-1), g = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const q = surArete(a, a.cum[k]), nx = -q.ty, ny = q.tx, [x, y] = a.p[k];
      if (!libre(a, a.cum[k])) continue;   // carrefours et passages piétons restent libres
      const zl = dans(x + nx * q.hw / 2, y + ny * q.hw / 2), zr = dans(x - nx * q.hw / 2, y - ny * q.hw / 2), zc = dans(x, y);
      const zi = zc >= 0 ? zc : zl >= 0 ? zl : zr; if (zi < 0) continue; z[k] = zi; g[k] = (zl >= 0 ? 1 : 0) - (zr >= 0 ? 1 : 0);
    }
    for (let k = 0; k < n;) { if (z[k] < 0) { k++; continue; } let j = k; let gg = 0; while (j < n && z[j] === z[k]) { gg += g[j]; j++; }
      if (a.cum[j - 1] - a.cum[k] >= 12) { let cote = gg > 0 ? 1 : gg < 0 ? -1 : (a.id % 2 ? 1 : -1);
        // devant chez toi, les travaux sont de ton côté de la rue (en bas de ton immeuble), pas en face
        if (maisonCentre && LIEU === "maison") { const q = surArete(a, a.cum[(k + j) >> 1]); if (Math.hypot(q.x - maisonCentre[0], q.y - maisonCentre[1]) < 170) cote = ((maisonCentre[0] - q.x) * -q.ty + (maisonCentre[1] - q.y) * q.tx) >= 0 ? 1 : -1; }
        for (let m = k; m < j; m++) a.ferme[m] = cote;
        runs.push({ a, s0: a.cum[k], s1: a.cum[j - 1], cote, zone: zones[z[k]], d: Math.hypot(...a.p[(k + j) >> 1]) }); }
      k = j; }
  }
  runs.sort((p, q) => p.d - q.d);
  const barr = [], fins = [], cones = [], ateliers = [], Y = 0.14, etiquetees = new Set();
  const lat = (a, s, v) => { const q = surArete(a, s); return [q.x - q.ty * v, q.y + q.tx * v, Math.atan2(q.ty, q.tx), q.hw]; };   // v > 0 : à gauche de l'axe
  for (const r of runs) {
    const { a, s0, s1, cote } = r; if (barr.length > 2500) break;
    // barrières sur la ligne du milieu, tout du long, en suivant la courbe de la rue
    for (let s = s0 + 1; s <= s1 - 0.9; s += 2.1) { const [x, y, ang] = lat(a, s, cote * 0.35); barr.push([x, y, ang]); }
    // en travers aux deux bouts, jusqu'au bord du trottoir ; gyrophare au coin ; cônes en biais devant
    for (const [s, sens] of [[s0, -1], [s1, 1]]) { const hw = surArete(a, s).hw, n = Math.max(1, Math.round((hw - 0.7) / 2.1));
      for (let i = 0; i < n; i++) { const v = cote * (0.35 + (hw - 0.75) * (i + 0.5) / n), [x, y, ang] = lat(a, s, v); barr.push([x, y, ang + Math.PI / 2]); }
      const [fx, fy] = lat(a, s, cote * 0.35); fins.push([fx, fy]);
      for (let i = 1; i <= 4; i++) { const ss = s + sens * i * 2.4; if (ss < 0 || ss > a.L || !libre(a, ss)) break; const [x, y] = lat(a, ss, cote * (0.35 + (hw - 0.8) * (1 - i / 5))); cones.push([x, y]); } }
    // les ateliers : sur la voie fermée, tous les ~90 m, jamais deux trop près
    for (let s = s0 + 11; s <= s1 - 11 && ateliers.length < 10; s += 90) {
      const [x, y, ang, hw] = lat(a, s, cote * (surArete(a, s).hw / 2 + 0.15)); if (ateliers.some(t => Math.hypot(t.x - x, t.y - y) < 70)) continue;
      ateliers.push({ x, y, ang, hw, a, s, cote, zone: r.zone, r });
    }
    // panneau « travaux » sur le trottoir, 15 m avant le chantier, face aux voitures qui arrivent sur la voie fermée
    { const sp = cote < 0 ? s0 - 15 : s1 + 15; if (sp > 0 && sp < a.L) { const [x, y, ang, hw] = lat(a, sp, cote * (surArete(a, sp).hw + 0.7)); r.panneau = [x, y, ang]; } }
  }
  const o = new THREE.Object3D();
  if (barr.length) {
    const panneau = new THREE.BoxGeometry(2.0, 1.0, 0.22); panneau.translate(0, 0.75, 0);
    const pied = new THREE.BoxGeometry(0.3, 0.25, 0.9); pied.translate(-0.8, 0.12, 0); const pied2 = pied.clone(); pied2.translate(1.6, 0, 0);
    const ip = new THREE.InstancedMesh(panneau, new THREE.MeshStandardMaterial({ map: rayures(), roughness: 0.6 }), barr.length);
    const ie = new THREE.InstancedMesh(mergeGeometries([pied, pied2]), new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.8 }), barr.length);
    barr.forEach(([x, y, a], i) => { o.position.set(x, Y, -y); o.rotation.set(0, a, 0); o.updateMatrix(); ip.setMatrixAt(i, o.matrix); ie.setMatrixAt(i, o.matrix); });
    ip.castShadow = ie.castShadow = true; scene.add(ip, ie);
  }
  if (fins.length) {
    const feu = new THREE.MeshStandardMaterial({ color: 0xffa21a, emissive: 0xff8a00, emissiveIntensity: 1.5 });
    const g = new THREE.SphereGeometry(0.28, 12, 8); g.translate(0, 1.55, 0); const im = new THREE.InstancedMesh(g, feu, fins.length);
    fins.forEach(([x, y], i) => { o.position.set(x, Y, -y); o.rotation.set(0, 0, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); scene.add(im);
    ANIMS.push(t => { feu.emissiveIntensity = (Math.floor(t / 450) % 2) ? 2.2 : 0.2; });
  }
  if (cones.length) {
    const cg = new THREE.ConeGeometry(0.32, 0.85, 10); cg.translate(0, 0.45, 0); const bg = new THREE.CylinderGeometry(0.2, 0.25, 0.14, 10); bg.translate(0, 0.5, 0);
    const ic = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0xf06a1d, roughness: 0.6, emissive: 0xf06a1d, emissiveIntensity: 0.15 }), cones.length);
    const ib = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: 0xf6f6f2 }), cones.length);
    cones.forEach(([x, y], i) => { o.position.set(x, Y, -y); o.rotation.set(0, 0, 0); o.updateMatrix(); ic.setMatrixAt(i, o.matrix); ib.setMatrixAt(i, o.matrix); }); ic.castShadow = true; scene.add(ic, ib);
  }
  const triangle = new THREE.MeshStandardMaterial({ map: panneauTravaux(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
  const blancM = new THREE.MeshStandardMaterial({ color: 0xf6f6f2 });
  for (const r of runs) if (r.panneau) { const [x, y, ang] = r.panneau;
    const pan = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), triangle); pan.position.set(x, Y + 1.9, -y); pan.rotation.y = ang + Math.PI / 2; scene.add(pan);
    const c = r.zone.c, fin = c.fin ? "jusqu'au " + c.fin.slice(8, 10) + "/" + c.fin.slice(5, 7) : ""; TAPS.push({ o: pan, titre: "🚧 Travaux", sous: [c.gene || "Circulation perturbée", fin].filter(Boolean).join(" · ") });
    const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 6), blancM); mat.position.set(x, Y + 0.65, -y); scene.add(mat); }
  ateliers.forEach((at, k) => {
    const { a, s, cote } = at, grp = new THREE.Group(); scene.add(grp);
    const pose = (obj, ds, v, rot = 0, h = 0) => { const [x, y, ang] = lat(a, s + ds, v); obj.position.set(x, Y + h, -y); obj.rotation.y = ang + rot; grp.add(obj); };
    const vc = cote * (at.hw / 2 + 0.15);
    pose(new THREE.Mesh(new THREE.BoxGeometry(7, 0.08, Math.max(1.6, at.hw - 1.4)), new THREE.MeshStandardMaterial({ color: 0x6b5340, roughness: 1 })), 1, vc, 0, 0.03);
    pose(new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.3, 9), new THREE.MeshStandardMaterial({ color: 0x8a6c50, roughness: 1, flatShading: true })), 7, vc, 0, 0.65);
    const pel = pelleteuse(); pel.g.scale.setScalar(1.3); pose(pel.g, -5.5, vc, 0);
    const dec = k * 1.7;
    ANIMS.push(t => { const u = t / 1000 + dec, c = (Math.sin(u * 0.7) + 1) / 2;
      pel.tour.rotation.y = -0.1 + 0.5 * Math.max(0, Math.sin(u * 0.35)); pel.bras.rotation.z = 0.15 - 0.35 * c; pel.coude.rotation.z = -0.25 + 0.55 * c; });
    const o1 = ouvrier(0xf06a1d); o1.g.scale.setScalar(1.5); pose(o1.g, 2, vc + cote * 0.4, Math.PI / 2);
    const o2 = ouvrier(0xf2c100); o2.g.scale.setScalar(1.5); pose(o2.g, 4.5, cote * 1.0, -Math.PI / 2);
    ANIMS.push(t => { o1.bras.rotation.x = -0.6 + 0.6 * Math.sin(t / 420 + dec); });
    ANIMS.push(t => { o2.bras.rotation.z = 2.2 + 0.5 * Math.sin(t / 260 + dec); });
  });
  return { troncons: runs.length, barrieres: barr.length, ateliers: ateliers.map(t => [Math.round(t.x), Math.round(t.y)]) };
}

/* ---------- les lieux de Jarvis, posés sur la vraie carte ----------
   Les vrais endroits quand ils sont dans le quartier (adresses trouvées sur internet), sinon un lieu « imaginé »
   choisi avec logique : un bâtiment de commerces et services proche de chez toi. Toucher un lieu : la caméra y vole. */
const LIEUX_CARTE = {
  maison: [
    { id: "home", e: "🏠", n: "Chez toi", c: "#e9a23b", ici: true, sous: "Ton immeuble" },
    { id: "garage", e: "🚗", n: "Ta voiture", c: "#8f84c2", garage: true, sous: "Ta DS5, au garage de l'immeuble" },
    { id: "banque", e: "💶", n: "Ton argent", c: "#d9b52c", imagine: true, sous: "Ta banque" },
    { id: "medecin", e: "🍼", n: "Le bébé", c: "#4fae7c", imagine: true, sous: "Le bébé" },
    { id: "clinique", e: "🩺", n: "Ta santé", c: "#e2675c", imagine: true, sous: "MédinLyon" },
    { id: "mairie", e: "🪪", n: "Tes papiers", c: "#c99a52", imagine: true, sous: "Lieu imaginé" },
    { id: "impots", e: "🏛️", n: "Impôts et amendes", c: "#5b7fae", imagine: true, sous: "Lieu imaginé" },
    { id: "orange", e: "📱", n: "Abonnements", c: "#f07a1e", imagine: true, sous: "Lieu imaginé · tes 2 contrats Orange" },
    { id: "energie", e: "⚡", n: "Gaz et électricité", c: "#7bb33a", imagine: true, sous: "Lieu imaginé · Plenitude" },
    { id: "usine", e: "🏭", n: "Ton travail", c: "#8a6d52", sous: "Ton travail", aller: "usine" },
  ],
  usine: [
    { id: "usine", e: "🏭", n: "Ton travail", c: "#8a6d52", ici: true, sous: "Ton travail" },
    { id: "home", e: "🏠", n: "Chez toi", c: "#e9a23b", sous: "Chez toi", aller: "maison" },
  ],
};
// les vraies adresses et positions viennent du coffre (ll = position réelle, loin = lieu de l'autre quartier)
for (const q of ["maison", "usine"]) for (const L of LIEUX_CARTE[q]) { const p = PERSO.lieux && PERSO.lieux[q] && PERSO.lieux[q][L.id]; if (p) { Object.assign(L, p); if (p.ll) L.imagine = false; } }
let BATS = [];   // les bâtiments de la carte (rempli par construireQuartier)
const PINS = [];
function poserLieux() {
  const pris = new Set(), cible = [];
  const batiPres = (x, y, max = 45) => { let best = null, bd = max; for (const b of BATS) { if (dansPoly(x, y, b.pp)) return b; for (const [px, py] of b.pp) { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = b; } } } return best; };
  const centreDe = b => {   // le vrai centre de la forme (et toujours À L'INTÉRIEUR du bâtiment, même en L)
    const p = b.pp; let A = 0, cx = 0, cy = 0; for (let i = 0; i < p.length - 1; i++) { const [x1, y1] = p[i], [x2, y2] = p[i + 1], k = x1 * y2 - x2 * y1; A += k; cx += (x1 + x2) * k; cy += (y1 + y2) * k; }
    let c = A ? [cx / (3 * A), cy / (3 * A)] : p[0]; if (dansPoly(c[0], c[1], p)) return c;
    let best = p[0], bd = 1e9; const [x0, y0, x1, y1] = p.reduce((a, [x, y]) => [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)], [1e9, 1e9, -1e9, -1e9]);
    for (let x = x0; x <= x1; x += 1.5) for (let y = y0; y <= y1; y += 1.5) if (dansPoly(x, y, p)) { const d = Math.hypot(x - c[0], y - c[1]); if (d < bd) { bd = d; best = [x, y]; } } return best; };
  // les lieux imaginés : des bâtiments de commerces et services, ni trop près ni trop loin, bien répartis
  const candidats = BATS.filter(b => /commercial|service/i.test(b.u || "") && aireDe(b.pp) > 140).map(b => ({ b, c: centreDe(b) }))
    .filter(({ c }) => { const d = Math.hypot(...c); return d > 90 && d < 480; }).sort((p, q) => Math.hypot(...p.c) - Math.hypot(...q.c));
  for (const L of LIEUX_CARTE[LIEU]) {
    let b = null, x = 0, y = 0, h = 0;
    if (L.ici && LIEU === "usine") {   // l'adresse de l'usine tombe sur l'entrée, côté rue : le site, c'est le plus grand bâtiment industriel juste derrière
      b = BATS.filter(q => /industr/i.test(q.u || "") && Math.hypot(...centreDe(q)) < 320).sort((p, q) => aireDe(q.pp) - aireDe(p.pp))[0] || batiPres(0, 0); }
    else if (L.ici) { b = BATS.find(q => q.estMaison) || batiPres(0, 0); }
    else if (L.garage && window.MAISON_GARAGE) { const g = window.MAISON_GARAGE; x = g.x + g.nx * 5; y = g.y + g.ny * 5; h = 0.2; }   // sur la rampe, devant la porte du garage
    else if (L.ll) { [x, y] = local(L.ll[0], L.ll[1], centre); b = batiPres(x, y); }
    else if (L.imagine) { const ok = ({ b, c }) => !pris.has(b) && cible.every(([a, d]) => Math.hypot(a - c[0], d - c[1]) > 70);
      let c = candidats.find(ok);
      if (!c) c = BATS.filter(q => !q.estMaison && aireDe(q.pp) > 120 && !/résid/i.test(q.u || "")).map(q => ({ b: q, c: centreDe(q) })).filter(({ c }) => { const d = Math.hypot(...c); return d > 80 && d < 420; }).sort((p, q) => Math.hypot(...p.c) - Math.hypot(...q.c)).find(ok);   // pas assez de commerces : un autre bâtiment non résidentiel
      if (c) b = c.b; }
    else if (L.loin) { const [lx, ly] = local(L.loin[0], L.loin[1], centre), d = Math.hypot(lx, ly); if (d < 50) continue; x = lx / d * 600; y = ly / d * 600; h = 0; L.bord = true; }
    if (b) { pris.add(b); [x, y] = centreDe(b); h = Math.max(b.h, b.t || b.h); }
    if (!b && !L.garage && !L.bord && !L.ll) continue;
    cible.push([x, y]);
    // le mât et sa tête aux couleurs du lieu, l'étiquette au-dessus ; le pied du bâtiment souligné de la même couleur
    const g = new THREE.Group(), col = new THREE.Color(L.c), haut = L.bord ? 26 : L.garage ? 4 : 10, rt = L.bord ? 3 : L.garage ? 0.8 : 1.3;
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, emissive: col, emissiveIntensity: 0.25 });
    const mt = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, haut, 8), new THREE.MeshStandardMaterial({ color: 0x3a3f45 })); mt.position.y = haut / 2;
    const tete = new THREE.Mesh(new THREE.SphereGeometry(rt, 20, 14), mat); tete.position.y = haut + rt;
    const halo = new THREE.Mesh(new THREE.RingGeometry(rt * 1.4, rt * 1.75, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, side: THREE.DoubleSide })); halo.position.y = tete.position.y; halo.rotation.x = -Math.PI / 2;
    g.add(mt, tete, halo); g.position.set(x, h, -y); scene.add(g);
    const lab = etiquette(L.e + " " + L.n, L.c, "#ffffff", { x: 0, y: tete.position.y + rt + 0.8, z: 0 }, L.garage ? 0.018 : 0.021); g.add(lab);
    if (b) { const ligne = new THREE.BufferGeometry().setFromPoints(b.pp.map(([px, py]) => new THREE.Vector3(px, 0.35, -py)));
      scene.add(new THREE.Line(ligne, new THREE.LineBasicMaterial({ color: col }))); }
    const P = { L, g, tete, lab, halo, x, y, h, b }; PINS.push(P); tete.userData.pin = P; lab.userData.pin = P;
    const dec = PINS.length * 0.7; ANIMS.push(t => { const s = 1 + 0.5 * ((t / 1600 + dec) % 1); halo.scale.set(s, s, 1); halo.material.opacity = 0.6 * (1 - ((t / 1600 + dec) % 1)); tete.position.y = haut + rt + Math.sin(t / 700 + dec) * 0.2; });
  }
}
// toucher : un lieu (ou son étiquette) → la caméra y vole et sa fiche s'ouvre ; un bus → la caméra le suit ;
// double-toucher le sol → la caméra s'approche de cet endroit ; ailleurs → on referme
{ const ray = new THREE.Raycaster(), v = new THREE.Vector2(), plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); let d0 = null, dernier = 0;
  canvas.addEventListener("pointerdown", e => { d0 = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", e => { if (!d0 || Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) > 14) return;
    v.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(v, camera); ray.camera = camera;
    // un seul toucher suffit : le mât, l'étiquette, le bâtiment du lieu, ou tout près (44 px) du repère à l'écran
    const P = lieuTouche(e.clientX, e.clientY, ray); if (P) { if (APP) HK.pick(P.L.id); else choisirLieu(P); dernier = 0; return; }
    const tp = TAPS.length && ray.intersectObjects(TAPS.map(x => x.o), false)[0]; if (tp) { const T = TAPS.find(x => x.o === tp.object); montrerInfo(T.titre, T.sous); dernier = 0; return; }
    const bus = [...BUS.values()].find(o => ray.intersectObject(o.m, true).length); if (bus) { suivreBus(bus); dernier = 0; return; }
    const now = performance.now();
    if (now - dernier < 320) { const p = new THREE.Vector3(); if (ray.ray.intersectPlane(plan, p)) approcher(p); dernier = 0; return; }   // double toucher
    dernier = now; setTimeout(() => { if (dernier === now && (FOCUS || SUIVI)) fermerFiche(); }, 330); });
}
function lieuTouche(cx, cy, ray) {
  const hit = ray.intersectObjects(PINS.flatMap(p => [p.tete, p.lab]), false)[0]; if (hit) return hit.object.userData.pin;
  // tout près d'un repère à l'écran (le doigt est plus gros que la boule)
  const r = canvas.getBoundingClientRect(), v3 = new THREE.Vector3(); let best = null, bd = 44;
  for (const P of PINS) { for (const o of [P.tete, P.lab]) { o.getWorldPosition(v3); v3.project(camera); if (v3.z > 1) continue;
      const sx = r.left + (v3.x + 1) / 2 * r.width, sy = r.top + (1 - v3.y) / 2 * r.height, d = Math.hypot(sx - cx, sy - cy); if (d < bd) { bd = d; best = P; } } }
  if (best) return best;
  // le bâtiment d'un lieu : le point touché tombe dans son contour
  const objs = []; scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry && o.geometry.attributes.position.count > 200) objs.push(o); });
  const h = ray.intersectObjects(objs, false)[0];
  if (h) { const x = h.point.x, y = -h.point.z; for (const P of PINS) if (P.b && dansPoly(x, y, P.b.pp)) return P; }
  return null;
}
function approcher(p) {   // on se rapproche du point touché, en gardant l'angle de vue
  const dir = camera.position.clone().sub(controls.target), d = Math.max(controls.minDistance + 4, dir.length() * 0.45);
  voler(p.clone().add(dir.normalize().multiplyScalar(d)), p);
}
function choisirLieu(P, naviguer = true) {
  const L = P.L; if (L.bord && L.aller && naviguer) { allerA(L.aller); return; }
  SUIVI = null; DECOR.sel = L.id;
  // ta voiture : elle sort du garage et se gare le long du trottoir ; la caméra vient tout près et tourne autour d'elle
  const gare = L.garage && cheminGarage() ? DECOR.garage.chemin.getPoint(1) : null;
  // comme dans ta ville : on lève d'abord les yeux vers le lieu (vue haute), puis on descend de trois quarts, et la caméra tourne doucement autour
  const R = gare ? 13 : Math.max(70, P.b ? Math.sqrt(aireDe(P.b.pp)) * 2 + P.h * 1.6 : 0), a = Math.atan2(-P.y, -P.x) + 0.5, cible = gare ? gare.clone().setY(1.2) : new THREE.Vector3(P.x, P.h * 0.5, -P.y);
  const fin = gare ? new THREE.Vector3(cible.x + Math.cos(a) * R, 6.5, cible.z - Math.sin(a) * R) : new THREE.Vector3(P.x + Math.cos(a) * R, P.h + R * 0.55, -(P.y + Math.sin(a) * R));
  const it = null;   // (les anciennes fiches collées sur les façades sont retirées : les infos sont dans la fiche du bas)
  if (it) {   // comme dans l'ancienne ville : la caméra vient se placer face aux infos du lieu, sur sa façade
    const c = it.tab.position.clone(), nn = new THREE.Vector3(it.f.nx, 0, -it.f.ny), pr = it.tab.geometry.parameters, fv = camera.fov * Math.PI / 360, asp = innerWidth / innerHeight;
    let hh = pr.height, cc = c.clone(); if (it.nrg) { const top = it.nrg.g.position.y + 2; hh = top - (c.y - pr.height / 2); cc.y = (top + c.y - pr.height / 2) / 2; }
    const d = Math.max(hh / (2 * Math.tan(fv)), pr.width / (2 * Math.tan(fv) * asp)) * 1.3 + 3;
    // on cherche l'angle le plus bas d'où rien ne cache la façade (les immeubles d'en face) : de face si possible, sinon un peu plus en hauteur
    let fin2 = null; const ray = new THREE.Raycaster(), obst = []; scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o !== it.tab && o.visible && !(o.material && o.material.transparent)) obst.push(o); });
    for (let pitch = 0.18; pitch <= 1.25 && !fin2; pitch += 0.12) { const dir = nn.clone().multiplyScalar(Math.cos(pitch)).add(new THREE.Vector3(0, Math.sin(pitch), 0)).normalize(), dd = d / Math.max(0.55, Math.cos(pitch) * 0.6 + 0.4);
      const cam = cc.clone().add(dir.clone().multiplyScalar(dd)); let libre = true;
      for (const dy of [0, -pr.height / 2 + 0.2, pr.height / 2 - 0.2, -hh / 2 + 0.2]) { const a = cc.clone().add(new THREE.Vector3(0, dy, 0)).add(nn.clone().multiplyScalar(0.5)), v = cam.clone().sub(a), L = v.length();
        ray.set(a, v.normalize()); ray.far = L; if (ray.intersectObjects(obst, false).length) { libre = false; break; } }
      if (libre) fin2 = cam; }
    if (!fin2) fin2 = cc.clone().add(new THREE.Vector3(nn.x * d * 0.35, d * 0.95, nn.z * d * 0.35));
    FOCUS = null; ORBITE = null;
    voler(fin2, cc, 1600, 40, () => { LACHE = 0; });
  } else {
  FOCUS = { P, cible, R, h: fin.y - cible.y };
  voler(fin, cible, 1600, 40, () => { ORBITE = null; LACHE = 0; }); }   // arrivé : le tour lent démarre tout de suite
  const f = $("fiche"); if (!f) return;
  const [la, lo] = L.ll || (P.b ? (() => { const k = Math.cos(centre.lat * Math.PI / 180) * 111320; return [centre.lat + P.y / 110574, centre.lon + P.x / k]; })() : [centre.lat, centre.lon]);
  f.style.setProperty("--c", L.c);
  f.innerHTML = `<b>${L.e} ${L.n}</b><span>${L.sous || ""}</span><div><a href="./" class="ok">Ouvrir dans Jarvis</a>${L.ici || L.garage ? "" : `<a href="https://maps.apple.com/?daddr=${la.toFixed(6)},${lo.toFixed(6)}" target="_blank" rel="noopener">Y aller</a>`}<button type="button" id="ffer">✕</button></div>`;
  f.hidden = false; $("ffer").onclick = fermerFiche;
}
function suivreBus(o) {   // la caméra se met derrière le bus et le suit, comme une caméra de poursuite
  FOCUS = null; ORBITE = null; SUIVI = o; VOL = null;
  const f = $("fiche"); if (!f) return; const c = COUL[o.ligne] || "#2b3138";
  f.style.setProperty("--c", c);
  f.innerHTML = `<b>🚌 Ligne ${o.ligne}</b><span>Position en direct (TCL) · la caméra le suit</span><div><button type="button" id="ffer">✕</button></div>`;
  f.hidden = false; $("ffer").onclick = fermerFiche;
}
function montrerInfo(titre, sous) {
  if (APP) { if (HK.info) HK.info(titre, sous); return; }
  const f = $("fiche"); f.style.setProperty("--c", "#f2b215");
  f.innerHTML = `<b>${titre}</b><span>${sous || ""}</span><div><button type="button" id="ffer">✕</button></div>`; f.hidden = false; $("ffer").onclick = fermerFiche; }
function fermerFiche() { const f = $("fiche"); if (f) f.hidden = true; DECOR.sel = null; FOCUS = null; ORBITE = null; SUIVI = null; }

/* ---------- la caméra, comme dans ta ville Jarvis ----------
   vols en arc (on monte, on traverse, on redescend), angle de vue qui s'ouvre en douceur, tour lent autour du lieu choisi
   qui reprend tout seul 2,5 s après que tu as lâché l'écran, vue décalée quand une fiche est ouverte, et au repos
   la caméra tourne très lentement autour du quartier. Toucher l'écran coupe tout, tout de suite. */
let VOL = null, FOCUS = null, ORBITE = null, SUIVI = null, TOUCHE = false, LACHE = performance.now(), DECALE = 0;
function voler(pos, cible, duree = 1600, fov = null, puis = null) {
  const p0 = camera.position.clone(), t0 = controls.target.clone(), d = Math.hypot(pos.x - p0.x, pos.z - p0.z);
  let ctrl = null; if (d > 40) { ctrl = p0.clone().lerp(pos, 0.5); ctrl.y = Math.max(p0.y, pos.y) + Math.min(160, d * 0.18); }
  ORBITE = null; controls.autoRotate = false;
  VOL = { p0, t0, p: pos.clone(), t: cible.clone(), ctrl, f0: camera.fov, f: fov || camera.fov, puis, debut: performance.now(), duree: Math.min(1700, duree * 0.6 + d * 0.5) };
}
controls.addEventListener("start", () => { VOL = null; TOUCHE = true; controls.autoRotate = false; ORBITE = null; if (FOCUS) FOCUS.libre = true; SUIVI = null; });   // tu touches : tu reprends la main, plus rien ne bouge tout seul
controls.addEventListener("end", () => { TOUCHE = false; LACHE = performance.now(); });
canvas.addEventListener("pointerdown", () => { controls.autoRotate = false; LACHE = performance.now(); });
const _p = new THREE.Vector3(), _t = new THREE.Vector3();
let _avant = null;
ANIMS.push(t => {
  const now = performance.now(), dt = _avant == null ? 0.016 : Math.min(0.1, (now - _avant) / 1000); _avant = now;
  // 1) le vol en cours
  if (VOL) { const k = Math.min(1, (now - VOL.debut) / VOL.duree), e = k * k * (3 - 2 * k);
    if (VOL.ctrl) { const u = 1 - e; camera.position.set(u * u * VOL.p0.x + 2 * u * e * VOL.ctrl.x + e * e * VOL.p.x, u * u * VOL.p0.y + 2 * u * e * VOL.ctrl.y + e * e * VOL.p.y, u * u * VOL.p0.z + 2 * u * e * VOL.ctrl.z + e * e * VOL.p.z); }
    else camera.position.lerpVectors(VOL.p0, VOL.p, e);
    controls.target.lerpVectors(VOL.t0, VOL.t, e);
    if (VOL.f !== VOL.f0) { camera.fov = VOL.f0 + (VOL.f - VOL.f0) * e; camera.updateProjectionMatrix(); }
    if (k >= 1) { const cb = VOL.puis; VOL = null; cb && cb(); } }
  // 2) le lieu choisi : va-et-vient lent autour de lui (reprend 2,5 s après que tu as lâché)
  else if (false && FOCUS && !FOCUS.libre && !TOUCHE) {
    if (!ORBITE) ORBITE = { a0: Math.atan2(camera.position.z - FOCUS.cible.z, camera.position.x - FOCUS.cible.x), t0: now, r: Math.hypot(camera.position.x - FOCUS.cible.x, camera.position.z - FOCUS.cible.z), h: camera.position.y - FOCUS.cible.y, k: 0 };
    ORBITE.k = Math.min(1, ORBITE.k + dt / 2);   // le mouvement démarre en douceur
    const a = ORBITE.a0 + 0.35 * Math.sin((now - ORBITE.t0) / 1000 * 0.18) * ORBITE.k, r = ORBITE.r || FOCUS.R;
    _p.set(FOCUS.cible.x + Math.cos(a) * r, FOCUS.cible.y + (ORBITE.h || FOCUS.h), FOCUS.cible.z + Math.sin(a) * r);
    camera.position.lerp(_p, 1 - Math.exp(-dt * 2.5)); controls.target.lerp(FOCUS.cible, 1 - Math.exp(-dt * 3)); }
  // 3) un bus suivi : la caméra se place derrière lui, un peu en hauteur, et le suit en souplesse
  else if (SUIVI && SUIVI.m.parent) {
    const m = SUIVI.m, avant = new THREE.Vector3(0, 0, -1).applyQuaternion(m.quaternion);
    _t.copy(m.position).add(new THREE.Vector3(0, 2, 0)); _p.copy(m.position).addScaledVector(avant, -32).add(new THREE.Vector3(0, 16, 0));
    if (!TOUCHE) { camera.position.lerp(_p, 1 - Math.exp(-dt * 1.6)); }
    controls.target.lerp(_t, 1 - Math.exp(-dt * 4)); }
  // 4) au repos (rien touché depuis 25 s, rien de choisi) : la caméra tourne très lentement autour du quartier
  // 5) fiche ouverte en haut : on décale la vue vers le bas pour que le lieu ne soit pas caché
  if (APP) { if (HK.frame) HK.frame(); DECALE += (SHIFT - DECALE) * Math.min(1, dt * 4);   // dans l'app, la fiche monte du bas : le lieu remonte au-dessus
    if (DECALE > 0.002) camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * 0.2 * DECALE, innerWidth, innerHeight); else camera.clearViewOffset(); }
  else { const ouvert = $("fiche") && !$("fiche").hidden, but = ouvert ? 1 : 0; DECALE += (but - DECALE) * Math.min(1, dt * 4);
  if (DECALE > 0.002) camera.setViewOffset(innerWidth, innerHeight, 0, -innerHeight * 0.12 * DECALE, innerWidth, innerHeight); else camera.clearViewOffset(); }
});
// les vues toutes prêtes, comme les boutons de ta ville : rue, quartier, ciel
function vue(k) {
  fermerFiche(); const P = PINS.find(p => p.L.ici), cx = P ? P.x : 0, cy = P ? P.y : 0;
  if (k === "rue") {   // à hauteur d'homme (un peu au-dessus), de l'autre côté de la rue, en biais pour voir la façade et la chaussée
    const g = LIEU === "maison" && window.MAISON_GARAGE;
    const ox = g ? g.x + g.nx * 24 - g.ux * 22 : cx - 40, oy = g ? g.y + g.ny * 24 - g.uy * 22 : cy - 40, tx = g ? g.x + g.ux * 14 : cx, ty = g ? g.y + g.uy * 14 : cy;
    voler(new THREE.Vector3(ox, 7, -oy), new THREE.Vector3(tx, 6, -ty), 1600, 55); }
  else if (k === "quartier") voler(new THREE.Vector3(cx - 150, 150, -(cy - 190)), new THREE.Vector3(cx, 0, -cy), 1600, 38);
  else voler(new THREE.Vector3(cx + 1, 760, -(cy - 120)), new THREE.Vector3(cx, 0, -cy), 1800, 38);
}
for (const b of document.querySelectorAll("[data-vue]")) b.addEventListener("click", () => vue(b.dataset.vue));



/* ---------- toi, en direct (GPS du téléphone) ---------- */
let moiPoint = null;
function suivreMoi() {
  if (!navigator.geolocation || TEST) return;
  const g = new THREE.Group();
  const point = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0x2f7cf6, emissive: 0x2f7cf6, emissiveIntensity: 0.5 })); point.position.y = 0.4;
  const bord = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 0.25, 24), new THREE.MeshStandardMaterial({ color: 0xffffff })); bord.position.y = 0.32;
  const halo = new THREE.Mesh(new THREE.RingGeometry(2.2, 3.2, 32), new THREE.MeshBasicMaterial({ color: 0x2f7cf6, transparent: true, opacity: 0.4, side: THREE.DoubleSide })); halo.rotation.x = -Math.PI / 2; halo.position.y = 0.35;
  g.add(bord, point, halo); g.visible = false; scene.add(g);
  ANIMS.push(t => { const s = 1 + ((t / 1400) % 1) * 1.6; halo.scale.set(s, s, 1); halo.material.opacity = 0.5 * (1 - ((t / 1400) % 1)); });
  navigator.geolocation.watchPosition(p => { const [x, y] = local(p.coords.latitude, p.coords.longitude, centre);
    g.visible = true; g.position.set(x, 0.12, -y); moiPoint = [x, y]; },
    () => { g.visible = false; }, { enableHighAccuracy: true, maximumAge: 5000 });
}

/* ---------- le panneau du bas : prochains passages ---------- */
function panneau(p) {
  const box = $("pas"); box.innerHTML = "";
  const min = g => { const d = (g.passages && g.passages[0] && g.passages[0].delai) || ""; return /proche/i.test(d) ? 0 : (parseInt(d) || 99); };
  const lignes = (p.liste || []).filter(g => g.arret === ARRET).sort((a, b) => min(a) - min(b)).slice(0, 8);
  if (!lignes.length) box.innerHTML = '<div class="row"><span>' + (new Date().getHours() < 5 ? "Pas de bus la nuit : ils reprennent vers 5 h." : "Aucun passage annoncé pour l'instant.") + "</span></div>";
  for (const g of lignes) {
    const r = document.createElement("div"); r.className = "row";
    const c = COUL[g.ligne] || "#2b3138";
    r.innerHTML = `<b class="bl" style="background:${c};color:${/^#(D3D8|FFF)/i.test(c) ? "#2b3138" : "#fff"}">${g.ligne}</b><span>→ ${g.direction}</span><strong>${(g.passages || []).slice(0, 2).map(x => /proche/i.test(x.delai) ? "à l'approche" : x.delai).join(" · ")}</strong>`;
    box.append(r);
  }
  $("maj").textContent = new Date(p.lu_le || Date.now()).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  if (arretLabel && arretPos && lignes[0]) {
    const n = etiquette(ARRET, "#2b3138", "#f5f1e8", { x: arretPos[0], y: 9, z: -arretPos[1] }, 0.03, lignes.slice(0, 2).map(g => `${g.ligne} ${/proche/i.test(g.passages[0]?.delai) ? "arrive" : g.passages[0]?.delai || ""}`).join("  ·  "));
    scene.remove(arretLabel); arretLabel = n; scene.add(n);
  }
}

if (!APP) $("tete").addEventListener("click", () => { const o = $("panel").classList.toggle("ouvert"); $("plus").textContent = o ? "▾ réduire" : "▴ tout voir"; });
/* ---------- boucle ---------- */
function taille() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener("resize", taille); taille();
// « Chez moi » et « Travail » : on recentre si on y est déjà, sinon on change de quartier
const allerA = (lieu) => { if (lieu === LIEU) { const P = PINS.find(p => p.L.ici); if (P) choisirLieu(P); else voler(new THREE.Vector3(-150, 190, 220), new THREE.Vector3(maisonCentre ? maisonCentre[0] : 0, 0, maisonCentre ? -maisonCentre[1] : 0)); return; }
  const u = new URL(location.href); if (lieu === "usine") u.searchParams.set("lieu", "usine"); else u.searchParams.delete("lieu"); location.href = u.toString(); };
if (!APP) $("moi").addEventListener("click", () => allerA("maison"));
if (!APP) $("travail").addEventListener("click", () => allerA("usine"));
function boucle(t) {
  if (CINE.on) majCine(); else controls.update(); animerBus(t); for (const f of ANIMS) f(t);
  if (GPS) { const c = controls.target; GPS.maj(c, camera.position.distanceTo(c));
    const sx = Math.round(c.x / 60) * 60, sz = Math.round(c.z / 60) * 60;   // par pas de 60 m : le grain du sol et les ombres ne « glissent » pas
    if (sol.position.x !== sx || sol.position.z !== sz) { sol.position.set(sx, 0, sz); soleil.position.set(sx - 300, 420, sz + 220); soleil.target.position.set(sx, 0, sz); soleil.target.updateMatrixWorld(); } }
  for (const a of anneaux) { const s = 1 + 0.04 * Math.sin(t / 700); a.scale.set(s, s, 1); a.material.opacity = 0.55 + 0.25 * Math.sin(t / 700); }
  renderer.render(scene, camera); requestAnimationFrame(boucle);
}


/* =========================================================
   LE DÉCOR QUI PARLE — tout ce que faisait l'ancienne ville, posé sur les vrais bâtiments :
   - chaque lieu affiche ses infos sur sa façade (ou en enseigne sur le toit s'il est bas) ;
   - chez toi : ta fenêtre (chaude = tout va bien, rouge = problème, éteinte = coupure) et l'enveloppe des nouveaux papiers ;
   - gaz et électricité : les prix en 3D au-dessus, en points lumineux « électriques » ;
   - abonnements : l'antenne du toit envoie des ondes (vert = ok, orange = hors forfait, rouge = facture à payer) ;
   - travail : la pointeuse (aujourd'hui, demain) et la fumée de la cheminée quand tu es en poste ;
   - santé : la croix verte qui pulse et le bandeau du prochain rendez-vous ;
   - papiers : le drapeau français de la mairie, au vent ;
   - ta voiture : la DS5 sort du garage, se gare le long du trottoir, la caméra tourne autour, infos au-dessus et au sol.
   ========================================================= */
const DECOR = { sel: null, items: [], fait: false };
const DD = id => DONNEES.find(d => d.id === id) || { id, facts: [], alerts: [], c: (couleurs[id] || "#888") };
const ENCRE = "#2f343c", GRIS = "#6b7079", ROUGE_TXT = "#c9483a", FNTD = '"Plus Jakarta Sans", Arial';
function faceRue(b) {   // la façade qui donne sur la rue : la plus longue, la plus proche d'une chaussée
  const p = b.pp, n = p.length - 1; let A = 0; for (let i = 0; i < n; i++) A += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1];
  const s = A > 0 ? 1 : -1; let best = null;
  const distRue = (x, y) => { if (!RESEAU) return 30; let d = 60; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [aid, k] of RESEAU.gS.get((Math.floor(x / 20) + i) + "|" + (Math.floor(y / 20) + j)) || []) { const q = RESEAU.aretes[aid].p[k]; d = Math.min(d, Math.hypot(q[0] - x, q[1] - y)); } return d; };
  for (let i = 0; i < n; i++) { const [x1, y1] = p[i], [x2, y2] = p[i + 1], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy); if (L < 4) continue;
    const nx = s * dy / L, ny = -s * dx / L, mx = (x1 + x2) / 2, my = (y1 + y2) / 2, sc = Math.min(L, 16) - distRue(mx + nx * 4, my + ny * 4) * 0.6;
    if (!best || sc > best.sc) best = { sc, mx, my, ux: dx / L, uy: dy / L, nx, ny, L }; }
  return best;
}
function poserFace(m, f, y, decal = 0.25, along = 0) { m.position.set(f.mx + f.nx * decal + f.ux * along, y, -(f.my + f.ny * decal + f.uy * along)); m.rotation.y = Math.atan2(f.nx, -f.ny); }
function toile(w, h, ppu = 90) { const c = document.createElement("canvas"); c.width = Math.min(2048, Math.round(w * ppu)); c.height = Math.min(2048, Math.round(h * ppu));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, side: THREE.DoubleSide }));
  m.userData = { c, t }; return m; }
function ajuste(x, s, maxW, size, w) { let f = size; x.font = `${w} ${f}px ${FNTD}`; while (x.measureText(s).width > maxW && f > 12) { f -= 2; x.font = `${w} ${f}px ${FNTD}`; } }
/* le tableau d'un lieu : bandeau à sa couleur, puis ses vraies infos (une ligne par info, les alertes en rouge). Pas de coins arrondis. */
function dessinTableau(m, D, titre, lignes) {
  const { c, t } = m.userData, x = c.getContext("2d"), W = c.width, H = c.height, S = W / 1000; x.setTransform(S, 0, 0, S, 0, 0); const h = H / S;
  x.clearRect(0, 0, 1000, h); x.fillStyle = "rgba(250,248,243,0.96)"; x.fillRect(0, 0, 1000, h);
  x.fillStyle = D.c || "#888"; x.fillRect(0, 0, 1000, 120); x.fillStyle = "#fff"; x.textBaseline = "middle"; ajuste(x, titre, 920, 60, 800); x.fillText(titre, 40, 62);
  const R = lignes.length ? lignes : [{ l: D.status || "Rien de nouveau", v: "—" }], rh = Math.min(170, (h - 150) / Math.max(1, R.length));
  R.forEach((r, i) => { const y = 140 + i * rh; if (y + rh * 0.6 > h) return;
    if (i) { x.fillStyle = "rgba(47,52,60,.1)"; x.fillRect(40, y, 920, 3); }
    x.fillStyle = r.rouge ? ROUGE_TXT : GRIS; ajuste(x, r.l, 920, Math.min(44, rh * 0.3), 600); x.fillText(r.l, 40, y + rh * 0.3);
    x.fillStyle = r.rouge ? ROUGE_TXT : ENCRE; ajuste(x, r.v, 920, Math.min(84, rh * 0.48), 800); x.fillText(r.v, 40, y + rh * 0.7); });
  t.needsUpdate = true;
}
function lignesDe(D, max = 4) { const L = [];
  for (const a of D.alerts || []) L.push({ l: "À regarder", v: a.t, rouge: true });
  for (const [a, b] of D.facts || []) L.push({ l: a, v: String(b) });
  if (D.nDocs) L.push({ l: "Papiers rangés", v: D.nDocs + " dans Jarvis" });
  return L.slice(0, max); }
/* des chiffres faits de points lumineux (comme dans l'ancienne ville) */
const DOT = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.8)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
function nuagePoints(str, couleur, largeur) {
  const c = document.createElement("canvas"); c.width = 640; c.height = 150; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
  ajuste(x, str, 620, 120, 800); x.fillText(str, 320, 78); const d = x.getImageData(0, 0, 640, 150).data, P = [], k = largeur / 640;
  for (let j = 0; j < 150; j += 3) for (let i = 0; i < 640; i += 3) if (d[(j * 640 + i) * 4 + 3] > 128) P.push((i - 320) * k, (75 - j) * k, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.userData.base = Float32Array.from(P);
  return new THREE.Points(g, new THREE.PointsMaterial({ map: DOT, color: couleur, size: largeur / 70, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
}
function cle(o) { return JSON.stringify(o); }

function construireDecor() {
  if (DECOR.fait) return; DECOR.fait = true;
  const T = { };
  for (const P of PINS) {
    const L = P.L, id = L.id; if (L.bord) continue;
    if (L.garage) { DECOR.garage = { P }; continue; }
    if (!P.b) continue;
    const f = faceRue(P.b); if (!f) continue;
    const hb = Math.max(P.b.h || 3, 3), w = Math.min(f.L * 0.7, 12), bas = hb < 7;
    const hT = bas ? Math.min(5, w * 0.6) : Math.min(hb - 2.8, w * 0.75, 9);
    const it = { id, P, f, k: "" };   // plus de tableau collé sur la façade : les infos sont dans la fiche du bas DECOR.items.push(it); T[id] = it;
    // ---- chez toi : la fenêtre et l'enveloppe
    if (id === "home") {
      const fen = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.3), new THREE.MeshBasicMaterial({ color: 0xffbf5e, transparent: true, toneMapped: false }));
      poserFace(fen, f, Math.max(4, hb - 2.2), 0.3, Math.min(f.L / 2 - 1.5, w / 2 + 2)); scene.add(fen);
      const lueur = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.8), new THREE.MeshBasicMaterial({ map: DOT, color: 0xffbf5e, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      lueur.position.copy(fen.position); lueur.rotation.copy(fen.rotation); lueur.translateZ(0.05); scene.add(lueur);
      const env = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.05), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 0.4 }));
      poserFace(env, f, 1.3, 0.45, -(w / 2 + 1)); scene.add(env); it.home = { fen, lueur, env, k: 0 };
    }
    // ---- gaz et électricité : les prix en points lumineux au-dessus du toit
    if (id === "energie") it.nrg = { g: new THREE.Group(), nums: {} }, it.nrg.g.position.set(P.x, (P.b.t || hb) + 6, -P.y), scene.add(it.nrg.g);
    // ---- abonnements : l'antenne et ses ondes
    if (id === "orange") { const top = (P.b.t || hb), mat = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.3, 7, 8), new THREE.MeshStandardMaterial({ color: 0xc9ccd1, metalness: 0.4, roughness: 0.4 }));
      mat.position.set(P.x + 3, top + 3.5, -P.y); scene.add(mat); const ondes = [];
      for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 6, 40), new THREE.MeshBasicMaterial({ color: 0x5fae8c, transparent: true, toneMapped: false })); o.rotation.x = Math.PI / 2; o.position.set(P.x + 3, top + 7, -P.y); o.userData.ph = i / 3; scene.add(o); ondes.push(o); }
      it.ondes = ondes; }
    // ---- travail : la cheminée qui fume quand tu es en poste
    if (id === "usine") { const top = (P.b.t || hb), ch = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 10, 12), new THREE.MeshStandardMaterial({ color: 0xb9b2a8, roughness: 0.8 }));
      const cx = P.x - f.nx * 6, cy = P.y - f.ny * 6; ch.position.set(cx, top + 5, -cy); ch.castShadow = true; scene.add(ch);
      const fum = []; for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xe9e6e1, transparent: true, depthWrite: false })); s.userData.ph = i / 14; scene.add(s); fum.push(s); }
      it.usine = { fum, top: new THREE.Vector3(cx, top + 10, -cy), k: 0 }; }
    // ---- santé : la croix verte en points + le bandeau qui défile
    // (santé : plus de bandeau ni de croix sur la façade)
    // ---- papiers : le drapeau français de la mairie, au vent (doucement)
    if (id === "mairie") { const top = (P.b.t || hb), mat2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 6), new THREE.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 0.5 }));
      mat2.position.set(P.x, top + 3, -P.y); scene.add(mat2);
      const c = document.createElement("canvas"); c.width = 96; c.height = 64; const x = c.getContext("2d"); [["#1f3a93", 0], ["#ffffff", 32], ["#e1252b", 64]].forEach(([col, a]) => { x.fillStyle = col; x.fillRect(a, 0, 32, 64); });
      const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.PlaneGeometry(2.4, 1.6, 16, 4); geo.translate(1.2, 0, 0); geo.userData.base = Float32Array.from(geo.attributes.position.array);
      const dr = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.8 })); dr.position.set(P.x, top + 5.1, -P.y); scene.add(dr); it.drapeau = dr; }
  }
  DECOR.T = T; majDecor(true);
}
function majDecor(force) {
  for (const it of DECOR.items) { const D = DD(it.id); let titre = (it.P.L.e ? it.P.L.e + " " : "") + it.P.L.n, L = lignesDe(D);
    if (it.id === "usine") L = [{ l: "Aujourd'hui", v: D.aujTxt || "—" }, { l: "Demain", v: D.demTxt || "—" }, ...lignesDe(D, 3).filter(r => r.rouge)];
    if (it.id === "clinique" && D.prochain) L = [{ l: "Prochain rendez-vous", v: [D.prochain.qui, D.prochain.quand].filter(Boolean).join(" · ") }, ...L].slice(0, 5);
    if (it.id === "home" && D.gest) L = [...L.slice(0, 3), { l: "Ton gestionnaire (interphone)", v: String(D.gest).slice(0, 40) }];
    const k = cle([titre, L, D.c]); if (k !== it.k || force) { it.k = k; if (it.tab) dessinTableau(it.tab, D, titre, L); }
    if (it.nrg) { const val = re => { const f = (D.facts || []).find(r => re.test(r[0])); return f ? String(f[1]).replace(/\s*par mois/, "") : null; };
      for (const [key, re, col, y] of [["elec", /électri/i, NUIT ? 0x7ff4ff : 0x00b8ff, 0], ["gaz", /gaz/i, NUIT ? 0xffb35c : 0xff7a12, -3.4]]) { const s = val(re), o = it.nrg.nums[key];
        if (o && o.s === s) continue; if (o) { it.nrg.g.remove(o.p); o.p.geometry.dispose(); delete it.nrg.nums[key]; }
        if (!s) continue; const p = nuagePoints((key === "elec" ? "⚡ " : "🔥 ") + s, col, 16); p.position.y = y * 1.4; it.nrg.g.add(p); it.nrg.nums[key] = { s, p }; } }
  }
}
/* la voiture : du garage jusqu'au trottoir, garée dans le sens de la rue */
function cheminGarage() {
  const G = DECOR.garage, g = window.MAISON_GARAGE; if (!G || !g || !DS5 || G.chemin) return G && G.chemin;
  let sR = 10; if (RESEAU) for (let s = 3; s < 30; s += 0.5) { const x = g.x + g.nx * s, y = g.y + g.ny * s; let surRoute = false;
    for (const [aid, k] of RESEAU.gS.get(Math.floor(x / 20) + "|" + Math.floor(y / 20)) || []) { const a = RESEAU.aretes[aid], q = a.p[k]; if (Math.hypot(q[0] - x, q[1] - y) < Math.max(2, a.hw[k] - 0.5)) { surRoute = true; break; } }
    if (surRoute) { sR = s; break; } }
  const A = new THREE.Vector3(g.x + g.nx * 3.2, 0.12, -(g.y + g.ny * 3.2)), B = new THREE.Vector3(g.x + g.nx * (sR + 1.6), 0.12, -(g.y + g.ny * (sR + 1.6))), C = B.clone().add(new THREE.Vector3(g.ux * 8, 0, -g.uy * 8));
  G.chemin = new THREE.QuadraticBezierCurve3(A, B, C); G.k = 0; G.repos = DS5.rotation.y;
  // les infos : un tableau au-dessus de la voiture (toujours tourné vers toi) et un autre peint au sol, devant elle
  G.haut = toile(5, 2.6, 110); G.haut.visible = false; scene.add(G.haut);
  G.sol = toile(7, 4.2, 90); G.sol.rotation.x = -Math.PI / 2; G.sol.visible = false; G.sol.material.depthWrite = false; G.sol.renderOrder = 2; scene.add(G.sol);
  return G.chemin;
}
function majVoiture(dt, t) {
  const G = DECOR.garage; if (!G || !cheminGarage()) return; const veut = DECOR.sel === "garage" ? 1 : 0;
  if (veut === 0 && G.k < 0.001) { G.haut.visible = G.sol.visible = false; return; }
  const k0 = G.k; G.k += Math.sign(veut - G.k) * Math.min(Math.abs(veut - G.k), dt / 5.5);
  const u = G.k * G.k * (3 - 2 * G.k), p = G.chemin.getPoint(u), tg = G.chemin.getTangent(Math.min(0.999, Math.max(0.001, u)));
  DS5.position.copy(p); DS5.rotation.y = Math.atan2(tg.x, tg.z);
  const D = DD("garage"), L = lignesDe(D, 4), k = cle(L);
  if (G.kk !== k) { G.kk = k; dessinTableau(G.haut, D, "🚗 Ta DS5", L.slice(0, 2)); dessinTableau(G.sol, D, "Ta voiture", L); }
  G.haut.visible = G.sol.visible = G.k > 0.85; const a = Math.min(1, (G.k - 0.85) / 0.15);
  G.haut.material.opacity = G.sol.material.opacity = a;
  G.haut.position.set(p.x, 3.4 + Math.sin(t / 900) * 0.08, p.z); G.haut.quaternion.copy(camera.quaternion);
  const av = G.chemin.getTangent(1); G.sol.position.set(p.x + av.x * 6, 0.2, p.z + av.z * 6); G.sol.rotation.set(-Math.PI / 2, 0, Math.atan2(av.x, av.z) + Math.PI);
  G.pos = p; if (G.P && G.P.g) G.P.g.position.set(p.x, 1.6, p.z);   // le repère « Ta voiture » suit la voiture
}
ANIMS.push(t => {
  if (!DECOR.fait) return; const dt = DECOR.t0 == null ? 0 : Math.min(0.1, (t - DECOR.t0) / 1000); DECOR.t0 = t; const s = t / 1000;
  for (const it of DECOR.items) { const D = DD(it.id);
    if (it.home) { const e = D.etat || "ok", h = it.home, col = e === "rouge" ? 0xe5604f : e === "coupure" ? 0x262b33 : 0xffbf5e;
      h.fen.material.color.lerp(new THREE.Color(col), Math.min(1, dt * 3)); const op = e === "veille" ? 0.45 + 0.25 * (0.5 + 0.5 * Math.sin(s * 1.6)) : 1;
      h.fen.material.opacity = op; h.lueur.material.color.copy(h.fen.material.color); h.lueur.material.opacity = e === "coupure" ? 0 : 0.55 * op;
      h.k += ((D.nouveau > 0 ? 1 : 0) - h.k) * Math.min(1, dt * 1.2); h.env.visible = h.k > 0.02; h.env.scale.setScalar(Math.max(0.01, h.k)); h.env.rotation.z = Math.sin(s * 1.3) * 0.05; }
    if (it.nrg) for (const key in it.nrg.nums) { const p = it.nrg.nums[key].p, a = p.geometry.attributes.position, b = p.geometry.userData.base, al = (D.alerts || []).length ? 0.12 : 0.03;
      for (let i = 0; i < a.count; i++) { a.array[i * 3] = b[i * 3] + (Math.random() - 0.5) * al; a.array[i * 3 + 1] = b[i * 3 + 1] + (Math.random() - 0.5) * al; } a.needsUpdate = true;
      p.material.opacity = 0.75 + 0.25 * Math.sin(s * 3 + (key === "gaz" ? 1 : 0)); }
    if (it.nrg) it.nrg.g.quaternion.copy(camera.quaternion);
    if (it.ondes) { const col = D.urgent ? 0xe5604f : D.hf ? 0xf08a24 : 0x5fae8c;
      for (const o of it.ondes) { const f = (s * 0.45 + o.userData.ph) % 1; o.scale.setScalar(1 + f * 7); o.material.color.setHex(col); o.material.opacity = 0.8 * (1 - f); } }
    if (it.usine) { const U = it.usine; U.k += ((D.enPoste ? 1 : 0) - U.k) * Math.min(1, dt * 0.8);
      for (const sp of U.fum) { const f = (sp.userData.ph + s * 0.06) % 1; sp.position.set(U.top.x + f * 5 + Math.sin(s * 0.5 + sp.userData.ph * 9) * 0.6, U.top.y + 0.4 + f * 11, U.top.z + f * 2);
        const sc = 1.6 + f * 6; sp.scale.set(sc, sc, 1); sp.material.opacity = U.k * 0.55 * (1 - f) * Math.min(1, f * 6); sp.visible = sp.material.opacity > 0.005; } }
    if (it.cln) { const nx = D.prochain, on = !!nx, { c, t: tx } = it.cln.cr.userData, x = c.getContext("2d"), n = 11, st = c.width / n; x.clearRect(0, 0, c.width, c.height);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (!((i >= 4 && i <= 6) || (j >= 4 && j <= 6))) continue; const lit = on ? 0.75 + 0.25 * Math.sin(s * 2.2 - (Math.abs(i - 5) + Math.abs(j - 5)) * 0.5) : 0.35;
        x.fillStyle = on ? `rgba(60,220,120,${lit})` : `rgba(160,170,165,${lit})`; x.beginPath(); x.arc(i * st + st / 2, j * st + st / 2, st * 0.36, 0, 7); x.fill(); } tx.needsUpdate = true;
      const b = it.cln.bd.userData, y = b.c.getContext("2d"), msg = on ? `  PROCHAIN RENDEZ-VOUS · ${nx.qui || ""} · ${nx.quand || ""} · ${nx.centre || ""}  ✚  ` : "  AUCUN RENDEZ-VOUS PRÉVU · touche le lieu pour en prendre un  ✚  ";
      y.fillStyle = "#0d1210"; y.fillRect(0, 0, b.c.width, b.c.height); y.font = `800 ${Math.round(b.c.height * 0.62)}px ${FNTD}`; y.fillStyle = on ? "#4be38a" : "#e8b04a"; y.textBaseline = "middle";
      const w = y.measureText(msg).width, off = (s * 120) % w; y.fillText(msg, -off, b.c.height / 2); y.fillText(msg, w - off, b.c.height / 2); b.t.needsUpdate = true; }
    if (it.drapeau) { const a = it.drapeau.geometry.attributes.position, b = it.drapeau.geometry.userData.base;
      for (let i = 0; i < a.count; i++) { const x0 = b[i * 3]; a.array[i * 3 + 2] = Math.sin(x0 * 2.2 - s * 2.4) * 0.12 * (x0 / 2.4); } a.needsUpdate = true; it.drapeau.geometry.computeVertexNormals(); }
  }
  majVoiture(dt, t);
});

/* ---------- ce qui vit autour : stations-service (prix du jour), Vélo'v (vélos libres), parkings ----------
   Petits objets posés au bon endroit, et leur étiquette n'apparaît que quand on s'approche (pour ne pas encombrer). */
const VIVANT = { g: null, etiq: [], data: null };
function poserVivant(d) {
  if (VIVANT.g) { scene.remove(VIVANT.g); VIVANT.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
  const g = new THREE.Group(); g.name = "vivant"; VIVANT.g = g; VIVANT.etiq = []; VIVANT.data = d;
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 });
  const pose = (lab, x, y, h) => { lab.position.set(x, h, -y); lab.userData.xy = [x, y]; g.add(lab); VIVANT.etiq.push(lab); };
  const loin = (x, y) => x * x + y * y > 760 * 760;
  // posé dans un bâtiment (la boutique de la station, un parking couvert) : pas d'objet en plus, l'étiquette se pose sur le toit
  const dansBat = (x, y) => { for (const b of BATS || []) { if (!b.bx) { let a = 1e9, c = 1e9, e = -1e9, f = -1e9; for (const [u, v] of b.pp) { a = Math.min(a, u); c = Math.min(c, v); e = Math.max(e, u); f = Math.max(f, v); } b.bx = [a, c, e, f]; }
    if (x < b.bx[0] || y < b.bx[1] || x > b.bx[2] || y > b.bx[3]) continue; if (dansPoly(x, y, b.pp)) return b; } return null; };
  const toit = b => (b.t || b.h || 6) + 1.5;
  // stations-service : un auvent sur quatre poteaux + une borne ; la moins chère du coin en vert
  const gaz = (d.stations || []).filter(s => s.gazole), min = gaz.length ? Math.min(...gaz.map(s => s.gazole)) : 0;
  for (const s of d.stations || []) { const [x, y] = s.xy; if (loin(x, y)) continue; const bat = dansBat(x, y);
    if (!bat) { const top = new THREE.Mesh(new THREE.BoxGeometry(9, 0.5, 6), mat(0xf4f1ea)); top.position.set(x, 4.6, -y); top.castShadow = true; g.add(top);
    const bande = new THREE.Mesh(new THREE.BoxGeometry(9.1, 0.22, 6.1), new THREE.MeshStandardMaterial({ color: 0x2f9e6b, emissive: 0x2f9e6b, emissiveIntensity: 0.25 })); bande.position.set(x, 4.3, -y); g.add(bande);
    for (const [a, b] of [[-3.6, -2.2], [3.6, -2.2], [-3.6, 2.2], [3.6, 2.2]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4.4, 0.3), mat(0xdedad2)); p.position.set(x + a, 2.2, -y + b); g.add(p); }
    for (const a of [-1.6, 1.6]) { const pompe = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.5), mat(0x2b3340)); pompe.position.set(x + a, 0.8, -y); g.add(pompe); } }
    const moinsCher = s.gazole && s.gazole === min, f = v => v ? v.toFixed(3).replace(".", ",") + " €" : null;
    const lignes = [s.gazole && "Gazole " + f(s.gazole), s.e10 && "E10 " + f(s.e10), s.sp98 && "SP98 " + f(s.sp98)].filter(Boolean).join(" · ");
    pose(etiquette((moinsCher ? "⛽ La moins chère · " : "⛽ ") + (f(s.gazole) || f(s.e10) || f(s.sp95)), moinsCher ? "#2f9e6b" : "#3a4350", "#ffffff", { x: 0, y: 0, z: 0 }, 0.024, lignes), x, y, bat ? toit(bat) : 6.2); }
  // Vélo'v : une borne vert Vélo'v (rouge s'il n'y a plus de vélo)
  for (const v of d.velov || []) { const [x, y] = v.xy; if (loin(x, y) || dansBat(x, y)) continue; const vide = !v.velos || !v.ouvert;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 2.2, 10), new THREE.MeshStandardMaterial({ roughness: 0.4 }));
    b.material.color.set(vide ? 0xd8413a : 0xc8d400); b.position.set(x, 1.1, -y); g.add(b);
    for (let i = 0; i < Math.min(5, v.velos); i++) { const vel = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.12), mat(0x9aa3ad)); vel.position.set(x + 1 + i * 0.5, 0.5, -y + 0.8); g.add(vel); }
    pose(etiquette("🚲 " + v.velos + " vélo" + (v.velos > 1 ? "s" : ""), vide ? "#d8413a" : "#5b6b12", "#ffffff", { x: 0, y: 0, z: 0 }, 0.022, v.places + " places · " + v.nom), x, y, 3); }
  // parkings : un panneau P bleu
  for (const p of d.parkings || []) { const [x, y] = p.xy; if (loin(x, y)) continue; const bat = dansBat(x, y);
    if (bat) { pose(etiquette("🅿️ " + p.places + " places", "#2563b8", "#ffffff", { x: 0, y: 0, z: 0 }, 0.022, [p.nom, p.usage].filter(Boolean).join(" · ")), x, y, toit(bat)); continue; }
    const mat2 = new THREE.MeshStandardMaterial({ color: 0x2563b8, emissive: 0x2563b8, emissiveIntensity: 0.2 });
    const panneau = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.6, 0.15), mat2); panneau.position.set(x, 3.4, -y); g.add(panneau);
    const mat3 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 8), mat(0x9aa3ad)); mat3.position.set(x, 1.3, -y); g.add(mat3);
    pose(etiquette("🅿️ " + p.places + " places", "#2563b8", "#ffffff", { x: 0, y: 0, z: 0 }, 0.022, [p.nom, p.usage].filter(Boolean).join(" · ")), x, y, 4.6); }
  scene.add(g);
}
ANIMS.push(() => { if (!VIVANT.etiq.length) return; const c = controls.target, r = camera.position.distanceTo(c), lim = Math.max(80, r * 0.6);
  for (const l of VIVANT.etiq) { const [x, y] = l.userData.xy; l.visible = r < 240 && Math.hypot(x - c.x, -y - c.z) < lim; } });
async function lireVivant() {
  if (typeof document !== "undefined" && document.hidden) return;
  try { const r = await fn("jarvis-quartier", { quoi: "vivant", lieu: LIEU }); if (r && r.ok) poserVivant(r); } catch (_) { /* prochain tour */ }
}

/* ---------- le trafic en direct (TomTom) : bouchons, accidents, routes fermées ----------
   La rue touchée se colore (jaune : ça ralentit, orange : ça bouchonne, rouge : bloqué), des points lumineux y avancent
   au pas du trafic, et les voitures de la carte ralentissent vraiment à cet endroit. Une étiquette dit ce qui se passe. */
const TRAFIC = { g: null, liste: [], lu: null, cle: null, pans: [] };
const COUL_TRAFIC = g => g >= 4 ? 0x9e1f1f : g === 3 ? 0xd8413a : g === 2 ? 0xf08a24 : 0xf2c230;
function poserTrafic(liste) {
  if (TRAFIC.g) { scene.remove(TRAFIC.g); TRAFIC.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map && o.material.map !== DOT && o.material.map !== TRAFIC.tri) o.material.map.dispose(); o.material.dispose(); } }); }
  if (RESEAU) for (const a of RESEAU.aretes) a.lent = null;
  for (let i = TAPS.length - 1; i >= 0; i--) if (TAPS[i].trafic) TAPS.splice(i, 1); TRAFIC.pans = [];
  const g = new THREE.Group(); g.name = "trafic"; TRAFIC.g = g; TRAFIC.liste = liste;
  const flux = [];
  for (const inc of liste) {
    const l = pts(inc.l); if (l.length < 2) continue;
    const ferme = inc.cat === 8 || inc.cat === 7, grav = ferme ? 4 : inc.cat === 1 ? Math.max(3, inc.gravite) : Math.max(1, inc.gravite || (inc.cat === 6 ? 2 : 1));
    const col = COUL_TRAFIC(grav), tr = trajet(l), mil = pointA(tr, tr.L / 2), min = Math.round((inc.retard || 0) / 60);
    const titre = (ferme ? "⛔ " : inc.cat === 1 ? "💥 " : inc.cat === 9 ? "🚧 " : "🚗 ") + inc.type + (min >= 1 ? " · +" + min + " min" : "");
    const sous = [inc.routes && inc.routes[0], inc.de && inc.vers ? inc.de + " → " + inc.vers : inc.de || inc.vers].filter(Boolean).join(" · ").slice(0, 80);
    // un seul petit panneau au milieu de la zone (le détail quand on le touche)
    { const pan = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: inc.cat === 9 ? (TRAFIC.tri || (TRAFIC.tri = panneauTravaux())) : DOT, color: inc.cat === 9 ? 0xffffff : col, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, toneMapped: false }));
      pan.position.set(mil[0], 2.6, -mil[1]); g.add(pan); const mat0 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6, 6), new THREE.MeshBasicMaterial({ color: 0xdad6ce })); mat0.position.set(mil[0], 0.8, -mil[1]); g.add(mat0);
      TAPS.push({ o: pan, titre, sous, trafic: true }); TRAFIC.pans.push(pan); }
    // travaux et petits ralentissements : rien de plus sur la rue
    if (!ferme && (inc.cat === 9 || grav < 2)) continue;
    // vrai bouchon ou route fermée : une ligne fine sur la rue (qui respire doucement)
    const geo = mergeGeometries(ruban(l, 1.6, 0.2).map(x => x.index ? x.toNonIndexed() : x));
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 3; g.add(m);
    // des points lumineux qui avancent au pas du trafic
    flux.push({ tr, boules: [], v: 0, mat, dec: Math.random() * 6 });
    // les voitures de la carte ralentissent là où TomTom voit un ralentissement
    if (RESEAU) { const vit = ferme ? 0.8 : [9, 6, 3.5, 1.8, 0.8][Math.min(4, grav)];
      for (let d = 0; d <= tr.L; d += 4) { const [x, y] = pointA(tr, d);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [aid, k] of RESEAU.gS.get((Math.floor(x / 20) + i) + "|" + (Math.floor(y / 20) + j)) || []) {
          const a = RESEAU.aretes[aid]; if (Math.hypot(a.p[k][0] - x, a.p[k][1] - y) > 9) continue;
          if (!a.lent) a.lent = new Float32Array(a.p.length); a.lent[k] = a.lent[k] ? Math.min(a.lent[k], vit) : vit; } } }
  }
  scene.add(g);
  TRAFIC.anim = t => { for (const f of flux) { f.mat.opacity = 0.45 + 0.1 * Math.sin(t / 650 + f.dec);
    for (const b of f.boules) { b.userData.d = (b.userData.d + f.v * 0.016) % f.tr.L; const [x, y] = pointA(f.tr, b.userData.d); b.position.set(x, 0.75, -y); } } };
}
ANIMS.push(t => { if (TRAFIC.anim) TRAFIC.anim(t); for (const p of TRAFIC.pans) p.rotation.y = Math.atan2(camera.position.x - p.position.x, camera.position.z - p.position.z); });
async function lireTrafic() {
  if (typeof document !== "undefined" && document.hidden) return;
  try { const r = await fn("jarvis-quartier", { quoi: "trafic", lieu: LIEU }); TRAFIC.cle = r ? r.cle : null;
    if (r && r.ok) { TRAFIC.lu = r.lu_le; poserTrafic(r.liste || []); } } catch (_) { /* prochain tour */ }
}

/* =========================================================
   Ce que l'app Jarvis peut demander à la carte (les mêmes ordres que l'ancienne ville) :
   ouvrir un lieu, fermer, vue d'ensemble, nuit, décalage sous la fiche, pilotage par Claude,
   mode documentaire, ta DS5 devant ton immeuble.
   ========================================================= */
/* ---------- ton trajet vers l'usine, affiché seulement au moment de partir (les 2 h avant ton poste) ----------
   La route que TomTom conseille avec le trafic du moment, une ligne fine à la couleur du retard,
   et une étiquette « Usine · 18 min » devant chez toi (le détail au toucher). */
const TRAJET = { g: null, lu: 0, pans: [] };
const DEBUT_POSTE = { M: 4, A: 12, N: 20 };
function prochainPoste() {   // le prochain début de poste (matin 4 h, après-midi 12 h, nuit 20 h), d'après ton planning
  const u = DONNEES.find(d => d.id === "usine"); const sem = (u && u.semaine) || []; const now = Date.now();
  for (const o of sem) { const h = DEBUT_POSTE[o.poste]; if (h == null || ["conge", "rc", "maladie"].includes(o.g)) continue;
    const t = new Date(o.d + "T00:00:00"); t.setHours(h); if (t.getTime() > now - 5 * 60e3) return t; }
  return null; }
function effacerTrajet() { if (TRAJET.g) { scene.remove(TRAJET.g); TRAJET.g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); TRAJET.g = null; }
  for (let i = TAPS.length - 1; i >= 0; i--) if (TAPS[i].trajet) TAPS.splice(i, 1); }
async function majTrajet() {
  if (LIEU !== "maison" || (typeof document !== "undefined" && document.hidden)) return;
  const debut = prochainPoste(), now = Date.now(), avant = debut ? (debut.getTime() - now) / 60e3 : 1e9;
  if (avant > 120 || avant < -5) { effacerTrajet(); return; }   // pas l'heure de partir : rien sur la carte
  if (TRAJET.g && now - TRAJET.lu < 5 * 60e3) return;           // relu toutes les 5 minutes
  let r = null; try { r = await fn("jarvis-quartier", { quoi: "trajet" }); } catch (_) { return; }
  if (!r || !r.ok) return; TRAJET.lu = now; effacerTrajet();
  const l = pts(r.l); if (l.length < 2) return;
  const g = new THREE.Group(); g.name = "trajet"; TRAJET.g = g;
  const col = r.retard >= 10 ? 0xd8413a : r.retard >= 4 ? 0xf08a24 : 0x2f7cf6;
  const geo = mergeGeometries(ruban(l, 2.2, 0.25).map(x => x.index ? x.toNonIndexed() : x));
  const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
  const m = new THREE.Mesh(geo, mat); m.renderOrder = 4; g.add(m);
  const hh = debut.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ");
  const titre = "🏭 Usine · " + r.minutes + " min" + (r.retard >= 2 ? " (+" + r.retard + ")" : "");
  const sous = "Poste à " + hh + " · " + String(r.km).replace(".", ",") + " km" + (r.retard >= 2 ? " · " + r.retard + " min de bouchons" : " · ça roule");
  const [x0, y0] = l[Math.min(l.length - 1, 6)];
  const lab = etiquette(titre, "#" + new THREE.Color(col).getHexString(), "#ffffff", { x: x0, y: 8, z: -y0 }, 0.026, sous); g.add(lab);
  TAPS.push({ o: lab, titre, sous: sous + " · trajet conseillé avec le trafic du moment", trajet: true });
  scene.add(g);
}
ANIMS.push(t => { if (TRAJET.g) TRAJET.g.children[0].material.opacity = 0.65 + 0.15 * Math.sin(t / 700); });

let GPS = null;   // la carte GPS autour du quartier (se charge par morceaux)
let DEMARRE = null, ATTENTE = null, VOITURE_URL = null, NUIT = false, SHIFT = 0, DONNEES = [], DS5 = null;
const LIEU_DE = { logement: "home", chez_toi: "home", maison: "home", energie: "energie", sante: "clinique", travail: "usine", usine: "usine", impots: "impots", voiture: "garage", garage: "garage", ds5: "garage", papiers: "mairie", mairie: "mairie", banque: "banque", bebe: "medecin", abonnements: "orange" };
const couleurs = Object.fromEntries([...LIEUX_CARTE.usine, ...LIEUX_CARTE.maison].map(L => [L.id, L.c]));

/* un lieu qui a quelque chose d'important (alerte, retard) : sa tête et son halo passent au rouge */
const ROUGE = new THREE.Color(0xd8413a);
ANIMS.push(() => { const c = controls.target, r = camera.position.distanceTo(c);   // les noms des lieux calmes n'apparaissent que de près (ou quand on les choisit)
  for (const P of PINS) P.lab.visible = P.urgent || DECOR.sel === P.L.id || P.L.ici || (r < 380 && Math.hypot(P.x - c.x, -P.y - c.z) < Math.max(160, r * 0.9)); });
function majAlertes() {
  for (const P of PINS) { const d = DONNEES.find(x => x.id === P.L.id), urgent = !!(d && (d.urgent || (d.alerts || []).length));
    // calme : un lieu sans rien à faire reste discret (couleur douce, pas de halo, nom seulement de près) ; un lieu avec une urgence s'allume en rouge
    const c = urgent ? ROUGE : new THREE.Color(P.L.c).lerp(new THREE.Color(0xb9b4ab), 0.55);
    P.tete.material.color.copy(c); P.tete.material.emissive.copy(c); P.tete.material.emissiveIntensity = urgent ? 0.5 : 0.08;
    P.halo.material.color.copy(c); P.halo.visible = urgent; P.tete.scale.setScalar(urgent ? 1.15 : 0.8); P.urgent = urgent; }
}

/* la nuit : ciel bleu nuit, lampadaires allumés, la lumière du soleil devient un clair de lune */
const lum = { hemi: scene.children.find(o => o.isHemisphereLight), fond: new THREE.Color(FOND) };
function nuit(n) {
  if (n === NUIT && lum.fait) return; lum.fait = true; NUIT = n; const bg = n ? new THREE.Color(0x283044) : lum.fond;
  scene.background = bg; scene.fog.color.copy(bg); if (n && !lum.sol) lum.sol = sol.material.color.clone(); if (n) sol.material.color.copy(lum.sol).multiplyScalar(0.6); else if (lum.sol) { sol.material.color.copy(lum.sol); lum.sol = null; }
  if (lum.hemi) { lum.hemi.intensity = n ? 1.0 : 1.15; lum.hemi.color.set(n ? 0x9fb3d9 : 0xfffbf2); lum.hemi.groundColor.set(n ? 0x2a2f3a : 0xcfc6b6); }
  soleil.intensity = n ? 0.7 : 2.1; soleil.color.set(n ? 0xaabbff : 0xfff1dc); renderer.toneMappingExposure = n ? 0.95 : 1.05;
  scene.traverse(o => { const m = o.material; if (!m || !m.emissive) return;
    if (m.userData.lampe === undefined) m.userData.lampe = m.emissive.getHex() === 0xffe2a0;
    if (m.userData.lampe) m.emissiveIntensity = n ? 2.4 : 0.6; });
}

/* ta DS5 : garée sur la rampe, devant la porte du garage, le nez vers la rue */
async function chargerVoiture(url) {
  VOITURE_URL = url; if (DS5 || !url || LIEU !== "maison") return !!DS5;
  const g = window.MAISON_GARAGE; if (!g) return false;   // le quartier n'est pas encore construit : on la posera après
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js"), { DRACOLoader } = await import("three/addons/loaders/DRACOLoader.js");
  const draco = new DRACOLoader(); draco.setDecoderPath("https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/draco/gltf/");
  const gl = new GLTFLoader(); gl.setDRACOLoader(draco);
  const car = (await gl.loadAsync(url)).scene; draco.dispose(); if (DS5) return true;
  car.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const m = o.material;
    if (m && m.transmission > 0) { const sombre = m.color.getHSL({}).l < 0.3; m.transmission = 0; m.transparent = true; m.opacity = sombre ? 0.72 : 0.28; m.depthWrite = false; } });
  // à la bonne taille (une DS5 fait 4,53 m), posée au sol
  const b = new THREE.Box3().setFromObject(car), sz = b.getSize(new THREE.Vector3()), k = 4.53 / Math.max(sz.x, sz.z);
  const boite = new THREE.Group(); car.scale.setScalar(k); car.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k); boite.add(car);
  boite.position.set(g.x + g.nx * 3.2, 0.12, -(g.y + g.ny * 3.2)); boite.rotation.y = Math.atan2(g.nx, -g.ny);   // le modèle regarde vers +Z
  boite.name = "DS5"; scene.add(boite); DS5 = boite;
  const P = PINS.find(p => p.L.garage); if (P) { P.g.position.set(boite.position.x, 1.6, boite.position.z); }   // le repère « Ta voiture » au-dessus d'elle
  return true;
}

/* ---------- le mode documentaire : la caméra va de lieu en lieu pendant que le narrateur parle ---------- */
const CINE = { on: false, plans: [], i: 0, t0: 0 };
function sujet(nom) {
  const n = String(nom || "").toLowerCase(), id = LIEU_DE[n] || n, P = PINS.find(p => p.L.id === id && !p.L.bord);
  if (P) return { c: new THREE.Vector3(P.x, Math.max(2, P.h * 0.5), -P.y), r: Math.max(40, P.b ? Math.sqrt(aireDe(P.b.pp)) * 2.2 + P.h * 1.5 : 30) };
  if (/voiture|rue|circul/.test(n) && VOITURES.length) { const v = VOITURES[Math.floor(Math.random() * VOITURES.length)]; if (v) return { suivre: { get position() { return new THREE.Vector3(v.x, 0.6, -v.y); } }, r: 14 }; }
  if (/bus/.test(n) && BUS.size) { const o = [...BUS.values()][0]; return { suivre: o.m, r: 22 }; }
  const P0 = PINS.find(p => p.L.ici); return { c: new THREE.Vector3(P0 ? P0.x : 0, 0, P0 ? -P0.y : 0), r: 260, large: true };
}
function planCine(i) { const pl = CINE.plans[i]; CINE.i = i; CINE.t0 = performance.now(); pl.S = sujet(pl.sujet); pl.a0 = Math.random() * Math.PI * 2;
  camera.fov = { gros_plan: 30, insert: 30, etablissement: 42, survol: 48, plongee: 42, contre_plongee: 50, orbite: 38, panoramique: 40 }[pl.cadrage] || 38; camera.updateProjectionMatrix();
  if (HK && HK.cine) HK.cine({ i, n: CINE.plans.length, sous_titre: pl.sous_titre || "" }); }
function majCine() {
  let pl = CINE.plans[CINE.i], u = (performance.now() - CINE.t0) / 1000 / pl.duree;
  if (u >= 1) { if (CINE.i + 1 < CINE.plans.length) { planCine(CINE.i + 1); pl = CINE.plans[CINE.i]; u = 0; } else { cinemaStop(); return; } }
  const S = pl.S, k = u * u * (3 - 2 * u) * 0.35 + u * 0.65, c = S.suivre ? S.suivre.position.clone().add(new THREE.Vector3(0, 1, 0)) : S.c;
  const proche = { gros_plan: 0.45, insert: 0.4, plongee: 0.7, contre_plongee: 0.55, survol: 1.3, etablissement: 1.2 }[pl.cadrage] || 0.9, r = (pl.distance || S.r * proche);
  const a = pl.a0 + (pl.cadrage === "orbite" ? (k - 0.5) * 1.2 : (k - 0.5) * 0.45), h = pl.hauteur ?? ({ plongee: r * 1.1, survol: r * 0.8, contre_plongee: 2, gros_plan: r * 0.35 }[pl.cadrage] ?? r * 0.5);
  camera.position.set(c.x + Math.cos(a) * r, c.y + h, c.z + Math.sin(a) * r); controls.target.copy(c); camera.lookAt(c);
}
function cinema(plans, mode) {
  const P = (plans || []).filter(Boolean).map(p => ({ ...p, duree: Math.max(1.5, Math.min(20, +p.duree || 5)) })); if (!P.length) return;
  if (CINE.on && mode === "enchainer") { CINE.plans.push(...P); return; }
  VOL = null; FOCUS = null; ORBITE = null; SUIVI = null; CINE.plans = P; CINE.on = true; CINE.fov = camera.fov; controls.enabled = false; planCine(0);
}
function cinemaStop() { if (!CINE.on) return; CINE.on = false; controls.enabled = true; camera.fov = CINE.fov || 38; camera.updateProjectionMatrix(); if (HK && HK.cine) HK.cine(null); }

const API = {
  camera, controls, renderer, scene, lieu: LIEU, demarrer,
  ouvrir(id) { const P = PINS.find(p => p.L.id === id); if (!P) { ATTENTE = id; return; } if (CINE.on) cinemaStop(); choisirLieu(P, false); },
  fermer() { FOCUS = null; ORBITE = null; SUIVI = null; DECOR.sel = null; },
  ensemble() { API.fermer(); vue("quartier"); },
  vue(k) { vue(k); },
  quartier(l) { allerA(l || (LIEU === "maison" ? "usine" : "maison")); },
  setDonnees(list) { DONNEES = list || []; majAlertes(); if (DECOR.fait) majDecor(); },
  setNuit(n) { nuit(!!n); },
  decalage(k) { SHIFT = k; },
  // Claude (connecteur) : tourner de X degrés, zoomer, vue du dessus ou rasante — toujours en vol doux
  orbit(a = {}) { const s = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)); let th = s.theta, r = s.radius, ph = s.phi;
    if (a.tourner) th += (Number(a.tourner) || 0) * Math.PI / 180; if (a.zoom === "avant") r *= 0.6; else if (a.zoom === "arriere") r *= 1.6;
    if (a.vue === "dessus") ph = 0.35; else if (a.vue === "rasante") ph = 1.25;
    r = Math.max(controls.minDistance + 2, Math.min(controls.maxDistance, r)); s.set(r, ph, th); FOCUS = null; ORBITE = null; SUIVI = null;
    voler(new THREE.Vector3().setFromSpherical(s).add(controls.target), controls.target.clone(), 1200); },
  vivant: () => VIVANT.data,
  trafic: () => ({ cle: TRAFIC.cle, lu_le: TRAFIC.lu, liste: TRAFIC.liste.map(x => ({ type: x.type, retard: x.retard, de: x.de, vers: x.vers, routes: x.routes })) }),
  chargerVoiture, cinema, cinemaStop, cinemaEnCours: () => CINE.on,
  arreteVol() { VOL = null; }, instantane() {},
  icone: id => svg(id), couleur: id => couleurs[id], ids: Object.keys(couleurs),
};
/* ---------- démarrage ---------- */
if (TEST || location.search.includes("regard")) Object.assign(window, { vue, suivreBus, ETAT: () => ({ s: !!SUIVI, f: !!FOCUS, v: !!VOL, t: TOUCHE, ar: controls.autoRotate }), PINS_: () => PINS.map(p => [p.L.id, Math.round(p.x), Math.round(p.y), Math.round(p.h), !!p.b]), choisirLieu, PINS, camera, controls, scene, THREE, majBus, BUS, VOITURES, RES: () => RESEAU, SOLX: () => SOL, dbg: () => ({ p: SOL && SOL.passages, c: SOL && cellSol(30, -22.3), r: surLaRue(30, -22.3, 15) }) });
async function demarrer() {
if (DEMARRE) return DEMARRE;
DEMARRE = (async () => { try {
  const chezMoi = LIEU === "maison";   // les bus TCL suivis sont ceux du bas de chez toi
  if (!chezMoi) { $("panel").hidden = true; const t = APP ? null : document.querySelector(".bar b"); if (t) t.lastChild.textContent = "Ton travail"; }
  const [q, carte] = await Promise.all([fn("jarvis-quartier", { lieu: LIEU }), chezMoi ? fn("jarvis-tcl", { quoi: "carte" }) : null]);
  if (!q || q.erreur) throw new Error(q?.erreur || "quartier introuvable");
  centre = q.centre;
  construireQuartier(q);
  { const R0 = (q.rayon || 700), G = new Map(); for (const b of BATS) { let x = 0, y = 0; for (const [a, c] of b.pp) { x += a; y += c; } x /= b.pp.length; y /= b.pp.length; const k = Math.floor(x / 20) + "|" + Math.floor(y / 20); (G.get(k) || G.set(k, []).get(k)).push([x, y]); }
    const prisParQuartier = (x, y) => { if (Math.abs(x) < R0 - 15 && Math.abs(y) < R0 - 15) return true; /* le quartier officiel : un carré de 1,4 km */ for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, c] of G.get((Math.floor(x / 20) + i) + "|" + (Math.floor(y / 20) + j)) || []) if (Math.hypot(a - x, c - y) < 6) return true; return false; };
    try { GPS = creerTuiles({ scene, centre, exclu: prisParQuartier, rayonRues: R0 - 20, grain: grainBitume }); } catch (e) { console.warn("carte GPS", e); } }
  if (carte && carte.ok) poserLignes(carte);
  try { REELS = await Promise.race([lireReels(centre, q.rayon || 700), new Promise((_, n) => setTimeout(() => n(new Error("lent")), 15000))]); } catch (_) { REELS = null; }
  RESEAU = construireReseau(q.routes || []); habillerRues(); try { poserPanneaux(); } catch (e) { console.warn("panneaux", e); }   // marquages, passages piétons et lampadaires, partout pareil
  if (SOL) habiller(q.sol);   // après les abribus (bancs) et les passages piétons (pas de voiture garée dessus)
  lancerCirculation();
  poserLieux();   // tes lieux Jarvis, aux vrais endroits
  if (LIEU === "usine") { const P = PINS.find(p => p.L.ici); if (P) setTimeout(() => choisirLieu(P), 600); }   // au travail : on arrive directement sur l'usine   // les rues de la carte : ce qui roule les suit
  $("msg").hidden = true;
  if (ATTENTE) { const id = ATTENTE; ATTENTE = null; API.ouvrir(id); }
  if (VOITURE_URL) chargerVoiture(VOITURE_URL).catch(e => console.warn("DS5", e));
  chargerImmeuble().catch(e => console.warn("immeuble", e));   // ton vrai immeuble ; en cas de souci, l'ancien reste affiché
  construireDecor();
  majAlertes(); if (NUIT) { lum.sol = null; NUIT = false; nuit(true); }   // le quartier vient d'être construit : on rallume ses lampadaires
  // les chantiers en cours (Grand Lyon) et ton point GPS
  (async () => { try { const ch = await fn("jarvis-quartier", { quoi: "chantiers", lieu: LIEU }); if (ch && ch.ok) window.__chantiers = poserChantiers(ch.liste || []); } catch (_) { /* tant pis : la carte reste sans chantiers */ } })();
  suivreMoi();
  lireTrafic(); setInterval(lireTrafic, 120000);
  setTimeout(majTrajet, 4000); setInterval(majTrajet, 60000);   // ton trajet vers l'usine, au moment de partir
  lireVivant(); setInterval(lireVivant, 300000);   // stations-service, Vélo'v, parkings : toutes les 5 minutes   // le trafic TomTom, toutes les 2 minutes (si la clé est rangée dans les Réglages)
  const vivre = async () => { try { const v = await fn("jarvis-tcl", { quoi: "vehicules" }); if (v && v.ok) majBus(v.bus || []); } catch (_) { /* prochain tour */ } };
  const passages = async () => { try { const p = await fn("jarvis-tcl", { quoi: "passages" }); if (p && p.ok) panneau(p); } catch (_) { /* prochain tour */ } };
  if (chezMoi) { vivre(); passages(); setInterval(vivre, 15000); setInterval(passages, 30000); }
  window.__pret = true;
} catch (e) { $("msg").hidden = false; $("msg").textContent = "Le quartier ne se charge pas : " + (e.message || e); window.__pret = "erreur"; DEMARRE = null; throw e; } })();
return DEMARRE; }

if (!APP) demarrer().catch(() => {});
requestAnimationFrame(boucle);
return API;
}
