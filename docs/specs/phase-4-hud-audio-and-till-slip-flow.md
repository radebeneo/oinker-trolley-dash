# Phase 4: Branded HUD, Audio System & "Till Slip" End Screen

## Objective
Deliver arcade-grade juice and unmistakable Eskort brand charm: build the full mobile-first HUD overlay, browser-compliant audio manager (Howler + procedural Web Audio synth SFX), floating pickup popups, and the signature Eskort **"Till Slip" Receipt** completion screen.

## Scope & Technical Requirements
1. **Branded Start Splash &Browser Audio Unlock (`src/ui/HudController.ts`, `src/styles/game.css`):**
   - Present an energetic pre-run card inside the iframe showing: `"Ready, {customerFirstName}?"`, tier badge (`SILVER DASH • 45s • UP TO 250 OINKER PTS`), quick swipe/key control icons, a Mute toggle, `[Tap to Push Trolley!]`, and `[Skip Dash]`.
   - Tapping `[Tap to Push Trolley!]` unlocks the Web Audio / Howler context inside the iframe and runs a punchy `"3… 2… 1… DASH!"` countdown before setting state to `PLAYING`.
2. **In-Game Arcade HUD:**
   - Top-left: **Oinker Points Counter** with animated scale pop on pickup + progress bar toward `maxPointsCap` (turning gold with `"MAX CAP BANKED!"` if maxed out).
   - Top-center: **Countdown Timer Pill** (pulses red with `"FINAL 10s FRENZY!"` banner at `<= 10s`).
   - Top-right: **Mute Toggle** & **Pause / Exit (`✕`)** confirmation prompt.
   - Bottom/Side badges: Active **Streak (`2x` / `3x`)** pill and draining progress bars when **Gold Medal Magnet** or **Sizzling Braai Boost** is active.
   - Lightweight pooled DOM floating text (`+10 BACON!`, `+20 SAUSAGES!`, `SMASH!`, `OOPS! WOBBLE!`) near center viewport.
3. **Zero-404 Audio System (`src/systems/AudioManager.ts`):**
   - Wrap `Howler` global mute/volume controls (`Howler.mute(...)`) synced with `SET_MUTE` messages and HUD mute button.
   - Implement clean **Web Audio API procedural sound synthesis** (oscillator + gain envelopes + filtered noise) as the default built-in sound bank—with optional Howler `.mp3/.ogg` override URLs—for:
     - Countdown beeps & starting air-horn/whistle
     - Coin chime (rising pitch with streak!)
     - High-value pork pickup sizzle/pop
     - Jump whoosh & duck slide
     - Power-up activation fanfare
     - Obstacle wobble thud
     - Final buzzer & classic cash-register *Ka-Ching!* when the Till Slip prints.
4. **The Eskort "Till Slip" Receipt Screen:**
   - When the buzzer sounds at `0.0s`, smoothly slow the trolley to a stop (`1.0s` coast-down) and slide up a serrated-edge **Eskort Butchery Till Slip** card (`#FFFDF7`):
     - Header: `ESKORT OINKER BUTCHERY — OFFICIAL TROLLEY DASH RECEIPT` + Order ID & Date.
     - Line items: Quantity & points subtotal for Oinker Coins, Viennas, Crispy Bacon, and Gold Medal Sausages, plus Streak/Boost bonus and Cap adjustment if applicable.
     - Grand Total: Large bold **`+{pointsAwarded} OINKER POINTS CREDITED`**.
     - Primary CTA: **`[Claim & Return to Order]`** (emits `DASH_COMPLETED` and `DASH_CLOSED` to host).

## Out of Scope for Phase 4
- Anti-cheat token/elapsed-time verification and dynamic FPS quality scaling (Phase 5).

## Acceptance Criteria
- [ ] Audio stays silent until user taps inside the iframe, plays distinct, pleasant synthesized SFX for every action without any 404 console errors, and obeys Mute toggles from both inside and outside the iframe.
- [ ] HUD adapts cleanly to both `390x844` mobile portrait and desktop frames without overlapping touch zones.
- [ ] Completing a dash prints the itemized Till Slip receipt and accurately reports `itemsCollected` and `pointsAwarded` back to `host-preview.html`.
```
`
