import { test } from "@playwright/test"
import type { Backend } from "../../support/backend"

/**
 * The command center dispatches the nearest AVAILABLE unit. Journeys put
 * their own responder exactly on the order's location (distance 0), so they
 * win unless another unit is also there. If one is, the result would depend
 * on whoever else is on duty, so skip rather than report a false failure.
 */
export async function requireExclusiveMatch(
  backend: Backend,
  at: { lat: number; lng: number },
  ours: string[]
) {
  const rivals = (await backend.otherAvailableUnits(ours)).filter(
    (r) =>
      r.lat !== null &&
      r.lng !== null &&
      Math.abs(r.lat - at.lat) < 0.002 &&
      Math.abs(r.lng - at.lng) < 0.002
  )
  test.skip(
    rivals.length > 0,
    `Another unit is on duty at the test location (${rivals.map((r) => r.responderId).join(", ")}) and could be dispatched instead.`
  )
}
