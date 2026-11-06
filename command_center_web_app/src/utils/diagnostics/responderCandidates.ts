import { haversineDistanceKm } from "@/services/api"
import type { Incident, ResponderUnit } from "@/types"
import type {
  DiagnosticContext,
  RankedResponderCandidate,
  StandbyResponderSpec,
} from "./types"

export function buildDiagnosticContext(
  incident: Incident,
  responders: ResponderUnit[]
): DiagnosticContext {
  const responderById = new Map(responders.map((r) => [r.responderId, r]))

  const availableUnits: RankedResponderCandidate[] = responders
    .filter((r) => r.state === "AVAILABLE")
    .map((r) => ({
      unit: r,
      distanceKm:
        incident.coordinates && r.lat != null && r.lng != null
          ? haversineDistanceKm(
              incident.coordinates.lat,
              incident.coordinates.lng,
              r.lat,
              r.lng
            )
          : 999,
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm)

  const nonDeclinedAvailable = availableUnits.filter(
    ({ unit }) => !incident.declinedResponderIds.includes(unit.responderId)
  )

  return {
    incident,
    responders,
    responderById,
    availableUnits,
    nonDeclinedAvailable,
  }
}

export function pickBestAvailableResponder(
  ctx: DiagnosticContext
): ResponderUnit | undefined {
  return ctx.nonDeclinedAvailable[0]?.unit ?? ctx.availableUnits[0]?.unit
}

export function buildStandbyResponderNearIncident(
  incident: Incident
): StandbyResponderSpec {
  return {
    responderId: "responder1",
    callsign: "UNIT-101",
    lat: (incident.coordinates?.lat ?? 51.0447) + 0.0045,
    lng: (incident.coordinates?.lng ?? -114.0719) - 0.0045,
  }
}
