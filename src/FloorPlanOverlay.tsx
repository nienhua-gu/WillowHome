import { localParts } from './furniture';
import { building } from './plan';
import { sanitaryFootprints } from './sanitary';
import { area, centroid, OpeningShape, WallShape } from './planShapes';
import type { Strings } from './i18n';
import { useState } from 'react';
import type { Fixture, Plan } from './types';
import type { Player } from './Walk3D';

const MARGIN = 600; // mm around the walls and balcony
const BALCONY = 'buiten';
// Room labels: full size in normal rooms; in small ones (cupboards, shaft) the name shrinks to fit,
// turned upright in tall narrow ones, and the m² line is left out.
const LABEL_SIZE = 220; // mm
const SMALL_ROOM = 1.5; // m²
// Label spot for L-shaped rooms whose centroid falls on a neighbour (plan mm).
const LABEL_AT: Record<string, { x: number; y: number }> = { gang: { x: 3700, y: 6300 } };
// Rough text width per character, as a share of the font size.
const charWidth = (text: string) => [...text].reduce((w, ch) => w + (/[\u3000-\u9fff]/.test(ch) ? 1 : 0.58), 0);
// Official indoor area of the unit, m² (the room shapes add up to a little less).
const INDOOR_AREA = 80;


const OUTLET_KINDS = new Set(['socket', 'socketDouble', 'data']);

const m2 = (a: number) => `${a.toFixed(1)} m²`;

// Read-only interior floor plan, shown over the 3D view, with a marker where the visitor stands.
export default function FloorPlanOverlay({ plan, player, t }: { plan: Plan; player: Player; t: Strings }) {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const show = (f: Fixture, x: number, y: number) => {
    const name = f.kind === 'data' ? t.outletData : f.kind === 'socketDouble' ? t.outletDouble : t.outletSingle;
    const code = f.label && f.label !== 'DATA' ? ` (${f.label})` : '';
    setTip({ text: `${name}${code} · ${t.outletHeight(f.height)}`, x, y });
  };
  const balcony = plan.rooms.find(r => r.id === BALCONY);
  const pts = [...plan.walls.flatMap(w => [w.a, w.b]), ...(balcony?.polygon ?? [])];
  const areaOf = Object.fromEntries(plan.rooms.map(r => [r.id, area(r.polygon) / 1e6]));
  const bedrooms = plan.rooms.filter(r => r.id.startsWith('sk')).length;
  const facts: [string, string][] = [
    [t.indoorArea, `${INDOOR_AREA} m²`],
    [t.balcony, balcony ? m2(areaOf[BALCONY]) : '–'],
    [t.bedrooms, String(bedrooms)],
    [t.ceilingHeight, `${(plan.floorHeight / 1000).toFixed(2)} m`],
    [t.floor, t.floorN(building.unitFloor)],
  ];
  const x0 = Math.min(...pts.map(p => p.x)) - MARGIN, x1 = Math.max(...pts.map(p => p.x)) + MARGIN;
  const y0 = Math.min(...pts.map(p => p.y)) - MARGIN, y1 = Math.max(...pts.map(p => p.y)) + MARGIN;
  const wallById = Object.fromEntries(plan.walls.map(w => [w.id, w]));
  const fx = -Math.sin(player.yaw), fy = -Math.cos(player.yaw); // facing direction in plan
  return (
    <div className="floorplan-overlay">
      <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} preserveAspectRatio="xMidYMid meet">
        {plan.rooms.map(r => <polygon key={r.id} className={`room${r.id === BALCONY ? ' outdoor' : ''}`} points={r.polygon.map(p => `${p.x},${p.y}`).join(' ')} />)}
        <g className="floorplan-furn">
          {plan.furniture.map(f => (
            <g key={f.id} transform={`translate(${f.x} ${f.y}) rotate(${f.rotation})`}>
              {localParts(f).map((r, i) => <rect key={i} x={r.x0} y={r.y0} width={r.x1 - r.x0} height={r.y1 - r.y0} />)}
            </g>
          ))}
        </g>
        {/* Bathroom and toilet fittings: toilets, basins, shower glass, radiator (same drawing as the editor). */}
        <g className="floorplan-sanitary">
          {sanitaryFootprints.map(f => (
            <g key={f.id}>
              <rect x={f.x - f.width / 2} y={f.y - f.depth / 2} width={f.width} height={f.depth} rx={f.kind === 'wc' ? 120 : f.kind === 'basin' ? 35 : 0} fill={f.kind === 'glass' ? '#abd3dc' : undefined} />
              {f.kind === 'basin' && <rect x={f.x - f.width * 0.33} y={f.y - f.depth * 0.33} width={f.width * 0.66} height={f.depth * 0.66} rx={35} />}
              {f.kind === 'wc' && <ellipse cx={f.x - 20} cy={f.y} rx={f.width * 0.3} ry={f.depth * 0.32} />}
            </g>
          ))}
        </g>
        {plan.walls.map(w => <WallShape key={w.id} w={w} />)}
        {plan.openings.map(o => wallById[o.wallId] && <OpeningShape key={o.id} o={o} wall={wallById[o.wallId]} />)}
        {/* Labels last, so they sit on top of the furniture. */}
        {plan.rooms.map(r => {
          const c = LABEL_AT[r.id] ?? centroid(r.polygon);
          const name = t.rooms[r.id] ?? r.name;
          if (areaOf[r.id] >= SMALL_ROOM) return (
            <g key={r.id} className="floorplan-label">
              <text x={c.x} y={c.y} textAnchor="middle" fontSize={LABEL_SIZE}>{name}</text>
              <text className="floorplan-label__area" x={c.x} y={c.y + 260} textAnchor="middle" fontSize={160}>{m2(areaOf[r.id])}</text>
            </g>
          );
          const xs = r.polygon.map(p => p.x), ys = r.polygon.map(p => p.y);
          const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
          const upright = h > w * 1.3;
          const along = upright ? h : w, across = upright ? w : h;
          const size = Math.min(LABEL_SIZE * 0.8, (along * 0.85) / charWidth(name), across * 0.6);
          return (
            <g key={r.id} className="floorplan-label" transform={`translate(${c.x} ${c.y})${upright ? ' rotate(-90)' : ''}`}>
              <text textAnchor="middle" dominantBaseline="central" fontSize={size}>{name}</text>
            </g>
          );
        })}
        {/* Sockets (round) and network outlets (square); hover or tap for a label. */}
        <g className="floorplan-outlets">
          {plan.fixtures.filter(f => OUTLET_KINDS.has(f.kind)).map(f => (
            <g key={f.id} className={`floorplan-outlet floorplan-outlet--${f.kind === 'data' ? 'data' : 'power'}`}
              onPointerEnter={e => show(f, e.clientX, e.clientY)} onPointerLeave={() => setTip(null)}
              onPointerDown={e => show(f, e.clientX, e.clientY)}>
              <circle cx={f.x} cy={f.y} r={260} fill="transparent" stroke="none" />
              {f.kind === 'data'
                ? <rect x={f.x - 85} y={f.y - 85} width={170} height={170} rx={20} />
                : <circle cx={f.x} cy={f.y} r={90} />}
            </g>
          ))}
        </g>
        <g className="floorplan-you" transform={`translate(${player.x} ${player.y})`}>
          <path d={`M 0 0 L ${fx * 900 - fy * 450} ${fy * 900 + fx * 450} L ${fx * 900 + fy * 450} ${fy * 900 - fx * 450} Z`} />
          <circle r={160} />
        </g>
      </svg>
      {tip && <div className="floorplan-tip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
      <dl className="floorplan-facts">
        {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="floorplan-hint">{t.walkHint}</div>
    </div>
  );
}
