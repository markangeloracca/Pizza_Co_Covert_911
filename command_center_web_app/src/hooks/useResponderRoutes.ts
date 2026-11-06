import { useEffect, useRef, useState } from "react"
import { haversineDistanceKm } from "@/services/api"
import { fetchDrivingRoute, type DrivingRoute } from "@/services/routing"
import type { Incident, ResponderUnit } from "@/types"

/** Re-query OSRM only when responder or incident moves by >= ~120 meters (~0.0012 deg). */
const REROUTE_THRESHOLD_DEGREES = 0.0012
/** Record a responder trail breadcrumb when the responder moves >= 10 meters. */
const MIN_RESPONDER_TRAIL_MOVE_KM = 0.01
const MAX_RESPONDER_TRAIL_POINTS = 60

interface CachedRouteEntry {
  responderId: string
  fromLat: number
  fromLng: number
  toLat: number
  toLng: number
  route: DrivingRoute
}

export interface ResponderNavigationTelemetry {
  routesByIncidentId: Record<string, DrivingRoute>
  responderTrailsByIncidentId: Record<string, [number, number][]>
}

/**
 * Computes and caches live OSRM road navigation paths (responder -> incident) and
 * responder traversed breadcrumb trails for all active dispatched incidents.
 */
export function useResponderRoutes(
  incidents: Incident[],
  responders: ResponderUnit[]
): ResponderNavigationTelemetry {
  const [routesByIncidentId, setRoutesByIncidentId] = useState<
    Record<string, DrivingRoute>
  >({})
  const [responderTrailsByIncidentId, setResponderTrailsByIncidentId] =
    useState<Record<string, [number, number][]>>({})

  const cacheRef = useRef<Map<string, CachedRouteEntry>>(new Map())

  // Track responder movement breadcrumbs per active assigned incident
  useEffect(() => {
    const responderById = new Map(responders.map((r) => [r.responderId, r]))

    setResponderTrailsByIncidentId((prev) => {
      let mutated = false
      const next: Record<string, [number, number][]> = { ...prev }
      const activeIds = new Set<string>()

      for (const inc of incidents) {
        if (inc.state === "RESOLVED" || !inc.assignedResponderId) continue
        const unit = responderById.get(inc.assignedResponderId)
        if (!unit || unit.lat === null || unit.lng === null) continue

        activeIds.add(inc.incidentId)
        const existingTrail = next[inc.incidentId] ?? []
        const candidate: [number, number] = [unit.lng, unit.lat]

        if (existingTrail.length === 0) {
          next[inc.incidentId] = [candidate]
          mutated = true
        } else {
          const [lastLng, lastLat] = existingTrail[existingTrail.length - 1]
          const movedKm = haversineDistanceKm(
            lastLat,
            lastLng,
            unit.lat,
            unit.lng
          )
          if (movedKm >= MIN_RESPONDER_TRAIL_MOVE_KM) {
            const appended = [...existingTrail, candidate].slice(
              -MAX_RESPONDER_TRAIL_POINTS
            )
            next[inc.incidentId] = appended
            mutated = true
          }
        }
      }

      for (const id of Object.keys(next)) {
        if (!activeIds.has(id)) {
          delete next[id]
          mutated = true
        }
      }

      return mutated ? next : prev
    })
  }, [incidents, responders])

  // Fetch / update OSRM driving routes for active assigned incidents
  useEffect(() => {
    const responderById = new Map(responders.map((r) => [r.responderId, r]))
    const activeIncidentIds = new Set<string>()
    const controllers: AbortController[] = []

    for (const inc of incidents) {
      if (
        inc.state === "RESOLVED" ||
        !inc.assignedResponderId ||
        !inc.coordinates ||
        inc.coordinates.lat === null ||
        inc.coordinates.lng === null
      ) {
        continue
      }
      const unit = responderById.get(inc.assignedResponderId)
      if (!unit || unit.lat === null || unit.lng === null) {
        continue
      }

      activeIncidentIds.add(inc.incidentId)
      const cached = cacheRef.current.get(inc.incidentId)

      const needsFetch =
        !cached ||
        cached.responderId !== unit.responderId ||
        Math.abs(cached.fromLat - unit.lat) > REROUTE_THRESHOLD_DEGREES ||
        Math.abs(cached.fromLng - unit.lng) > REROUTE_THRESHOLD_DEGREES ||
        Math.abs(cached.toLat - inc.coordinates.lat) >
          REROUTE_THRESHOLD_DEGREES ||
        Math.abs(cached.toLng - inc.coordinates.lng) > REROUTE_THRESHOLD_DEGREES

      if (!needsFetch) {
        continue
      }

      const controller = new AbortController()
      controllers.push(controller)
      const fromLat = unit.lat
      const fromLng = unit.lng
      const toLat = inc.coordinates.lat
      const toLng = inc.coordinates.lng
      const responderId = unit.responderId
      const incidentId = inc.incidentId

      void fetchDrivingRoute(
        fromLat,
        fromLng,
        toLat,
        toLng,
        controller.signal
      ).then((route) => {
        if (controller.signal.aborted) return
        cacheRef.current.set(incidentId, {
          responderId,
          fromLat,
          fromLng,
          toLat,
          toLng,
          route,
        })
        setRoutesByIncidentId((prev) => ({
          ...prev,
          [incidentId]: route,
        }))
      })
    }

    // Prune routes for resolved or unassigned incidents
    for (const cachedId of Array.from(cacheRef.current.keys())) {
      if (!activeIncidentIds.has(cachedId)) {
        cacheRef.current.delete(cachedId)
      }
    }
    setRoutesByIncidentId((prev) => {
      let removed = false
      const next = { ...prev }
      for (const id of Object.keys(next)) {
        if (!activeIncidentIds.has(id)) {
          delete next[id]
          removed = true
        }
      }
      return removed ? next : prev
    })

    return () => {
      controllers.forEach((c) => c.abort())
    }
  }, [incidents, responders])

  return { routesByIncidentId, responderTrailsByIncidentId }
}
