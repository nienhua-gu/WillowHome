import * as THREE from 'three';
import { building } from '../../plan';
import type { SiteBuilding } from '../../siteData';
import type { Pt } from '../../types';
import { M, extrude, inside, offsetPolygon, polygonClockwise } from '../core';
import { brickMaterial } from '../materials';
import { climbers, facadeSlots, litRooms, windowBays } from './facade';
import { type Opening, shell } from './shell';

// Willow I after the developer's rendering (south side): pale grey-beige brick, tall dark-framed French windows
// with Juliet railings, deep balconies on the end wings that run past the outer corners and stand proud of the
// main facade, a full-width balcony along the south face on the first floor, a thin cream roof cap, and climbers.
const COLORS = { brick: 0xe6e3ec, frame: 0x4b4640, cream: 0xeee8dc, rail: 0x55524d };
const FRENCH: Opening = { width: 1100, bottom: 0, top: 2450 };
const DEPTH = 1800, WRAP = 600, R = 400, RAIL = 1050;

type Edge = { a: Pt; ux: number; uy: number; nx: number; ny: number; len: number };
// Balcony in an edge's frame: t along the edge, d outward from the wall face.
type Balcony = { e: Edge; t0: number; t1: number; d: number; round0: boolean; round1: boolean };

function edges(poly: Pt[]): Edge[] {
  const cw = polygonClockwise(poly);
  return poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length], len = Math.hypot(b.x - a.x, b.y - a.y);
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    return { a, ux, uy, nx: cw ? uy : -uy, ny: cw ? -ux : ux, len };
  });
}
const at = (e: Edge, t: number, d: number): Pt => ({ x: e.a.x + e.ux * t + e.nx * d, y: e.a.y + e.uy * t + e.ny * d });

// Outline (rounded outer corners where flagged); the inner edge sits 50 mm inside the wall.
function outline(b: Balcony, grow = 0): Pt[] {
  const { e } = b, t0 = b.t0 - grow, t1 = b.t1 + grow, d = b.d + grow;
  // Quarter circle of radius R about (ct, d - R), from angle `from` through 90°.
  const corner = (ct: number, from: number) => Array.from({ length: 7 }, (_, k) => {
    const th = from + (k / 6) * Math.PI / 2;
    return at(e, ct + R * Math.cos(th), d - R + R * Math.sin(th));
  });
  const end1 = b.round1 ? corner(t1 - R, 0) : [at(e, t1, d)];
  const end0 = b.round0 ? corner(t0 + R, Math.PI / 2) : [at(e, t0, d)];
  return [at(e, t0, -50), at(e, t1, -50), ...end1, ...end0];
}

// Balustrade path along the open sides. `openInner` leaves the ends at inner (concave) corners open, where the
// balcony runs on into a neighbouring one; `ends` false leaves both ends open.
function railPath(b: Balcony, { openInner = false, ends = true } = {}): Pt[] {
  const keep1 = ends && (b.round1 || !openInner), keep0 = ends && (b.round0 || !openInner);
  return [...(keep1 ? [at(b.e, b.t1, 0)] : []), ...outline(b).slice(2), ...(keep0 ? [at(b.e, b.t0, 0)] : [])];
}

function bars(paths: { path: Pt[]; floor: number }[], mat: THREE.Material, pitch = 110) {
  const bar: THREE.Matrix4[] = [], rail: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const { path, floor } of paths) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1) continue;
      q.setFromAxisAngle(up, -Math.atan2(b.y - a.y, b.x - a.x));
      rail.push(new THREE.Matrix4().compose(new THREE.Vector3(((a.x + b.x) / 2) * M, (floor + RAIL) * M, ((a.y + b.y) / 2) * M), q, new THREE.Vector3((len + 20) * M, 40 * M, 40 * M)));
      for (let t = pitch / 2; t < len; t += pitch) {
        const f = t / len;
        bar.push(new THREE.Matrix4().compose(new THREE.Vector3((a.x + (b.x - a.x) * f) * M, (floor + RAIL / 2) * M, (a.y + (b.y - a.y) * f) * M), q, new THREE.Vector3(18 * M, RAIL * M, 18 * M)));
      }
    }
  }
  return [bar, rail].map(list => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, Math.max(1, list.length));
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.count = list.length;
    return m;
  });
}

export function willowI(b: SiteBuilding, mats: { roof: THREE.Material; plaster: THREE.Material; slab: THREE.Material }, seed: number) {
  const g = new THREE.Group();
  const F = building.floorToFloor, h = b.storeys * F, poly = b.polygon;
  const cream = new THREE.MeshStandardMaterial({ color: COLORS.cream, roughness: 0.8 });
  const metal = new THREE.MeshStandardMaterial({ color: COLORS.rail, roughness: 0.5, metalness: 0.5 });
  const slots = facadeSlots(poly, b.storeys, () => false);
  g.add(
    shell(poly, { slots, opening: FRENCH, storeys: b.storeys, brick: brickMaterial(COLORS.brick), ...mats }),
    windowBays(slots, FRENCH, COLORS.frame),
    litRooms(slots, FRENCH, seed),
  );

  const es = edges(poly);
  const southY = Math.max(...poly.map(p => p.y));
  // An edge end is a convex (outer) corner when the wall line carried on past it runs outside the building.
  const convex = (e: Edge, t: number, dir: number) => !inside(at(e, t + dir * 10, -10), poly);
  // Short wing faces carry the stacked balconies. They stand proud of the main facade by the wing's set-back.
  const setback = (e: Edge) => Math.max(0, ...poly.map(p => (p.x - e.a.x) * e.nx + (p.y - e.a.y) * e.ny));
  const wing: Balcony[] = es.filter(e => e.len > 3000 && e.len < 6000).map(e => {
    const c0 = convex(e, 0, -1), c1 = convex(e, e.len, 1);
    return { e, t0: c0 ? -WRAP : 0, t1: c1 ? e.len + WRAP : e.len, d: setback(e) + DEPTH, round0: c0, round1: c1 };
  });
  // First-floor balcony along the whole south face.
  const south = es.filter(e => e.len >= 6000 && Math.abs(e.a.y - southY) < 1 && Math.abs(e.uy) < 0.01)
    .map((e): Balcony => ({ e, t0: 0, t1: e.len, d: DEPTH, round0: false, round1: false }));

  const railRuns: { path: Pt[]; floor: number }[] = [];
  for (let s = 1; s < b.storeys; s++) {
    for (const k of wing) {
      g.add(extrude(outline(k), s * F - 220, s * F, cream));
      // On the first floor the south balcony carries on between the wings, so their inner ends stay open.
      const joined = s === 1 && south.length > 0 && Math.abs(k.e.uy) < 0.01 && k.e.ny > 0;
      railRuns.push({ path: railPath(k, { openInner: joined }), floor: s * F });
    }
  }
  for (const k of south) {
    g.add(extrude(outline(k), F - 220, F, cream));
    railRuns.push({ path: railPath(k, { ends: false }), floor: F });
  }
  // Juliet railings across the lower part of every upper-floor French window.
  const juliet = slots.filter(sl => sl.s > 0).map(sl => ({
    path: [{ x: sl.x + sl.ux * (-FRENCH.width / 2) + sl.nx * 40, y: sl.y + sl.uy * (-FRENCH.width / 2) + sl.ny * 40 }, { x: sl.x + sl.ux * (FRENCH.width / 2) + sl.nx * 40, y: sl.y + sl.uy * (FRENCH.width / 2) + sl.ny * 40 }],
    floor: sl.s * F - 100,
  }));
  g.add(...bars([...railRuns, ...juliet], metal));

  // Thin cream roof cap overhanging the walls, also roofing the top wing balconies.
  g.add(extrude(offsetPolygon(poly, -400), h - 300, h + 150, cream, [offsetPolygon(poly, 300)]));
  for (const k of wing) g.add(extrude(outline(k, 100), h - 300, h + 150, cream));

  g.add(climbers(poly, (x, y) => wing.some(k => {
    const p = at(k.e, (k.t0 + k.t1) / 2, 0);
    return Math.hypot(x - p.x, y - p.y) < (k.t1 - k.t0) / 2 + 900;
  })));
  return g;
}
