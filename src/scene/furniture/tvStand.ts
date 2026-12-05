import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Furniture } from '../../types';
import { M } from '../core';

// Tylko Tone TV stand: matt carcass with a slightly overhanging top, two stacked drawers and two doors (53 / 24 / 23 % of the
// width), all push-to-open, on small dark round feet. Local frame: back on -y, front on +y.
export function tvStand(f: Furniture) {
  const g = new THREE.Group();
  const hw = f.width / 2, hd = f.depth / 2, h = f.height;
  const mat = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.92 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2c27, roughness: 1 });
  const foot = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
  const box = (name: string, x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, m: THREE.Material, radius = 0) => {
    const w = (x1 - x0) * M, d = (y1 - y0) * M, hh = (z1 - z0) * M;
    const geo = radius > 0 ? new RoundedBoxGeometry(w, hh, d, 2, Math.min(radius * M, w / 2, d / 2, hh / 2)) : new THREE.BoxGeometry(w, hh, d);
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = name;
    mesh.position.set(((x0 + x1) / 2) * M, ((z0 + z1) / 2) * M, ((y0 + y1) / 2) * M);
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  };
  const FOOT = 12, TOP = 20, GAP = 2, FRONT = 18;
  const bodyZ0 = FOOT, bodyZ1 = h - TOP;

  box('carcass', -hw + 1, -hd, hw - 1, hd - FRONT / 2, bodyZ0, bodyZ1, dark);
  box('top', -hw, -hd, hw, hd, h - TOP, h, mat, 1.5);

  // Front: two stacked drawers on the left (53 %), then two doors (24 % / 23 %), thin gaps all round.
  const inner = f.width - 2 * 2;
  const x0 = -hw + 2, xa = x0 + inner * 0.53, xb = xa + inner * 0.24, x1 = x0 + inner;
  const drawerSplit = bodyZ0 + (bodyZ1 - bodyZ0) * 0.46; // lower drawer is the shallower one
  const fy0 = hd - FRONT;
  box('drawer-top', x0 + GAP / 2, fy0, xa - GAP / 2, hd, drawerSplit + GAP / 2, bodyZ1 - GAP, mat, 1);
  box('drawer-bottom', x0 + GAP / 2, fy0, xa - GAP / 2, hd, bodyZ0, drawerSplit - GAP / 2, mat, 1);
  box('door-1', xa + GAP / 2, fy0, xb - GAP / 2, hd, bodyZ0, bodyZ1 - GAP, mat, 1);
  box('door-2', xb + GAP / 2, fy0, x1 - GAP / 2, hd, bodyZ0, bodyZ1 - GAP, mat, 1);

  // Round feet near the corners.
  for (const [fx, fy] of [[-hw + 90, -hd + 80], [hw - 90, -hd + 80], [-hw + 90, hd - 80], [hw - 90, hd - 80], [x0 + inner * 0.53, hd - 80]]) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(14 * M, 14 * M, FOOT * M, 20), foot);
    mesh.position.set(fx * M, (FOOT / 2) * M, fy * M);
    mesh.castShadow = true;
    g.add(mesh);
  }
  return g;
}

// Philips 75" Ambilight TV on two outer feet: thin dark bezel, glossy black screen (off), 55.7 mm deep body.
// Local frame: screen faces +y; f.width is the panel width, f.height the overall height including the feet.
export function tv(f: Furniture) {
  const g = new THREE.Group();
  const hw = f.width / 2, hd = f.depth / 2;
  const FOOT = 20, T = 55.7, BEZEL = 8;
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.55, metalness: 0.2 });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 0.12, metalness: 0.3 });
  const footMat = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, roughness: 0.4, metalness: 0.5 });
  const ph = f.height - FOOT;
  const y0 = -hd + 25, y1 = y0 + T; // panel sits towards the back of the feet
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * M, z * M, y * M);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };
  add(new THREE.BoxGeometry(f.width * M, ph * M, T * M), bodyMat, 0, (y0 + y1) / 2, FOOT + ph / 2);
  add(new THREE.PlaneGeometry((f.width - 2 * BEZEL) * M, (ph - 2 * BEZEL) * M), screenMat, 0, y1 + 0.3, FOOT + ph / 2);
  (g.children[1] as THREE.Mesh).receiveShadow = false;
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(60 * M, FOOT * M, (f.depth - 20) * M), footMat, s * (hw - 140), 0, FOOT / 2);
  }
  return g;
}
