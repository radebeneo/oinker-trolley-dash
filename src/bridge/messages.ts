/**
 * Shared Host <-> Iframe postMessage contract.
 * Mirrors docs/project-doc.md section 4 exactly.
 */

export const HOST_SOURCE = 'oinker-host' as const;
export const DASH_SOURCE = 'oinker-dash' as const;

export type MessageSource = typeof HOST_SOURCE | typeof DASH_SOURCE;

export type DashTier = 'BRONZE' | 'SILVER' | 'GOLDEN';

// ---------------------------------------------------------------------------
// Host -> Iframe
// ---------------------------------------------------------------------------

export interface DashSessionConfig {
  sessionToken: string; // Signed mock JWT tied to orderId
  orderId: string; // e.g. "ESK-90421"
  customerFirstName: string; // e.g. "Thabo"
  tier: DashTier;
  durationSec: number; // 30 | 45 | 60
  maxPointsCap: number; // 100 | 250 | 500
  initialMuted?: boolean;
}

export type HostToGameMessage =
  | { source: 'oinker-host'; type: 'INIT_SESSION'; payload: DashSessionConfig }
  | { source: 'oinker-host'; type: 'SET_MUTE'; payload: { muted: boolean } };

// ---------------------------------------------------------------------------
// Iframe -> Host
// ---------------------------------------------------------------------------

export interface DashResultSummary {
  orderId: string;
  sessionToken: string;
  pointsAwarded: number; // Validated & clamped <= maxPointsCap
  durationPlayedSec: number;
  itemsCollected: {
    coins: number;
    viennas: number;
    bacon: number;
    sausages: number;
  };
  obstaclesHit: number;
  verificationReceiptId: string;
}

export type DashCloseReason = 'SKIPPED' | 'FINISHED_EXIT';

export type GameToHostMessage =
  | { source: 'oinker-dash'; type: 'DASH_READY'; payload: { version: string } }
  | { source: 'oinker-dash'; type: 'DASH_STARTED'; payload: { orderId: string; startedAtIso: string } }
  | { source: 'oinker-dash'; type: 'DASH_COMPLETED'; payload: DashResultSummary }
  | { source: 'oinker-dash'; type: 'DASH_CLOSED'; payload: { reason: DashCloseReason } }
  | { source: 'oinker-dash'; type: 'DASH_ERROR'; payload: { code: string; message: string } };

export type HostMessageType = HostToGameMessage['type'];
export type GameMessageType = GameToHostMessage['type'];

/** Extract the payload type for a given message type. */
export type PayloadOf<M extends { type: string; payload: unknown }, T extends M['type']> = Extract<
  M,
  { type: T }
>['payload'];

// ---------------------------------------------------------------------------
// Runtime guards (never trust inbound data)
// ---------------------------------------------------------------------------

const HOST_TYPES: ReadonlyArray<string> = ['INIT_SESSION', 'SET_MUTE'] satisfies HostMessageType[];
const GAME_TYPES: ReadonlyArray<string> = [
  'DASH_READY',
  'DASH_STARTED',
  'DASH_COMPLETED',
  'DASH_CLOSED',
  'DASH_ERROR',
] satisfies GameMessageType[];

const TIERS: ReadonlyArray<string> = ['BRONZE', 'SILVER', 'GOLDEN'] satisfies DashTier[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isDashSessionConfig(value: unknown): value is DashSessionConfig {
  if (!isRecord(value)) return false;
  return (
    typeof value.sessionToken === 'string' &&
    typeof value.orderId === 'string' &&
    typeof value.customerFirstName === 'string' &&
    typeof value.tier === 'string' &&
    TIERS.includes(value.tier) &&
    typeof value.durationSec === 'number' &&
    Number.isFinite(value.durationSec) &&
    value.durationSec > 0 &&
    typeof value.maxPointsCap === 'number' &&
    Number.isFinite(value.maxPointsCap) &&
    value.maxPointsCap >= 0 &&
    (value.initialMuted === undefined || typeof value.initialMuted === 'boolean')
  );
}

export function isHostToGameMessage(data: unknown): data is HostToGameMessage {
  if (!isRecord(data)) return false;
  if (data.source !== HOST_SOURCE || typeof data.type !== 'string' || !HOST_TYPES.includes(data.type)) {
    return false;
  }
  if (data.type === 'INIT_SESSION') return isDashSessionConfig(data.payload);
  if (data.type === 'SET_MUTE') return isRecord(data.payload) && typeof data.payload.muted === 'boolean';
  return false;
}

export function isGameToHostMessage(data: unknown): data is GameToHostMessage {
  if (!isRecord(data)) return false;
  return (
    data.source === DASH_SOURCE &&
    typeof data.type === 'string' &&
    GAME_TYPES.includes(data.type) &&
    isRecord(data.payload)
  );
}
