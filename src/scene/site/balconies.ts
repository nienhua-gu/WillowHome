import * as THREE from 'three';
import { building, windowStyle } from '../../plan';
import { homeBalconies } from '../../siteData';
import type { Pt } from '../../types';
import { GAP, M, extrude } from '../core';

// Stacked balconies as on the developer's rendering: stone-coloured slabs carried by two full-height square pillars at
// the outer corners, with a champagne metal railing of vertical bars on the open sides. The top slab caps the stack.
// The unit's own balcony (last in homeBalconies) gets its floor from the unit model on the unit's storey.
export function balconies(footprint: Pt[], storeys: number) {
  const g = new THREE.Group();
  const xs = footprint.map(p => p.x), ys = footprint.map(p => p.y);
  const onFacade = (p: Pt) => [Math.min(...xs), Math.max(...xs)].some(x => Math.abs(p.x - x) < 40) || [Math.min(...ys), Math.max(...ys)].some(y => Math.abs(p.y - y) < 40);
  const stone = new THREE.MeshStandardMaterial({ color: 0xd8cfb4, roughness: 0.85 });
  const metal = new THREE.MeshStandardMaterial({ color: windowStyle.frameColor, roughness: 0.45, metalness: 0.4 });
  const F = building.floorToFloor, SLAB = 250, PILLAR = 260, RAIL = 1050, BAR = 20, PITCH = 110;
  const height = storeys * F;

  type Edge = { a: Pt; b: Pt; len: number; ang: number };
  const bars: { x: number; y: number; ang: number }[] = [];
  const rails: Edge[] = [];
  for (const poly of homeBalconies) {
    const open: Edge[] = [];
    poly.forEach((p, k) => {
      const q = poly[(k + 1) % poly.length];
      if (!onFacade({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 })) open.push({ a: p, b: q, len: Math.hypot(q.x - p.x, q.y - p.y), ang: Math.atan2(q.y - p.y, q.x - p.x) });
    });
    // Pillars stand at the corners shared by two open edges.
    const corners = poly.filter(p => open.filter(e => (e.a === p || e.b === p)).length === 2);
    for (const c of corners) {
      const cx = c.x + Math.sign((poly.reduce((s, p) => s + p.x, 0) / poly.length) - c.x) * PILLAR / 2;
      const cy = c.y + Math.sign((poly.reduce((s, p) => s + p.y, 0) / poly.length) - c.y) * PILLAR / 2;
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(PILLAR * M, height * M, PILLAR * M), stone);
      pillar.position.set(cx * M, (height / 2) * M, cy * M);
      pillar.castShadow = pillar.receiveShadow = true;
      g.add(pillar);
    }
    for (const e of open) {
      rails.push(e);
      const n = Math.max(1, Math.round((e.len - PILLAR * 2) / PITCH));
      for (let i = 0; i <= n; i++) {
        const t = (PILLAR + ((e.len - PILLAR * 2) * i) / n) / e.len;
        bars.push({ x: e.a.x + (e.b.x - e.a.x) * t, y: e.a.y + (e.b.y - e.a.y) * t, ang: e.ang });
      }
    }
  }

  for (let s = 1; s <= storeys; s++) {
    const floor = s * F;
    homeBalconies.forEach((poly, i) => {
      if (i === homeBalconies.length - 1 && s === building.unitFloor) return;
      const slab = extrude(poly, floor - SLAB, floor - GAP, stone);
      slab.castShadow = slab.receiveShadow = true;
      g.add(slab);
    });
  }

  // Railings: instanced vertical bars plus top and bottom rails on every storey below the roof.
  const levels = Array.from({ length: storeys - 1 }, (_, i) => (i + 1) * F);
  const barMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(BAR * M, (RAIL - 60) * M, BAR * M), metal, bars.length * levels.length);
  const railMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal, rails.length * levels.length * 2);
  const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let bi = 0, ri = 0;
  for (const floor of levels) {
    for (const b of bars) barMesh.setMatrixAt(bi++, new THREE.Matrix4().compose(new THREE.Vector3(b.x * M, (floor + 60 + (RAIL - 60) / 2) * M, b.y * M), q.setFromAxisAngle(up, -b.ang), new THREE.Vector3(1, 1, 1)));
    for (const e of rails) {
      const mid = new THREE.Vector3(((e.a.x + e.b.x) / 2) * M, 0, ((e.a.y + e.b.y) / 2) * M);
      for (const [y, h] of [[floor + RAIL, 50], [floor + 80, 30]]) {
        railMesh.setMatrixAt(ri++, new THREE.Matrix4().compose(mid.clone().setY(y * M), q.setFromAxisAngle(up, -e.ang), new THREE.Vector3(e.len * M, h * M, 45 * M)));
      }
    }
  }
  barMesh.castShadow = railMesh.castShadow = true;
  g.add(barMesh, railMesh);
  return g;
}
