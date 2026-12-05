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

const SINK_X0 = -230, SINK_X1 = 170, SINK_Y0 = -260, SINK_Y1 = 260, SINK_DEPTH = 200;

// Worktop with an inset single-bowl stainless sink (Franke Maris MRG 210-52: 520 x 400 mm, flush-mounted composite) and a tall tap at the wall side (+x).
function addSink(g: THREE.Group, box: (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, mat: THREE.Material) => void,
  top: THREE.Material, hw: number, hd: number, bodyTop: number, h: number) {
  const x0 = SINK_X0, x1 = SINK_X1, y0 = SINK_Y0, y1 = SINK_Y1, depth = SINK_DEPTH, wall = 4;
  box(-hw, -hd, x0, hd, bodyTop, h, top);
  box(x1, -hd, hw, hd, bodyTop, h, top);
  box(x0, -hd, x1, y0, bodyTop, h, top);
  box(x0, y1, x1, hd, bodyTop, h, top);
  const steel = new THREE.MeshStandardMaterial({ color: 0xd2c9bb, roughness: 0.75, metalness: 0 });
  const floor = h - depth;
  box(x0, y0, x1, y1, floor, floor + wall, steel);
  box(x0, y0, x0 + wall, y1, floor, h - 1, steel);
  box(x1 - wall, y0, x1, y1, floor, h - 1, steel);
  box(x0, y0, x1, y0 + wall, floor, h - 1, steel);
  box(x0, y1 - wall, x1, y1, floor, h - 1, steel);
  // Flush rim (a 15 mm lip, slightly raised) and a round stainless waste cover.
  const rim = 15;
  box(x0, y0, x1, y0 + rim, h - 1, h + 1, steel);
  box(x0, y1 - rim, x1, y1, h - 1, h + 1, steel);
  box(x0, y0 + rim, x0 + rim, y1 - rim, h - 1, h + 1, steel);
  box(x1 - rim, y0 + rim, x1, y1 - rim, h - 1, h + 1, steel);
  const waste = new THREE.Mesh(new THREE.CylinderGeometry(45 * M, 45 * M, 3 * M, 32),
    new THREE.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.25, metalness: 0.9 }));
  waste.position.set(((x0 + x1) / 2) * M, (floor + wall + 1.5) * M, ((y0 + y1) / 2) * M);
  g.add(waste);
  addQuookerFusionSquare(g, h, hw - 50);
}

// Quooker Fusion Square: brushed-steel column with a knurled collar and red LED ring, a square-bent spout that rises,
// runs back over the sink (-x) and turns down, and a side lever. `tx` is the tap's x in the cabinet's local frame.
function addQuookerFusionSquare(g: THREE.Group, h: number, tx: number) {
  const steel = new THREE.MeshStandardMaterial({ color: 0xc9cdd0, roughness: 0.38, metalness: 0.95 });
  const knurl = new THREE.MeshStandardMaterial({ color: 0x9da2a6, roughness: 0.6, metalness: 0.9 });
  const led = new THREE.MeshStandardMaterial({ color: 0xff5a4a, emissive: 0xff3a2a, emissiveIntensity: 0.8, roughness: 0.4 });
  const at = (m: THREE.Object3D, x: number, z: number, y = 0) => { m.position.set(x * M, (h + z) * M, y * M); g.add(m); return m; };
  const cyl = (rt: number, rb: number, hh: number, mat: THREE.Material) => new THREE.Mesh(new THREE.CylinderGeometry(rt * M, rb * M, hh * M, 32), mat);
  at(cyl(22, 22, 150, steel), tx, 75); // column
  at(cyl(22.6, 22.6, 4, led), tx, 152); // LED ring
  at(cyl(25, 25, 34, knurl), tx, 171); // knurled collar
  // Spout: 22 mm tube, up from the collar, square bend, back over the sink, square bend, down to the outlet.
  const P = (x: number, z: number) => new THREE.Vector3(x * M, (h + z) * M, 0);
  const pts = [P(tx, 186), P(tx, 280), P(tx - 220, 280), P(tx - 220, 205)];
  const r = 26 * M, path = new THREE.CurvePath<THREE.Vector3>();
  let cur = pts[0].clone();
  for (let i = 1; i < pts.length - 1; i++) {
    const dIn = pts[i].clone().sub(pts[i - 1]).normalize(), dOut = pts[i + 1].clone().sub(pts[i]).normalize();
    const a = pts[i].clone().addScaledVector(dIn, -r), b = pts[i].clone().addScaledVector(dOut, r);
    path.add(new THREE.LineCurve3(cur, a));
    path.add(new THREE.QuadraticBezierCurve3(a, pts[i].clone(), b));
    cur = b;
  }
  path.add(new THREE.LineCurve3(cur, pts[pts.length - 1]));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(path, 96, 11 * M, 16), steel));
  at(cyl(11.5, 11.5, 6, knurl), tx - 220, 205); // outlet aerator
  // Side lever pointing along +y.
  const lever = cyl(5, 5, 105, steel);
  lever.rotation.x = Math.PI / 2;
  at(lever, tx, 95, 22 + 52);
}

// Base units support explicit plinth and worktop dimensions; legacy pieces keep their 100/40 mm defaults.
export function counter(f: Furniture) {
  const { g, box, main, darker, hw, hd, h } = boxes(f);
  const top = new THREE.MeshStandardMaterial({ color: 0xd8d2c8, roughness: 0.4 });
  const plinth = f.plinthHeight ?? 100;
  const topThickness = f.topThickness ?? 40;
  const bodyTop = h - topThickness;
  if (f.sink) {
    // The carcass is hollowed under the sink so the bowl sits in a real cavity instead of inside solid box.
    const sinkFloor = h - SINK_DEPTH - 4;
    box(-hw, -hd, hw, hd, plinth, sinkFloor - 40, main);
    box(-hw, -hd, SINK_X0 - 4, hd, sinkFloor - 40, bodyTop, main);
    box(SINK_X1 + 4, -hd, hw, hd, sinkFloor - 40, bodyTop, main);
    box(SINK_X0 - 4, -hd, SINK_X1 + 4, SINK_Y0 - 4, sinkFloor - 40, bodyTop, main);
    box(SINK_X0 - 4, SINK_Y1 + 4, SINK_X1 + 4, hd, sinkFloor - 40, bodyTop, main);
  } else box(-hw, -hd, hw, hd, plinth, bodyTop, main);
  box(-hw + 50, -hd + 50, hw - 50, hd - 50, 0, plinth, darker);
  if (f.sink) addSink(g, box, top, hw, hd, bodyTop, h);
  else box(-hw, -hd, hw, hd, bodyTop, h, top);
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
