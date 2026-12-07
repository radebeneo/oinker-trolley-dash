# Phase 5: Anti-Cheat Session Validation, Adaptive FPS & Production Polish

## Objective
Harden the POC for stakeholder technical review and real South African mid-range mobile testing: add a realistic server-contract verification layer (`SessionValidatorMock`), adaptive resolution scaling, tab-visibility auto-pause, particle juice, and bundle size verification.

## Scope & Technical Requirements
1. **Anti-Cheat Session Contract (`src/bridge/SessionValidatorMock.ts`):**
   - Simulate the exact backend verification rules documented for production:
     - Parse the base64url mock JWT payload (`{ orderId, userId, tier, durationSec, maxPointsCap, nonce, exp }`).
     - Record `serverStartTimestamp` when `DASH_STARTED` fires (`startSession(token)`).
     - On `claimSession(token, rawScore, telemetry)`, validate:
       1. Token has not expired and `orderId` has not already claimed points (idempotency guard).
       2. Real-world elapsed active playtime is plausible (within tolerance of `durationSec`, blocking instant console spoofing).
       3. Clamp `pointsAwarded = Math.max(0, Math.min(rawScore, maxPointsCap))`.
     - Return a signed `verificationReceiptId` displayed at the bottom of the Till Slip and forwarded in `DASH_COMPLETED`.
   - Add a **"Test Spoof Attack"** button in `host-preview.html`'s Dev Toolbar that attempts to send an unverified/replayed or instant claim so engineering stakeholders can watch the validator reject it cleanly in the telemetry log!
2. **Adaptive Mobile Performance & Lifecycle Hygiene:**
   - Monitor rolling 2-second average FPS during `PLAYING`: if FPS drops below `42`, dynamically step down `renderer.setPixelRatio(1)` to hold smooth gameplay on budget Android GPUs.
   - Listen to `document.addEventListener('visibilitychange', ...)`: automatically pause `GameLoop` and audio if the shopper switches tabs or locks their phone mid-dash, showing a `"DASH PAUSED — TAP TO RESUME"` overlay while pausing the elapsed playtime clock appropriately.
   - Add lightweight pooled 3D particle bursts (12 small cubes/sparks) on product pickup, obstacle smash, and Magnet activation.
3. **Disposal & Bundle Audit:**
   - Implement clean `dispose()` teardown when the iframe closes.
   - Verify `npm run build` outputs a clean, tree-shaken production bundle and document local dev + production iframe integration instructions in `README.md`.

## Acceptance Criteria
- [ ] Clicking **"Test Spoof Attack"** in `host-preview.html` demonstrates replay/instant-claim rejection in the Dev Telemetry log.
- [ ] Switching browser tabs mid-run cleanly pauses the timer, trolley movement, and audio without corrupting session timing on resume.
- [ ] `npm run build` completes with zero warnings/errors, and total gzipped JS for the `index.html` iframe entry is under `220 KB`.
- [ ] `README.md` documents quickstart commands, architecture overview, and how `oinker.co.za` engineers embed the `<iframe>` in production.
```
`