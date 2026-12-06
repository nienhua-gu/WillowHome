import * as THREE from 'three';
import { building } from '../plan';
import type { Plan, Pt, Wall } from '../types';

export const unitElevation = () => building.unitFloor * building.floorToFloor;

export const M = 0.001; // plan mm -> three.js metres
// Touch devices (phones, tablets) get a lighter scene, because the full one crashed them (out of GPU memory):
// no decorative lamp lights (the lamps still glow, they just don't light the room), and simple massing blocks
// instead of the detailed neighbour building GLBs.
export const LITE_LIGHTS = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
export const RADIUS = 200; // body radius for collision, mm

export type Seg = { wall: Wall; from: number; to: number; bottom: number; top: number };

export function wallFrame(w: Wall) {
  const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, len = Math.hypot(dx, dy);
  return { len, ux: dx / len, uy: dy / len };
}

export const inside = (pt: Pt, poly: Pt[]) => {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
};

// Everything casts and receives shadows except glass.
export function enableShadows(root: THREE.Object3D) {
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const noShadow = (o.material as THREE.Material).userData?.noShadow;
    o.castShadow = !noShadow;
    o.receiveShadow = !noShadow;
  });
}

export const GAP = 15; // keeps building slabs off the unit's own floor/ceiling planes (z-fighting)

export function unitBounds(plan: Plan) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const w of plan.walls) {
    const { ux, uy } = wallFrame(w);
    // Thickness extends perpendicularly to the wall direction; only apply it in that axis.
    const hx = Math.abs(uy) * w.thickness / 2;
    const hy = Math.abs(ux) * w.thickness / 2;
    x0 = Math.min(x0, w.a.x - hx, w.b.x - hx);
    x1 = Math.max(x1, w.a.x + hx, w.b.x + hx);
    y0 = Math.min(y0, w.a.y - hy, w.b.y - hy);
    y1 = Math.max(y1, w.a.y + hy, w.b.y + hy);
  }
  return { x0, x1, y0, y1 };
}

// Shapes are drawn in (x, -z) so that rotating them flat (-90° about x) lands them on the plan.
export const toShape = <T extends THREE.Path>(poly: Pt[], s: T): T => { poly.forEach((p, i) => (i ? s.lineTo(p.x * M, -p.y * M) : s.moveTo(p.x * M, -p.y * M))); return s; };

export function extrude(poly: Pt[], bottom: number, top: number, mat: THREE.Material | THREE.Material[], holes: Pt[][] = []) {
  const shape = new THREE.Shape(poly.map(p => new THREE.Vector2(p.x * M, -p.y * M)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p.x * M, -p.y * M))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: (top - bottom) * M, bevelEnabled: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = bottom * M;
  return mesh;
}

export function instanced(mats: THREE.Matrix4[], material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, Math.max(1, mats.length));
  mats.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.count = mats.length;
  return mesh;
}
// Rectangle-ish footprint pulled in by `d` mm on every side (set-back top floor).
export function insetBox(poly: Pt[], d: number): Pt[] {
  const xs = poly.map(p => p.x), ys = poly.map(p => p.y);
  const x0 = Math.min(...xs) + d, x1 = Math.max(...xs) - d, y0 = Math.min(...ys) + d, y1 = Math.max(...ys) - d;
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

// Polygon moved inward by `d` mm along each edge normal (mitred corners; fine for small d on plan outlines).
export function offsetPolygon(poly: Pt[], d: number): Pt[] {
  const cw = polygonClockwise(poly);
  const normal = (a: Pt, b: Pt) => {
    const len = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    return cw ? { x: uy, y: -ux } : { x: -uy, y: ux };
  };
  return poly.map((p, i) => {
    const n1 = normal(poly[(i - 1 + poly.length) % poly.length], p), n2 = normal(p, poly[(i + 1) % poly.length]);
    const k = d / (1 + n1.x * n2.x + n1.y * n2.y);
    return { x: p.x - (n1.x + n2.x) * k, y: p.y - (n1.y + n2.y) * k };
  });
}

export function polygonClockwise(poly: Pt[]) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += (b.x - a.x) * (b.y + a.y); }
  return s < 0; // y points down on the plan
}

// Groups rings filled with the nonzero rule into outer rings and the holes inside them.
export function nonzeroShapes(rings: Pt[][]) {
  const area = (r: Pt[]) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;
  const inside = (p: Pt, r: Pt[]) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if ((r[i].y > p.y) !== (r[j].y > p.y) && p.x < ((r[j].x - r[i].x) * (p.y - r[i].y)) / (r[j].y - r[i].y) + r[i].x) c = !c;
    }
    return c;
  };
  const areas = rings.map(area);
  const sign = Math.sign(areas.reduce((m, a) => (Math.abs(a) > Math.abs(m) ? a : m), 0));
  const shapes = rings.filter((_, i) => Math.sign(areas[i]) === sign).map(outer => ({ outer, holes: [] as Pt[][] }));
  rings.forEach((r, i) => {
    if (Math.sign(areas[i]) === sign) return;
    const host = shapes.filter(s => inside(r[0], s.outer)).sort((a, b) => Math.abs(area(a.outer)) - Math.abs(area(b.outer)))[0];
    host?.holes.push(r);
  });
  return shapes;
}
