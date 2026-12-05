import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { building, defaultPlan } from '../../plan';
import { homeBuildingId } from '../../siteData';
import { M, unitElevation } from '../core';

const BASE = '/models/green-gallery/';

const GLB_MAP: Record<string, string> = {
  'elm-i':     'elm_i',
  'elm-ii':    'elm_ii',
  'elm-iii':   'elm_iii',
  'elm-iv':    'elm_iv',
  'hazel-ii':  'hazel_ii',
  'hazel-iii': 'hazel_iii',
  'oak-west':  'oak',
  'hazel-i':   'hazel_i',
  'willow-i':  'willow_i',
  'willow-ii': 'willow_ii',
  'willow-iii':'willow_iii',
};

// willow-iii excluded: homeBuilding() renders the user's floor slot;
// the GLB is loaded separately with a clip plane cutting out that floor.
export const GLB_BUILDING_IDS = new Set([
  ...Object.keys(GLB_MAP).filter(id => id !== homeBuildingId),
  'oak-centre',
]);

let loader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (loader) return loader;
  const draco = new DRACOLoader();
  draco.setDecoderPath('/draco/');
  loader = new GLTFLoader();
  loader.setDRACOLoader(draco);
  return loader;
}

// GPS-derived anchor positions in plan mm (θ=+29.1°, ref elm_i).
// sx/sz: flip factors confirmed visually via debug panel.
type Anchor = { xMm: number; yMm: number; sx: number; sz: number; dyMm?: number };
const ANCHORS: Record<string, Anchor> = {
  'elm-i':     { xMm: -132280, yMm:  -10908, sx:  1, sz:  1 },
  'elm-ii':    { xMm: -132280, yMm:  -37771, sx:  1, sz:  1 },
  'elm-iii':   { xMm: -132280, yMm:  -57594, sx:  1, sz:  1 },
  'elm-iv':    { xMm: -105742, yMm:  -71269, sx:  1, sz:  1 },
  'oak-west':  { xMm:  -74302, yMm:  -50528, sx:  1, sz:  1 },
  'hazel-i':   { xMm:  -56141, yMm:  -51877, sx:  1, sz:  1 },
  'hazel-ii':  { xMm:  -20016, yMm:  -39100, sx:  1, sz:  1 },
  'hazel-iii': { xMm:     644, yMm:  -39318, sx: -1, sz:  1 },
  'willow-i':   { xMm: -104291, yMm:   17214, sx:  1, sz:  1 },
  'willow-ii':  { xMm:  -65391, yMm:   -8358, sx:  1, sz:  1, dyMm: 1300 },
  'willow-iii': { xMm:    -114, yMm:   19869, sx:  1, sz:  1 },
};

// --- Debug: live transform adjustment ---
export type GlbDebugState = { sx: number; sz: number; dx: number; dy: number; dz: number };

const debugGroups = new Map<string, THREE.Group>();
const debugAnchors = new Map<string, Anchor>();
const debugState = new Map<string, GlbDebugState>();

function applyDebugState(siteId: string) {
  const g = debugGroups.get(siteId);
  const a = debugAnchors.get(siteId);
  const s = debugState.get(siteId);
  if (!g || !a || !s) return;
  g.position.set((a.xMm + s.dx) * M, s.dy * M, (a.yMm + s.dz) * M);
  g.scale.set(s.sx, 1, s.sz);
}

export function setGlbDebugState(siteId: string, patch: Partial<GlbDebugState>) {
  const prev = debugState.get(siteId);
  if (!prev) return;
  debugState.set(siteId, { ...prev, ...patch });
  applyDebugState(siteId);
}

export function getGlbDebugStates(): Record<string, GlbDebugState> {
  const out: Record<string, GlbDebugState> = {};
  debugState.forEach((v, k) => { out[k] = { ...v }; });
  return out;
}

export function getGlbDebugIds(): string[] {
  return [...debugGroups.keys()];
}

// --- Night window lighting ---
const GLOW_COLOR = new THREE.Color(1.0, 0.82, 0.48);
const glbLitMats = new Set<THREE.MeshStandardMaterial>();
const glbGlowMats = new Set<THREE.MeshStandardMaterial>();

export function setGlbNightLights(level: number) {
  for (const mat of glbLitMats) {
    mat.emissive.copy(GLOW_COLOR);
    mat.emissiveIntensity = level * 1.2;
  }
  for (const mat of glbGlowMats) {
    mat.emissive.copy(GLOW_COLOR);
    mat.emissiveIntensity = level * 3.5;
  }
}

function registerRoomMaterials(scene: THREE.Object3D) {
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      if (mat.name.includes('_Glow')) glbGlowMats.add(mat);
      else if (mat.name.includes('_Lit')) glbLitMats.add(mat);
    }
  });
}

// Site GLB anchor: GPS [4.961564333, 52.326499344] → plan (-131741, -11342) mm
const SITE_ANCHOR = { xMm: -131741, yMm: -11342 };

export function loadNeighbourGlbs(parent: THREE.Group): () => void {
  const added: THREE.Group[] = [];
  const l = getLoader();

  // Site ground model (paths, trees, grass, canal)
  l.load(`${BASE}site.glb`, (gltf) => {
    const g = new THREE.Group();
    g.position.set(SITE_ANCHOR.xMm * M, 0, SITE_ANCHOR.yMm * M);
    g.add(gltf.scene);
    g.traverse(o => { if (o instanceof THREE.Mesh) o.receiveShadow = true; });
    parent.add(g);
    added.push(g);

  }, undefined, (err) => console.warn('GLB site: failed to load', err));

  // Clip planes that cut out the user's floor band from the home building GLB.
  // clipIntersection=true clips where BOTH planes' negative-distance regions overlap,
  // which is the band between floorBottom and floorCeil in world Y.
  function makeFloorClipPlanes(dyM: number) {
    const floorBottom = unitElevation() * M + dyM;
    const floorCeil   = (unitElevation() + defaultPlan.floorHeight) * M + dyM;
    return [
      new THREE.Plane(new THREE.Vector3(0, -1, 0),  floorBottom),  // clips y > floorBottom
      new THREE.Plane(new THREE.Vector3(0,  1, 0), -floorCeil),    // clips y < floorCeil
    ];
  }

  const load = (siteId: string, glbName: string) => {
    const a = ANCHORS[siteId];
    if (!a) return;
    const state: GlbDebugState = { sx: a.sx, sz: a.sz, dx: 0, dy: a.dyMm ?? 0, dz: 0 };
    debugState.set(siteId, state);
    debugAnchors.set(siteId, a);
    const isHome = siteId === homeBuildingId;

    l.load(
      `${BASE}${glbName}.glb`,
      (gltf) => {
        const g = new THREE.Group();
        g.position.set(a.xMm * M, (a.dyMm ?? 0) * M, a.yMm * M);
        g.scale.set(a.sx, 1, a.sz);
        g.add(gltf.scene);
        g.traverse(o => {
          if (!(o instanceof THREE.Mesh)) return;
          o.castShadow = true;
          o.receiveShadow = true;
          if (isHome) {
            const planes = makeFloorClipPlanes((a.dyMm ?? 0) * M);
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const mat of mats) {
              mat.clippingPlanes = planes;
              mat.clipIntersection = true;
            }
          }
        });
        registerRoomMaterials(gltf.scene);
        debugGroups.set(siteId, g);
        parent.add(g);
        added.push(g);
      },
      undefined,
      (err) => console.warn(`GLB ${glbName}: failed to load`, err),
    );
  };

  for (const [siteId, glbName] of Object.entries(GLB_MAP)) {
    load(siteId, glbName);
  }

  return () => {
    added.forEach(g => parent.remove(g));
    added.forEach(g => debugGroups.forEach((dg, id) => { if (dg === g) debugGroups.delete(id); }));
  };
}
