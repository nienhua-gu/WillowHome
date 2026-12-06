import * as THREE from 'three';
import { localParts, toWorld } from '../../furniture';
import type { Furniture, Wall } from '../../types';
import { M, type Seg } from '../core';
import { barStool, chair } from './chair';
import { cabinet, counter, fridge, kitchenIsland } from './kitchen';
import { sofa } from './sofa';
import { diningTable } from './table';
import { bed, nightstand, sideboard, wardrobe } from './bedroom';
import { shelf } from './shelf';
import { tvStand, tv } from './tvStand';
import { floorLamp, lowCabinets, vase, screenBar, wallShelf, tableLamp, keyboard, monitor, officeChair, standingDesk } from './office';

// One builder per furniture kind; each returns the piece in its local frame (mm footprint centred on the origin,
// back of a sofa on -y). Kinds without a builder fall back to a plain block.
const builders: Partial<Record<Furniture['kind'], (f: Furniture) => THREE.Object3D>> = {
  table: diningTable,
  chair,
  stool: barStool,
  sofa,
  tall: fridge,
  counter,
  island: kitchenIsland,
  cabinet,
  bed,
  nightstand,
  sideboard,
  wardrobe,
  shelf,
  tvstand: tvStand,
  tv,
  desk: standingDesk,
  officeChair,
  monitor,
  keyboard,
  floorLamp,
  tableLamp,
  screenBar,
  wallShelf,
  lowCabinets,
  vase,
};

export function buildFurniture(list: Furniture[]) {
  const root = new THREE.Group();
  for (const f of list) {
    const g = new THREE.Group();
    g.name = f.id;
    g.position.set(f.x * M, (f.elevation ?? 0) * M, f.y * M);
    g.rotation.y = (-f.rotation * Math.PI) / 180;
    g.add((builders[f.kind] ?? cabinet)(f));
    root.add(g);
  }
  return root;
}
// Each footprint rectangle becomes a wall-like box for collision.
export function furnitureSegments(list: Furniture[]): Seg[] {
  const out: Seg[] = [];
  for (const f of list) {
    for (const r of localParts(f)) {
      const wide = r.x1 - r.x0 >= r.y1 - r.y0;
      const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
      const a = wide ? toWorld(f, r.x0, cy) : toWorld(f, cx, r.y0);
      const b = wide ? toWorld(f, r.x1, cy) : toWorld(f, cx, r.y1);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const wall: Wall = { id: `furn-${f.id}`, kind: 'interior', a, b, thickness: wide ? r.y1 - r.y0 : r.x1 - r.x0 };
      out.push({ wall, from: 0, to: len, bottom: f.elevation ?? 0, top: (f.elevation ?? 0) + f.height });
    }
  }
  return out;
}
