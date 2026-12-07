
# Project Document: Eskort Oinker Trolley Dash (POC)

## 1. Overview
**Oinker Trolley Dash** gamifies the post-checkout confirmation screen on Eskort's e-commerce platform (`https://oinker.co.za/`). Inspired by South Africa's classic supermarket trolley dash promotions and *Subway Surfers* 3-lane runner mechanics, shoppers who complete an order can optionally race an Eskort trolley down virtual butchery aisles to grab bonus **Oinker Points** before the buzzer sounds.

### Key Architectural Goals
1. **Zero Checkout Risk:** Appears *only* post-purchase on the Order Confirmation screen and is 100% optional to play or skip.
2. **Decoupled Repository:** Lives in its own standalone codebase (`oinker-trolley-dash`) and boots lazily inside an `<iframe>` (`dash.oinker.co.za`) within the parent e-commerce app.
3. **Bounded Loyalty Liability:** Order tiers dictate dash duration and enforce strict server-side `maxPointsCap` ceilings.

---

## 2. Visual Identity & Eskort Brand Palette
- **Eskort Gold / Yellow:** `#FFD100` (Primary brand highlight, trolley frame, Oinker Coins)
- **Eskort Butcher Red:** `#D9232E` (Promo banners, obstacles, urgent timer pulse, CTAs)
- **Charcoal Black:** `#18181B` (Typography, trim, wheels, contrast UI badges)
- **Cold-Room Tile Light:** `#F4F5F7` / `#E2E8F0` (Alternating floor checkerboard / aisle walls)
- **Till-Slip Cream:** `#FFFDF7` (End-of-run itemized Eskort receipt card)
- **Braai Flame Orange:** `#FF6B00` (Power-up glow & combo streak accents)

### Font Stack (Self-Hosted from `/public/fonts/`)
All typography is served locally from `public/fonts/` (referenced at `/fonts/<filename>` in `src/styles/fonts.css` and shared by both `host.css` and `game.css`):
- **Display Condensed (`--font-display`):** `'Gobold-Bold'`, sans-serif (Uppercase headlines, timer, score readouts, `#0B2844`)
- **Spaza Brush Accent (`--font-brush`):** `'EskortSpazaClean'`, cursive (`SUMMARY` header, `"SA's Best Loved"` callouts, combo/frenzy badges)
- **UI & Body (`--font-sans`):** `'Montserrat'`, sans-serif (Body copy, line items, pill buttons, Till Slip details)
---

## 3. Core Gameplay Specifications

### Coordinate System & Camera
- **Lanes (X-axis):** Left = `-2.2`, Center = `0`, Right = `+2.2`
- **Ground Plane:** `Y = 0`
- **Forward Motion:** Player trolley stays anchored near `Z = 0`; world aisle chunks, collectibles, and obstacles move toward the camera (`+Z`) at `currentSpeed * dt` and recycle once `Z > 8`, spawning ahead at `Z = -90`.
- **Camera:** `PerspectiveCamera(60, aspect, 0.1, 120)` positioned at `(camX, 4.2, 6.8)` looking toward `(camX * 0.4, 1.2, -10)`, where `camX` subtly follows player X (`playerX * 0.35`) for dynamic feel.

### Order Tiers & Session Rules
| Tier Name | Qualifying Spend | Duration | Max Oinker Points Cap | Starting Perk |
| :--- | :--- | :--- | :--- | :--- |
| **Bronze Dash** | `< R350` | `30s` | `100 pts` | None |
| **Silver Dash** | `R350 – R750` | `45s` | `250 pts` | None |
| **Golden Dash** | `R750+` | `60s` | `500 pts` | Starts with 5s Gold Medal Magnet |

### Speed & Difficulty Curve
- **Start Speed:** `16 units/sec`
- **Mid-Dash Ramp:** Linearly interpolates up to `24 units/sec` as timer progresses.
- **Final 10s Frenzy:** Boosts base speed to `28 units/sec` with denser coin trails.
- **Trolley Wobble (Obstacle Hit):**
  - Does **NOT** end the run.
  - Drops speed temporarily to `9 units/sec` for `1.5s`, plays lateral trolley wobble tilt + camera shake, resets streak combo to `1x`, and grants `1.8s` of flashing invulnerability so the player cannot get stun-locked.

### Entities Matrix
| Entity | Category | Action / Rule | Base Value | Visual POC Representation |
| :--- | :--- | :--- | :--- | :--- |
| **Oinker Coin** | Collectible | Touch to collect | `+1 pt` | Spinning gold disc with pink snout emblem |
| **Vienna Pack** | Collectible | Touch to collect | `+5 pts` | Bright red/orange bundle of cylinders |
| **Crispy Bacon** | Collectible | Touch to collect | `+10 pts` | Striped red-and-cream flat pack with gold badge |
| **Gold Medal Sausages** | Collectible | Touch to collect | `+20 pts` | Golden tray pack with ribbon accent |
| **Gold Medal Magnet** | Power-Up | Pulls all 3 lanes of items for `8s` | Power-up | Glowing golden horseshoe / medallion |
| **Sizzling Braai Boost** | Power-Up | `2x` points + `1.35x` speed + smash obstacles for `6s` | Power-up | Flaming charcoal grill badge |
| **Wet Floor Cone** | Low Obstacle | **Jump** over (`playerY > 1.1`) or switch lanes | Wobble | Yellow hazard pyramid |
| **Overhead Promo Banner**| High Obstacle | **Duck** under (`isDucking === true`) or switch lanes | Wobble | Hanging red/gold Eskort sign on side posts |
| **Butcher Stock Crates** | Full Obstacle | Full height — **must switch lanes** | Wobble | Stacked red/grey plastic meat crates |

*Note:* Collected points accumulate with active multipliers (`1x`, `2x` during Braai Boost, or `+1x` streak bonus every 15 clean pickups up to `3x`), and total banked score is strictly clamped to `session.maxPointsCap` (displaying a celebratory `"MAX CAP REACHED!"` badge if hit early).

---

## 4. Parent ↔ Iframe `postMessage` Contract

All messages use a strict envelope `{ source: 'oinker-host' | 'oinker-dash', type: string, payload: ... }` and verify `event.origin` against configured allowed origins (`window.location.origin` in dev).

### Host -> Iframe (`HostToGameMessage`)
```
ts
export interface DashSessionConfig {
sessionToken: string;       // Signed mock JWT tied to orderId
orderId: string;            // e.g., "ESK-90421"
customerFirstName: string;  // e.g., "Thabo"
tier: 'BRONZE' | 'SILVER' | 'GOLDEN';
durationSec: number;        // 30 | 45 | 60
maxPointsCap: number;       // 100 | 250 | 500
initialMuted?: boolean;
}

export type HostToGameMessage =
| { source: 'oinker-host'; type: 'INIT_SESSION'; payload: DashSessionConfig }
| { source: 'oinker-host'; type: 'SET_MUTE'; payload: { muted: boolean } };
```

### Iframe -> Host (`GameToHostMessage`)
```
ts
export interface DashResultSummary {
orderId: string;
sessionToken: string;
pointsAwarded: number;      // Validated & clamped <= maxPointsCap
durationPlayedSec: number;
itemsCollected: {
  coins: number;
  viennas: number;
  bacon: number;
  sausages: number;
};
obstaclesHit: number;
verificationReceiptId: string;
}

export type GameToHostMessage =
| { source: 'oinker-dash'; type: 'DASH_READY'; payload: { version: string } }
| { source: 'oinker-dash'; type: 'DASH_STARTED'; payload: { orderId: string; startedAtIso: string } }
| { source: 'oinker-dash'; type: 'DASH_COMPLETED'; payload: DashResultSummary }
| { source: 'oinker-dash'; type: 'DASH_CLOSED'; payload: { reason: 'SKIPPED' | 'FINISHED_EXIT' } }
| { source: 'oinker-dash'; type: 'DASH_ERROR'; payload: { code: string; message: string } };
`

---