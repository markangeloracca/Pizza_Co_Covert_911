import type { ResponderState, ResponderUnit } from "@/types"
import { RESPONDER_STATE_ORDER } from "./types"

export function sortRespondersByState(
  responders: ResponderUnit[]
): ResponderUnit[] {
  return [...responders].sort((a, b) => {
    const orderDiff =
      RESPONDER_STATE_ORDER[a.state] - RESPONDER_STATE_ORDER[b.state]
    if (orderDiff !== 0) return orderDiff
    return a.responderId.localeCompare(b.responderId)
  })
}

export function computeResponderStateCounts(
  responders: ResponderUnit[]
): Record<ResponderState, number> {
  return responders.reduce(
    (acc, r) => {
      acc[r.state] = (acc[r.state] ?? 0) + 1
      return acc
    },
    { AVAILABLE: 0, RESERVED: 0, BUSY: 0, UNAVAILABLE: 0, OFF_DUTY: 0 } as Record<
      ResponderState,
      number
    >
  )
}
