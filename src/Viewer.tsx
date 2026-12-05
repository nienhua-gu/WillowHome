import { useEffect, useRef, useState } from 'react';
import { hotspots } from './plan';
import { defaultPlan } from './plan';
import Walk3D, { type Daylight, type DoorMode, type FlyCamera, type Player, type PlayerScript } from './Walk3D';

// Living-room starting position: standing near the dining table, looking toward the balcony windows.
const START_PLAYER: Player = { x: 2500, y: 9800, yaw: Math.PI, pitch: -0.15 };
const START_FLY: FlyCamera = { x: 0, y: 0, z: 2000, yaw: 0, pitch: -0.3 };

type V3 = [number, number, number];
// Two acts (plan mm; z is height), hard-cut between them, total 4 s.
// Act 1: from the raised road south of the canal, drifting north over the water toward the whole campus.
// Act 2: gliding east along the canal, looking only at Willow III.
type Act = { from: V3; to: V3; len: number; look?: V3; yaw?: number; yaw2?: number; pitch?: number };
const ACT2_AT = 4;  // seconds when act 2 starts
const ACT1: Act = { from: [-46017, 80252, 22285], to: [-46017, 70252, 22285], yaw: -0.002, pitch: -0.096, len: ACT2_AT };
const ACT2: Act = { from: [-34888, 40991, 379], to: [-31567, 40991, 379], yaw: -0.594, yaw2: -0.55, pitch: 0.24, len: 4 };
const INTRO_END = ACT2_AT + ACT2.len; // 8 s

const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

// Act 3: brief room-level glide into the living room, then hand off to player.
const ACT3_LEN = 2.5;
const ACT3_FROM: Player = { x: 5325, y: 10426, yaw: 58.885, pitch: 0.054 };
const ACT3_TO:   Player = { x: 4799, y: 9879,  yaw: 58.885, pitch: 0.054 };

function shot(act: Act, T: number): FlyCamera {
  const u = T / act.len;
  // Mostly linear with a soft start and end, so the move feels slow and steady. Past the end it carries on at the same
  // speed, so the camera never stops while the screen fades to black.
  const e = u > 1 ? 1 + 0.7 * (u - 1) : 0.7 * u + 0.3 * ease(u);
  const pos = act.from.map((v, i) => v + (act.to[i] - v) * e);
  if (!act.look) return { x: pos[0], y: pos[1], z: pos[2], yaw: (act.yaw ?? 0) + ((act.yaw2 ?? act.yaw ?? 0) - (act.yaw ?? 0)) * e, pitch: act.pitch ?? 0 };
  const dx = act.look[0] - pos[0], dy = act.look[1] - pos[1], dz = act.look[2] - pos[2];
  return { x: pos[0], y: pos[1], z: pos[2], yaw: Math.atan2(-dx, -dy), pitch: Math.atan2(dz, Math.hypot(dx, dy)) };
}

const introCamera = (T: number): FlyCamera => (T < ACT2_AT ? shot(ACT1, T) : shot(ACT2, T - ACT2_AT));

// The viewer is fixed on the summer solstice (21 June): sunrise ~05:20, sunset ~22:00 (CEST). Act 1 runs from night into morning, act 2 from afternoon into sunset.
const introHour = (T: number) => T < ACT2_AT
  ? 4.0 + 5.5 * Math.min(1, T / ACT2_AT)   // 4 am → 9:30 am across act 1
  : 12.0 + 4.0 * ease((T - ACT2_AT) / ACT2.len);
const HOUR_DAY = 16;  // late afternoon
const HOUR_NIGHT = 23; // deep dusk, lights on
const ROOM_HOUR = HOUR_NIGHT;

const SOLSTICE = `${new Date().getFullYear()}-06-21`;
const todayDaylight = (hour: number): Daylight => ({ date: SOLSTICE, hour });


export default function Viewer() {
  // All doors start open; clicking a door in the 3D view opens or closes it.
  const CLOSED_BY_DEFAULT = new Set(['d-voordeur', 'd-toilet', 'd-mk', 'd-ik', 'd-berging']);
  const [doorModes, setDoorModes] = useState<Record<string, DoorMode>>(() => Object.fromEntries(
    defaultPlan.openings.filter(o => o.kind !== 'window').map(o => [o.id, CLOSED_BY_DEFAULT.has(o.id) ? 'closed' : 'open']),
  ));
  const LOCKED_CLOSED = new Set(['d-voordeur']);
  const toggleDoor = (id: string) => { if (LOCKED_CLOSED.has(id)) return; setDoorModes(m => ({ ...m, [id]: (m[id] ?? 'open') === 'closed' ? 'open' : 'closed' })); };
  const [player, setPlayer] = useState<Player>(START_PLAYER);
  const flyRef = useRef<FlyCamera>(START_FLY);
  const [teleportSeq, setTeleportSeq] = useState(0);
  const playerScriptRef = useRef<PlayerScript | null>(null);
  const script = useRef<FlyCamera | null>(introCamera(0));
  const [phase, setPhase] = useState<'intro' | 'room'>('intro');
  const [veil, setVeil] = useState(true); // initial black while campus loads
  const [hour, setHour] = useState(introHour(0));
  const [title, setTitle] = useState<0 | 1 | 2 | 3>(0); // 1=Diemen 2=Willow III 3=(unused)
  const [guzhai, setGuzhai] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<'day' | 'night'>('day');
  const [timeLabel, setTimeLabel] = useState<string | null>(null);
  const timeLabelTimer = useRef<number>(0);

  useEffect(() => {
    const timers: number[] = [];
    let raf = 0, t0 = 0, done = false;
    const at = (sec: number, fn: () => void) => timers.push(window.setTimeout(fn, sec * 1000));
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      cancelAnimationFrame(raf);
      setTitle(0);
      setHour(HOUR_DAY);
      setTimeOfDay('day');
      // 古宅 appears immediately, then fades out after 3 s
      setGuzhai(true);
      timers.push(window.setTimeout(() => setGuzhai(false), 3000));
      // Act 3: hand off to Walk3D's internal playerScript — no React re-renders per frame
      script.current = null;
      setPlayer(ACT3_FROM);
      setTeleportSeq(s => s + 1);
      playerScriptRef.current = { from: ACT3_FROM, to: ACT3_TO, t0: performance.now(), len: ACT3_LEN };
      setPhase('room');
    };
    const start = () => {
      t0 = performance.now();
      setVeil(false); // hard cut: reveal scene
      const tick = () => {
        const T = (performance.now() - t0) / 1000;
        script.current = introCamera(T);
        const h = Math.round(introHour(T) * 60) / 60;
        setHour(prev => (prev === h ? prev : h));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      at(1.5, () => setTitle(1));                    // "Diemen" appears (hard cut)
      at(ACT2_AT, () => { setTitle(0); setTitle(2); }); // hard cut: Diemen off, Willow III on
      at(INTRO_END, finish);
    };
    timers.push(window.setTimeout(start, 1500)); // hold black while the campus loads
    const skip = () => finish();
    window.addEventListener('keydown', skip);
    return () => { done = true; timers.forEach(clearTimeout); cancelAnimationFrame(raf); window.removeEventListener('keydown', skip); };
  }, []);

  const intro = phase === 'intro';
  const toggleTime = () => setTimeOfDay(t => {
    const next = t === 'night' ? 'day' : 'night';
    setHour(next === 'day' ? HOUR_DAY : HOUR_NIGHT);
    setTimeLabel(next === 'day' ? 'Summer · 4pm' : 'Summer · 11pm');
    clearTimeout(timeLabelTimer.current);
    timeLabelTimer.current = window.setTimeout(() => setTimeLabel(null), 2500);
    return next;
  });

  return (
    <div className="viewer-root" style={{ position: 'fixed', inset: 0, display: 'flex', background: '#000', overflow: 'hidden' }}>
      <Walk3D
        plan={defaultPlan}
        eyeHeight={1600}
        player={player}
        onMove={setPlayer}
        flyCamera={flyRef.current}
        teleportSeq={teleportSeq}
        showFurniture
        highQuality
        lightsOn={intro ? false : timeOfDay === 'night'}
        fov={intro ? 80 : 85}
        aoSamples={16}
        daylight={todayDaylight(hour)}
        mode={intro ? 'neighbourhood' : 'room'}
        scripted={script}
        playerScript={playerScriptRef}
        chrome={!intro}
        doorModes={doorModes}
        onToggleDoor={toggleDoor}
        tileUrl="/floor-tile-beige.png"
        tileW={910}
        tileH={450}
        hotspots={intro ? [] : hotspots}
        outdoorDetail={intro ? 'massing' : 'auto'}
      />
      <div className={`intro-title intro-title--big${title === 1 ? ' on' : ''}`}>
        <div>Diemen Zuid</div>
        <div className="intro-title__sub">Amsterdam</div>
      </div>
      <div className={`intro-title intro-title--willow${title === 2 ? ' on' : ''}`}>
        <div>Willow</div>
        <div className="intro-title__sub">Green Gallery</div>
      </div>
      <div className={`intro-guzhai${guzhai ? ' on' : ''}`}>
        <span className="intro-guzhai__zh">古宅</span>
        <span className="intro-guzhai__nl">Huis van Gu</span>
      </div>
      {intro && <button className="intro-skip" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))}>Skip</button>}
      {!intro && (
        <button className="viewer-time-toggle" onClick={toggleTime} title={timeOfDay === 'night' ? 'Switch to day' : 'Switch to night'}>
          {timeOfDay === 'night' ? '☾' : '☀'}
        </button>
      )}
      <div className={`viewer-time-label${timeLabel ? ' on' : ''}`}>{timeLabel ?? ''}</div>
      <div className={`intro-veil${veil ? ' on' : ''}`} />
    </div>
  );
}
