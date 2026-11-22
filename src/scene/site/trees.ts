import * as THREE from 'three';
import { building } from '../../plan';
import { canalTrees, groundRise, isCanalTree, trees } from '../../siteData';
import { M } from '../core';
import { hash01 } from '../materials';

// Trees: trunk + crown, instanced.
export function campusTrees() {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b5644, roughness: 1 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true });
  const allTrees = [...trees, ...canalTrees];
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.18, 1, 8), trunkMat, allTrees.length);
  // A lumpy crown: vertices pushed in or out by a hash of their position, so faces that share a vertex stay joined.
  const crownGeo = new THREE.IcosahedronGeometry(1, 2), cp = crownGeo.attributes.position, v = new THREE.Vector3();
  for (let k = 0; k < cp.count; k++) {
    v.fromBufferAttribute(cp, k);
    v.multiplyScalar(0.82 + 0.3 * hash01(Math.round(v.x * 40) * 7 + Math.round(v.y * 40) * 131 + Math.round(v.z * 40) * 1009));
    cp.setXYZ(k, v.x, v.y, v.z);
  }
  crownGeo.computeVertexNormals();
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, allTrees.length);
  const col = new THREE.Color();
  allTrees.forEach((t, i) => {
    // The drawing gives mature crowns; size trees as freshly planted stock (about 4-5.5 m tall) for the move-in view.
    // Trees on the embankment between the canal and the raised road are mature, broad willows and the like: about
    // 5 storeys (14.5 m) to the top of a wide crown (the crown's top sits 1.65 r above the trunk).
    const mature = isCanalTree(t);
    const r = mature ? THREE.MathUtils.clamp(t.r * 0.9, 4500, 6500) : THREE.MathUtils.clamp(t.r * 0.3, 1000, 1500);
    const stem = mature ? 5 * building.floorToFloor - r * 1.65 : 2200 + r * 0.3, base = groundRise(t.y);
    trunks.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(t.x * M, (base + stem / 2) * M, t.y * M), new THREE.Quaternion(), new THREE.Vector3(mature ? 2.4 : 0.6, stem * M, mature ? 2.4 : 0.6)));
    const h = (k: number) => hash01(i * 8 + k);
    const tilt = new THREE.Euler(0.16 * (h(0) - 0.5), i, 0.16 * (h(1) - 0.5));
    const size = new THREE.Vector3(r * (0.9 + 0.2 * h(2)), r * 0.9 * (0.88 + 0.24 * h(3)), r * (0.9 + 0.2 * h(4))).multiplyScalar(M);
    crowns.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(t.x * M, (base + stem + r * 0.75) * M, t.y * M), new THREE.Quaternion().setFromEuler(tilt), size));
    crowns.setColorAt(i, col.setHSL(0.22 + 0.09 * h(5), 0.26 + 0.16 * h(6), 0.29 + 0.14 * h(7)));
  });
  const g = new THREE.Group();
  g.add(trunks, crowns);
  return g;
}
