import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Furniture } from '../../types';
import { LITE_LIGHTS, M } from '../core';

// Local frame as elsewhere: mm footprint centred on the origin, the back (wall side) on -y, height up from the floor.
function kit() {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, z: number, y: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x * M, z * M, y * M);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // Box from x0..x1, y0..y1 (plan), z0..z1 (height), optionally rounded.
  const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, mat: THREE.Material, r = 0) => {
    const w = (x1 - x0) * M, d = (y1 - y0) * M, h = (z1 - z0) * M;
    const geo = r > 0 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(r * M, w / 2, d / 2, h / 2)) : new THREE.BoxGeometry(w, h, d);
    return add(geo, mat, (x0 + x1) / 2, (z0 + z1) / 2, (y0 + y1) / 2);
  };
  return { g, add, box };
}

// Electric sit-stand desk: white top on a white T-leg frame, set to sitting height (f.height is the top surface).
// Black motor housing by the left leg and a black control panel under the front right corner.
export function standingDesk(f: Furniture) {
  const { g, add, box } = kit();
  g.name = 'standing-desk';
  const hw = f.width / 2, hd = f.depth / 2, top = f.height;
  const white = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.5 });
  const frame = new THREE.MeshStandardMaterial({ color: 0xf1f1ef, roughness: 0.45, metalness: 0.15 });
  const black = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.5 });

  const TOP_T = 25, RAIL_H = 40, COL = 65, FOOT_H = 35;
  box(-hw, -hd, hw, hd, top - TOP_T, top, white, 4);
  const legX = hw - 110;
  for (const s of [-1, 1]) {
    const x = s * legX;
    // Foot along the depth, a little shorter than the top.
    box(x - 35, -hd + 40, x + 35, hd - 40, 0, FOOT_H, frame, 12);
    // Lower (wide) and upper (narrow) telescoping column, set slightly behind centre.
    box(x - COL / 2, -40 - COL / 2, x + COL / 2, -40 + COL / 2, FOOT_H, 420, frame, 4);
    box(x - COL / 2 + 6, -40 - COL / 2 + 6, x + COL / 2 - 6, -40 + COL / 2 - 6, 420, top - TOP_T - RAIL_H, frame, 3);
    // Side bracket under the top.
    box(x - 30, -hd + 50, x + 30, hd - 50, top - TOP_T - RAIL_H, top - TOP_T, frame);
  }
  // Cross rail between the legs.
  box(-legX, -60, legX, -20, top - TOP_T - RAIL_H, top - TOP_T, frame);
  // Motor housing (black cylinder) just inside the left leg.
  const motor = add(new THREE.CylinderGeometry(35 * M, 35 * M, 110 * M, 20), black, -legX + 90, top - TOP_T - 55, -40);
  motor.name = 'desk-motor';
  // Control panel under the front edge, right side.
  box(hw - 260, hd - 70, hw - 110, hd + 5, top - TOP_T - 28, top - TOP_T, black, 6);
  return g;
}

// Swivel office chair in beige leather on a beige five-star base with castors (IKEA ALEFJÄLL proportions:
// 63 cm wide over the arms, seat 48 cm wide at 45–56 cm, back to 81–96 cm). Back on -y, facing +y.
export function officeChair(f: Furniture) {
  const { g, add, box } = kit();
  g.name = 'office-chair';
  const leather = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.55 });
  const frame = new THREE.MeshStandardMaterial({ color: 0xd9d2c1, roughness: 0.45, metalness: 0.2 });
  const castor = new THREE.MeshStandardMaterial({ color: 0x6f6a62, roughness: 0.6 });

  const R = Math.min(f.width, f.depth) / 2 - 25; // base reach
  const SEAT = 480, SEAT_W = 480, SEAT_D = 470, CUSHION = 90;
  // Five-star base with castors.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 2;
    const arm = add(new THREE.BoxGeometry(R * M, 30 * M, 45 * M), frame, Math.cos(a) * R / 2, 75, Math.sin(a) * R / 2);
    arm.rotation.y = -a;
    const wheel = add(new THREE.CylinderGeometry(25 * M, 25 * M, 30 * M, 14), castor, Math.cos(a) * R, 25, Math.sin(a) * R);
    wheel.rotation.x = Math.PI / 2;
    wheel.rotation.z = a;
  }
  add(new THREE.CylinderGeometry(45 * M, 55 * M, 40 * M, 20), frame, 0, 90, 0);
  // Gas lift and seat mechanism.
  add(new THREE.CylinderGeometry(25 * M, 25 * M, (SEAT - CUSHION - 130) * M, 16), frame, 0, 110 + (SEAT - CUSHION - 130) / 2, 0);
  box(-120, -140, 120, 140, SEAT - CUSHION - 40, SEAT - CUSHION, frame, 8);
  // Seat cushion, slightly forward of the column.
  const sy0 = -SEAT_D / 2 + 30;
  box(-SEAT_W / 2, sy0, SEAT_W / 2, sy0 + SEAT_D, SEAT - CUSHION, SEAT, leather, 40);
  // Back: tilted pad on two short uprights.
  const back = new THREE.Group();
  const backW = 460, backH = 380, backT = 70;
  const pad = new THREE.Mesh(new RoundedBoxGeometry(backW * M, backH * M, backT * M, 3, 30 * M), leather);
  pad.castShadow = pad.receiveShadow = true;
  pad.position.set(0, backH / 2 * M, 0);
  back.add(pad);
  back.position.set(0, (SEAT + 70) * M, (sy0 - backT / 2 + 10) * M);
  back.rotation.x = -0.24; // ~104° to the seat
  g.add(back);
  box(-80, sy0 - 50, 80, sy0 - 20, SEAT - CUSHION - 20, SEAT + 120, frame);
  // Armrests: pads on bent tubes from the seat mechanism.
  const armX = f.width / 2 - 45, ARM = 690;
  for (const s of [-1, 1]) {
    box(s * armX - 35, sy0 - 10, s * armX + 35, sy0 + 260, ARM - 40, ARM, leather, 18);
    box(s * armX - 12, sy0 + 200, s * armX + 12, sy0 + 225, SEAT - CUSHION - 30, ARM - 40, frame, 6);
    box(s * armX - 12, sy0, s * armX + 12, sy0 + 25, SEAT, ARM - 40, frame, 6);
    box(Math.min(s * armX, s * 120), sy0 + 200, Math.max(s * armX, s * 120), sy0 + 225, SEAT - CUSHION - 40, SEAT - CUSHION - 20, frame, 6);
  }
  return g;
}

// Dell 27" monitor (U-series): 612 × 189 mm footprint with its stand, 536 mm tall at the highest stand position.
// Thin black-bezel panel, silver back, square silver column on a flat silver base. Screen faces +y.
export function monitor(f: Furniture) {
  const { g, box } = kit();
  g.name = 'monitor';
  const silver = new THREE.MeshStandardMaterial({ color: 0xc9cacc, roughness: 0.35, metalness: 0.6 });
  const back = new THREE.MeshStandardMaterial({ color: 0xdcdcdc, roughness: 0.5, metalness: 0.2 });
  const bezel = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.4 });
  const screen = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.12, metalness: 0.1 });
  const hw = f.width / 2, hd = f.depth / 2, H = f.height;
  const PANEL_H = 362, PANEL_T = 18, BACK_T = 32;
  // Base plate and column, set towards the back.
  box(-120, -hd, 120, hd, 0, 12, silver, 4);
  box(-28, -hd + 20, 28, -hd + 60, 12, H - 140, silver, 6);
  // Panel: front at the middle of the footprint, bulging silver back behind it.
  const py = 10;
  box(-hw, py - PANEL_T, hw, py, H - PANEL_H, H, bezel, 4);
  box(-hw + 6, py - 1, hw - 6, py + 0.5, H - PANEL_H + 6, H - 6, screen);
  box(-hw + 40, py - PANEL_T - BACK_T, hw - 40, py - PANEL_T, H - PANEL_H + 40, H - 30, back, 14);
  // Arm from the column into the back of the panel.
  box(-40, -hd + 40, 40, py - PANEL_T - BACK_T + 2, H - 200, H - 150, silver, 4);
  return g;
}

// Apple Magic Keyboard, white keys on a silver aluminium wedge (279 × 115 mm, rising to the back).
export function keyboard(f: Furniture) {
  const { g, box } = kit();
  g.name = 'keyboard';
  const alu = new THREE.MeshStandardMaterial({ color: 0xd8d9db, roughness: 0.35, metalness: 0.55 });
  const key = new THREE.MeshStandardMaterial({ color: 0xf7f7f5, roughness: 0.6 });
  const hw = f.width / 2, hd = f.depth / 2;
  // Wedge as a stack: thinner at the front (+y), thicker at the back (-y).
  const steps = 4;
  for (let i = 0; i < steps; i++) {
    const y0 = -hd + (i * f.depth) / steps, y1 = -hd + ((i + 1) * f.depth) / steps;
    box(-hw, y0, hw, y1, 0, f.height - 4 - (i * (f.height - 8)) / steps, alu, 2);
  }
  // Touch devices: one flat white key surface instead of ~80 separate key meshes (fewer draw calls).
  if (LITE_LIGHTS) {
    box(-hw + 8, -hd + 8, hw - 8, hd - 8, 2, f.height - 2, key, 1.5);
    return g;
  }
  // Six rows of keys; the bottom row has a wide space bar.
  const rows = 6, pad = 8, rowD = (f.depth - 2 * pad) / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = -hd + pad + r * rowD + 1.5, y1 = y0 + rowD - 3;
    const z = f.height - 4 - (((y0 + hd) / f.depth) * (f.height - 8)) + 1.5;
    const keys = r === 0 ? 14 : 13;
    const kw = (f.width - 2 * pad) / keys;
    for (let k = 0; k < keys; k++) {
      if (r === rows - 1 && k > 3 && k < 9) { if (k === 4) box(-hw + pad + 4 * kw + 1.5, y0, -hw + pad + 9 * kw - 1.5, y1, z - 1, z + (r === 0 ? 1 : 2), key, 1.5); continue; }
      box(-hw + pad + k * kw + 1.5, y0, -hw + pad + (k + 1) * kw - 1.5, y1, z - 1, z + (r === 0 ? 1 : 2), key, 1.5);
    }
  }
  return g;
}

// Brightness of the Nigiri lantern and the Matin lamp (1 = full).
const LAMP_DIMMER = 0.5;

// Paper lantern texture: warm white with fine horizontal ribs (v runs bottom → top on the side faces).
let ribTexture: THREE.CanvasTexture | null = null;
function ribs() {
  if (ribTexture) return ribTexture;
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f6f3ec';
  x.fillRect(0, 0, 4, 512);
  x.fillStyle = 'rgba(150, 140, 120, 0.45)';
  for (let y = 0; y < 512; y += 9) x.fillRect(0, y, 4, 2);
  ribTexture = new THREE.CanvasTexture(c);
  ribTexture.colorSpace = THREE.SRGBColorSpace;
  return ribTexture;
}

// kimu Nigiri floor lamp: 40 × 40 × 70 cm. A square rice-paper lantern with large rounded corners hangs in a
// thin black steel frame: legs 24.5 cm apart across the front (x) and 40 cm deep (y), a cross-braced square near
// the floor and a curved black roof plate spanning the depth. The bulb inside is a ceiling-light-switched lamp.
export function floorLamp(f: Furniture) {
  const { g, add, box } = kit();
  g.name = 'nigiri-floor-lamp';
  const steel = new THREE.MeshStandardMaterial({ color: 0x1b1b1a, roughness: 0.55, metalness: 0.4 });
  const H = f.height, hd = f.depth / 2, fx = 122, BAR = 8;
  const ROOF_END = H - 80; // roof plate meets the legs here; its crown is at H

  for (const sx of [-1, 1]) for (const sy of [-1, 1])
    box(sx * fx - BAR / 2, sy * (hd - BAR / 2) - BAR / 2, sx * fx + BAR / 2, sy * (hd - BAR / 2) + BAR / 2, 0, ROOF_END, steel);
  // Low cross-bracing, 8 cm up, on all four sides.
  for (const sy of [-1, 1]) box(-fx, sy * (hd - BAR / 2) - BAR / 2, fx, sy * (hd - BAR / 2) + BAR / 2, 75, 75 + BAR, steel);
  for (const sx of [-1, 1]) box(sx * fx - BAR / 2, -hd, sx * fx + BAR / 2, hd, 75, 75 + BAR, steel);

  // Curved roof plate: a slice of a cylinder (axis along x), chord = depth, rise = H − ROOF_END.
  const rise = H - ROOF_END, R = (hd * hd + rise * rise) / (2 * rise), half = Math.asin(hd / R);
  const roofGeo = new THREE.CylinderGeometry(R * M, R * M, (2 * fx + 20) * M, 32, 1, true, -half, 2 * half);
  const roof = add(roofGeo, new THREE.MeshStandardMaterial({ color: 0x1b1b1a, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), 0, H - R, 0);
  roof.rotation.set(0, 0, Math.PI / 2);
  roof.rotateY(Math.PI / 2);

  // Lantern: a square paper box with large rounded corners, 20–65 cm up. Rice paper lets light through,
  // so it is drawn slightly see-through and lit from inside by a glow box and a warm point light.
  const BOT = 200, TOP = 650, W = Math.min(f.width, f.depth) - 4, CORNER = 110;
  const shadeGeo = new RoundedBoxGeometry(W * M, (TOP - BOT) * M, W * M, 6, CORNER * M);
  const tex = ribs().clone();
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  const paper = new THREE.MeshStandardMaterial({
    map: tex, color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide,
    transparent: true, opacity: 0.82, depthWrite: false,
  });
  const shade = add(shadeGeo, paper, 0, (BOT + TOP) / 2, 0);
  shade.castShadow = false; // translucent paper: let the lamp light the room
  shade.receiveShadow = true;

  const glow = add(
    new RoundedBoxGeometry((W - 16) * M, (TOP - BOT - 16) * M, (W - 16) * M, 6, (CORNER - 8) * M),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a0).multiplyScalar(LAMP_DIMMER), transparent: true, opacity: 0.7, side: THREE.BackSide }),
    0, (BOT + TOP) / 2, 0,
  );
  glow.castShadow = glow.receiveShadow = false;
  glow.userData.ceilingLight = true;
  const bulb = new THREE.PointLight(0xffc98a, 1.2 * LAMP_DIMMER, 4, 2);
  bulb.position.set(0, ((BOT + TOP) / 2) * M, 0);
  bulb.userData.ceilingLight = true;
  if (!LITE_LIGHTS) g.add(bulb);
  return g;
}

// HAY Matin table lamp (Inga Sempé), bright red; size from f (the 380 is 38 × 38 × 52 cm). A pleated cotton cone shade with a small
// black cap on twin brass rods, rising from the middle of the back edge of a square brass wire base centred under the shade with a black grip bar.
// The bulb under the shade is switched with the room lights.
export function tableLamp(f: Furniture) {
  const { g, add, box } = kit();
  g.name = 'matin-table-lamp';
  const brass = new THREE.MeshStandardMaterial({ color: 0xc9a85a, roughness: 0.3, metalness: 0.85 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.6 });
  const H = f.height, R = Math.min(f.width, f.depth) / 2, SHADE_H = Math.round(H * 0.32), ROD = 4;

  // Square wire base centred under the shade. The stem rises straight up from the middle of its back edge and
  // meets the shade off-centre; the black grip runs along the front edge.
  const B = R * 0.75;
  const bx0 = -B, bx1 = B, by0 = -B, by1 = B, stemY = -B + ROD / 2;
  for (const [x0, y0, x1, y1] of [[bx0, by0, bx1, by0 + ROD], [bx0, by1 - ROD, bx1, by1], [bx0, by0, bx0 + ROD, by1], [bx1 - ROD, by0, bx1, by1]])
    box(x0, y0, x1, y1, 0, ROD, brass);
  box(bx0 + 10, by1 - 7, bx1 - 10, by1 + 7, 0, 14, black, 6);
  // Twin rods with the black switch sleeve at the bottom.
  for (const d of [-6, 6]) box(d - ROD / 2, stemY - ROD / 2, d + ROD / 2, stemY + ROD / 2, 0, H - 40, brass);
  box(-14, stemY - 9, 14, stemY + 9, 0, 110, black, 4);

  // Pleated cone: alternate rim points in and out, and up and down, for the folded edge.
  const N = 56;
  const geo = new THREE.ConeGeometry(R * M, SHADE_H * M, N, 1, true);
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y > 0) continue; // apex
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const k = Math.round(((a + Math.PI) / (2 * Math.PI)) * N) % 2;
    const r = (k ? R : R * 0.93) * M;
    pos.setXYZ(i, Math.cos(a) * r, y + (k ? -12 : 6) * M, Math.sin(a) * r);
  }
  geo.computeVertexNormals();
  const cotton = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.85, side: THREE.DoubleSide, flatShading: true });
  const shade = add(geo, cotton, 0, H - SHADE_H / 2 - 18, 0);
  shade.castShadow = true;
  // Black cap on top.
  add(new THREE.ConeGeometry(26 * M, 22 * M, 24), black, 0, H - 11, 0);
  // Warm glow inside the shade and a light below it.
  const glow = add(new THREE.CircleGeometry(R * 0.55 * M, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd6a8).multiplyScalar(LAMP_DIMMER), side: THREE.DoubleSide }), 0, H - SHADE_H - 5, 0);
  glow.rotation.x = Math.PI / 2;
  glow.castShadow = glow.receiveShadow = false;
  glow.userData.ceilingLight = true;
  const bulb = new THREE.PointLight(0xffc58a, 0.8 * LAMP_DIMMER, 3, 2);
  bulb.position.set(0, (H - SHADE_H - 20) * M, 0);
  bulb.userData.ceilingLight = true;
  if (!LITE_LIGHTS) g.add(bulb);
  return g;
}

// BenQ ScreenBar monitor light: a 45 cm Ø3 cm LED bar clipped over the top of the monitor, with a clamp reaching
// 9 cm back and a Ø6.2 × 3.7 cm counterweight hanging behind the screen. Local origin: front face of the screen at
// its top edge (y = 0, height 0); the bar sits just in front and above, the LEDs aimed straight down at the desk.
export function screenBar(f: Furniture) {
  const { g, add, box } = kit();
  g.name = 'screenbar';
  const body = new THREE.MeshStandardMaterial({ color: 0x2a2b2d, roughness: 0.4, metalness: 0.5 });
  const L = f.width, BAR_R = 15, barY = BAR_R - 5, barZ = BAR_R + 4;
  const bar = add(new THREE.CylinderGeometry(BAR_R * M, BAR_R * M, L * M, 24), body, 0, barZ, barY);
  bar.rotation.z = Math.PI / 2;
  // Warm-white LED strip on the underside.
  const strip = add(new THREE.BoxGeometry((L - 30) * M, 1 * M, 8 * M),
    new THREE.MeshStandardMaterial({ color: 0xfff4e0, emissive: 0xfff0d6, emissiveIntensity: 12 }), 0, barZ - BAR_R + 0.5, barY + 4);
  strip.castShadow = false;
  strip.userData.ceilingLight = true;
  // Clamp: plate over the screen top back to the counterweight, which hangs behind the screen.
  // Behind the screen's bulging back (which ends ~50 mm behind the screen front).
  const backY = -82;
  box(-18, backY, 18, barY, 0, 4, body, 2);
  const weight = add(new THREE.CylinderGeometry(31 * M, 31 * M, 37 * M, 24), body, 0, -31, backY);
  weight.rotation.z = Math.PI / 2;
  // Down-light onto the desk in front of the screen.
  const light = new THREE.RectAreaLight(0xfff1dc, 90, (L - 30) * M, 20 * M);
  light.position.set(0, (barZ - BAR_R - 1) * M, (barY + 4) * M);
  light.lookAt(0, -1, (barY + 4) * M); // straight down onto the desk
  light.userData.ceilingLight = true;
  if (!LITE_LIGHTS) g.add(light);
  return g;
}

// Wall-mounted shelving (IKEA metal system, white): 3 bays of 80 × 40 cm metal shelves on 4 uprights hung from a
// top rail; 242 cm wide and 100.5 cm tall. Shelves: top and middle rows across all bays, a bottom row in the two
// right bays only (seen from the room). Back on the wall (-y), height from the bottom of the uprights. A few books.
export function wallShelf(f: Furniture) {
  const { g, box } = kit();
  g.name = 'wall-shelf';
  const white = new THREE.MeshStandardMaterial({ color: 0xf2f2f0, roughness: 0.45, metalness: 0.25 });
  const hw = f.width / 2, hd = f.depth / 2, H = f.height;
  const BAY = (f.width - 20) / 3, UP_W = 20, UP_D = 15, RAIL_H = 30, SHELF_T = 18;
  const xs = [0, 1, 2, 3].map(i => -hw + 10 + i * BAY);
  // Top rail and uprights against the wall.
  box(-hw, -hd, hw, -hd + UP_D, H - RAIL_H, H, white);
  for (const x of xs) box(x - UP_W / 2, -hd, x + UP_W / 2, -hd + UP_D, 0, H - RAIL_H, white);

  // Shelf rows (top surface height) and the bays each row spans.
  const rows: [number, number[]][] = [[H - 75, [0, 1, 2]], [H - 530, [0, 1, 2]], [H - 840, [1, 2]]];
  const shelfAt = (bay: number, z: number) => {
    const x0 = xs[bay] + UP_W / 2 + 2, x1 = xs[bay + 1] - UP_W / 2 - 2;
    box(x0, -hd + UP_D, x1, hd, z - SHELF_T, z, white, 2);
    box(x0, hd - 6, x1, hd, z - SHELF_T - 22, z, white); // folded front lip
  };
  for (const [z, bays] of rows) {
    for (const b of bays) shelfAt(b, z);
    // Brackets under the shelf at each upright the row touches.
    const ups = new Set(bays.flatMap(b => [b, b + 1]));
    for (const u of ups) box(xs[u] - 3, -hd + UP_D, xs[u] + 3, hd - 30, z - SHELF_T - 60, z - SHELF_T, white);
  }

  // Books: deterministic pseudo-random spines, standing in groups, plus one lying stack.
  const colors = [0x2f4a5c, 0xb24a3a, 0xe8e1d1, 0x6b7f5e, 0x1f1f1f, 0xc9a66b, 0x8a5a7a, 0x4f6d8f, 0xd8d0c0];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const mats = colors.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  const standing = (x0: number, z: number, n: number) => {
    let x = x0;
    for (let i = 0; i < n; i++) {
      const t = 18 + rnd() * 25, h = 190 + rnd() * 90, d = 140 + rnd() * 70;
      box(x, -hd + UP_D + 20, x + t, -hd + UP_D + 20 + d, z, z + h, mats[Math.floor(rnd() * mats.length)], 2);
      x += t + 1;
    }
    return x;
  };
  const lying = (x0: number, z: number, n: number) => {
    let zz = z;
    for (let i = 0; i < n; i++) {
      const t = 20 + rnd() * 20, w = 200 + rnd() * 60, d = 150 + rnd() * 60;
      box(x0, -hd + UP_D + 30, x0 + w, -hd + UP_D + 30 + d, zz, zz + t, mats[Math.floor(rnd() * mats.length)], 2);
      zz += t;
    }
  };
  const [top, mid] = [rows[0][0], rows[1][0]];
  standing(xs[0] + 40, top, 9);
  lying(xs[1] + 60, top, 4);
  standing(xs[2] + 380, top, 7);
  standing(xs[0] + 300, mid, 6);
  standing(xs[1] + 30, mid, 12);
  lying(xs[2] + 450, mid, 3);
  return g;
}

// Low cabinet row: f.width / 600 white units (60 × 40 × 64 cm each) side by side on the floor, one flat
// push-open door per unit, no handles. Back on the wall (-y), doors on +y.
export function lowCabinets(f: Furniture) {
  const { g, box } = kit();
  g.name = 'low-cabinets';
  const white = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.6 });
  const hw = f.width / 2, hd = f.depth / 2, H = f.height, DOOR = 18, GAP = 3;
  box(-hw, -hd, hw, hd - DOOR, 0, H, white);
  const n = Math.max(1, Math.round(f.width / 600)), w = f.width / n;
  for (let i = 0; i < n; i++) {
    const x0 = -hw + i * w;
    box(x0 + GAP / 2, hd - DOOR, x0 + w - GAP / 2, hd, GAP / 2, H - GAP / 2, white, 2);
  }
  return g;
}

// Ceramic vase, turned from a profile: 'bottle' is tall with a narrow neck, 'round' a low wide bowl-belly.
export function vase(f: Furniture) {
  const g = new THREE.Group();
  g.name = `vase-${f.vaseShape ?? 'bottle'}`;
  const R = Math.min(f.width, f.depth) / 2, H = f.height;
  // [radius share, height share] from foot to lip.
  const shapes: Record<'bottle' | 'round', [number, number][]> = {
    bottle: [[0, 0], [0.62, 0], [0.8, 0.08], [1, 0.32], [0.95, 0.55], [0.55, 0.72], [0.3, 0.82], [0.28, 0.95], [0.36, 1], [0.3, 1]],
    round: [[0, 0], [0.55, 0], [0.85, 0.12], [1, 0.42], [0.92, 0.7], [0.62, 0.9], [0.5, 0.97], [0.56, 1], [0.48, 1]],
  };
  const pts = shapes[f.vaseShape ?? 'bottle'].map(([r, h]) => new THREE.Vector2(r * R * M, h * H * M));
  const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.75, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  return g;
}
