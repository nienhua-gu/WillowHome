import * as THREE from 'three';
import type { ProjectionScreen } from '../types';
import { M } from './core';

// Retractable 16:9 screen. The plan y-coordinate is the wall face, with the screen projecting into the room (+z).
export function buildProjectionScreen(s: ProjectionScreen) {
  const g = new THREE.Group();
  const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x262728, roughness: 0.65, metalness: 0.15 });
  const fabricMaterial = new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.9, side: THREE.DoubleSide });
  const cx = s.x * M, wallZ = s.y * M, centerY = (s.bottom + s.height / 2) * M;

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry((s.width + 24) * M, (s.height + 24) * M, 24 * M),
    frameMaterial,
  );
  frame.position.set(cx, centerY, wallZ + 12 * M);
  g.add(frame);

  const fabric = new THREE.Mesh(
    new THREE.BoxGeometry(s.width * M, s.height * M, 2 * M),
    fabricMaterial,
  );
  fabric.position.set(cx, centerY, wallZ + 25 * M);
  fabric.receiveShadow = true;
  g.add(fabric);

  const cassette = new THREE.Mesh(
    new THREE.BoxGeometry((s.width + 40) * M, 70 * M, 50 * M),
    frameMaterial,
  );
  cassette.position.set(cx, (s.bottom + s.height + 35) * M, wallZ + 25 * M);
  g.add(cassette);

  const bottomBar = new THREE.Mesh(
    new THREE.BoxGeometry((s.width + 24) * M, 20 * M, 28 * M),
    frameMaterial,
  );
  bottomBar.position.set(cx, (s.bottom - 10) * M, wallZ + 25 * M);
  g.add(bottomBar);

  return g;
}