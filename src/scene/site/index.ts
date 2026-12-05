import * as THREE from 'three';
import type { Plan } from '../../types';
import { campusBuildings } from './buildings';
import { canalWater } from './canal';
import { embankment, lawnAndPaving } from './landscape';
import { campusTrees } from './trees';

// Campus around the unit: ground, water, raised road embankment, buildings and trees.
// Paths and jetty come from the site GLB (neighboursGlb loadNeighbourGlbs).
export function buildSite(plan: Plan): { group: THREE.Group; massingBuildings: THREE.Group } {
  const massingBuildings = campusBuildings(plan);
  const group = new THREE.Group();
  group.add(lawnAndPaving(), canalWater(), embankment(), massingBuildings, campusTrees());
  return { group, massingBuildings };
}
