import * as THREE from 'three';
import { building } from '../plan';
import { bikeLane, buildings, canalTrees, north, southRoad, trees } from '../siteData';
import { M } from './core';

export type Daylight = { date: string; hour: number }; // local date (YYYY-MM-DD) and clock time in Diemen
// Sun position for Diemen (52.34° N, 4.97° E) from a local date and clock time, using the low-precision
// almanac formulas (accurate to well under a degree). Azimuth is clockwise from north.
export function solarPosition({ date, hour }: Daylight) {
  const [y, m, d] = date.split('-').map(Number);
  // Central European Time, summer time from the last Sunday of March to the last Sunday of October.
  const lastSunday = (month: number) => { const t = new Date(Date.UTC(y, month + 1, 0)); return t.getUTCDate() - t.getUTCDay(); };
  const summer = (m > 3 && m < 10) || (m === 3 && d >= lastSunday(2)) || (m === 10 && d < lastSunday(9));
  const utc = Date.UTC(y, m - 1, d) + (hour - (summer ? 2 : 1)) * 3600000;
  const n = utc / 86400000 + 2440587.5 - 2451545.0;
  const rad = Math.PI / 180, lat = 52.34 * rad, lon = 4.97;
  const L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, eps = (23.439 - 0.0000004 * n) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)), dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = ((18.697374558 + 24.06570982441908 * n) % 24) * 15;
  const H = (gmst + lon) * rad - ra;
  const elevation = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H)) / rad;
  const azimuth = (Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(H)) / rad + 360) % 360;
  return { azimuth, elevation };
}

// Everything that casts or catches shadows on the campus: buildings, trees and the embankment, up to the tallest roof.
export function campusBounds() {
  const pts = [...buildings.flatMap(b => b.polygon), ...trees, ...canalTrees, { x: bikeLane.x0, y: southRoad.foot }];
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), margin = 15000;
  const top = Math.max(...buildings.map(b => b.storeys)) * building.floorToFloor;
  return new THREE.Box3(
    new THREE.Vector3((Math.min(...xs) - margin) * M, -2, (Math.min(...ys) - margin) * M),
    new THREE.Vector3((Math.max(...xs) + margin) * M, top * M + 2, (Math.max(...ys) + margin) * M),
  );
}

// Aim the directional light along dir and size its orthographic shadow camera to tightly enclose box.
export function fitSunToBox(sun: THREE.DirectionalLight, dir: THREE.Vector3, box: THREE.Box3) {
  const centre = box.getCenter(new THREE.Vector3()), radius = box.getSize(new THREE.Vector3()).length() / 2;
  sun.target.position.copy(centre);
  sun.position.copy(centre).addScaledVector(dir, radius + 10);
  sun.target.updateMatrixWorld();
  sun.updateMatrixWorld();
  const view = new THREE.Matrix4().lookAt(sun.position, sun.target.position, new THREE.Vector3(0, 1, 0));
  view.setPosition(sun.position);
  view.invert();
  const ls = new THREE.Box3();
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) ls.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(view));
  Object.assign(sun.shadow.camera, { left: ls.min.x, right: ls.max.x, bottom: ls.min.y, top: ls.max.y, near: Math.max(0.5, -ls.max.z - 5), far: -ls.min.z + 5 });
  sun.shadow.camera.updateProjectionMatrix();
}

// Fit the sun's shadow to a square of +-radius around a point (full campus height), so shadows exist only near the camera.
export function fitSunAround(sun: THREE.DirectionalLight, dir: THREE.Vector3, centre: THREE.Vector3, radius = 50) {
  const c = campusBounds();
  fitSunToBox(sun, dir, new THREE.Box3(
    new THREE.Vector3(centre.x - radius, Math.min(c.min.y, centre.y), centre.z - radius),
    new THREE.Vector3(centre.x + radius, Math.max(c.max.y, centre.y), centre.z + radius)));
}

// Sun direction (towards the sun) from compass azimuth/elevation, using the drawing's north arrow.
export function sunDirection(azimuthDeg: number, elevationDeg: number) {
  const northAngle = Math.atan2(north.x, -north.y);
  const t = northAngle + (azimuthDeg * Math.PI) / 180, el = (elevationDeg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(t) * Math.cos(el), Math.sin(el), -Math.cos(t) * Math.cos(el));
}
