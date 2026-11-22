import * as THREE from 'three';
import type { Plan } from '../../types';
import { campusBuildings } from './buildings';
import { canalAndJetty } from './canal';
import { bikeLaneMesh, embankment, lawnAndPaving } from './landscape';
import { campusTrees } from './trees';

// Campus around the unit from the situatietekening: ground, paths and the raised road, the canal and jetty, the
// buildings (Willow III in detail, neighbours as massing) and the trees.
export function buildSite(plan: Plan) {
  const g = new THREE.Group();
  g.add(lawnAndPaving(), embankment(), bikeLaneMesh(), canalAndJetty(), campusBuildings(plan), campusTrees());
  return g;
}
