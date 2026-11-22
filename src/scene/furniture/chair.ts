import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Furniture } from '../../types';
import { M } from '../core';
import { cordTexture, oakMaterial } from '../materials';

// Wishbone chair: the GLB model when /models/wishbone.glb exists, otherwise the procedural stand-in.

export function chair(f: Furniture) {
  const g = new THREE.Group();
  const fallback = wishboneChair(f);
  g.add(fallback);
  void chairModel().then(model => {
    if (!model) return;
    g.remove(fallback);
    g.add(fitModel(model.clone(true), f));
  });
  return g;
}

// A real Wishbone chair model, if one has been placed at public/models/wishbone.glb. Loaded once and cloned per chair.
// CHAIR_MODEL_YAW turns the model so its back faces local -y; adjust it if the downloaded model faces another way.
const CHAIR_MODEL_URL = '/models/wishbone.glb';
const CHAIR_MODEL_YAW = 0;
let chairModelPromise: Promise<THREE.Object3D | null> | null = null;
function chairModel() {
  chairModelPromise ??= new GLTFLoader().loadAsync(CHAIR_MODEL_URL).then(gltf => gltf.scene, () => null);
  return chairModelPromise;
}

// Scale a model to the furniture item's width / depth / height and stand it on the floor, centred.
function fitModel(model: THREE.Object3D, f: Furniture) {
  // holder (offset) > scaler (non-uniform scale in plan axes) > turned (yaw) > model
  const holder = new THREE.Group(), scaler = new THREE.Group(), turned = new THREE.Group();
  turned.rotation.y = CHAIR_MODEL_YAW;
  turned.add(model);
  scaler.add(turned);
  holder.add(scaler);
  const size = new THREE.Box3().setFromObject(holder).getSize(new THREE.Vector3());
  scaler.scale.set((f.width * M) / size.x, (f.height * M) / size.y, (f.depth * M) / size.z);
  const fitted = new THREE.Box3().setFromObject(holder), c = fitted.getCenter(new THREE.Vector3());
  scaler.position.set(-c.x, -fitted.min.y, -c.z);
  holder.traverse(o => { o.castShadow = o.receiveShadow = true; });
  return holder;
}

// Hans Wegner's Wishbone chair (CH24): woven paper-cord seat, straight front legs, back legs that curve up into a
// steam-bent top rail wrapping round the back as armrests, and the Y-shaped back splat. Back on local -y.
function wishboneChair(f: Furniture) {
  const g = new THREE.Group();
  const tint = new THREE.Color(f.color).lerp(new THREE.Color(0xffffff), 0.6);
  const wood = oakMaterial(tint, 0, 0.1, 0.4);
  const cord = new THREE.MeshStandardMaterial({ color: 0xe3d3ad, map: cordTexture(), roughness: 0.95 });
  const hw = f.width / 2, hd = f.depth / 2, top = f.height, seat = 450 - 10;
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x * M, z * M, y * M); // plan x, plan y, height
  const rod = (pts: THREE.Vector3[], r0: number, r1 = r0) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 24, 1, 10, false);
    // Taper the tube radius from r0 at the start to r1 at the end.
    const pos = geo.attributes.position, n = 25, ring = 11;
    for (let i = 0; i < n; i++) {
      const c = curve.getPointAt(i / (n - 1)), r = (r0 + (r1 - r0) * (i / (n - 1))) * M;
      for (let j = 0; j < ring; j++) {
        const k = i * ring + j, p = new THREE.Vector3().fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
        pos.setXYZ(k, p.x, p.y, p.z);
      }
    }
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, wood));
  };

  // Seat: trapezoid, wider at the front, on a frame of rails.
  const fx = hw - 25, bx = hw - 75, fy = hd - 30, by = -hd + 70;
  const seatShape = new THREE.Shape([new THREE.Vector2(-bx * M, -by * M), new THREE.Vector2(bx * M, -by * M), new THREE.Vector2(fx * M, -fy * M), new THREE.Vector2(-fx * M, -fy * M)]);
  const seatMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(seatShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }), cord);
  seatMesh.rotation.x = -Math.PI / 2;
  seatMesh.position.y = (seat - 30) * M;
  g.add(seatMesh);

  // Front legs: straight, slightly tapered, from the floor to just above the seat.
  for (const s of [-1, 1]) rod([v(s * (fx - 5), fy - 5, 0), v(s * (fx - 5), fy - 5, seat + 10)], 15, 19);
  // Back legs: lean back below the seat, then curve forward and up to carry the top rail.
  const railZ = top - 20, armY = -hd + 230;
  for (const s of [-1, 1]) rod([v(s * (bx + 5), by - 40, 0), v(s * (bx + 2), by, seat - 40), v(s * (bx - 5), by - 15, seat + 120), v(s * (bx - 10), by - 25, railZ - 25)], 15, 20);
  // Seat rails under the cord.
  for (const s of [-1, 1]) rod([v(s * (fx - 5), fy - 5, seat - 50), v(s * (bx + 2), by, seat - 50)], 10);
  rod([v(-fx + 5, fy - 5, seat - 50), v(fx - 5, fy - 5, seat - 50)], 10);
  rod([v(-bx, by, seat - 50), v(bx, by, seat - 50)], 10);
  // Stretchers between the legs low down.
  for (const s of [-1, 1]) rod([v(s * (fx - 8), fy - 5, 170), v(s * (bx + 4), by - 25, 170)], 9);

  // Top rail: one bow from armrest to armrest round the back.
  const arc: THREE.Vector3[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = Math.PI * (i / 12);
    arc.push(v(-Math.cos(t) * (bx + 15), by - 25 - Math.sin(t) * 90 + (1 - Math.sin(t)) * (armY - (by - 25)) * 0.35, railZ - Math.sin(t) * 10));
  }
  arc.unshift(v(-(bx + 15), armY, railZ - 25));
  arc.push(v(bx + 15, armY, railZ - 25));
  rod(arc, 13, 13);

  // Y-shaped splat from the back seat rail to the top rail.
  const yShape = new THREE.Shape();
  const sw = 45, fork = 130, spread = 120, H = railZ - 10 - seat;
  yShape.moveTo(-sw / 2 * M, 0);
  yShape.lineTo(sw / 2 * M, 0);
  yShape.lineTo(sw / 2 * M, fork * M);
  yShape.quadraticCurveTo(sw / 2 * M, (fork + 120) * M, (spread + sw / 2) * M, H * M);
  yShape.lineTo((spread - sw / 2) * M, H * M);
  yShape.quadraticCurveTo(0, (fork + 140) * M, (-spread + sw / 2) * M, H * M);
  yShape.lineTo((-spread - sw / 2) * M, H * M);
  yShape.quadraticCurveTo(-sw / 2 * M, (fork + 120) * M, -sw / 2 * M, fork * M);
  yShape.closePath();
  const splat = new THREE.Mesh(new THREE.ExtrudeGeometry(yShape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 10 }), wood);
  splat.position.set(0, seat * M, (by - 10) * M);
  splat.rotation.x = 0.12; // the splat leans back with the top rail
  splat.position.z -= 0.06;
  g.add(splat);

  g.traverse(o => { o.castShadow = o.receiveShadow = true; });
  return g;
}

// Counter stool for the 930 mm island: oak frame, cord seat at 650 mm, footrest ring, low back rail. Back on local -y.
export function barStool(f: Furniture) {
  const g = new THREE.Group();
  const tint = new THREE.Color(f.color).lerp(new THREE.Color(0xffffff), 0.6);
  const wood = oakMaterial(tint, 0, 0.1, 0.4);
  const cord = new THREE.MeshStandardMaterial({ color: 0xe3d3ad, map: cordTexture(), roughness: 0.95 });
  const hw = f.width / 2, hd = f.depth / 2, seat = Math.min(650, f.height - 150), top = f.height;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, z: number, y: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * M, z * M, y * M);
    g.add(m);
    return m;
  };
  const inset = 35, legR = 16;
  const legs = [[-hw + inset, -hd + inset], [hw - inset, -hd + inset], [-hw + inset, hd - inset], [hw - inset, hd - inset]];
  for (const [x, y] of legs) add(new THREE.CylinderGeometry(legR * M, (legR - 3) * M, seat * M, 12), wood, x, seat / 2, y);
  // Footrest rails on all four sides at 300 mm.
  const rail = (len: number, alongX: boolean, x: number, y: number, z: number) => {
    const m = add(new THREE.CylinderGeometry(10 * M, 10 * M, len * M, 10), wood, x, z, y);
    m.rotation.set(alongX ? 0 : Math.PI / 2, 0, alongX ? Math.PI / 2 : 0);
  };
  const sx = 2 * (hw - inset), sy = 2 * (hd - inset);
  rail(sx, true, 0, -hd + inset, 300); rail(sx, true, 0, hd - inset, 300);
  rail(sy, false, -hw + inset, 0, 300); rail(sy, false, hw - inset, 0, 300);
  // Seat.
  add(new THREE.BoxGeometry((f.width - 20) * M, 40 * M, (f.depth - 20) * M), cord, 0, seat + 20, 0);
  // Back: two posts continuing the back legs, and a curved-looking top rail.
  for (const x of [-hw + inset, hw - inset]) add(new THREE.CylinderGeometry(13 * M, 13 * M, (top - seat) * M, 10), wood, x, seat + (top - seat) / 2, -hd + inset);
  add(new THREE.BoxGeometry((f.width - 30) * M, 70 * M, 22 * M), wood, 0, top - 40, -hd + inset);
  g.traverse(o => { o.castShadow = o.receiveShadow = true; });
  return g;
}