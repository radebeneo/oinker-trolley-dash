/**
 * Stylized Eskort shopping trolley + 3-lane controller.
 *
 * Visuals come from a TrolleyRig factory (createProceduralTrolleyRig). A GLTFLoader-based rig with
 * the same shape (root / pivot / wheels) can replace it later without touching gameplay code.
 *
 * Movement (all deterministic, no physics engine):
 * - Lane switch: eased ~140ms glide between X = -2.2 / 0 / +2.2 with banking roll + steering yaw.
 *   Swiping past an outer lane plays a small "can't go further" bump.
 * - Wheelie Hop: parabolic arc, apex Y = 1.65 over 0.55s, front-wheelie pitch. A hop requested in
 *   the last 0.16s before touchdown is buffered and fires on landing.
 * - Fast-drop: DOWN mid-air slams the trolley to the floor and rolls straight into a crouch.
 * - Crouch: isDucking for 0.6s with a compressed, low-tilt profile.
 * - Caster wheels spin proportionally to the current world speed.
 *
 * update(dt) allocates nothing; all transforms are written into pre-existing objects.
 */

import * as THREE from 'three';
import { BRAND, LANE_X, PLAYER, SPEED } from '../config/constants';
import { ColoredGeometryBuilder } from './lowPolyKit';

// ---------------------------------------------------------------------------
// Rig factory (placeholder-first art)
// ---------------------------------------------------------------------------

export interface TrolleyRig {
  /** Positioned by the controller (lane X, hop Y, anchor Z). */
  root: THREE.Object3D;
  /** Tilted and scaled (bank, wheelie, crouch) around the rear axle. */
  pivot: THREE.Object3D;
  /** Spun around their local X axis. */
  wheels: ReadonlyArray<THREE.Object3D>;
  wheelRadius: number;
  dispose(): void;
}

const WHEEL_RADIUS = 0.14;
const WHEEL_POSITIONS: ReadonlyArray<readonly [number, number]> = [
  [-0.42, -1.1],
  [0.42, -1.1],
  [-0.42, -0.05],
  [0.42, -0.05],
];
/** Basket centre relative to the rear axle (used to centre the drop shadow). */
const BASKET_CENTER_Z = -0.62;

function buildTrolleyBody(): THREE.BufferGeometry {
  const b = new ColoredGeometryBuilder();
  const gold = BRAND.eskortGold;
  const goldDeep = '#E3B400';
  const red = BRAND.butcherRed;
  const charcoal = BRAND.charcoal;

  // Basket: front = -Z (direction of travel), back = +Z (handle side, facing the camera)
  const W = 0.56;
  const L = 1.25;
  const FRONT = -L;
  const BACK = 0;
  const BASE_Y = 0.62;
  const TOP_Y = 1.32;
  const MID_Y = (BASE_Y + TOP_Y) / 2;
  const H = TOP_Y - BASE_Y;
  const t = 0.045;

  b.box(W * 2, 0.04, L, 0, BASE_Y, -L / 2, goldDeep);

  for (const sx of [-W, W]) {
    for (const z of [FRONT, BACK]) b.box(t * 1.4, H, t * 1.4, sx, MID_Y, z, gold);
  }

  for (const y of [BASE_Y + 0.23, BASE_Y + 0.46, TOP_Y]) {
    const thick = y === TOP_Y ? t * 1.5 : t;
    for (const sx of [-W, W]) b.box(thick, thick, L, sx, y, -L / 2, gold);
    for (const z of [FRONT, BACK]) b.box(W * 2, thick, thick, 0, y, z, gold);
  }

  for (let i = 1; i <= 4; i += 1) {
    const z = FRONT + (i * L) / 5;
    const x = -W + (i * 2 * W) / 5;
    for (const sx of [-W, W]) b.box(t * 0.7, H, t * 0.7, sx, MID_Y, z, gold);
    for (const sz of [FRONT, BACK]) b.box(t * 0.7, H, t * 0.7, x, MID_Y, sz, gold);
  }

  // Eskort badges (red plate + gold mark) on the back (camera side) and front panels
  for (const [z, dz] of [
    [BACK, 1],
    [FRONT, -1],
  ] as const) {
    b.box(0.42, 0.26, 0.04, 0, BASE_Y + 0.36, z + dz * 0.03, red);
    b.box(0.18, 0.13, 0.05, 0, BASE_Y + 0.36, z + dz * 0.035, gold);
  }

  // Handle: gold supports rising back towards the shopper + red grip with charcoal caps
  const rise = 0.16;
  const reach = 0.26;
  const supportLen = Math.hypot(rise, reach);
  for (const sx of [-W, W]) {
    b.box(t, t, supportLen, sx, TOP_Y + rise / 2, reach / 2, gold, -Math.atan2(rise, reach));
  }
  b.cylinder(0.055, W * 2 + 0.12, 10, 0, TOP_Y + rise, reach, red, 'x');
  b.cylinder(0.062, 0.06, 10, -(W + 0.09), TOP_Y + rise, reach, charcoal, 'x');
  b.cylinder(0.062, 0.06, 10, W + 0.09, TOP_Y + rise, reach, charcoal, 'x');

  // Charcoal chassis: legs, side rails, bottom rack, caster forks
  const RACK_Y = 0.32;
  for (const [x, z] of WHEEL_POSITIONS) {
    b.box(0.06, BASE_Y - 0.27, 0.06, x, (BASE_Y + 0.27) / 2, z, charcoal);
    b.box(0.1, 0.06, 0.12, x, 0.3, z, charcoal);
  }
  for (const sx of [-0.42, 0.42]) b.box(0.06, 0.06, 1.2, sx, RACK_Y, -0.575, charcoal);
  b.box(0.84, 0.03, 1.05, 0, RACK_Y + 0.02, -0.575, '#2A2A30');
  for (const z of [-1.0, -0.575, -0.15]) b.box(0.84, 0.035, 0.035, 0, RACK_Y + 0.045, z, charcoal);

  return b.build();
}

function buildWheel(): THREE.BufferGeometry {
  return new ColoredGeometryBuilder()
    .cylinder(WHEEL_RADIUS, 0.08, 14, 0, 0, 0, BRAND.charcoal, 'x')
    .cylinder(0.06, 0.1, 10, 0, 0, 0, BRAND.eskortGold, 'x')
    .box(0.09, 0.2, 0.04, 0, 0, 0, BRAND.eskortGold) // spoke: makes the spin readable
    .build();
}

export function createProceduralTrolleyRig(): TrolleyRig {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const bodyGeometry = buildTrolleyBody();
  const wheelGeometry = buildWheel();

  const root = new THREE.Group();
  root.name = 'eskort-trolley';
  const pivot = new THREE.Group();
  root.add(pivot);
  pivot.add(new THREE.Mesh(bodyGeometry, material));

  const wheels = WHEEL_POSITIONS.map(([x, z]) => {
    const wheel = new THREE.Mesh(wheelGeometry, material);
    wheel.position.set(x, WHEEL_RADIUS, z);
    pivot.add(wheel);
    return wheel;
  });

  return {
    root,
    pivot,
    wheels,
    wheelRadius: WHEEL_RADIUS,
    dispose: () => {
      bodyGeometry.dispose();
      wheelGeometry.dispose();
      material.dispose();
    },
  };
}

function createShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, 'rgba(24, 24, 27, 1)');
    gradient.addColorStop(0.55, 'rgba(24, 24, 27, 0.6)');
    gradient.addColorStop(1, 'rgba(24, 24, 27, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  return new THREE.CanvasTexture(canvas);
}

// ---------------------------------------------------------------------------
// Controller
// ---------------------------------------------------------------------------

function easeOutCubic(t: number): number {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

function moveTowards(current: number, target: number, maxDelta: number): number {
  if (current < target) return Math.min(target, current + maxDelta);
  return Math.max(target, current - maxDelta);
}

const CENTER_LANE = 1;
const SHADOW_OPACITY = 0.3;

export class TrolleyPlayer {
  readonly rig: TrolleyRig;

  private readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly shadowTexture: THREE.CanvasTexture;

  private lane = CENTER_LANE;
  private x = 0;
  private y = 0;

  private laneFromX = 0;
  private laneToX = 0;
  private laneT = 1;
  private laneDir = 0;

  private bumpT = 1;
  private bumpDir = 0;

  private airborne = false;
  private fastDropping = false;
  private jumpT = 0;
  private jumpBuffer = 0;
  private duckAfterLanding = false;

  private duckTimer = 0;
  private duckBlend = 0;
  private landSquash = 0;

  private pitch = 0;
  private wheelSpin = 0;
  private time = 0;

  constructor(scene: THREE.Scene, rig: TrolleyRig = createProceduralTrolleyRig()) {
    this.rig = rig;

    this.shadowTexture = createShadowTexture();
    const shadowGeometry = new THREE.PlaneGeometry(1.6, 2.0);
    shadowGeometry.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(
      shadowGeometry,
      new THREE.MeshBasicMaterial({
        map: this.shadowTexture,
        transparent: true,
        opacity: SHADOW_OPACITY,
        depthWrite: false,
      }),
    );
    this.shadow.renderOrder = 1;

    scene.add(this.rig.root, this.shadow);
    this.reset();
  }

  // ----- State -----

  get laneIndex(): number {
    return this.lane;
  }

  get positionX(): number {
    return this.x;
  }

  get positionY(): number {
    return this.y;
  }

  get isAirborne(): boolean {
    return this.airborne;
  }

  /** True while the crouch profile is active (clears overhead banners in Phase 3). */
  get isDucking(): boolean {
    return this.duckTimer > 0;
  }

  /** Centre lane, grounded, upright. */
  reset(): void {
    this.lane = CENTER_LANE;
    this.x = LANE_X[CENTER_LANE];
    this.y = 0;
    this.laneFromX = this.x;
    this.laneToX = this.x;
    this.laneT = 1;
    this.laneDir = 0;
    this.bumpT = 1;
    this.bumpDir = 0;
    this.airborne = false;
    this.fastDropping = false;
    this.jumpT = 0;
    this.jumpBuffer = 0;
    this.duckAfterLanding = false;
    this.duckTimer = 0;
    this.duckBlend = 0;
    this.landSquash = 0;
    this.pitch = 0;
    this.update(0, 0);
  }

  // ----- Commands (return false when the input had no effect) -----

  moveLeft(): boolean {
    return this.shiftLane(-1);
  }

  moveRight(): boolean {
    return this.shiftLane(1);
  }

  jump(): boolean {
    if (this.airborne) {
      this.jumpBuffer = PLAYER.jumpBufferSec;
      return false;
    }
    this.startJump();
    return true;
  }

  duck(): boolean {
    if (this.airborne) {
      if (this.fastDropping) return false;
      this.fastDropping = true;
      this.duckAfterLanding = true;
      this.jumpBuffer = 0;
      return true;
    }
    this.duckTimer = PLAYER.duckSec;
    return true;
  }

  // ----- Frame update -----

  update(dt: number, speed: number): void {
    this.time += dt;

    // Lane glide + banking
    if (this.laneT < 1) this.laneT = Math.min(1, this.laneT + dt / PLAYER.laneSwitchSec);
    this.x = this.laneFromX + (this.laneToX - this.laneFromX) * easeOutCubic(this.laneT);
    const swing = this.laneT < 1 ? Math.sin(Math.PI * this.laneT) : 0;
    let roll = -this.laneDir * PLAYER.bankRoll * swing;
    const yaw = -this.laneDir * 0.14 * swing;

    // Edge bump
    let bump = 0;
    if (this.bumpT < 1) {
      this.bumpT = Math.min(1, this.bumpT + dt / PLAYER.edgeBumpSec);
      const s = Math.sin(Math.PI * this.bumpT);
      bump = this.bumpDir * PLAYER.edgeBumpX * s;
      roll -= this.bumpDir * 0.08 * s;
    }

    // Wheelie Hop / fast-drop
    if (this.airborne) {
      this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
      if (this.fastDropping) {
        this.y -= PLAYER.fastDropSpeed * dt;
        if (this.y <= 0) this.land();
      } else {
        this.jumpT += dt;
        const p = Math.min(1, this.jumpT / PLAYER.jumpSec);
        this.y = 4 * PLAYER.jumpPeak * p * (1 - p);
        if (p >= 1) this.land();
      }
    }

    // Crouch
    if (this.duckTimer > 0) this.duckTimer = Math.max(0, this.duckTimer - dt);
    this.duckBlend = moveTowards(this.duckBlend, this.duckTimer > 0 ? 1 : 0, dt / 0.08);
    this.landSquash = moveTowards(this.landSquash, 0, dt / 0.16);

    // Pitch: wheelie while hopping, nose-down on fast-drop / crouch
    let pitchTarget: number;
    if (this.airborne) {
      pitchTarget = this.fastDropping
        ? -0.08
        : PLAYER.wheeliePitch * Math.sin(Math.PI * Math.min(1, (this.jumpT / PLAYER.jumpSec) * 1.25));
    } else {
      pitchTarget = -0.1 * this.duckBlend;
    }
    this.pitch += (pitchTarget - this.pitch) * (1 - Math.exp(-22 * dt));

    // Floor rattle at speed (grounded only)
    const rattle = this.airborne ? 0 : Math.sin(this.time * 52) * 0.006 * Math.min(1, speed / SPEED.start);

    // Caster wheels
    this.wheelSpin = (this.wheelSpin + (speed * dt) / this.rig.wheelRadius) % (Math.PI * 2);
    const wheels = this.rig.wheels;
    for (let i = 0; i < wheels.length; i += 1) (wheels[i] as THREE.Object3D).rotation.x = -this.wheelSpin;

    // Apply transforms
    const drawX = this.x + bump;
    this.rig.root.position.set(drawX, this.y + rattle, PLAYER.anchorZ);
    this.rig.pivot.rotation.set(this.pitch, yaw, roll);
    const squash = this.landSquash;
    const scaleY = (1 + (PLAYER.duckScaleY - 1) * this.duckBlend) * (1 - 0.14 * squash);
    const scaleXZ = (1 + 0.08 * this.duckBlend) * (1 + 0.07 * squash);
    this.rig.pivot.scale.set(scaleXZ, scaleY, scaleXZ);

    // Drop shadow shrinks and fades with hop height
    const lift = Math.min(1, this.y / PLAYER.jumpPeak);
    const shadowScale = 1 - 0.4 * lift;
    this.shadow.position.set(drawX, 0.03, PLAYER.anchorZ + BASKET_CENTER_Z);
    this.shadow.scale.set(shadowScale, 1, shadowScale);
    this.shadow.material.opacity = SHADOW_OPACITY * (1 - 0.5 * lift);
  }

  dispose(): void {
    this.rig.root.removeFromParent();
    this.shadow.removeFromParent();
    this.rig.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
    this.shadowTexture.dispose();
  }

  // ----- Internals -----

  private shiftLane(dir: -1 | 1): boolean {
    const next = this.lane + dir;
    if (next < 0 || next >= LANE_X.length) {
      this.bumpT = 0;
      this.bumpDir = dir;
      return false;
    }
    this.lane = next;
    this.laneFromX = this.x;
    this.laneToX = LANE_X[next] as number;
    this.laneT = 0;
    this.laneDir = dir;
    return true;
  }

  private startJump(): void {
    this.airborne = true;
    this.fastDropping = false;
    this.jumpT = 0;
    this.jumpBuffer = 0;
    this.duckAfterLanding = false;
    this.duckTimer = 0; // hopping cancels a crouch
  }

  private land(): void {
    this.y = 0;
    this.airborne = false;
    this.fastDropping = false;
    this.jumpT = 0;
    this.landSquash = 1;

    if (this.jumpBuffer > 0) {
      this.startJump();
    } else if (this.duckAfterLanding) {
      this.duckTimer = PLAYER.duckSec;
    }
    this.duckAfterLanding = false;
    this.jumpBuffer = 0;
  }
}
