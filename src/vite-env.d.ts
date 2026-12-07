/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Extra comma-separated host origins allowed to talk to the dash iframe (e.g. https://oinker.co.za). */
  readonly VITE_ALLOWED_HOST_ORIGIN?: string;
  /** Origin serving the dash iframe (e.g. https://dash.oinker.co.za). Defaults to the host's own origin in dev. */
  readonly VITE_DASH_ORIGIN?: string;
  /** Path/URL of the dash iframe entry. Defaults to /index.html. */
  readonly VITE_DASH_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
