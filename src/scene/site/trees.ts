import * as THREE from 'three';
import { building } from '../../plan';
import { canalTrees, groundRise, isCanalTree, trees } from '../../siteData';
import { M } from '../core';
import { hash01 } from '../materials';

// Two crown shapes matching the site GLB's Site_Tree_Crowns and Site_Planting:
// A: round lumpy icosahedron (tall tree), B: flattened multi-lobe (low planting/shrub).
function makeCrownGeo(type: 'round' | 'flat') {
  const geo = new THREE.IcosahedronGeometry(1, type === 'round' ? 2 : 1);
  const cp = geo.attributes.position, v = new THREE.Vector3();
  for (let k = 0; k < cp.count; k++) {
    v.fromBufferAttribute(cp, k);
    if (type === 'flat') v.y *= 0.45; // squash into a low spreading mass
    v.multiplyScalar(0.78 + 0.36 * hash01(Math.round(v.x * 40) * 7 + Math.round(v.y * 40) * 131 + Math.round(v.z * 40) * 1009));
    cp.setXYZ(k, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

export function campusTrees(
  crownMat?: THREE.MeshStandardMaterial,
  trunkMat?: THREE.MeshStandardMaterial,
) {
  const resolvedTrunk = trunkMat ?? new THREE.MeshStandardMaterial({ color: 0x6b5644, roughness: 1 });
  const resolvedCrown = crownMat ?? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const useColor = !crownMat;

  // Exclude campus-interior trees that duplicate the GLB developer trees.
  // Keep perimeter trees: western road (x < −145000), eastern road (x > 15000),
  // northern boundary (y > 55000), southern boundary (y < −90000).
  const perimeterTrees = trees.filter(t =>
    t.x < -145000 || t.x > 15000 || t.y > 55000 || t.y < -90000,
  );
  const allTrees = [...perimeterTrees, ...canalTrees];

  // Assign each tree a shape type via hash, then count per type.
  const types = allTrees.map((_, i) => hash01(i * 13 + 7) < 0.45 ? 'flat' : 'round') as ('round' | 'flat')[];
  const roundIdx: number[] = [], flatIdx: number[] = [];
  types.forEach((t, i) => (t === 'round' ? roundIdx : flatIdx).push(i));

  const trunks   = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1, 8), resolvedTrunk, allTrees.length);
  const crownsA  = new THREE.InstancedMesh(makeCrownGeo('round'), resolvedCrown, roundIdx.length);
  const crownsB  = new THREE.InstancedMesh(makeCrownGeo('flat'),  resolvedCrown, flatIdx.length);

  const col = new THREE.Color();

  allTrees.forEach((t, i) => {
    const mature = isCanalTree(t);
    // Smaller than before: canal trees ~3–4.5 m radius, site trees ~0.7–1.1 m.
    const r = mature
      ? THREE.MathUtils.clamp(t.r * 0.6, 3000, 4500)
      : THREE.MathUtils.clamp(t.r * 0.22, 700, 1100);
    const stem = mature ? 4 * building.floorToFloor - r * 1.4 : 1800 + r * 0.3;
    const base = groundRise(t.y);
    const h = (k: number) => hash01(i * 8 + k);

    trunks.setMatrixAt(i, new THREE.Matrix4().compose(
      new THREE.Vector3(t.x * M, (base + stem / 2) * M, t.y * M),
      new THREE.Quaternion(),
      new THREE.Vector3(mature ? 1.8 : 0.5, stem * M, mature ? 1.8 : 0.5),
    ));

    const tilt = new THREE.Euler(0.14 * (h(0) - 0.5), i, 0.14 * (h(1) - 0.5));
    // Flat type: wider and squatter crown placement.
    const type = types[i];
    const yScale = type === 'flat' ? 0.6 + 0.2 * h(3) : 0.88 + 0.24 * h(3);
    const size = new THREE.Vector3(r * (0.9 + 0.2 * h(2)), r * yScale, r * (0.9 + 0.2 * h(4))).multiplyScalar(M);
    const crownY = type === 'flat'
      ? (base + stem + r * 0.35) * M   // sits lower, hugs the stem top
      : (base + stem + r * 0.65) * M;

    const crowns = type === 'round' ? crownsA : crownsB;
    const slot   = type === 'round' ? roundIdx.indexOf(i) : flatIdx.indexOf(i);
    crowns.setMatrixAt(slot, new THREE.Matrix4().compose(
      new THREE.Vector3(t.x * M, crownY, t.y * M),
      new THREE.Quaternion().setFromEuler(tilt),
      size,
    ));

    if (useColor) {
      col.setHSL(0.22 + 0.09 * h(5), 0.26 + 0.16 * h(6), 0.29 + 0.14 * h(7));
      crowns.setColorAt(slot, col);
    }
  });

  const g = new THREE.Group();
  g.add(trunks, crownsA, crownsB);
  return g;
}
