import type { FeatureCollection, MultiPolygon, Polygon } from "geojson"
import type { DrivingRoute } from "@/services/routing"
import type { Incident, ResponderUnit } from "@/types"

export type MapTheme = "light" | "dark"

export interface MapThemeColors {
  style: string
  boundary: string
  casing: string
  mask: string
  maskOpacity: number
  routeLine: string
  responderStroke: string
}

export type BoundaryCollection = FeatureCollection<MultiPolygon | Polygon>

export interface DispatchMapProps {
  incidents: Incident[]
  responders: ResponderUnit[]
  routesByIncidentId: Record<string, DrivingRoute>
  responderTrailsByIncidentId: Record<string, [number, number][]>
  highlightedIncidentId: string | null
  focusedIncidentId: string | null
  focusedResponderId: string | null
  theme: MapTheme
  onSelectIncident: (incidentId: string) => void
  onHighlightIncident?: (incidentId: string | null) => void
  panelOpen: boolean
}
