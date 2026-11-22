import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { localParts } from '../../furniture';
import type { Furniture } from '../../types';
import { M } from '../core';

// L-shaped sofa after the supplier's drawing: body on a thin black steel frame with slim square legs (underside at
// 195 mm), seat 420 mm, arm and pillow tops at the item height (720 mm), three seat cushions and three loose back
// pillows leaning on a low back frame (as in the photo), an arm at each end of the back section; the chaise
// extension has no arm. Back on local -y.
export function sofa(f: Furniture) {
  const g = new THREE.Group();
  const hw = f.width / 2, hd = f.depth / 2, h = f.height, sd = Math.min(f.seatDepth ?? f.depth, f.depth);
  const leather = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.55 });
  const shell = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color).multiplyScalar(0.88), roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x1d1d1f, roughness: 0.4, metalness: 0.6 });
  const UNDER = 195, BASE = 300, SEAT = 420, ARM = 180, BACK = 120, BACK_TOP = 560;
  const rbox = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, mat: THREE.Material, radius = 0) => {
    const sx = x1 - x0, sy = y1 - y0, sz = z1 - z0;
    const geo = radius > 0 ? new RoundedBoxGeometry(sx * M, sz * M, sy * M, 3, Math.min(radius, sx / 2, sy / 2, sz / 2) * M) : new THREE.BoxGeometry(sx * M, sz * M, sy * M);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(((x0 + x1) / 2) * M, ((z0 + z1) / 2) * M, ((y0 + y1) / 2) * M);
    g.add(m);
    return m;
  };

  const parts = localParts(f);
  const chaiseRight = f.chaiseSide === 'right';
  const hasChaise = parts.length > 1;
  // Frame and legs follow the outline of each footprint part.
  for (const r of parts) {
    const t = 18, z0 = UNDER - 22;
    rbox(r.x0 + 15, r.y0 + 15, r.x1 - 15, r.y0 + 15 + t, z0, UNDER, steel);
    rbox(r.x0 + 15, r.y1 - 15 - t, r.x1 - 15, r.y1 - 15, z0, UNDER, steel);
    rbox(r.x0 + 15, r.y0 + 15, r.x0 + 15 + t, r.y1 - 15, z0, UNDER, steel);
    rbox(r.x1 - 15 - t, r.y0 + 15, r.x1 - 15, r.y1 - 15, z0, UNDER, steel);
    for (const [x, y] of [[r.x0 + 30, r.y0 + 30], [r.x1 - 55, r.y0 + 30], [r.x0 + 30, r.y1 - 55], [r.x1 - 55, r.y1 - 55]]) rbox(x, y, x + 25, y + 25, 0, UNDER, steel);
    rbox(r.x0, r.y0, r.x1, r.y1, UNDER, BASE, shell, 25);
  }

  // Back frame, low behind the pillows, and the arm.
  rbox(-hw, -hd, hw, -hd + BACK, BASE - 10, BACK_TOP, shell, 30);
  rbox(-hw, -hd, -hw + ARM, -hd + sd, UNDER, h, leather, 45);
  rbox(hw - ARM, -hd, hw, -hd + sd, UNDER, h, leather, 45);

  // Three seat cushions between the arms, plus one long cushion on the chaise.
  const sx0 = -hw + ARM, sx1 = hw - ARM, cw = (sx1 - sx0) / 3;
  for (let i = 0; i < 3; i++) rbox(sx0 + i * cw + 4, -hd + BACK, sx0 + (i + 1) * cw - 4, -hd + sd, BASE - 10, SEAT, leather, 45);
  if (hasChaise) {
    const c = parts[1];
    rbox(c.x0 + 4, -hd + sd + 4, c.x1 - 4, c.y1, BASE - 10, SEAT, leather, 45);
  }

  // Three back pillows, plump and leaning back about 12 degrees, tops at the arm height.
  const tilt = 0.21, T = 230, L = (h - SEAT) / Math.cos(tilt) + 20;
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new RoundedBoxGeometry((cw - 20) * M, L * M, T * M, 4, 90 * M), leather);
    const bx = sx0 + (i + 0.5) * cw, by = -hd + BACK + T / 2 + 40;
    p.rotation.x = -tilt;
    p.position.set(bx * M, (SEAT + (L / 2) * Math.cos(tilt) - 15) * M, (by - (L / 2) * Math.sin(tilt)) * M);
    g.add(p);
  }
  g.traverse(o => { o.castShadow = o.receiveShadow = true; });
  return g;
}
