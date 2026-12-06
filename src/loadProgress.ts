import * as THREE from 'three';

// Tracks every three.js loader (they all report to DefaultLoadingManager) for the intro loading screen.
type Listener = (loaded: number, total: number) => void;
const listeners = new Set<Listener>();
let loaded = 0, total = 0;

const emit = () => listeners.forEach(l => l(loaded, total));
const m = THREE.DefaultLoadingManager;
m.onStart = (_url, l, t) => { loaded = l; total = t; emit(); };
m.onProgress = (_url, l, t) => { loaded = l; total = t; emit(); };
m.onError = () => { loaded += 1; emit(); }; // a failed asset must not block the intro

export function onLoadProgress(fn: Listener): () => void {
  listeners.add(fn);
  fn(loaded, total);
  return () => { listeners.delete(fn); };
}
