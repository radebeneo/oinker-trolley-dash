/**
 * Looping Eskort butchery aisle.
 *
 * - AisleAssets: geometries, materials and the floor texture, built once and shared by every chunk.
 *   Each chunk's static fixtures (lane stripes, kerbs, refrigerated display cases, stocked wall
 *   shelving, red Eskort fascia and the optional overhead archway) are baked into ONE
 *   vertex-coloured geometry. A chunk costs exactly 2 draw calls (floor + fixtures).
 * - AisleChunk: one 18-unit segment (THREE.Group) centred on its Z.
 * - AisleTrack: owns WORLD.chunkCount pooled chunks. They scroll towards +Z at the world speed and
 *   wrap behind the furthest chunk once they pass WORLD.recycleZ. The far end sits deep inside the
 *   back-of-store fog, so recycled chunks never visibly pop in.
 *
 * Every repeating element has a period that divides 18 (tiles 1.5, dashes 3, cases 9), so chunk
 * seams are invisible.
 */

import * as THREE from 'three';
import { BRAND, LANE_DIVIDER_X, WORLD } from '../config/constants';
import { ObjectPool } from '../core/ObjectPool';
import { ColoredGeometryBuilder, createRng } from './lowPolyKit';

const LENGTH = WORLD.chunkLength;
const HALF = LENGTH / 2;
const TILE_SIZE = 1.5;

/** Fixture variants: even = with overhead archway, odd = plain. Stock layout differs per variant. */
export const AISLE_VARIANT_COUNT = 4;

const COLOR = {
  white: '#FFFFFF',
  steel: '#B7C1CC',
  chrome: '#CDD5DE',
  lip: '#EEF2F6',
  caseLight: '#FFF4C4',
  wall: BRAND.tileAlt,
  wallLow: BRAND.tileLight,
  grout: '#C8D2DE',
} as const;

/** Packaging palette for stylized product blocks: pork pinks, bacon reds, Eskort gold and cream. */
const STOCK_COLORS: ReadonlyArray<string> = [
  BRAND.butcherRed,
  '#F06A6A',
  '#F7A8A8',
  BRAND.eskortGold,
  BRAND.braaiOrange,
  BRAND.tillSlipCream,
  '#B5172B',
  '#F4C27A',
  BRAND.trolleyBlue,
  '#E9787F',
];

function pick(rng: () => number, items: ReadonlyArray<string>): string {
  return items[Math.floor(rng() * items.length) % items.length] as string;
}

// ---------------------------------------------------------------------------
// Build-time geometry
// ---------------------------------------------------------------------------

function addDisplayCase(b: ColoredGeometryBuilder, rng: () => number, s: number, zc: number, len: number): void {
  // Cabinet: charcoal plinth, white body, red + gold front bands facing the lanes
  b.box(1.4, 0.16, len, s * 4.6, 0.08, zc, BRAND.charcoal);
  b.box(1.4, 0.7, len, s * 4.6, 0.51, zc, COLOR.white);
  b.box(0.04, 0.2, len, s * 3.89, 0.72, zc, BRAND.butcherRed);
  b.box(0.045, 0.04, len, s * 3.885, 0.56, zc, BRAND.eskortGold);
  // Cold steel display tray + front lip
  b.box(1.3, 0.05, len - 0.1, s * 4.62, 0.885, zc, COLOR.steel);
  b.box(0.06, 0.12, len, s * 3.93, 0.95, zc, COLOR.lip);

  // Stylized butchery stock in three rows
  const rows = [4.18, 4.58, 4.98];
  for (let r = 0; r < rows.length; r += 1) {
    const rowX = rows[r] as number;
    for (let z = zc - len / 2 + 0.38; z < zc + len / 2 - 0.3; z += 0.6) {
      const h = 0.08 + rng() * 0.14;
      b.box(0.32, h, 0.46, s * rowX, 0.91 + h / 2, z, pick(rng, STOCK_COLORS));
    }
  }

  // Back riser, canopy, warm under-canopy light strip and chrome posts
  b.box(0.08, 0.75, len, s * 5.26, 1.25, zc, COLOR.lip);
  b.box(1.15, 0.06, len, s * 4.7, 1.63, zc, COLOR.white);
  b.box(0.9, 0.02, len - 0.3, s * 4.65, 1.595, zc, COLOR.caseLight);
  b.box(0.06, 0.72, 0.06, s * 4.18, 1.25, zc - len / 2 + 0.08, COLOR.chrome);
  b.box(0.06, 0.72, 0.06, s * 4.18, 1.25, zc + len / 2 - 0.08, COLOR.chrome);
}

function addWallShelving(b: ColoredGeometryBuilder, rng: () => number, s: number): void {
  // Back wall (white tile lower half, cool grey upper)
  b.box(0.2, 1.2, LENGTH, s * 6.1, 0.6, 0, COLOR.wallLow);
  b.box(0.2, 2.05, LENGTH, s * 6.1, 2.225, 0, COLOR.wall);

  // Three stocked shelves
  const shelves = [1.72, 2.32, 2.92];
  for (let i = 0; i < shelves.length; i += 1) {
    const shelfY = shelves[i] as number;
    b.box(0.46, 0.05, LENGTH, s * 5.79, shelfY, 0, COLOR.white);
    b.box(0.02, 0.07, LENGTH, s * 5.555, shelfY, 0, BRAND.butcherRed); // price strip

    let z = -HALF + 0.25;
    while (z < HALF - 0.45) {
      const depth = 0.28 + rng() * 0.24;
      if (z + depth > HALF - 0.2) break;
      const h = 0.22 + rng() * 0.28;
      b.box(0.3, h, depth, s * 5.84, shelfY + 0.025 + h / 2, z + depth / 2, pick(rng, STOCK_COLORS));
      z += depth + 0.04 + rng() * 0.08;
    }
  }

  // Red Eskort fascia with a gold pin stripe
  b.box(0.3, 0.7, LENGTH, s * 6.0, 3.6, 0, BRAND.butcherRed);
  b.box(0.34, 0.09, LENGTH, s * 5.99, 3.22, 0, BRAND.eskortGold);
}

function addArchway(b: ColoredGeometryBuilder): void {
  for (const s of [-1, 1] as const) {
    b.box(0.5, 0.2, 0.5, s * 3.65, 0.1, 0, BRAND.charcoal);
    b.box(0.3, 5.8, 0.3, s * 3.65, 2.9, 0, BRAND.eskortGold);
  }
  // Crossbeam sits above the camera (y 4.2) so it sweeps cleanly overhead.
  b.box(7.7, 0.55, 0.4, 0, 5.55, 0, BRAND.butcherRed);
  b.box(7.72, 0.08, 0.42, 0, 5.34, 0, BRAND.eskortGold);
  b.box(7.72, 0.08, 0.42, 0, 5.76, 0, BRAND.eskortGold);
  // Hanging aisle sign
  b.box(0.04, 0.24, 0.04, -0.9, 5.16, 0, BRAND.charcoal);
  b.box(0.04, 0.24, 0.04, 0.9, 5.16, 0, BRAND.charcoal);
  b.box(2.6, 0.6, 0.12, 0, 4.75, 0, BRAND.eskortGold);
  b.box(2.3, 0.38, 0.14, 0, 4.75, 0, BRAND.butcherRed);
  b.box(0.5, 0.14, 0.16, 0, 4.75, 0, BRAND.eskortGold);
}

function buildFixtureGeometry(variant: number): THREE.BufferGeometry {
  const b = new ColoredGeometryBuilder();
  const rng = createRng(0xe5c0 + variant * 7919);

  // Dashed gold lane dividers (1.8 dash + 1.2 gap = 3-unit period)
  for (let d = 0; d < LANE_DIVIDER_X.length; d += 1) {
    const x = LANE_DIVIDER_X[d] as number;
    for (let i = 0; i < LENGTH / 3; i += 1) {
      b.box(0.1, 0.02, 1.8, x, 0.01, -HALF + 1.5 + i * 3, BRAND.eskortGold);
    }
  }

  for (const s of [-1, 1] as const) {
    b.box(0.14, 0.05, LENGTH, s * 3.45, 0.025, 0, BRAND.charcoal); // lane-edge kerb
    addDisplayCase(b, rng, s, -HALF / 2, 8);
    addDisplayCase(b, rng, s, HALF / 2, 8);
    addWallShelving(b, rng, s);
  }

  if (variant % 2 === 0) addArchway(b);
  return b.build();
}

function createFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const half = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('[AisleChunk] 2D canvas unavailable for floor texture.');

  ctx.fillStyle = BRAND.tileLight;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = BRAND.tileAlt;
  ctx.fillRect(half, 0, half, half);
  ctx.fillRect(0, half, half, half);
  ctx.fillStyle = COLOR.grout;
  ctx.fillRect(0, 0, size, 2);
  ctx.fillRect(0, half, size, 2);
  ctx.fillRect(0, 0, 2, size);
  ctx.fillRect(half, 0, 2, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  // Texture holds 2x2 tiles; integer repeats keep the checkerboard continuous across chunks.
  texture.repeat.set(WORLD.floorWidth / (2 * TILE_SIZE), LENGTH / (2 * TILE_SIZE));
  texture.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return texture;
}

// ---------------------------------------------------------------------------
// Shared assets
// ---------------------------------------------------------------------------

export class AisleAssets {
  readonly floorGeometry: THREE.PlaneGeometry;
  readonly floorTexture: THREE.CanvasTexture;
  readonly floorMaterial: THREE.MeshLambertMaterial;
  readonly fixtureMaterial: THREE.MeshLambertMaterial;
  readonly fixtureVariants: ReadonlyArray<THREE.BufferGeometry>;

  constructor(maxAnisotropy: number) {
    this.floorGeometry = new THREE.PlaneGeometry(WORLD.floorWidth, LENGTH);
    this.floorGeometry.rotateX(-Math.PI / 2);
    this.floorTexture = createFloorTexture(maxAnisotropy);
    this.floorMaterial = new THREE.MeshLambertMaterial({ map: this.floorTexture });
    this.fixtureMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });

    const variants: THREE.BufferGeometry[] = [];
    for (let v = 0; v < AISLE_VARIANT_COUNT; v += 1) variants.push(buildFixtureGeometry(v));
    this.fixtureVariants = variants;
  }

  dispose(): void {
    this.floorGeometry.dispose();
    this.floorTexture.dispose();
    this.floorMaterial.dispose();
    this.fixtureMaterial.dispose();
    this.fixtureVariants.forEach((geometry) => geometry.dispose());
  }
}

// ---------------------------------------------------------------------------
// Chunk + track
// ---------------------------------------------------------------------------

export class AisleChunk {
  readonly group = new THREE.Group();
  readonly variant: number;

  constructor(assets: AisleAssets, variant: number) {
    this.variant = variant % AISLE_VARIANT_COUNT;
    this.group.name = `aisle-chunk-${this.variant}`;

    const floor = new THREE.Mesh(assets.floorGeometry, assets.floorMaterial);
    const fixtures = new THREE.Mesh(assets.fixtureVariants[this.variant], assets.fixtureMaterial);
    // Children never move relative to the chunk: skip their per-frame matrix recomposition.
    for (const mesh of [floor, fixtures]) {
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.group.add(mesh);
    }
  }

  get z(): number {
    return this.group.position.z;
  }

  set z(value: number) {
    this.group.position.z = value;
  }
}

export class AisleTrack {
  private readonly pool: ObjectPool<AisleChunk>;
  private readonly chunks: AisleChunk[] = [];
  private readonly count: number;
  private travelled = 0;

  /** `count` should be a multiple of AISLE_VARIANT_COUNT so archways keep alternating after wraps. */
  constructor(scene: THREE.Scene, assets: AisleAssets, count: number = WORLD.chunkCount) {
    this.count = count;
    let nextVariant = 0;
    this.pool = new ObjectPool<AisleChunk>(
      () => new AisleChunk(assets, nextVariant++),
      {
        onAcquire: (chunk) => {
          chunk.group.visible = true;
          if (!chunk.group.parent) scene.add(chunk.group);
        },
        onRelease: (chunk) => {
          chunk.group.visible = false;
        },
      },
      count,
    );
    this.reset();
  }

  /** Total distance scrolled (world units ≈ metres). */
  get distance(): number {
    return this.travelled;
  }

  /** Lay the chunks out from just behind the camera to deep inside the fog. */
  reset(): void {
    this.pool.releaseAll();
    this.chunks.length = 0;
    for (let i = 0; i < this.count; i += 1) {
      const chunk = this.pool.acquire();
      chunk.z = WORLD.firstChunkZ - i * LENGTH;
      this.chunks.push(chunk);
    }
    this.travelled = 0;
  }

  /** Scroll every chunk towards +Z and wrap the ones behind the camera. Zero allocations. */
  update(dt: number, speed: number): void {
    const dz = speed * dt;
    if (dz <= 0) return;
    this.travelled += dz;

    let minZ = Infinity;
    for (let i = 0; i < this.chunks.length; i += 1) {
      const chunk = this.chunks[i] as AisleChunk;
      chunk.z += dz;
      if (chunk.z < minZ) minZ = chunk.z;
    }

    for (let i = 0; i < this.chunks.length; i += 1) {
      const chunk = this.chunks[i] as AisleChunk;
      if (chunk.z - HALF > WORLD.recycleZ) {
        // Snap exactly one chunk length behind the furthest chunk so seams never drift.
        chunk.z = minZ - LENGTH;
        minZ = chunk.z;
      }
    }
  }

  dispose(): void {
    this.pool.releaseAll();
    this.pool.forEachItem((chunk) => chunk.group.removeFromParent());
    this.chunks.length = 0;
  }
}
