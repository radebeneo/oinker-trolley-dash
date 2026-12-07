# Phase 3: Pooled Collectibles, Solvable Obstacles, Collisions & Power-Ups

## Objective
Bring the core game loop to life with object-pooled Oinker Coins, Eskort signature products, 3 distinct store obstacle types, guaranteed-solvable procedural wave generation, AABB collision handling with the non-lethal "Trolley Wobble", and 2 signature power-ups.

## Scope & Technical Requirements
1. **Pooled Collectibles (`src/entities/Collectible.ts`):**
   - Implement low-poly procedural meshes (sharing geometries/materials) with gentle Y-axis spin and bobbing animation:
     - `COIN` (+1 pt), `VIENNA` (+5 pts), `BACON` (+10 pts), `SAUSAGE` (+20 pts), plus power-up pickups `MAGNET` and `BRAAI_BOOST`.
   - Visually stack a miniature simplified item inside the trolley basket as items are collected (up to e.g. 12 visible stacked goodies) so the trolley visibly fills up during the dash!
2. **Pooled Store Obstacles (`src/entities/Obstacle.ts`):**
   - `WET_FLOOR_CONE` (Low — cleared if `playerY > 1.05`).
   - `OVERHEAD_BANNER` (High — cleared if `player.isDucking === true`).
   - `BUTCHER_CRATES` (Full blocker — cannot jump or duck; requires switching lanes).
3. **Solvable Procedural Spawner (`src/systems/TrackDirector.ts`):**
   - Spawn curated pattern rows/segments ahead at `Z = -85` based on distance traveled.
   - **Hard Solvability Rule:** Every obstacle slice across the 3 lanes must leave at least 1 lane either completely open, jumpable (`WET_FLOOR_CONE`), or duckable (`OVERHEAD_BANNER`), with enough Z-spacing (`>= 11 units` at base speed, scaling with speed) for a player to react and complete a jump/duck recovery.
   - Guide the player with trails of `COIN` arcs (including parabolic coin arcs over `WET_FLOOR_CONE` obstacles!).
4. **Collision, Scoring & "Trolley Wobble" (`src/systems/CollisionSystem.ts`):**
   - Use pre-allocated `THREE.Box3` instances (or deterministic lane + Z-window + Y/duck state checks) with zero GC churn.
   - **Streak Multiplier:** Every 15 consecutive collectibles without hitting an obstacle increments streak multiplier (`1x -> 2x -> 3x max`).
   - **Cap Enforcement:** Clamp `score = Math.min(session.maxPointsCap, score + gainedPoints)`.
   - **Trolley Wobble on Obstacle Hit:**
     - If `BRAAI_BOOST` is active, smash the obstacle aside with a celebratory knockback animation and zero penalty!
     - Otherwise, trigger `TrolleyPlayer.triggerWobble()`: drop speed to `9 units/sec` for `1.5s`, shake camera, reset streak to `1x`, increment `obstaclesHit`, and grant `1.8s` of flashing invulnerability.
5. **Power-Up System (`src/systems/PowerUpSystem.ts`):**
   - `MAGNET` (`8s`, or `5s` automatically at `t = 0` if `session.tier === 'GOLDEN'`): Smoothly pulls all nearby collectibles within `Z ∈ [-14, +3]` across all 3 lanes directly into the trolley basket.
   - `BRAAI_BOOST` (`6s`): Adds a fiery orange glow/trail to the trolley, multiplies point gains by `2x`, boosts speed by `1.35x`, and makes the trolley smash cleanly through obstacles.

## Out of Scope for Phase 3
- Polished receipt end-screen animations, audio synthesis/Howler playback, and anti-cheat session verification (covered in Phases 4 & 5).

## Acceptance Criteria
- [ ] Collectibles, obstacles, and power-ups spawn exclusively via `ObjectPool` with zero runtime geometry/material leaks.
- [ ] Playing a full 60-second Golden Dash starts with the 5s Gold Medal Magnet active, never presents an impossible 3-crate wall, and visibly fills the trolley basket as pork products are grabbed.
- [ ] Jumping clears cones, ducking clears overhead banners, and hitting crates triggers the 1.5s Trolley Wobble without ending the game early.
- [ ] Points accurately respect multipliers and never exceed `session.maxPointsCap`.
```
`