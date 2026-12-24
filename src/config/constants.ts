import type { DashTier } from '../bridge/messages';

/** Build/version string reported in DASH_READY. */
export const DASH_VERSION = '0.2.0-phase2';

// ---------------------------------------------------------------------------
// Brand colour tokens (mirrors :root in src/styles/fonts.css)
// ---------------------------------------------------------------------------
export const BRAND = {
  // Order Confirmation (oinker.co.za)
  iceBlue: '#D8EEFE',
  frost: '#F1F9FF',
  navy: '#0B2844',
  ink: '#141414',
  statusGold: '#F9C606',
  trolleyBlue: '#1D6EC9',
  trolleyBadgeRed: '#E63B1F',
  wordmarkRed: '#E0261D',
  wordmarkGold: '#FFC700',
  // Game palette
  eskortGold: '#FFD100',
  butcherRed: '#D9232E',
  charcoal: '#18181B',
  tileLight: '#F4F5F7',
  tileAlt: '#E2E8F0',
  tillSlipCream: '#FFFDF7',
  braaiOrange: '#FF6B00',
} as const;

export type BrandColor = keyof typeof BRAND;

// ---------------------------------------------------------------------------
// Fonts (must match @font-face families in fonts.css)
// ---------------------------------------------------------------------------
export const FONTS = {
  display: "'Gobold-Bold', sans-serif",
  brush: "'EskortSpazaClean', cursive",
  sans: "'Montserrat', sans-serif",
} as const;

// ---------------------------------------------------------------------------
// Order tiers & session rules
// ---------------------------------------------------------------------------
export interface TierConfig {
  tier: DashTier;
  label: string;
  qualifyingSpend: string;
  durationSec: number;
  maxPointsCap: number;
  /** Seconds of Gold Medal Magnet granted at t = 0 (0 = none). */
  startingMagnetSec: number;
}

export const TIERS: Readonly<Record<DashTier, TierConfig>> = {
  BRONZE: {
    tier: 'BRONZE',
    label: 'Bronze Dash',
    qualifyingSpend: '< R350',
    durationSec: 30,
    maxPointsCap: 100,
    startingMagnetSec: 0,
  },
  SILVER: {
    tier: 'SILVER',
    label: 'Silver Dash',
    qualifyingSpend: 'R350 – R750',
    durationSec: 45,
    maxPointsCap: 250,
    startingMagnetSec: 0,
  },
  GOLDEN: {
    tier: 'GOLDEN',
    label: 'Golden Dash',
    qualifyingSpend: 'R750+',
    durationSec: 60,
    maxPointsCap: 500,
    startingMagnetSec: 5,
  },
};

export const TIER_ORDER: ReadonlyArray<DashTier> = ['BRONZE', 'SILVER', 'GOLDEN'];

// ---------------------------------------------------------------------------
// Gameplay coordinates & speed curve
// ---------------------------------------------------------------------------
export const LANE_X = [-2.2, 0, 2.2] as const;

/** Painted lane divider stripes on the aisle floor. */
export const LANE_DIVIDER_X = [-1.1, 1.1] as const;

export const SPEED = {
  /** Base speed at t = 0 (units/sec). */
  start: 16,
  /** Linear ramp target reached when the Final Frenzy begins. */
  rampMax: 24,
  /** Final 10s Frenzy base speed. */
  frenzy: 28,
  frenzyWindowSec: 10,
  wobble: 9,
  wobbleSec: 1.5,
  invulnerableSec: 1.8,
  /** Slow "attract mode" roll behind the splash screen. */
  attract: 5,
  /** Max acceleration towards the curve's target speed (units/sec²). */
  accel: 18,
  /** Braking after the buzzer (units/sec²). */
  brake: 24,
} as const;

/** Hard clamp on frame delta so tab switches never teleport entities. */
export const MAX_FRAME_DT = 0.05;

// ---------------------------------------------------------------------------
// World layout (player anchored near Z = 0, world scrolls towards +Z)
// ---------------------------------------------------------------------------
export const WORLD = {
  /** Length of one pooled aisle segment. */
  chunkLength: 18,
  /** Pooled aisle segments (even, so ARCH / PLAIN variants alternate seamlessly). */
  chunkCount: 8,
  /** Centre Z of the nearest chunk at reset. */
  firstChunkZ: 8,
  /** Entities recycle once they pass this Z (behind the camera). */
  recycleZ: 8,
  /** Entities spawn ahead at this Z (fully fogged). */
  spawnZ: -90,
  /** Total floor width (covers lanes, display cases and the gap to the walls). */
  floorWidth: 12,
  /** Back-of-store haze; also the clear/background colour so nothing pops in. */
  fogColor: 0xf3e8d4,
  /** Fog starts thickening at this world Z ... */
  fogStartZ: -55,
  /** ... and fully hides geometry by this world Z. */
  fogEndZ: -90,
} as const;

export const CAMERA = {
  /** Vertical FOV for landscape / desktop. */
  fov: 60,
  /** Portrait screens widen the vertical FOV so at least this horizontal FOV shows all 3 lanes. */
  minHorizontalFov: 50,
  maxFov: 82,
  near: 0.1,
  far: 120,
  height: 4.2,
  distance: 6.8,
  lookY: 1.2,
  lookZ: -10,
  /** camX = playerX * followX */
  followX: 0.35,
  /** lookAt X = camX * lookFollowX */
  lookFollowX: 0.4,
  followSharpness: 10,
  /** Extra FOV (deg) at Frenzy speed for a stronger sense of acceleration. */
  speedFovKick: 5,
  maxPixelRatio: 2,
} as const;

export const PLAYER = {
  /** Lane switch tween duration (~140ms response). */
  laneSwitchSec: 0.14,
  /** Max banking roll (rad) during a lane switch. */
  bankRoll: 0.2,
  /** Wheelie Hop apex height. */
  jumpPeak: 1.65,
  /** Total Wheelie Hop air time. */
  jumpSec: 0.55,
  /** Max front-wheelie pitch (rad). */
  wheeliePitch: 0.3,
  /** Downward speed when fast-dropping out of a hop (units/sec). */
  fastDropSpeed: 26,
  /** A hop requested mid-air fires on landing if it arrives within this window. */
  jumpBufferSec: 0.16,
  /** Crouch duration. */
  duckSec: 0.6,
  /** Height scale while crouching. */
  duckScaleY: 0.58,
  /** Rear-axle Z of the trolley (centres the basket on Z = 0). */
  anchorZ: 0.6,
  /** "Can't go further" nudge when swiping past the outer lanes. */
  edgeBumpSec: 0.16,
  edgeBumpX: 0.16,
} as const;

export const INPUT = {
  /** Swipe fires on touchmove as soon as the finger travels this far. */
  swipeThresholdPx: 28,
} as const;

// ---------------------------------------------------------------------------
// Mock host data (host-preview.html)
// ---------------------------------------------------------------------------
export const INITIAL_OINKER_BALANCE = 120;

export const MOCK_ORDER = {
  orderId: 'ESK-90421',
  customerFirstName: 'Thabo',
} as const;
