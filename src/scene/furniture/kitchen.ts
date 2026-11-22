import * as THREE from 'three';
import type { Furniture } from '../../types';
import { M } from '../core';

// Box-built pieces: `box(x0, y0, x1, y1, z0, z1, mat)` in the piece's local frame (mm, z up).
function boxes(f: Furniture) {
  const g = new THREE.Group();
  const main = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.8 });
  const darker = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color).multiplyScalar(0.8), roughness: 0.85 });
  const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * M, (z1 - z0) * M, (y1 - y0) * M), mat);
    m.position.set(((x0 + x1) / 2) * M, ((z0 + z1) / 2) * M, ((y0 + y1) / 2) * M);
    g.add(m);
  };
  return { g, box, main, darker, hw: f.width / 2, hd: f.depth / 2, h: f.height };
}

// Integrated fridge: plinth, carcass, fridge door above a freezer drawer; front faces local -x.
export function fridge(f: Furniture) {
  if (f.sections?.length) return sectionedTallUnit(f);
  const { g, box, main, darker, hw, hd, h } = boxes(f);
  const seam = new THREE.MeshStandardMaterial({ color: 0x9a968e });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8b8b8, metalness: 0.6, roughness: 0.3 });
  box(-hw + 50, -hd + 20, hw, hd - 20, 0, 100, darker);
  box(-hw, -hd, hw, hd, 100, h, main);
  const split = 100 + 720;
  box(-hw - 2, -hd + 5, -hw, hd - 5, split - 3, split + 3, seam);
  box(-hw - 2, -hd + 5, -hw, hd - 5, h - 400, h - 394, seam);
  box(-hw - 30, hd - 70, -hw - 2, hd - 50, split + 150, split + 1050, steel);
  box(-hw - 30, -hd + 120, -hw - 2, hd - 120, split - 80, split - 60, steel);
  return g;
}

function sectionedTallUnit(f: Furniture) {
  const { g, box, main, darker, hw, hd, h } = boxes(f);
  const plinth = f.plinthHeight ?? 130;
  const seam = new THREE.MeshStandardMaterial({ color: 0xaaa69e });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb8b8b8, metalness: 0.55, roughness: 0.35 });
  const darkGlass = new THREE.MeshStandardMaterial({ color: 0x202428, metalness: 0.3, roughness: 0.22 });
  box(-hw + 35, -hd + 20, hw, hd - 20, 0, plinth, darker);
  box(-hw, -hd, hw, hd, plinth, h, main);

  let z = plinth;
  for (const section of f.sections ?? []) {
    const end = z + section.height;
    const faceX0 = -hw - 4, faceX1 = -hw - 1;
    const frontY0 = -hd + 3, frontY1 = hd - 3;
    // The freezer and fridge are integrated behind cabinet-matched fronts.
    box(faceX0, frontY0, faceX1, frontY1, z + 2, end - 2, main);

    if (section.kind === 'appliance') {
      box(faceX0 - 2, -hd + 45, faceX0, hd - 45, z + 40, end - 45, seam);
      box(faceX0 - 3, -hd + 60, faceX0 - 1, hd - 60, z + 65, end - 85, darkGlass);
      box(faceX0 - 8, -hd + 90, faceX0 - 3, hd - 90, end - 35, end - 24, steel);
    } else if (section.kind === 'freezer') {
      box(faceX0 - 8, -hd + 100, faceX0 - 3, hd - 100, end - 70, end - 56, darker);
    } else if (section.kind === 'fridge') {
      box(faceX0 - 8, hd - 58, faceX0 - 3, hd - 43, z + 80, end - 80, darker);
    } else {
      box(faceX0 - 8, hd - 58, faceX0 - 3, hd - 43, z + 65, end - 65, darker);
    }
    if (end < h) box(faceX0 - 1, frontY0, faceX1, frontY1, end - 2, end + 2, seam);
    z = end;
  }
  return g;
}

// Base units support explicit plinth and worktop dimensions; legacy pieces keep their 100/40 mm defaults.
export function counter(f: Furniture) {
  const { g, box, main, darker, hw, hd, h } = boxes(f);
  const top = new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.4 });
  const plinth = f.plinthHeight ?? 100;
  const topThickness = f.topThickness ?? 40;
  const bodyTop = h - topThickness;
  box(-hw, -hd, hw, hd, plinth, bodyTop, main);
  box(-hw + 50, -hd + 50, hw - 50, hd - 50, 0, plinth, darker);
  box(-hw, -hd, hw, hd, bodyTop, h, top);
  if (f.plinthHeight !== undefined || f.topThickness !== undefined) {
    const door = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color).multiplyScalar(1.035), roughness: 0.8 });
    const doorCount = Math.max(1, Math.round(f.depth / 400));
    for (let i = 0; i < doorCount; i++) {
      const y0 = -hd + (2 * hd * i) / doorCount + 3;
      const y1 = -hd + (2 * hd * (i + 1)) / doorCount - 3;
      box(-hw - 3, y0, -hw - 1, y1, plinth + 3, bodyTop - 3, door);
    }
  }
  return g;
}

export function kitchenIsland(f: Furniture) {
  const { g, box, main, darker, hw, hd, h } = boxes(f);
  const topThickness = f.topThickness ?? 20;
  const topZ = h - topThickness;
  const cabinetDepth = f.cabinetDepth ?? 612;
  const seatingDepth = f.seatingDepth ?? 378;
  const panelThickness = f.endPanelThickness ?? 18;
  const seatEdge = -hw + seatingDepth;
  const cabinetEdge = seatEdge + cabinetDepth;
  const plinth = f.plinthHeight ?? 130;
  const top = new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.4 });
  const doors = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color).multiplyScalar(1.035), roughness: 0.8 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x202428, metalness: 0.25, roughness: 0.2 });
  const ring = new THREE.MeshStandardMaterial({ color: 0x999b9d, metalness: 0.35, roughness: 0.35 });
  const hobWidth = Math.min(520, cabinetDepth - 80);
  const hobDepth = 600;
  const hobX = (seatEdge + cabinetEdge) / 2;
  const hobY = f.hobSide === 'plan-bottom'
    ? hd - panelThickness - hobDepth / 2
    : -hd + panelThickness + hobDepth / 2;
  const hobX0 = hobX - hobWidth / 2, hobX1 = hobX + hobWidth / 2;
  const hobY0 = hobY - hobDepth / 2, hobY1 = hobY + hobDepth / 2;

  // Open knee space on the window side; cabinets occupy the opposite 612 mm.
  box(seatEdge, -hd + panelThickness, cabinetEdge, hd - panelThickness, 0, plinth, darker);
  box(seatEdge, -hd + panelThickness, cabinetEdge, hd - panelThickness, plinth, topZ, main);

  // Two full-width end panels support the 2000 mm top while leaving the seating bay open between them.
  box(-hw, -hd, hw, -hd + panelThickness, 0, topZ, main);
  box(-hw, hd - panelThickness, hw, hd, 0, topZ, main);

  // Four cabinet fronts face the kitchen side (+x).
  const doorCount = 4;
  for (let i = 0; i < doorCount; i++) {
    const y0 = -hd + panelThickness + ((2 * hd - panelThickness * 2) * i) / doorCount + 3;
    const y1 = -hd + panelThickness + ((2 * hd - panelThickness * 2) * (i + 1)) / doorCount - 3;
    box(cabinetEdge + 1, y0, cabinetEdge + 4, y1, plinth + 3, topZ - 3, doors);
    box(cabinetEdge + 5, y1 - 35, cabinetEdge + 10, y1 - 20, topZ - 210, topZ - 65, darker);
  }

  // Integrated worktop with a flush-mounted 600 x 520 mm induction hob.
  box(-hw, -hd, hobX0, hd, topZ, h, top);
  box(hobX1, -hd, hw, hd, topZ, h, top);
  box(hobX0, -hd, hobX1, hobY0, topZ, h, top);
  box(hobX0, hobY1, hobX1, hd, topZ, h, top);
  box(hobX0, hobY0, hobX1, hobY1, topZ, h + 0.1, glass);
  for (const dx of [-130, 130]) {
    for (const dy of [-145, 145]) {
      const burner = new THREE.Mesh(new THREE.RingGeometry(0.061, 0.063, 48), ring);
      burner.rotation.x = -Math.PI / 2;
      burner.position.set((hobX + dx) * M, (h + 0.2) * M, (hobY + dy) * M);
      g.add(burner);
    }
  }
  return g;
}

// Cabinet on a 60 mm plinth; any other kind is a plain block.
export function cabinet(f: Furniture) {
  const { g, box, main, darker, hw, hd, h } = boxes(f);
  const plinth = f.kind === 'cabinet' ? 60 : 0;
  box(-hw, -hd, hw, hd, plinth, h, main);
  if (plinth) box(-hw + 40, -hd + 40, hw - 40, hd - 40, 0, plinth, darker);
  return g;
}
