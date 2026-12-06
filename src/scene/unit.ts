import * as THREE from 'three';
import { ceilingLedCoves, pendantRails, pendants, projectionScreens, trackLights, wallArts, wallScrolls, windowStyle } from '../plan';
import type { Fixture, FixtureKind, Plan, Wall } from '../types';
import { M, RADIUS, type Seg, inside, unitElevation, wallFrame } from './core';
import { buildCo2ControllerModel, buildNetworkOutletModel, buildSocketModel, buildSwitchModel, buildThermostatModel } from './electrical';
import { brickify, homeBrickMaterial, plasterMaterial } from './materials';
import { buildCeilingLedCove, buildCounterLedStrip } from './ceilingLedCove';
import { buildPendant } from './pendant';
import { buildPendantRail } from './pendantRail';
import { buildProjectionScreen } from './projectionScreen';
import { buildWallArt } from './wallArt';
import { buildWallScroll } from './wallScroll';
import { buildCeilingSpotFixture, buildMultiSpot, buildTrackLight } from './trackLights';
import { buildVentModel } from './ventilation';
import { buildSanitary, sanitarySegments } from './sanitary';

// Splits every wall into solid boxes around its openings.
function wallSegments(plan: Plan): Seg[] {
  const H = plan.floorHeight;
  const out: Seg[] = [];
  for (const w of plan.walls) {
    const { len } = wallFrame(w);
    const ops = plan.openings.filter(o => o.wallId === w.id).sort((a, b) => a.offset - b.offset);
    let cursor = 0;
    for (const o of ops) {
      if (o.offset > cursor) out.push({ wall: w, from: cursor, to: o.offset, bottom: 0, top: H });
      const end = o.offset + o.width;
      const sill = o.kind === 'window' ? o.sill ?? 0 : 0;
      if (sill > 0) out.push({ wall: w, from: o.offset, to: end, bottom: 0, top: sill });
      if (o.height < H) out.push({ wall: w, from: o.offset, to: end, bottom: o.height, top: H });
      cursor = Math.max(cursor, end);
    }
    if (cursor < len) out.push({ wall: w, from: cursor, to: len, bottom: 0, top: H });
  }
  return out;
}

const WALL_MOUNTED_KINDS = new Set<FixtureKind>(['socket', 'socketDouble', 'switch', 'thermostat', 'co2', 'data', 'cap', 'conduit']);
const WALL_FIXTURE_DEPTH = 20; // mm; the back of each plate sits flush with the wall face.

function mountOnNearestWall(f: Fixture, segments: Seg[]) {
  const angle = (f.rotation * Math.PI) / 180;
  const expectedNormal = { x: -Math.sin(angle), y: Math.cos(angle) };
  const candidates = segments
    .filter(s => f.height >= s.bottom - 1 && f.height <= s.top + 1)
    .map(s => {
      const { ux, uy } = wallFrame(s.wall);
      const rx = f.x - s.wall.a.x, ry = f.y - s.wall.a.y;
      const along = Math.min(Math.max(rx * ux + ry * uy, s.from), s.to);
      const x = s.wall.a.x + ux * along, y = s.wall.a.y + uy * along;
      const nx = -uy, ny = ux;
      const sideDistance = (f.x - x) * nx + (f.y - y) * ny;
      const sign = Math.abs(sideDistance) > 1e-6
        ? Math.sign(sideDistance)
        : (expectedNormal.x * nx + expectedNormal.y * ny >= 0 ? 1 : -1);
      const normal = { x: nx * sign, y: ny * sign };
      const offset = s.wall.thickness / 2 + WALL_FIXTURE_DEPTH / 2;
      const mountedX = x + normal.x * offset, mountedY = y + normal.y * offset;
      return {
        x: mountedX,
        y: mountedY,
        rotation: ((Math.atan2(-normal.x, normal.y) * 180) / Math.PI + 360) % 360,
        distance: Math.hypot(f.x - mountedX, f.y - mountedY),
        facing: normal.x * expectedNormal.x + normal.y * expectedNormal.y,
      };
    });
  if (!candidates.length) return { x: f.x, y: f.y, rotation: f.rotation };
  candidates.sort((a, b) => a.distance - b.distance);
  const nearest = candidates[0];
  const aligned = candidates
    .filter(c => c.facing > 0.99)
    .sort((a, b) => a.distance - b.distance)[0];
  // Keep the drawing's orientation unless an opening means a different nearby wall is the actual mounting surface.
  return aligned && aligned.distance <= nearest.distance + 50 ? aligned : nearest;
}

// Wall pieces that block walking: everything except door openings.
export function collisionSegments(plan: Plan): Seg[] {
  const blocking = wallSegments(plan).filter(s => s.bottom < 300);
  blocking.push(...sanitarySegments(plan));
  for (const o of plan.openings) {
    if (o.kind !== 'window') continue;
    const w = plan.walls.find(x => x.id === o.wallId);
    if (w) blocking.push({ wall: w, from: o.offset, to: o.offset + o.width, bottom: 0, top: 1 });
  }
  return blocking;
}

export function collide(p: { x: number; y: number }, segs: Seg[]) {
  for (const s of segs) {
    const { ux, uy } = wallFrame(s.wall);
    const rx = p.x - s.wall.a.x, ry = p.y - s.wall.a.y;
    const t = rx * ux + ry * uy, d = -rx * uy + ry * ux;
    const ct = Math.min(Math.max(t, s.from), s.to);
    const half = s.wall.thickness / 2;
    const cd = Math.min(Math.max(d, -half), half);
    const et = t - ct, ed = d - cd;
    const dist = Math.hypot(et, ed);
    if (dist >= RADIUS) continue;
    let nt: number, nd: number, push: number;
    if (dist > 1e-6) { nt = et / dist; nd = ed / dist; push = RADIUS - dist; }
    else {
      // Centre is inside the wall: leave through the nearest face.
      const opts = [[t - s.from + RADIUS, -1, 0], [s.to - t + RADIUS, 1, 0], [d + half + RADIUS, 0, -1], [half - d + RADIUS, 0, 1]];
      opts.sort((a, b) => a[0] - b[0]);
      [push, nt, nd] = opts[0];
    }
    p.x += (nt * ux - nd * uy) * push;
    p.y += (nt * uy + nd * ux) * push;
  }
}

// Window built like the reference rendering: champagne aluminium frame at the drawing's position in
// the wall depth, centre mullion, transom with turn-tilt sashes above and fixed
// panes below, and a stone sill filling the inner reveal.
function buildWindow(plan: Plan, w: Wall, o: Plan['openings'][number], glass: THREE.Material) {
  const S = windowStyle;
  const { ux, uy } = wallFrame(w);
  const g = new THREE.Group();
  const mid = o.offset + o.width / 2;
  g.position.set((w.a.x + ux * mid) * M, 0, (w.a.y + uy * mid) * M);
  g.rotation.y = -Math.atan2(uy, ux); // local x = along wall, local z = wall normal (-uy, ux)

  // Which side of the wall the room is on (+1 = along the normal).
  const probe = (sign: number) => ({ x: w.a.x + ux * mid - uy * sign * (w.thickness / 2 + 100), y: w.a.y + uy * mid + ux * sign * (w.thickness / 2 + 100) });
  const indoor = plan.rooms.some(r => r.id !== 'buiten' && inside(probe(1), r.polygon)) ? 1 : -1;

  const frameMat = new THREE.MeshStandardMaterial({ color: S.frameColor, metalness: 0.1, roughness: 0.5 });
  const sillMat = new THREE.MeshStandardMaterial({ color: S.sillColor, roughness: 0.6 });
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx * M, sy * M, sz * M), mat);
    m.position.set(x * M, y * M, z * M);
    g.add(m);
  };

  const W = o.width, sill = o.sill ?? 0, head = o.height, fw = S.frameWidth, fd = S.frameDepth, z0 = -indoor * S.frameOffset;
  const transom = Math.min(Math.max(S.transomHeight, sill + 300), head - 300);
  // outer frame
  box(-W / 2 + fw / 2, (sill + head) / 2, z0, fw, head - sill, fd, frameMat);
  box(W / 2 - fw / 2, (sill + head) / 2, z0, fw, head - sill, fd, frameMat);
  box(0, head - fw / 2, z0, W, fw, fd, frameMat);
  box(0, sill + fw / 2, z0, W, fw, fd, frameMat);
  // mullion and transom
  box(0, (sill + head) / 2, z0, fw, head - sill, fd, frameMat);
  box(0, transom, z0, W, fw, fd, frameMat);
  // turn-tilt sashes in the upper half, with handles next to the mullion
  const paneW = (W - 3 * fw) / 2;
  for (const sx of [-1, 1]) {
    const cx = sx * (fw / 2 + paneW / 2);
    const top = head - fw, bot = transom + fw / 2, sw = S.sashWidth, sd = fd - 10;
    box(cx - paneW / 2 + sw / 2, (top + bot) / 2, z0 + indoor * 5, sw, top - bot, sd, frameMat);
    box(cx + paneW / 2 - sw / 2, (top + bot) / 2, z0 + indoor * 5, sw, top - bot, sd, frameMat);
    box(cx, top - sw / 2, z0 + indoor * 5, paneW, sw, sd, frameMat);
    box(cx, bot + sw / 2, z0 + indoor * 5, paneW, sw, sd, frameMat);
    box(sx * (fw / 2 + sw / 2), S.handleHeight, z0 + indoor * (fd / 2 + 20), 20, 120, 30, frameMat);
  }
  // glass
  box(0, (transom + head) / 2, z0, W - 2 * fw, head - transom, 8, glass);
  box(0, (sill + transom) / 2, z0, W - 2 * fw, transom - sill, 8, glass);

  // inner stone sill: from the frame to the inside wall face plus overhang
  if (sill > 0) {
    const from = z0 + indoor * fd / 2, to = indoor * (w.thickness / 2 + S.sillOverhang);
    box(0, sill - S.sillThickness / 2, (from + to) / 2, W + 2 * S.sillOverhang, S.sillThickness, Math.abs(to - from), sillMat);
    // slim outer drip sill in frame colour
    const oFrom = z0 - indoor * fd / 2, oTo = -indoor * (w.thickness / 2 + 30);
    box(0, sill - 20, (oFrom + oTo) / 2, W, 20, Math.abs(oTo - oFrom), frameMat);
  }
  return g;
}

// Fixed champagne frame filling the reveal around a glazed balcony door.
function buildDoorFrame(w: Wall, o: Plan['openings'][number], outward: number) {
  const S = windowStyle;
  const { ux, uy } = wallFrame(w);
  const g = new THREE.Group();
  const mid = o.offset + o.width / 2;
  g.position.set((w.a.x + ux * mid) * M, 0, (w.a.y + uy * mid) * M);
  g.rotation.y = -Math.atan2(uy, ux);
  const mat = new THREE.MeshStandardMaterial({ color: S.frameColor, metalness: 0.1, roughness: 0.5 });
  const side = (o.width - (o.leafWidth ?? o.width)) / 2;
  const add = (x: number, y: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx * M, sy * M, sz * M), mat);
    m.position.set(x * M, y * M, outward * S.frameOffset * M);
    g.add(m);
  };
  add(-o.width / 2 + side / 2, o.height / 2, side, o.height, S.frameDepth);
  add(o.width / 2 - side / 2, o.height / 2, side, o.height, S.frameDepth);
  add(0, o.height - S.frameWidth / 2, o.width, S.frameWidth, S.frameDepth);
  add(0, 0, o.width, 40, S.frameDepth + 40); // threshold — centred at floor so bottom sinks 20 mm below, no z-fight
  return g;
}

// Full-height glazed leaf: slim champagne profile around one pane, no transom.
function buildGlassLeaf(width: number, height: number, glass: THREE.Material) {
  const S = windowStyle;
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: S.frameColor, metalness: 0.1, roughness: 0.5 });
  const p = S.doorProfile, d = S.frameDepth - 10, bottom = 20;
  const add = (x: number, y: number, sx: number, sy: number, sz: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx * M, sy * M, sz * M), m);
    mesh.position.set(x * M, y * M, 0);
    g.add(mesh);
  };
  const h = height - bottom;
  add(p / 2, bottom + h / 2, p, h, d, mat);
  add(width - p / 2, bottom + h / 2, p, h, d, mat);
  add(width / 2, height - p / 2, width, p, d, mat);
  add(width / 2, bottom + S.doorBottomRail / 2, width, S.doorBottomRail, d, mat);
  add(width / 2, bottom + h / 2, width - 2 * p, h, 8, glass);
  // handle on the free edge
  add(width - p - 30, 1050, 25, 160, d + 60, mat);
  return g;
}
const FIXTURE_COLORS: Record<string, number> = {
  socket: 0xdddddd, socketDouble: 0xdddddd, switch: 0xf0f0f0, light: 0xfff2b0, lightCap: 0xe9e7e1, thermostat: 0x5a8dd6,
  co2: 0x6cbf6c, data: 0x9a7bd1, cap: 0xdddddd, conduit: 0x9a9a9a, ventilation: 0xbbbbbb, smokeDetector: 0xffffff,
};
const CEILING_KINDS = new Set(['light', 'lightCap', 'ventilation', 'smokeDetector']);

export type DoorMode = 'open' | 'closed' | 'hidden';
export type Door = { id: string; pivot: THREE.Group; leaf: THREE.Object3D; closed: number; delta: number; t: number };

// A closed door blocks walking across its opening.
export function doorSegments(plan: Plan, modes: Record<string, DoorMode>): Seg[] {
  const out: Seg[] = [];
  for (const o of plan.openings) {
    if (o.kind === 'window' || modes[o.id] !== 'closed') continue;
    const w = plan.walls.find(x => x.id === o.wallId);
    if (w) out.push({ wall: w, from: o.offset, to: o.offset + o.width, bottom: 0, top: o.height });
  }
  return out;
}
export function buildScene(plan: Plan, floorColor = 0xffffff, tileImg?: HTMLImageElement, tileW = 856, tileH = 428) {
  const g = new THREE.Group();
  const doors: Door[] = [];
  const H = plan.floorHeight;
  const wallMat = { interior: plasterMaterial(0xf6f4ef), party: plasterMaterial(0xf0ede6), facade: plasterMaterial(0xf0ede6) };
  const outerBrick = homeBrickMaterial();
  const cx = plan.walls.reduce((t, w) => t + w.a.x + w.b.x, 0) / (2 * plan.walls.length);
  const cy = plan.walls.reduce((t, w) => t + w.a.y + w.b.y, 0) / (2 * plan.walls.length);
  const segments = wallSegments(plan);

  for (const s of segments) {
    const { ux, uy, len: wallLen } = wallFrame(s.wall);
    // Party walls run out to the facade's outer face; their ends stop 2 mm short so the end faces sit inside the
    // facade wall instead of sharing its brick face (which flickers).
    const trim = s.wall.kind === 'party' ? 2 : 0;
    const from = s.from <= 0 ? s.from + trim : s.from, to = s.to >= wallLen ? s.to - trim : s.to;
    const len = to - from, h = s.top - s.bottom;
    if (len <= 1 || h <= 1) continue;
    const mid = (from + to) / 2;
    const mx = s.wall.a.x + ux * mid, my = s.wall.a.y + uy * mid;
    let mat: THREE.Material | THREE.Material[] = wallMat[s.wall.kind];
    if (s.wall.kind === 'facade') {
      // The outside face (box +z or -z, whichever points away from the unit) shows the building's brick.
      const out = -uy * (mx - cx) + ux * (my - cy) > 0;
      const f = wallMat.facade;
      mat = [f, f, f, f, out ? outerBrick : f, out ? f : outerBrick];
    }
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len * M, h * M, s.wall.thickness * M), mat);
    mesh.position.set(mx * M, (s.bottom + h / 2) * M, my * M);
    mesh.rotation.y = -Math.atan2(uy, ux);
    brickify(mesh, unitElevation() * M); // world-metre UVs for both the brick and the plaster texture
    g.add(mesh);
  }

  const glass = new THREE.MeshPhysicalMaterial({ color: 0xdfefff, transparent: true, opacity: 0.18, roughness: 0.05, metalness: 0, depthWrite: false });
  glass.userData.noShadow = true;
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const thresholdMat = new THREE.MeshStandardMaterial({ color: 0x9a9893, roughness: 0.5, metalness: 0.05 });
  const wetRoomIds = new Set(['d-bad', 'd-toilet']);
  for (const o of plan.openings) {
    const w = plan.walls.find(x => x.id === o.wallId);
    if (!w) continue;
    const { ux, uy } = wallFrame(w);
    const nx = -uy, ny = ux;
    if (o.kind === 'window') {
      g.add(buildWindow(plan, w, o, glass));
      continue;
    }
    const midO = o.offset + o.width / 2;
    if (wetRoomIds.has(o.id)) {
      // Grey stone threshold for bathroom and toilet
      const stone = new THREE.Mesh(new THREE.BoxGeometry(o.width * M, 0.012, w.thickness * M), thresholdMat);
      stone.position.set((w.a.x + ux * midO) * M, 0.006, (w.a.y + uy * midO) * M);
      stone.rotation.y = -Math.atan2(uy, ux);
      g.add(stone);
    }
    // Door leaf hangs on a pivot at the hinge so it can swing between closed and open.
    const side = o.side ?? 1;
    const leafW = o.leafWidth ?? o.width;
    const inset = (o.width - leafW) / 2;
    const hingeAt = o.swing === 'right' ? o.offset + o.width - inset : o.offset + inset;
    const hx = w.a.x + ux * hingeAt, hy = w.a.y + uy * hingeAt;
    const toFree = o.swing === 'right' ? -1 : 1;
    const closed = Math.atan2(uy * toFree, ux * toFree);
    const open = Math.atan2(ny * side, nx * side);
    let delta = open - closed;
    delta = Math.atan2(Math.sin(delta), Math.cos(delta));
    if (o.openDeg !== undefined) delta = Math.sign(delta) * Math.min(Math.abs(delta), (o.openDeg * Math.PI) / 180);
    const pivot = new THREE.Group();
    pivot.position.set(hx * M, 0, hy * M);
    let leaf: THREE.Object3D;
    if (o.kind === 'balconyDoor') {
      // The glazed door sits in the facade frame plane, outward of the wall centreline.
      const room = (sign: number) => ({ x: hx + nx * sign * (w.thickness / 2 + 100), y: hy + ny * sign * (w.thickness / 2 + 100) });
      const outward = plan.rooms.some(r => r.id !== 'buiten' && inside(room(1), r.polygon)) ? -1 : 1;
      pivot.position.x += nx * outward * windowStyle.frameOffset * M;
      pivot.position.z += ny * outward * windowStyle.frameOffset * M;
      g.add(buildDoorFrame(w, o, outward));
      leaf = buildGlassLeaf(leafW, o.height - windowStyle.frameWidth, glass);
    } else {
      leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW * M, o.height * M, 0.04), leafMat);
      leaf.position.set((leafW / 2) * M, (o.height / 2) * M, 0);
    }
    leaf.traverse(m => { m.userData.doorId = o.id; });
    pivot.add(leaf);
    g.add(pivot);
    doors.push({ id: o.id, pivot, leaf, closed, delta, t: 1 });
  }
  const pvcMat = (() => {
    // Tile: 856mm wide × 428mm tall (landscape), simple grid, no stagger.
    // Canvas: 2×2 tiles with alternating flips for variety.
    const TW = 512, TH = 256;
    const W = TW * 2, H = TH * 2;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d')!;

    // Pre-rotate portrait source image 90° CW into a landscape TW×TH canvas.
    let landscape: HTMLCanvasElement | null = null;
    if (tileImg) {
      const lc = document.createElement('canvas');
      lc.width = TW; lc.height = TH;
      const lx = lc.getContext('2d')!;
      lx.translate(TW / 2, TH / 2);
      lx.rotate(Math.PI / 2);
      lx.drawImage(tileImg, -TH / 2, -TW / 2, TH, TW);
      landscape = lc;
    }

    const drawTile = (cx: number, cy: number, flipX: boolean, flipY: boolean) => {
      ctx.save();
      ctx.translate(cx + (flipX ? TW : 0), cy + (flipY ? TH : 0));
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      if (landscape) {
        ctx.drawImage(landscape, 0, 0, TW, TH);
      } else {
        ctx.fillStyle = '#9faf9d';
        ctx.fillRect(0, 0, TW, TH);
      }
      ctx.restore();
    };

    // 2×2 grid: normal | H-flip / V-flip | both-flip
    drawTile(0,  0,  false, false);
    drawTile(TW, 0,  true,  false);
    drawTile(0,  TH, false, true);
    drawTile(TW, TH, true,  true);

    // Grout lines — very subtle
    ctx.fillStyle = 'rgba(140,155,135,0.18)';
    ctx.fillRect(0,      0,      W, 2);
    ctx.fillRect(0,      TH - 1, W, 2);
    ctx.fillRect(0,      H - 1,  W, 1);
    ctx.fillRect(TW - 1, 0,      2, H);
    ctx.fillRect(0,      0,      1, H);
    ctx.fillRect(W - 1,  0,      1, H);

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    return new THREE.MeshStandardMaterial({ map, color: floorColor, roughness: 0.80, side: THREE.DoubleSide });
  })();
  // Texture covers 2 tiles wide × 2 tiles tall in world space (metres)
  const PLANK_W = 2 * tileW * M, PLANK_L = 2 * tileH * M;
  const wetRooms = new Set(['bad', 'toilet']);
  const outdoorMat = new THREE.MeshStandardMaterial({ color: 0x9a9a95, side: THREE.DoubleSide });
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide });
  for (const r of plan.rooms) {
    const shape = new THREE.Shape(r.polygon.map(p => new THREE.Vector2(p.x * M, -p.y * M)));
    const geo = new THREE.ShapeGeometry(shape);
    if (r.id !== 'buiten' && !wetRooms.has(r.id)) {
      const pos = geo.getAttribute('position');
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / PLANK_W, pos.getY(i) / PLANK_L);
      }
      uv.needsUpdate = true;
    }
    const mat = r.id === 'buiten' ? outdoorMat : pvcMat;
    const floor = new THREE.Mesh(geo, mat);
    floor.rotation.x = -Math.PI / 2;
    g.add(floor);
    if (r.id !== 'buiten') {
      const ceil = new THREE.Mesh(geo, ceilMat);
      ceil.rotation.x = -Math.PI / 2;
      ceil.position.y = H * M;
      g.add(ceil);
    }
  }

  // Tile fill across wall thickness at non-wet doorways — same UV mapping as room floors so the pattern continues
  for (const o of plan.openings) {
    if (o.kind === 'window' || wetRoomIds.has(o.id)) continue;
    const w = plan.walls.find(x => x.id === o.wallId);
    if (!w) continue;
    const { ux, uy } = wallFrame(w);
    const cx = w.a.x + ux * (o.offset + o.width / 2);
    const cy = w.a.y + uy * (o.offset + o.width / 2);
    const hw = o.width / 2, ht = w.thickness / 2;
    const pts = [
      new THREE.Vector2((cx - ux * hw - uy * ht) * M, -(cy - uy * hw + ux * ht) * M),
      new THREE.Vector2((cx + ux * hw - uy * ht) * M, -(cy + uy * hw + ux * ht) * M),
      new THREE.Vector2((cx + ux * hw + uy * ht) * M, -(cy + uy * hw - ux * ht) * M),
      new THREE.Vector2((cx - ux * hw + uy * ht) * M, -(cy - uy * hw - ux * ht) * M),
    ];
    const geo = new THREE.ShapeGeometry(new THREE.Shape(pts));
    const pos = geo.getAttribute('position');
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / PLANK_W, pos.getY(i) / PLANK_L);
    }
    uv.needsUpdate = true;
    const fill = new THREE.Mesh(geo, pvcMat);
    fill.rotation.x = -Math.PI / 2;
    g.add(fill);
  }

  const electricalModels: Partial<Record<FixtureKind, THREE.Group>> = {
    switch: buildSwitchModel(),
    socket: buildSocketModel(),
    socketDouble: buildSocketModel(2),
    thermostat: buildThermostatModel(),
    co2: buildCo2ControllerModel(),
  };
  const ventModels = { supply: buildVentModel('supply'), extract: buildVentModel('extract') };
  const networkModel = buildNetworkOutletModel();
  for (const f of plan.fixtures) {
    // VDD is a free-swing door closer at the top of the front-door frame, not a wall-mounted device.
    // Keep its 2D plan marker, but omit it from the 3D fixture render.
    if (f.id === 'vdd') continue;
    // Light points with a pendant model show the lamp instead of the generic marker.
    if (pendants.some(p => p.lightId === f.id) || pendantRails.some(p => p.lightId === f.id)) continue;
    const model = f.kind === 'ventilation'
      ? ventModels[f.label === 'toevoer' ? 'supply' : 'extract']
      : f.kind === 'data' && f.label === 'DATA' ? networkModel : electricalModels[f.kind];
    let mesh: THREE.Object3D;
    if (model) {
      mesh = model.clone();
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: FIXTURE_COLORS[f.kind] ?? 0xcccccc, emissive: f.kind === 'light' ? 0xffe9a0 : 0x000000, emissiveIntensity: 0.8 });
      if (f.kind === 'lightCap') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.01, 24), mat);
      } else {
        mesh = CEILING_KINDS.has(f.kind)
          ? new THREE.Mesh(new THREE.CylinderGeometry(f.kind === 'light' ? 0.09 : 0.06, f.kind === 'light' ? 0.09 : 0.06, 0.03, 24), mat)
          : new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), mat);
      }
    }
    if (f.kind === 'ventilation') {
      mesh.position.set(f.x * M, Math.min(f.height, H) * M, f.y * M);
    } else if (CEILING_KINDS.has(f.kind)) {
      const offset = f.kind === 'lightCap' ? 0.005 : 0.015;
      mesh.position.set(f.x * M, Math.min(f.height, H) * M - offset, f.y * M);
    } else {
      const mount = WALL_MOUNTED_KINDS.has(f.kind) ? mountOnNearestWall(f, segments) : { x: f.x, y: f.y, rotation: f.rotation };
      mesh.position.set(mount.x * M, f.height * M, mount.y * M);
      mesh.rotation.y = (-mount.rotation * Math.PI) / 180;
    }
    g.add(mesh);
  }
  // Warm bulbs at indoor ceiling points and the balcony light; toggled on/off at runtime.
  for (const f of plan.fixtures) {
    const balconyLight = f.id === 'l-buiten';
    if (f.kind !== 'light' || (!balconyLight && plan.rooms.some(r => r.id === 'buiten' && inside(f, r.polygon)))) continue;
    if (pendants.some(p => p.lightId === f.id) || pendantRails.some(p => p.lightId === f.id)) continue;
    const bulb = new THREE.PointLight(0xffd6a0, 2.5, 6, 2);
    bulb.position.set(f.x * M, (Math.min(f.height, H) - 120) * M, f.y * M);
    bulb.userData.ceilingLight = true;
    g.add(bulb);
  }
  for (const t of trackLights) g.add(buildTrackLight(t, H));
  for (const p of pendants) g.add(buildPendant(p, H));
  for (const p of pendantRails) g.add(buildPendantRail(p, H));
  for (const s of projectionScreens) g.add(buildProjectionScreen(s));
  for (const a of wallArts) g.add(buildWallArt(a));
  for (const a of wallScrolls) g.add(buildWallScroll(a));
  for (const c of ceilingLedCoves) g.add(buildCeilingLedCove(c, H));
  // Bedroom 2: a copy of the ceiling LED strip also lies on the low cabinets (top 640 mm, x 325–2725), 5 cm off the wall (face y 3300),
  // lighting the wall and up towards the shelving.
  g.add(buildCounterLedStrip(325, 2725, 3300, 640, 50));
  // Hallway single-spot downlights
  g.add(buildCeilingSpotFixture(4711, 3976, H, [[4711, 0, 3976]]));
  g.add(buildCeilingSpotFixture(3699, 5614, H, [[3699, 0, 5614]]));
  // Bedroom 1: the bathroom's spot fixture with two spots, on the ceiling above the bed's centre line: one spot washes the wall above the
  // sideboard opposite the bed (wall face y 3200), the other the wall above the headboard (wall face y 0).
  // Dimmed to 30%, the LED coves' warm white (0xffd29a) and a wide 45° beam for the bedroom.
  g.add(buildMultiSpot(1750, 1600, H, [[1750, 1500, 0], [1750, 1400, 3200]], 0.3, 0xffd29a, 45, true));
  // Toilet room single-spot downlight
  g.add(buildCeilingSpotFixture(5334, 5293, H, [[5334, 0, 5293]]));
  g.add(buildSanitary(plan));
  return { group: g, doors };
}

export function setCeilingLights(group: THREE.Group, on: boolean) {
  group.traverse(o => {
    if (!o.userData.ceilingLight) return;
    o.userData.lightOn = on;
    o.visible = on && !o.userData.tooFar;
  });
}

// Lights further than `range` metres from the camera are switched off (cheaper shading). Returns true if any changed.
export function cullLights(root: THREE.Object3D, from: THREE.Vector3, range: number) {
  const p = new THREE.Vector3();
  let changed = false;
  root.traverse(o => {
    if (!(o as THREE.Light).isLight) return;
    const far = o.getWorldPosition(p).distanceTo(from) > range;
    if (o.userData.tooFar === far) return;
    o.userData.tooFar = far;
    o.visible = (o.userData.lightOn ?? true) && !far;
    changed = true;
  });
  return changed;
}
