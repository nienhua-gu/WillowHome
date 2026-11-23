import { useEffect, useMemo, useRef, useState } from 'react';
import type { Fixture, Furniture, Opening, Plan, Pt, Wall } from './types';
import { defaultFurniture, FURNITURE_VERSION, localParts, migrateBedroomFurniture, migrateCabinetToBedroom, migrateCouchPosition, migrateDiningPosition, migrateIslandLayout, migrateIslandPosition, migrateIslandStools, migrateKitchenLayout, migrateKitchenShelves, migrateNightstandHeight } from './furniture';
import { building, ceilingLedCoves, defaultPlan, pendantRails, projectionScreens, trackLights, underlay } from './plan';
import SiteMap from './SiteMap';
import { sanitaryFootprints } from './sanitary';
import Walk3D, { type Daylight, type DoorMode, type FlyCamera, type Player, type ViewMode } from './Walk3D';

const STORAGE_KEY = 'home-plan-v3';

const TILE_PRESETS = [
  { name: 'Sage microcement — 856×428 mm',       src: '/floor-tile.webp',       w: 856, h: 428 },
  { name: 'Noveno click SRC beige — 910×450 mm', src: '/floor-tile-beige.png',  w: 910, h: 450 },
] as const;
const WALK_STORAGE_KEY = 'home-plan-walk-v1';

type WalkPreferences = {
  show3d: boolean;
  eyeHeight: number;
  floorHeight: number;
  player: Player;
  highQuality: boolean;
  lightsOn: boolean;
  exposure: number;
  fov: number;
  aoSamples: number;
  daylight: Daylight;
  mode: ViewMode;
  fly: FlyCamera;
  siteOverlay: number;
  doorModes: Record<string, DoorMode>;
  showFurniture: boolean;
};

const defaultWalkPreferences = (): WalkPreferences => {
  const now = new Date();
  return {
    show3d: true,
    eyeHeight: 1600,
    floorHeight: defaultPlan.floorHeight,
    player: { x: 3000, y: 11420, yaw: -Math.PI / 2, pitch: -0.45 },
    highQuality: true,
    lightsOn: false,
    exposure: 0.9,
    fov: 85,
    aoSamples: 16,
    daylight: { date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, hour: 14 },
    mode: 'room',
    fly: { x: -45000, y: 26800, z: 25000, yaw: -1.19, pitch: -0.18 },
    siteOverlay: 0.85,
    doorModes: Object.fromEntries(defaultPlan.openings.filter(o => o.kind !== 'window').map(o => [o.id, o.id === 'd-woon' ? 'open' : 'closed'])) as Record<string, DoorMode>,
    showFurniture: true,
  };
};

const loadWalkPreferences = (): WalkPreferences => {
  const defaults = defaultWalkPreferences();
  try {
    const saved = JSON.parse(localStorage.getItem(WALK_STORAGE_KEY) ?? 'null') as Record<string, unknown> | null;
    if (!saved || typeof saved !== 'object') return defaults;
    const number = (value: unknown, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
    const bool = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const player = saved.player && typeof saved.player === 'object' ? saved.player as Record<string, unknown> : {};
    const fly = saved.fly && typeof saved.fly === 'object' ? saved.fly as Record<string, unknown> : {};
    const daylight = saved.daylight && typeof saved.daylight === 'object' ? saved.daylight as Record<string, unknown> : {};
    const storedDoors = saved.doorModes && typeof saved.doorModes === 'object' ? saved.doorModes as Record<string, unknown> : {};
    const doorModes = { ...defaults.doorModes };
    for (const id of Object.keys(doorModes)) {
      const mode = storedDoors[id];
      if (mode === 'open' || mode === 'closed' || mode === 'hidden') doorModes[id] = mode;
    }
    const samples = clamp(number(saved.aoSamples, defaults.aoSamples), 8, 32);
    return {
      show3d: bool(saved.show3d, defaults.show3d),
      eyeHeight: number(saved.eyeHeight, defaults.eyeHeight),
      floorHeight: number(saved.floorHeight, defaults.floorHeight),
      player: {
        x: number(player.x, defaults.player.x),
        y: number(player.y, defaults.player.y),
        yaw: number(player.yaw, defaults.player.yaw),
        pitch: clamp(number(player.pitch, defaults.player.pitch!), -1.4, 1.4),
      },
      highQuality: bool(saved.highQuality, defaults.highQuality),
      lightsOn: bool(saved.lightsOn, defaults.lightsOn),
      exposure: clamp(number(saved.exposure, defaults.exposure), 0.4, 1.6),
      fov: clamp(number(saved.fov, defaults.fov), 50, 120),
      aoSamples: Math.round(samples / 4) * 4,
      daylight: {
        date: typeof daylight.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(daylight.date) ? daylight.date : defaults.daylight.date,
        hour: clamp(number(daylight.hour, defaults.daylight.hour), 0, 23.75),
      },
      mode: saved.mode === 'neighbourhood' ? 'neighbourhood' : 'room',
      fly: {
        x: number(fly.x, defaults.fly.x),
        y: number(fly.y, defaults.fly.y),
        z: Math.max(300, number(fly.z, defaults.fly.z)),
        yaw: number(fly.yaw, defaults.fly.yaw),
        pitch: clamp(number(fly.pitch, defaults.fly.pitch), -1.5, 1.5),
      },
      siteOverlay: clamp(number(saved.siteOverlay, defaults.siteOverlay), 0, 1),
      doorModes,
      showFurniture: bool(saved.showFurniture, defaults.showFurniture),
    };
  } catch {
    return defaults;
  }
};

// Older saves have the kitchen side as one 300 cm counter; split it into tall unit + worktop.
const migrateFurniture = (list?: Furniture[], version = 0): Furniture[] => {
  if (!list) return structuredClone(defaultFurniture);
  list = list.filter(f => f.id !== 'unlabeled');
  list = migrateDiningPosition(list, version);
  // Saves from before the dining chairs: take over the new couch / table layout and add the chairs.
  if (!list.some(f => f.kind === 'chair')) {
    const fresh = (id: string) => structuredClone(defaultFurniture.find(f => f.id === id)!);
    list = [...list.map(f => (f.id === 'couch' || f.id === 'dining' ? fresh(f.id) : f)), ...structuredClone(defaultFurniture.filter(f => f.kind === 'chair'))];
  }
  // The couch follows the supplier's drawing: 720 mm overall height.
  list = list.map(f => (f.id === 'couch' && f.height === 800 ? { ...f, height: 720 } : f));
  // Plain chairs became oak Wishbone chairs with their real size.
  list = list.map(f => (f.kind === 'chair' && f.width === 450 && f.depth === 500 ? { ...f, width: 550, depth: 510, height: 760, color: '#d8b98a' } : f));
  // The dining table changed from dark walnut to light oak.
  list = list.map(f => (f.id === 'dining' && f.color === '#8a6a4a' ? { ...f, color: '#d8b98a' } : f));
  list = migrateNightstandHeight(migrateCouchPosition(migrateBedroomFurniture(list, version), version), version);
  list = migrateIslandPosition(migrateIslandLayout(migrateKitchenLayout(list, version), version), version);
  return migrateKitchenShelves(migrateIslandStools(migrateCabinetToBedroom(list, version), version), version);
};

const loadPlan = (): Plan => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      return {
        ...structuredClone(defaultPlan),
        furniture: migrateFurniture(saved.furniture, saved.furnitureVersion),
      };
    }
  } catch { /* ignore corrupted storage */ }
  return structuredClone(defaultPlan);
};

// Living room layouts: named snapshots of where the sofa, dining table and chairs stand.
const LAYOUTS_KEY = 'home-plan-layouts';
type Placement = Pick<Furniture, 'x' | 'y' | 'rotation'>;
type Layout = { name: string; items: Record<string, Placement> };
const LAYOUT_KINDS: Furniture['kind'][] = ['sofa', 'table', 'chair'];
const snapshot = (list: Furniture[]): Layout['items'] =>
  Object.fromEntries(list.filter(f => LAYOUT_KINDS.includes(f.kind)).map(f => [f.id, { x: f.x, y: f.y, rotation: f.rotation }]));
const matches = (list: Furniture[], l: Layout) =>
  Object.entries(l.items).every(([id, p]) => { const f = list.find(x => x.id === id); return !f || (f.x === p.x && f.y === p.y && f.rotation === p.rotation); });
// The first time, the layout as it stands becomes "Preset 1".
const loadLayouts = (list: Furniture[]): Layout[] => {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUTS_KEY) ?? 'null');
    if (Array.isArray(saved) && saved.length) return saved;
  } catch { /* ignore corrupted storage */ }
  return [{ name: 'Preset 1', items: snapshot(list) }];
};

const area = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
const centroid = (p: Pt[]) => ({ x: p.reduce((s, a) => s + a.x, 0) / p.length, y: p.reduce((s, a) => s + a.y, 0) / p.length });
const pointInPoly = (pt: Pt, poly: Pt[]) => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};

// Distances from a point to the room's walls along the four axis directions.
function axisDistances(pt: Pt, poly: Pt[]) {
  const d = { left: Infinity, right: Infinity, up: Infinity, down: Infinity };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (a.x === b.x && pt.y >= Math.min(a.y, b.y) && pt.y <= Math.max(a.y, b.y)) {
      const dx = a.x - pt.x;
      if (dx <= 0) d.left = Math.min(d.left, -dx); else d.right = Math.min(d.right, dx);
    }
    if (a.y === b.y && pt.x >= Math.min(a.x, b.x) && pt.x <= Math.max(a.x, b.x)) {
      const dy = a.y - pt.y;
      if (dy <= 0) d.up = Math.min(d.up, -dy); else d.down = Math.min(d.down, dy);
    }
  }
  return d;
}

function WallShape({ w }: { w: Wall }) {
  const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, len = Math.hypot(dx, dy);
  const nx = (-dy / len) * (w.thickness / 2), ny = (dx / len) * (w.thickness / 2);
  const pts = [[w.a.x + nx, w.a.y + ny], [w.b.x + nx, w.b.y + ny], [w.b.x - nx, w.b.y - ny], [w.a.x - nx, w.a.y - ny]];
  return <polygon points={pts.map(p => p.join(',')).join(' ')} className={`wall wall-${w.kind}`} />;
}

function OpeningShape({ o, wall }: { o: Opening; wall: Wall }) {
  const dx = wall.b.x - wall.a.x, dy = wall.b.y - wall.a.y, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const s = { x: wall.a.x + ux * o.offset, y: wall.a.y + uy * o.offset };
  const e = { x: s.x + ux * o.width, y: s.y + uy * o.width };
  const t = wall.thickness / 2 + 2;
  const gap = <polygon className="opening-gap" points={[[s.x + nx * t, s.y + ny * t], [e.x + nx * t, e.y + ny * t], [e.x - nx * t, e.y - ny * t], [s.x - nx * t, s.y - ny * t]].map(p => p.join(',')).join(' ')} />;
  if (o.kind === 'window') {
    return <g>{gap}<line className="window" x1={s.x} y1={s.y} x2={e.x} y2={e.y} /></g>;
  }
  const side = o.side ?? 1;
  const leaf = o.leafWidth ?? o.width, inset = (o.width - leaf) / 2;
  const ls = { x: s.x + ux * inset, y: s.y + uy * inset }, le = { x: e.x - ux * inset, y: e.y - uy * inset };
  const hinge = o.swing === 'right' ? le : ls;
  const free = o.swing === 'right' ? ls : le;
  const leafEnd = { x: hinge.x + nx * side * leaf, y: hinge.y + ny * side * leaf };
  const sweep = (o.swing === 'right') === (side === 1) ? 0 : 1;
  return (
    <g>
      {gap}
      <line className="door" x1={hinge.x} y1={hinge.y} x2={leafEnd.x} y2={leafEnd.y} />
      <path className="door-arc" d={`M ${leafEnd.x} ${leafEnd.y} A ${leaf} ${leaf} 0 0 ${sweep} ${free.x} ${free.y}`} />
    </g>
  );
}

function FixtureIcon({ f }: { f: Fixture }) {
  const r = 110;
  const body = (() => {
    switch (f.kind) {
      case 'light': return <g><circle r={r} /><line x1={-r * 0.7} y1={-r * 0.7} x2={r * 0.7} y2={r * 0.7} /><line x1={r * 0.7} y1={-r * 0.7} x2={-r * 0.7} y2={r * 0.7} /></g>;
      case 'lightCap': return <g><circle r={r * 0.7} /><line x1={-r * 0.35} y1={0} x2={r * 0.35} y2={0} /></g>;
      case 'socket': return <g><path d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`} /><line x1={0} y1={-r} x2={0} y2={-r * 1.6} /><line x1={-r} y1={0} x2={r} y2={0} /></g>;
      case 'socketDouble': return <g><path d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`} /><line x1={-r * 0.4} y1={-r} x2={-r * 0.4} y2={-r * 1.6} /><line x1={r * 0.4} y1={-r} x2={r * 0.4} y2={-r * 1.6} /><line x1={-r} y1={0} x2={r} y2={0} /></g>;
      case 'switch': return <g><circle r={r * 0.5} /><line x1={0} y1={0} x2={r * 1.4} y2={-r * 1.4} /></g>;
      case 'smokeDetector': return <g><rect x={-r} y={-r} width={2 * r} height={2 * r} /><text y={r * 0.5} fontSize={r * 1.3} textAnchor="middle">R</text></g>;
      default: return <g><rect x={-r} y={-r * 0.7} width={2 * r} height={r * 1.4} /><line x1={-r} y1={r * 0.7} x2={r} y2={-r * 0.7} /></g>;
    }
  })();
  return (
    <g className={`fixture fixture-${f.kind}`} transform={`translate(${f.x} ${f.y}) rotate(${f.rotation})`}>
      <circle r={r * 2} className="hit" />
      {body}
      {f.label && <text className="flabel" transform={`rotate(${-f.rotation})`} x={r * 1.4} y={-r * 1.2} fontSize={150}>{f.label}</text>}
    </g>
  );
}

export default function App() {
  const [walkPreferences] = useState(loadWalkPreferences);
  const [plan, setPlan] = useState<Plan>(() => ({ ...loadPlan(), floorHeight: walkPreferences.floorHeight }));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [snap, setSnap] = useState(10);
  const [view, setView] = useState({ x: -4200, y: -1000, w: 11600, h: 15000 });
  const [underlayOpacity, setUnderlayOpacity] = useState(() => Number(new URLSearchParams(location.search).get('overlay') ?? 0));
  const [show3d, setShow3d] = useState(walkPreferences.show3d);
  const [eyeHeight, setEyeHeight] = useState(walkPreferences.eyeHeight);
  const [player, setPlayer] = useState<Player>(walkPreferences.player);
  const [teleportSeq, setTeleportSeq] = useState(0);
  const [highQuality, setHighQuality] = useState(walkPreferences.highQuality);
  const [lightsOn, setLightsOn] = useState(walkPreferences.lightsOn);
  const [exposure, setExposure] = useState(walkPreferences.exposure);
  const [fov, setFov] = useState(walkPreferences.fov);
  const [aoSamples, setAoSamples] = useState(walkPreferences.aoSamples);
  const [daylight, setDaylight] = useState<Daylight>(walkPreferences.daylight);
  const clock = `${String(Math.floor(daylight.hour)).padStart(2, '0')}:${String(Math.round((daylight.hour % 1) * 60)).padStart(2, '0')}`;
  const [mode, setMode] = useState<ViewMode>(walkPreferences.mode);
  const [fly, setFly] = useState<FlyCamera>(walkPreferences.fly);
  const [flyTo, setFlyTo] = useState<{ x: number; y: number; seq: number }>();
  const [siteOverlay, setSiteOverlay] = useState(walkPreferences.siteOverlay);
  const [doorModes, setDoorModes] = useState<Record<string, DoorMode>>(walkPreferences.doorModes);
  const setAllDoors = (mode: DoorMode) => setDoorModes(Object.fromEntries(plan.openings.filter(o => o.kind !== 'window').map(o => [o.id, mode])));
  const toggleDoor = (id: string) => setDoorModes(m => ({ ...m, [id]: (m[id] ?? 'open') === 'closed' ? 'open' : 'closed' }));
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ furn?: string; dx?: number; dy?: number; pan?: { sx: number; sy: number; vx: number; vy: number } } | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [measurePts, setMeasurePts] = useState<{ a: Pt; b?: Pt } | null>(null);
  const [measureCursor, setMeasureCursor] = useState<Pt | null>(null);

  useEffect(() => { localStorage.setItem(STORAGE_KEY, JSON.stringify({ furnitureVersion: FURNITURE_VERSION, furniture: plan.furniture })); }, [plan.furniture]);
  const [layouts, setLayouts] = useState<Layout[]>(() => loadLayouts(plan.furniture));
  useEffect(() => { localStorage.setItem(LAYOUTS_KEY, JSON.stringify(layouts)); }, [layouts]);
  const activeLayout = layouts.findIndex(l => matches(plan.furniture, l));
  const applyLayout = (l: Layout) =>
    setPlan(p => ({ ...p, furniture: p.furniture.map(f => (l.items[f.id] ? { ...f, ...l.items[f.id] } : f)) }));
  const saveLayout = () => {
    const name = prompt('Name for this layout', `Preset ${layouts.length + 1}`);
    if (name) setLayouts(ls => [...ls, { name, items: snapshot(plan.furniture) }]);
  };

  const selectedFurn = plan.furniture.find(f => f.id === selectedId) ?? null;
  const [showFurniture, setShowFurniture] = useState(walkPreferences.showFurniture);
  const [tileIdx, setTileIdx] = useState(1);
  const wallById = useMemo(() => Object.fromEntries(plan.walls.map(w => [w.id, w])), [plan.walls]);
  const walkPreferencesRef = useRef<WalkPreferences>(walkPreferences);
  const savedWalkPreferencesRef = useRef('');
  walkPreferencesRef.current = {
    show3d, eyeHeight, floorHeight: plan.floorHeight, player, highQuality, lightsOn, exposure, fov, aoSamples,
    daylight, mode, fly, siteOverlay, doorModes, showFurniture,
  };

  useEffect(() => {
    const save = () => {
      const serialized = JSON.stringify(walkPreferencesRef.current);
      if (serialized === savedWalkPreferencesRef.current) return;
      try {
        localStorage.setItem(WALK_STORAGE_KEY, serialized);
        savedWalkPreferencesRef.current = serialized;
      } catch { /* ignore unavailable or full storage */ }
    };
    const timer = window.setInterval(save, 250);
    window.addEventListener('pagehide', save);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', save);
    };
  }, []);

  const toPlan = (cx: number, cy: number): Pt => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const updateFurniture = (id: string, patch: Partial<Furniture>) =>
    setPlan(p => ({ ...p, furniture: p.furniture.map(f => (f.id === id ? { ...f, ...patch } : f)) }));
  const round = (v: number) => (snap > 0 ? Math.round(v / snap) * snap : Math.round(v));

  const onPointerDown = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (measuring) {
      const p = toPlan(e.clientX, e.clientY);
      if (!measurePts || measurePts.b) {
        setMeasurePts({ a: p });
        setMeasureCursor(null);
      } else {
        setMeasurePts({ a: measurePts.a, b: p });
        setMeasureCursor(null);
      }
      return;
    }
    const furn = (e.target as Element).closest('[data-furn]');
    if (furn) {
      const id = furn.getAttribute('data-furn')!;
      const f = plan.furniture.find(x => x.id === id)!;
      const p = toPlan(e.clientX, e.clientY);
      setSelectedId(id);
      drag.current = { furn: id, dx: f.x - p.x, dy: f.y - p.y };
    } else {
      drag.current = { pan: { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y } };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (measuring && measurePts && !measurePts.b) {
      setMeasureCursor(toPlan(e.clientX, e.clientY));
      return;
    }
    const d = drag.current;
    if (!d) return;
    if (d.furn) {
      const p = toPlan(e.clientX, e.clientY);
      updateFurniture(d.furn, { x: round(p.x + d.dx!), y: round(p.y + d.dy!) });
    } else if (d.pan) {
      const rect = svgRef.current!.getBoundingClientRect();
      const scale = Math.max(view.w / rect.width, view.h / rect.height);
      setView(v => ({ ...v, x: d.pan!.vx - (e.clientX - d.pan!.sx) * scale, y: d.pan!.vy - (e.clientY - d.pan!.sy) * scale }));
    }
  };
  const onPointerUp = () => { drag.current = null; };
  const onWheel = (e: React.WheelEvent) => {
    const p = toPlan(e.clientX, e.clientY);
    const k = e.deltaY > 0 ? 1.1 : 1 / 1.1;
    setView(v => ({ x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k, w: v.w * k, h: v.h * k }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const sel = selectedFurn;
      if (!sel || (e.target as HTMLElement).tagName === 'INPUT' || (e.target as HTMLElement).tagName === 'CANVAS') return;
      const update = (patch: { x?: number; y?: number; rotation?: number }) => updateFurniture(sel.id, patch);
      const step = e.shiftKey ? 100 : 10;
      const moves: Record<string, Pt> = { ArrowLeft: { x: -step, y: 0 }, ArrowRight: { x: step, y: 0 }, ArrowUp: { x: 0, y: -step }, ArrowDown: { x: 0, y: step } };
      if (moves[e.key]) { e.preventDefault(); update({ x: sel.x + moves[e.key].x, y: sel.y + moves[e.key].y }); }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        setPlan(p => ({ ...p, furniture: p.furniture.filter(f => f.id !== sel.id) }));
        setSelectedId(null);
      }
      if (e.key === 'r') update({ rotation: (sel.rotation + 90) % 360 });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedFurn]);

  const addFurniture = (kind: Furniture['kind']) => {
    const id = `${kind}-${Date.now().toString(36)}`;
    const base = { table: [1600, 900, 750], sofa: [2200, 1500, 720], counter: [600, 1200, 900], island: [1000, 2000, 930], cabinet: [1200, 450, 550], box: [600, 600, 600], tall: [600, 600, 2590], chair: [550, 510, 760], stool: [430, 430, 900], bed: [1900, 1900, 1000], nightstand: [400, 350, 200], wardrobe: [2000, 600, 2360], shelf: [250, 2000, 40] }[kind];
    setPlan(p => ({ ...p, furniture: [...p.furniture, { id, name: kind, kind, x: 3000, y: 10500, width: base[0], depth: base[1], height: base[2], rotation: 0, color: '#9a9a9a', ...(kind === 'nightstand' ? { elevation: 600 } : {}), ...(kind === 'sofa' ? { seatDepth: 900, chaiseWidth: 800, chaiseSide: 'left' as const } : {}) }] }));
    setSelectedId(id);
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify({ furnitureVersion: FURNITURE_VERSION, furniture: plan.furniture }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${plan.id}.json`; a.click();
  };
  const importJson = (file: File) => file.text().then(t => {
    const saved = JSON.parse(t);
    if (Array.isArray(saved.furniture)) {
      setPlan(p => ({ ...p, furniture: migrateFurniture(saved.furniture, saved.furnitureVersion) }));
      setSelectedId(null);
    }
  });

  const furnRoom = selectedFurn ? plan.rooms.find(r => pointInPoly(selectedFurn, r.polygon)) : undefined;
  const furnGap = selectedFurn && furnRoom ? (() => {
    const d = axisDistances(selectedFurn, furnRoom.polygon);
    const turned = selectedFurn.rotation % 180 !== 0;
    const hw = (turned ? selectedFurn.depth : selectedFurn.width) / 2, hd = (turned ? selectedFurn.width : selectedFurn.depth) / 2;
    return { left: d.left - hw, right: d.right - hw, up: d.up - hd, down: d.down - hd };
  })() : null;

  return (
    <div className="app">
      <aside>
        <h1>{plan.name}</h1>
        <div className="mode-switch">
          {(['room', 'neighbourhood'] as const).map(m => (
            <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>{m === 'room' ? 'Room' : 'Neighbourhood'}</button>
          ))}
        </div>
        {mode === 'neighbourhood' ? (
          <>
            <p className="muted">Campus from the situatietekening (1:500). Your unit is on storey {building.unitFloor} of Willow III. Willow III's storey count is a placeholder. Double-click the map to move the camera there.</p>
            <label>Site drawing overlay <input type="range" min={0} max={1} step={0.05} value={siteOverlay} onChange={e => setSiteOverlay(+e.target.value)} /></label>
            <label>High-quality lighting <input type="checkbox" checked={highQuality} onChange={e => setHighQuality(e.target.checked)} /></label>
            <label>Exposure {exposure.toFixed(2)} <input type="range" min={0.4} max={1.6} step={0.05} value={exposure} onChange={e => setExposure(+e.target.value)} /></label>
            <label>Field of view {fov}° <input type="range" min={50} max={120} step={5} value={fov} onChange={e => setFov(+e.target.value)} /></label>
            <label>Shading samples {aoSamples} <input type="range" min={8} max={32} step={4} value={aoSamples} onChange={e => setAoSamples(+e.target.value)} /></label>
            <label>Date <input type="date" value={daylight.date} onChange={e => e.target.value && setDaylight(d => ({ ...d, date: e.target.value }))} /></label>
            <label>Time {clock} <input type="range" min={0} max={23.75} step={0.25} value={daylight.hour} onChange={e => setDaylight(d => ({ ...d, hour: +e.target.value }))} /></label>
          </>
        ) : (
          <>
          <p className="muted">Units: mm. Drag to pan, scroll to zoom, drag furniture to move. Arrow keys nudge 10 mm (Shift = 100 mm), R rotates, Delete removes furniture. Electrical fixtures are fixed.</p>
          <div className="row tight">
            <button className={measuring ? 'active' : ''} onClick={() => { setMeasuring(m => !m); setMeasurePts(null); setMeasureCursor(null); }}>
              {measuring ? 'Measuring (click to cancel)' : 'Measure'}
            </button>
            {measurePts?.b && <button onClick={() => { setMeasurePts(null); setMeasureCursor(null); }}>Clear</button>}
          </div>
          <label>Snap <select value={snap} onChange={e => setSnap(+e.target.value)}>{[0, 5, 10, 50, 100].map(s => <option key={s} value={s}>{s || 'off'}</option>)}</select></label>
          <label>Original drawing overlay <input type="range" min={0} max={1} step={0.05} value={underlayOpacity} onChange={e => setUnderlayOpacity(+e.target.value)} /></label>
          <h2>3D walk-in</h2>
          <label>Show 3D view <input type="checkbox" checked={show3d} onChange={e => setShow3d(e.target.checked)} /></label>
          <label>Camera height (mm) <input type="number" value={eyeHeight} onChange={e => setEyeHeight(+e.target.value)} /></label>
          <label>Ceiling height (mm, provisional) <input type="number" value={plan.floorHeight} onChange={e => setPlan(p => ({ ...p, floorHeight: +e.target.value }))} /></label>
          <label>High-quality lighting <input type="checkbox" checked={highQuality} onChange={e => setHighQuality(e.target.checked)} /></label>
          <label>Exposure {exposure.toFixed(2)} <input type="range" min={0.4} max={1.6} step={0.05} value={exposure} onChange={e => setExposure(+e.target.value)} /></label>
            <label>Field of view {fov}° <input type="range" min={50} max={120} step={5} value={fov} onChange={e => setFov(+e.target.value)} /></label>
            <label>Shading samples {aoSamples} <input type="range" min={8} max={32} step={4} value={aoSamples} onChange={e => setAoSamples(+e.target.value)} /></label>
            <label>Date <input type="date" value={daylight.date} onChange={e => e.target.value && setDaylight(d => ({ ...d, date: e.target.value }))} /></label>
            <label>Time {clock} <input type="range" min={0} max={23.75} step={0.25} value={daylight.hour} onChange={e => setDaylight(d => ({ ...d, hour: +e.target.value }))} /></label>
          <label>Ceiling lights on <input type="checkbox" checked={lightsOn} onChange={e => setLightsOn(e.target.checked)} /></label>
          <div className="row tight">Doors: <button onClick={() => setAllDoors('open')}>Open all</button><button onClick={() => setAllDoors('closed')}>Close all</button><button onClick={() => setAllDoors('hidden')}>Hide all</button></div>
          <label>Show furniture <input type="checkbox" checked={showFurniture} onChange={e => setShowFurniture(e.target.checked)} /></label>
          <label>Floor tile <select value={tileIdx} onChange={e => setTileIdx(+e.target.value)}>
            {TILE_PRESETS.map((p, i) => <option key={i} value={i}>{p.name}</option>)}
          </select></label>
          {selectedFurn && (
            <div className="panel">
              <h2>{selectedFurn.name}</h2>
              <label>Name <input value={selectedFurn.name} onChange={e => updateFurniture(selectedFurn.id, { name: e.target.value })} /></label>
              {(['x', 'y', 'width', 'depth', 'height', 'rotation'] as const).map(key => (
                <label key={key}>{key} (mm{key === 'rotation' ? '/°' : ''}) <input type="number" value={selectedFurn[key]} onChange={e => updateFurniture(selectedFurn.id, { [key]: +e.target.value })} /></label>
              ))}
              <label>Underside above floor (mm) <input type="number" min={0} value={selectedFurn.elevation ?? 0} onChange={e => updateFurniture(selectedFurn.id, { elevation: Math.max(0, +e.target.value) })} /></label>
              {selectedFurn.kind === 'sofa' && (
                <>
                  <label>seat depth <input type="number" value={selectedFurn.seatDepth ?? 0} onChange={e => updateFurniture(selectedFurn.id, { seatDepth: +e.target.value })} /></label>
                  <label>chaise width <input type="number" value={selectedFurn.chaiseWidth ?? 0} onChange={e => updateFurniture(selectedFurn.id, { chaiseWidth: +e.target.value })} /></label>
                  <label>chaise side <select value={selectedFurn.chaiseSide ?? 'left'} onChange={e => updateFurniture(selectedFurn.id, { chaiseSide: e.target.value as 'left' | 'right' })}><option>left</option><option>right</option></select></label>
                </>
              )}
              <label>Colour <input type="color" value={selectedFurn.color} onChange={e => updateFurniture(selectedFurn.id, { color: e.target.value })} /></label>
              {furnGap && <p className="muted">Clearance to walls: left {fmt(furnGap.left)}, right {fmt(furnGap.right)}, top {fmt(furnGap.up)}, bottom {fmt(furnGap.down)}</p>}
            </div>
          )}
          <h2>Furniture</h2>
          <label>Living room layout{' '}
            <select value={activeLayout} onChange={e => +e.target.value >= 0 && applyLayout(layouts[+e.target.value])}>
              {activeLayout < 0 && <option value={-1}>(modified)</option>}
              {layouts.map((l, i) => <option key={i} value={i}>{l.name}</option>)}
            </select>
          </label>
          <div className="row tight"><button onClick={saveLayout}>Save as new layout</button></div>
          <ul className="rooms furn-list">{plan.furniture.map(f => <li key={f.id} className={f.id === selectedId ? 'active' : ''} onClick={() => setSelectedId(f.id)}>{f.name} ({f.width}×{f.depth})</li>)}</ul>
          <div className="kinds">{(['table', 'chair', 'stool', 'sofa', 'counter', 'island', 'tall', 'cabinet', 'box', 'bed', 'nightstand', 'wardrobe'] as const).map(k => <button key={k} onClick={() => addFurniture(k)}>+ {k}</button>)}</div>
          <h2>Rooms</h2>
          <ul className="rooms">{plan.rooms.map(r => <li key={r.id}>{r.name}: {(area(r.polygon) / 1e6).toFixed(2)} m²</li>)}</ul>
          <div className="row">
            <button onClick={exportJson}>Export JSON</button>
            <label className="file">Import<input type="file" accept="application/json" onChange={e => e.target.files?.[0] && importJson(e.target.files[0])} /></label>
            <button onClick={() => { if (confirm('Reset to the original drawing?')) { setPlan(structuredClone(defaultPlan)); setSelectedId(null); } }}>Reset</button>
          </div>
          </>
        )}
      </aside>
      {mode === 'neighbourhood' && <SiteMap plan={plan} overlay={siteOverlay} fly={fly} onTeleport={p => {
        setFly(current => ({ ...current, x: p.x, y: p.y }));
        setFlyTo(t => ({ x: p.x, y: p.y, seq: (t?.seq ?? 0) + 1 }));
      }} />}
      {mode === 'room' && (
      <svg ref={svgRef} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onWheel={onWheel} onDoubleClick={e => { const p = toPlan(e.clientX, e.clientY); setPlayer(pl => ({ ...pl, x: p.x, y: p.y })); setTeleportSeq(s => s + 1); }}>
        <defs>
          <pattern id="grid" width={1000} height={1000} patternUnits="userSpaceOnUse"><path d="M 1000 0 L 0 0 0 1000" className="grid" /></pattern>
        </defs>
        <rect x={-20000} y={-20000} width={50000} height={50000} fill="url(#grid)" />
        {plan.rooms.map(r => {
          const c = centroid(r.polygon);
          return (
            <g key={r.id}>
              <polygon className={`room ${r.id === 'buiten' ? 'outdoor' : ''}`} points={r.polygon.map(p => `${p.x},${p.y}`).join(' ')} />
              <text className="rlabel" x={c.x} y={c.y} textAnchor="middle" fontSize={180}>{r.name}</text>
              <text className="rdim" x={c.x} y={c.y + 220} textAnchor="middle" fontSize={130}>{(area(r.polygon) / 1e6).toFixed(1)} m²</text>
            </g>
          );
        })}
        {plan.walls.map(w => <WallShape key={w.id} w={w} />)}
        {plan.openings.map(o => wallById[o.wallId] && <OpeningShape key={o.id} o={o} wall={wallById[o.wallId]} />)}
        <g style={{ pointerEvents: 'none' }} fill="#f7f7f3" stroke="#777c7b" strokeWidth={10}>
          {sanitaryFootprints.map(f => (
            <g key={f.id} data-sanitary={f.id}>
              <title>{f.id}: {f.width} × {f.depth} mm</title>
              <rect x={f.x - f.width / 2} y={f.y - f.depth / 2} width={f.width} height={f.depth} rx={f.kind === 'wc' ? 120 : f.kind === 'basin' ? 35 : 0} fill={f.kind === 'glass' ? '#abd3dc' : undefined} />
              {f.kind === 'basin' && <rect x={f.x - f.width * 0.33} y={f.y - f.depth * 0.33} width={f.width * 0.66} height={f.depth * 0.66} rx={35} />}
              {f.kind === 'wc' && <ellipse cx={f.x - 20} cy={f.y} rx={f.width * 0.3} ry={f.depth * 0.32} />}
            </g>
          ))}
        </g>
        {underlayOpacity > 0 && <image href={underlay.href} x={underlay.x} y={underlay.y} width={underlay.width} height={underlay.height} opacity={underlayOpacity} preserveAspectRatio="none" style={{ pointerEvents: 'none', mixBlendMode: 'multiply' }} />}
        {showFurniture && plan.furniture.map(f => (
          <g key={f.id} data-furn={f.id} className={`furn ${f.id === selectedId ? 'selected' : ''}`} transform={`translate(${f.x} ${f.y}) rotate(${f.rotation})`}>
            {localParts(f).map((r, i) => <rect key={i} x={r.x0} y={r.y0} width={r.x1 - r.x0} height={r.y1 - r.y0} style={{ fill: f.color }} />)}
            {(f.kind === 'chair' || f.kind === 'stool') && <line className="furn-back" x1={-f.width / 2} y1={-f.depth / 2 + 40} x2={f.width / 2} y2={-f.depth / 2 + 40} />}
            {f.kind === 'sofa' && <line className="furn-back" x1={-f.width / 2} y1={-f.depth / 2 + 90} x2={f.width / 2} y2={-f.depth / 2 + 90} />}
            {f.kind === 'bed' && <>
              <line className="furn-back" x1={-f.width / 2} y1={-f.depth / 2 + 70} x2={f.width / 2} y2={-f.depth / 2 + 70} />
              {[-0.22, 0.22].map(x => <rect key={x} x={f.width * x - f.width * 0.19} y={-f.depth / 2 + 120} width={f.width * 0.38} height={f.depth * 0.18} style={{ fill: '#eeeae1' }} />)}
            </>}
            {f.kind === 'wardrobe' && Array.from({ length: Math.max(1, Math.round(f.width / 500)) - 1 }, (_, i) =>
              <line key={i} className="furn-back" x1={-f.width / 2 + (i + 1) * f.width / Math.max(1, Math.round(f.width / 500))} y1={-f.depth / 2} x2={-f.width / 2 + (i + 1) * f.width / Math.max(1, Math.round(f.width / 500))} y2={f.depth / 2} />
            )}
            <text transform={`rotate(${-f.rotation})`} textAnchor="middle" fontSize={f.kind === 'nightstand' ? 65 : 140} y={-20}>{f.name}</text>
            <text transform={`rotate(${-f.rotation})`} textAnchor="middle" fontSize={f.kind === 'nightstand' ? 65 : 110} y={f.kind === 'nightstand' ? 65 : 130}>{f.width / 10}×{f.depth / 10} cm</text>
          </g>
        ))}
        {plan.fixtures.map(f => <g key={f.id} style={{ pointerEvents: 'none' }}><FixtureIcon f={f} /></g>)}
        {trackLights.map(t => (
          <g key={t.id} className="track-light">
            <line x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} />
            {t.headPositions.map(({ x, y }, i) =>
              <g key={i}><circle cx={x} cy={y} r={70} /><line x1={x} y1={y} x2={x + t.wallNormal.x * 220} y2={y + t.wallNormal.y * 220} /></g>
            )}
          </g>
        ))}
        {pendantRails.map(r => (
          <g key={r.id} className="pendant-rail">
            <line x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y} />
            {[r.a, r.b].map((end, i) => <circle key={i} cx={end.x} cy={end.y} r={r.globeDiameter / 2} />)}
          </g>
        ))}
        {projectionScreens.map(s => (
          <g key={s.id} className="projection-screen">
            <line x1={s.x - s.width / 2} y1={s.y + 15} x2={s.x + s.width / 2} y2={s.y + 15} />
            <line x1={s.x - s.width / 2} y1={s.y + 45} x2={s.x + s.width / 2} y2={s.y + 45} />
          </g>
        ))}
        {ceilingLedCoves.map(c => (
          <g key={c.id} className="ceiling-led-cove">
            <line x1={c.wallX + c.size} y1={c.startY} x2={c.wallX + c.size} y2={c.endY} />
          </g>
        ))}
        {show3d && (
          <g className="player" transform={`translate(${player.x} ${player.y})`}>
            <path d={`M 0 0 L ${-Math.sin(player.yaw) * 900 - Math.cos(player.yaw) * 450} ${-Math.cos(player.yaw) * 900 + Math.sin(player.yaw) * 450} L ${-Math.sin(player.yaw) * 900 + Math.cos(player.yaw) * 450} ${-Math.cos(player.yaw) * 900 - Math.sin(player.yaw) * 450} Z`} className="fov" />
            <circle r={200} />
          </g>
        )}
        {measuring && measurePts && (() => {
          const b = measurePts.b ?? measureCursor;
          const dist = b ? Math.round(Math.hypot(b.x - measurePts.a.x, b.y - measurePts.a.y)) : null;
          const mx = b ? (measurePts.a.x + b.x) / 2 : null;
          const my = b ? (measurePts.a.y + b.y) / 2 : null;
          return (
            <g className="measure-overlay" style={{ pointerEvents: 'none' }}>
              {b && <line className="measure-line" x1={measurePts.a.x} y1={measurePts.a.y} x2={b.x} y2={b.y} />}
              <circle className="measure-dot" cx={measurePts.a.x} cy={measurePts.a.y} r={80} />
              {measurePts.b && <circle className="measure-dot" cx={measurePts.b.x} cy={measurePts.b.y} r={80} />}
              {dist !== null && mx !== null && my !== null && (
                <text className="measure-label" x={mx} y={my - 120} textAnchor="middle" fontSize={200}>{dist} mm</text>
              )}
            </g>
          );
        })()}
      </svg>
      )}
      {(show3d || mode === 'neighbourhood') && <Walk3D plan={plan} eyeHeight={eyeHeight} player={player} onMove={setPlayer} flyCamera={fly} teleportSeq={teleportSeq} showFurniture={showFurniture} highQuality={highQuality} lightsOn={lightsOn} exposure={exposure} fov={fov} aoSamples={aoSamples} daylight={daylight} mode={mode} onFly={setFly} flyTo={flyTo} doorModes={doorModes} onToggleDoor={toggleDoor} tileUrl={TILE_PRESETS[tileIdx].src} tileW={TILE_PRESETS[tileIdx].w} tileH={TILE_PRESETS[tileIdx].h} />}
    </div>
  );
}

const fmt = (v: number) => (Number.isFinite(v) ? `${Math.round(v)} mm` : '–');

