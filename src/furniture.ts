import type { Furniture } from './types';

export const FURNITURE_VERSION = 13;

// Bedroom 1 furniture from the newer bedroom sketch only; building geometry is unchanged.
// The requested bed footprint is 190 × 190 cm, overriding the sketch's 200 × 200 cm.
export const bedroomFurniture: Furniture[] = [
  { id: 'bed-sk1', name: 'bed 190 × 190 cm', kind: 'bed', x: 1750, y: 950, width: 1900, depth: 1900, height: 1000, rotation: 0, color: '#a59d92' },
  // Hung high enough to leave the 300 mm wall outlets behind them visible and reachable.
  { id: 'bedside-sk1-left', name: 'bedside L', kind: 'nightstand', x: 525, y: 175, width: 400, depth: 350, height: 200, elevation: 600, rotation: 0, color: '#b99b75' },
  { id: 'bedside-sk1-right', name: 'bedside R', kind: 'nightstand', x: 2975, y: 175, width: 400, depth: 350, height: 200, elevation: 350, rotation: 0, color: '#b99b75' },
  // Two 100 cm PAX frames with doors: nominal overall 200 × 60 × 236 cm.
  { id: 'wardrobe-sk1', name: 'PAX wardrobe', kind: 'wardrobe', x: 4020, y: 1000, width: 2000, depth: 600, height: 2360, rotation: 90, color: '#e5e2dc' },
];

export const islandFurniture: Furniture = {
  id: 'island', name: 'Kitchen island with seating', kind: 'island',
  x: 4440, y: 11420, width: 1000, depth: 2000, height: 930,
  plinthHeight: 130, topThickness: 20, cabinetDepth: 612, seatingDepth: 378,
  endPanelThickness: 18, hobSide: 'plan-top', rotation: 0, color: '#f2f0eb',
};

// Kitchen side run, ordered from the top of the plan downward. The 67 mm left filler
// and 19 mm right end reserve are included; tall unit heights include the 130 mm plinth.
export const kitchenFurniture: Furniture[] = [
  { id: 'kitchen-left-filler', name: '67 mm tall-unit filler', kind: 'box', x: 6048, y: 8982.5, width: 600, depth: 67, height: 2468, elevation: 130, rotation: 0, color: '#e6e3dc' },
  {
    id: 'kitchen-tall', name: 'Integrated fridge-freezer', kind: 'tall', x: 6048, y: 9316, width: 600, depth: 600, height: 2598, plinthHeight: 130,
    sections: [{ height: 780, kind: 'freezer' }, { height: 1168, kind: 'fridge' }, { height: 520, kind: 'cabinet' }],
    rotation: 0, color: '#f2f0eb',
  },
  {
    id: 'kitchen-tall-oven', name: 'Oven/microwave tall unit', kind: 'tall', x: 6048, y: 9916, width: 600, depth: 600, height: 2597, plinthHeight: 130,
    sections: [
      { height: 780, kind: 'cabinet' }, { height: 450, kind: 'appliance' },
      { height: 458, kind: 'cabinet' }, { height: 259, kind: 'cabinet' }, { height: 520, kind: 'cabinet' },
    ],
    rotation: 0, color: '#f2f0eb',
  },
  { id: 'kitchen-base-600-a', name: '600 mm base cabinet', kind: 'counter', x: 6048, y: 10516, width: 600, depth: 600, height: 930, plinthHeight: 130, topThickness: 20, rotation: 0, color: '#f2f0eb' },
  { id: 'kitchen-base-800', name: '800 mm base cabinet', kind: 'counter', x: 6048, y: 11216, width: 600, depth: 800, height: 930, plinthHeight: 130, topThickness: 20, rotation: 0, color: '#f2f0eb' },
  { id: 'kitchen-base-600-b', name: '600 mm base cabinet', kind: 'counter', x: 6048, y: 11916, width: 600, depth: 600, height: 930, plinthHeight: 130, topThickness: 20, rotation: 0, color: '#f2f0eb' },
  { id: 'kitchen-right-filler', name: '19 mm right-end reserve', kind: 'box', x: 6048, y: 12225.5, width: 600, depth: 19, height: 930, rotation: 0, color: '#e6e3dc' },
];

// Two floating oak shelves span only the low cabinet run, leaving the tall units clear.
export const kitchenShelves: Furniture[] = [1450, 1850].map((elevation, i) => ({
  id: `kitchen-shelf-${i + 1}`, name: `Oak shelf with recessed LED ${i + 1}`, kind: 'shelf',
  x: 6223, y: 11216, width: 250, depth: 2000, height: 40,
  elevation, rotation: 0, color: '#d8b98a',
}));

export function migrateKitchenShelves(list: Furniture[], version = 0): Furniture[] {
  if (version >= 11) return list;
  const ids = new Set(list.map(f => f.id));
  return [...list, ...structuredClone(kitchenShelves.filter(f => !ids.has(f.id)))];
}

// Island placement relative to the kitchen side run: the island's bottom edge lines up with
// the run's bottom end, with 1000 mm clear between the island top and the side worktop.
export const ISLAND_AISLE = 1000;
const kitchenRunFront = Math.min(...kitchenFurniture.map(f => f.x - f.width / 2));
const kitchenRunEnd = Math.max(...kitchenFurniture.map(f => f.y + f.depth / 2));
islandFurniture.x = kitchenRunFront - ISLAND_AISLE - islandFurniture.width / 2;
islandFurniture.y = kitchenRunEnd - islandFurniture.depth / 2;

// Move the island once to the aligned position; later edits are kept.
export function migrateIslandPosition(list: Furniture[], version = 0): Furniture[] {
  if (version >= 8) return list;
  return list.map(f => f.id === 'island' && f.kind === 'island'
    ? { ...f, x: islandFurniture.x, y: islandFurniture.y, rotation: 0 }
    : f);
}

// Three counter stools on the island's seat (window) side, 600 mm apart, tucked partly under the overhang.
export function islandStools(island: Furniture = islandFurniture): Furniture[] {
  const x = island.x - island.width / 2 - 50;
  return ([['a', -600], ['b', 0], ['c', 600]] as const).map(([id, dy]) => (
    { id: `stool-${id}`, name: `counter stool ${id}`, kind: 'stool', x, y: island.y + dy, width: 430, depth: 430, height: 900, rotation: 270, color: '#d8b98a' }));
}

// Add the counter stools once, next to wherever the saved island stands.
export function migrateIslandStools(list: Furniture[], version = 0): Furniture[] {
  if (version >= 10) return list;
  const island = list.find(f => f.id === 'island' && f.kind === 'island' && f.rotation === 0);
  if (!island) return list;
  const ids = new Set(list.map(f => f.id));
  return [...list, ...islandStools(island).filter(f => !ids.has(f.id))];
}
// Living room layout from the owner's sketch, converted at 8.13 mm/px using the
// room's inner wall faces (x 0..6348, y 8196..12990) as reference.
export const defaultFurniture: Furniture[] = [
  { id: 'dining', name: 'dining table', kind: 'table', x: 1390, y: 11910, width: 1800, depth: 900, height: 750, rotation: 0, color: '#d8b98a' }, // light oak
  // Four Wishbone chairs (CH24, 550 x 510 x 760 mm), two per long side, pushed under the table; back on local -y.
  ...([['nw', 940, 11255, 0], ['ne', 1840, 11255, 0], ['sw', 940, 12565, 180], ['se', 1840, 12565, 180]] as const).map(([id, x, y, rotation]): Furniture => (
    { id: `chair-${id}`, name: `dining chair ${id}`, kind: 'chair', x, y, width: 550, depth: 510, height: 760, rotation, color: '#d8b98a' })),
  { id: 'couch', name: 'couch', kind: 'sofa', x: 1510, y: 10070, width: 2180, depth: 1500, height: 720, rotation: 180, color: '#8c8f93', seatDepth: 900, chaiseWidth: 800, chaiseSide: 'left' },
  islandFurniture,
  ...islandStools(),
  ...kitchenFurniture,
  ...kitchenShelves,
  // Bedroom 1, centred on the bed against the wall opposite its foot (wall face y 3200).
  { id: 'cabinet', name: 'sideboard', kind: 'sideboard', x: 1750, y: 2985, width: 1920, depth: 430, height: 860, rotation: 180, color: '#f5f4f2' },
  ...bedroomFurniture,
];

// Shift the dining set 100 mm toward the bottom wall once; leave the couch and later edits alone.
export function migrateDiningPosition(list: Furniture[], version = 0): Furniture[] {
  if (version >= 12) return list;
  const ids = new Set(['dining', 'chair-nw', 'chair-ne', 'chair-sw', 'chair-se']);
  return list.map(f => ids.has(f.id) ? { ...f, y: f.y + 100 } : f);
}

// Seed the bedroom once for older saves, retaining edits and any matching IDs.
// Versioned saves must not resurrect furniture that the owner has deleted.
export function migrateBedroomFurniture(list: Furniture[], version = 0): Furniture[] {
  if (version >= 1) return list;
  const ids = new Set(list.map(f => f.id));
  return [...list, ...structuredClone(bedroomFurniture.filter(f => !ids.has(f.id)))];
}

// Update the previous default once, without replacing custom placements or sizes.
export function migrateCouchPosition(list: Furniture[], version = 0): Furniture[] {
  if (version >= 2) return list;
  return list.map(f => f.id === 'couch' && f.x === 1510 && f.y === 9840 && f.rotation === 180
    ? { ...f, y: 10070 }
    : f);
}

// Raise bedside cabinets still at the previous default height; custom heights are kept.
export function migrateNightstandHeight(list: Furniture[], version = 0): Furniture[] {
  if (version >= 3) return list;
  return list.map(f => f.id.startsWith('bedside-sk1-') && f.elevation === 350 ? { ...f, elevation: 600 } : f);
}

// Replace the legacy kitchen pieces (one generic counter plus a plain tall unit) with the
// dimensioned cabinet run. Earlier versions skipped moved pieces and still marked the save
// as migrated, so any legacy piece is upgraded. Saves that already have the new run are kept.
export function migrateKitchenLayout(list: Furniture[], version = 0): Furniture[] {
  if (version >= 7) return list;
  const isLegacy = (f: Furniture) => f.id === 'kitchen' || (f.id === 'kitchen-tall' && !f.sections?.length);
  const hasLegacy = list.some(isLegacy);
  // Pre-split saves had one generic 3 m kitchen-side counter and no tall-unit ID.
  if (!hasLegacy && !(version < 3 && !list.some(f => f.id === 'kitchen-tall'))) return list;
  const kept = list.filter(f => !isLegacy(f));
  const ids = new Set(kept.map(f => f.id));
  return [...kept, ...structuredClone(kitchenFurniture.filter(f => !ids.has(f.id)))];
}
// Version 5 skipped moved/resized legacy islands, then marked those saves as migrated.
// Apply the requested island design while retaining placement and finish. Never
// resurrect a deleted island or replace one already using the new island model.
export function migrateIslandLayout(list: Furniture[], version = 0): Furniture[] {
  if (version >= 6) return list;
  return list.map(f => {
    if (f.id !== 'island' || f.kind !== 'counter') return f;
    return {
      ...structuredClone(islandFurniture),
      x: f.x,
      y: f.y,
      rotation: f.rotation,
      color: f.color,
      ...(f.elevation !== undefined ? { elevation: f.elevation } : {}),
    };
  });
}

// Upgrade the bedroom cabinet block to the detailed sideboard model.
export function migrateCabinetToSideboard(list: Furniture[], version = 0): Furniture[] {
  if (version >= 13) return list;
  return list.map(f => f.id === 'cabinet'
    ? { ...f, name: 'sideboard', kind: 'sideboard' as const, width: 1920, depth: 430, height: 860, color: '#f5f4f2' }
    : f);
}

// Move the living-room cabinet once to bedroom 1, against the wall opposite the foot of the bed.
export function migrateCabinetToBedroom(list: Furniture[], version = 0): Furniture[] {
  if (version >= 9) return list;
  const moved = defaultFurniture.find(f => f.id === 'cabinet')!;
  return list.map(f => f.id === 'cabinet' ? { ...f, x: moved.x, y: moved.y, rotation: moved.rotation } : f);
}
export type Rect = { x0: number; y0: number; x1: number; y1: number };

// Footprint parts in local coordinates (centre = origin, back of a sofa on -y).
export function localParts(f: Furniture): Rect[] {
  const hw = f.width / 2, hd = f.depth / 2;
  if (f.kind !== 'sofa' || !f.chaiseWidth || !f.seatDepth || f.seatDepth >= f.depth) return [{ x0: -hw, y0: -hd, x1: hw, y1: hd }];
  const main = { x0: -hw, y0: -hd, x1: hw, y1: -hd + f.seatDepth };
  const chaise = f.chaiseSide === 'right'
    ? { x0: hw - f.chaiseWidth, y0: -hd + f.seatDepth, x1: hw, y1: hd }
    : { x0: -hw, y0: -hd + f.seatDepth, x1: -hw + f.chaiseWidth, y1: hd };
  return [main, chaise];
}

export const toWorld = (f: Furniture, lx: number, ly: number) => {
  const t = (f.rotation * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return { x: f.x + lx * c - ly * s, y: f.y + lx * s + ly * c };
};
