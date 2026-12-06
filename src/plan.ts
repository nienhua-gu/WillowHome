import type { CeilingLedCove, Fixture, Pendant, PendantRail, Plan, ProjectionScreen, Pt, Room, TrackLight, Wall } from './types';
import { defaultFurniture } from './furniture';

// Woningtype K.D3.8a, verdieping 5, The Green Gallery Diemen (Bnr. 430505).
// Every coordinate below was measured from the vector data of the koperstekening
// (03-06-2026, scale 1:50 on A2): 1 pt = 17.639 mm. The scale was verified against
// the printed clear dimensions (<4320>, <3200>, <6000>, ... match within 2 mm).
// Origin: inner face of the facade (x = 0) and inner face of the top wall (y = 0).

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];

// Wall from its outline rectangle; the long side becomes the centreline (a -> b).
const wall = (id: string, x0: number, y0: number, x1: number, y1: number, kind: Wall['kind'] = 'interior'): Wall =>
  x1 - x0 >= y1 - y0
    ? { id, kind, thickness: y1 - y0, a: { x: x0, y: (y0 + y1) / 2 }, b: { x: x1, y: (y0 + y1) / 2 } }
    : { id, kind, thickness: x1 - x0, a: { x: (x0 + x1) / 2, y: y0 }, b: { x: (x0 + x1) / 2, y: y1 } };

const rooms: Room[] = [
  { id: 'sk1', name: 'slaapkamer 1', polygon: rect(0, 0, 4320, 3200) },
  {
    id: 'bad', name: 'badkamer', polygon: [
      { x: 4420, y: 0 }, { x: 5999, y: 0 }, { x: 5999, y: 959 }, { x: 6348, y: 959 }, { x: 6348, y: 3200 }, { x: 4420, y: 3200 },
    ],
  },
  { id: 'sk2', name: 'slaapkamer 2', polygon: rect(0, 3300, 3050, 5895) },
  { id: 'sk3', name: 'slaapkamer 3', polygon: rect(0, 5994, 3050, 8096) },
  {
    id: 'gang', name: 'gang', polygon: [
      { x: 3150, y: 3300 }, { x: 6348, y: 3300 }, { x: 6348, y: 4650 }, { x: 4250, y: 4650 }, { x: 4250, y: 8096 }, { x: 3150, y: 8096 },
    ],
  },
  { id: 'toilet', name: 'toilet', polygon: rect(4820, 4750, 6348, 5836) },
  { id: 'mk', name: 'meterkast', polygon: rect(4350, 4750, 4718, 5610) },
  { id: 'ik', name: 'installatiekast', polygon: rect(4350, 5660, 4718, 6621) },
  { id: 'kast', name: 'kast', polygon: rect(4820, 5948, 5169, 6621) },
  { id: 'schacht', name: 'schacht', polygon: rect(5281, 5948, 6348, 7042) },
  {
    id: 'berging', name: 'berging', polygon: [
      { x: 4350, y: 6720 }, { x: 5169, y: 6720 }, { x: 5169, y: 7154 }, { x: 6348, y: 7154 }, { x: 6348, y: 8850 }, { x: 4350, y: 8850 },
    ],
  },
  {
    id: 'woon', name: 'woonkamer / keuken', polygon: [
      { x: 0, y: 8196 }, { x: 4250, y: 8196 }, { x: 4250, y: 8949 }, { x: 6348, y: 8949 },
      { x: 6348, y: 12255 }, { x: 5999, y: 12255 }, { x: 5999, y: 12990 }, { x: 0, y: 12990 },
    ],
  },
  { id: 'buiten', name: 'buitenruimte', polygon: rect(-3520, 8545, -720, 11075) },
];

const walls: Wall[] = [
  wall('facade', -701, -210, 0, 13200, 'facade'),
  wall('top', -701, -210, 6600, 0, 'party'),
  wall('bottom', -701, 12990, 6600, 13200, 'party'),
  wall('right', 6348, -210, 6600, 13200, 'party'),
  wall('w-sk1', 0, 3200, 6348, 3300),
  wall('w-sk1-bad', 4320, 0, 4420, 3200),
  wall('w-sk2-sk3', 0, 5895, 3050, 5994),
  wall('w-woon', 0, 8096, 4250, 8196),
  wall('w-gang-w', 3050, 3300, 3150, 8096),
  wall('w-gang-e', 4250, 4650, 4350, 8949),
  wall('w-toilet-n', 4350, 4650, 6348, 4750),
  wall('w-kast', 4718, 4750, 4820, 6720),
  wall('w-mk', 4350, 5610, 4718, 5660),
  wall('w-toilet-s', 4820, 5836, 6348, 5948),
  wall('w-berg-n', 4350, 6621, 5169, 6720),
  wall('w-schacht-w', 5169, 5836, 5281, 7154),
  wall('w-schacht-s', 5281, 7042, 6348, 7154),
  wall('w-berg-s', 4350, 8850, 6348, 8949),
  wall('col-bad', 5999, 0, 6348, 959),
  wall('col-woon', 5999, 12255, 6348, 12990),
];

// offset is measured from wall.a. For a horizontal wall side 1 swings toward +y,
// for a vertical wall side 1 swings toward -x. swing 'right' = hinge at the far end.
// Hinge points and leaf widths come from the door arcs in the drawing.
const D = 2315;
const openings: Plan['openings'] = [
  { id: 'win-sk1', wallId: 'facade', kind: 'window', offset: 531 + 210, width: 1370, height: 2400, sill: 300 },
  { id: 'win-sk2', wallId: 'facade', kind: 'window', offset: 4489 + 210, width: 1372, height: 2400, sill: 300 },
  { id: 'win-sk3', wallId: 'facade', kind: 'window', offset: 6691 + 210, width: 1369, height: 2400, sill: 300 },
  { id: 'd-balkon', wallId: 'facade', kind: 'balconyDoor', offset: 8890 + 210, width: 1369, leafWidth: 1174, height: 2400, swing: 'right', side: -1, openDeg: 60 },
  { id: 'win-woon', wallId: 'facade', kind: 'window', offset: 11089 + 210, width: 1372, height: 2400, sill: 300 },
  { id: 'd-voordeur', wallId: 'right', kind: 'door', offset: 3508 + 210, width: 930, height: D, swing: 'left', side: 1 },
  { id: 'd-sk1', wallId: 'w-sk1', kind: 'door', offset: 3336, width: 936, height: D, swing: 'right', side: -1 },
  { id: 'd-bad', wallId: 'w-sk1', kind: 'door', offset: 4866, width: 937, height: D, swing: 'right', side: 1 },
  { id: 'd-sk2', wallId: 'w-gang-w', kind: 'door', offset: 4310 - 3300, width: 936, height: D, swing: 'right', side: 1 },
  { id: 'd-sk3', wallId: 'w-gang-w', kind: 'door', offset: 7061 - 3300, width: 937, height: D, swing: 'right', side: 1 },
  { id: 'd-woon', wallId: 'w-woon', kind: 'door', offset: 3266, width: 937, height: D, swing: 'right', side: 1 },
  { id: 'd-toilet', wallId: 'w-toilet-n', kind: 'door', offset: 4881 - 4350, width: 937, height: D, swing: 'right', side: -1 },
  { id: 'd-mk', wallId: 'w-gang-e', kind: 'door', offset: 4804 - 4650, width: 786, height: D, swing: 'left', side: 1 },
  { id: 'd-ik', wallId: 'w-gang-e', kind: 'door', offset: 5628 - 4650, width: 937, height: D, swing: 'right', side: 1 },
  { id: 'd-berging', wallId: 'w-gang-e', kind: 'door', offset: 7061 - 4650, width: 937, height: D, swing: 'right', side: 1 },
];

// Symbol centres taken from the drawing's vector symbols.
// rotation: 0 = mounted on the wall above (-y), 90 = right wall, 180 = wall below, 270 = left wall.
type F = [string, Fixture['kind'], number, number, number, number, string?];
const SWITCH_HEIGHT = 1050;
const STANDARD_OUTLET_HEIGHT = 300;
const KITCHEN_OUTLET_HEIGHT = 1250;
const raw: F[] = [
  // ceiling light points (⊠, letter = switch group)
  ['l-sk1', 'lightCap', 2154, 1593, 2600, 0, 'j'], // capped – replaced by LED cove
  ['l-bad', 'lightCap', 5334, 1600, 2600, 0, 'k'], // replaced by bathroomSpotlight 3-spot fixture
  ['l-shower', 'lightCap', 5484, 465, 2600, 0, 'k'], // shower single-spot downlight
  ['l-sk2', 'lightCap', 1525, 4598, 2600, 0, 'i'], // capped – replaced by LED cove
  ['l-sk3', 'lightCap', 1525, 7045, 2600, 0, 'h'], // capped – replaced by LED cove

  ['l-berging', 'light', 5350, 8002, 2600, 0, 'c'],
  ['l-woon-e', 'lightCap', 1614, 9395, 2600, 0, 'e'], // living-room light point capped after moving the pendant to dining
  ['l-woon-f', 'light', 1614, 11791, 2600, 0, 'f'],
  ['l-woon-d', 'light', 5200, 11791, 2600, 0, 'd'],
  ['l-buiten', 'light', -848, 9575, 2600, 270, 'g'],
  // switches
  ['sw-sk1', 'switch', 3140, 3142, SWITCH_HEIGHT, 180, 'j'],
  ['sw-bad', 'switch', 4711, 3127, SWITCH_HEIGHT, 180, 'k/l'],
  ['sw-sk2', 'switch', 2992, 4143, SWITCH_HEIGHT, 90, 'i'],
  ['sw-sk3', 'switch', 2992, 6904, SWITCH_HEIGHT, 90, 'h'],
  ['sw-gang-1', 'switch', 3208, 3525, SWITCH_HEIGHT, 270, 'a'],
  ['sw-gang-2', 'switch', 6000, 4592, SWITCH_HEIGHT, 180, 'a'],
  ['sw-gang-3', 'switch', 3608, 6785, SWITCH_HEIGHT, 270, 'a'],
  ['sw-toilet', 'switch', 4893, 4884, SWITCH_HEIGHT, 0, 'b'],
  ['sw-berging', 'switch', 4408, 6904, SWITCH_HEIGHT, 270, 'c'],
  ['sw-woon-1', 'switch', 2981, 8252, SWITCH_HEIGHT, 0, 'g/e'],
  ['sw-woon-2', 'switch', 3110, 8252, SWITCH_HEIGHT, 0, 'f/d'],
  ['bel', 'switch', 6694, 4457, SWITCH_HEIGHT, 270, 'BEL'],
  // wall sockets
  ['s-sk1-1', 'socketDouble', 601, 182, STANDARD_OUTLET_HEIGHT, 0],
  ['s-sk1-2', 'socketDouble', 2999, 182, STANDARD_OUTLET_HEIGHT, 0],
  ['s-sk1-3', 'socketDouble', 2999, 3019, STANDARD_OUTLET_HEIGHT, 180],
  // Single socket on the east wall behind the wardrobe, at its door-side end.
  ['s-sk1-5', 'socket', 4140, 1800, STANDARD_OUTLET_HEIGHT, 90],
  ['s-sk1-4', 'socketDouble', 601, 3019, STANDARD_OUTLET_HEIGHT, 180],
  ['s-sk2-1', 'socketDouble', 301, 3481, STANDARD_OUTLET_HEIGHT, 0],
  ['s-sk2-2', 'socketDouble', 301, 5718, STANDARD_OUTLET_HEIGHT, 180],
  ['s-sk2-3', 'socketDouble', 1651, 5713, STANDARD_OUTLET_HEIGHT, 180],
  ['s-sk3-1', 'socketDouble', 2750, 6176, STANDARD_OUTLET_HEIGHT, 0],
  ['s-sk3-2', 'socketDouble', 301, 7913, STANDARD_OUTLET_HEIGHT, 180],
  // Moved by the owner from the lower wall (x 1835) to the top-left corner.
  ['s-sk3-3', 'socketDouble', 360, 6176, STANDARD_OUTLET_HEIGHT, 0],
  ['s-gang-entrance', 'socket', 3208, 3750, STANDARD_OUTLET_HEIGHT, 270],
  ['s-gang', 'socketDouble', 3331, 6784, STANDARD_OUTLET_HEIGHT, 270],
  ['s-bad', 'socketDouble', 6168, 2955, 1100, 90, 'CAP'],
  // By the towel radiator: a double socket at 30 cm.
  ['s-bad-ev', 'socketDouble', 4616, 2528, STANDARD_OUTLET_HEIGHT, 270, 'EV'],
  ['s-berg-wtw', 'socket', 6168, 7534, 1200, 90, 'WTW'],
  ['s-berg-wd', 'socket', 6168, 7989, 1200, 90, 'WD'],
  ['s-berg-wm', 'socket', 6168, 8148, 1200, 90, 'WM'],
  ['s-berg-vv', 'socket', 4973, 8668, STANDARD_OUTLET_HEIGHT, 180, 'VV'],
  ['s-woon-1', 'socketDouble', 4551, 9131, STANDARD_OUTLET_HEIGHT, 0],
  ['s-woon-2', 'socketDouble', 182, 10674, STANDARD_OUTLET_HEIGHT, 270],
  ['s-woon-3', 'socketDouble', 601, 12808, STANDARD_OUTLET_HEIGHT, 180],
  ['s-woon-4', 'socketDouble', 3150, 12808, STANDARD_OUTLET_HEIGHT, 180],
  ['s-woon-5', 'socketDouble', 5700, 12808, STANDARD_OUTLET_HEIGHT, 180],
  // Countertop outlet positions are indicative along the modeled kitchen worktop.
  ['s-kitchen-1', 'socketDouble', 6168, 10450, KITCHEN_OUTLET_HEIGHT, 90, 'K1'],
  ['s-kitchen-2', 'socketDouble', 6168, 11650, KITCHEN_OUTLET_HEIGHT, 90, 'K2'],
  ['conduit-kitchen-boiler', 'conduit', 6168, 11050, STANDARD_OUTLET_HEIGHT, 90, 'SPARE'],
  // data / sensors / controls
  ['data-sk1', 'data', 810, 3019, STANDARD_OUTLET_HEIGHT, 180, 'DATA'],
  ['data-woon', 'data', 669, 8338, STANDARD_OUTLET_HEIGHT, 0, 'DATA'],
  // Double socket beside the living room's only network outlet.
  ['s-woon-data', 'socketDouble', 900, 8338, STANDARD_OUTLET_HEIGHT, 0],
  ['vdd', 'data', 6099, 3974, 1500, 90, 'VDD'],
  ['th-sk1', 'thermostat', 2751, 2947, 1500, 180, 'TH'],
  ['th-sk2', 'thermostat', 2799, 3754, 1500, 90, 'TH'],
  ['th-sk3', 'thermostat', 2799, 6525, 1500, 90, 'TH'],
  ['th-woon', 'thermostat', 2471, 8444, 1500, 0, 'TH'],
  ['reg-vv', 'thermostat', 4757, 8599, 1500, 180, 'REG. VV'],
  ['co2-sk1', 'co2', 3011, 2790, 1500, 180, 'CO2'],
  ['co2-woon', 'co2', 2702, 8309, 1500, 0, 'CO2'],
  ['rm-gang', 'smokeDetector', 3700, 3975, 2600, 0, 'R'],
  // ventilation (indicative per drawing)
  ['v-sk1', 'ventilation', 3805, 2183, 2600, 0, 'toevoer'],
  ['v-sk2', 'ventilation', 2035, 4778, 2600, 0, 'toevoer'],
  ['v-sk3', 'ventilation', 2035, 7530, 2600, 0, 'toevoer'],
  ['v-woon-1', 'ventilation', 1000, 10174, 2600, 0, 'toevoer'],
  ['v-woon-2', 'ventilation', 1000, 11175, 2600, 0, 'toevoer'],
  ['v-bad', 'ventilation', 4785, 1599, 2600, 0, 'afvoer'],
  ['v-toilet', 'ventilation', 6000, 5293, 2600, 0, 'afvoer'],
  ['v-berging', 'ventilation', 5350, 7534, 2600, 0, 'afvoer'],
  ['v-keuken-1', 'ventilation', 4450, 11105, 2600, 0, 'afvoer'],
  ['v-keuken-2', 'ventilation', 4450, 11704, 2600, 0, 'afvoer'],
];

export const defaultPlan: Plan = {
  id: 'K.D3.8a-430505',
  name: 'Bnr. 430505 – K.D3.8a',
  floorHeight: 2600,
  rooms,
  walls,
  openings,
  furniture: defaultFurniture,
  fixtures: raw.map(([id, kind, x, y, height, rotation, label]) => ({ id, kind, x, y, height, rotation, label })),
};

// Living-room track along the bottom party wall (inner face y 12990, x 0..5999). A 300 mm offset
// gives a steeper beam angle aimed at the wall at about 1560 mm with a 2600 mm ceiling.
const TRACK_WALL_DISTANCE = 300;
const TRACK_Y = 12990 - TRACK_WALL_DISTANCE;
export const trackLights: TrackLight[] = [{
  id: 'track-woon', a: { x: 1190, y: TRACK_Y }, b: { x: 4448, y: TRACK_Y },
  // Dining table centre, midpoint between the table and island spots, and island centre.
  headPositions: [{ x: 1390, y: TRACK_Y }, { x: 2819, y: TRACK_Y }, { x: 4248, y: TRACK_Y, aimHeight: 1800 }], // last head lights the scrolls: aimed higher
  wallNormal: { x: 0, y: 1 }, wallDistance: TRACK_WALL_DISTANCE, aimHeight: 1560,
}];

// Moooi Serpentine paper pendant (46 x 60 x 46 cm) over the dining table, with its underside 700 mm above the tabletop.
export const pendants: Pendant[] = [{
  id: 'pendant-serpentine', lightId: 'l-woon-f', model: '/models/moooi_serpentine_light.obj',
  x: 1614, y: 11791, width: 460, height: 600, depth: 460, bottom: 1450,
}];

// Two-globe dining rail moved over the island, centred and aligned with its 2000 mm length.
export const pendantRails: PendantRail[] = [{
  id: 'rail-island', lightId: 'l-woon-d',
  a: { x: 4248, y: 10635 }, b: { x: 4248, y: 11835 },
  bottom: 1600, globeDiameter: 300, globeHeight: 250, dimmer: 0.8, // ribbed opal oval pendants, 30 cm wide x 25 cm high
}];

export const hotspots: import('./types').Hotspot[] = [
  {
    id: 'sideboard',
    type: 'Sideboard',
    label: 'Sideboard',
    description: 'Scandinavian sideboard, 192 × 43 × 86 cm. White lacquered body, solid oak top and angled legs.',
    x: 1750, y: 3100, z: 900,
  },
  {
    id: 'tv-stand',
    type: 'TV stand',
    label: 'TV stand',
    description: 'Tylko Tone, 240 × 35 × 46 cm. Premium matt beige, three push-open flaps.',
    link: { text: 'View on Tylko', url: 'https://tylko.com/en-nl/furniture/tv-stand/658131,w' },
    x: 1510, y: 8426, z: 400,
  },
  {
    id: 'tv',
    type: 'Television',
    label: 'TV',
    description: 'Philips 75PQS8611/12 Ambilight QLED 4K, 75". 95.4 cm high including feet, 5.6 cm deep.',
    link: { text: 'View on MediaMarkt', url: 'https://www.mediamarkt.nl/nl/product/_philips-75pqs861112-ambilight-qled-4k-qled-tv-75-inch-2026-1908817.html' },
    x: 1510, y: 8290, z: 850,
  },
  {
    id: 'pendant-serpentine',
    type: 'Pendant lamp',
    label: 'Moooi Serpentine',
    description: 'Serpentine 8 pendant, white. 46 × 60 × 46 cm, hung 70 cm above the dining table.',
    link: { text: 'View on AndLight', url: 'https://www.andlight.com/nl/p/serpentine-8-hanglamp-wit_408622/' },
    x: 1614, y: 11791, z: 1750,
  },
  // Kitchen appliances. The run along the right wall is listed top to bottom of the plan; fronts are at x 5748.
  {
    id: 'kitchen-fridge',
    type: 'Fridge-freezer',
    label: 'Siemens KI86V5SE1',
    description: 'iQ100 built-in fridge-freezer: 183 L fridge on top, 84 L lowFrost freezer with 3 drawers below. Sliding hinge, energy label E. Behind a full-height door in the cabinet colour.',
    link: { text: 'View on Bemmelen & Kroon', url: 'https://www.bemmelenkroon.nl/merken/siemens/ki86v5se1-sies/' },
    x: 5740, y: 9316, z: 1300,
  },
  {
    id: 'kitchen-oven',
    type: 'Oven & microwave',
    label: 'Siemens CM936GAB1',
    description: 'iQ700 compact microwave oven, black, 60 × 45 cm, 45 L. Home Connect, soft-open / soft-close door, 4D hot air, ecoClean. 3.6 kW: needs its own circuit. Finished with the black HZ66X650 trim strip.',
    link: { text: 'View on Siemens', url: 'https://www.siemens-home.bsh-group.com/nl/nl/product/studioline/ovens/bakovens-met-magnetron/CM936GAB1' },
    x: 5740, y: 9916, z: 1135,
  },
  {
    id: 'kitchen-dishwasher',
    type: 'Dishwasher',
    label: 'Siemens SN63E809BE',
    description: 'iQ300 fully integrated 60 cm dishwasher: 13 place settings, 40 dB, aquaStop leak protection, energy label C. Hidden behind the cabinet door; Home Connect "Silence on demand".',
    link: { text: 'View on Siemens', url: 'https://www.siemens-home.bsh-group.com/nl/nl/product/studioline/inbouw-vaatwassers/SN63E809BE' },
    x: 5740, y: 10516, z: 600,
  },
  {
    id: 'kitchen-sink',
    type: 'Sink',
    label: 'Franke Maris MRG 210-52',
    description: 'Fragranite sink in Coffee, 520 × 400 × 200 mm bowl, flush-mounted with the worktop. Heat-resistant, easy to clean, with silver ions against bacteria and odours.',
    link: { text: 'View on Franke (Polar White shown)', url: 'https://www.franke.com/dk/da/home-solutions/produkter/multifunctional-taps/product-detail-page.html/135.0725.463.html' },
    x: 5820, y: 11216, z: 930,
  },
  {
    id: 'kitchen-tap',
    type: 'Boiling-water tap',
    label: 'Quooker Fusion Square + COMBI+',
    description: 'Stainless steel tap with cold, hot and 100 °C boiling water, child-safe button. The COMBI+ tank in the sink cabinet gives 7 L of boiling water and unlimited hot water; 2.2 kW, own circuit.',
    link: { text: 'View on Coolblue', url: 'https://www.coolblue.nl/en/product/973499/quooker-combi-and-quooker-fusion-square-stainless-steel.html' },
    x: 6300, y: 11216, z: 1250,
  },
  {
    id: 'island-hob',
    type: 'Induction hob',
    label: 'BORA Pure PURA2R',
    description: 'Induction hob with built-in downdraft extraction in the middle: 4 zones, matt glass ceramic (Pure Rough), so no hood over the island. Ducted, with the exhaust filtered through a PlasmaMade filter and returned to the room. Over a 100 cm cabinet with 2 drawers.',
    link: { text: 'View on BORA', url: 'https://www.bora.com/nl-nl/kookveldafzuigsystemen/pura2r' },
    x: 4432, y: 10553, z: 960,
  },
  {
    id: 'bed',
    type: 'Bed',
    label: 'Bed',
    description: '180 × 200 cm solid oak frame with upholstered headboard. Lying height 40 cm, headboard 93 cm.',
    x: 1750, y: 1000, z: 1000,
  },
  // Bathroom and toilet fixtures (Homestudios quote 10012898, 2026-11-24).
  { id: 'bathroom-wc', type: 'Toilet', label: 'Duravit D-Neo 45770900A1', description: 'Wall-hung toilet set, white gloss, 370 × 540 × 400 mm. Rimless, washdown flush, hidden Durafix fixing; removable soft-close seat and lid. Top about 43 cm above the floor. Cistern: Ideal Standard ProSys 150M (R027967) with insulation set, hidden in the false wall.', x: 5843, y: 1450, z: 470 },
  { id: 'bathroom-flush', type: 'Flush plate', label: 'Ideal Standard Oleas M2 (R0121AC)', description: 'Dual-flush plate, white gloss, 234 × 154 × 8.5 mm, set in the front of the false wall.', x: 6113, y: 1450, z: 1080 },
  { id: 'bathroom-basin', type: 'Washbasin', label: 'Ideal Standard i.life A 84', description: '840 × 460 × 155 mm, white gloss ceramic, thin rim, one centre tap hole, overflow. Chrome push-to-open waste (Hansgrohe 50100000).', x: 6103, y: 2700, z: 855 },
  { id: 'bathroom-tap', type: 'Basin tap', label: 'Hansgrohe Logis 100 CoolStart', description: '71103000, chrome, SoftCube shape, no pop-up rod. 163 mm tall, spout outlet 93 mm high, reach 108 mm.', x: 6278, y: 2530, z: 1030 },
  { id: 'bathroom-vanity', type: 'Vanity unit', label: 'Ideal Standard 80 cm', description: 'Wall-hung, white gloss, 800 × 440 × 550 mm, two drawers.', x: 5873, y: 2530, z: 470 },
  { id: 'bathroom-mirror', type: 'Mirror cabinet', label: 'LED mirror cabinet (placeholder)', description: '80 cm wide mirror cabinet with LED, to be bought separately. Shown here as an 800 mm placeholder.', x: 6170, y: 2530, z: 1700 },
  { id: 'bathroom-showerpipe', type: 'Shower system', label: 'Hansgrohe Activera S Showerpipe 240', description: 'Chrome riser with a Ø240 mm overhead shower, horizontal thermostat (centre 1200 mm above the floor) and a hand shower on a slider.', x: 5909, y: 465, z: 1250 },
  { id: 'bathroom-drain', type: 'Shower drain', label: 'Easy Drain Multi 70 cm', description: '700 × 98 mm channel drain, brushed stainless perforated cover flush with the floor. Walk-in shower floor falls towards it.', x: 5904, y: 465, z: 20 },
  { id: 'bathroom-screen', type: 'Shower screen', label: 'Royal walk-in RD.12.01.09', description: 'Fixed frameless clear glass, 900 mm wide (2000 mm high assumed), Royal-clear anti-limescale coating. Two chrome wall clamps and a chrome stabiliser bar.', x: 5534, y: 915, z: 1450 },
  { id: 'bathroom-radiator', type: 'Towel radiator', label: 'Zehnder Zeta 160 × 60', description: 'White gloss (RAL 9016), 600 × 1600 mm (1674 mm with connections). Flat horizontal tubes in groups with towel gaps. Top about 2000 mm above the floor.', x: 4500, y: 2530, z: 1300 },
  { id: 'toilet-wc', type: 'Shower toilet', label: 'Duravit SensoWash D-Neo Compact', description: 'Wall-hung shower toilet, white gloss ceramic, 378 × 575 × 405 mm, with seat and lid. Seat top 430 mm above the floor; cistern hidden in the 1200 mm false wall.', x: 5825, y: 5293, z: 470 },
  { id: 'toilet-flush', type: 'Flush plate', label: 'Ideal Standard Oleas M2', description: 'Dual-flush plate, white gloss, 234 × 154 × 8.5 mm, set in the front of the false wall.', x: 6113, y: 5293, z: 1080 },
  { id: 'toilet-handbasin', type: 'Hand basin', label: 'Ideal Standard Tempo 37 × 21', description: 'Small wall-hung hand basin, white gloss ceramic, tap hole on the right. Top 900 mm above the floor. Chrome bottle trap (Solar 207115) with wall rosette and a Schell Comfort angle valve below.', x: 5070, y: 5716, z: 900 },
  { id: 'toilet-tap', type: 'Basin tap', label: 'Ideal Standard Connect Air', description: 'Cold-only pillar tap, chrome. 126 mm tall, spout reach 115 mm, outlet 85 mm above the basin.', x: 4910, y: 5781, z: 1030 },
  { id: 'matin-lamp', type: 'Table lamp', label: 'HAY Matin 380, bright red', description: 'Designed by Inga Sempé: a pleated cotton shade on a bent steel wire frame in brass. 38 × 38 × 52 cm.', x: 490, y: 8426, z: 870 },
  { id: 'sk2-shelf', type: 'Wall shelving', label: 'IKEA metal shelving, white', description: 'Three bays of 80 × 40 cm white metal shelves on wall uprights: 242 cm wide, 100.5 cm tall. Hung high, from 1.0 to 2.0 m, so cabinets fit underneath.', link: { text: 'View the shelf on IKEA', url: 'https://www.ikea.com/nl/en/p/-10448735/' }, x: 1525, y: 3600, z: 1600 },
  { id: 'sk2-cabinets', type: 'Cabinets', label: 'Low cabinet row, white', description: 'Four 60 × 40 × 64 cm white cabinet units with flat doors, side by side on the floor: 240 × 41.4 × 64 cm.', x: 1525, y: 3600, z: 660 },
  // Bedroom 2: large desk against the south wall, chair facing south.
  { id: 'sk2-desk', type: 'Sit-stand desk', label: 'Electric sit-stand desk', description: '180 × 90 cm white top on a white T-leg frame with an electric motor and a control panel under the front edge. Shown at sitting height, 74 cm.', x: 1700, y: 5200, z: 740 },
  { id: 'sk2-chair', type: 'Office chair', label: 'IKEA ALEFJÄLL', description: 'Swivel chair in beige leather with armrests, on castors. 63 cm wide over the arms, seat height 45–56 cm, back height 81–96 cm.', x: 1050, y: 4715, z: 1000 },
  // Bedroom 3 (study corner): positions follow bedroom3Furniture in furniture.ts.
  { id: 'sk3-bed', type: 'Bed', label: 'Single bed 80 × 180 cm', description: '80 × 180 cm single bed on a solid oak frame with an upholstered headboard against the hallway wall. Lying height 40 cm, headboard 93 cm.', x: 2150, y: 6394, z: 550 },
  { id: 'sk3-lamp', type: 'Floor lamp', label: 'kimu Nigiri floor lamp', description: 'Rice-paper lantern in a black steel frame with a curved roof plate, 40 × 40 × 70 cm. Inspired by the Japanese stone lantern; gives a soft, diffuse light.', link: { text: 'View on kimu', url: 'https://www.kimushoptw.com/products/nigiri-floor-lamp' }, x: 200, y: 7896, z: 720 },
  { id: 'sk3-desk', type: 'Sit-stand desk', label: 'Electric sit-stand desk', description: '100 × 60 cm white top on a white T-leg frame with an electric motor and a control panel under the front edge. Shown at sitting height, 74 cm.', x: 1050, y: 6450, z: 740 },
];

// Cornflowers print (M. Möllard), 700 × 1000 mm canvas in a 40 mm black frame, hung on the
// bottom party wall (inner face y 12990) centred above the dining table.
export const wallArts: import('./types').WallArt[] = [{
  id: 'cornflowers', x: 1390, wallY: 12990, facing: -1,
  width: 700, height: 1000, bottom: 950,
  imageUrl: '/paintings/cornflowers.webp',
}];

// Two Chinese scrolls, 40 x 180 cm each with a 20 cm gap, on the bottom party wall (inner face y 12990) behind the island's
// end: centred on x 4240: the island centre (x 4440) moved 20 cm west, with the scroll centres 30 cm either side.
export const wallScrolls: import('./types').WallScroll[] = [-300, 300].map((dx, i) => ({
  id: `scroll-${i + 1}`, x: 4240 + dx, wallY: 12990, facing: -1 as const,
  width: 400, height: 1800, bottom: 400, textureUrl: '/textures/scroll-brocade.jpg',
  writingUrl: `/paintings/scroll-${i + 1}.webp`,
  writingDx: [-20, 30][i], // scroll 1's writing 2 cm west of centre, scroll 2's 3 cm east
}));

// The projection screen was replaced by a real TV (see the 'tv' in furniture.ts); the list stays for the renderers.
export const projectionScreens: ProjectionScreen[] = [];

// 20 mm, 45-degree LED profile along the facade ceiling/wall corner in each room.
export const ceilingLedCoves: CeilingLedCove[] = [
  { id: 'led-cove-woon-facade', wallX: 0, startY: 8196, endY: 12990, size: 20 },
  { id: 'led-cove-sk1-facade',  wallX: 0, startY: 0,    endY: 3200,  size: 20 },
  { id: 'led-cove-sk2-facade',  wallX: 0, startY: 3300, endY: 5895,  size: 20 },
  { id: 'led-cove-sk3-facade',  wallX: 0, startY: 5994, endY: 8096,  size: 20 },
];

// Placement of ref/underlay.png (the original drawing) in plan millimetres.
export const underlay = { href: '/underlay.png', x: -4017.4, y: -990.6, width: 11465.3, height: 14993.3 };

// Building storey data is provisional until the building sections are available. The current
// 2600 mm ceiling height is a model placeholder, not a confirmed apartment dimension.
export const building = {
  unitFloor: 5, // storey index, ground floor = 0
  floorToFloor: 2900, // mm
  slab: 300, // mm
  floors: 7, // number of storeys (guess)
};

// Window detailing, matched to the developer's interior rendering.
export const windowStyle = {
  frameColor: 0xcdbb8f, // champagne / bronze anodised aluminium
  sillColor: 0xebe8e1, // light natural stone
  frameWidth: 65, // visible frame and mullion width, mm
  frameDepth: 70,
  // Frame centre measured outward from the wall centreline. The drawing puts every facade frame 434 mm from the
  // inner face of the 701 mm facade (between the insulation and the brick), i.e. 84 mm outside the centreline.
  frameOffset: 84,
  sashWidth: 45,
  transomHeight: 1170, // height of the horizontal bar above the floor, mm
  handleHeight: 1700,
  sillThickness: 30,
  sillOverhang: 20,
  doorProfile: 60, // balcony door sash width, mm
  doorBottomRail: 90,
};
