import * as THREE from 'three';
import type { WallArt } from '../types';
import { M } from './core';

export function buildWallArt(a: WallArt) {
  const g = new THREE.Group();
  const FT = (a.frameThickness ?? 10) * M;
  const iw = a.width * M, ih = a.height * M;
  const fw = iw + FT * 2, fh = ih + FT * 2;
  const fd = 25 * M; // frame depth
  const cx = a.x * M;
  const cy = (a.bottom + a.height / 2) * M;
  // Offset from wall: painting face sits 5 mm from wall, frame 35 mm deep behind it.
  const wallZ = a.wallY * M;
  const faceZ = wallZ + a.facing * fd;
  const frameColor = a.frameColor ?? 0x1a1a1a;
  const frameMat = new THREE.MeshStandardMaterial({ color: frameColor, roughness: 0.5, metalness: 0.05 });

  // Four frame bars (top, bottom, left, right)
  const bars: [number, number, number, number][] = [
    [fw,   FT,   0,          fh / 2 - FT / 2],
    [fw,   FT,   0,         -fh / 2 + FT / 2],
    [FT,   ih,  -iw / 2 - FT / 2, 0],
    [FT,   ih,   iw / 2 + FT / 2, 0],
  ];
  for (const [bw, bh, ox, oy] of bars) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, fd), frameMat);
    mesh.position.set(cx + ox, cy + oy, faceZ - a.facing * fd / 2);
    mesh.castShadow = true;
    g.add(mesh);
  }

  // Canvas with painting texture
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const canvas = new THREE.Mesh(new THREE.PlaneGeometry(iw, ih), canvasMat);
  canvas.position.set(cx, cy, faceZ - a.facing * 1 * M);
  if (a.facing === -1) canvas.rotation.y = Math.PI;
  canvas.receiveShadow = true;
  g.add(canvas);

  new THREE.TextureLoader().load(a.imageUrl, tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    canvasMat.map = tex;
    canvasMat.needsUpdate = true;
  });

  return g;
}
