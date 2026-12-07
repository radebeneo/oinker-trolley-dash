# AGENTS.md — Oinker Trolley Dash POC

## Project Purpose
You are building an interactive, 60fps playable Proof-of-Concept (POC) for **Eskort's Oinker Trolley Dash** (`dash.oinker.co.za`). It is a post-checkout, optional, timed 3-lane runner (*Subway Surfers* style) booted inside an `<iframe>` on `oinker.co.za` after a customer completes an e-commerce order, rewarding them with **Oinker Points**.

Always read `docs/project-doc.md` for global architecture and the active phase file inside `docs/specs/` before writing code.

---

## Mandatory Tech Stack (Lean POC Stack)
- **Language:** TypeScript (`strict: true`)
- **Bundler:** Vite (configured with dual HTML entry points: `index.html` for the game iframe and `host-preview.html` for the mock e-commerce Order Confirmation page)
- **3D Rendering:** `three` (`@types/three`)
- **Tweening / Game Feel:** `gsap`
- **Audio:** `howler` (`@types/howler`) + lightweight Web Audio API synthesized fallbacks so sound effects work immediately with zero missing binary `.mp3` errors
- **UI / HUD:** Vanilla HTML5 + CSS3 overlays mounted above the `<canvas>`
- **Existing Assets Protection:** NEVER overwrite, clear, or delete `public/fonts/` or `docs/` when initializing Vite or building.
- **Typography (`src/styles/fonts.css`):** Inspect `public/fonts/` on disk to get the exact filenames/extensions (`.woff2`, `.woff`, `.ttf`, `.otf`) and register `@font-face` rules for `Gobold-Bold` (`--font-display`), `EskortSpazaClean` (`--font-brush`), and `Montserrat` (`--font-sans`). Do NOT load external Google Fonts.

### Strictly Forbidden Dependencies
- **NO** React, Vue, Svelte, or Tailwind (keep the iframe bundle ultra-lean: target `< 220 KB` gzipped).
- **NO** rigidbody physics engines (`ammo.js`, `rapier`, `cannon-es`, `oimo`). A 3-lane runner uses deterministic lane coordinates, parabolic jump math, and `THREE.Box3` AABB intersection checks.
- **NO** inline HTML event attributes (`onclick`, `onload`, etc.) — always attach listeners via `addEventListener` in TypeScript to remain strict-CSP compliant.


---

## Architecture & Directory Boundaries
Keep responsibilities cleanly separated:
```
text
index.html                  # Game iframe entry point
host-preview.html           # Mock oinker.co.za Order Confirmation host page
vite.config.ts              # Multi-page build config
src/
main.ts                   # Game bootstrapper & state machine coordinator
host-preview.ts           # Logic for host-preview.html (tier picker, modal, postMessage listener)
config/
  constants.ts            # Lane X coords, speed curve, brand hex colors, tier caps
bridge/
  messages.ts             # Shared TypeScript interfaces for Host <-> Iframe postMessage
  IframeBridge.ts         # Origin-validated postMessage wrapper
  SessionValidatorMock.ts # Simulates server-side JWT / timestamp / point-cap validation
core/
  GameLoop.ts             # requestAnimationFrame loop with clamped delta time (dt <= 0.05s)
  SceneManager.ts         # Three.js Scene, PerspectiveCamera, WebGLRenderer, Fog, Lights
  InputManager.ts         # Unified Mobile Swipe (touch-action: none) + Keyboard (Arrows/WASD)
  ObjectPool.ts           # Generic zero-allocation pool for meshes/entities
entities/
  TrolleyPlayer.ts        # Stylized Eskort trolley mesh, lane switching, jump/duck, wobble state
  AisleChunk.ts           # Looping Eskort butchery floor, shelves, cold-room arches
  Collectible.ts          # Oinker Coins & Eskort products (Bacon, Sausages, Viennas)
  Obstacle.ts             # Wet floor cone (jump), Overhead banner (duck), Crates (dodge)
systems/
  TrackDirector.ts        # Procedural wave spawner guaranteeing at least 1 solvable lane
  CollisionSystem.ts      # Pre-allocated Box3 AABB checks + Magnet pull radius
  PowerUpSystem.ts        # Gold Medal Magnet & Sizzling Braai Boost timers/multipliers
  AudioManager.ts         # Howler wrapper + Web Audio synth SFX generator
ui/
  HudController.ts        # Start splash, timer, points counter, power-up bars, Till Slip receipt
styles/
  game.css                # Mobile-first viewport lock, Eskort branding, HUD & receipt styles
  host.css                # Mock e-commerce Order Confirmation page styles
```

---

## Non-Negotiable Performance & Gameplay Rules
1. **Zero Per-Frame Garbage Collection:** Never call `new THREE.Vector3()`, `new THREE.Box3()`, `new THREE.Mesh()`, or `new THREE.Material()` inside `update(dt)`. Pre-allocate scratch vectors/boxes at module or class initialization and recycle active items through `ObjectPool`.
2. **No Instant Game-Over on Crash:** This is a **timed retail Trolley Dash** (30s / 45s / 60s), NOT an endless survival game. Hitting an obstacle triggers a **1.5s "Trolley Wobble"** (camera shake, speed dip, combo reset, flashing invulnerability frames), allowing the shopper to finish their full allotted time.
3. **Solvable Track Guarantee:** `TrackDirector` must never spawn simultaneous unavoidable obstacles across all 3 lanes at the same Z-slice. Every row must have at least one valid path (open lane, jumpable low cone, or duckable high banner).
4. **Mobile Viewport Hygiene:** Set `touch-action: none`, `user-select: none`, and `overscroll-behavior: none` on the game container so swiping up/down never scrolls the page or triggers pull-to-refresh inside mobile browsers. Cap renderer pixel ratio at `Math.min(window.devicePixelRatio, 2)`.
5. **Placeholder-First 3D Art:** Build recognizable, charming low-poly procedural meshes in Three.js (`THREE.Group` combinations of boxes, cylinders, and toruses in Eskort brand colors) behind clean factory methods so `.glb` models from `GLTFLoader` can replace them later without touching gameplay code.

---

## Execution Workflow Per Phase
1. Read `docs/project-doc.md` and the specific `docs/specs/phase-X-*.md` requested by the user.
2. Implement ONLY what is scoped for that phase—do not prematurely build future phases.
3. Run `npm run build` (which must run `tsc --noEmit && vite build`) and fix all TypeScript or bundler errors before finishing.
4. Summarize what was created, verify every item in the phase's **Acceptance Criteria**, and tell the user how to test it in `host-preview.html`.
```
`
