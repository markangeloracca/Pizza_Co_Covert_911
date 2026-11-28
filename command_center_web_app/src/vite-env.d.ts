/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "true" shows the Simulate Incoming Covert Distress Order button. Off by default. */
  readonly VITE_ENABLE_SIMULATE_ORDER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
