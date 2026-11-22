import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import type { Pendant } from '../types';
import { M } from './core';

// Pendant lamp from an OBJ file. The model's own long cord is cut off at the top of the shade and replaced
// with a short stem, so the shade hangs at `bottom`. Paper parts glow faintly when the ceiling lights are on.
const SHADE_MATERIALS = new Set(['white', 'Material__44']);
const BULB_MATERIAL = 'Material__32';
const PENDANT_DIMMER = 0.6;

const cache = new Map<string, Promise<THREE.Group | null>>();
const loadObj = (url: string) => {
  if (!cache.has(url)) cache.set(url, new OBJLoader().loadAsync(url).then(g => g, () => null));
  return cache.get(url)!;
};

// Split a multi-material OBJ mesh into one geometry per material group, keeping only triangles
// whose vertices all satisfy `keep`.
function splitByMaterial(mesh: THREE.Mesh, keep: (name: string, y: number) => boolean) {
  const src = mesh.geometry as THREE.BufferGeometry;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const groups = src.groups.length ? src.groups : [{ start: 0, count: src.attributes.position.count, materialIndex: 0 }];
  const out = new Map<string, number[][]>();
  const pos = src.attributes.position, nor = src.attributes.normal;
  for (const gr of groups) {
    const name = mats[gr.materialIndex ?? 0]?.name ?? '';
    const bucket = out.get(name) ?? [[], []];
    for (let i = gr.start; i < gr.start + gr.count; i += 3) {
      if (![0, 1, 2].every(k => keep(name, pos.getY(i + k)))) continue;
      for (let k = 0; k < 3; k++) {
        bucket[0].push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k));
        if (nor) bucket[1].push(nor.getX(i + k), nor.getY(i + k), nor.getZ(i + k));
      }
    }
    out.set(name, bucket);
  }
  return [...out].map(([name, [p, n]]) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (n.length) geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    else geo.computeVertexNormals();
    return { name, geo };
  });
}

export function buildPendant(p: Pendant, ceiling: number) {
  const g = new THREE.Group();
  const top = p.bottom + p.height;
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x1d1f21, roughness: 0.6 });
  // Ceiling canopy and stem down to the shade.
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(50 * M, 55 * M, 20 * M, 24), cordMat);
  canopy.position.set(p.x * M, (ceiling - 10) * M, p.y * M);
  g.add(canopy);
  if (ceiling - top > 20) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(4 * M, 4 * M, (ceiling - 20 - top) * M, 8), cordMat);
    stem.position.set(p.x * M, ((ceiling - 20 + top) / 2) * M, p.y * M);
    g.add(stem);
  }
  const bulb = new THREE.PointLight(0xffc98a, 1.8 * PENDANT_DIMMER, 5, 2);
  bulb.position.set(p.x * M, (p.bottom + p.height * 0.55) * M, p.y * M);
  bulb.userData.ceilingLight = true;
  g.add(bulb);

  void loadObj(p.model).then(obj => {
    if (!obj) return;
    const shade = new THREE.Group();
    const paper = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.9, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
    const glow = new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.45 * PENDANT_DIMMER, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xffd9a0, emissiveIntensity: 0.4 * PENDANT_DIMMER });
    // The shade's top in model units; anything above it is the long cord.
    let shadeTop = 0;
    obj.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const pos = o.geometry.attributes.position;
      for (const gr of o.geometry.groups.length ? o.geometry.groups : [{ start: 0, count: pos.count, materialIndex: 0 }]) {
        if (!SHADE_MATERIALS.has(mats[gr.materialIndex ?? 0]?.name ?? '')) continue;
        for (let i = gr.start; i < gr.start + gr.count; i++) shadeTop = Math.max(shadeTop, pos.getY(i));
      }
    });
    obj.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const { name, geo } of splitByMaterial(o, (_, y) => y <= shadeTop + 0.005)) {
        if (!geo.attributes.position.count) continue;
        const mat = SHADE_MATERIALS.has(name) ? paper : name === BULB_MATERIAL ? bulbMat : cordMat;
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = false;
        mesh.receiveShadow = SHADE_MATERIALS.has(name);
        shade.add(mesh);
        if (SHADE_MATERIALS.has(name)) {
          const lit = new THREE.Mesh(geo, glow);
          lit.userData.ceilingLight = true;
          lit.visible = bulb.visible;
          shade.add(lit);
        }
      }
    });
    const box = new THREE.Box3().setFromObject(shade), size = box.getSize(new THREE.Vector3());
    shade.scale.set((p.width * M) / size.x, (p.height * M) / size.y, (p.depth * M) / size.z);
    const c = box.getCenter(new THREE.Vector3());
    shade.position.set(p.x * M - c.x * shade.scale.x, p.bottom * M - box.min.y * shade.scale.y, p.y * M - c.z * shade.scale.z);
    g.add(shade);
  });
  return g;
}