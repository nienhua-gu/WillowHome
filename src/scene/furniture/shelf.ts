import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import type { Furniture } from '../../types';
import { M } from '../core';
import { oakMaterial } from '../materials';

RectAreaLightUniformsLib.init();

// Floating oak shelf with a routed underside channel, recessed diffuser, and continuous light.
export function shelf(f: Furniture) {
  const g = new THREE.Group();
  const hw = f.width / 2, hd = f.depth / 2;
  const wood = oakMaterial(new THREE.Color(f.color).lerp(new THREE.Color(0xffffff), 0.6), 0, 0.15, 1);
  const channelX = -hw + 60;
  const channelLength = f.depth - 80;
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry((x1 - x0) * M, (z1 - z0) * M, (y1 - y0) * M), material);
    mesh.position.set((x0 + x1) / 2 * M, (z0 + z1) / 2 * M, (y0 + y1) / 2 * M);
    g.add(mesh);
    return mesh;
  };
  box(-hw, hw, -hd, hd, 6, f.height, wood);
  box(-hw, channelX - 8, -hd, hd, 0, 6, wood);
  box(channelX + 8, hw, -hd, hd, 0, 6, wood);
  box(channelX - 8, channelX + 8, -hd, -channelLength / 2, 0, 6, wood);
  box(channelX - 8, channelX + 8, channelLength / 2, hd, 0, 6, wood);
  const aluminium = new THREE.MeshStandardMaterial({ color: 0xa8a8a4, metalness: 0.6, roughness: 0.4 });
  box(channelX - 8, channelX + 8, -channelLength / 2, channelLength / 2, 4, 6, aluminium);
  const diffuser = box(channelX - 6, channelX + 6, -channelLength / 2, channelLength / 2, 2, 4,
    new THREE.MeshStandardMaterial({ color: 0xffefd7, emissive: 0xffcf91, emissiveIntensity: 1.1 }));
  diffuser.userData.ceilingLight = true;
  const light = new THREE.RectAreaLight(0xffd29a, 40, channelLength * M, 12 * M);
  light.position.set(channelX * M, 1.5 * M, 0);
  // Local -Z points down, with the long axis along the shelf.
  light.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0),
  ));
  light.userData.ceilingLight = true;
  g.add(light);
  return g;
}