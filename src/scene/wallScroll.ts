import * as THREE from 'three';
import type { WallScroll } from '../types';
import { M } from './core';

// Chinese hanging scroll: brocade mounting with a blank paper panel, a hanging rod on top and a roller with dark end caps below.
export function buildWallScroll(a: WallScroll) {
  const g = new THREE.Group();
  const w = a.width * M, h = a.height * M;
  const cx = a.x * M, cy = (a.bottom + a.height / 2) * M;
  const wallZ = a.wallY * M;
  const sign = a.facing; // +1: the wall faces larger plan-y; -1: smaller
  const at = (depthMm: number) => wallZ + sign * depthMm * M;
  const face = (mesh: THREE.Mesh) => { if (sign === -1) mesh.rotation.y = Math.PI; return mesh; };

  // Brocade: mirrored tiling hides the seams of the small photo crop. One tile spans the scroll's width.
  const tileH = a.width * 0.4; // texture is 300 x 120 px
  const brocade = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
  new THREE.TextureLoader().load(a.textureUrl, tex => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.MirroredRepeatWrapping;
    tex.repeat.set(1, a.height / tileH);
    tex.anisotropy = 8;
    brocade.map = tex;
    brocade.needsUpdate = true;
  });
  const cloth = face(new THREE.Mesh(new THREE.PlaneGeometry(w, h), brocade));
  cloth.position.set(cx, cy, at(14));
  cloth.receiveShadow = true;
  g.add(cloth);

  // Blank paper panel, proportioned like a classic scroll: wide side borders, deep top mount, shorter bottom mount.
  const pw = a.width * 0.84, ph = a.height - 400, pTop = 240; // paper = scroll height - 40 cm of mounting (24 cm above, 16 cm below)
  const paper = face(new THREE.Mesh(new THREE.PlaneGeometry(pw * M, ph * M),
    new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.95 })));
  paper.position.set(cx, (a.bottom + a.height - pTop - ph / 2) * M, at(15));
  paper.receiveShadow = true;
  g.add(paper);

  // Calligraphy, centred on the paper at 94% of its height; the image's own background matches the paper.
  if (a.writingUrl) {
    const writing = face(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })));
    writing.visible = false;
    writing.position.set(cx + (a.writingDx ?? 0) * M, paper.position.y, at(16));
    writing.receiveShadow = true;
    g.add(writing);
    new THREE.TextureLoader().load(a.writingUrl, tex => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const hh = ph * 0.94, ww = Math.min(pw, hh * tex.image.width / tex.image.height);
      writing.scale.set(ww * M, hh * M, 1);
      (writing.material as THREE.MeshStandardMaterial).map = tex;
      (writing.material as THREE.MeshStandardMaterial).needsUpdate = true;
      writing.visible = true;
    });
  }

  // Top rod (flat) and bottom roller (round, with dark caps sticking out).
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.6 });
  const cap = new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 0.4 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 14 * M, 12 * M), wood);
  top.position.set(cx, (a.bottom + a.height) * M + 7 * M, at(14));
  const rollerLen = (a.width + 50) * M, rollerR = 14 * M;
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(rollerR, rollerR, w, 20), wood);
  roller.rotation.z = Math.PI / 2;
  roller.position.set(cx, a.bottom * M - rollerR * 0.6, at(14 + 6));
  g.add(top, roller);
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.CylinderGeometry(rollerR * 1.15, rollerR * 1.15, (rollerLen - w) / 2, 20), cap);
    end.rotation.z = Math.PI / 2;
    end.position.set(cx + s * (w / 2 + (rollerLen - w) / 4), roller.position.y, roller.position.z);
    g.add(end);
  }

  // Hanging cord from the rod up to a nail.
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x6b2d2a, roughness: 0.8 });
  const nailY = (a.bottom + a.height) * M + 90 * M;
  for (const s of [-1, 1]) {
    const len = Math.hypot(w * 0.4, 90 * M);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(1.2 * M, 1.2 * M, len, 6), cordMat);
    cord.position.set(cx + s * w * 0.2, (a.bottom + a.height) * M + 45 * M, at(14));
    cord.rotation.z = -s * Math.atan2(w * 0.4, 90 * M);
    g.add(cord);
  }
  const nail = new THREE.Mesh(new THREE.SphereGeometry(4 * M, 8, 8), cap);
  nail.position.set(cx, nailY, at(8));
  g.add(nail);

  g.traverse(o => { if (o instanceof THREE.Mesh && o !== cloth && o !== paper && o.position.z !== at(16)) o.castShadow = true; });
  return g;
}
