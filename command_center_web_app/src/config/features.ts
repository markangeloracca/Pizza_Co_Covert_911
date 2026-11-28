/**
 * Feature toggles, read from Vite env vars at build time (set them in `.env`).
 *
 * A toggle is on only when its variable is exactly "true"; anything else,
 * including leaving it unset, keeps it off.
 */

function flag(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === "true"
}

export const features = {
  /**
   * The "Simulate Incoming Covert Distress Order" button in the left rail.
   * It creates a real test incident (and may put a demo unit on duty), so it
   * is off by default and meant for local testing and demos only.
   */
  simulateCovertOrder: flag(import.meta.env.VITE_ENABLE_SIMULATE_ORDER),
} as const
