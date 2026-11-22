import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { jetty, water } from '../../siteData';
import type { Pt } from '../../types';
import { M, toShape } from '../core';
import { woodTexture } from '../materials';

// Canal water with its banks, and the stepped timber jetty with seats. Levels: the lawn (-1.90 NAP) sits at
// y = -0.06; the water level is assumed 0.15 m below the jetty's lowest step.
export function canalAndJetty() {
  const g = new THREE.Group();
  const BANK = -0.06, SURFACE = BANK + (-2.50 - jetty.ground), BED = SURFACE - 0.8;
  const deckTop = (level: number) => BANK + (level - jetty.ground) + 0.05;
  const jettyBox = jetty.decks.flatMap(d => d.rings.flat());
  const inJetty = (p: Pt) => p.x >= Math.min(...jettyBox.map(q => q.x)) - 5 && p.x <= Math.max(...jettyBox.map(q => q.x)) + 5 && p.y >= Math.min(...jettyBox.map(q => q.y)) - 5 && p.y <= Math.max(...jettyBox.map(q => q.y)) + 5;

  const deckMat = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xd8c3a0, roughness: 0.85 });
  const slab = (rings: Pt[][], bottom: number, top: number) => {
    const geo = new THREE.ExtrudeGeometry(rings.map(r => toShape(r, new THREE.Shape())), { depth: top - bottom, bevelEnabled: false });
    const mesh = new THREE.Mesh(geo, deckMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = bottom;
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  for (const d of jetty.decks) g.add(slab(d.rings, SURFACE - 0.25, deckTop(d.level)));
  g.add(slab(jetty.seats, deckTop(jetty.ground) - 0.01, deckTop(jetty.ground) + 0.45));

  const bankMat = new THREE.MeshStandardMaterial({ color: 0x7d7a70, roughness: 0.95, side: THREE.DoubleSide });
  for (const w of [...water, jetty.pool]) {
    const pos: number[] = [];
    w.forEach((a, i) => {
      const b = w[(i + 1) % w.length];
      if (inJetty(a) && inJetty(b)) return; // the jetty's own sides form this bank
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
