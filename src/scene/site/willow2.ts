import * as THREE from 'three';
import { building } from '../../plan';
import type { SiteBuilding } from '../../siteData';
import type { Pt } from '../../types';
import { M, extrude, inside, offsetPolygon } from '../core';
import { brickMaterial } from '../materials';
import { climbers, facadeSlots, litRooms, windowBays } from './facade';
import { type Opening, shell } from './shell';

// Willow II after the developer's renderings (west and north-east views): warm taupe brick over a dark brick
// ground floor, tall bronze-framed French windows, deep balconies wrapping each outer corner with a quarter-round
// nose and bronze vertical-slat balustrades, a cream roof cap that follows the corners, and climbers on the piers.
const COLORS = { brick: 0xbdb2ab, plinth: 0x6d6662, frame: 0x5a4c3e, cream: 0xebe4d6, bronze: 0x7d6a54 };
const FRENCH: Opening = { width: 1150, bottom: 0, top: 2450 };
const DEPTH = 1800, REACH = 4200, RAIL = 1100, SLAT = 130;

type Corner = { c: Pt; sx: number; sy: number; lx: number; ly: number };

// Convex corners of the (axis-aligned) outline whose two faces are long enough to carry a wrap-around balcony.
// sx/sy point into the building; lx/ly are how far the balcony runs along each face.
function balconyCorners(poly: Pt[]): Corner[] {
  return poly.flatMap((c, i) => {
    const p = poly[(i - 1 + poly.length) % poly.length], n = poly[(i + 1) % poly.length];
    const xs = Math.abs(p.x - c.x) > 1 ? p : n, ys = xs === p ? n : p;
    const ex = Math.abs(xs.x - c.x), ey = Math.abs(ys.y - c.y);
    const sx = Math.sign(xs.x - c.x), sy = Math.sign(ys.y - c.y);
    if (ex < 5000 || ey < 5000 || !inside({ x: c.x + sx * 10, y: c.y + sy * 10 }, poly)) return [];
    return [{ c, sx, sy, lx: Math.min(REACH, ex * 0.45), ly: Math.min(REACH, ey * 0.45) }];
  });
}

// Outline of a corner balcony: an L along both faces with a quarter-round nose centred on the building corner.
// `extra` grows it outward (for the roof cap); the inner edges sit 50 mm inside the wall so no faces coincide.
function cornerShape({ c, sx, sy, lx, ly }: Corner, extra = 0): Pt[] {
  const d = DEPTH + extra, p = (a: number, b: number) => ({ x: c.x + sx * a, y: c.y + sy * b });
  const arc = Array.from({ length: 11 }, (_, k) => { const t = (k / 10) * Math.PI / 2; return p(-d * Math.sin(t), -d * Math.cos(t)); });
  return [p(lx + extra, 50), p(lx + extra, -d), ...arc, p(-d, ly + extra), p(50, ly + extra), p(50, 50)];
}

// The open edge of a corner balcony, where the balustrade stands.
function railPath(k: Corner): Pt[] {
  const s = cornerShape(k);
  return s.slice(0, -2);
}

function balustrades(corners: Corner[], storeys: number, mat: THREE.Material) {
  const F = building.floorToFloor;
  const slats: THREE.Matrix4[] = [], rails: THREE.Matrix4[] = [];
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const inset = 60; // balustrade just inside the slab edge
  for (const k of corners) {
    const path = railPath(k).map(pt => ({ x: pt.x + Math.sign(k.c.x - pt.x) * (Math.abs(k.c.x - pt.x) > 60 ? inset : 0), y: pt.y + Math.sign(k.c.y - pt.y) * (Math.abs(k.c.y - pt.y) > 60 ? inset : 0) }));
    for (let s = 1; s < storeys; s++) {
      const floor = s * F;
      for (let i = 0; i < path.length - 1; i++) {
        const a = path[i], b = path[i + 1], len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len < 1) continue;
        const ang = -Math.atan2(b.y - a.y, b.x - a.x);
        q.setFromAxisAngle(up, ang);
        rails.push(new THREE.Matrix4().compose(new THREE.Vector3(((a.x + b.x) / 2) * M, (floor + RAIL) * M, ((a.y + b.y) / 2) * M), q, new THREE.Vector3((len + 30) * M, 50 * M, 70 * M)));
        for (let t = SLAT / 2; t < len; t += SLAT) {
          const f = t / len;
          slats.push(new THREE.Matrix4().compose(new THREE.Vector3((a.x + (b.x - a.x) * f) * M, (floor + RAIL / 2) * M, (a.y + (b.y - a.y) * f) * M), q, new THREE.Vector3(25 * M, RAIL * M, 60 * M)));
        }
      }
    }
  }
  const mesh = (list: THREE.Matrix4[]) => {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, Math.max(1, list.length));
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.count = list.length;
    return m;
  };
  return [mesh(slats), mesh(rails)];
}

export function willowII(b: SiteBuilding, mats: { roof: THREE.Material; plaster: THREE.Material; slab: THREE.Material }, seed: number) {
  const g = new THREE.Group();
  const F = building.floorToFloor, h = b.storeys * F;
  const cream = new THREE.MeshStandardMaterial({ color: COLORS.cream, roughness: 0.8 });
  const bronze = new THREE.MeshStandardMaterial({ color: COLORS.bronze, roughness: 0.5, metalness: 0.45 });
  const slots = facadeSlots(b.polygon, b.storeys, () => false);
  g.add(
    shell(b.polygon, { slots, opening: FRENCH, storeys: b.storeys, brick: brickMaterial(COLORS.brick), plinth: brickMaterial(COLORS.plinth), ...mats }),
    windowBays(slots, FRENCH, COLORS.frame),
    litRooms(slots, FRENCH, seed),
  );

  const corners = balconyCorners(b.polygon);
  for (const k of corners) {
    const shape = cornerShape(k);
    for (let s = 1; s < b.storeys; s++) g.add(extrude(shape, s * F - 220, s * F, cream));
    // The roof cap swells round each corner balcony.
    g.add(extrude(cornerShape(k, 250), h - 350, h + 250, cream));
  }
  g.add(...balustrades(corners, b.storeys, bronze));
  // Cream roof cap: a band overhanging the walls by 250 mm and covering their tops.
  g.add(extrude(offsetPolygon(b.polygon, -250), h - 350, h + 250, cream, [offsetPolygon(b.polygon, 300)]));

  const nearCorner = (x: number, y: number) => corners.some(k => Math.abs(x - k.c.x) < REACH + 700 && Math.abs(y - k.c.y) < REACH + 700);
  g.add(climbers(b.polygon, nearCorner));
  return g;
}
