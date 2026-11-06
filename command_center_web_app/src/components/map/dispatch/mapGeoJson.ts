import type {
  Feature,
  FeatureCollection,
  LineString,
  Point,
  Polygon,
  Position,
} from "geojson"
import {
  formatRouteDistance,
  formatRouteEta,
  type DrivingRoute,
} from "@/services/routing"
import type { Incident, ResponderUnit } from "@/types"
import type { BoundaryCollection } from "./types"

export function toResponderFeatures(
  responders: ResponderUnit[]
): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: responders
      .filter((r) => r.lat !== null && r.lng !== null)
      .map((r) => ({
        type: "Feature",
        id: r.responderId,
        geometry: {
          type: "Point",
          coordinates: [r.lng as number, r.lat as number],
        },
        properties: {
          responderId: r.responderId,
          callsign: r.callsign,
          state: r.state,
          assignedIncidentId: r.assignedIncidentId ?? "",
        },
      })),
  }
}

export function toDispatchRouteFeatures(
  incidents: Incident[],
  responders: ResponderUnit[],
  routesByIncidentId: Record<string, DrivingRoute>,
  highlightedIncidentId: string | null,
  focusedIncidentId: string | null
): FeatureCollection<LineString> {
  const responderById = new Map(responders.map((r) => [r.responderId, r]))
  const features: Feature<LineString>[] = []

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
    if (!unit || unit.lat === null || unit.lng === null) continue

    const osrmRoute = routesByIncidentId[inc.incidentId]
    const coordinates: [number, number][] =
      osrmRoute && osrmRoute.coordinates.length >= 2
        ? osrmRoute.coordinates
        : [
            [unit.lng, unit.lat],
            [inc.coordinates.lng, inc.coordinates.lat],
          ]
    const straight = osrmRoute ? osrmRoute.straight : true
    const isHighlighted =
      inc.incidentId === highlightedIncidentId ||
      inc.incidentId === focusedIncidentId

    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates,
      },
      properties: {
        incidentId: inc.incidentId,
        responderId: unit.responderId,
        callsign: unit.callsign,
        incidentState: inc.state,
        priority: inc.priorityLevel,
        straight,
        highlighted: isHighlighted,
        distanceLabel: osrmRoute
          ? formatRouteDistance(osrmRoute.distanceMeters)
          : "",
        etaLabel: osrmRoute ? formatRouteEta(osrmRoute.durationSeconds) : "",
      },
    })
  }

  return { type: "FeatureCollection", features }
}

export function toResponderTrailFeatures(
  incidents: Incident[],
  responderTrailsByIncidentId: Record<string, [number, number][]>
): FeatureCollection<LineString> {
  const features: Feature<LineString>[] = []
  for (const inc of incidents) {
    if (inc.state === "RESOLVED" || !inc.assignedResponderId) continue
    const trail = responderTrailsByIncidentId[inc.incidentId]
    if (!trail || trail.length < 2) continue
    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: trail,
      },
      properties: {
        incidentId: inc.incidentId,
        responderId: inc.assignedResponderId,
      },
    })
  }
  return { type: "FeatureCollection", features }
}

export function toCallerTrailFeatures(
  incidents: Incident[]
): FeatureCollection<LineString | Point> {
  const features: Feature<LineString | Point>[] = []

  for (const inc of incidents) {
    if (
      inc.state === "RESOLVED" ||
      !inc.locationHistory ||
      inc.locationHistory.length < 2
    ) {
      continue
    }
    const validPoints = inc.locationHistory.filter(
      (pt) =>
        pt.lat !== null &&
        pt.lng !== null &&
        Number.isFinite(pt.lat) &&
        Number.isFinite(pt.lng)
    )
    if (validPoints.length < 2) continue

    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: validPoints.map((pt) => [pt.lng, pt.lat]),
      },
      properties: {
        incidentId: inc.incidentId,
        priority: inc.priorityLevel,
      },
    })

    for (const pt of validPoints) {
      features.push({
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [pt.lng, pt.lat],
        },
        properties: {
          incidentId: inc.incidentId,
          capturedAt: pt.capturedAt ?? "",
        },
      })
    }
  }

  return { type: "FeatureCollection", features }
}

/** World polygon with Calgary's outer rings cut out: dims everything outside Calgary. */
export function outsideMask(boundary: BoundaryCollection): Feature<Polygon> {
  const holes: Position[][] = []
  for (const f of boundary.features) {
    const polys =
      f.geometry.type === "MultiPolygon"
        ? f.geometry.coordinates
        : [f.geometry.coordinates]
    for (const poly of polys) if (poly[0]) holes.push(poly[0])
  }
  const world: Position[] = [
    [-180, -85],
    [180, -85],
    [180, 85],
    [-180, 85],
    [-180, -85],
  ]
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [world, ...holes] },
  }
}

export function fitPadding(panelOpen: boolean): {
  top: number
  bottom: number
  left: number
  right: number
} {
  const wide = typeof window !== "undefined" && window.innerWidth >= 768
  if (wide) {
    return { top: 96, bottom: 72, left: panelOpen ? 460 : 80, right: 80 }
  }
  return { top: panelOpen ? 310 : 88, bottom: 48, left: 40, right: 40 }
}
