import * as THREE from 'three';

export function toggleFullscreen(el: HTMLElement) {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void el.requestFullscreen();
}

// The field of view is set horizontally so a tall, narrow 3D column still shows a natural width of view.
export function setHorizontalFov(camera: THREE.PerspectiveCamera, degrees: number) {
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(degrees) / 2) / camera.aspect));
  camera.updateProjectionMatrix();
}
