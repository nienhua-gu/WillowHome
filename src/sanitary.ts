// Fixed sanitary fittings, not editable furniture. Dimensions in mm.
// Source: technical specification, Appendices 3–4, the purchaser's plan, and
// Homestudios quote 10012898 (2026-11-24) for the fixture models and mounting heights.
// A nominal 15 mm tiled build-up explains the drawing's 1900/1550/3170 and
// 1500/1055 clear dimensions without moving the existing structural walls.
export const SANITARY_FINISH = 15;
export const sanitary = {
  bathroomToilet: { id: 'bathroom-wc', wallX: 6333, y: 1450, width: 370, projection: 540, height: 400, panTop: 430, washlet: false, cisternDepth: 220, cisternWidth: 900, cisternHeight: 1200 },
  toilet: { id: 'toilet-wc', wallX: 6333, y: 5293, width: 378, projection: 575, height: 405, panTop: 430, washlet: true, cisternDepth: 220, cisternWidth: 1056, cisternHeight: 1200 },
  basin: { id: 'bathroom-basin', wallX: 6333, y: 2530, width: 840, projection: 462, top: 850, mirrorWidth: 800, mirrorHeight: 700, mirrorBottom: 1225, lightHeight: 1800, lightWidth: 800 },
  handbasin: { id: 'toilet-handbasin', x: 5035, wallY: 5821, width: 370, projection: 210, top: 900 },
  shower: { id: 'bathroom-shower', x0: 4435, x1: 5984, y0: 15, y1: 915, screenWidth: 900, screenHeight: 2000, drainLength: 700, drainWidth: 98, mixerHeight: 1200, headDiameter: 240 },
  radiator: { id: 'bathroom-radiator', wallX: 4435, y: 2530, width: 600, height: 1600, bottom: 400, projection: 90 },
} as const;

// Footprints used by the plan and walk-through collision. Unspecified casing,
// mounting, screen and radiator dimensions are drawing-based visual estimates.
export const sanitaryFootprints = [
  ...[sanitary.bathroomToilet, sanitary.toilet].flatMap(t => [
    { id: t.id, kind: 'wc', x: t.wallX - t.cisternDepth - t.projection / 2, y: t.y, width: t.projection, depth: t.width },
    { id: `${t.id}-cistern`, kind: 'cistern', x: t.wallX - t.cisternDepth / 2, y: t.y, width: t.cisternDepth, depth: t.cisternWidth },
  ]),
  { id: sanitary.basin.id, kind: 'basin', x: sanitary.basin.wallX - sanitary.basin.projection / 2, y: sanitary.basin.y, width: sanitary.basin.projection, depth: sanitary.basin.width },
  { id: sanitary.handbasin.id, kind: 'basin', x: sanitary.handbasin.x, y: sanitary.handbasin.wallY - sanitary.handbasin.projection / 2, width: sanitary.handbasin.width, depth: sanitary.handbasin.projection },
  { id: 'shower-screen', kind: 'glass', x: sanitary.shower.x1 - sanitary.shower.screenWidth / 2, y: sanitary.shower.y1, width: sanitary.shower.screenWidth, depth: 8 },
  { id: sanitary.radiator.id, kind: 'radiator', x: sanitary.radiator.wallX + sanitary.radiator.projection / 2, y: sanitary.radiator.y, width: sanitary.radiator.projection, depth: sanitary.radiator.width },
];