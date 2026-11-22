import * as THREE from 'three';
import { bikeLane, footpaths, groundRise, jetty, jettyPath, pavement, siteImage, southRoad, water } from '../../siteData';
import type { Pt } from '../../types';
import { M, nonzeroShapes, toShape } from '../core';
import { grassMaterial } from '../materials';

// Lawn over the whole site (cut open for the canal and the jetty) with pavement and footpaths draped on it.
export function lawnAndPaving() {
  const g = new THREE.Group();
  const cx = (siteImage.x + siteImage.width / 2) * M, cz = (siteImage.y + siteImage.height / 2) * M, R = 4000;
  const ground = new THREE.Shape([new THREE.Vector2(cx - R, -cz - R), new THREE.Vector2(cx + R, -cz - R), new THREE.Vector2(cx + R, -cz + R), new THREE.Vector2(cx - R, -cz + R)]);
  ground.holes = [jetty.groundCut, ...water.slice(1)].map(w => toShape(w, new THREE.Path()));
  const grass = new THREE.Mesh(new THREE.ShapeGeometry(ground), grassMaterial(0xa9ba93));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.06;
  g.add(grass);

  const paving = (rings: Pt[][], color: number, y: number, offset: number) => {
    const mesh = new THREE.Mesh(
      new THREE.ShapeGeometry(nonzeroShapes(rings).map(({ outer, holes }) => { const s = toShape(outer, new THREE.Shape()); s.holes = holes.map(h => toShape(h, new THREE.Path())); return s; })),
      new THREE.MeshStandardMaterial({ color, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.receiveShadow = true;
    return mesh;
  };
  g.add(paving(pavement, 0xd6d1c8, -0.04, -1), paving([...footpaths, jettyPath], 0xe2d6b8, -0.03, -2));
  return g;
}


// Embankment south of the canal with the raised road on its crest, as a profile swept along x.
export function embankment() {
  const r = southRoad, L = -0.06; // garden level in metres
  const prof: [number, number][] = [[r.bank, 0], [r.crest0, r.rise], [r.crest1, r.rise], [r.foot, 0]];
  const pos: number[] = [];
  for (let i = 0; i < prof.length - 1; i++) {
    const [ya, ha] = prof[i], [yb, hb] = prof[i + 1];
    const a0 = [r.x0 * M, L + ha * M, ya * M], a1 = [r.x1 * M, L + ha * M, ya * M], b0 = [r.x0 * M, L + hb * M, yb * M], b1 = [r.x1 * M, L + hb * M, yb * M];
    pos.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 !== 1), 2)); // plan x/z in metres, as on the lawn
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const grass = new THREE.Mesh(geo, grassMaterial(0x9fb38a, { side: THREE.DoubleSide }));
  grass.receiveShadow = true;
  const top = L + r.rise * M;
  const road = new THREE.Mesh(new THREE.PlaneGeometry((r.x1 - r.x0) * M, (r.road1 - r.road0) * M), new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(((r.x0 + r.x1) / 2) * M, top, ((r.road0 + r.road1) / 2) * M);
  road.receiveShadow = true;
  // Dashed centre line, 3 m on / 9 m off.
  const dashes = Math.floor((r.x1 - r.x0) / 12000);
  const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(3, 0.12), new THREE.MeshBasicMaterial({ color: 0xf2f2ee, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), dashes);
  const rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  for (let i = 0; i < dashes; i++) dash.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3((r.x0 + i * 12000) * M, top, ((r.road0 + r.road1) / 2) * M), rot, new THREE.Vector3(1, 1, 1)));
  g.add(grass, road, dash);
  return g;
}

// Red asphalt bike lane following the ground, so its south end climbs the embankment up to the road.
export function bikeLaneMesh() {
  const { x0, x1, y0 } = bikeLane, y1 = southRoad.road0, L = -0.06 + 0.03;
  const ys: number[] = [];
  for (let y = y0; y < y1; y += 2000) ys.push(y);
  ys.push(southRoad.bank, southRoad.crest0, y1);
  ys.sort((a, b) => a - b);
  const pos: number[] = [];
  for (let i = 0; i < ys.length - 1; i++) {
    const [ya, yb] = [ys[i], ys[i + 1]], ha = L + groundRise(ya) * M, hb = L + groundRise(yb) * M;
    pos.push(x0 * M, ha, ya * M, x0 * M, hb, yb * M, x1 * M, ha, ya * M, x1 * M, ha, ya * M, x0 * M, hb, yb * M, x1 * M, hb, yb * M);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  const lane = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x9e4a3e, roughness: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  lane.receiveShadow = true;
  return lane;
}
