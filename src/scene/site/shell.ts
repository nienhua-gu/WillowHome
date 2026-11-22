import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { building } from '../../plan';
import type { Pt } from '../../types';
import { GAP, M, extrude, offsetPolygon, polygonClockwise } from '../core';
import { brickify } from '../materials';
import type { Slot } from './facade';

// Hollow building: per-storey outer walls with real window openings and floor slabs, so every storey is an
// (undivided) space behind its windows. Walls are a brick skin outside a plaster leaf, which also lines the
// window reveals.
export const WALL = 300, SKIN = 100, SLAB = 300;
export type Opening = { width: number; bottom: number; top: number }; // mm; bottom/top above the storey floor
// A plan rectangle over a height range where the building has no wall of its own (the unit's storey).
export type Cut = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
type Piece = [t0: number, t1: number, z0: number, z1: number];

export type ShellOptions = {
  slots: Slot[]; // window positions, as for the window frames
  opening: Opening;
  from?: number; // first storey with walls
  storeys: number; // walls up to this storey count
  floor?: boolean; // add the slab under storey `from`
  cut?: Cut;
  brick: THREE.Material;
  plinth?: THREE.Material; // brick for the ground storey, if different
  plaster: THREE.Material;
  slab: THREE.Material;
  roof: THREE.Material;
};

export function shell(poly: Pt[], o: ShellOptions) {
  const F = building.floorToFloor, from = o.from ?? 0;
  const cw = polygonClockwise(poly);
  const brick: THREE.BufferGeometry[] = [], plinth: THREE.BufferGeometry[] = [], plaster: THREE.BufferGeometry[] = [];
  const bySide = new Map<string, Slot[]>();
  for (const sl of o.slots) {
    const key = `${sl.edge}:${sl.s}`;
    bySide.set(key, [...(bySide.get(key) ?? []), sl]);
  }

  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) continue;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const nx = cw ? uy : -uy, ny = cw ? -ux : ux; // outward normal
    const rot = -Math.atan2(uy, ux);
    const box = (out: THREE.BufferGeometry[], t0: number, t1: number, z0: number, z1: number, inset: number, depth: number) => {
      if (t1 - t0 < 1 || z1 - z0 < 1) return;
      const g = new THREE.BoxGeometry((t1 - t0) * M, (z1 - z0) * M, depth * M);
      g.rotateY(rot);
      const t = (t0 + t1) / 2;
      g.translate((a.x + ux * t - nx * inset) * M, ((z0 + z1) / 2) * M, (a.y + uy * t - ny * inset) * M);
      out.push(g);
    };
    const cutT = o.cut && segmentInRect(a, ux, uy, len, -nx * WALL / 2, -ny * WALL / 2, o.cut);

    for (let s = from; s < o.storeys; s++) {
      const z0 = s * F, z1 = z0 + F;
      // The storey's wall minus each window (each slot may carry its own opening, e.g. a balcony door).
      let pieces: Piece[] = [[0, len, z0, z1]];
      for (const sl of bySide.get(`${i}:${s}`) ?? []) {
        const op = sl.open ?? o.opening;
        pieces = pieces.flatMap(p => subtract(p, [sl.t - op.width / 2, sl.t + op.width / 2, z0 + op.bottom, z0 + op.top]));
      }
      if (cutT && o.cut) pieces = pieces.flatMap(p => subtract(p, [cutT[0], cutT[1], o.cut!.z0, o.cut!.z1]));
      for (const [t0, t1, p0, p1] of pieces) {
        box(o.plinth && s === 0 ? plinth : brick, t0, t1, p0, p1, SKIN / 2, SKIN);
        // The plaster leaf stops short of the corners so it never shows on the neighbouring wall's outer face.
        box(plaster, t0 === 0 ? SKIN : t0, t1 === len ? len - SKIN : t1, p0, p1, SKIN + (WALL - SKIN) / 2, WALL - SKIN);
      }
    }
  }

  const g = new THREE.Group();
  if (brick.length) g.add(brickify(new THREE.Mesh(mergeGeometries(brick), o.brick)));
  if (plinth.length && o.plinth) g.add(brickify(new THREE.Mesh(mergeGeometries(plinth), o.plinth)));
  if (plaster.length) g.add(new THREE.Mesh(mergeGeometries(plaster), o.plaster));
  [...brick, ...plinth, ...plaster].forEach(x => x.dispose());

  // Slabs sit inside the walls (inset to the wall centre) and stop GAP short of each storey line so they never
  // share a plane with the unit's own floor and ceiling.
  const inner = offsetPolygon(poly, WALL / 2);
  for (let s = (o.floor ?? true) ? from : from + 1; s < o.storeys; s++) g.add(extrude(inner, s * F - SLAB + GAP, s * F - GAP, o.slab));
  const roofLevel = o.storeys * F;
  g.add(extrude(inner, roofLevel - SLAB + GAP, roofLevel - SLAB / 2, o.slab), extrude(inner, roofLevel - SLAB / 2, roofLevel, o.roof));
  return g;
}

// Range of t in [0, len] where the line a + u t + (ox, oy) lies inside the rectangle, if any.
function segmentInRect(a: Pt, ux: number, uy: number, len: number, ox: number, oy: number, r: Cut): [number, number] | null {
  let t0 = 0, t1 = len;
  for (const [p, d, lo, hi] of [[a.x + ox, ux, r.x0, r.x1], [a.y + oy, uy, r.y0, r.y1]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return null; continue; }
    const ta = (lo - p) / d, tb = (hi - p) / d;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
  }
  return t1 > t0 ? [t0, t1] : null;
}

// Piece minus a rectangle in (t, z): up to four pieces around it.
function subtract([t0, t1, z0, z1]: Piece, [c0, c1, d0, d1]: Piece): Piece[] {
  if (c1 <= t0 || c0 >= t1 || d1 <= z0 || d0 >= z1) return [[t0, t1, z0, z1]];
  const out: Piece[] = [];
  const m0 = Math.max(t0, c0), m1 = Math.min(t1, c1);
  if (c0 > t0) out.push([t0, c0, z0, z1]);
  if (c1 < t1) out.push([c1, t1, z0, z1]);
  if (d0 > z0) out.push([m0, m1, z0, d0]);
  if (d1 < z1) out.push([m0, m1, d1, z1]);
  return out;
}
