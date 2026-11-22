import * as THREE from 'three';
import type { TrackLight } from '../types';
import { M } from './core';

// Ceiling-mounted track with adjustable spots, each aimed at the wall the track runs along.
// Spots join the ceiling-light toggle via userData.ceilingLight.
export function buildTrackLight(t: TrackLight, ceiling: number) {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.45, metalness: 0.4 });
  const lens = new THREE.MeshStandardMaterial({ color: 0xfff1d6, emissive: 0xffd9a0, emissiveIntensity: 0.6 });
  const dx = t.b.x - t.a.x, dy = t.b.y - t.a.y, len = Math.hypot(dx, dy);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(len * M, 35 * M, 32 * M), black);
  rail.position.set(((t.a.x + t.b.x) / 2) * M, (ceiling - 17.5) * M, ((t.a.y + t.b.y) / 2) * M);
  rail.rotation.y = -Math.atan2(dy, dx);
  g.add(rail);

  const headLen = 110, headR = 30, drop = 90;
  for (const { x, y } of t.headPositions) {
    const pivot = new THREE.Vector3(x * M, (ceiling - 35 - drop) * M, y * M);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(6 * M, 6 * M, drop * M, 8), black);
    stem.position.set(x * M, (ceiling - 35 - drop / 2) * M, y * M);
    g.add(stem);

    // Aim at the wall face straight across from the head, at the given height.
    const aim = new THREE.Vector3((x + t.wallNormal.x * t.wallDistance) * M, t.aimHeight * M, (y + t.wallNormal.y * t.wallDistance) * M);
    const dir = aim.clone().sub(pivot).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(headR * M, headR * M, headLen * M, 20), black);
    head.quaternion.copy(turn);
    head.position.copy(pivot).addScaledVector(dir, (headLen / 2 - 25) * M);
    g.add(head);
    const face = new THREE.Mesh(new THREE.CircleGeometry((headR - 6) * M, 20), lens);
    face.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir));
    face.position.copy(pivot).addScaledVector(dir, (headLen - 24) * M);
    face.userData.noShadow = true;
    g.add(face);

    const spot = new THREE.SpotLight(0xffd6a0, 6, 6, THREE.MathUtils.degToRad(18), 0.55, 2);
    spot.position.copy(face.position);
    spot.target.position.copy(aim);
    spot.castShadow = false;
    spot.userData.ceilingLight = true;
    g.add(spot, spot.target);
  }
  return g;
}