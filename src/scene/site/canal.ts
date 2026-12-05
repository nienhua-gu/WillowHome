import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { jetty, water } from '../../siteData';
import { M, toShape } from '../core';

// Canal water with banks. The jetty is handled by the site GLB.
// Levels: the lawn (-1.90 NAP) sits at y = -0.06; water level is 0.15 m below the jetty's lowest step.
export function canalWater() {
  const g = new THREE.Group();
  const BANK = -0.06, SURFACE = BANK + (-2.50 - jetty.ground), BED = SURFACE - 0.8;

  const bankMat = new THREE.MeshStandardMaterial({ color: 0x7d7a70, roughness: 0.95, side: THREE.DoubleSide });
  for (const w of water) {
    const pos: number[] = [];
    w.forEach((a, i) => {
      const b = w[(i + 1) % w.length];
      const [ax, az, bx, bz] = [a.x * M, a.y * M, b.x * M, b.y * M];
      pos.push(ax, BANK, az, bx, BANK, bz, bx, BED, bz, ax, BANK, az, bx, BED, bz, ax, BED, az);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, bankMat));

    const surface = new Reflector(new THREE.ShapeGeometry(toShape(w, new THREE.Shape())), { color: 0x7d9aa3, textureWidth: 512, textureHeight: 512, clipBias: 0.003 });
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = SURFACE;
    g.add(surface);
  }
  return g;
}
