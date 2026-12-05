// All coordinates in millimetres. Origin = inner face of the facade (left) and
// the top party wall. x grows to the right, y grows downward (as on the drawing).
export type Pt = { x: number; y: number };

export type Room = { id: string; name: string; polygon: Pt[] };

export type Wall = { id: string; a: Pt; b: Pt; thickness: number; kind: 'facade' | 'party' | 'interior' };

export type Opening = {
  id: string;
  wallId: string;
  kind: 'door' | 'window' | 'balconyDoor';
  offset: number; // distance from wall.a along the wall, mm
  width: number; // clear opening in the wall
  leafWidth?: number; // door leaf, centred in the opening (frame fills the rest)
  height: number;
  sill?: number;
  swing?: 'left' | 'right';
  side?: 1 | -1;
};

export type FixtureKind =
  | 'socket' | 'socketDouble' | 'light' | 'lightCap' | 'switch' | 'thermostat'
  | 'co2' | 'data' | 'cap' | 'conduit' | 'ventilation' | 'smokeDetector';

export type Fixture = {
  id: string;
  kind: FixtureKind;
  label?: string;
  x: number;
  y: number;
  height: number; // mounting height above finished floor, mm (for 3D)
  rotation: number; // degrees
};

export type Furniture = {
  id: string;
  name: string;
  kind: 'table' | 'sofa' | 'counter' | 'island' | 'cabinet' | 'box' | 'tall' | 'chair' | 'stool' | 'bed' | 'nightstand' | 'wardrobe' | 'shelf' | 'sideboard';
  x: number; // centre of the bounding box, mm
  y: number;
  width: number; // along local x
  depth: number; // along local y
  height: number;
  rotation: number; // degrees, clockwise on the plan
  color: string;
  elevation?: number; // underside above finished floor, mm (wall-hung furniture)
  plinthHeight?: number; // recessed toe-kick height, mm
  topThickness?: number; // worktop thickness, mm
  sections?: { height: number; kind: 'cabinet' | 'freezer' | 'fridge' | 'appliance' }[];
  cabinetDepth?: number; // kitchen island cabinet section, mm
  seatingDepth?: number; // open island overhang on the seating side, mm
  endPanelThickness?: number; // island support panels at the ends, mm
  hobSide?: 'plan-top' | 'plan-bottom';
  seatDepth?: number; // sofa: depth of the main seat section
  chaiseWidth?: number; // sofa: width of the chaise leg of the L
  chaiseSide?: 'left' | 'right';
};

// Ceiling track along a wall; spots are positioned explicitly and aimed at the wall face.
export type TrackLight = {
  id: string;
  a: Pt; // track ends on the plan, mm
  b: Pt;
  headPositions: (Pt & { aimHeight?: number })[]; // spotlight centres along the rail, mm; aimHeight overrides the track default per head
  wallNormal: Pt; // unit vector from the track toward the lit wall
  wallDistance: number; // track to wall face, mm
  aimHeight: number; // where each beam centre hits the wall, mm above the floor
};

// Pendant lamp model hung at a ceiling light point.
export type Pendant = {
  id: string;
  lightId: string; // ceiling light point it replaces in 3D
  model: string; // OBJ file under public/
  x: number;
  y: number;
  width: number; // shade size, mm
  height: number;
  depth: number;
  bottom: number; // underside of the shade above the floor, mm
};

// A short ceiling rail with a globe pendant at each end.
export type PendantRail = {
  id: string;
  lightId: string; // ceiling light point it replaces in 3D
  a: Pt;
  b: Pt;
  bottom: number; // underside of each globe above the floor, mm
  globeDiameter: number;
  dimmer: number; // normalized output, from 0 to 1
};

// Interactive label shown as a floating dot in the 3D view.
export type Hotspot = {
  id: string;
  label: string;
  description: string;
  link?: { text: string; url: string };
  // World position in plan coordinates (mm). z is height above floor.
  x: number;
  y: number;
  z: number;
};

// Framed painting hung on a wall. x/wallY are plan coordinates (mm); facing is +1 when the
// wall faces toward larger plan-y values (top walls) or -1 for bottom walls.
export type WallArt = {
  id: string;
  x: number;
  wallY: number;
  facing: 1 | -1;
  width: number;
  height: number;
  bottom: number; // height of painting bottom above floor, mm
  imageUrl: string;
  frameColor?: number; // hex; defaults to black
  frameThickness?: number; // mm; defaults to 40
};

// Wall-mounted projection screen, positioned by its plan centre and image bottom.
export type ProjectionScreen = {
  id: string;
  x: number;
  y: number; // wall face in plan coordinates, mm
  width: number;
  height: number;
  bottom: number;
  viewingDistance: number; // estimated seated eye-to-screen distance, mm; planning note only
};

// Small triangular LED profile at the ceiling/wall junction, along a straight plan wall.
export type CeilingLedCove = {
  id: string;
  wallX: number;
  startY: number;
  endY: number;
  size: number; // equal legs form the 45-degree profile, mm
};

export type Plan = {
  id: string;
  name: string;
  floorHeight: number;
  rooms: Room[];
  walls: Wall[];
  openings: Opening[];
  fixtures: Fixture[];
  furniture: Furniture[];
};
