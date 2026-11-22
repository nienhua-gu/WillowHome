import * as THREE from 'three';
import { M } from './core';

export type VentDirection = 'supply' | 'extract';

// Generic Dutch residential disc valves, inspired by Zehnder Luna/STB styles.
// Approximate DN125 connection and 170 mm face, not a specified handover model.
// Local y = 0 is the ceiling; all visible parts extend downward into the room.
export function buildVentModel(direction: VentDirection) {
  const g = new THREE.Group();
  g.name = `ventilation-${direction}`;
  const white = new THREE.MeshStandardMaterial({ color: 0xeeeef0, roughness: 0.48 });
  const shadow = new THREE.MeshStandardMaterial({ color: 0x42474b, roughness: 0.95 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(62.5 * M, 82 * M, 64), white);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -3 * M;
  ring.name = 'ceiling-flange';
  g.add(ring);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(82 * M, 3 * M, 8, 64), white);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = -3 * M;
  g.add(lip);
  const throat = new THREE.Mesh(new THREE.CircleGeometry(63 * M, 64), shadow);
  throat.rotation.x = Math.PI / 2;
  throat.position.y = -2 * M;
  throat.name = 'air-opening';
  g.add(throat);

  // Wide, shallow supply diffuser versus a smaller adjustable extract poppet.
  const profile = direction === 'supply'
    ? [[0, -30], [35, -29.5], [62, -27], [72, -23], [76, -19], [76, -16], [72, -13], [0, -13]]
    : [[0, -25], [25, -24], [44, -20], [53, -14], [54, -11], [52, -8], [0, -8]];
  const cap = new THREE.Mesh(
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * M, y * M)), 64),
    white,
  );
  cap.name = direction === 'supply' ? 'supply-diffuser' : 'extract-poppet';
  g.add(cap);
  if (direction === 'extract') {
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(3 * M, 3 * M, 1 * M, 16), white);
    screw.position.y = -25.5 * M;
    g.add(screw);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(3.5 * M, 0.2 * M, 0.6 * M), shadow);
    slot.position.y = -26.1 * M;
    g.add(slot);
  }
  g.traverse(o => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}