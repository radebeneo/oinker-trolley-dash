/**
 * Oinker Trolley Dash: iframe game bootstrapper (Phase 1 shell).
 *
 * Phase 1 proves every postMessage path end-to-end before the Three.js runner arrives in Phase 2:
 *   load -> DASH_READY -> (host) INIT_SESSION -> splash
 *   [Simulate Start] -> DASH_STARTED
 *   [Simulate Win +180 Pts] -> DASH_COMPLETED (clamped to session.maxPointsCap)
 *   [Skip / Close] -> DASH_CLOSED (SKIPPED | FINISHED_EXIT)
 */

import './styles/game.css';
import { createDashBridge } from './bridge/IframeBridge';
import type { DashCloseReason, DashResultSummary, DashSessionConfig } from './bridge/messages';
import { decodeMockSessionToken, randomNonce, type MockTokenPayload } from './bridge/mockToken';
import { DASH_VERSION, SIMULATED_WIN_POINTS, SPEED, TIERS } from './config/constants';
import { waitForBrandFonts } from './ui/fonts';

type ShellState = 'BOOTING' | 'AWAITING_SESSION' | 'READY' | 'PLAYING' | 'COMPLETED' | 'CLOSED' | 'STANDALONE';

/** Simulated haul: 40 coins (1) + 4 viennas (5) + 6 bacon (10) + 3 sausages (20) = 180 pts. */
const SIMULATED_HAUL = { coins: 40, viennas: 4, bacon: 6, sausages: 3 } as const;
const SIMULATED_OBSTACLES_HIT = 2;
const HOST_WAIT_HINT_MS = 5000;

const isEmbedded = window.parent !== window;

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`[dash] Missing element #${id}`);
  return node as T;
}

const ui = {
  status: byId('status-line'),
  sessionPanel: byId('session-panel'),
  customerName: byId('customer-name'),
  tierBadge: byId('tier-badge'),
  order: byId('session-order'),
  duration: byId('session-duration'),
  cap: byId('session-cap'),
  muted: byId('session-muted'),
  timer: byId('timer'),
  result: byId('result'),
  resultPoints: byId('result-points'),
  resultNote: byId('result-note'),
  payload: byId('payload-json'),
  btnStart: byId<HTMLButtonElement>('btn-start'),
  btnWin: byId<HTMLButtonElement>('btn-win'),
  btnClose: byId<HTMLButtonElement>('btn-close'),
};

let state: ShellState = 'BOOTING';
let session: DashSessionConfig | null = null;
let muted = false;
let startedAtMs = 0;
let rafId = 0;

const bridge = createDashBridge({
  onReject: (reason, event) => {
    console.warn(`[dash] Rejected inbound message (${reason}) from origin "${event.origin}"`);
  },
});

// ---------------------------------------------------------------------------
// State + rendering
// ---------------------------------------------------------------------------

function setState(next: ShellState): void {
  state = next;
  document.body.dataset.state = next;
  ui.btnStart.disabled = state !== 'READY';
  ui.btnWin.disabled = !(state === 'READY' || state === 'PLAYING');
  ui.btnClose.disabled = state === 'CLOSED' || state === 'STANDALONE';
  ui.btnClose.textContent = state === 'COMPLETED' ? 'Claim & Return to Order' : 'Skip / Close';
}

function renderMuted(): void {
  ui.muted.textContent = muted ? '🔇 Sound muted (host)' : '🔊 Sound on';
}

function renderSession(config: DashSessionConfig, claims: MockTokenPayload): void {
  const tier = TIERS[config.tier];
  ui.customerName.textContent = config.customerFirstName;
  ui.tierBadge.textContent = `${tier.label.toUpperCase()} • ${config.durationSec}s • UP TO ${config.maxPointsCap} OINKER PTS`;
  ui.tierBadge.className = `tier-badge tier-badge--${config.tier.toLowerCase()}`;
  ui.order.textContent = config.orderId;
  ui.duration.textContent = `${config.durationSec}s`;
  ui.cap.textContent = `${config.maxPointsCap}`;
  ui.timer.textContent = `${config.durationSec.toFixed(1)}s`;
  ui.payload.textContent = JSON.stringify({ payload: config, decodedTokenClaims: claims }, null, 2);
  ui.sessionPanel.hidden = false;
  renderMuted();

  const perk = tier.startingMagnetSec > 0 ? ` You start with a ${tier.startingMagnetSec}s Gold Medal Magnet!` : '';
  ui.status.textContent = `Order ticket verified. Your trolley is waiting.${perk}`;
}

function sendError(code: string, message: string): void {
  bridge.send({ source: 'oinker-dash', type: 'DASH_ERROR', payload: { code, message } });
  ui.status.textContent = `Eish, something went wrong (${code}).`;
}

// ---------------------------------------------------------------------------
// Inbound host messages
// ---------------------------------------------------------------------------

bridge.on('INIT_SESSION', (message) => {
  const config = message.payload;

  if (session) {
    if (session.sessionToken !== config.sessionToken) {
      sendError('SESSION_ALREADY_ACTIVE', `Dash already bound to order ${session.orderId}.`);
    }
    return;
  }

  const claims = decodeMockSessionToken(config.sessionToken);
  if (!claims || claims.orderId !== config.orderId || claims.tier !== config.tier) {
    sendError('INVALID_SESSION_TOKEN', 'Session token failed integrity check or does not match the order.');
    return;
  }
  if (claims.exp * 1000 <= Date.now()) {
    sendError('SESSION_EXPIRED', 'Session token has expired.');
    return;
  }

  session = config;
  muted = config.initialMuted ?? false;
  renderSession(config, claims);
  setState('READY');
});

bridge.on('SET_MUTE', (message) => {
  muted = message.payload.muted;
  renderMuted();
});

// ---------------------------------------------------------------------------
// POC actions
// ---------------------------------------------------------------------------

function tick(): void {
  if (state !== 'PLAYING' || !session) return;
  const elapsedSec = (performance.now() - startedAtMs) / 1000;
  const remaining = Math.max(0, session.durationSec - elapsedSec);
  ui.timer.textContent = `${remaining.toFixed(1)}s`;
  ui.timer.classList.toggle('is-frenzy', remaining > 0 && remaining <= SPEED.frenzyWindowSec);

  if (remaining <= 0) {
    ui.status.textContent = 'Buzzer! Hit Simulate Win to print your till slip.';
    return;
  }
  rafId = requestAnimationFrame(tick);
}

function startDash(): void {
  if (state !== 'READY' || !session) return;
  startedAtMs = performance.now();
  setState('PLAYING');
  ui.timer.hidden = false;
  ui.status.textContent = 'Dash in progress! (The 3D butchery aisle arrives in Phase 2.)';
  bridge.send({
    source: 'oinker-dash',
    type: 'DASH_STARTED',
    payload: { orderId: session.orderId, startedAtIso: new Date().toISOString() },
  });
  rafId = requestAnimationFrame(tick);
}

function simulateWin(): void {
  if (!session) return;
  if (state === 'READY') startDash();
  if (state !== 'PLAYING') return;

  cancelAnimationFrame(rafId);
  const elapsedSec = Math.min((performance.now() - startedAtMs) / 1000, session.durationSec);
  const pointsAwarded = Math.max(0, Math.min(SIMULATED_WIN_POINTS, session.maxPointsCap));

  const summary: DashResultSummary = {
    orderId: session.orderId,
    sessionToken: session.sessionToken,
    pointsAwarded,
    durationPlayedSec: Math.round(elapsedSec * 10) / 10,
    itemsCollected: { ...SIMULATED_HAUL },
    obstaclesHit: SIMULATED_OBSTACLES_HIT,
    verificationReceiptId: `MOCK-RCPT-${randomNonce(5).toUpperCase()}`,
  };

  setState('COMPLETED');
  ui.timer.classList.remove('is-frenzy');
  ui.resultPoints.textContent = `+${pointsAwarded} OINKER POINTS`;
  ui.resultNote.textContent =
    pointsAwarded < SIMULATED_WIN_POINTS
      ? `${SIMULATED_WIN_POINTS} pts grabbed, capped at your ${TIERS[session.tier].label} limit of ${session.maxPointsCap}.`
      : `${SIMULATED_HAUL.coins} coins · ${SIMULATED_HAUL.viennas} viennas · ${SIMULATED_HAUL.bacon} bacon · ${SIMULATED_HAUL.sausages} sausages`;
  ui.result.hidden = false;
  ui.status.textContent = 'Lekker dash! Claim your points to head back to your order.';

  bridge.send({ source: 'oinker-dash', type: 'DASH_COMPLETED', payload: summary });
}

function closeDash(): void {
  if (state === 'CLOSED' || state === 'STANDALONE') return;
  cancelAnimationFrame(rafId);
  const reason: DashCloseReason = state === 'COMPLETED' ? 'FINISHED_EXIT' : 'SKIPPED';
  setState('CLOSED');
  ui.status.textContent =
    reason === 'FINISHED_EXIT' ? 'Points banked! Heading back to your order…' : 'No stress! Heading back to your order…';
  bridge.send({ source: 'oinker-dash', type: 'DASH_CLOSED', payload: { reason } });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function lockGestures(): void {
  const prevent = (event: Event): void => event.preventDefault();
  document.addEventListener('touchmove', prevent, { passive: false });
  document.addEventListener('gesturestart', prevent);
  document.addEventListener('dblclick', prevent);
  document.addEventListener('contextmenu', prevent);
}

async function boot(): Promise<void> {
  setState('BOOTING');
  lockGestures();

  ui.btnStart.addEventListener('click', startDash);
  ui.btnWin.addEventListener('click', simulateWin);
  ui.btnClose.addEventListener('click', closeDash);

  bridge.start();

  const fonts = await waitForBrandFonts();
  document.body.classList.add('fonts-ready');
  if (!fonts.ok) console.warn('[dash] Brand fonts missing:', fonts.missing);

  if (!isEmbedded) {
    setState('STANDALONE');
    ui.status.textContent = 'Open /host-preview.html to launch the dash from an Eskort order confirmation.';
    return;
  }

  setState('AWAITING_SESSION');
  ui.status.textContent = 'Fetching your order ticket…';
  bridge.send({ source: 'oinker-dash', type: 'DASH_READY', payload: { version: DASH_VERSION } });

  window.setTimeout(() => {
    if (state === 'AWAITING_SESSION') ui.status.textContent = 'Still waiting for your order ticket from oinker.co.za…';
  }, HOST_WAIT_HINT_MS);
}

void boot();
