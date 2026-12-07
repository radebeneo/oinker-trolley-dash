/**
 * Waits for the self-hosted Eskort brand fonts before revealing UI, preventing FOUT.
 * Shared by host-preview.ts and main.ts.
 */

const BRAND_FONT_PROBES: ReadonlyArray<{ family: string; descriptor: string }> = [
  { family: 'Gobold-Bold', descriptor: '400 16px "Gobold-Bold"' },
  { family: 'EskortSpazaClean', descriptor: '400 16px "EskortSpazaClean"' },
  { family: 'Montserrat 400', descriptor: '400 16px "Montserrat"' },
  { family: 'Montserrat 500', descriptor: '500 16px "Montserrat"' },
  { family: 'Montserrat 700', descriptor: '700 16px "Montserrat"' },
];

export interface FontReadyResult {
  /** True when every brand face loaded before the timeout. */
  ok: boolean;
  /** Font faces that did not load (missing file, 404 or timeout). */
  missing: string[];
}

export async function waitForBrandFonts(timeoutMs = 3000): Promise<FontReadyResult> {
  const fonts = document.fonts;

  const loadAll = Promise.allSettled(BRAND_FONT_PROBES.map((probe) => fonts.load(probe.descriptor)))
    .then(() => fonts.ready)
    .then(() => true);

  const timedOut = new Promise<boolean>((resolve) => {
    window.setTimeout(() => resolve(false), timeoutMs);
  });

  const finished = await Promise.race([loadAll, timedOut]);
  const missing = BRAND_FONT_PROBES.filter((probe) => !fonts.check(probe.descriptor)).map(
    (probe) => probe.family,
  );

  return { ok: finished && missing.length === 0, missing };
}
