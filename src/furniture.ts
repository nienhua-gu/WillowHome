import type { Furniture } from './types';

export const FURNITURE_VERSION = 24;

// Bedroom 1 furniture from the newer bedroom sketch only; building geometry is unchanged.
// The requested bed footprint is 190 × 190 cm, overriding the sketch's 200 × 200 cm.
export const bedroomFurniture: Furniture[] = [
  { id: 'bed-sk1', name: 'bed 180 × 200 cm', kind: 'bed', x: 1750, y: 1000, width: 1800, depth: 2000, height: 930, rotation: 0, color: '#f8f6f2' },
  // Both hung at the same height, 350 mm (the lower of the two earlier heights).
  { id: 'bedside-sk1-left', name: 'bedside L', kind: 'nightstand', x: 525, y: 175, width: 400, depth: 350, height: 200, elevation: 350, rotation: 0, color: '#b99b75' },
  { id: 'bedside-sk1-right', name: 'bedside R', kind: 'nightstand', x: 2975, y: 175, width: 400, depth: 350, height: 200, elevation: 350, rotation: 0, color: '#b99b75' },
  // Two 100 cm PAX frames with doors: nominal overall 200 × 60 × 236 cm.
  { id: 'wardrobe-sk1', name: 'PAX wardrobe', kind: 'wardrobe', x: 4020, y: 1000, width: 2000, depth: 600, height: 2360, rotation: 90, color: '#e5e2dc' },
];

// Bedroom 3 (x 0–3050, y 5994–8096; door in the east wall at y 7061–7998). Along the north wall:
// a single bed 80 × 180 cm beside the door, headboard against the east wall, then a 100 × 60 cm
// white sit-stand desk by the window with an office chair (IKEA ALEFJÄLL, beige) in front of it.
const SK3_NORTH = 5994, SK3_EAST = 3050;
const SK3_DESK_X = SK3_EAST - 1800 - 50 - 500, SK3_DESK_TOP = 740;
export const bedroom3Furniture: Furniture[] = [
  { id: 'bed-sk3', name: 'bed 80 × 180 cm', kind: 'bed', x: SK3_EAST - 900, y: SK3_NORTH + 400, width: 800, depth: 1800, height: 930, rotation: 90, color: '#f8f6f2' },
  { id: 'desk-sk3', name: 'sit-stand desk 100 × 60 cm', kind: 'desk', x: SK3_EAST - 1800 - 50 - 500, y: SK3_NORTH + 300, width: 1000, depth: 600, height: 740, rotation: 0, color: '#f4f4f2' },
  // On the desk: Dell 27" monitor (612 × 189 × 536 mm with stand) towards the wall, Apple Magic Keyboard in front.
  { id: 'monitor-sk3', name: 'Dell 27" monitor', kind: 'monitor', x: SK3_DESK_X, y: SK3_NORTH + 60 + 95, width: 612, depth: 189, height: 536, elevation: SK3_DESK_TOP, rotation: 0, color: '#c9cacc' },
  // BenQ ScreenBar on the monitor: its origin is the screen's front face at the top edge (panel front 10 mm ahead of
  // the monitor's centre line, top at desk + 536 mm).
  { id: 'screenbar-sk3', name: 'BenQ ScreenBar', kind: 'screenBar', x: SK3_DESK_X, y: SK3_NORTH + 60 + 95 + 10, width: 450, depth: 90, height: 40, elevation: SK3_DESK_TOP + 536, rotation: 0, color: '#2a2b2d' },
  { id: 'keyboard-sk3', name: 'Apple Magic Keyboard (white)', kind: 'keyboard', x: SK3_DESK_X, y: SK3_NORTH + 430, width: 279, depth: 115, height: 11, elevation: SK3_DESK_TOP, rotation: 0, color: '#f7f7f5' },
  // kimu Nigiri paper floor lamp (40 × 40 × 70 cm) in the window corner, south of the desk: turned 90°, against the walls.
  { id: 'lamp-sk3', name: 'Nigiri floor lamp (kimu)', kind: 'floorLamp', x: 200, y: 8096 - 200, width: 400, depth: 400, height: 700, rotation: 90, color: '#f6f3ec' },
  { id: 'chair-sk3', name: 'office chair (ALEFJÄLL)', kind: 'officeChair', x: SK3_EAST - 1800 - 50 - 500, y: SK3_NORTH + 600 + 280, width: 630, depth: 600, height: 960, rotation: 180, color: '#b8a88e' },
];

// Bedroom 2 (x 0–3050, y 3300–5895; door in the east wall at y 4310–5246): a 180 × 90 cm sit-stand desk
// against the south wall, between the window and the door, with the same office chair; you sit facing south.
const SK2_SOUTH = 5895;
export const bedroom2Furniture: Furniture[] = [
  { id: 'desk-sk2', name: 'sit-stand desk 180 × 90 cm', kind: 'desk', x: 150 + 900, y: SK2_SOUTH - 450, width: 1800, depth: 900, height: 740, rotation: 180, color: '#f4f4f2' },
  // Same monitor, keyboard and ScreenBar as bedroom 3, turned to face south (towards the chair).
  { id: 'monitor-sk2', name: 'Dell 27" monitor', kind: 'monitor', x: 150 + 900, y: SK2_SOUTH - 60 - 95, width: 612, depth: 189, height: 536, elevation: 740, rotation: 180, color: '#c9cacc' },
  { id: 'screenbar-sk2', name: 'BenQ ScreenBar', kind: 'screenBar', x: 150 + 900, y: SK2_SOUTH - 60 - 95 - 10, width: 450, depth: 90, height: 40, elevation: 740 + 536, rotation: 180, color: '#2a2b2d' },
  { id: 'keyboard-sk2', name: 'Apple Magic Keyboard (white)', kind: 'keyboard', x: 150 + 900, y: SK2_SOUTH - 430, width: 279, depth: 115, height: 11, elevation: 740, rotation: 180, color: '#f7f7f5' },
  // Wall shelving (IKEA metal system, white, 80 × 40 cm shelves) on the north wall (face y 3300), centred,
  // facing the room; hung high (uprights from 1.0 m to 2.0 m) to leave room for cabinets underneath.
  { id: 'shelf-sk2', name: 'wall shelving 242 × 40 × 100.5 cm', kind: 'wallShelf', x: 1525, y: 3300 + 200, width: 2420, depth: 400, height: 1005, elevation: 1000, rotation: 0, color: '#f2f2f0' },
  // Under the shelving: four white 60 × 40 × 64 cm cabinet units with doors, standing on the floor (240 × 41.4 × 64 cm).
  { id: 'cabinets-sk2', name: 'low cabinets 240 × 41.4 × 64 cm', kind: 'lowCabinets', x: 1525, y: 3300 + 207, width: 2400, depth: 414, height: 640, rotation: 0, color: '#f1f0ec' },
  // Two vases on the cabinets (top 640 mm), in front of the LED strip: a tall white bottle and a low round sage one.
  { id: 'vase-sk2-tall', name: 'vase, tall bottle', kind: 'vase', vaseShape: 'bottle', x: 800, y: 3300 + 230, width: 160, depth: 160, height: 380, elevation: 640, rotation: 0, color: '#ece8df' },
  { id: 'vase-sk2-round', name: 'vase, low round', kind: 'vase', vaseShape: 'round', x: 2150, y: 3300 + 230, width: 240, depth: 240, height: 220, elevation: 640, rotation: 0, color: '#9aa68c' },
  { id: 'chair-sk2', name: 'office chair (ALEFJÄLL)', kind: 'officeChair', x: 150 + 900, y: SK2_SOUTH - 900 - 280, width: 630, depth: 600, height: 960, rotation: 0, color: '#b8a88e' },
];

// HAY Matin 380 table lamp (bright red, 38 × 38 × 52 cm) on the TV stand's balcony-side (west) end, its shade
// ending just short of the TV panel; the stand is 240 wide around x 1510, 35 cm high, against the wall face y 8196.
export const matinLamp: Furniture = { id: 'matin-lamp', name: 'HAY Matin table lamp 380', kind: 'tableLamp', x: 1510 - 1200 + 180, y: 8196 + 230, width: 380, depth: 380, height: 520, elevation: 350, rotation: 0, color: '#d3241c' };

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
  { id: 'kitchen-base-800', name: '800 mm base cabinet', kind: 'counter', x: 6048, y: 11216, width: 600, depth: 800, height: 930, plinthHeight: 130, topThickness: 20, sink: true, rotation: 0, color: '#f2f0eb' },
  { id: 'kitchen-base-600-b', name: '600 mm base cabinet', kind: 'counter', x: 6048, y: 11916, width: 600, depth: 600, height: 930, plinthHeight: 130, topThickness: 20, rotation: 0, color: '#f2f0eb' },
  { id: 'kitchen-right-filler', name: '19 mm right-end reserve', kind: 'box', x: 6048, y: 12225.5, width: 600, depth: 19, height: 930, rotation: 0, color: '#e6e3dc' },
];

// Two floating oak shelves span only the low cabinet run, leaving the tall units clear.
export const kitchenShelves: Furniture[] = [1450, 1850].map((elevation, i) => ({
  id: `kitchen-shelf-${i + 1}`, name: `Oak shelf with recessed LED ${i + 1}`, kind: 'shelf',
  x: 6223, y: 11216, width: 250, depth: 2000, height: 40,
  elevation, rotation: 0, color: '#d8b98a',
}));

// Island placement relative to the kitchen side run: the island's bottom edge lines up with
// the run's bottom end, with 1000 mm clear between the island top and the side worktop.
export const ISLAND_AISLE = 1000;
const kitchenRunFront = Math.min(...kitchenFurniture.map(f => f.x - f.width / 2));
const kitchenRunEnd = Math.max(...kitchenFurniture.map(f => f.y + f.depth / 2));
islandFurniture.x = kitchenRunFront - ISLAND_AISLE - islandFurniture.width / 2;
islandFurniture.y = kitchenRunEnd - islandFurniture.depth / 2;

// Three counter stools on the island's seat (window) side, 600 mm apart, tucked partly under the overhang.
export function islandStools(island: Furniture = islandFurniture): Furniture[] {
  const x = island.x - island.width / 2 - 50;
  return ([['a', -600], ['b', 0], ['c', 600]] as const).map(([id, dy]) => (
    { id: `stool-${id}`, name: `counter stool ${id}`, kind: 'stool', x, y: island.y + dy, width: 430, depth: 430, height: 900, rotation: 270, color: '#d8b98a' }));
}

// Living room layout from the owner's sketch, converted at 8.13 mm/px using the
// room's inner wall faces (x 0..6348, y 8196..12990) as reference.
export const defaultFurniture: Furniture[] = [
  { id: 'dining', name: 'dining table', kind: 'table', x: 1390, y: 11910, width: 1800, depth: 900, height: 750, rotation: 0, color: '#d8b98a' }, // light oak
  // Four Wishbone chairs (CH24, 550 x 510 x 760 mm), two per long side, pushed under the table; back on local -y.
  ...([['nw', 940, 11255, 0], ['ne', 1840, 11255, 0], ['sw', 940, 12565, 180], ['se', 1840, 12565, 180]] as const).map(([id, x, y, rotation]): Furniture => (
    { id: `chair-${id}`, name: `dining chair ${id}`, kind: 'chair', x, y, width: 550, depth: 510, height: 760, rotation, color: '#d8b98a' })),
  { id: 'couch', name: 'couch', kind: 'sofa', x: 1510, y: 10070, width: 2180, depth: 1500, height: 720, rotation: 180, color: '#8c8f93', seatDepth: 900, chaiseWidth: 800, chaiseSide: 'left' },
  // Tylko Tone TV stand, 240 x 46 x 35 cm in matt beige, against the couch-facing wall (wall face y 8196),
  // centred at x 1510 and facing the couch.
  { id: 'tv-stand', name: 'TV stand (Tylko Tone, beige)', kind: 'tvstand', x: 1510, y: 8196 + 230, width: 2400, depth: 460, height: 350, rotation: 0, color: '#c6bfb3' },
  // Philips 75" Ambilight TV on the stand: 1660 x 934 mm panel, 55.7 mm thick, 954 mm high with its 20 mm feet (95.4 cm).
  { id: 'tv', name: 'TV 75" (Philips Ambilight)', kind: 'tv', x: 1510, y: 8196 + 135, width: 1660, depth: 250, height: 954, elevation: 350, rotation: 0, color: '#16171a' },
  matinLamp,
  islandFurniture,
  ...islandStools(),
  ...kitchenFurniture,
  ...kitchenShelves,
  // Bedroom 1, centred on the bed against the wall opposite its foot (wall face y 3200).
  { id: 'cabinet', name: 'sideboard', kind: 'sideboard', x: 1750, y: 2985, width: 1920, depth: 430, height: 860, rotation: 180, color: '#f5f4f2' },
  ...bedroomFurniture,
  ...bedroom3Furniture,
  ...bedroom2Furniture,
];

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
