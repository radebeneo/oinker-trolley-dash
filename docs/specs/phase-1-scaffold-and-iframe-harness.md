### Phase 1 Spec: `docs/specs/phase-1-scaffold-and-iframe-harness.md`
````markdown
# Phase 1: Repo Scaffold, Dual-Entry Vite Setup & Iframe Harness

## Objective
Initialize the standalone TypeScript + Vite project, install the Lean POC dependencies (`three`, `gsap`, `howler`), build the simulated `oinker.co.za` Order Confirmation host page (`host-preview.html`), and prove end-to-end `window.postMessage` communication with the lazy-booted game `<iframe>` (`index.html`).

## Scope & Technical Requirements
1. **Project Initialization & Dependencies:**
   - Configure `package.json` with `three`, `@types/three`, `gsap`, `howler`, `@types/howler`, `typescript`, and `vite`.
   - Configure `tsconfig.json` with strict typing (`strict: true`, `noUnusedLocals: true`).
   - Configure `vite.config.ts` with `build.rollupOptions.input` pointing to both `index.html` and `host-preview.html`.
2. **Typed Bridge (`src/bridge/`):**
   - Implement `messages.ts` matching the exact contract in `docs/project-doc.md`.
   - Implement `IframeBridge.ts` with origin validation (allowing `window.location.origin` by default plus configurable `VITE_ALLOWED_HOST_ORIGIN`).
3. **Mock E-Commerce Host (`host-preview.html` + `src/host-preview.ts` + `src/styles/host.css`):**
   - Render a realistic **oinker.co.za Order Confirmation** page featuring:
     - Top navbar with Eskort/Oinker logo and a live **Oinker Points Balance** pill (starts at `120 pts`).
     - Order confirmation card (`Order #ESK-90421 — Payment Confirmed`).
     - **Dev Controls Toolbar** allowing stakeholders to switch simulated order tiers (`BRONZE 30s / 100 cap`, `SILVER 45s / 250 cap`, `GOLDEN 60s / 500 cap`), toggle mobile portrait (`390x844`) vs responsive modal frame, and view a live collapsible `postMessage` JSON telemetry log.
     - Prominent post-checkout promo banner with **[Start Trolley Dash]** and **[Skip for Now]** buttons.
   - Lazy-boot rule: Do **not** set the `<iframe>` `src` until the user clicks **[Start Trolley Dash]**. Once `DASH_READY` arrives from the iframe, send `INIT_SESSION` with a freshly minted mock token.
   - When `DASH_COMPLETED` arrives, animate/increment the navbar Oinker Points pill and mark the order's dash ticket as claimed (with a "Dev Reset Ticket" button in the dev toolbar for repeat testing).
4. **Iframe Game Shell (`index.html` + `src/main.ts` + `src/styles/game.css`):**
   - Lock viewport scrolling and touch gestures (`touch-action: none`).
   - Emit `DASH_READY` on load, receive `INIT_SESSION`, display the received customer name, tier, duration, and cap on a clean Eskort-branded placeholder splash screen, and provide temporary POC buttons (`[Simulate Start]`, `[Simulate Win +85 Pts]`, `[Skip / Exit]`) to verify every message path before 3D rendering is added in Phase 2.

## Out of Scope for Phase 1
- Three.js 3D scene, trolley mesh, lane movement, audio, or collision logic.

## Acceptance Criteria
- [ ] `npm install` and `npm run build` succeed with zero TypeScript or Vite errors.
- [ ] Opening `http://localhost:5173/host-preview.html` displays the Order Confirmation page without loading `index.html` network assets until **[Start Trolley Dash]** is clicked.
- [ ] Clicking **[Start Trolley Dash]** opens the modal overlay, boots `index.html` inside the `<iframe>`, completes the `DASH_READY` -> `INIT_SESSION` handshake, and logs both events in the Dev Telemetry panel.
- [ ] Simulating completion updates the host navbar Oinker Points balance and locks repeat claims for that order unless reset via the Dev Toolbar.
```
`
