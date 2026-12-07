### Phase 2 Spec: `docs/specs/phase-2-core-3lane-runner-engine.md`
````markdown
# Phase 2: 3D Butchery Aisle, Trolley Controller & 3-Lane Movement

## Objective
Replace the Phase 1 mock gameplay screen with a real 60fps Three.js 3D runner featuring looping Eskort Butchery aisles, a stylized 3D shopping trolley, responsive mobile swipe + desktop keyboard controls, jump/duck states, and the timed speed-ramp game loop.

## Scope & Technical Requirements
1. **Core Loop & Renderer (`src/core/GameLoop.ts`, `src/core/SceneManager.ts`):**
   - Initialize `THREE.WebGLRenderer` (`antialias: true`, `powerPreference: 'high-performance'`, pixel ratio capped at `2`).
   - Handle container `ResizeObserver` cleanly for both portrait mobile and desktop aspect ratios.
   - Set up stylized warm store lighting (`AmbientLight` + `DirectionalLight` + subtle `THREE.Fog` matching the back of the store at `Z = -55` to `-90` so spawning chunks fade in seamlessly).
   - Clamp frame `dt` to `Math.min(rawDt, 0.05)` so switching browser tabs never causes physics/movement teleportation.
2. **Looping Eskort Butchery Environment (`src/entities/AisleChunk.ts`, `src/core/ObjectPool.ts`):**
   - Create 6–8 pooled aisle segments (each `18` units long) that seamlessly recycle along `+Z`.
   - Include checkerboard cold-room floor tiles, lane divider floor stripes at `X = -1.1` and `+1.1`, side refrigerated butcher display cases stocked with colorful stylized product blocks, and periodic overhead yellow/red Eskort aisle archways.
   - Share geometries and materials across chunks to minimize draw calls.
3. **Stylized Trolley Player (`src/entities/TrolleyPlayer.ts`):**
   - Build a charming low-poly Eskort shopping trolley (`THREE.Group`): golden-yellow wire/frame basket, red handlebar grip, charcoal base rack, and 4 rotating caster wheels that spin proportionally to `currentSpeed`.
   - **Lane Switching:** Smoothly tween/lerp across `X = -2.2, 0, +2.2` (~140ms response) with a snappy banking roll tilt (`rotation.z`) during lane transitions.
   - **Jump ("Wheelie Hop"):** Parabolic arc peaking at `Y = 1.65` over `0.55s` with an upward front-wheelie pitch (`rotation.x`). Allow input buffering/fast-drop if the user swipes down mid-air!
   - **Duck ("Crouch/Low Tilt"):** Compresses height profile (`isDucking = true`) for `0.6s` so the player clears overhead banners.
   - Camera smoothly tracks `player.x * 0.35` on the X-axis.
4. **Unified Input (`src/core/InputManager.ts`):**
   - **Touch Swipes:** Detect directional swipes immediately once finger delta exceeds `28px` (do NOT wait for `touchend`—trigger on `touchmove` threshold for crisp *Subway Surfers* responsiveness!).
   - **Keyboard:** `ArrowLeft`/`A`, `ArrowRight`/`D`, `ArrowUp`/`W`/`Space`, `ArrowDown`/`S`.
5. **Timed Sprint Lifecycle:**
   - Implement the speed curve from `docs/project-doc.md` (`16 -> 24 -> 28 units/sec` during the Final 10s Frenzy) based on `session.durationSec` received from `INIT_SESSION`.
   - Display a minimal live timer overlay and transition cleanly to completion when `timeRemaining <= 0`.

## Out of Scope for Phase 2
- Spawning coins, pork products, obstacles, power-ups, sound effects, or the itemized Till Slip UI.

## Acceptance Criteria
- [ ] `npm run build` passes with zero errors and zero per-frame `new THREE.*` allocations inside `update(dt)`.
- [ ] Launching a dash from `host-preview.html` starts a smooth 60fps 3D run down endless Eskort butchery aisles with zero visible pop-in at the horizon.
- [ ] Swiping on mobile (DevTools touch emulation) and pressing Arrow/WASD keys switch lanes immediately, hop cleanly, fast-drop from mid-air on down-swipe, and crouch on ground down-swipe.
- [ ] Speed noticeably accelerates in the final 10 seconds, and the run finishes cleanly at `0.0s`.
```
`
