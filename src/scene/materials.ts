import * as THREE from 'three';

// Light yellow-beige running-bond brick (Dutch waalformaat, 210 x 50 mm with 10-15 mm joints).
// Texture coordinates are world metres (see worldUV), so one tile covers BRICK_TILE metres.
const BRICK_TILE = { w: 1.05, h: 0.525 };
export const HOME_BRICK = 0xf0e2c2; // Willow III's light yellow-beige
let brickCache: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } | null = null;
function brickTextures() {
  if (brickCache) return brickCache;
  const W = 512, H = 256, cols = 5, rows = 8, bw = W / cols, bh = H / rows, joint = 5;
  const make = (paint: (ctx: CanvasRenderingContext2D) => void, srgb: boolean) => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    paint(c.getContext('2d')!);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / BRICK_TILE.w, 1 / BRICK_TILE.h);
    tex.anisotropy = 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };
  const bricks = (ctx: CanvasRenderingContext2D, mortar: string, brick: (i: number) => string) => {
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, W, H);
    for (let r = 0; r < rows; r++) {
      const shift = r % 2 ? bw / 2 : 0;
      for (let k = -1; k < cols; k++) {
        ctx.fillStyle = brick(r * 7 + k);
        ctx.fillRect(k * bw + shift + joint / 2, r * bh + joint / 2, bw - joint, bh - joint);
      }
    }
  };
  const hash = (i: number) => { const s = Math.sin(i * 91.7 + 13.3) * 43758.5453; return s - Math.floor(s); };
  const map = make(ctx => bricks(ctx, '#e3dccb', i => {
    const v = (hash(i) - 0.5) * 22, warm = (hash(i + 50) - 0.5) * 10;
    return `rgb(${218 + v + warm}, ${203 + v}, ${163 + v - warm})`;
  }), true);
  const bump = make(ctx => bricks(ctx, '#000', i => `rgb(${200 + hash(i) * 40}, 0, 0)`), false);
  brickCache = { map, bump };
  return brickCache;
}

export function brickMaterial(tint = 0xffffff) {
  const { map, bump } = brickTextures();
  return new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.5, color: tint, roughness: 0.92 });
}

// Willow III facade material using the developer's brick texture.
// The texture is loaded async; the material renders with the tint colour until it arrives.
export function homeBrickMaterial() {
  const { bump } = brickTextures();
  const mat = new THREE.MeshStandardMaterial({ color: HOME_BRICK, bumpMap: bump, bumpScale: 1.2, roughness: 0.85 });
  new THREE.TextureLoader().load('/models/green-gallery/willow_iii_brick.jpg', tex => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1 / BRICK_TILE.w, 1 / BRICK_TILE.h);
    tex.anisotropy = 8;
    tex.colorSpace = THREE.SRGBColorSpace;
    mat.map = tex;
    mat.needsUpdate = true;
  });
  return mat;
}

// Planar texture coordinates in world metres so separately built pieces line up their brick courses:
// walls use their horizontal run and height, flat faces use x/z. `matrix` maps the geometry into the frame
// whose y is `y0` metres below world height.
function worldUV(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, y0 = 0) {
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  const nm = new THREE.Matrix3().getNormalMatrix(matrix);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i).applyMatrix4(matrix);
    n.fromBufferAttribute(nor, i).applyMatrix3(nm);
    const [u, v] = Math.abs(n.y) > 0.7 ? [p.x, p.z] : Math.abs(n.x) > Math.abs(n.z) ? [p.z, p.y + y0] : [p.x, p.y + y0];
    uv[i * 2] = u; uv[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
export function brickify<T extends THREE.Mesh>(mesh: T, y0 = 0) {
  mesh.updateMatrix();
  worldUV(mesh.geometry, mesh.matrix, y0);
  return mesh;
}

// Deterministic pseudo-random number in [0, 1) for a given integer.
export function hash01(n: number) {
  const h = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return h - Math.floor(h);
}

// Tileable value noise in [0, 1] summed over octaves; cell counts divide the size so it wraps seamlessly.
function tileNoise(size: number, seed: number) {
  const out = new Float32Array(size * size);
  const ease = (t: number) => t * t * (3 - 2 * t);
  let amp = 1;
  for (const cells of [3, 6, 12, 24, 48, 96]) {
    const lat = Array.from({ length: cells * cells }, (_, i) => hash01(i + seed * 7919 + cells * 104729));
    const at = (i: number, j: number) => lat[(j % cells) * cells + (i % cells)];
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cells, y0 = Math.floor(fy), ty = ease(fy - y0);
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells, x0 = Math.floor(fx), tx = ease(fx - x0);
        const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * tx;
        const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * tx;
        out[y * size + x] += amp * (top + (bottom - top) * ty);
      }
    }
    amp *= 0.55;
  }
  let lo = Infinity, hi = -Infinity;
  for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo);
  return out;
}

// Painted plaster: a faint trowel/roller texture that breaks up perfectly flat walls. Expects world-metre UVs
// (see brickify), one repeat per PLASTER_TILE m.
const PLASTER_TILE = 2;
let plasterBump: THREE.DataTexture | null = null;
export function plasterMaterial(color: number) {
  if (!plasterBump) {
    const S = 256, n = tileNoise(S, 3), data = new Uint8Array(S * S * 4);
    for (let i = 0; i < S * S; i++) { const v = Math.round(n[i] * 255); data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
    plasterBump = new THREE.DataTexture(data, S, S);
    plasterBump.wrapS = plasterBump.wrapT = THREE.RepeatWrapping;
    plasterBump.repeat.set(1 / PLASTER_TILE, 1 / PLASTER_TILE);
    plasterBump.magFilter = THREE.LinearFilter;
    plasterBump.minFilter = THREE.LinearMipmapLinearFilter;
    plasterBump.generateMipmaps = true;
    plasterBump.needsUpdate = true;
  }
  return new THREE.MeshStandardMaterial({ color, roughness: 0.88, bumpMap: plasterBump, bumpScale: 0.6 });
}

// Lawn patchiness: darker and lighter patches plus drier, yellower areas. Texture coordinates are plan metres,
// one repeat covering GRASS_TILE m. The texture holds linear factors that scale the material colour, and its mean
// is divided back out of the colour so a lawn keeps the same overall tint.
const GRASS_TILE = 90;
let grassTex: { map: THREE.DataTexture; mean: THREE.Color } | null = null;
export function grassMaterial(color: number, params: THREE.MeshStandardMaterialParameters = {}) {
  if (!grassTex) {
    const S = 512, shade = tileNoise(S, 1), dry = tileNoise(S, 2);
    const data = new Uint8Array(S * S * 4), sum = [0, 0, 0];
    for (let i = 0; i < S * S; i++) {
      const v = 0.72 + 0.28 * shade[i], d = THREE.MathUtils.smoothstep(dry[i], 0.45, 0.85);
      const rgb = [v * (0.9 + 0.1 * d), v * (1 - 0.04 * d), v * (0.88 - 0.22 * d)];
      rgb.forEach((c, k) => { data[i * 4 + k] = Math.round(c * 255); sum[k] += c; });
      data[i * 4 + 3] = 255;
    }
    const map = new THREE.DataTexture(data, S, S);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / GRASS_TILE, 1 / GRASS_TILE);
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 8;
    map.needsUpdate = true;
    grassTex = { map, mean: new THREE.Color(sum[0] / (S * S), sum[1] / (S * S), sum[2] / (S * S)) };
  }
  const c = new THREE.Color(color);
  c.setRGB(c.r / grassTex.mean.r, c.g / grassTex.mean.g, c.b / grassTex.mean.b);
  return new THREE.MeshStandardMaterial({ color: c, map: grassTex.map, roughness: 1, ...params });
}

// Deck boards running north-south (across the canal), 1 texture unit = 1 m.
export function woodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const ctx = c.getContext('2d')!;
  const boards = 7, w = c.width / boards;
  for (let i = 0; i < boards; i++) {
    for (let y = 0; y < c.height; y += 128) {
      const v = 200 + ((i * 37 + y * 13) % 23) - 11;
      ctx.fillStyle = `rgb(${v}, ${v - 28}, ${v - 62})`;
      ctx.fillRect(i * w, y, w, 128);
    }
    ctx.fillStyle = 'rgba(70, 50, 30, 0.55)';
    ctx.fillRect(i * w, 0, 3, c.height);
    ctx.fillRect(i * w, ((i * 211) % 4) * 128, w, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

let cordTex: THREE.Texture | null = null;
// Woven paper cord: alternating diagonal bands, about 4 mm per strand.
export function cordTexture() {
  if (cordTex) return cordTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e8d9b5';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 16; j++) {
      ctx.fillStyle = (i + j) % 2 ? 'rgba(150, 120, 70, 0.35)' : 'rgba(255, 250, 235, 0.25)';
      ctx.fillRect(i * 8, j * 8 + ((i % 2) * 4), 8, 6);
    }
  }
  cordTex = new THREE.CanvasTexture(c);
  cordTex.wrapS = cordTex.wrapT = THREE.RepeatWrapping;
  cordTex.repeat.set(12, 12);
  cordTex.colorSpace = THREE.SRGBColorSpace;
  return cordTex;
}

// Oak veneer from Poly Haven (CC0), 1.83 m square. Grain runs along the image's v axis; rotation turns it.
const oakMaps = new Map<string, THREE.Texture>();
function oakMap(name: string, srgb: boolean, rotation: number, ru: number, rv: number) {
  const key = `${name}|${rotation}|${ru}|${rv}`;
  let t = oakMaps.get(key);
  if (!t) {
    t = new THREE.TextureLoader().load(`/textures/oak_${name}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(ru, rv);
    t.rotation = rotation;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    oakMaps.set(key, t);
  }
  return t;
}
export function oakMaterial(tint: THREE.Color, rotation: number, ru: number, rv: number) {
  return new THREE.MeshStandardMaterial({
    color: tint,
    map: oakMap('diff', true, rotation, ru, rv),
    normalMap: oakMap('nor_gl', false, rotation, ru, rv),
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughnessMap: oakMap('rough', false, rotation, ru, rv),
    roughness: 0.9,
  });
}
