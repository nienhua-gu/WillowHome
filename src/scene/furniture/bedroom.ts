import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Furniture } from '../../types';
import { M } from '../core';

// Local -y is the back wall. All heights start at the furniture's underside;
// buildFurniture applies the elevation for wall-hung pieces.
function parts(f: Furniture) {
  const g = new THREE.Group();
  const main = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.8 });
  const shade = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color).multiplyScalar(0.65), roughness: 0.85 });
  const box = (name: string, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, mat: THREE.Material, radius = 0) => {
    const w = (x1 - x0) * M, d = (y1 - y0) * M, h = (z1 - z0) * M;
    const geo = radius > 0
      ? new RoundedBoxGeometry(w, h, d, 3, Math.min(radius * M, w / 2, d / 2, h / 2))
      : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.position.set((x0 + x1) / 2 * M, (z0 + z1) / 2 * M, (y0 + y1) / 2 * M);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  return { g, box, main, shade, hw: f.width / 2, hd: f.depth / 2, h: f.height };
}

export function bed(f: Furniture) {
  const { g, box, hw, hd } = parts(f);
  g.name = 'scandinavian-bed';

  // Fixed dimensions from spec: lying height 400 mm, headboard top 930 mm.
  const LYE   = 400;  // top of mattress
  const HB_H  = 930;  // headboard top from floor
  const LEG_H = 180;  // leg height
  const FRAME_H = 250; // frame top (platform)
  const MAT_H = LYE;   // mattress top = lying height

  const oak    = new THREE.MeshStandardMaterial({ color: 0xd4a574, roughness: 0.65 });
  const metal  = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.6 });
  const fabric = new THREE.MeshStandardMaterial({ color: 0xc8c8c0, roughness: 0.95 }); // grey upholstery
  const linen  = new THREE.MeshStandardMaterial({ color: 0xf8f6f2, roughness: 0.95 }); // white bedding
  const duvetMat = new THREE.MeshStandardMaterial({ color: 0xf2f0ec, roughness: 1.0 });

  // Angled oak legs — 4 corners + 2 centre foot-end
  const legW = 45, splay = 12;
  const legDefs: [number, number, number, number][] = [
    [-hw + 80,  -hd + 80,  -1, -1],
    [ hw - 80,  -hd + 80,   1, -1],
    [-hw + 80,   hd - 80,  -1,  1],
    [ hw - 80,   hd - 80,   1,  1],
    [-hw * 0.3,  hd - 80,  -1,  1],
    [ hw * 0.3,  hd - 80,   1,  1],
  ];
  for (let i = 0; i < legDefs.length; i++) {
    const [lx, ly, sx, sy] = legDefs[i];
    const geo = new THREE.BoxGeometry(legW * M, LEG_H * M, legW * M);
    const leg = new THREE.Mesh(geo, oak);
    leg.name = `leg-${i}`;
    leg.position.set((lx + sx * splay / 2) * M, LEG_H / 2 * M, (ly + sy * splay / 2) * M);
    leg.rotation.set(sy * 0.07, 0, -sx * 0.07);
    leg.castShadow = leg.receiveShadow = true;
    g.add(leg);
  }

  // Oak platform frame
  box('frame', -hw, -hd + 60, hw, hd, LEG_H, FRAME_H, oak, 8);

  // White mattress — slightly inset, rises to lying height
  const matTop = MAT_H;
  box('mattress', -hw + 30, -hd + 70, hw - 30, hd - 20, FRAME_H, matTop, linen, 20);

  // Fluffy white duvet — covers foot-end two-thirds, with generous puff height
  const duvetStart = -hd + f.depth * 0.28;
  const puffH = matTop + 110;
  box('duvet', -hw + 20, duvetStart, hw - 20, hd - 15, matTop - 10, puffH, duvetMat, 40);
  // Fold-over at top of duvet
  box('duvet-fold', -hw + 20, duvetStart, hw - 20, duvetStart + f.depth * 0.09, puffH, puffH + 30, duvetMat, 18);

  // Two fluffy white pillows
  const pw = f.width < 1200 ? f.width * 0.7 : f.width * 0.43, pd = f.depth * 0.17, pz0 = matTop + 5, pz1 = matTop + 130;
  // One pillow on a single bed.
  for (const px of f.width < 1200 ? [0] : [-f.width * 0.235, f.width * 0.235]) {
    const py = -hd + f.depth * 0.1;
    box('pillow', px - pw / 2, py, px + pw / 2, py + pd, pz0, pz1, linen, 50);
    // Slight puff on top
    box('pillow-top', px - pw / 2 + 15, py + 10, px + pw / 2 - 15, py + pd - 10, pz1 - 5, pz1 + 20, linen, 40);
  }
  // Accent cushion in centre
  const acy = -hd + f.depth * 0.2;
  box('cushion', -100, acy, 100, acy + f.depth * 0.1, matTop + 5, matTop + 80, fabric, 35);

  // Upholstered headboard: a thick padded panel reclined ~10° back toward the wall so you can lean against it.
  // Its bottom edge sits just behind the pillows, buried in the mattress, and its top leans against the wall.
  const tilt = 10 * Math.PI / 180, hbThk = 90, hbBot = 320;
  const hbLen = (HB_H - 15 - hbBot) / Math.cos(tilt);
  const hbW = f.width - 60;
  const fy = -hd + 195; // plan y of the panel's lower front edge
  const dirY = -Math.sin(tilt), dirZ = Math.cos(tilt); // up along the panel
  const nY = -Math.cos(tilt), nZ = -Math.sin(tilt); // out of the back face, toward the wall
  const cy = fy + dirY * hbLen / 2 + nY * hbThk / 2, cz = hbBot + dirZ * hbLen / 2 + nZ * hbThk / 2;
  const panel = new THREE.Mesh(new RoundedBoxGeometry(hbW * M, hbLen * M, hbThk * M, 4, 40 * M), fabric);
  panel.name = 'headboard';
  panel.position.set(0, cz * M, cy * M);
  panel.rotation.x = -tilt;
  panel.castShadow = panel.receiveShadow = true;
  g.add(panel);

  return g;
}

export function nightstand(f: Furniture) {
  const { g, box, main, shade, hw, hd, h } = parts(f);
  g.name = 'floating-nightstand';
  box('cabinet-body', -hw, -hd, hw, hd - 18, 0, h, main, 3);
  box('drawer-reveal', -hw + 12, hd - 18, hw - 12, hd - 14, 12, h - 12, shade);
  box('drawer-front', -hw + 3, hd - 14, hw - 3, hd, 3, h - 20, main, 2);
  box('finger-pull', -hw + 20, hd - 17, hw - 20, hd - 14, h - 19, h - 8, shade);
  return g;
}

// Scandinavian sideboard: white body, oak top + angled legs, 4-column layout.
// Each column has a slim drawer (top) and a tall door (bottom), push-to-open circles.
export function sideboard(f: Furniture) {
  const { g, box, hw, hd, h } = parts(f);
  const white = new THREE.MeshStandardMaterial({ color: 0xf5f4f2, roughness: 0.75 });
  const oak   = new THREE.MeshStandardMaterial({ color: 0xc8a96e, roughness: 0.6 });
  const gap   = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 1 });

  const LEG_H = 160, TOP_T = 20, COLS = 4, FRONT = 3, GAP = 2;
  const bodyZ0 = LEG_H, bodyZ1 = h - TOP_T;
  const colW = (f.width - GAP * (COLS + 1)) / COLS;
  const drawerH = (bodyZ1 - bodyZ0) * 0.28; // ~28 % drawer, 72 % door
  const doorH   = bodyZ1 - bodyZ0 - drawerH - GAP;

  // Body carcass
  box('body', -hw, -hd, hw, hd, bodyZ0, bodyZ1, white, 2);

  // Oak top
  box('top', -hw, -hd, hw, hd, h - TOP_T, h, oak, 2);

  // 4 column fronts: each has a drawer + door, separated by thin gap lines
  for (let c = 0; c < COLS; c++) {
    const x0 = -hw + GAP + c * (colW + GAP);
    const x1 = x0 + colW;
    const fy0 = hd - FRONT, fy1 = hd;

    // Drawer front
    const dz0 = bodyZ0 + GAP, dz1 = bodyZ0 + GAP + drawerH;
    box(`drawer-${c}`, x0, fy0, x1, fy1, dz0, dz1, white, 1);
    // Circular push handle on drawer
    const hcx = (x0 + x1) / 2 * M, hcz = ((dz0 + dz1) / 2 + 15) * M, hcy = fy1 * M;
    const hgeo = new THREE.CylinderGeometry(10 * M, 10 * M, FRONT * M, 20);
    const hm = new THREE.Mesh(hgeo, gap);
    hm.name = `handle-d-${c}`;
    hm.rotation.x = Math.PI / 2;
    hm.position.set(hcx, hcz, hcy);
    g.add(hm);

    // Gap line between drawer and door
    box(`gap-${c}`, x0, fy0, x1, fy1, dz1, dz1 + GAP, gap);

    // Door front
    const oz0 = dz1 + GAP, oz1 = oz0 + doorH;
    box(`door-${c}`, x0, fy0, x1, fy1, oz0, oz1, white, 1);
    // Circular push handle on door
    const hcz2 = ((oz0 + oz1) / 2 - 20) * M;
    const hm2 = new THREE.Mesh(hgeo.clone(), gap);
    hm2.name = `handle-o-${c}`;
    hm2.rotation.x = Math.PI / 2;
    hm2.position.set(hcx, hcz2, hcy);
    g.add(hm2);
  }

  // Angled oak legs: 4 corners + 2 centre, 32 mm square, splay outward 8°
  const legMat = oak;
  const legR = 16 * M, legH = LEG_H * M;
  const splay = Math.sin(8 * Math.PI / 180) * LEG_H / 2;
  const legPositions: [number, number][] = [
    [-hw + 40, -hd + 40], [hw - 40, -hd + 40],
    [-hw + 40,  hd - 40], [hw - 40,  hd - 40],
    [0, -hd + 40], [0, hd - 40],
  ];
  const splayX = [-1, 1, -1, 1, 0, 0];
  const splayY = [-1, -1, 1, 1, -1, 1];
  for (let i = 0; i < legPositions.length; i++) {
    const [lx, ly] = legPositions[i];
    const geo = new THREE.BoxGeometry(legR, legH, legR);
    const leg = new THREE.Mesh(geo, legMat);
    leg.name = `leg-${i}`;
    leg.castShadow = leg.receiveShadow = true;
    leg.position.set(
      (lx + splayX[i] * splay) * M,
      LEG_H / 2 * M,
      (ly + splayY[i] * splay) * M,
    );
    leg.rotation.set(splayY[i] * 0.14, 0, -splayX[i] * 0.14);
    g.add(leg);
  }

  return g;
}

// PAX-like 100 cm frames and 50 cm hinged doors, facing local +y.
export function wardrobe(f: Furniture) {
  const { g, box, main, shade, hw, hd, h } = parts(f);
  g.name = 'pax-wardrobe';
  const metal = new THREE.MeshStandardMaterial({ color: 0x555b60, metalness: 0.65, roughness: 0.35 });
  box('plinth', -hw + 25, -hd + 25, hw - 25, hd - 30, 0, 70, shade);
  box('carcass', -hw, -hd, hw, hd - 21, 70, h, shade);
  const count = Math.max(1, Math.round(f.width / 500)), doorWidth = f.width / count;
  for (let i = 0; i < count; i++) {
    const left = -hw + i * doorWidth;
    box('wardrobe-door', left + 2, hd - 20, left + doorWidth - 2, hd, 75, h - 3, main, 1);
    const x = i % 2 === 0 ? left + doorWidth - 35 : left + 35;
    box('door-handle', x - 5, hd - 1, x + 5, hd + 25, h * 0.42, h * 0.5, metal, 2);
  }
  return g;
}