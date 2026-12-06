import type { Opening, Pt, Wall } from './types';

// Plan drawing shared by the editor (App) and the viewer's floor plan overlay. Plan units are mm.
export const area = (p: Pt[]) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
export const centroid = (p: Pt[]) => ({ x: p.reduce((s, a) => s + a.x, 0) / p.length, y: p.reduce((s, a) => s + a.y, 0) / p.length });

export function WallShape({ w }: { w: Wall }) {
  const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, len = Math.hypot(dx, dy);
  const nx = (-dy / len) * (w.thickness / 2), ny = (dx / len) * (w.thickness / 2);
  const pts = [[w.a.x + nx, w.a.y + ny], [w.b.x + nx, w.b.y + ny], [w.b.x - nx, w.b.y - ny], [w.a.x - nx, w.a.y - ny]];
  return <polygon points={pts.map(p => p.join(',')).join(' ')} className={`wall wall-${w.kind}`} />;
}

export function OpeningShape({ o, wall }: { o: Opening; wall: Wall }) {
  const dx = wall.b.x - wall.a.x, dy = wall.b.y - wall.a.y, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const s = { x: wall.a.x + ux * o.offset, y: wall.a.y + uy * o.offset };
  const e = { x: s.x + ux * o.width, y: s.y + uy * o.width };
  const t = wall.thickness / 2 + 2;
  const gap = <polygon className="opening-gap" points={[[s.x + nx * t, s.y + ny * t], [e.x + nx * t, e.y + ny * t], [e.x - nx * t, e.y - ny * t], [s.x - nx * t, s.y - ny * t]].map(p => p.join(',')).join(' ')} />;
  if (o.kind === 'window') {
    return <g>{gap}<line className="window" x1={s.x} y1={s.y} x2={e.x} y2={e.y} /></g>;
  }
  const side = o.side ?? 1;
  const leaf = o.leafWidth ?? o.width, inset = (o.width - leaf) / 2;
  const ls = { x: s.x + ux * inset, y: s.y + uy * inset }, le = { x: e.x - ux * inset, y: e.y - uy * inset };
  const hinge = o.swing === 'right' ? le : ls;
  const free = o.swing === 'right' ? ls : le;
  const leafEnd = { x: hinge.x + nx * side * leaf, y: hinge.y + ny * side * leaf };
  const sweep = (o.swing === 'right') === (side === 1) ? 0 : 1;
  return (
    <g>
      {gap}
      <line className="door" x1={hinge.x} y1={hinge.y} x2={leafEnd.x} y2={leafEnd.y} />
      <path className="door-arc" d={`M ${leafEnd.x} ${leafEnd.y} A ${leaf} ${leaf} 0 0 ${sweep} ${free.x} ${free.y}`} />
    </g>
  );
}
