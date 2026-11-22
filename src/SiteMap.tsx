import { useRef, useState } from 'react';
import type { Plan, Pt } from './types';
import type { Player } from './Walk3D';
import { bikeLane, buildings, canalTrees, footpaths, homeBalconies, homeBuildingId, jetty, jettyPath, southRoad, north, pavement, siteImage, trees, water } from './siteData';

type Props = { plan: Plan; overlay: number; fly: Player; onTeleport: (p: Pt) => void };

const ringsPath = (rings: Pt[][]) => rings.map(r => `M${r.map(p => `${p.x},${p.y}`).join('L')}Z`).join('');
const centroid = (p: Pt[]) => ({ x: p.reduce((s, a) => s + a.x, 0) / p.length, y: p.reduce((s, a) => s + a.y, 0) / p.length });

// Read-only site map: drawing underlay, building footprints, trees, the unit and the fly camera.
export default function SiteMap({ plan, overlay, fly, onTeleport }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: -125000, y: -68000, w: 150000, h: 150000 });
  const pan = useRef<{ sx: number; sy: number; vx: number; vy: number } | null>(null);

  const toPlan = (cx: number, cy: number): Pt => {
    const svg = svgRef.current!;
    const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
    const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
    return { x: p.x, y: p.y };
  };
  const unit = plan.rooms.filter(r => r.id !== 'buiten');
  const fx = -Math.sin(fly.yaw), fy = -Math.cos(fly.yaw);
  const cone = 9000, half = 0.6;
  const rot = (x: number, y: number, a: number) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) });
  const l = rot(fx, fy, -half), r = rot(fx, fy, half);

  return (
    <svg
      ref={svgRef}
      className="sitemap"
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      onPointerDown={e => { (e.currentTarget as Element).setPointerCapture(e.pointerId); pan.current = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; }}
      onPointerMove={e => {
        const d = pan.current;
        if (!d) return;
        const rect = svgRef.current!.getBoundingClientRect();
        const scale = Math.max(view.w / rect.width, view.h / rect.height);
        setView(v => ({ ...v, x: d.vx - (e.clientX - d.sx) * scale, y: d.vy - (e.clientY - d.sy) * scale }));
      }}
      onPointerUp={() => { pan.current = null; }}
      onWheel={e => {
        const p = toPlan(e.clientX, e.clientY);
        const k = e.deltaY > 0 ? 1.1 : 1 / 1.1;
        setView(v => ({ x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k, w: v.w * k, h: v.h * k }));
      }}
      onDoubleClick={e => onTeleport(toPlan(e.clientX, e.clientY))}
    >
      <rect x={-1e6} y={-1e6} width={2e6} height={2e6} fill="#eef1e8" />
      <image href={siteImage.href} x={siteImage.x} y={siteImage.y} width={siteImage.width} height={siteImage.height} opacity={overlay} preserveAspectRatio="none" />
      <rect x={southRoad.x0} y={southRoad.bank} width={southRoad.x1 - southRoad.x0} height={southRoad.foot - southRoad.bank} className="site-dike" />
      <rect x={southRoad.x0} y={southRoad.road0} width={southRoad.x1 - southRoad.x0} height={southRoad.road1 - southRoad.road0} className="site-road" />
      <path d={ringsPath(pavement)} className="site-pavement" />
      <path d={ringsPath([...footpaths, jettyPath])} className="site-path" />
      {water.map((w, i) => <polygon key={i} points={w.map(p => `${p.x},${p.y}`).join(' ')} className="site-water" />)}
      <polygon points={jetty.pool.map(p => `${p.x},${p.y}`).join(' ')} className="site-water" />
      {jetty.decks.map((d, i) => <path key={i} d={ringsPath(d.rings)} className="site-deck" opacity={1 - (jetty.ground - d.level) * 1.2} />)}
      <path d={ringsPath(jetty.seats)} className="site-seat" />
      {[...trees, ...canalTrees].map((t, i) => <circle key={i} cx={t.x} cy={t.y} r={Math.max(1200, t.r)} className="site-tree" />)}
      {buildings.map(b => {
        const c = centroid(b.polygon);
        return (
          <g key={b.id}>
            <polygon points={b.polygon.map(p => `${p.x},${p.y}`).join(' ')} className={`site-bld ${b.id === homeBuildingId ? 'home' : ''}`} />
            <text x={c.x} y={c.y} textAnchor="middle" fontSize={2400} className="site-label">{b.name}</text>
            <text x={c.x} y={c.y + 2600} textAnchor="middle" fontSize={1700} className="site-sub">{b.storeys} storeys</text>
          </g>
        );
      })}
      <rect x={bikeLane.x0} y={bikeLane.y0} width={bikeLane.x1 - bikeLane.x0} height={southRoad.road0 - bikeLane.y0} className="site-bike" />
      <text x={southRoad.x0 + 400000} y={(southRoad.road0 + southRoad.road1) / 2 + 900} fontSize={2400} className="site-label">Road on the embankment (+1 storey)</text>
      {homeBalconies.map((b, i) => <polygon key={i} points={b.map(p => `${p.x},${p.y}`).join(' ')} className="site-bld home" />)}
      {unit.map(r => <polygon key={r.id} points={r.polygon.map(p => `${p.x},${p.y}`).join(' ')} className="site-unit" />)}
      <g transform={`translate(${fly.x} ${fly.y})`} className="player">
        <path className="fov" d={`M 0 0 L ${l.x * cone} ${l.y * cone} L ${r.x * cone} ${r.y * cone} Z`} />
        <circle r={1200} />
      </g>
      <g transform={`translate(${view.x + view.w * 0.92} ${view.y + view.h * 0.08}) rotate(${(Math.atan2(north.x, -north.y) * 180) / Math.PI})`} className="north">
        <path d={`M 0 ${-view.w * 0.03} L ${view.w * 0.012} ${view.w * 0.02} L 0 ${view.w * 0.01} L ${-view.w * 0.012} ${view.w * 0.02} Z`} />
        <text y={-view.w * 0.035} textAnchor="middle" fontSize={view.w * 0.018}>N</text>
      </g>
    </svg>
  );
}
