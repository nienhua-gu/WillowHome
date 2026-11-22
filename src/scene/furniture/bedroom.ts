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
  const { g, box, main, shade, hw, hd, h } = parts(f);
  g.name = 'upholstered-bed';
  const linen = new THREE.MeshStandardMaterial({ color: 0xeeeae1, roughness: 1 });
  const duvet = new THREE.MeshStandardMaterial({ color: 0xa8b3b8, roughness: 1 });
  const foot = h * 0.15, frame = h * 0.34, mattress = h * 0.55;
  for (const x of [-hw + 130, hw - 130]) {
    for (const y of [-hd + 130, hd - 130]) {
      box('bed-leg', x - 25, y - 25, x + 25, y + 25, 0, foot, shade);
    }
  }
  box('bed-frame', -hw, -hd + 70, hw, hd, foot, frame, main, 25);
  box('headboard', -hw, -hd, hw, -hd + 70, 0, h, main, 20);
  box('mattress', -hw + 40, -hd + 90, hw - 40, hd - 35, frame, mattress, linen, 35);
  box('duvet', -hw + 30, -hd + f.depth * 0.32, hw - 30, hd - 20, mattress - 25, h * 0.59, duvet, 25);
  box('duvet-fold', -hw + 30, -hd + f.depth * 0.32, hw - 30, -hd + f.depth * 0.4, h * 0.59, h * 0.61, duvet, 10);
  const pw = f.width * 0.39, py = -hd + f.depth * 0.19;
  for (const x of [-f.width * 0.22, f.width * 0.22]) {
    box('pillow', x - pw / 2, py - f.depth * 0.095, x + pw / 2, py + f.depth * 0.095, mattress, h * 0.68, linen, 45);
  }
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