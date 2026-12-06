import * as THREE from 'three';
import type { TrackLight } from '../types';
import { M, LITE_LIGHTS } from './core';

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
  for (const head of t.headPositions) {
    const { x, y } = head;
    const pivot = new THREE.Vector3(x * M, (ceiling - 35 - drop) * M, y * M);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(6 * M, 6 * M, drop * M, 8), black);
    stem.position.set(x * M, (ceiling - 35 - drop / 2) * M, y * M);
    g.add(stem);

    // Aim at the wall face straight across from the head, at the given height.
    const headAim = head.aimHeight ?? t.aimHeight;
    const aim = new THREE.Vector3((x + t.wallNormal.x * t.wallDistance) * M, headAim * M, (y + t.wallNormal.y * t.wallDistance) * M);
    const dir = aim.clone().sub(pivot).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
    const headMesh = new THREE.Mesh(new THREE.CylinderGeometry(headR * M, headR * M, headLen * M, 20), black);
    headMesh.quaternion.copy(turn);
    headMesh.position.copy(pivot).addScaledVector(dir, (headLen / 2 - 25) * M);
    g.add(headMesh);
    const face = new THREE.Mesh(new THREE.CircleGeometry((headR - 6) * M, 20), lens);
    face.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir));
    face.position.copy(pivot).addScaledVector(dir, (headLen - 24) * M);
    face.userData.noShadow = true;
    g.add(face);

    const spot = new THREE.SpotLight(0xffd6a0, 3.6, 6, THREE.MathUtils.degToRad(18), 0.55, 2);
    spot.position.copy(face.position);
    spot.target.position.copy(aim);
    spot.castShadow = false;
    spot.userData.ceilingLight = true;
    g.add(spot, spot.target);
  }
  return g;
}

// Black N-spot ceiling fixture (same look as the bathroom 3-spot).
// rx/rz: room-mm mount centre. aims: [room-x, height-mm, room-y] per spot.
// n=1 uses a larger body suited to a hallway/room single downlight.
export function buildCeilingSpotFixture(
  rx: number, rz: number, ceilH: number,
  aims: Array<[number, number, number]>,
): THREE.Group {
  const n = aims.length;
  const isSingle = n === 1;

  // Single: same dimensions as shower spot; multi: narrow strip
  const baseW = isSingle ? 100 : 80;
  const baseL = isSingle ? 100 : 60 + n * 70;
  const collarR = isSingle ? 35 : 30;
  const bodyR   = isSingle ? 32.5 : 30;
  const bodyLen = isSingle ? 115 : 100;
  const bulbR   = isSingle ? 18 : 16;

  const black = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.5, metalness: 0.35 });
  const bulbGlow = new THREE.MeshStandardMaterial({ color: 0xfff9e8, emissive: 0xfff9e8, emissiveIntensity: 2.5 });

  const g = new THREE.Group();
  g.name = 'ceiling-spot-fixture';

  const plate = new THREE.Mesh(new THREE.BoxGeometry(baseW * M, 20 * M, baseL * M), black);
  plate.position.set(rx * M, (ceilH - 10) * M, rz * M);
  g.add(plate);

  const step = n > 1 ? (baseL - 60) / (n - 1) : 0;
  const start = -(step * (n - 1)) / 2;

  for (let i = 0; i < n; i++) {
    const oz = start + i * step;
    const collarPos = new THREE.Vector3(rx * M, (ceilH - 20) * M, (rz + oz) * M);
    const aim = new THREE.Vector3(aims[i][0] * M, aims[i][1] * M, aims[i][2] * M);
    const dir = aim.clone().sub(collarPos).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(collarR * M, collarR * M, 20 * M, 24), black);
    collar.position.copy(collarPos);
    g.add(collar);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(bodyR * M, bodyR * M, bodyLen * M, 24), black);
    body.quaternion.copy(quat);
    body.position.copy(collarPos).addScaledVector(dir, bodyLen / 2 * M);
    g.add(body);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(bulbR * M, 16, 8), bulbGlow);
    bulb.position.copy(collarPos).addScaledVector(dir, (bodyLen - bulbR) * M);
    g.add(bulb);

    const spot = new THREE.SpotLight(0xfff8e8, 3.6, 6, THREE.MathUtils.degToRad(40), 0.4, 2);
    spot.position.copy(collarPos).addScaledVector(dir, bodyLen / 2 * M);
    spot.target.position.copy(aim);
    spot.castShadow = false;
    spot.userData.ceilingLight = true;
    g.add(spot, spot.target);
  }

  return g;
}
// The bathroom's black multi-spot fixture: a 100 × 300 mm plate flush on the ceiling (long side along plan y),
// with one Ø65 × 115 mm spot per aim, spaced 100 mm apart on the plate and each tilted to its target.
// rx/rz: plan-mm mount centre. aims: [plan-x, height-mm, plan-y] per spot. dimmer: 1 = full brightness;
// color: light colour (default neutral warm white); beamDeg: cone half-angle, smaller = tighter spot.
// decorative: on touch devices (LITE_LIGHTS) only the glowing fixture is built, without real lights.
export function buildMultiSpot(rx: number, rz: number, ceilH: number, aims: Array<[number, number, number]>, dimmer = 1, color = 0xfff8e8, beamDeg = 40, decorative = false): THREE.Group {
  const g = new THREE.Group();
  g.name = 'multi-spot';
  const black = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.5, metalness: 0.35 });
  const bulbGlow = new THREE.MeshStandardMaterial({ color: color, emissive: color, emissiveIntensity: 2.5 * dimmer });

  const plate = new THREE.Mesh(new THREE.BoxGeometry(100 * M, 20 * M, 300 * M), black);
  plate.position.set(rx * M, (ceilH - 10) * M, rz * M);
  g.add(plate);

  const n = aims.length;
  aims.forEach(([ax, ah, ay], i) => {
    const oz = (i - (n - 1) / 2) * 100;
    const collarPos = new THREE.Vector3(rx * M, (ceilH - 20) * M, (rz + oz) * M);
    const aim = new THREE.Vector3(ax * M, ah * M, ay * M);
    const dir = aim.clone().sub(collarPos).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);

    // Pivot collar (Ø70, 15 mm tall)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(35 * M, 35 * M, 15 * M, 24), black);
    collar.position.copy(collarPos);
    g.add(collar);
    // Spot body (Ø65, 115 mm long) tilted toward the aim
    const body = new THREE.Mesh(new THREE.CylinderGeometry(32.5 * M, 32.5 * M, 115 * M, 24), black);
    body.quaternion.copy(quat);
    body.position.copy(collarPos).addScaledVector(dir, 57.5 * M);
    g.add(body);
    // Glowing aperture disc
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(18 * M, 18 * M, 4 * M, 24), bulbGlow);
    bulb.quaternion.copy(quat);
    bulb.position.copy(collarPos).addScaledVector(dir, 113 * M);
    g.add(bulb);

    const spot = new THREE.SpotLight(color, 3.6 * dimmer, 6, THREE.MathUtils.degToRad(beamDeg), 0.4, 2);
    spot.position.copy(collarPos).addScaledVector(dir, 60 * M);
    spot.target.position.copy(aim);
    spot.castShadow = false;
    spot.userData.ceilingLight = true;
    if (!(decorative && LITE_LIGHTS)) g.add(spot, spot.target);
  });
  return g;
}
