import * as THREE from 'three';
import { M } from './core';

// Local +z faces the room. The back sits at -10 mm, matching the wall-mount
// offset in unit.ts. Builders return unpositioned models in metres.
function roundedRect(width: number, height: number, radius: number) {
  const x = -width / 2 * M, y = -height / 2 * M;
  const w = width * M, h = height * M, r = radius * M;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function solid(shape: THREE.Shape, depth: number, material: THREE.Material, z: number) {
  const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
    depth: depth * M, bevelEnabled: true, bevelSize: 0.6 * M,
    bevelThickness: 0.6 * M, bevelSegments: 2, steps: 1, curveSegments: 16,
  }), material);
  mesh.position.z = z * M;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function materials(finish: 'grey' | 'lightGrey' = 'grey') {
  const light = finish === 'lightGrey';
  return {
    plastic: new THREE.MeshStandardMaterial({ color: light ? 0xcdd0d3 : 0x646a70, roughness: 0.55 }),
    insert: new THREE.MeshStandardMaterial({ color: light ? 0xe0e2e4 : 0x7c8288, roughness: 0.6 }),
    seam: new THREE.MeshStandardMaterial({ color: light ? 0x555d63 : 0x292e33, roughness: 0.85 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x030404, roughness: 0.95 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb8bac0, metalness: 0.85, roughness: 0.28 }),
  };
}

function base(width: number, mat: ReturnType<typeof materials>) {
  const g = new THREE.Group();
  g.add(solid(roundedRect(width - 2, 82, 5), 1.4, mat.seam, -9.4));
  return g;
}

// Generic single RJ45 jack; no cable category or brand is implied.
export function buildNetworkOutletModel() {
  const mat = materials();
  const g = base(84, mat);
  g.name = 'network-outlet';
  const portCutout = () => {
    const hole = new THREE.Path();
    hole.setFromPoints(roundedRect(18, 16, 1).getPoints().map(p => new THREE.Vector2(p.x, p.y - 5 * M)));
    return hole;
  };
  const plate = roundedRect(84, 84, 5);
  plate.holes.push(portCutout());
  g.add(solid(plate, 10, mat.plastic, -7));
  const insert = roundedRect(56, 56, 2);
  insert.holes.push(portCutout());
  g.add(solid(insert, 2, mat.insert, 3.8));

  const jack = new THREE.Group();
  jack.name = 'rj45-jack';
  jack.position.y = -5 * M;
  // The lower step is the plug's retaining-clip notch.
  const opening = new THREE.Path();
  opening.setFromPoints([
    [-6, 5], [6, 5], [6, -2], [3, -2],
    [3, -5], [-3, -5], [-3, -2], [-6, -2], [-6, 5],
  ].map(([x, y]) => new THREE.Vector2(x * M, y * M)));
  const shield = roundedRect(18, 16, 1);
  shield.holes.push(opening);
  const shell = solid(shield, 8, mat.metal, -1);
  shell.name = 'rj45-shield';
  jack.add(shell);
  const cavity = new THREE.Mesh(new THREE.BoxGeometry(14 * M, 12 * M, 1 * M), mat.dark);
  cavity.position.z = -5 * M;
  cavity.name = 'rj45-cavity';
  jack.add(cavity);
  const gold = new THREE.MeshStandardMaterial({ color: 0xc9a55b, metalness: 0.8, roughness: 0.3 });
  const contactGeometry = new THREE.BoxGeometry(0.35 * M, 3 * M, 0.4 * M);
  for (let i = 0; i < 8; i++) {
    const contact = new THREE.Mesh(contactGeometry, gold);
    contact.name = `rj45-contact-${i + 1}`;
    contact.position.set((i - 3.5) * 1.05 * M, 2.5 * M, 2 * M);
    contact.rotation.x = -0.2;
    jack.add(contact);
  }
  g.add(jack);
  const tag = solid(roundedRect(38, 10, 1), 0.8,
    new THREE.MeshStandardMaterial({ color: 0xcdd0d3, roughness: 0.7 }), 6.5);
  tag.position.y = 18 * M;
  g.add(tag);
  frontLabel(g, 'DATA', 28, 7, 0, 18, 8);
  frontLabel(g, 'RJ45', 24, 7, 0, -23, 6.5, '#e4e8e9');
  return g;
}

function label(text: string, width: number, height: number, color: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.font = '500 132px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 104, 500);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width * M, height * M),
    new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.65, depthWrite: false }),
  );
  mesh.name = `label-${text}`;
  return mesh;
}

function controllerBody(name: string, size: number, mat: ReturnType<typeof materials>) {
  const g = new THREE.Group();
  g.name = name;
  g.add(solid(roundedRect(size - 3, size - 3, 5), 2, mat.seam, -9.4));
  g.add(solid(roundedRect(size, size, 6), 21, mat.plastic, -7));
  return g;
}

function frontLabel(g: THREE.Group, text: string, width: number, height: number, x: number, y: number, z: number, color = '#30373b') {
  const mesh = label(text, width, height, color);
  mesh.position.set(x * M, y * M, z * M);
  g.add(mesh);
}

// Generic digital room thermostat inspired by Uponor Smatrix T-166 (80 × 80 mm).
// Not a specified handover product. The temperature is a static visual example.
export function buildThermostatModel() {
  const mat = materials('lightGrey');
  const g = controllerBody('room-thermostat', 80, mat);
  const bezel = solid(roundedRect(62, 37, 3), 1.5, mat.seam, 14.6);
  bezel.position.y = 7 * M;
  g.add(bezel);
  const lcd = solid(roundedRect(56, 31, 2), 0.8,
    new THREE.MeshStandardMaterial({ color: 0xb6c8bd, roughness: 0.48 }), 16.3);
  lcd.position.y = 7 * M;
  g.add(lcd);
  frontLabel(g, '21.0', 38, 24, -5, 7, 17.8, '#182a25');
  frontLabel(g, '°C', 9, 9, 21, 10, 17.8, '#182a25');
  frontLabel(g, 'TH', 15, 7, 0, 31, 14.8);
  for (const [x, text] of [[-20, '−'], [20, '+']] as const) {
    const button = solid(roundedRect(20, 13, 3), 2, mat.insert, 14.6);
    button.position.set(x * M, -24 * M, button.position.z);
    button.name = text === '+' ? 'temperature-up' : 'temperature-down';
    g.add(button);
    frontLabel(g, text, 10, 9, x, -24, 17.4);
  }
  return g;
}

// Generic LED-based demand-ventilation control inspired by Zehnder CO₂ sensors.
// Finish and dimensions are illustrative, not a brand-specific replica.
export function buildCo2ControllerModel() {
  const mat = materials('lightGrey');
  const g = controllerBody('co2-controller', 90, mat);
  const panel = solid(roundedRect(70, 62, 4), 1, mat.insert, 14.6);
  panel.position.y = 4 * M;
  g.add(panel);
  frontLabel(g, 'CO₂', 30, 15, -8, 22, 16.4);
  frontLabel(g, 'AUTO', 23, 7, -8, 6, 16.4);
  const green = new THREE.MeshStandardMaterial({
    color: 0x63cf88, emissive: 0x30a75b, emissiveIntensity: 0.45, roughness: 0.4,
  });
  const ledGeometry = new THREE.CircleGeometry(1.8 * M, 16);
  const autoLed = new THREE.Mesh(ledGeometry, green);
  autoLed.position.set(-8 * M, -3 * M, 16.4 * M);
  autoLed.name = 'air-quality-indicator';
  g.add(autoLed);
  for (let i = 1; i <= 3; i++) {
    const y = -8 + (i - 1) * 13;
    const led = new THREE.Mesh(ledGeometry, mat.seam);
    led.position.set(26 * M, y * M, 16.4 * M);
    g.add(led);
    frontLabel(g, `${i}`, 5, 7, 17, y, 16.4);
  }
  const button = new THREE.Mesh(new THREE.CylinderGeometry(9 * M, 9 * M, 2 * M, 32), mat.plastic);
  button.rotation.x = Math.PI / 2;
  button.position.set(-8 * M, -17 * M, 16.5 * M);
  button.name = 'ventilation-mode-button';
  g.add(button);
  // Raised three-blade fan symbol on the mode button.
  const fan = new THREE.Group();
  const bladeGeometry = new THREE.CircleGeometry(2.5 * M, 16);
  const iconMaterial = new THREE.MeshStandardMaterial({ color: 0x4a535b, roughness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    const blade = new THREE.Mesh(bladeGeometry, iconMaterial);
    blade.scale.set(0.65, 1.15, 1);
    blade.rotation.z = -angle;
    blade.position.set(Math.sin(angle) * 2.5 * M, Math.cos(angle) * 2.5 * M, 0);
    fan.add(blade);
  }
  fan.position.set(-8 * M, -17 * M, 17.6 * M);
  g.add(fan);
  const slotGeometry = new THREE.BoxGeometry(2 * M, 5 * M, 0.8 * M);
  for (let i = 0; i < 9; i++) {
    const slot = new THREE.Mesh(slotGeometry, mat.seam);
    slot.position.set((i - 4) * 5 * M, -36 * M, 14.6 * M);
    g.add(slot);
  }
  return g;
}

export function buildSwitchModel() {
  const mat = materials();
  const g = base(84, mat);
  g.name = 'wall-switch';
  g.add(solid(roundedRect(84, 84, 5), 10, mat.plastic, -7));
  g.add(solid(roundedRect(59, 59, 2), 1, mat.seam, 3.8));
  const rocker = solid(roundedRect(56, 56, 2), 4, mat.plastic, 0);
  rocker.name = 'rocker';
  rocker.position.z = 6 * M;
  rocker.rotation.x = THREE.MathUtils.degToRad(-5);
  g.add(rocker);
  return g;
}

export function buildSocketModel(count: 1 | 2 = 1) {
  const mat = materials();
  const width = 84 + (count - 1) * 71;
  const g = base(width, mat);
  g.name = count === 2 ? 'double-outlet' : 'single-outlet';
  const plate = roundedRect(width, 84, 5);
  for (let i = 0; i < count; i++) {
    const hole = new THREE.Path();
    hole.absarc((i - (count - 1) / 2) * 71 * M, 0, 22 * M, 0, Math.PI * 2, true);
    plate.holes.push(hole);
  }
  g.add(solid(plate, 12, mat.plastic, -7));

  // One recessed Schuko insert, reused for both positions in a double outlet.
  const cup = new THREE.Group();
  cup.name = 'socket-insert';
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(22 * M, 22 * M, 10 * M, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x454b51, roughness: 0.6, side: THREE.DoubleSide }),
  );
  wall.rotation.x = Math.PI / 2;
  cup.add(wall);
  const face = new THREE.Shape();
  face.absarc(0, 0, 22 * M, 0, Math.PI * 2, false);
  for (const x of [-9.5, 9.5]) {
    const hole = new THREE.Path();
    hole.absarc(x * M, 0, 2.6 * M, 0, Math.PI * 2, true);
    face.holes.push(hole);
  }
  cup.add(solid(face, 1, mat.insert, -5));
  const backing = new THREE.Mesh(new THREE.CircleGeometry(22 * M, 32), mat.dark);
  backing.position.z = -7 * M;
  cup.add(backing);
  for (const y of [-20, 20]) {
    const earth = new THREE.Mesh(new THREE.BoxGeometry(6 * M, 3 * M, 6 * M), mat.metal);
    earth.position.set(0, y * M, 1 * M);
    cup.add(earth);
  }
  for (let i = 0; i < count; i++) {
    const insert = cup.clone();
    insert.position.x = (i - (count - 1) / 2) * 71 * M;
    g.add(insert);
  }
  return g;
}