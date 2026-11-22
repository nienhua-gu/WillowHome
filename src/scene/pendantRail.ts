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

  const cordMaterial = new THREE.MeshStandardMaterial({ color: 0xe9e8e3, roughness: 0.7 });
  const glassMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xf7f7f3, roughness: 0.22, metalness: 0,
    transparent: true, opacity: 0.9, transmission: 0, thickness: 0,
    clearcoat: 0.25, clearcoatRoughness: 0.2,
  });
  const glowMaterial = new THREE.MeshStandardMaterial({
    color: 0xfff6e5, emissive: 0xffdca8, emissiveIntensity: 0.6 * dimmer, roughness: 0.25,
  });

  for (const end of [p.a, p.b]) {
    const globeTop = p.bottom + p.globeDiameter;
    const cordHeight = Math.max(0, ceiling - 24 - globeTop);
    if (cordHeight > 0) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * M, 1.5 * M, cordHeight * M, 8), cordMaterial);
      cord.position.set(end.x * M, ((ceiling - 24 + globeTop) / 2) * M, end.y * M);
      g.add(cord);
    }

    const centerY = (p.bottom + p.globeDiameter / 2) * M;
    const globeGeometry = new THREE.SphereGeometry(p.globeDiameter * M / 2, 32, 24);
    const globe = new THREE.Mesh(globeGeometry, glassMaterial);
    globe.position.set(end.x * M, centerY, end.y * M);
    globe.castShadow = true;
    globe.receiveShadow = true;
    g.add(globe);

    // A subtly emissive shell makes the opaque diffuser read as lit, without letting the globe vanish when off.
    const glowingGlobe = new THREE.Mesh(globeGeometry, glowMaterial);
    glowingGlobe.scale.setScalar(1.005);
    glowingGlobe.position.set(end.x * M, centerY, end.y * M);
    glowingGlobe.userData.ceilingLight = true;
    g.add(glowingGlobe);

    const light = new THREE.PointLight(0xffe4c0, 1.8 * dimmer, 4.5, 2);
    light.position.set(end.x * M, (p.bottom - 10) * M, end.y * M);
    light.userData.ceilingLight = true;
    g.add(light);
  }

  return g;
}