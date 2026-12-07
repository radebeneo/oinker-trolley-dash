/**
 * Mock oinker.co.za Order Confirmation host.
 *
 * - Lazily boots the dash <iframe> only when [START TROLLEY DASH >] is clicked.
 * - Completes DASH_READY -> INIT_SESSION with a freshly minted mock token.
 * - Credits + animates the Oinker Points balance on DASH_COMPLETED and locks repeat claims.
 * - Dev Tools drawer: Delivery/Collection, tier, frame size, mute, Reset Ticket, telemetry log.
 */

import { gsap } from 'gsap';
import './styles/host.css';
import { createHostBridge, type HostBridge, type RejectReason } from './bridge/IframeBridge';
import type { DashResultSummary, DashSessionConfig, DashTier, GameToHostMessage } from './bridge/messages';
import { mintMockSessionToken } from './bridge/mockToken';
import { INITIAL_OINKER_BALANCE, MOCK_ORDER, TIERS, TIER_ORDER } from './config/constants';
import { waitForBrandFonts } from './ui/fonts';

type FulfilmentMode = 'delivery' | 'collection';
type FrameMode = 'responsive' | 'mobile';
type LogKind = 'out' | 'in' | 'reject' | 'host';

interface ClaimRecord {
  pointsAwarded: number;
  verificationReceiptId: string;
  claimedAtIso: string;
}

interface HostState {
  balance: number;
  claims: Record<string, ClaimRecord>;
  tier: DashTier;
  mode: FulfilmentMode;
  frame: FrameMode;
  muted: boolean;
}

const STORAGE_KEY = 'oinker-dash:host-preview:v1';
const DASH_URL = import.meta.env.VITE_DASH_URL ?? '/index.html';
const HANDSHAKE_TIMEOUT_MS = 8000;
const MAX_LOG_ENTRIES = 200;
const MOCK_USER_ID = 'usr_thabo_0042';

// ---------------------------------------------------------------------------
// State (persisted so a claimed ticket survives reloads until Reset Ticket)
// ---------------------------------------------------------------------------

function isTier(value: unknown): value is DashTier {
  return typeof value === 'string' && (TIER_ORDER as ReadonlyArray<string>).includes(value);
}

function isMode(value: string): value is FulfilmentMode {
  return value === 'delivery' || value === 'collection';
}

function isFrame(value: string): value is FrameMode {
  return value === 'responsive' || value === 'mobile';
}

function defaultState(): HostState {
  return {
    balance: INITIAL_OINKER_BALANCE,
    claims: {},
    tier: 'SILVER',
    mode: 'delivery',
    frame: 'responsive',
    muted: false,
  };
}

function loadState(): HostState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<HostState>;
    const fallback = defaultState();
    return {
      balance:
        typeof parsed.balance === 'number' && Number.isFinite(parsed.balance) ? parsed.balance : fallback.balance,
      claims: parsed.claims && typeof parsed.claims === 'object' ? parsed.claims : {},
      tier: isTier(parsed.tier) ? parsed.tier : fallback.tier,
      mode: parsed.mode === 'collection' ? 'collection' : 'delivery',
      frame: parsed.frame === 'mobile' ? 'mobile' : 'responsive',
      muted: parsed.muted === true,
    };
  } catch {
    return defaultState();
  }
}

const state: HostState = loadState();

function saveState(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable (private mode): state simply won't persist.
  }
}

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`[host-preview] Missing element #${id}`);
  return node as T;
}

const el = {
  balance: byId('points-balance'),
  pill: byId('points-pill'),
  delta: byId('points-delta'),
  promo: byId('dash-promo'),
  promoTier: byId('dash-promo-tier'),
  promoBody: byId('dash-promo-body'),
  startBtn: byId<HTMLButtonElement>('btn-start-dash'),
  skipBtn: byId<HTMLButtonElement>('btn-skip-dash'),
  claimed: byId('dash-claimed'),
  claimedPoints: byId('claimed-points'),
  claimedReceipt: byId('claimed-receipt'),
  skipped: byId('dash-skipped'),
  unskipBtn: byId<HTMLButtonElement>('btn-unskip'),
  modal: byId('dash-modal'),
  backdrop: byId('dash-modal-backdrop'),
  frame: byId('dash-frame'),
  loading: byId('dash-loading'),
  modalClose: byId<HTMLButtonElement>('dash-modal-close'),
  devToggle: byId<HTMLButtonElement>('devtools-toggle'),
  devPanel: byId('devtools-panel'),
  devCount: byId('devtools-count'),
  segMode: byId('seg-mode'),
  segTier: byId('seg-tier'),
  segFrame: byId('seg-frame'),
  devMute: byId<HTMLInputElement>('dev-mute'),
  devReset: byId<HTMLButtonElement>('dev-reset'),
  devClear: byId<HTMLButtonElement>('dev-clear-log'),
  log: byId<HTMLOListElement>('telemetry-log'),
  newsletterForm: byId<HTMLFormElement>('newsletter-form'),
  newsletterEmail: byId<HTMLInputElement>('newsletter-email'),
  newsletterStatus: byId('newsletter-status'),
};

// ---------------------------------------------------------------------------
// Telemetry log
// ---------------------------------------------------------------------------

const DIRECTION_LABEL: Record<LogKind, string> = {
  out: 'HOST → DASH',
  in: 'DASH → HOST',
  reject: 'REJECTED',
  host: 'HOST',
};

let logCount = 0;

function timestamp(): string {
  const now = new Date();
  const pad = (n: number, width = 2): string => String(n).padStart(width, '0');
  return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}.${pad(now.getMilliseconds(), 3)}`;
}

function log(kind: LogKind, label: string, data?: unknown): void {
  const entry = document.createElement('li');
  entry.className = `log__entry log__entry--${kind}`;

  const head = document.createElement('div');
  head.className = 'log__head';
  const time = document.createElement('span');
  time.className = 'log__time';
  time.textContent = timestamp();
  const dir = document.createElement('span');
  dir.className = 'log__dir';
  dir.textContent = DIRECTION_LABEL[kind];
  const type = document.createElement('span');
  type.className = 'log__type';
  type.textContent = label;
  head.append(time, dir, type);
  entry.append(head);

  if (data !== undefined) {
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = 'payload';
    const pre = document.createElement('pre');
    pre.textContent = JSON.stringify(data, null, 2);
    details.append(summary, pre);
    entry.append(details);
  }

  el.log.append(entry);
  while (el.log.childElementCount > MAX_LOG_ENTRIES) el.log.firstElementChild?.remove();
  el.log.scrollTop = el.log.scrollHeight;

  logCount += 1;
  el.devCount.textContent = String(logCount);
  console.debug(`[telemetry] ${DIRECTION_LABEL[kind]} ${label}`, data ?? '');
}

function logReject(reason: RejectReason, event: MessageEvent): void {
  log('reject', `INBOUND_${reason}`, {
    reason,
    origin: event.origin,
    data: typeof event.data === 'object' ? event.data : String(event.data),
  });
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

const balanceTween = { value: state.balance };
let promoSkipped = false;
let pendingBalance: { target: number; delta: number } | null = null;

function renderBalance(value: number): void {
  el.balance.textContent = Math.round(value).toLocaleString('en-ZA');
}

function animateBalanceTo(target: number, delta: number): void {
  gsap.killTweensOf(balanceTween);
  gsap.to(balanceTween, {
    value: target,
    duration: 1.6,
    ease: 'power2.out',
    onUpdate: () => renderBalance(balanceTween.value),
  });

  el.pill.classList.remove('is-bumping');
  void el.pill.offsetWidth; // restart CSS animation
  el.pill.classList.add('is-bumping');

  if (delta !== 0) {
    el.delta.textContent = `${delta > 0 ? '+' : ''}${delta} PTS`;
    el.delta.classList.remove('is-visible');
    void el.delta.offsetWidth;
    el.delta.classList.add('is-visible');
  }
}

function renderPromo(): void {
  const tier = TIERS[state.tier];
  el.promoTier.textContent = `${tier.label.toUpperCase()} • ${tier.durationSec}s • UP TO ${tier.maxPointsCap} OINKER PTS`;
  el.promoBody.textContent =
    `Push an Eskort trolley down our butchery aisles for ${tier.durationSec} seconds and grab bacon, viennas ` +
    `and Gold Medal sausages to bank up to ${tier.maxPointsCap} bonus Oinker Points.` +
    (tier.startingMagnetSec > 0 ? ' Golden shoppers start with a Gold Medal Magnet. Shame, lucky you!' : '') +
    ' No pressure, it’s 100% optional.';

  const claim = state.claims[MOCK_ORDER.orderId];
  el.claimed.hidden = !claim;
  el.promo.hidden = Boolean(claim) || promoSkipped;
  el.skipped.hidden = Boolean(claim) || !promoSkipped;
  el.startBtn.disabled = Boolean(claim);

  if (claim) {
    el.claimedPoints.textContent = `+${claim.pointsAwarded}`;
    el.claimedReceipt.textContent = `Receipt ${claim.verificationReceiptId}`;
  }
}

function applyMode(): void {
  document.body.classList.toggle('mode-collection', state.mode === 'collection');
}

function applyFrame(): void {
  el.modal.classList.toggle('dash-modal--mobile', state.frame === 'mobile');
}

// ---------------------------------------------------------------------------
// Dash session lifecycle
// ---------------------------------------------------------------------------

let bridge: HostBridge | null = null;
let iframe: HTMLIFrameElement | null = null;
let activeSession: DashSessionConfig | null = null;
let handshakeTimer = 0;

function isPlausibleSummary(summary: DashResultSummary): boolean {
  const items = summary.itemsCollected as Partial<DashResultSummary['itemsCollected']> | undefined;
  return (
    typeof summary.orderId === 'string' &&
    typeof summary.sessionToken === 'string' &&
    typeof summary.pointsAwarded === 'number' &&
    Number.isFinite(summary.pointsAwarded) &&
    typeof summary.durationPlayedSec === 'number' &&
    typeof summary.obstaclesHit === 'number' &&
    typeof summary.verificationReceiptId === 'string' &&
    typeof items === 'object' &&
    items !== null &&
    typeof items.coins === 'number' &&
    typeof items.viennas === 'number' &&
    typeof items.bacon === 'number' &&
    typeof items.sausages === 'number'
  );
}

function handleReady(message: Extract<GameToHostMessage, { type: 'DASH_READY' }>): void {
  window.clearTimeout(handshakeTimer);
  el.loading.hidden = true;
  if (!bridge) return;

  if (activeSession) {
    log('host', 'DUPLICATE_DASH_READY_IGNORED', { orderId: activeSession.orderId });
    return;
  }

  const tier = TIERS[state.tier];
  const sessionToken = mintMockSessionToken({
    orderId: MOCK_ORDER.orderId,
    userId: MOCK_USER_ID,
    tier: tier.tier,
    durationSec: tier.durationSec,
    maxPointsCap: tier.maxPointsCap,
  });

  activeSession = {
    sessionToken,
    orderId: MOCK_ORDER.orderId,
    customerFirstName: MOCK_ORDER.customerFirstName,
    tier: tier.tier,
    durationSec: tier.durationSec,
    maxPointsCap: tier.maxPointsCap,
    initialMuted: state.muted,
  };

  log('host', 'SESSION_TOKEN_MINTED', {
    dashVersion: message.payload.version,
    tokenPreview: `${sessionToken.slice(0, 28)}…`,
  });
  bridge.send({ source: 'oinker-host', type: 'INIT_SESSION', payload: activeSession });
}

function handleCompleted(message: Extract<GameToHostMessage, { type: 'DASH_COMPLETED' }>): void {
  const summary = message.payload;

  if (!activeSession) {
    log('host', 'CLAIM_REJECTED', { reason: 'NO_ACTIVE_SESSION' });
    return;
  }
  if (!isPlausibleSummary(summary)) {
    log('host', 'CLAIM_REJECTED', { reason: 'MALFORMED_SUMMARY' });
    return;
  }
  if (summary.orderId !== activeSession.orderId || summary.sessionToken !== activeSession.sessionToken) {
    log('host', 'CLAIM_REJECTED', { reason: 'SESSION_MISMATCH', orderId: summary.orderId });
    return;
  }
  if (state.claims[summary.orderId]) {
    log('host', 'CLAIM_REJECTED', { reason: 'TICKET_ALREADY_CLAIMED', orderId: summary.orderId });
    return;
  }

  // Never trust the client: clamp to the session's cap.
  const points = Math.max(0, Math.min(Math.round(summary.pointsAwarded), activeSession.maxPointsCap));
  const previousBalance = state.balance;
  state.balance = previousBalance + points;
  state.claims[summary.orderId] = {
    pointsAwarded: points,
    verificationReceiptId: summary.verificationReceiptId,
    claimedAtIso: new Date().toISOString(),
  };
  saveState();

  log('host', 'POINTS_CREDITED', {
    previousBalance,
    pointsAwarded: points,
    newBalance: state.balance,
    clampedByCap: points < summary.pointsAwarded,
    ticket: 'LOCKED',
  });

  // The pill sits under the modal backdrop, so play the count-up once the modal closes.
  if (el.modal.hidden) animateBalanceTo(state.balance, points);
  else pendingBalance = { target: state.balance, delta: points };
}

function openDash(): void {
  if (state.claims[MOCK_ORDER.orderId]) {
    log('host', 'DASH_BLOCKED', { reason: 'TICKET_ALREADY_CLAIMED', orderId: MOCK_ORDER.orderId });
    return;
  }
  if (iframe) return;

  promoSkipped = false;

  const frame = document.createElement('iframe');
  frame.className = 'dash-modal__iframe';
  frame.title = 'Eskort Oinker Trolley Dash';
  frame.allow = 'autoplay; fullscreen';
  frame.referrerPolicy = 'origin';
  iframe = frame;

  bridge = createHostBridge(frame, {
    onSend: (message, targetOrigin) => log('out', message.type, { targetOrigin, message }),
    onReceive: (message, event) => log('in', message.type, { origin: event.origin, message }),
    onReject: logReject,
  });
  bridge.on('DASH_READY', handleReady);
  bridge.on('DASH_STARTED', (message) => {
    log('host', 'DASH_IN_PROGRESS', { orderId: message.payload.orderId, tier: activeSession?.tier });
  });
  bridge.on('DASH_COMPLETED', handleCompleted);
  bridge.on('DASH_CLOSED', (message) => closeDash(message.payload.reason));
  bridge.on('DASH_ERROR', (message) => log('host', 'DASH_ERROR_RECEIVED', message.payload));
  bridge.start();

  el.loading.hidden = false;
  el.modal.hidden = false;
  document.body.classList.add('modal-open');
  el.frame.append(frame);

  // Lazy-boot rule: the dash entry (index.html + its assets) is only requested from this point on.
  frame.src = DASH_URL;
  log('host', 'IFRAME_BOOT', { src: DASH_URL, tier: state.tier, frame: state.frame });

  handshakeTimer = window.setTimeout(() => {
    if (!activeSession) log('host', 'HANDSHAKE_TIMEOUT', { waitedMs: HANDSHAKE_TIMEOUT_MS });
  }, HANDSHAKE_TIMEOUT_MS);

  frame.addEventListener('load', () => frame.focus(), { once: true });
}

function closeDash(reason: string): void {
  if (!iframe) return;
  window.clearTimeout(handshakeTimer);

  bridge?.dispose();
  bridge = null;
  iframe.remove();
  iframe = null;
  activeSession = null;

  el.modal.hidden = true;
  el.loading.hidden = false;
  document.body.classList.remove('modal-open');
  log('host', 'IFRAME_UNLOADED', { reason });

  renderPromo();
  if (pendingBalance) {
    const { target, delta } = pendingBalance;
    pendingBalance = null;
    window.setTimeout(() => animateBalanceTo(target, delta), 250);
  }
}

// ---------------------------------------------------------------------------
// Dev Tools
// ---------------------------------------------------------------------------

function wireSegmented<T extends string>(
  container: HTMLElement,
  getValue: () => T,
  isValid: (value: string) => value is T,
  onChange: (value: T) => void,
): void {
  const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button[data-value]'));
  const sync = (): void => {
    const current = getValue();
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.value === current)));
  };
  container.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-value]') : null;
    const value = button?.dataset.value;
    if (value === undefined || !isValid(value)) return;
    onChange(value);
    sync();
  });
  sync();
}

function wireDevTools(): void {
  el.devToggle.addEventListener('click', () => {
    const open = el.devPanel.hidden;
    el.devPanel.hidden = !open;
    el.devToggle.setAttribute('aria-expanded', String(open));
  });

  wireSegmented(el.segMode, () => state.mode, isMode, (mode) => {
    state.mode = mode;
    saveState();
    applyMode();
    log('host', 'FULFILMENT_MODE', { mode });
  });

  wireSegmented(el.segTier, () => state.tier, (value): value is DashTier => isTier(value), (tier) => {
    state.tier = tier;
    saveState();
    renderPromo();
    log('host', 'TIER_SELECTED', { ...TIERS[tier], appliesTo: iframe ? 'next dash session' : 'next dash' });
  });

  wireSegmented(el.segFrame, () => state.frame, isFrame, (frame) => {
    state.frame = frame;
    saveState();
    applyFrame();
    log('host', 'FRAME_MODE', { frame });
  });

  el.devMute.checked = state.muted;
  el.devMute.addEventListener('change', () => {
    state.muted = el.devMute.checked;
    saveState();
    if (bridge && activeSession) {
      bridge.send({ source: 'oinker-host', type: 'SET_MUTE', payload: { muted: state.muted } });
    } else {
      log('host', 'MUTE_PREFERENCE', { muted: state.muted, note: 'sent as initialMuted on next INIT_SESSION' });
    }
  });

  el.devReset.addEventListener('click', () => {
    const hadClaim = Boolean(state.claims[MOCK_ORDER.orderId]);
    delete state.claims[MOCK_ORDER.orderId];
    const previousBalance = state.balance;
    state.balance = INITIAL_OINKER_BALANCE;
    promoSkipped = false;
    pendingBalance = null;
    saveState();
    renderPromo();
    animateBalanceTo(state.balance, state.balance - previousBalance);
    log('host', 'TICKET_RESET', { orderId: MOCK_ORDER.orderId, hadClaim, balance: state.balance });
  });

  el.devClear.addEventListener('click', () => {
    el.log.replaceChildren();
    logCount = 0;
    el.devCount.textContent = '0';
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

function wirePage(): void {
  el.startBtn.addEventListener('click', openDash);
  el.unskipBtn.addEventListener('click', openDash);
  el.skipBtn.addEventListener('click', () => {
    promoSkipped = true;
    renderPromo();
    log('host', 'PROMO_SKIPPED', { orderId: MOCK_ORDER.orderId, ticket: 'STILL_OPEN' });
  });
  el.modalClose.addEventListener('click', () => closeDash('HOST_DISMISSED'));
  el.backdrop.addEventListener('click', () => closeDash('HOST_BACKDROP'));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && iframe) closeDash('HOST_ESCAPE');
  });
}

// ---------------------------------------------------------------------------
// Footer newsletter (mock only: validates, confirms, logs; nothing is sent)
// ---------------------------------------------------------------------------

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function maskEmail(email: string): string {
  const at = email.indexOf('@');
  return at > 0 ? `${email.slice(0, 1)}***${email.slice(at)}` : '***';
}

function wireNewsletter(): void {
  const form = el.newsletterForm;
  const input = el.newsletterEmail;
  const status = el.newsletterStatus;

  const setStatus = (message: string, isError: boolean): void => {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
    input.setAttribute('aria-invalid', String(isError));
  };

  input.addEventListener('input', () => {
    if (input.getAttribute('aria-invalid') === 'true') setStatus('', false);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault(); // a real reload would wipe the in-memory demo state
    const email = input.value.trim();
    if (!EMAIL_PATTERN.test(email)) {
      setStatus('Please enter a valid email address.', true);
      input.focus();
      return;
    }
    setStatus('Lekker! You’re on the list for the latest specials.', false);
    form.reset();
    log('host', 'NEWSLETTER_SUBSCRIBED', { email: maskEmail(email), note: 'mock only, nothing sent' });
  });
}

async function boot(): Promise<void> {
  applyMode();
  applyFrame();
  renderBalance(state.balance);
  renderPromo();
  wirePage();
  wireNewsletter();
  wireDevTools();

  const fonts = await waitForBrandFonts();
  document.body.classList.add('fonts-ready');

  log('host', 'HOST_READY', {
    orderId: MOCK_ORDER.orderId,
    balance: state.balance,
    ticket: state.claims[MOCK_ORDER.orderId] ? 'CLAIMED' : 'OPEN',
    iframeSrc: 'not set until START TROLLEY DASH is clicked',
    fonts: fonts.ok ? 'all brand fonts loaded' : { missing: fonts.missing },
  });
}

void boot();
