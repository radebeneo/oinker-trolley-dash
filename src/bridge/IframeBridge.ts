/**
 * Origin-validated, strongly typed window.postMessage wrapper.
 *
 * Used on both sides of the Host <-> Iframe boundary:
 *  - Host (host-preview.ts):  createHostBridge(iframe)  -> receives GameToHostMessage, sends HostToGameMessage
 *  - Dash (main.ts):          createDashBridge()        -> receives HostToGameMessage, sends GameToHostMessage
 *
 * Every inbound message is rejected unless:
 *  1. event.origin is in the allow-list (window.location.origin + VITE_ALLOWED_HOST_ORIGIN / VITE_DASH_ORIGIN),
 *  2. event.source is the expected peer window (when known),
 *  3. event.data passes the runtime shape guard for the expected envelope.
 */

import {
  isGameToHostMessage,
  isHostToGameMessage,
  type GameToHostMessage,
  type HostToGameMessage,
} from './messages';

type Envelope = { type: string; payload: unknown };

export type RejectReason = 'ORIGIN' | 'SOURCE' | 'SHAPE';

export type MessageHandler<M> = (message: M, event: MessageEvent) => void;

export interface BridgeOptions<In extends Envelope, Out extends Envelope> {
  /** Resolves the peer window lazily (iframe.contentWindow may be null until the iframe boots). */
  getTarget: () => Window | null;
  /** Origin used when posting outbound messages. Never '*'. */
  targetOrigin: string;
  /** Origins accepted for inbound messages. */
  allowedOrigins: ReadonlyArray<string>;
  /** Runtime guard validating inbound envelopes. */
  guard: (data: unknown) => data is In;
  /** Once a valid message arrives, adopt its origin as the outbound targetOrigin (dash side). */
  adoptSenderOrigin?: boolean;
  /** Telemetry hooks. */
  onSend?: (message: Out, targetOrigin: string) => void;
  onReceive?: (message: In, event: MessageEvent) => void;
  onReject?: (reason: RejectReason, event: MessageEvent) => void;
}

function splitOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((part) => part.trim().replace(/\/+$/, ''))
    .filter((part) => part.length > 0);
}

/** window.location.origin plus any configured origins, de-duplicated. */
export function resolveAllowedOrigins(...extra: Array<string | undefined>): string[] {
  const set = new Set<string>([window.location.origin]);
  for (const raw of extra) {
    for (const origin of splitOrigins(raw)) set.add(origin);
  }
  return [...set];
}

export class IframeBridge<In extends Envelope, Out extends Envelope> {
  private readonly typedHandlers = new Map<string, Set<MessageHandler<In>>>();
  private readonly anyHandlers = new Set<MessageHandler<In>>();
  private readonly allowed: ReadonlySet<string>;
  private targetOrigin: string;
  private listening = false;

  private readonly onWindowMessage = (event: MessageEvent): void => {
    this.handle(event);
  };

  constructor(private readonly options: BridgeOptions<In, Out>) {
    this.allowed = new Set(options.allowedOrigins);
    this.targetOrigin = options.targetOrigin;
  }

  /** Begin listening for inbound messages. Idempotent. */
  start(): this {
    if (!this.listening) {
      window.addEventListener('message', this.onWindowMessage);
      this.listening = true;
    }
    return this;
  }

  /** Stop listening and drop all handlers. */
  dispose(): void {
    if (this.listening) {
      window.removeEventListener('message', this.onWindowMessage);
      this.listening = false;
    }
    this.typedHandlers.clear();
    this.anyHandlers.clear();
  }

  get currentTargetOrigin(): string {
    return this.targetOrigin;
  }

  /** Subscribe to one message type. Returns an unsubscribe function. */
  on<T extends In['type']>(type: T, handler: MessageHandler<Extract<In, { type: T }>>): () => void {
    let set = this.typedHandlers.get(type);
    if (!set) {
      set = new Set();
      this.typedHandlers.set(type, set);
    }
    const erased = handler as unknown as MessageHandler<In>;
    set.add(erased);
    return () => {
      set?.delete(erased);
    };
  }

  /** Subscribe to every validated inbound message. */
  onAny(handler: MessageHandler<In>): () => void {
    this.anyHandlers.add(handler);
    return () => {
      this.anyHandlers.delete(handler);
    };
  }

  /** Post a typed message to the peer. Returns false if the peer window is not available yet. */
  send(message: Out): boolean {
    const target = this.options.getTarget();
    if (!target) return false;
    target.postMessage(message, this.targetOrigin);
    this.options.onSend?.(message, this.targetOrigin);
    return true;
  }

  private handle(event: MessageEvent): void {
    if (!this.allowed.has(event.origin)) {
      this.options.onReject?.('ORIGIN', event);
      return;
    }

    const expectedSource = this.options.getTarget();
    if (expectedSource && event.source !== expectedSource) {
      this.options.onReject?.('SOURCE', event);
      return;
    }

    const data: unknown = event.data;
    if (!this.options.guard(data)) {
      this.options.onReject?.('SHAPE', event);
      return;
    }

    if (this.options.adoptSenderOrigin) {
      this.targetOrigin = event.origin;
    }

    this.options.onReceive?.(data, event);
    this.typedHandlers.get(data.type)?.forEach((handler) => handler(data, event));
    this.anyHandlers.forEach((handler) => handler(data, event));
  }
}

// ---------------------------------------------------------------------------
// Factories
// ---------------------------------------------------------------------------

export type HostBridge = IframeBridge<GameToHostMessage, HostToGameMessage>;
export type DashBridge = IframeBridge<HostToGameMessage, GameToHostMessage>;

type Hooks<In extends Envelope, Out extends Envelope> = Pick<
  BridgeOptions<In, Out>,
  'onSend' | 'onReceive' | 'onReject'
>;

/** Host side (oinker.co.za): talks to the dash iframe's contentWindow. */
export function createHostBridge(
  iframe: HTMLIFrameElement,
  hooks: Hooks<GameToHostMessage, HostToGameMessage> = {},
): HostBridge {
  const dashOrigin = splitOrigins(import.meta.env.VITE_DASH_ORIGIN)[0] ?? window.location.origin;
  return new IframeBridge<GameToHostMessage, HostToGameMessage>({
    getTarget: () => iframe.contentWindow,
    targetOrigin: dashOrigin,
    allowedOrigins: resolveAllowedOrigins(import.meta.env.VITE_DASH_ORIGIN),
    guard: isGameToHostMessage,
    ...hooks,
  });
}

/** Dash side (iframe): talks to window.parent. */
export function createDashBridge(hooks: Hooks<HostToGameMessage, GameToHostMessage> = {}): DashBridge {
  const allowedOrigins = resolveAllowedOrigins(import.meta.env.VITE_ALLOWED_HOST_ORIGIN);

  // Best initial guess for the host origin: the referrer, if it is allow-listed.
  let initialTarget = window.location.origin;
  try {
    if (document.referrer) {
      const referrerOrigin = new URL(document.referrer).origin;
      if (allowedOrigins.includes(referrerOrigin)) initialTarget = referrerOrigin;
    }
  } catch {
    // Malformed referrer: keep same-origin default.
  }

  return new IframeBridge<HostToGameMessage, GameToHostMessage>({
    getTarget: () => (window.parent !== window ? window.parent : null),
    targetOrigin: initialTarget,
    allowedOrigins,
    guard: isHostToGameMessage,
    adoptSenderOrigin: true,
    ...hooks,
  });
}
