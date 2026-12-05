import * as THREE from 'three';
import type { Plan } from '../../types';
import { campusBuildings } from './buildings';
import { canalWater } from './canal';
import { embankment, lawnAndPaving } from './landscape';


// Campus around the unit: ground, water, raised road embankment, buildings and trees.
// Paths and jetty come from the site GLB (neighboursGlb loadNeighbourGlbs).
export function buildSite(plan: Plan) {
  const g = new THREE.Group();
  g.add(lawnAndPaving(), canalWater(), embankment(), campusBuildings(plan));
  return g;
}
