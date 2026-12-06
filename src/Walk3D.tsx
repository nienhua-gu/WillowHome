import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { M, enableShadows, unitElevation, LITE_LIGHTS } from './scene/core';
import { buildFurniture, furnitureSegments } from './scene/furniture/index';
import { type Daylight, fitSunAround, solarPosition, sunDirection } from './scene/lighting';
import { setNightLights } from './scene/site/facade';
import { glbAnchors, loadNeighbourGlbs, setGlbNightLights } from './scene/site/neighboursGlb';
import GlbDebugPanel from './scene/site/GlbDebugPanel';
import { buildSite } from './scene/site/index';
import { type Door, type DoorMode, buildScene, collide, collisionSegments, doorSegments, setCeilingLights, cullLights } from './scene/unit';
import { setHorizontalFov, toggleFullscreen } from './scene/view';
import type { Hotspot, Plan } from './types';
export type { Daylight } from './scene/lighting';
export type { DoorMode } from './scene/unit';

export type Player = { x: number; y: number; yaw: number; pitch?: number }; // plan mm, yaw/pitch radians
export type FlyCamera = { x: number; y: number; z: number; yaw: number; pitch: number }; // plan mm, z is height
export type ViewMode = 'room' | 'neighbourhood';
// playerScript: a ref to an in-progress room-mode camera glide. Walk3D reads it every tick;
// set current to null when done. Avoids setState-per-frame re-renders during act 3.
export type PlayerScript = { from: Player; to: Player; t0: number; len: number };
type Props = { plan: Plan; eyeHeight: number; player: Player; onMove: (p: Player) => void; flyCamera: FlyCamera; teleportSeq: number; showFurniture: boolean; highQuality: boolean; lightsOn: boolean; fov: number; aoSamples: number; daylight: Daylight; mode: ViewMode; onFly?: (f: FlyCamera) => void; flyTo?: { x: number; y: number; seq: number }; doorModes: Record<string, DoorMode>; onToggleDoor: (id: string) => void; tileUrl: string; tileW: number; tileH: number; hotspots?: Hotspot[]; scripted?: { current: FlyCamera | null }; playerScript?: { current: PlayerScript | null }; chrome?: boolean; fullscreenButton?: boolean; hint?: string; hqShadows?: boolean };

// Shadows and point/spot lights only exist within this distance of the camera (metres).
const SHADOW_RANGE = 50, LIGHT_RANGE = 50;
// Screenshot mode (hqShadows): a bigger shadow map over a tighter area around the camera, so shadows come out sharper.
const HQ_SHADOW_RANGE = 20, HQ_SHADOW_MAP = 8192, SHADOW_MAP = 4096;
const shadowRange = { current: SHADOW_RANGE };
// GLB buildings/site beyond this distance (metres) are hidden; campus radius is ~200 m.
const GLB_CULL_DIST = 180;

// Virtual joystick for touch/mobile: a draggable pad in the bottom-left corner.
// Sets joystick.current.{fwd,strafe} in [-1,1]; the rAF tick reads those each frame.
function VirtualJoystick({ joystick }: { joystick: React.RefObject<{ fwd: number; strafe: number }> }) {
  const baseRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const touchId = useRef<number | null>(null);
  const BASE_R = 70; // radius of the outer ring (px), approximate match for clamp(140px,28vw,200px)/2

  useEffect(() => {
    const base = baseRef.current;
    if (!base) return;
    const onStart = (e: TouchEvent) => {
      if (touchId.current !== null) return;
      const t = e.changedTouches[0];
      touchId.current = t.identifier;
      e.preventDefault();
    };
    const onMove = (e: TouchEvent) => {
      if (touchId.current === null) return;
      const t = Array.from(e.changedTouches).find(x => x.identifier === touchId.current);
      if (!t) return;
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = t.clientX - cx, dy = t.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > BASE_R) { dx = dx / dist * BASE_R; dy = dy / dist * BASE_R; }
      if (knobRef.current) { knobRef.current.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`; }
      if (joystick.current) { joystick.current.fwd = -dy / BASE_R; joystick.current.strafe = dx / BASE_R; }
      e.preventDefault();
    };
    const onEnd = (e: TouchEvent) => {
      if (!Array.from(e.changedTouches).find(x => x.identifier === touchId.current)) return;
      touchId.current = null;
      if (joystick.current) { joystick.current.fwd = 0; joystick.current.strafe = 0; }
      if (knobRef.current) knobRef.current.style.transform = 'translate(-50%, -50%)';
    };
    base.addEventListener('touchstart', onStart, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', onEnd);
    return () => {
      base.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onEnd);
    };
  }, [joystick]);

  return (
    <div className="vjoy-base" ref={baseRef}>
      <div className="vjoy-knob" ref={knobRef} />
    </div>
  );
}

// Puts the hotspot card above its dot (below it if there is no room), kept CARD_MARGIN px inside the view.
const CARD_MARGIN = 12;
const CARD_GAP = 24; // between the dot and the card
function placeCard(el: HTMLDivElement | null, sx: number, sy: number) {
  const view = el?.offsetParent as HTMLElement | null;
  if (!el || !view) return;
  const w = el.offsetWidth, h = el.offsetHeight, vw = view.clientWidth, vh = view.clientHeight;
  const left = Math.min(Math.max(sx - w / 2, CARD_MARGIN), vw - w - CARD_MARGIN);
  let top = sy - CARD_GAP - h;
  if (top < CARD_MARGIN) top = sy + CARD_GAP;
  top = Math.min(Math.max(top, CARD_MARGIN), vh - h - CARD_MARGIN);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

// Minimum gap between sky environment rebuilds while the time animates; longer on phones (GPU memory churn).
const ENV_REBUILD_MS = LITE_LIGHTS ? 1500 : 250;

export default function Walk3D({ plan, eyeHeight, player, onMove, flyCamera, teleportSeq, showFurniture, highQuality, lightsOn, fov, aoSamples, daylight, mode, onFly, flyTo, doorModes, onToggleDoor, tileUrl, tileW, tileH, hotspots = [], scripted, playerScript, chrome = true, fullscreenButton = true, hint, hqShadows = false }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const fpsRef = useRef<HTMLDivElement>(null);
  // Virtual joystick state: fwd/strafe in [-1, 1], set by touch UI, read by tick loop.
  const joystick = useRef({ fwd: 0, strafe: 0 });
  const gtaoRef = useRef<GTAOPass | null>(null);
  const sunDir = useRef(new THREE.Vector3(0, 1, 0));
  const lastFit = useRef(new THREE.Vector3(1e9, 0, 1e9));
  const envBuilt = useRef(0);
  const envTimer = useRef(0);
  const state = useRef({ player: { ...player }, pitch: player.pitch ?? -0.45, eye: eyeHeight, fov, segs: collisionSegments(plan), onMove, doorModes, onToggleDoor, highQuality, mode,
    fly: { ...flyCamera }, onFly });
  const sceneRef = useRef<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; group?: THREE.Group; furniture?: THREE.Group; doors: Door[]; sun: THREE.DirectionalLight; renderer: THREE.WebGLRenderer; unitRoot: THREE.Group; massing: THREE.Group; sky: Sky; envSky: Sky; envScene: THREE.Scene; pmrem: THREE.PMREMGenerator; roomEnv: THREE.Texture; skyEnv: THREE.WebGLRenderTarget | null } | null>(null);

  (state.current as { joystick?: { fwd: number; strafe: number } }).joystick = joystick.current;
  (state.current as { playerScript?: { current: PlayerScript | null } }).playerScript = playerScript;
  state.current.eye = eyeHeight;
  state.current.fov = fov;
  state.current.onMove = onMove;
  state.current.doorModes = doorModes;
  state.current.onToggleDoor = onToggleDoor;
  state.current.highQuality = highQuality;
  state.current.mode = mode;
  state.current.onFly = onFly;
  (state.current as { scripted?: { current: FlyCamera | null }; daylight?: Daylight }).scripted = scripted;
  (state.current as { scripted?: { current: FlyCamera | null }; daylight?: Daylight }).daylight = daylight;

  useEffect(() => {
    if (flyTo) Object.assign(state.current.fly, { x: flyTo.x, y: flyTo.y });
  }, [flyTo?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { state.current.player = { ...player }; }, [teleportSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const maxRatio = Math.min(window.devicePixelRatio, 2);
    let ratio = maxRatio;
    renderer.setPixelRatio(ratio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.4;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // The sun never moves, so the shadow map is only redrawn when something that casts shadows changes.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcfe3f5);

    // Image-based ambient light stands in for indirect bounce light (approximate GI).
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    const sky = new Sky();
    sky.name = 'sky';
    sky.scale.setScalar(1000);
    sky.material.uniforms.turbidity.value = 5;
    sky.material.uniforms.rayleigh.value = 1.2;
    sky.material.uniforms.mieCoefficient.value = 0.004;
    sky.material.uniforms.mieDirectionalG.value = 0.8;
    sky.userData.noShadow = true;
    sky.material.userData.noShadow = true;
    scene.add(sky);
    // A copy of the sky in its own scene is baked into the outdoor environment map whenever the sun moves.
    const envSky = new Sky();
    envSky.scale.setScalar(50);
    envSky.material.uniforms.turbidity.value = 5;
    envSky.material.uniforms.rayleigh.value = 1.2;
    envSky.material.uniforms.mieCoefficient.value = 0.004;
    envSky.material.uniforms.mieDirectionalG.value = 0.8;
    const envScene = new THREE.Scene();
    envScene.add(envSky);
    scene.environmentIntensity = 0.6;
    const hemi = new THREE.HemisphereLight(0xdbeaff, 0xc9a77c, 0.35); // sky above, floor bounce below
    hemi.name = 'hemi';
    scene.add(hemi);

    // Low afternoon sun through the facade (west, -x); shadow frustum covers the whole unit.
    const sun = new THREE.DirectionalLight(0xfff1dc, 3.2);
    sun.position.set(-6.5, 4.2, 9.5);
    sun.target.position.set(3, 0, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(Math.min(4096, renderer.capabilities.maxTextureSize), Math.min(4096, renderer.capabilities.maxTextureSize));
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 0.5, far: 30 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);

    const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 100);
    const unitRoot = new THREE.Group();
    const { group: massing } = buildSite(plan);
    enableShadows(massing);
    scene.add(unitRoot, massing);
    sceneRef.current = { scene, camera, doors: [], sun, renderer, unitRoot, massing, sky, envSky, envScene, pmrem, roomEnv: envTex, skyEnv: null };
    const cleanupGlbs = loadNeighbourGlbs(massing);
    gtaoRef.current = null;

    // Contact shadows in corners and under furniture (ground-truth ambient occlusion).
    // Half-float keeps highlights above 1.0 for the bloom pass; MSAA restores the edge antialiasing that
    // rendering into an offscreen target would otherwise lose.
    const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    composer.addPass(new RenderPass(scene, camera));
    const gtao = new GTAOPass(scene, camera, 1, 1);
    gtao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.5, thickness: 1, scale: 1.2, samples: aoSamples });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: aoSamples });
    gtao.blendIntensity = 0.9;
    composer.addPass(gtao);
    gtaoRef.current = gtao;
    // Soft glow around bright sources only: the sun disc, lamp shades and sunlit glass.
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.6, 1.4));
    composer.addPass(new OutputPass());
    camera.rotation.order = 'YXZ';

    const rayc = new THREE.Raycaster();
    const occluded = new Set<string>();
    let lastOcclusion = 0;
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setPixelRatio(ratio);
      composer.setPixelRatio(ratio);
      renderer.setSize(w, h);
      composer.setSize(w, h);
      camera.aspect = w / h;
      setHorizontalFov(camera, state.current.fov);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // Keys only steer while the 3D view has focus; looking is click-and-drag so the cursor stays visible.
    const keys = new Set<string>();
    const canvas = renderer.domElement;
    canvas.tabIndex = 0;
    let dragging = false, moved = 0;
    const ray = new THREE.Raycaster();
    const down = (e: KeyboardEvent) => {
      if (e.code === 'KeyF') toggleFullscreen(el);
      keys.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    };
    const up = (e: KeyboardEvent) => keys.delete(e.code);
    const blur = () => keys.clear();
    const press = (e: PointerEvent) => { canvas.focus(); dragging = true; moved = 0; canvas.setPointerCapture(e.pointerId); };
    const release = (e: PointerEvent) => {
      dragging = false;
      if (moved > 4 || !sceneRef.current) return;
      const r = canvas.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      const leaves = sceneRef.current.doors.filter(d => d.pivot.visible).map(d => d.leaf);
      const hit = ray.intersectObjects(leaves, true)[0];
      if (hit && hit.distance < 3) state.current.onToggleDoor(hit.object.userData.doorId);
    };
    const look = (e: PointerEvent) => {
      if (!dragging) return;
      moved += Math.abs(e.movementX) + Math.abs(e.movementY);
      const s = state.current;
      if (s.mode === 'neighbourhood') {
        s.fly.yaw += e.movementX * 0.004;
        s.fly.pitch = Math.max(-1.5, Math.min(1.5, s.fly.pitch + e.movementY * 0.004));
        return;
      }
      s.player.yaw += e.movementX * 0.004;
      s.pitch = Math.max(-1.4, Math.min(1.4, s.pitch + e.movementY * 0.004));
    };
    canvas.addEventListener('keydown', down);
    canvas.addEventListener('keyup', up);
    canvas.addEventListener('blur', blur);
    canvas.addEventListener('pointerdown', press);
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointermove', look);

    let last = performance.now(), lastReport = 0, lastCull = 0, raf = 0;
    // Adaptive resolution: lower the pixel ratio while frames are slow, raise it again when there is headroom.
    let frameMs = 16, frames = 0, lastScale = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      frameMs += (now - last - frameMs) * 0.05;
      frames++;
      last = now;
      if (now - lastScale > 1000) {
        // In neighbourhood mode cap pixel ratio at 1.0 to ease GPU pressure from the large campus scene.
        const cap = state.current.mode === 'neighbourhood' ? Math.min(maxRatio, 1.0) : maxRatio;
        const next = frameMs > 22 ? Math.max(0.75, ratio - 0.25) : frameMs < 15 ? Math.min(cap, ratio + 0.25) : Math.min(cap, ratio);
        if (next !== ratio) { ratio = next; resize(); }
        if (fpsRef.current) fpsRef.current.textContent = `${Math.round((frames * 1000) / (now - lastScale))} fps · ${ratio.toFixed(2)}x`;
        frames = 0;
        lastScale = now;
      }
      const s = state.current, p = s.player;
      const jstick = (state.current as { joystick?: { fwd: number; strafe: number } }).joystick ?? { fwd: 0, strafe: 0 };
      const fwd = ((keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0)) || jstick.fwd;
      const strafe = ((keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0)) || jstick.strafe;
      const script = (s as { scripted?: { current: FlyCamera | null } }).scripted?.current;
      if (s.mode === 'neighbourhood' && script) {
        Object.assign(s.fly, script);
      } else if (s.mode === 'neighbourhood') {
        const fl = s.fly;
        const rise = (keys.has('KeyE') || keys.has('Space') ? 1 : 0) - (keys.has('KeyQ') || keys.has('KeyC') ? 1 : 0);
        const v = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 25000 : 8000) * dt;
        const sy = Math.sin(fl.yaw), cy = Math.cos(fl.yaw), cp = Math.cos(fl.pitch), sp = Math.sin(fl.pitch);
        fl.x += (-sy * cp * fwd + cy * strafe) * v;
        fl.y += (-cy * cp * fwd - sy * strafe) * v;
        fl.z = Math.max(300, fl.z + (sp * fwd + rise) * v);
      } else {
        const ps = (s as { playerScript?: { current: PlayerScript | null } }).playerScript?.current;
        if (ps) {
          const easeT = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
          const u = easeT((performance.now() - ps.t0) / 1000 / ps.len);
          p.x   = ps.from.x   + (ps.to.x   - ps.from.x)   * u;
          p.y   = ps.from.y   + (ps.to.y   - ps.from.y)   * u;
          p.yaw = ps.from.yaw + (ps.to.yaw - ps.from.yaw) * u;
          s.pitch = (ps.from.pitch ?? 0) + ((ps.to.pitch ?? 0) - (ps.from.pitch ?? 0)) * u;
          if (u >= 1) (s as { playerScript?: { current: PlayerScript | null } }).playerScript!.current = null;
        } else if (fwd || strafe) {
          const speed = (keys.has('ShiftLeft') ? 2600 : 1300) * dt / Math.hypot(fwd, strafe);
          const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw);
          p.x += (-sin * fwd + cos * strafe) * speed;
          p.y += (-cos * fwd - sin * strafe) * speed;
          collide(p, s.segs);
        }
      }
      for (const d of sceneRef.current?.doors ?? []) {
        const mode = s.doorModes[d.id] ?? 'open';
        d.pivot.visible = mode !== 'hidden';
        const target = mode === 'closed' ? 0 : 1;
        if (d.t !== target) renderer.shadowMap.needsUpdate = true;
        d.t += Math.sign(target - d.t) * Math.min(Math.abs(target - d.t), dt * 2.5);
        d.pivot.rotation.y = -(d.closed + d.delta * d.t);
      }
      if (s.mode === 'neighbourhood') {
        camera.position.set(s.fly.x * M, s.fly.z * M, s.fly.y * M);
        camera.rotation.set(s.fly.pitch, s.fly.yaw, 0);
      } else {
        camera.position.set(p.x * M, (unitElevation() + s.eye) * M, p.y * M);
        camera.rotation.set(s.pitch, p.yaw, 0);
      }
      sky.position.copy(camera.position);
      // Every frame: distance-cull GLB anchors to reduce GPU load on the large campus scene.
      if (sceneRef.current) {
        const cx = camera.position.x, cz = camera.position.z;
        for (const a of glbAnchors) {
          a.group.visible = Math.hypot(cx - a.x, cz - a.z) < GLB_CULL_DIST;
        }
      }
      // Every 300 ms: switch off lights beyond LIGHT_RANGE, re-aim shadow area.
      if (now - lastCull > 300 && sceneRef.current) {
        lastCull = now;
        cullLights(sceneRef.current.unitRoot, camera.position, LIGHT_RANGE);
        const cp = camera.position, lf = lastFit.current;
        if (Math.hypot(cp.x - lf.x, cp.z - lf.z) > 12 || Math.abs(cp.y - lf.y) > 12) {
          fitSunAround(sceneRef.current.sun, sunDir.current, cp, shadowRange.current);
          lf.copy(cp);
          renderer.shadowMap.needsUpdate = true;
        }
      }
      if (s.highQuality) composer.render();
      else renderer.render(scene, camera);
      // Project hotspot world positions to screen for the overlay.
      {
        const W = el.clientWidth, H = el.clientHeight;
        // Occlusion: every ~100 ms ray-cast from the eye to each hotspot against the walls, floor and doors
        // (not the furniture, which the dots sit on). A hit before the dot hides it.
        if (now - lastOcclusion > 100) {
          lastOcclusion = now;
          occluded.clear();
          const walls = sceneRef.current?.group;
          if (walls && s.mode === 'room') {
            walls.updateMatrixWorld();
            const targets: THREE.Object3D[] = [];
            walls.traverse(o => { if (o instanceof THREE.Mesh && o.visible && !(o.material as THREE.Material).transparent) targets.push(o); });
            for (const h of hotspotsRef.current) {
              const to = new THREE.Vector3(h.x * M, (unitElevation() + h.z) * M, h.y * M);
              const dir = to.clone().sub(camera.position), dist = dir.length();
              rayc.set(camera.position, dir.normalize());
              rayc.far = Math.max(0, dist - 0.15);
              if (rayc.intersectObjects(targets, false).length) occluded.add(h.id);
            }
          }
        }
        const projected = hotspotsRef.current.map(h => {
          const v = new THREE.Vector3(h.x * M, (unitElevation() + h.z) * M, h.y * M).project(camera);
          return { id: h.id, sx: (v.x * 0.5 + 0.5) * W, sy: (-v.y * 0.5 + 0.5) * H, behind: v.z > 1 || occluded.has(h.id) };
        });
        screenHotspotsRef.current = projected;
      }
      if (now - lastReport > 80) {
        lastReport = now;
        if (s.mode === 'room') s.onMove({ ...p, pitch: s.pitch });
        else s.onFly?.({ ...s.fly });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cleanupGlbs();
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('keydown', down);
      canvas.removeEventListener('keyup', up);
      canvas.removeEventListener('blur', blur);
      canvas.removeEventListener('pointerdown', press);
      canvas.removeEventListener('pointerup', release);
      canvas.removeEventListener('pointermove', look);
      composer.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
    };
  }, []);

  const tileImgRef = useRef<HTMLImageElement | null>(null);
  const [tileImgReady, setTileImgReady] = useState(false);
  useEffect(() => {
    setTileImgReady(false);
    const img = document.createElement('img');
    img.onload = () => { tileImgRef.current = img; setTileImgReady(true); };
    img.onerror = () => { tileImgRef.current = null; setTileImgReady(true); };
    img.src = tileUrl;
  }, [tileUrl]);

  // Rebuild geometry whenever the 2D plan or floor colour changes (wait for tile image).
  useEffect(() => {
    if (!tileImgReady) return;
    const ref = sceneRef.current;
    if (!ref) return;
    if (ref.group) {
      ref.unitRoot.remove(ref.group);
      ref.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    }
    const built = buildScene(plan, 0xffffff, tileImgRef.current ?? undefined, tileW, tileH);
    for (const d of built.doors) d.t = (state.current.doorModes[d.id] ?? 'open') === 'closed' ? 0 : 1;
    ref.group = built.group;
    ref.doors = built.doors;
    enableShadows(ref.group);
    ref.unitRoot.add(ref.group);
    if (ref.furniture) {
      ref.unitRoot.remove(ref.furniture);
      ref.furniture.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    }
    ref.furniture = buildFurniture(plan.furniture ?? []);
    ref.furniture.visible = showFurniture;
    enableShadows(ref.furniture);
    ref.unitRoot.add(ref.furniture);
    setCeilingLights(ref.group, lightsOn);
    setCeilingLights(ref.furniture, lightsOn);
  }, [plan, tileImgReady, tileW, tileH]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sceneRef.current?.group) setCeilingLights(sceneRef.current.group, lightsOn);
    if (sceneRef.current?.furniture) setCeilingLights(sceneRef.current.furniture, lightsOn);
  }, [lightsOn]);

  // The unit always sits at its storey inside the building; neighbourhood mode widens the sun's shadow area.
  useEffect(() => {
    const ref = sceneRef.current;
    if (!ref) return;
    const out = mode === 'neighbourhood';
    const elev = unitElevation() * M;
    ref.unitRoot.position.y = elev;
    ref.massing.visible = true;
    // Room mode keeps a small near plane for close walls, so its far plane stays shorter to preserve depth precision.
    const far = out ? 3000 : 1500;
    Object.assign(ref.camera, { near: out ? 0.3 : 0.05, far });
    ref.camera.updateProjectionMatrix();

    const { azimuth, elevation } = solarPosition(daylight);
    const dir = sunDirection(azimuth, elevation);
    const day = THREE.MathUtils.smoothstep(elevation, -6, 8); // civil twilight to full daylight
    const direct = THREE.MathUtils.smoothstep(elevation, -0.5, 12);
    ref.sky.material.uniforms.sunPosition.value.copy(dir);
    ref.envSky.material.uniforms.sunPosition.value.copy(dir);
    ref.scene.background = null;
    const horizon = new THREE.Color(0x0b1224).lerp(new THREE.Color(elevation < 10 ? 0xe9b98f : 0xc9d8e8), day);
    // Aerial haze builds up exponentially with distance (about 25% at 300 m), thicker when the low sun crosses more air.
    ref.scene.fog = new THREE.FogExp2(horizon, 0.0018 * (1 + 0.6 * (1 - direct)));

    // Outdoors the scene is lit by the sky itself; indoors the neutral room environment keeps the walls readable,
    // dimmed with the daylight.
    if (out) {
      // Rebuilding the sky environment is the costly part of a time change, so while the time is animating it is
      // refreshed at most every 250 ms (with a final rebuild once it settles); the light levels still follow every step.
      const rebuild = () => {
        envBuilt.current = performance.now();
        ref.skyEnv?.dispose();
        ref.skyEnv = ref.pmrem.fromScene(ref.envScene, 0, 0.1, 100);
        ref.scene.environment = ref.skyEnv.texture;
      };
      clearTimeout(envTimer.current);
      if (!ref.skyEnv || performance.now() - envBuilt.current > ENV_REBUILD_MS) rebuild();
      else envTimer.current = window.setTimeout(rebuild, ENV_REBUILD_MS);
      ref.scene.environmentIntensity = 0.03 + 0.5 * day;
    } else {
      ref.scene.environment = ref.roomEnv;
      ref.scene.environmentIntensity = 0.03 + 0.5 * day; // same as outdoors, so act 2 → 3 has no brightness jump
    }

    // One shadow map covers the whole campus in both modes, so neighbouring buildings and trees also shade the unit.
    sunDir.current = dir.clone();
    fitSunAround(ref.sun, dir, ref.camera.position, shadowRange.current);
    lastFit.current.copy(ref.camera.position);
    ref.sun.intensity = 3.6 * direct;
    ref.sun.color.set(0xff9a55).lerp(new THREE.Color(0xfff1dc), THREE.MathUtils.smoothstep(elevation, 0, 25));
    ref.sun.castShadow = highQuality && elevation > 0;
    ref.sun.shadow.radius = out ? 2 : 3;
    const hemi = ref.scene.getObjectByName('hemi') as THREE.HemisphereLight | undefined;
    if (hemi) hemi.intensity = 0.25 * (0.08 + 0.92 * day);
    // Lights come on in the campus windows from sunset, fully lit once it is dark.
    const nightLevel = 1 - THREE.MathUtils.smoothstep(elevation, -4, 4);
    setNightLights(nightLevel);
    setGlbNightLights(nightLevel);
    ref.sun.shadow.bias = -0.0002;
    ref.sun.shadow.normalBias = out ? 0.05 : 0.03;
    ref.renderer.shadowMap.needsUpdate = true;
    // Exposure: 0.2 in full daylight, 1.0 at night, 2-hour transition around sunrise/sunset.
    // At 52°N the sun travels ~15°/hr near the horizon, so 30° of elevation ≈ 2 hours.
    ref.renderer.toneMappingExposure = THREE.MathUtils.lerp(1.0, 0.2, THREE.MathUtils.smoothstep(elevation, 0, 15));
  }, [mode, daylight.date, daylight.hour, highQuality]);

  useEffect(() => {
    if (sceneRef.current) setHorizontalFov(sceneRef.current.camera, fov);
  }, [fov]);

  // Screenshot mode: sharper shadows (larger map, tighter area); back to normal when it ends.
  useEffect(() => {
    const ref = sceneRef.current;
    if (!ref) return;
    const max = ref.renderer.capabilities.maxTextureSize;
    const size = Math.min(hqShadows ? HQ_SHADOW_MAP : SHADOW_MAP, max);
    shadowRange.current = hqShadows ? HQ_SHADOW_RANGE : SHADOW_RANGE;
    ref.sun.shadow.mapSize.set(size, size);
    ref.sun.shadow.map?.dispose();
    ref.sun.shadow.map = null; // recreated at the new size on the next render
    ref.sun.shadow.radius = hqShadows ? 4 : (mode === 'neighbourhood' ? 2 : 3);
    fitSunAround(ref.sun, sunDir.current, ref.camera.position, shadowRange.current);
    lastFit.current.copy(ref.camera.position);
    ref.renderer.shadowMap.needsUpdate = true;
  }, [hqShadows]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    gtaoRef.current?.updateGtaoMaterial({ samples: aoSamples });
    gtaoRef.current?.updatePdMaterial({ samples: aoSamples });
  }, [aoSamples]);

  useEffect(() => {
    if (sceneRef.current) sceneRef.current.sun.castShadow = highQuality && solarPosition(daylight).elevation > 0;
  }, [highQuality]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (sceneRef.current?.furniture) sceneRef.current.furniture.visible = showFurniture;
  }, [showFurniture]);

  useEffect(() => {
    state.current.segs = [...collisionSegments(plan), ...doorSegments(plan, doorModes), ...(showFurniture ? furnitureSegments(plan.furniture ?? []) : [])];
  }, [plan, doorModes, showFurniture]);

  // Effects above rebuild or move shadow casters; redraw the (otherwise static) shadow map afterwards.
  useEffect(() => {
    if (sceneRef.current) sceneRef.current.renderer.shadowMap.needsUpdate = true;
  }, [plan, showFurniture, mode, highQuality, lightsOn, doorModes, daylight]);

  // Hotspot projected screen positions, updated from tick loop.
  type ScreenHotspot = { id: string; sx: number; sy: number; behind: boolean };
  const screenHotspotsRef = useRef<ScreenHotspot[]>([]);
  const [screenHotspots, setScreenHotspots] = useState<ScreenHotspot[]>([]);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const hotspotsRef = useRef(hotspots);
  hotspotsRef.current = hotspots;

  useEffect(() => {
    const id = setInterval(() => setScreenHotspots([...screenHotspotsRef.current]), 66);
    return () => clearInterval(id);
  }, []);

  const dismissActive = useCallback(() => setActiveId(null), []);
  // Clicking anywhere except a dot or the open card closes the card.
  useEffect(() => {
    if (!activeId) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.('.hotspot-card, .hotspot-dot')) setActiveId(null);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [activeId]);

  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === host.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const activeHotspot = activeId ? hotspots.find(h => h.id === activeId) : null;

  return (
    <div className="walk" ref={host}>
      <div className="walk-fps" ref={fpsRef} style={chrome ? undefined : { display: 'none' }} />
      {chrome && fullscreenButton && <button className="walk-fullscreen" onClick={() => toggleFullscreen(host.current!)}>{fullscreen ? 'Exit full screen' : 'Full screen'}</button>}
      {chrome && <div className="walk-hint">{hint ?? (mode === 'neighbourhood'
        ? 'Click here, then WASD / arrows to fly · E / Space up · Q / C down · drag to look · Shift for speed · F full screen'
        : 'Click here, then WASD / arrows to walk · drag to look · click a door to open/close · Shift to run · F full screen · double-click the 2D map to teleport')}</div>}
      {chrome && mode === 'neighbourhood' && <GlbDebugPanel />}

      {/* Hotspot dots overlay */}
      {screenHotspots.filter(s => !s.behind).map(s => {
        const h = hotspots.find(h => h.id === s.id)!;
        const hovered = hoveredId === s.id;
        const active  = activeId  === s.id;
        return (
          <div
            key={s.id}
            className={`hotspot-dot${hovered || active ? ' hotspot-dot--expanded' : ''}`}
            style={{ left: s.sx, top: s.sy }}
            // Hover only for a mouse; a touch tap toggles on pointerup, since touch may never fire a click.
            onPointerEnter={e => { if (e.pointerType === 'mouse') setHoveredId(s.id); }}
            onPointerLeave={e => { if (e.pointerType === 'mouse') setHoveredId(null); }}
            onPointerDown={e => e.stopPropagation()}
            onPointerUp={e => { if (e.pointerType !== 'mouse') { e.stopPropagation(); setActiveId(active ? null : s.id); } }}
            onClick={e => { e.stopPropagation(); if (e.nativeEvent instanceof PointerEvent && e.nativeEvent.pointerType !== 'mouse') return; setActiveId(active ? null : s.id); }}
          >
            <span className="hotspot-dot__pill">
              <span className="hotspot-dot__label">
                {h.type}
              </span>
            </span>
          </div>
        );
      })}

      {/* Virtual joystick — touch devices only, room mode only */}
      {chrome && mode === 'room' && (
        <VirtualJoystick joystick={joystick} />
      )}

      {/* Active hotspot card */}
      {activeHotspot && (() => {
        const s = screenHotspots.find(s => s.id === activeId);
        if (!s) return null;
        return (
          <div className="hotspot-card" ref={el => placeCard(el, s.sx, s.sy)} onClick={e => e.stopPropagation()}>
            <button className="hotspot-card__close" onClick={dismissActive}>✕</button>
            <div className="hotspot-card__title">{activeHotspot.label}</div>
            <div className="hotspot-card__desc">{activeHotspot.description}</div>
            {activeHotspot.link && (
              <a className="hotspot-card__link" href={activeHotspot.link.url} target="_blank" rel="noreferrer">
                {activeHotspot.link.text} →
              </a>
            )}
          </div>
        );
      })()}
    </div>
  );
}
