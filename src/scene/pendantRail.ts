import * as THREE from 'three';
import type { PendantRail } from '../types';
import { M } from './core';

// Slim ceiling rail with two suspended opal-glass globes. Their point lights and glowing shells
// join the ceiling-light toggle, with output scaled by the configured dimmer.
export function buildPendantRail(p: PendantRail, ceiling: number) {
  const g = new THREE.Group();
  const dimmer = THREE.MathUtils.clamp(p.dimmer, 0, 1);
  const dx = p.b.x - p.a.x, dy = p.b.y - p.a.y;
  const length = Math.hypot(dx, dy);
  const midX = (p.a.x + p.b.x) / 2, midY = (p.a.y + p.b.y) / 2;

  const railMaterial = new THREE.MeshStandardMaterial({ color: 0xf3f2ee, roughness: 0.4, metalness: 0.15 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(length * M, 24 * M, 28 * M), railMaterial);
  rail.position.set(midX * M, (ceiling - 12) * M, midY * M);
  rail.rotation.y = -Math.atan2(dy, dx);
  g.add(rail);

  const cordMaterial = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 });
  const blackMetal = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.35, metalness: 0.55 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bbc0, roughness: 0.3, metalness: 0.9 });
  // Opal (frosted white) glass.
  const glassMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.55, metalness: 0 });
  const glowMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff6e5, emissive: 0xffdca8, emissiveIntensity: 0.6 * dimmer, roughness: 0.4,
    transparent: true, opacity: 0.85,
  });

  // Squat oval shade with fine vertical ribs: a superellipse profile spun around the vertical axis, its radius
  // modulated by the rib pattern.
  const R = p.globeDiameter / 2, Hh = p.globeHeight ?? p.globeDiameter;
  const RIBS = 48, SEG = 192;
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = 0.012 + (0.976 * i) / 40; // stops just short of the poles; the cap covers the top
    const f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), 2.6)), 1 / 2.6);
    profile.push(new THREE.Vector2(Math.max(0.0005, R * f) * M, u * Hh * M));
  }
  const globeGeometry = new THREE.LatheGeometry(profile, SEG);
  const pos = globeGeometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const k = 1 + 0.014 * Math.cos(Math.atan2(z, x) * RIBS);
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  globeGeometry.computeVertexNormals();
  const capGeometry = new THREE.LatheGeometry(
    [[0, 0], [29, 0], [30, 6], [26, 16], [15, 28], [0, 30]].map(([r, y]) => new THREE.Vector2(r * M, y * M)), 32);

  for (const end of [p.a, p.b]) {
    const globeTop = p.bottom + Hh;
    const capTop = globeTop + 26; // black cap sits on the shoulder, then a steel cable gland
    const cordHeight = Math.max(0, ceiling - 24 - capTop);
    if (cordHeight > 0) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(3 * M, 3 * M, cordHeight * M, 10), cordMaterial);
      cord.position.set(end.x * M, ((ceiling - 24 + capTop) / 2) * M, end.y * M);
      g.add(cord);
    }

    const globe = new THREE.Mesh(globeGeometry, glassMaterial);
    globe.position.set(end.x * M, p.bottom * M, end.y * M);
    globe.castShadow = true;
    globe.receiveShadow = true;
    g.add(globe);

    // A subtly emissive shell makes the opaque diffuser read as lit, without letting the shade vanish when off.
    const glowingGlobe = new THREE.Mesh(globeGeometry, glowMaterial);
    glowingGlobe.scale.setScalar(1.004);
    glowingGlobe.position.copy(globe.position);
    glowingGlobe.userData.ceilingLight = true;
    g.add(glowingGlobe);

    const cap = new THREE.Mesh(capGeometry, blackMetal);
    cap.position.set(end.x * M, (globeTop - 6) * M, end.y * M);
    g.add(cap);
    const gland = new THREE.Mesh(new THREE.CylinderGeometry(5 * M, 6 * M, 14 * M, 12), steel);
    gland.position.set(end.x * M, (globeTop + 28) * M, end.y * M);
    g.add(gland);

    const light = new THREE.PointLight(0xffe4c0, 1.8 * dimmer, 4.5, 2);
    light.position.set(end.x * M, (p.bottom - 10) * M, end.y * M);
    light.userData.ceilingLight = true;
    g.add(light);
  }

  return g;
}