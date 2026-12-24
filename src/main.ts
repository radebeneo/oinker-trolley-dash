/**
 * Oinker Trolley Dash: iframe game bootstrapper & state machine coordinator (Phase 2).
 *
 *   load -> DASH_READY -> (host) INIT_SESSION -> READY splash (aisle rolls slowly behind it)
 *   [Start Dash] -> DASH_STARTED -> PLAYING (timed 3-lane run: 16 -> 24 u/s, 28 u/s Final Frenzy)
 *   timer hits 0.0s -> buzzer -> DASH_COMPLETED -> results -> [Claim & Return] -> DASH_CLOSED
 *   [Skip / Close] or HUD ✕ before the buzzer -> DASH_CLOSED (SKIPPED)
 */

import './styles/game.css';
import { createDashBridge } from './bridge/IframeBridge';
import type { DashCloseReason, DashResultSummary, DashSessionConfig } from './bridge/messages';
import { decodeMockSessionToken, randomNonce, type MockTokenPayload } from './bridge/mockToken';
import { DASH_VERSION, SPEED, TIERS } from './config/constants';
import { GameLoop } from './core/GameLoop';
import { InputManager, type InputAction } from './core/InputManager';
import { SceneManager } from './core/SceneManager';
import { AisleAssets, AisleTrack } from './entities/AisleChunk';
import { TrolleyPlayer } from './entities/TrolleyPlayer';
import { DashTimer, approach } from './systems/DashTimer';
import { HudController } from './ui/HudController';
import { waitForBrandFonts } from './ui/fonts';

type DashState =
  | 'BOOTING'
  | 'AWAITING_SESSION'
  | 'READY'
  | 'PLAYING'
  | 'COMPLETED'
  | 'CLOSED'
  | 'STANDALONE'
  | 'ERROR';

const HOST_WAIT_HINT_MS = 5000;
const isEmbedded = window.parent !== window;

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`[dash] Missing element #${id}`);
  return node as T;
}

const ui = {
  stage: byId('stage'),
  hud: byId('hud'),
  hudTier: byId('hud-tier'),
  hudTimer: byId('hud-timer'),
  hudQuit: byId<HTMLButtonElement>('hud-quit'),
  status: byId('status-line'),
  sessionPanel: byId('session-panel'),
  customerName: byId('customer-name'),
  tierBadge: byId('tier-badge'),
  order: byId('session-order'),
  duration: byId('session-duration'),
  cap: byId('session-cap'),
  muted: byId('session-muted'),
  result: byId('result'),
  resultTitle: byId('result-title'),
  resultPoints: byId('result-points'),
  resultNote: byId('result-note'),
  payload: byId('payload-json'),
  btnStart: byId<HTMLButtonElement>('btn-start'),
  btnClose: byId<HTMLButtonElement>('btn-close'),
};

const hud = new HudController({ root: ui.hud, tier: ui.hudTier, timer: ui.hudTimer });

// ---------------------------------------------------------------------------
// 3D runner engine
// ---------------------------------------------------------------------------

type EngineMode = 'ATTRACT' | 'RUN' | 'BRAKE';

class DashEngine {
  private readonly scene: SceneManager;
  private readonly aisleAssets: AisleAssets;
  private readonly track: AisleTrack;
  private readonly player: TrolleyPlayer;
  private readonly input: InputManager;
  private readonly timer = new DashTimer();
  private readonly loop: GameLoop;

  private mode: EngineMode = 'ATTRACT';
  private worldSpeed: number = SPEED.attract;
  private runStartDistance = 0;

  constructor(
    stage: HTMLElement,
    private readonly hudController: HudController,
    private readonly onBuzzer: () => void,
  ) {
    this.scene = new SceneManager(stage);
    this.aisleAssets = new AisleAssets(this.scene.maxAnisotropy);
    this.track = new AisleTrack(this.scene.scene, this.aisleAssets);
    this.player = new TrolleyPlayer(this.scene.scene);
    this.input = new InputManager(stage);
    this.loop = new GameLoop(this.update, this.render);
    this.scene.warmUp();
    this.loop.start();
  }

  /** Metres of aisle covered since the current run started. */
  get runDistance(): number {
    return this.track.distance - this.runStartDistance;
  }

  startRun(durationSec: number): void {
    this.player.reset();
    this.runStartDistance = this.track.distance;
    this.timer.start(durationSec, this.worldSpeed); // launch smoothly from the attract roll
    this.mode = 'RUN';
    this.input.enable();
  }

  /** End the run (buzzer or skip): input off, trolley brakes to a stop. */
  halt(): void {
    this.timer.stop();
    this.input.disable();
    this.mode = 'BRAKE';
  }

  stop(): void {
    this.loop.stop();
  }

  dispose(): void {
    this.loop.dispose();
    this.input.dispose();
    this.player.dispose();
    this.track.dispose();
    this.aisleAssets.dispose();
    this.scene.dispose();
  }

  private readonly update = (dt: number): void => {
    this.input.drain(this.onAction);

    switch (this.mode) {
      case 'RUN': {
        const buzzer = this.timer.update(dt);
        this.worldSpeed = this.timer.currentSpeed;
        this.hudController.setTime(this.timer.remainingSec, this.timer.isFrenzy);
        if (buzzer) {
          this.halt();
          this.onBuzzer();
        }
        break;
      }
      case 'BRAKE':
        this.worldSpeed = approach(this.worldSpeed, 0, SPEED.brake * dt);
        break;
      default:
        this.worldSpeed = approach(this.worldSpeed, SPEED.attract, SPEED.accel * dt);
        break;
    }

    this.track.update(dt, this.worldSpeed);
    this.player.update(dt, this.worldSpeed);

    const speedFeel = Math.min(1, Math.max(0, (this.worldSpeed - SPEED.start) / (SPEED.frenzy - SPEED.start)));
    this.scene.updateCamera(dt, this.player.positionX, speedFeel);
  };

  private readonly render = (): void => {
    this.scene.render();
  };

  private readonly onAction = (action: InputAction): void => {
    if (this.mode !== 'RUN') return;
    switch (action) {
      case 'LEFT':
        this.player.moveLeft();
        break;
      case 'RIGHT':
        this.player.moveRight();
        break;
      case 'UP':
        this.player.jump();
        break;
      case 'DOWN':
        this.player.duck();
        break;
    }
  };
}

// ---------------------------------------------------------------------------
// Shell state
// ---------------------------------------------------------------------------

let state: DashState = 'BOOTING';
let session: DashSessionConfig | null = null;
let engine: DashEngine | null = null;
let muted = false;

const bridge = createDashBridge({
  onReject: (reason, event) => {
    console.warn(`[dash] Rejected inbound message (${reason}) from origin "${event.origin}"`);
  },
});

function setState(next: DashState): void {
  state = next;
  document.body.dataset.state = next;
  ui.btnStart.disabled = state !== 'READY';
  ui.btnClose.disabled = state === 'CLOSED' || state === 'STANDALONE' || state === 'BOOTING';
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
  if (!engine) return; // WebGL failed: DASH_ERROR already sent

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
// Dash lifecycle
// ---------------------------------------------------------------------------

function startDash(): void {
  if (state !== 'READY' || !session || !engine) return;

  setState('PLAYING');
  hud.beginRun(TIERS[session.tier].label, session.durationSec);
  engine.startRun(session.durationSec);

  // Hand keyboard focus to the play area so Space never re-activates a hidden button.
  ui.btnStart.blur();
  ui.stage.focus({ preventScroll: true });

  bridge.send({
    source: 'oinker-dash',
    type: 'DASH_STARTED',
    payload: { orderId: session.orderId, startedAtIso: new Date().toISOString() },
  });
}

/** Buzzer at 0.0s (called from inside the engine's update). */
function completeDash(): void {
  if (state !== 'PLAYING' || !session || !engine) return;

  const playedSec = session.durationSec;
  const metres = Math.round(engine.runDistance);
  const pointsAwarded = 0; // Coins and pork products spawn from Phase 3 onwards.

  const summary: DashResultSummary = {
    orderId: session.orderId,
    sessionToken: session.sessionToken,
    pointsAwarded,
    durationPlayedSec: Math.round(playedSec * 10) / 10,
    itemsCollected: { coins: 0, viennas: 0, bacon: 0, sausages: 0 },
    obstaclesHit: 0,
    verificationReceiptId: `MOCK-RCPT-${randomNonce(5).toUpperCase()}`,
  };

  setState('COMPLETED');
  hud.endRun();
  ui.resultTitle.textContent = 'Buzzer! Time’s up';
  ui.resultPoints.textContent = `+${pointsAwarded} OINKER POINTS`;
  ui.resultNote.textContent = `You pushed ${metres.toLocaleString('en-ZA')} m of butchery aisle in ${playedSec.toFixed(1)}s. Coins & pork goodies arrive in Phase 3.`;
  ui.result.hidden = false;
  ui.status.textContent = `Lekker dash, ${session.customerFirstName}! Head back to your order.`;

  bridge.send({ source: 'oinker-dash', type: 'DASH_COMPLETED', payload: summary });
}

function closeDash(): void {
  if (state === 'CLOSED' || state === 'STANDALONE' || state === 'BOOTING') return;
  const reason: DashCloseReason = state === 'COMPLETED' ? 'FINISHED_EXIT' : 'SKIPPED';
  engine?.halt();
  hud.endRun();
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
  ui.btnClose.addEventListener('click', closeDash);
  ui.hudQuit.addEventListener('click', closeDash);

  bridge.start();

  try {
    engine = new DashEngine(ui.stage, hud, completeDash);
  } catch (error) {
    console.error('[dash] Failed to start the 3D renderer:', error);
    engine = null;
  }

  const fonts = await waitForBrandFonts();
  document.body.classList.add('fonts-ready');
  if (!fonts.ok) console.warn('[dash] Brand fonts missing:', fonts.missing);

  if (!engine) {
    setState('ERROR');
    ui.status.textContent = 'Eish, your browser couldn’t open the 3D aisle (WebGL unavailable).';
    if (isEmbedded) sendError('WEBGL_UNAVAILABLE', 'WebGL renderer could not be created.');
    return;
  }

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
