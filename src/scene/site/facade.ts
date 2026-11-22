import * as THREE from 'three';
import { building, windowStyle } from '../../plan';
import type { Pt } from '../../types';
import { M, instanced, polygonClockwise } from '../core';
import type { Opening } from './shell';

// Window positions along each facade on every storey, at the wall surface: every 2.2 m centred on the edge, unless
// `place` gives an edge its own positions (t along the edge from its first corner) and, optionally, openings.
export type Slot = { x: number; y: number; t: number; ux: number; uy: number; nx: number; ny: number; s: number; k: number; n: number; edge: number; open?: Opening };
export type Place = (edge: number, a: Pt, b: Pt, len: number) => { t: number; open?: Opening }[] | undefined;
export function facadeSlots(poly: Pt[], storeys: number, skip: (x: number, y: number, storey: number) => boolean, place?: Place) {
  const out: Slot[] = [];
  const cw = polygonClockwise(poly);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 3000) continue;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    const nx = cw ? uy : -uy, ny = cw ? -ux : ux; // outward normal
    let spots = place?.(i, a, b, len);
    if (!spots) {
      const n = Math.floor((len - 800) / 2200), start = (len - (n - 1) * 2200) / 2;
      spots = Array.from({ length: n }, (_, k) => ({ t: start + k * 2200 }));
    }
    spots.sort((p, q) => p.t - q.t);
    for (let s = 0; s < storeys; s++) {
      spots.forEach(({ t, open }, k) => {
        const x = a.x + ux * t, y = a.y + uy * t;
        if (!skip(x + nx * 30, y + ny * 30, s)) out.push({ x, y, t, ux, uy, nx, ny, s, k, n: spots.length, edge: i, open });
      });
    }
  }
  return out;
}

// Box `w` x `h` x `d` (mm) on a slot: `du` along the wall, `y` centre height, `dn` out from the wall surface.
export function slotBox(sl: Slot, du: number, y: number, dn: number, w: number, h: number, d: number) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3((sl.x + sl.ux * du + sl.nx * dn) * M, y * M, (sl.y + sl.uy * du + sl.ny * dn) * M),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(sl.uy, sl.ux)),
    new THREE.Vector3(w * M, h * M, d * M),
  );
}
// See-through glass with sky reflections; it lets sunlight into the storeys behind it.
function facadeGlass() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xc4d4dc, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false });
  m.userData.noShadow = true;
  return m;
}

// Window openings in the walls (see shell.ts); frames and glass sit `RECESS` mm back from the outer face.
export const PANE: Opening = { width: 1370, bottom: 300, top: 2400 };
// Willow III bays match the unit's own facade windows (plan.ts): 1370 wide, sill 300, head 2400.
export const BAY: Opening = { width: 1370, bottom: 300, top: 2400 };
const RECESS = 70;

// Neighbouring buildings: a light frame round each pane.
export function windowRhythm(slots: Slot[]) {
  const F = building.floorToFloor, { width: W, bottom: B0, top: T0 } = PANE, FR = 50, H = T0 - B0;
  const frame: THREE.Matrix4[] = [], glass: THREE.Matrix4[] = [];
  for (const sl of slots) {
    const bottom = sl.s * F + B0, top = sl.s * F + T0, mid = (bottom + top) / 2;
    glass.push(slotBox(sl, 0, mid, -RECESS, W - FR, H - FR, 10));
    for (const du of [-(W - FR) / 2, (W - FR) / 2]) frame.push(slotBox(sl, du, mid, -RECESS, FR, H, FR));
    for (const y of [bottom + FR / 2, top - FR / 2]) frame.push(slotBox(sl, 0, y, -RECESS, W, FR, FR));
  }
  const g = new THREE.Group();
  g.add(instanced(frame, new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.7 })), instanced(glass, facadeGlass()));
  return g;
}

// Willow III's tall window bays from the developer's rendering: champagne frames with a transom and a centre
// mullion below it, and a stone sill.
export function windowBays(slots: Slot[], fallback: Opening = BAY, frameColor: number = windowStyle.frameColor) {
  const F = building.floorToFloor, FR = 70;
  const frame: THREE.Matrix4[] = [], glass: THREE.Matrix4[] = [], sills: THREE.Matrix4[] = [];
  for (const sl of slots) {
    const { width: W, bottom: B0, top: T0 } = sl.open ?? fallback;
    const bottom = sl.s * F + B0, top = sl.s * F + T0, H = top - bottom, transom = bottom + H * 0.78;
    glass.push(slotBox(sl, 0, (bottom + top) / 2, -RECESS, W - FR, H - FR, 10));
    for (const du of [-(W - FR) / 2, (W - FR) / 2]) frame.push(slotBox(sl, du, (bottom + top) / 2, -RECESS, FR, H, FR));
    for (const y of [bottom + FR / 2, top - FR / 2, transom]) frame.push(slotBox(sl, 0, y, -RECESS, W, FR, FR));
    frame.push(slotBox(sl, 0, (bottom + transom) / 2, -RECESS, 50, transom - bottom, FR));
    if (B0 > 0) sills.push(slotBox(sl, 0, bottom - 35, 70, W + 160, 70, 140));
  }
  const g = new THREE.Group();
  g.add(
    instanced(glass, facadeGlass()),
    instanced(frame, new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.4, metalness: 0.5 })),
    instanced(sills, new THREE.MeshStandardMaterial({ color: 0xd8cfb4, roughness: 0.85 })),
  );
  return g;
}

// Evening life: a random share of the windows glow warm (a lit room seen from outside). One material for the
// whole campus, faded in by setNightLights as the sun goes down. Double-sided because a panel's facing depends on
// which way round its footprint is drawn.
const roomGlow = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
roomGlow.userData.noShadow = true;
roomGlow.visible = false;
export function setNightLights(level: number) {
  roomGlow.color.setScalar(level);
  roomGlow.visible = level > 0.01;
}

export function litRooms(slots: Slot[], fallback: Opening, seed: number, share = 0.35) {
  const F = building.floorToFloor;
  const rnd = (n: number) => { const s = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453; return s - Math.floor(s); };
  const lit = slots.filter(sl => rnd(sl.edge * 977 + sl.s * 131 + sl.k) < share);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), roomGlow, Math.max(1, lit.length));
  const c = new THREE.Color();
  lit.forEach((sl, i) => {
    const r = rnd(sl.edge * 31 + sl.s * 7 + sl.k * 3 + 0.5), opening = sl.open ?? fallback;
    // Just behind the glass and filling the frame, so the whole window reads as lit from outside.
    const bottom = sl.s * F + opening.bottom, top = sl.s * F + opening.top;
    mesh.setMatrixAt(i, slotBox(sl, 0, (bottom + top) / 2, -RECESS - 40, opening.width - 60, top - bottom - 60, 1));
    // Mostly warm incandescent tones at varying brightness, the odd cooler room (a screen or LED panel).
    if (r < 0.12) c.setHSL(0.58, 0.25, 0.55 + 0.2 * rnd(sl.k + 9));
    else c.setHSL(0.08 + 0.04 * rnd(sl.k + 3), 0.75, 0.42 + 0.3 * rnd(sl.s + sl.k * 5));
    mesh.setColorAt(i, c);
  });
  mesh.count = lit.length;
  return mesh;
}
// Climbing plants on cables up some of the brick piers between window bays.
export function climbers(poly: Pt[], avoid: (x: number, y: number) => boolean, place?: Place) {
  const rnd = (a: number) => { const s = Math.sin(a * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  // Piers: halfway between neighbouring windows on the same facade, where there is a full pier's width.
  const row = facadeSlots(poly, 1, () => false, place);
  const piers = row.flatMap((sl, k) => {
    const next = row[k + 1];
    return next && next.edge === sl.edge && next.t - sl.t > 2000 ? [{ ...sl, gap: (next.t - sl.t) / 2 }] : [];
  });
  const mats: THREE.Matrix4[] = [], colors: THREE.Color[] = [];
  const q = new THREE.Quaternion();
  piers.forEach((sl, i) => {
    if (rnd(i * 3.1 + sl.edge) > 0.3) return;
    const px = sl.x + sl.ux * sl.gap, py = sl.y + sl.uy * sl.gap;
    if (avoid(px, py)) return;
    const height = 9000 + rnd(i + 7) * 12000;
    for (let h = 0, j = 0; h < height; h += 260, j++) {
      const r = 230 + rnd(i * 31 + j) * 120;
      const du = (rnd(i * 17 + j * 3) - 0.5) * 260, dn = 140 + rnd(i * 13 + j * 5) * 80;
      q.setFromEuler(new THREE.Euler(rnd(j) * 3, rnd(j + 1) * 3, 0));
      mats.push(new THREE.Matrix4().compose(new THREE.Vector3((px + sl.ux * du + sl.nx * dn) * M, h * M, (py + sl.uy * du + sl.ny * dn) * M), q, new THREE.Vector3(r * M, r * 1.3 * M, r * 0.7 * M)));
      colors.push(new THREE.Color().setHSL(0.25 + rnd(i + j * 7) * 0.06, 0.4, 0.22 + rnd(j * 11 + i) * 0.12));
    }
  });
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), Math.max(1, mats.length));
  mats.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, colors[i]); });
  mesh.count = mats.length;
  return mesh;
}
