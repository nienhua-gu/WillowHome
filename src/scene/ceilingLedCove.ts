import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { CeilingLedCove } from '../types';
import { M } from './core';

RectAreaLightUniformsLib.init();

const COVE_DIMMER = 0.5;

// A 20 × 20 mm triangular profile leaves a 45-degree face for the concealed warm-white diffuser.
export function buildCeilingLedCove(cove: CeilingLedCove, ceiling: number) {
  const g = new THREE.Group();
  const size = cove.size * M;
  const length = (cove.endY - cove.startY) * M;
  // Leave a wash gap behind the profile; its solid room-facing edge hides the LED.
  const wallGap = 40 * M;
  const centerZ = cove.startY * M + length / 2;

  const profile = new THREE.Shape();
  profile.moveTo(size, 0);
  profile.lineTo(0, size);
  profile.lineTo(size, size);
  profile.closePath();
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(profile, { depth: length, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0xd7d5ce, roughness: 0.48, metalness: 0.22 }),
  );
  body.position.set(cove.wallX * M + wallGap, (ceiling - cove.size) * M, cove.startY * M);
  g.add(body);

  const diffuser = new THREE.Mesh(
    new THREE.BoxGeometry(12 * M, 1.2 * M, length),
    new THREE.MeshStandardMaterial({
      color: 0xffe3b3, emissive: 0xffb95e, emissiveIntensity: 2.2 * COVE_DIMMER,
      roughness: 0.35,
    }),
  );
  diffuser.position.set(
    cove.wallX * M + wallGap + size / 2 - 0.42 * M,
    (ceiling - cove.size / 2 - 0.42) * M,
    centerZ,
  );
  diffuser.rotation.z = -Math.PI / 4;
  diffuser.userData.ceilingLight = true;
  g.add(diffuser);

  const areaLight = new THREE.RectAreaLight(0xffd29a, 30 * COVE_DIMMER, length, 12 * M);
  areaLight.position.set(
    cove.wallX * M + wallGap + size / 2 - 0.42 * M,
    (ceiling - cove.size / 2 - 0.42) * M,
    centerZ,
  );
  const lengthAxis = new THREE.Vector3(0, 0, 1);
  // RectAreaLight emits along local -Z, toward the window wall, not the viewer.
  const normal = new THREE.Vector3(1, 1, 0).normalize();
  const widthAxis = normal.clone().cross(lengthAxis);
  areaLight.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(lengthAxis, widthAxis, normal));
  areaLight.userData.ceilingLight = true;
  g.add(areaLight);

  return g;
}
// The same 20 × 20 mm LED profile lying on a counter top along plan x, `wallGap` mm from a wall at plan y = wallY
// (the room on +y): its 45-degree face and the light point at the wall and up, washing the wall above the counter.
// Indirect: the LED itself is not drawn, so from the room you only see the lit wall.
export function buildCounterLedStrip(x0: number, x1: number, wallY: number, top: number, wallGap = 50, size = 20) {
  const g = new THREE.Group();
  const length = (x1 - x0) * M, s = size * M;
  const y = (wallY + wallGap) * M; // wall-side edge of the profile
  // Triangle in the y/z plane (z = plan y): legs on the counter and on the room side, hypotenuse facing the wall.
  const profile = new THREE.Shape();
  profile.moveTo(0, 0);
  profile.lineTo(s, 0);
  profile.lineTo(s, s);
  profile.closePath();
  const geo = new THREE.ExtrudeGeometry(profile, { depth: length, bevelEnabled: false });
  geo.rotateY(Math.PI / 2); // extrude along +x
  // Same profile finish as the ceiling strip.
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xd7d5ce, roughness: 0.48, metalness: 0.22 }));
  // After rotateY: shape x → -z, so place so the profile spans plan y from `y` to `y + s`.
  body.position.set(x0 * M, top * M, y + s);
  g.add(body);

  const dir = new THREE.Vector3(0, 1, -1).normalize(); // up and toward the wall (-plan y)
  const cy = y + s / 2 - 0.42 * M, cz = (top + size / 2 + 0.42) * M;
  // Indirect light: no visible glowing diffuser, only the light on the wall.
  const light = new THREE.RectAreaLight(0xffd29a, 30 * COVE_DIMMER, length, 12 * M);
  light.position.set((x0 * M + x1 * M) / 2, cz, cy);
  const lengthAxis = new THREE.Vector3(1, 0, 0);
  const normal = dir.clone().negate(); // RectAreaLight emits along local -Z
  const widthAxis = normal.clone().cross(lengthAxis);
  light.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(lengthAxis, widthAxis, normal));
  light.userData.ceilingLight = true;
  g.add(light);
  return g;
}
