import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { Plan } from '../types';
import { sanitary, sanitaryFootprints, SANITARY_FINISH } from '../sanitary';
import { M, type Seg, wallFrame } from './core';
import { buildCeilingSpotFixture } from './trackLights';

RectAreaLightUniformsLib.init();

const ceramic = new THREE.MeshStandardMaterial({ color: 0xfafaf7, roughness: 0.17 });
const chrome = new THREE.MeshStandardMaterial({ color: 0xd9dfe1, metalness: 0.92, roughness: 0.17 });
const white = new THREE.MeshStandardMaterial({ color: 0xf3f3ef, roughness: 0.32 });
const dark = new THREE.MeshStandardMaterial({ color: 0x424a4c, roughness: 0.4 });
const plateEdge = new THREE.MeshStandardMaterial({ color: 0xcaccc8, roughness: 0.4 });

function box(g: THREE.Group, x: number, h: number, z: number, w: number, height: number, d: number, mat: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * M, height * M, d * M), mat);
  mesh.position.set(x * M, h * M, z * M);
  g.add(mesh);
  return mesh;
}

function tube(g: THREE.Group, points: number[][], radius: number, mat: THREE.Material = chrome) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x * M, y * M, z * M)));
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, radius * M, 10, false), mat);
  g.add(mesh);
  return mesh;
}

function cylinder(g: THREE.Group, a: number[], b: number[], radius: number, mat: THREE.Material = chrome) {
  const start = new THREE.Vector3(...a.map(n => n * M));
  const end = new THREE.Vector3(...b.map(n => n * M));
  const delta = end.clone().sub(start);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * M, radius * M, delta.length(), 24), mat);
  mesh.position.copy(start).add(end).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
  g.add(mesh);
  return mesh;
}

// Closed-bottom ceramic shell with a real recessed bowl, rather than a solid white block.
// Each loop is [width, depth, centre-Z, height, corner exponent, centre-X?].
function bowl(g: THREE.Group, loops: number[][]) {
  const positions: number[] = [], indices: number[] = [];
  const N = 64;
  for (const [w, d, z, h, exponent, x = 0] of loops) {
    for (let i = 0; i < N; i++) {
      const t = i / N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      positions.push((x + Math.sign(c) * Math.abs(c) ** exponent * w / 2) * M, h * M, (z + Math.sign(s) * Math.abs(s) ** exponent * d / 2) * M);
    }
  }
  for (let k = 0; k < loops.length - 1; k++) {
    for (let i = 0; i < N; i++) {
      const a = k * N + i, b = k * N + (i + 1) % N;
      indices.push(a, a + N, b + N, a, b + N, b);
    }
  }
  const last = loops[loops.length - 1];
  const center = positions.length / 3;
  positions.push((last[5] ?? 0) * M, last[3] * M, last[2] * M);
  for (let i = 0; i < N; i++) indices.push(center, (loops.length - 1) * N + (i + 1) % N, (loops.length - 1) * N + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = ceramic.clone();
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, mat);
  g.add(mesh);
  return mesh;
}

function tileMaterial(floor: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Grout (darker than before for visible contrast)
  ctx.fillStyle = floor ? '#d4d1c8' : '#ebebea';
  ctx.fillRect(0, 0, 256, 256);
  // Tile face
  ctx.fillStyle = floor ? '#d4d1c8' : '#f4f4f2';
  ctx.fillRect(2, 2, 252, 252);
  if (floor) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(2, 2, 252, 252);
    ctx.clip();
    // Soft tonal variation — lighter and darker patches for stone depth
    for (let i = 0; i < 10; i++) {
      const x = Math.random() * 256, y = Math.random() * 256, r = 30 + Math.random() * 90;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, Math.random() > 0.4 ? 'rgba(222,217,208,0.025)' : 'rgba(130,125,118,0.02)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    // Fine grain / pores
    ctx.globalAlpha = 0.012;
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#dedad1' : '#a8a39a';
      ctx.fillRect(Math.random() * 252 + 2, Math.random() * 252 + 2, 1.5, 1.5);
    }
    // Subtle veins
    ctx.globalAlpha = 0.015;
    ctx.strokeStyle = '#a8a49c';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * 60, Math.random() * 256);
      ctx.quadraticCurveTo(60 + Math.random() * 136, Math.random() * 256, 196 + Math.random() * 60, Math.random() * 256);
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // Baked-in shadow: dark gradient along the bottom & right inside edges of the tile
  // (simulates the shadow a raised tile casts into the adjacent grout, regardless of light angle)
  const shadowW = 4;
  ctx.globalAlpha = floor ? 0.08 : 0.06;
  // bottom edge shadow
  const gb = ctx.createLinearGradient(0, 254 - shadowW, 0, 254);
  gb.addColorStop(0, 'rgba(0,0,0,0)'); gb.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = gb; ctx.fillRect(2, 254 - shadowW, 252, shadowW);
  // right edge shadow
  const gr = ctx.createLinearGradient(254 - shadowW, 0, 254, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = gr; ctx.fillRect(254 - shadowW, 2, shadowW, 252);
  // top & left highlight (tile edge facing the light)
  ctx.globalAlpha = floor ? 0.04 : 0.03;
  const gt = ctx.createLinearGradient(0, 2, 0, 2 + shadowW);
  gt.addColorStop(0, 'rgba(255,255,255,1)'); gt.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gt; ctx.fillRect(2, 2, 252, shadowW);
  const gl = ctx.createLinearGradient(2, 0, 2 + shadowW, 0);
  gl.addColorStop(0, 'rgba(255,255,255,1)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gl; ctx.fillRect(2, 2, shadowW, 252);
  ctx.globalAlpha = 1;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  // Bump map: white tile face raised above dark grout lines
  const bc = document.createElement('canvas');
  bc.width = bc.height = 256;
  const bctx = bc.getContext('2d')!;
  bctx.fillStyle = '#111'; // grout = low
  bctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#fff'; // tile face = high
  bctx.fillRect(2, 2, 252, 252);
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: floor ? 0.012 : 0.008, roughness: floor ? 0.8 : 0.3, side: THREE.DoubleSide });
}

function finishes(plan: Plan, root: THREE.Group) {
  const wallTile = tileMaterial(false), floorTile = tileMaterial(true);
  for (const room of plan.rooms.filter(r => r.id === 'bad' || r.id === 'toilet')) {
    const floorShape = new THREE.Shape(room.polygon.map(p => new THREE.Vector2(p.x * M, -p.y * M)));
    if (room.id === 'bad') {
      const s = sanitary.shower;
      floorShape.holes.push(new THREE.Path([
        new THREE.Vector2(s.x0 * M, -s.y0 * M), new THREE.Vector2(s.x1 * M, -s.y0 * M),
        new THREE.Vector2(s.x1 * M, -s.y1 * M), new THREE.Vector2(s.x0 * M, -s.y1 * M),
      ]));
    }
    const floorGeo = new THREE.ShapeGeometry(floorShape);
    const pos = floorGeo.getAttribute('position'), uv = floorGeo.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 0.3, pos.getY(i) / 0.3);
    const floor = new THREE.Mesh(floorGeo, floorTile);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 2 * M;
    root.add(floor);
    const tileHeight = plan.floorHeight;
    room.polygon.forEach((a, i) => {
      const b = room.polygon[(i + 1) % room.polygon.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
      const panel = (from: number, to: number, bottom: number, top: number) => {
        if (to - from < 1 || top - bottom < 1) return;
        const geo = new THREE.PlaneGeometry((to - from) * M, (top - bottom) * M);
        const p = geo.getAttribute('position'), u = geo.getAttribute('uv');
        for (let j = 0; j < p.count; j++) u.setXY(j, (p.getX(j) + (from + to) / 2 * M) / 0.25, (p.getY(j) + (top + bottom) / 2 * M) / 0.2);
        const mesh = new THREE.Mesh(geo, wallTile);
        mesh.rotation.y = -Math.atan2(uy, ux);
        mesh.position.set((a.x + ux * (from + to) / 2 - uy * SANITARY_FINISH) * M, (bottom + top) / 2 * M, (a.y + uy * (from + to) / 2 + ux * SANITARY_FINISH) * M);
        root.add(mesh);
      };
      const cuts = plan.openings.flatMap(o => {
        const w = plan.walls.find(w => w.id === o.wallId);
        if (!w) return [];
        const f = wallFrame(w);
        if (Math.abs(f.ux * uy - f.uy * ux) > 0.01) return [];
        const distance = Math.abs((a.x - w.a.x) * -f.uy + (a.y - w.a.y) * f.ux);
        if (Math.abs(distance - w.thickness / 2) > 1) return [];
        const start = (w.a.x + f.ux * o.offset - a.x) * ux + (w.a.y + f.uy * o.offset - a.y) * uy;
        const end = start + (f.ux * ux + f.uy * uy) * o.width;
        const from = Math.max(0, Math.min(start, end)), to = Math.min(len, Math.max(start, end));
        return to > from ? [{ from, to, height: o.height }] : [];
      }).sort((a, b) => a.from - b.from);
      let cursor = 0;
      for (const cut of cuts) {
        panel(cursor, cut.from, 0, tileHeight);
        panel(cut.from, cut.to, cut.height, tileHeight);
        cursor = cut.to;
      }
      panel(cursor, len, 0, tileHeight);
    });
  }
}

const brushed = new THREE.MeshStandardMaterial({ color: 0xb9bdbf, metalness: 0.85, roughness: 0.38 });

// Ideal Standard Oleas M2 dual-flush plate, 234 × 154 × 8.5 mm, white: two square-cornered keys side by side.
function flushPlate(g: THREE.Group, centreHeight: number) {
  box(g, 0, centreHeight, 4.25, 234, 154, 8.5, plateEdge);
  box(g, 0, centreHeight, 7.5, 230, 150, 3, white);
  for (const [x, w] of [[-46, 112], [65, 72]]) {
    box(g, x, centreHeight, 9.5, w + 2, 114, 2, plateEdge);
    box(g, x, centreHeight, 11, w, 112, 3, white);
  }
}

// SensoWash D-Neo Compact (378 × 575 × 405): D-shaped body with flat vertical sides whose underside
// sweeps from the floor-side rear up to the rounded front; closed flat lid and a full-width rear
// washlet unit flush with the lid, with a fine seam and side button panel.
function sensoWash(g: THREE.Group, W: number, P: number, seatTop: number, height: number) {
  const unitD = 120, lidT = 14, lidTop = seatTop + lidT, rim = seatTop - 22, bottom = lidTop - height;
  const prism = (w: number, d: number, z: number, y0: number, y1: number, e: number) =>
    bowl(g, [[1, 1, z, y0, e], [w, d, z, y0, e], [w, d, z, y1, e], [1, 1, z, y1, e]]);
  // Ceramic body: rear bottom low against the wall, underside rising in a curve to the front.
  bowl(g, [
    [1, 1, P * 0.17, bottom, 0.45],
    [W * 0.9, P * 0.34, P * 0.17, bottom, 0.45],
    [W * 0.94, P * 0.62, P * 0.31, bottom + 110, 0.45],
    [W * 0.98, P * 0.88, P * 0.44, rim - 120, 0.48],
    [W, P, P / 2, rim - 25, 0.5],
    [W, P, P / 2, rim, 0.5],
    [1, 1, P / 2, rim, 0.5],
  ]);
  // Seat ring (closed, so only its edge shows) and the flat lid over the front part.
  prism(W - 4, P - 6, P / 2 + 1, rim, seatTop, 0.5);
  prism(W - 2, P - unitD - 4, (unitD + P) / 2 + 1, seatTop, lidTop, 0.5);
  // Rear washlet unit: full width, top flush with the lid, slightly rounded.
  const unit = new THREE.Mesh(new RoundedBoxGeometry((W - 4) * M, (lidTop - rim + 4) * M, unitD * M, 3, 6 * M), ceramic);
  unit.position.set(0, ((lidTop + rim - 4) / 2) * M, (unitD / 2) * M);
  g.add(unit);
  box(g, 0, lidTop - 1, unitD + 1, W - 30, 2, 2, plateEdge); // seam between unit and lid
  box(g, W / 2 - 1, (lidTop + rim) / 2, unitD - 30, 2, 22, 30, plateEdge); // side buttons
  box(g, 25, lidTop + 0.5, unitD / 2, 18, 1, 4, plateEdge); // logo
}

// Wall-hung Duravit D-Neo pans: the bathroom's D-Neo Rimless (370 × 540 × 400) and the
// toilet room's SensoWash D-Neo Compact shower-toilet (378 × 575 × 405). Seat top 430 mm.
function toilet(t: typeof sanitary.toilet | typeof sanitary.bathroomToilet) {
  const g = new THREE.Group();
  g.name = t.id;
  g.position.set((t.wallX - t.cisternDepth) * M, 0, t.y * M);
  g.rotation.y = -Math.PI / 2;
  const cladding = tileMaterial(false);
  cladding.map!.repeat.set(t.cisternWidth / 250, t.cisternHeight / 200);
  box(g, 0, t.cisternHeight / 2, -t.cisternDepth / 2, t.cisternWidth, t.cisternHeight, t.cisternDepth, cladding);
  box(g, 0, t.cisternHeight + 8, -t.cisternDepth / 2, t.cisternWidth + 4, 16, t.cisternDepth + 4, white);
  const W = t.width, P = t.projection, seat = 20, rim = t.panTop - seat, base = t.panTop - t.height;
  if (t.washlet) {
    sensoWash(g, W, P, t.panTop, t.height);
    flushPlate(g, 1000);
    return g;
  }
  // Ceramic body: narrow at its underside, flaring to a softly squared rim; recessed bowl inside.
  bowl(g, [
    [W * 0.7, P * 0.62, P * 0.48, Math.max(base + 60, rim - 230), 0.7],
    [W * 0.95, P * 0.97, P * 0.5, rim - 70, 0.55],
    [W, P, P / 2, rim, 0.5],
    [W - 80, P - 140, P / 2 + 30, rim - 6, 0.7],
    [W * 0.36, P * 0.3, P / 2 + 45, rim - 170, 1],
  ]);
  // Flat soft-close seat following the pan outline, open in the middle.
  bowl(g, [[W, P - 30, P / 2 + 10, rim + 1, 0.5], [W, P - 30, P / 2 + 10, t.panTop, 0.5], [W - 90, P - 160, P / 2 + 35, t.panTop, 0.7], [W - 90, P - 160, P / 2 + 35, rim + 1, 0.7], [W - 90, P - 160, P / 2 + 35, rim, 0.7]]).geometry.setDrawRange(0, 64 * 6 * 4);
  // Lid stood up against the false wall, slightly tilted back.
  const lid = new THREE.Mesh(new THREE.BoxGeometry((W - 10) * M, (P - 120) * M, 16 * M), ceramic);
  lid.position.set(0, (t.panTop + (P - 120) / 2 - 8) * M, 40 * M);
  lid.rotation.x = -0.12;
  g.add(lid);
  flushPlate(g, 1000);
  return g;
}

// Ideal Standard Tempo 37 × 21 cm hand basin with an Ideal Standard Connect Air cold tap in the
// right-hand tap hole, chrome bottle trap with wall rosette, and a Schell Comfort angle valve.
function handBasin(b: typeof sanitary.handbasin) {
  const g = new THREE.Group();
  const { width: w, projection: d, top } = b;
  const bowlX = -35, drainZ = d / 2 + 10, drainY = top - 95;
  bowl(g, [
    [w - 50, d - 40, d / 2, top - 130, 0.5],
    [w, d, d / 2, top, 0.35],
    [w - 160, d - 55, d / 2 + 8, top - 5, 0.5, bowlX],
    [w * 0.4, d * 0.4, drainZ, drainY, 0.85, bowlX],
  ]);
  cylinder(g, [bowlX, drainY - 2, drainZ], [bowlX, drainY + 1, drainZ], 14);
  // Connect Air: slim body 126 mm tall, spout reaching 115 mm with its outlet 85 mm above the deck.
  const tapX = w / 2 - 60, tapZ = 40;
  cylinder(g, [tapX, top, tapZ], [tapX, top + 6, tapZ], 22);
  cylinder(g, [tapX, top + 6, tapZ], [tapX, top + 112, tapZ], 13);
  cylinder(g, [tapX, top + 100, tapZ], [tapX, top + 100, tapZ + 115], 8);
  cylinder(g, [tapX, top + 100, tapZ + 112], [tapX, top + 85, tapZ + 112], 8);
  box(g, tapX, top + 120, tapZ - 8, 8, 12, 40, chrome);
  // Bottle trap: tailpipe, chrome cup, horizontal wall pipe and round rosette.
  const trapY = top - 290;
  cylinder(g, [bowlX, drainY - 2, drainZ], [bowlX, trapY + 40, drainZ], 16);
  cylinder(g, [bowlX, trapY - 45, drainZ], [bowlX, trapY + 40, drainZ], 30);
  cylinder(g, [bowlX, trapY + 15, drainZ], [bowlX, trapY + 15, 4], 16);
  cylinder(g, [bowlX, trapY + 15, 0], [bowlX, trapY + 15, 8], 34);
  // Angle valve below the basin with a braided hose up to the tap.
  const valveY = top - 330, valveX = tapX;
  cylinder(g, [valveX, valveY, 0], [valveX, valveY, 6], 26);
  cylinder(g, [valveX, valveY, 6], [valveX, valveY, 45], 10);
  cylinder(g, [valveX, valveY, 45], [valveX, valveY + 30, 45], 10);
  cylinder(g, [valveX - 10, valveY, 45], [valveX - 35, valveY, 45], 6);
  cylinder(g, [valveX - 35, valveY - 9, 45], [valveX - 35, valveY + 9, 45], 9);
  tube(g, [[valveX, valveY + 30, 45], [valveX, top - 140, 45], [tapX, top - 20, tapZ]], 4);
  return g;
}

// Hansgrohe Logis 100 CoolStart: SoftCube single-lever body, 163 mm tall, spout outlet
// 93 mm above the deck reaching 108 mm; no pop-up rod behind it.
function logisTap(g: THREE.Group, top: number, z: number) {
  const body = new THREE.Mesh(new RoundedBoxGeometry(46 * M, 140 * M, 52 * M, 3, 10 * M), chrome);
  body.position.set(0, (top + 70) * M, z * M);
  g.add(body);
  const spout = new THREE.Mesh(new RoundedBoxGeometry(38 * M, 26 * M, 90 * M, 3, 9 * M), chrome);
  spout.position.set(0, (top + 106) * M, (z + 63) * M);
  g.add(spout);
  cylinder(g, [0, top + 92, z + 96], [0, top + 94, z + 96], 10, dark);
  const lever = new THREE.Mesh(new RoundedBoxGeometry(22 * M, 18 * M, 62 * M, 3, 6 * M), chrome);
  lever.position.set(0, (top + 152) * M, (z - 6) * M);
  g.add(lever);
}

// Vanity unit: wall-hung cabinet (800×440×550 mm) with the Ideal Standard Tesi 80 cm basin (OBJ).
// OBJ coordinates: mm, X centred at 0, basin rim at Y=850, bowl from Y=693.5 (drain) up to Y=850,
// depth Z=0 (wall) to Z=462. After the group's -π/2 Y-rotation: OBJ X → wall direction, OBJ Z → room.
// The basin rim (Y=850) sits flush with the cabinet top — the bowl recesses into the cabinet space.
function vanityBasin(b: typeof sanitary.basin) {
  const g = new THREE.Group();
  // Cabinet shell: open top so the basin drops in flush with the countertop rim.
  // Standard vanity height 850 mm; 550 mm tall → bottom at 300 mm.
  const cabBot = 300, cabTop = 850, cabD = 440, t = 18;
  box(g, 0, cabBot + t/2, cabD/2, 800, t, cabD, white);                   // bottom panel
  box(g, -(400-t/2), (cabBot+cabTop)/2, cabD/2, t, 550, cabD, white);     // left side
  box(g,  (400-t/2), (cabBot+cabTop)/2, cabD/2, t, 550, cabD, white);     // right side
  box(g, 0, (cabBot+cabTop)/2, t/2, 800, 550, t, white);                  // back panel
  // Two drawer fronts (overlay, 18 mm thick). 253 mm each: 15 mm frame at bottom, 14 mm gap, 15 mm at top.
  // Lower: 315–568 mm; gap+handle: 568–582; Upper: 582–835 mm; top frame: 835–850 mm.
  const dz = cabD + 9; // drawer front face at cabD+18 mm from wall
  box(g, 0, cabBot + 15 + 126.5, dz, 796, 253, 18, white);           // lower: centre 441.5
  box(g, 0, cabBot + 15 + 253 + 14 + 126.5, dz, 796, 253, 18, white); // upper: centre 708.5
  // Chrome bar in the 14 mm gap between drawers.
  box(g, 0, cabBot + 15 + 253 + 7, dz + 2, 350, 10, 6, chrome);
  // Drain, trap and waste pipe.
  cylinder(g, [0, b.top - 116, b.projection / 2 + 25], [0, b.top - 112, b.projection / 2 + 25], 18);
  cylinder(g, [0, b.top - 120, b.projection / 2 + 25], [0, b.top - 285, b.projection / 2 + 25], 16);
  cylinder(g, [0, b.top - 285, b.projection / 2 + 25], [0, b.top - 285, 0], 16);
  cylinder(g, [0, b.top - 320, b.projection / 2 + 25], [0, b.top - 245, b.projection / 2 + 25], 31);
  cylinder(g, [0, b.top - 285, 0], [0, b.top - 285, 10], 37);
  // Tap: Hansgrohe Logis 100 CoolStart.
  logisTap(g, b.top, 55);
  box(g, 0, b.top - 38, 84, 24, 8, 3, dark);
  // Load the ceramic basin model asynchronously; falls back gracefully if the fetch fails.
  void new OBJLoader().loadAsync('/models/basin_tesi.obj').then(obj => {
    const mat = ceramic.clone();
    mat.side = THREE.DoubleSide;
    obj.traverse(o => { if (o instanceof THREE.Mesh) o.material = mat; });
    obj.scale.setScalar(M);
    g.add(obj);
  });
  return g;
}

// Hansgrohe Activera S Showerpipe 240: horizontal thermostat at 1200 mm, chrome riser with a
// Ø240 overhead shower on an arm, and a hand shower on a slider with its hose.
function showerPipe(g: THREE.Group, mixerHeight: number, headDiameter: number) {
  cylinder(g, [-160, mixerHeight, 75], [160, mixerHeight, 75], 26);
  for (const x of [-170, 170]) cylinder(g, [x - 10 * Math.sign(x), mixerHeight, 75], [x + 12 * Math.sign(x), mixerHeight, 75], 29);
  for (const x of [-75, 75]) cylinder(g, [x, mixerHeight, 0], [x, mixerHeight, 75], 12);
  for (const x of [-75, 75]) cylinder(g, [x, mixerHeight, 0], [x, mixerHeight, 4], 30);
  const riserZ = 50, top = 2200;
  cylinder(g, [0, mixerHeight + 25, riserZ], [0, top, riserZ], 11);
  cylinder(g, [0, mixerHeight + 25, 75], [0, mixerHeight + 25, riserZ], 11);
  cylinder(g, [0, top - 120, 0], [0, top - 120, riserZ], 18);
  cylinder(g, [0, top - 120, 0], [0, top - 120, 4], 28);
  tube(g, [[0, top, riserZ], [0, top + 18, riserZ + 30], [0, top + 18, riserZ + 380]], 10);
  const r = headDiameter / 2, headZ = riserZ + 380;
  cylinder(g, [0, top + 4, headZ], [0, top + 22, headZ], r);
  cylinder(g, [0, top + 2, headZ], [0, top + 4, headZ], r - 6, white);
  // Slider and hand shower.
  box(g, 0, 1850, riserZ + 20, 40, 60, 40, chrome);
  cylinder(g, [-5, 1850, riserZ + 40], [-30, 1720, riserZ + 75], 14);
  cylinder(g, [-30, 1720, riserZ + 75], [-38, 1880, riserZ + 75], 14);
  cylinder(g, [-38, 1880, riserZ + 60], [-42, 1900, riserZ + 110], 55);
  cylinder(g, [-42, 1900, riserZ + 111], [-42, 1900, riserZ + 113], 48, white);
  tube(g, [[-30, 1710, riserZ + 75], [-90, 1350, riserZ + 110], [-60, mixerHeight - 60, riserZ + 80], [0, mixerHeight - 30, 75]], 7);
}

function shower() {
  const s = sanitary.shower;
  const g = new THREE.Group();
  g.name = s.id;
  // A shallow visual recess, flush with the structural floor and below the tiled floor.
  const showerTile = tileMaterial(true);
  showerTile.map!.repeat.set((s.x1 - s.x0) / 300, (s.y1 - s.y0) / 300);
  box(g, (s.x0 + s.x1) / 2, 0, (s.y0 + s.y1) / 2, s.x1 - s.x0, 2, s.y1 - s.y0, showerTile);
  // Easy Drain Multi 70 cm: flush brushed-steel cover with a perforated pattern.
  const drainY = 465;
  box(g, s.x1 - 80, 1.5, drainY, s.drainWidth, 3, s.drainLength, brushed);
  for (let row = 0; row < 30; row++) for (const dx of [-22, 0, 22]) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(4 * M, 4 * M, 1 * M, 10), dark);
    hole.position.set((s.x1 - 80 + dx + (row % 2 ? 11 : 0)) * M, 3.2 * M, (drainY - s.drainLength / 2 + 25 + row * 22) * M);
    g.add(hole);
  }
  // Royal fixed walk-in screen: frameless clear glass, two chrome wall clamps and a stabiliser bar.
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xe4f6f8, roughness: 0.03, transparent: true, opacity: 0.13, metalness: 0, depthWrite: false });
  glass.userData.noShadow = true;
  box(g, s.x1 - s.screenWidth / 2, s.screenHeight / 2 + 5, s.y1, s.screenWidth, s.screenHeight, 8, glass);
  for (const h of [400, 1600]) {
    box(g, s.x1 - 8, h, s.y1, 16, 50, 26, chrome);
    box(g, s.x1 - 30, h, s.y1, 30, 40, 22, chrome);
  }
  const barX = s.x1 - s.screenWidth + 120, barH = s.screenHeight - 40;
  cylinder(g, [barX, barH, s.y1], [barX, barH, s.y0], 9);
  box(g, barX, barH, s.y1 - 10, 30, 30, 22, chrome);
  cylinder(g, [barX, barH, s.y0], [barX, barH, s.y0 + 8], 22);
  const fitting = new THREE.Group();
  fitting.position.set(s.x1 * M, 0, drainY * M);
  fitting.rotation.y = -Math.PI / 2;
  showerPipe(fitting, s.mixerHeight, s.headDiameter);
  g.add(fitting);
  return g;
}

// Zehnder Zeta 160 × 60 towel radiator, RAL 9016 gloss white: groups of flat horizontal tubes
// with wider gaps between the groups for hanging towels.
function towelRadiator(r: typeof sanitary.radiator) {
  const g = new THREE.Group();
  g.name = r.id;
  g.position.set(r.wallX * M, r.bottom * M, r.y * M);
  g.rotation.y = Math.PI / 2;
  const gloss = new THREE.MeshStandardMaterial({ color: 0xf6f6f1, roughness: 0.2 });
  const z = 60, groups = [10, 9, 8, 7], pitch = 34, groupGap = 110;
  const span = groups.reduce((a, n) => a + n * pitch, 0) + groupGap * (groups.length - 1);
  for (const x of [-r.width / 2 + 15, r.width / 2 - 15]) box(g, x, r.height / 2, z, 30, r.height, 30, gloss);
  let y = r.height - (r.height - span) / 2 - pitch / 2;
  for (const n of groups) {
    for (let i = 0; i < n; i++, y -= pitch) box(g, 0, y, z, r.width - 30, 24, 14, gloss);
    y -= groupGap;
  }
  for (const x of [-r.width / 2 + 15, r.width / 2 - 15]) for (const h of [120, r.height - 120]) cylinder(g, [x, h, 0], [x, h, z - 15], 9, gloss);
  cylinder(g, [-r.width / 2 + 15, -37, z], [-r.width / 2 + 15, 0, z], 9, chrome);
  cylinder(g, [r.width / 2 - 15, -37, z], [r.width / 2 - 15, 0, z], 9, chrome);
  return g;
}

// Three-spot ceiling track light (black, 300×100 mm base, Ø65 spots).
// Spot 1 → bathroom toilet, Spot 2 → opposite/west wall, Spot 3 → vanity/sink.
function bathroomSpotlight(plan: Plan, root: THREE.Group) {
  const ceilH = plan.floorHeight;
  const rx = 5334, rz = 1600; // mount centre = l-bad ceiling point in room coords

  const g = new THREE.Group();
  g.name = 'bathroom-ceiling-spotlight';

  const black = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.5, metalness: 0.35 });
  const bulbGlow = new THREE.MeshStandardMaterial({ color: 0xfff9e8, emissive: 0xfff9e8, emissiveIntensity: 2.5 });

  // Base plate: 100 mm (X) × 20 mm (Y) × 300 mm (Z), flush against ceiling
  const plate = new THREE.Mesh(new THREE.BoxGeometry(100 * M, 20 * M, 300 * M), black);
  plate.position.set(rx * M, (ceilH - 10) * M, rz * M);
  g.add(plate);

  // World-space aim targets [room-x, height, room-y]
  const aims: Array<[number, number, number]> = [
    [6200,  400, 1450],  // bathroom toilet (east wall, pan height)
    [4500, 1200, 1500],  // opposite west wall (mid-height)
    [6200,  850, 2530],  // vanity sink (counter height)
  ];
  const offsets = [-100, 0, 100] as const; // spot Z offsets along 300 mm plate

  for (let i = 0; i < 3; i++) {
    const oz = offsets[i];
    const collarPos = new THREE.Vector3(rx * M, (ceilH - 20) * M, (rz + oz) * M);
    const aim      = new THREE.Vector3(aims[i][0] * M, aims[i][1] * M, aims[i][2] * M);
    const dir      = aim.clone().sub(collarPos).normalize();
    const quat     = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);

    // Pivot collar (Ø70, 15 mm tall)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(35 * M, 35 * M, 15 * M, 24), black);
    collar.position.copy(collarPos);
    g.add(collar);

    // Spot body (Ø65, 115 mm long) tilted toward aim
    const body = new THREE.Mesh(new THREE.CylinderGeometry(32.5 * M, 32.5 * M, 115 * M, 24), black);
    body.quaternion.copy(quat);
    body.position.copy(collarPos).addScaledVector(dir, 57.5 * M);
    g.add(body);

    // Glowing aperture disc
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(18 * M, 18 * M, 4 * M, 24), bulbGlow);
    bulb.quaternion.copy(quat);
    bulb.position.copy(collarPos).addScaledVector(dir, 113 * M);
    g.add(bulb);

    // SpotLight (same pattern as trackLights.ts)
    const spot = new THREE.SpotLight(0xfff8e8, 3.6, 6, THREE.MathUtils.degToRad(40), 0.4, 2);
    spot.position.copy(collarPos).addScaledVector(dir, 60 * M);
    spot.target.position.copy(aim);
    spot.castShadow = false;
    spot.userData.ceilingLight = true;
    g.add(spot, spot.target);
  }

  root.add(g);
}


export function buildSanitary(plan: Plan) {
  const root = new THREE.Group();
  root.name = 'fixed-sanitary';
  finishes(plan, root);
  if (plan.rooms.some(r => r.id === 'bad')) {
    root.add(toilet(sanitary.bathroomToilet), shower());
    const b = sanitary.basin;
    const washbasin = vanityBasin(b);
    washbasin.name = b.id;
    washbasin.position.set(b.wallX * M, 0, b.y * M);
    washbasin.rotation.y = -Math.PI / 2;
    // Mirror cabinet: 800×700×157 mm, two mirror doors, LED side panels extending outward.
    const mcBot = 1225, mcH = 700, mcW = 800, mcD = 157, mcMid = mcBot + mcH / 2;
    const ledPanelW = 30; // mm each panel protrudes beyond cabinet edge
    const mirrorGlass = new THREE.MeshStandardMaterial({ color: 0xc5cdd2, metalness: 0.95, roughness: 0.05 });
    const cabinetWhite = new THREE.MeshStandardMaterial({ color: 0xf4f4f2, roughness: 0.45 });
    const ledSideMat  = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffdf8, emissiveIntensity: 3.5 });
    // Cabinet body: full 800 mm width
    box(washbasin, 0, mcMid, mcD / 2, mcW, mcH, mcD, cabinetWhite);
    // Two large frameless mirror doors covering the full cabinet front, 2 mm centre gap
    const doorW = mcW / 2 - 1; // 399 mm each
    box(washbasin, -(doorW / 2 + 1), mcMid, mcD + 2, doorW, mcH - 2, 3, mirrorGlass);
    box(washbasin,  (doorW / 2 + 1), mcMid, mcD + 2, doorW, mcH - 2, 3, mirrorGlass);
    // LED side panels: extend outward beyond cabinet. Only +Z (front) face is emissive.
    // BoxGeometry material order: [+X, -X, +Y, -Y, +Z(front), -Z(back)]
    const ledSx = mcW / 2 + ledPanelW / 2; // 415 mm from centre
    const ledPanelMats = [cabinetWhite, cabinetWhite, cabinetWhite, cabinetWhite, ledSideMat, cabinetWhite];
    for (const sx of [-ledSx, ledSx]) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(ledPanelW * M, mcH * M, mcD * M), ledPanelMats);
      mesh.position.set(sx * M, mcMid * M, (mcD / 2) * M);
      washbasin.add(mesh);
    }
    // RectAreaLights: side panels emit toward the room (+Z in group local space)
    for (const sx of [-ledSx, ledSx]) {
      const ll = new THREE.RectAreaLight(0xfffdf8, 10, ledPanelW * M, mcH * M);
      ll.position.set(sx * M, mcMid * M, (mcD + 5) * M);
      ll.rotation.y = Math.PI;
      ll.userData.ceilingLight = true;
      washbasin.add(ll);
    }
    root.add(washbasin);
    bathroomSpotlight(plan, root);
    const s = sanitary.shower;
    root.add(buildCeilingSpotFixture(
      s.x1 - 500, (s.y0 + s.y1) / 2, plan.floorHeight,
      [[s.x1 - 500, 0, (s.y0 + s.y1) / 2]],
    ));
    root.add(towelRadiator(sanitary.radiator));
  }
  if (plan.rooms.some(r => r.id === 'toilet')) {
    root.add(toilet(sanitary.toilet));
    const b = sanitary.handbasin, handbasin = handBasin(b);
    handbasin.name = b.id;
    handbasin.position.set(b.x * M, 0, b.wallY * M);
    handbasin.rotation.y = Math.PI;
    root.add(handbasin);
  }
  return root;
}

export function sanitarySegments(plan: Plan): Seg[] {
  return sanitaryFootprints.filter(f => plan.rooms.some(r => r.id === (f.id.startsWith('toilet-') ? 'toilet' : 'bad'))).map(f => {
    const wide = f.width >= f.depth;
    const a = wide ? { x: f.x - f.width / 2, y: f.y } : { x: f.x, y: f.y - f.depth / 2 };
    const b = wide ? { x: f.x + f.width / 2, y: f.y } : { x: f.x, y: f.y + f.depth / 2 };
    return { wall: { id: f.id, kind: 'interior', a, b, thickness: wide ? f.depth : f.width }, from: 0, to: wide ? f.width : f.depth, bottom: 0, top: 2000 };
  });
}