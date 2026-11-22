import * as THREE from 'three';
import type { Furniture } from '../../types';
import { M } from '../core';
import { oakMaterial } from '../materials';

// Scandinavian oak table: thin top with rounded corners and a softened edge, four round tapered legs set in from the
// corners and splayed outward.
export function diningTable(f: Furniture) {
  const g = new THREE.Group();
  const hw = f.width / 2, hd = f.depth / 2, h = f.height;
  const tint = new THREE.Color(f.color).lerp(new THREE.Color(0xffffff), 0.6);
  const wood = oakMaterial(tint, Math.PI / 2, 1 / 1.83, 1 / 1.83);
  const legWood = oakMaterial(tint, 0, 0.08, 0.4);
  const T = 28, R = 70, bevel = 6;
  const s = new THREE.Shape();
  const [x0, x1, y0, y1] = [(-hw + R) * M, (hw - R) * M, (-hd + R) * M, (hd - R) * M];
  s.moveTo(x0, -hd * M);
  s.lineTo(x1, -hd * M); s.quadraticCurveTo(hw * M, -hd * M, hw * M, y0);
  s.lineTo(hw * M, y1); s.quadraticCurveTo(hw * M, hd * M, x1, hd * M);
  s.lineTo(x0, hd * M); s.quadraticCurveTo(-hw * M, hd * M, -hw * M, y1);
  s.lineTo(-hw * M, y0); s.quadraticCurveTo(-hw * M, -hd * M, x0, -hd * M);
  const topGeo = new THREE.ExtrudeGeometry(s, { depth: (T - 2 * bevel) * M, bevelEnabled: true, bevelThickness: bevel * M, bevelSize: bevel * M, bevelSegments: 3, curveSegments: 6 });
  const top = new THREE.Mesh(topGeo, wood);
  top.rotation.x = -Math.PI / 2;
  top.position.y = (h - T + bevel) * M;
  g.add(top);
  const legTop = h - T;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const a = new THREE.Vector3(sx * (hw - 190) * M, legTop * M, sy * (hd - 120) * M);
    const b = new THREE.Vector3(sx * (hw - 95) * M, 0, sy * (hd - 70) * M);
    const len = a.distanceTo(b);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.015, len, 20), legWood);
    leg.position.copy(a).add(b).multiplyScalar(0.5);
    leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
    g.add(leg);
  }
  return g;
}
