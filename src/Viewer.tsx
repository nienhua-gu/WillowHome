import { useEffect, useMemo, useRef, useState } from 'react';
import guzhaiSvg from './assets/guzhai.svg';
import { onLoadProgress } from './loadProgress';
import { LITE_LIGHTS } from './scene/core';
import FloorPlanOverlay from './FloorPlanOverlay';
import { localizeHotspot, STRINGS, type Lang } from './i18n';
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
// Title padding (px) to the screen edge; fitted text grows until it reaches it.
const PAD = 24;

// Scales its text so it fills the screen width minus PAD (at most half the height).
function FitText({ children, className }: { children: string; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = '100px';
      const r = el.getBoundingClientRect();
      const maxW = window.innerWidth - 2 * PAD;
      const maxH = (window.innerHeight - 2 * PAD) / 2;
      const k = Math.min(maxW / r.width, maxH / r.height);
      el.style.fontSize = `${Math.floor(100 * k)}px`;
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return <div ref={ref} className={className}>{children}</div>;
}

const ACT2_AT = 4;  // seconds when act 2 starts
const ACT1: Act = { from: [-46017, 80252, 22285], to: [-46017, 70252, 22285], yaw: -0.002, pitch: -0.096, len: ACT2_AT };
const ACT2: Act = { from: [-34888, 40991, 379], to: [-31567, 40991, 379], yaw: -0.594, yaw2: -0.55, pitch: 0.24, len: 4 };
const INTRO_END = ACT2_AT + ACT2.len; // 8 s
// localStorage key that remembers V mode (controls hidden, sharper shadows) between visits.
const UI_HIDDEN_KEY = 'viewer-ui-hidden';
const HOUR_STEP = LITE_LIGHTS ? 30 : 15; // minutes per intro clock step
// Loading screen: shown at least LOAD_MIN s; once every asset is in and nothing new has
// started for LOAD_SETTLE s, it fades out (LOAD_FADE s) into act 1. LOAD_MAX caps the wait.
const LOAD_MIN = 1.2;
const LOAD_SETTLE = 0.5;
const LOAD_FADE = 0.8;
const LOAD_MAX = 30;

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
  ? 8.5   // act 1: fixed 8:30 am — bright morning, no night-lighting overhead
  : 12.0 + 4.0 * ease((T - ACT2_AT) / ACT2.len); // act 2: noon → 4 pm
const HOUR_DAY = 16;  // late afternoon
const HOUR_NIGHT = 23; // deep dusk, lights on
const ROOM_HOUR = HOUR_NIGHT;

const SOLSTICE = `${new Date().getFullYear()}-06-21`;
const todayDaylight = (hour: number): Daylight => ({ date: SOLSTICE, hour });


export default function Viewer({ lang, onLang }: { lang: Lang; onLang: (l: Lang) => void }) {
  const t = STRINGS[lang];
  const localHotspots = useMemo(() => hotspots.map(h => localizeHotspot(h, lang)), [lang]);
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
  const [veil, setVeil] = useState(true); // loading screen until the campus models are in
  const [loadPct, setLoadPct] = useState(0);
  const [showPlan, setShowPlan] = useState(false);
  // Hide all on-screen controls (for clean screenshots): V on a keyboard toggles them.
  const [uiHidden, setUiHidden] = useState(() => {
    try { return localStorage.getItem(UI_HIDDEN_KEY) === '1'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem(UI_HIDDEN_KEY, uiHidden ? '1' : '0'); } catch { /* private mode */ }
  }, [uiHidden]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'v' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return; // plain V only
      if ((e.target as HTMLElement | null)?.closest?.('input, textarea')) return;
      setUiHidden(h => !h);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [hour, setHour] = useState(8.5);
  const [title, setTitle] = useState<0 | 1 | 2 | 3>(0); // 1=Diemen 2=Willow III 3=(unused)
  const [guzhai, setGuzhai] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState<'day' | 'night'>('day');
  // Day/night button: expands into a pill with the time label on hover (mouse) or on a first tap (touch).
  const [timeOpen, setTimeOpen] = useState(false);
  const timeCloseTimer = useRef<number>(0);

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
      setVeil(false); // skip may come while still loading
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
      setVeil(false); // loading screen fades out over act 1
      const tick = () => {
        const T = (performance.now() - t0) / 1000;
        script.current = introCamera(T);
        // Step the clock in coarse steps: every change re-renders, redraws the shadow map and may rebuild the sky
        // environment. Per-minute steps meant ~60 updates a second and crashed phones; 15 min (30 on touch) is ~16 (8).
        const h = Math.round(introHour(T) * 60 / HOUR_STEP) * HOUR_STEP / 60;
        setHour(prev => (prev === h ? prev : h));
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      at(1.5, () => setTitle(1));                    // "Diemen" appears (hard cut)
      at(ACT2_AT, () => { setTitle(0); setTitle(2); }); // hard cut: Diemen off, Willow III on
      at(INTRO_END, finish);
    };
    // Start act 1 once all models and textures are loaded (and the screen has shown LOAD_MIN s).
    const shownAt = performance.now();
    let settle = 0, started = false;
    const go = () => { if (started || done) return; started = true; stopProgress(); start(); };
    const stopProgress = onLoadProgress((l, t) => {
      setLoadPct(t ? l / t : 0);
      clearTimeout(settle);
      if (t > 0 && l >= t) {
        const wait = Math.max(LOAD_SETTLE, LOAD_MIN - (performance.now() - shownAt) / 1000);
        settle = window.setTimeout(go, wait * 1000);
      }
    });
    timers.push(window.setTimeout(go, LOAD_MAX * 1000));
    const skip = () => finish();
    window.addEventListener('keydown', skip);
    return () => { done = true; stopProgress(); clearTimeout(settle); timers.forEach(clearTimeout); cancelAnimationFrame(raf); window.removeEventListener('keydown', skip); };
  }, []);

  const intro = phase === 'intro';
  const toggleTime = () => setTimeOfDay(t => {
    const next = t === 'night' ? 'day' : 'night';
    setHour(next === 'day' ? HOUR_DAY : HOUR_NIGHT);
    return next;
  });

  return (
    <div className={`viewer-root${uiHidden ? ' ui-hidden' : ''}`} style={{ position: 'fixed', inset: 0, display: 'flex', background: '#000', overflow: 'clip' }}>
      <Walk3D
        plan={defaultPlan}
        eyeHeight={1600}
        player={player}
        onMove={setPlayer}
        flyCamera={flyRef.current}
        teleportSeq={teleportSeq}
        showFurniture
        highQuality={!LITE_LIGHTS} // phones: no ambient-occlusion pass or soft shadows (GPU memory)
        lightsOn={!intro && timeOfDay === 'night'} // lights on at night only
        fov={intro ? 80 : 85}
        aoSamples={16}
        daylight={todayDaylight(hour)}
        mode={intro ? 'neighbourhood' : 'room'}
        scripted={script}
        playerScript={playerScriptRef}
        chrome={!intro}
        fullscreenButton={false}
        doorModes={doorModes}
        onToggleDoor={toggleDoor}
        tileUrl="/floor-tile-beige.png"
        tileW={910}
        tileH={450}
        hotspots={intro ? [] : localHotspots}
        hint={t.walkHint}
        hqShadows={uiHidden} // V (screenshot mode) also sharpens the shadows
      />
      {!intro && showPlan && <FloorPlanOverlay plan={defaultPlan} player={player} t={t} />}
      {!intro && (
        <div className="viewer-topbar">
          <button className="viewer-pill" onClick={() => onLang(lang === 'en' ? 'zh-TW' : 'en')}>{t.langSwitch}</button>
          <button className="viewer-pill" onClick={() => setShowPlan(v => !v)}>{showPlan ? t.close : t.floorPlan}</button>
        </div>
      )}
      <div className={`intro-title${title === 1 ? ' on' : ''}`}>
        <div className="intro-title__label">{t.location}</div>
        <FitText className="intro-title__main">Diemen</FitText>
        <div className="intro-title__sub">{t.diemenSub}</div>
      </div>
      <div className={`intro-title${title === 2 ? ' on' : ''}`}>
        <div className="intro-title__label">{t.project}</div>
        <FitText className="intro-title__main">Willow III</FitText>
        <div className="intro-title__sub">{t.willowSub}</div>
      </div>
      <div className={`intro-guzhai${guzhai ? ' on' : ''}`}>
        <img className="intro-guzhai__zh" src={guzhaiSvg} alt="古宅" />
        <span className="intro-guzhai__nl">{t.guzhaiSub}</span>
      </div>
      {intro && <button className="intro-skip" onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))}>{t.skip}</button>}
      {!intro && (
        <button
          className={`viewer-time-toggle${timeOpen ? ' open' : ''}`}
          title={timeOfDay === 'night' ? t.switchToDay : t.switchToNight}
          onPointerEnter={e => { if (e.pointerType === 'mouse') setTimeOpen(true); }}
          onPointerLeave={e => { if (e.pointerType === 'mouse') setTimeOpen(false); }}
          onPointerUp={e => {
            if (e.pointerType === 'mouse') { toggleTime(); return; }
            // Touch: the first tap only opens the label; a tap on the open pill switches day/night.
            if (timeOpen) toggleTime(); else setTimeOpen(true);
            clearTimeout(timeCloseTimer.current);
            timeCloseTimer.current = window.setTimeout(() => setTimeOpen(false), 3000);
          }}
        >
          <span className="viewer-time-toggle__label">{timeOfDay === 'night' ? t.summerNight : t.summerDay}</span>
          <span className="viewer-time-toggle__icon">{timeOfDay === 'night' ? '☾' : '☀'}</span>
        </button>
      )}
      <div className={`intro-veil${veil ? ' on' : ''}`} style={{ transitionDuration: `${LOAD_FADE}s` }}>
        <div className="intro-loader">
          <img className="intro-loader__logo" src={guzhaiSvg} alt="古宅" />
          <div className="intro-loader__bar"><div style={{ transform: `scaleX(${loadPct})` }} /></div>
        </div>
      </div>
    </div>
  );
}
