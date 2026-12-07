import type { DashTier } from '../bridge/messages';

/** Build/version string reported in DASH_READY. */
export const DASH_VERSION = '0.1.0-phase1';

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
// Gameplay coordinates & speed curve (consumed from Phase 2 onwards)
// ---------------------------------------------------------------------------
export const LANE_X = [-2.2, 0, 2.2] as const;

export const SPEED = {
  start: 16,
  rampMax: 24,
  frenzy: 28,
  frenzyWindowSec: 10,
  wobble: 9,
  wobbleSec: 1.5,
  invulnerableSec: 1.8,
} as const;

/** Hard clamp on frame delta so tab switches never teleport entities. */
export const MAX_FRAME_DT = 0.05;

// ---------------------------------------------------------------------------
// Mock host data (host-preview.html)
// ---------------------------------------------------------------------------
export const INITIAL_OINKER_BALANCE = 120;

export const MOCK_ORDER = {
  orderId: 'ESK-90421',
  customerFirstName: 'Thabo',
} as const;

/** Points awarded by the Phase 1 "[Simulate Win +180 Pts]" test button (clamped to tier cap). */
export const SIMULATED_WIN_POINTS = 180;
