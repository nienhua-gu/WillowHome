import * as THREE from 'three';
import { building } from '../../plan';
import { type SiteBuilding, buildings, homeBalconies, homeBuildingId } from '../../siteData';
import type { Plan, Pt } from '../../types';
import { insetBox, unitBounds, unitElevation, wallFrame, LITE_LIGHTS } from '../core';
import { brickMaterial, homeBrickMaterial } from '../materials';
import { balconies } from './balconies';
import { BAY, PANE, type Place, climbers, facadeSlots, litRooms, windowBays, windowRhythm } from './facade';
import { type Opening, shell } from './shell';
import { GLB_BUILDING_IDS } from './neighboursGlb';
import { willowI } from './willow1';
import { willowII } from './willow2';

type Mats = { roof: THREE.Material; plaster: THREE.Material; slab: THREE.Material };

// Willow III after the developer's rendering: light brick, tall framed window bays, stacked balconies, climbing
// plants and a set-back penthouse on the roof. On the unit's storey the building's walls stop exactly at the
// unit's outer wall faces and resume above its ceiling, so the unit fills its slot.
function homeBuilding(b: SiteBuilding, plan: Plan, mats: Mats) {
  const g = new THREE.Group();
  const B = building, E = unitElevation();
  const brick = homeBrickMaterial();
  const u = unitBounds(plan);
  // The building's walls stop CLEAR mm short of the unit's walls (sides and above its ceiling): too little to see
  // from outside, but enough that no faces of the two models coincide and flicker.
  const CLEAR = 2;
  const cut = { x0: u.x0, x1: u.x1, y0: u.y0 - CLEAR, y1: u.y1 + CLEAR, z0: E, z1: E + plan.floorHeight + CLEAR };
  const near = (x: number, y: number, m: number) => x > u.x0 - m && x < u.x1 + m && y > u.y0 - m && y < u.y1 + m;
  const penthouse = b.storeys - 1 > B.unitFloor;
  const lower = penthouse ? b.storeys - 1 : b.storeys;
  const place = unitAlignedFacade(b.polygon, plan, u);
  // No window may overlap the unit on its storey: keep a bay's half width plus a pier clear.
  const slots = facadeSlots(b.polygon, lower, (x, y, s) => s === B.unitFloor && near(x, y, BAY.width / 2 + 50), place);
  g.add(shell(b.polygon, { slots, opening: BAY, storeys: lower, cut, brick, ...mats }), windowBays(slots), litRooms(slots, BAY, 1));
  if (penthouse) {
    const set = insetBox(b.polygon, 1800);
    const top = facadeSlots(set, b.storeys, (_x, _y, s) => s < lower);
    g.add(shell(set, { slots: top, opening: BAY, from: lower, storeys: b.storeys, floor: false, brick, ...mats }), windowBays(top), litRooms(top, BAY, 2));
  }
  g.add(climbers(b.polygon, (x, y) => near(x, y, 400) || homeBalconies.some(p => {
    const xs = p.map(q => q.x), ys = p.map(q => q.y);
    return x > Math.min(...xs) - 700 && x < Math.max(...xs) + 700 && y > Math.min(...ys) - 700 && y < Math.max(...ys) + 700;
  }), place));
  g.add(balconies(b.polygon, lower));
  return g;
}

// The flats above and below the unit stack identically, so the facade the unit sits in repeats the unit's own
// windows and balcony door (positions and sizes from plan.ts) on every storey. Beyond the unit the facade
// continues the same 2.2 m rhythm, lined up on the balcony door, keeping a pier clear of the unit's party walls.
function unitAlignedFacade(poly: Pt[], plan: Plan, u: { y0: number; y1: number }): Place {
  const xs = poly.map(p => p.x), ys = poly.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const own = plan.openings.flatMap(o => {
    const w = plan.walls.find(x => x.id === o.wallId);
    if (!w || w.kind !== 'facade') return [];
    const { ux, uy } = wallFrame(w), c = o.offset + o.width / 2;
    const open: Opening = { width: o.width, bottom: o.kind === 'window' ? o.sill ?? 0 : 0, top: o.height };
    return [{ y: w.a.y + uy * c, x: w.a.x + ux * c, open, door: o.kind !== 'window' }];
  });
  const anchor = (own.find(o => o.door) ?? own[0])?.y;
  if (anchor === undefined) return () => undefined;
  const half = BAY.width / 2, pier = 300;
  const grid: number[] = [];
  for (let y = anchor - Math.ceil((anchor - y0) / 2200) * 2200; y <= y1; y += 2200) {
    const clear = y + half < u.y0 - pier || y - half > u.y1 + pier;
    if (clear && y - half > y0 + 600 && y + half < y1 - 600) grid.push(y);
  }
  return (_edge, a, b) => {
    if (Math.abs(a.x - x0) > 1 || Math.abs(b.x - x0) > 1) return undefined; // only the facade the unit sits in
    const t = (y: number) => (y - a.y) / Math.sign(b.y - a.y);
    return [...grid.map(y => ({ t: t(y) })), ...own.map(o => ({ t: t(o.y), open: o.open }))];
  };
}

// Other campus buildings: the same hollow storeys with a regular grid of framed panes.
function neighbourBuilding(b: SiteBuilding, tint: number, seed: number, mats: Mats) {
  const slots = facadeSlots(b.polygon, b.storeys, () => false);
  const g = new THREE.Group();
  g.add(shell(b.polygon, { slots, opening: PANE, storeys: b.storeys, brick: brickMaterial(tint), ...mats }), windowRhythm(slots), litRooms(slots, PANE, seed));
  return g;
}

// Neighbours in the brick tones around the campus: buff, warm grey, red-brown, pale.
const TINTS = [0xf2ece0, 0xc9b3a0, 0xc79c86, 0xe4ddd0, 0xb8927e];

export function campusBuildings(plan: Plan) {
  const g = new THREE.Group();
  const mats: Mats = {
    roof: new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 0.95 }),
    plaster: new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: 0.9 }),
    slab: new THREE.MeshStandardMaterial({ color: 0xd9d3c8, roughness: 0.9 }),
  };
  buildings.forEach((b, i) => {
    // Buildings with a detailed GLB get no simple massing model, except on phones, which skip the GLBs.
    if (!LITE_LIGHTS && b.id !== homeBuildingId && GLB_BUILDING_IDS.has(b.id)) return;
    const child = b.id === homeBuildingId ? homeBuilding(b, plan, mats)
      : b.id === 'willow-ii' ? willowII(b, mats, i + 3)
      : b.id === 'willow-i' ? willowI(b, mats, i + 3)
      : neighbourBuilding(b, TINTS[i % TINTS.length], i + 3, mats);
    g.add(child);
  });
  return g;
}
