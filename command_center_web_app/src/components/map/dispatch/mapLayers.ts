import type { GeoJSONSource, Map as MapLibre } from "maplibre-gl"
import type { DrivingRoute } from "@/services/routing"
import type { Incident, ResponderUnit } from "@/types"
import {
  BOUNDARY_CASING_LAYER,
  BOUNDARY_LINE_LAYER,
  BOUNDARY_SOURCE,
  CALLER_TRAILS_LINE_LAYER,
  CALLER_TRAILS_POINTS_LAYER,
  CALLER_TRAILS_SOURCE,
  MAP_THEME,
  MASK_LAYER,
  MASK_SOURCE,
  RESPONDERS_LAYER,
  RESPONDERS_SOURCE,
  RESPONDER_TRAILS_LAYER,
  RESPONDER_TRAILS_SOURCE,
  ROUTES_CASING_LAYER,
  ROUTES_LAYER,
  ROUTES_SOURCE,
  ROUTES_STRAIGHT_LAYER,
} from "./mapConstants"
import {
  outsideMask,
  toCallerTrailFeatures,
  toDispatchRouteFeatures,
  toResponderFeatures,
  toResponderTrailFeatures,
} from "./mapGeoJson"
import type { BoundaryCollection, MapTheme } from "./types"

export interface MapOverlayContext {
  theme: MapTheme
  boundary: BoundaryCollection | null
  incidents: Incident[]
  responders: ResponderUnit[]
  routesByIncidentId: Record<string, DrivingRoute>
  responderTrailsByIncidentId: Record<string, [number, number][]>
  highlightedIncidentId: string | null
  focusedIncidentId: string | null
}

export function applyMapOverlays(
  map: MapLibre,
  ctx: MapOverlayContext
): void {
  const t = MAP_THEME[ctx.theme]
  const { boundary } = ctx

  if (boundary) {
    if (!map.getSource(MASK_SOURCE)) {
      map.addSource(MASK_SOURCE, {
        type: "geojson",
        data: outsideMask(boundary),
      })
    }
    if (!map.getSource(BOUNDARY_SOURCE)) {
      map.addSource(BOUNDARY_SOURCE, { type: "geojson", data: boundary })
    }
    if (!map.getLayer(MASK_LAYER)) {
      const firstLabel = map
        .getStyle()
        .layers.find((l) => l.type === "symbol")?.id
      map.addLayer(
        {
          id: MASK_LAYER,
          type: "fill",
          source: MASK_SOURCE,
          paint: { "fill-color": t.mask, "fill-opacity": t.maskOpacity },
        },
        firstLabel
      )
    }
    if (!map.getLayer(BOUNDARY_CASING_LAYER)) {
      map.addLayer({
        id: BOUNDARY_CASING_LAYER,
        type: "line",
        source: BOUNDARY_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": t.casing,
          "line-opacity": 0.9,
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 5, 14, 7.5],
        },
      })
    }
    if (!map.getLayer(BOUNDARY_LINE_LAYER)) {
      map.addLayer({
        id: BOUNDARY_LINE_LAYER,
        type: "line",
        source: BOUNDARY_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": t.boundary,
          "line-width": ["interpolate", ["linear"], ["zoom"], 9, 2.25, 14, 3.5],
        },
      })
    }
  }

  if (!map.getSource(CALLER_TRAILS_SOURCE)) {
    map.addSource(CALLER_TRAILS_SOURCE, {
      type: "geojson",
      data: toCallerTrailFeatures(ctx.incidents),
    })
  }
  if (!map.getLayer(CALLER_TRAILS_LINE_LAYER)) {
    map.addLayer({
      id: CALLER_TRAILS_LINE_LAYER,
      type: "line",
      source: CALLER_TRAILS_SOURCE,
      filter: ["==", ["geometry-type"], "LineString"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#fbbf24",
        "line-width": 2.5,
        "line-dasharray": [1.5, 2],
        "line-opacity": 0.9,
      },
    })
  }
  if (!map.getLayer(CALLER_TRAILS_POINTS_LAYER)) {
    map.addLayer({
      id: CALLER_TRAILS_POINTS_LAYER,
      type: "circle",
      source: CALLER_TRAILS_SOURCE,
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        "circle-color": "#fbbf24",
        "circle-radius": 3.5,
        "circle-stroke-color": t.responderStroke,
        "circle-stroke-width": 1.25,
      },
    })
  }

  if (!map.getSource(RESPONDER_TRAILS_SOURCE)) {
    map.addSource(RESPONDER_TRAILS_SOURCE, {
      type: "geojson",
      data: toResponderTrailFeatures(
        ctx.incidents,
        ctx.responderTrailsByIncidentId
      ),
    })
  }
  if (!map.getLayer(RESPONDER_TRAILS_LAYER)) {
    map.addLayer({
      id: RESPONDER_TRAILS_LAYER,
      type: "line",
      source: RESPONDER_TRAILS_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#10b981",
        "line-width": 3,
        "line-dasharray": [1, 2],
        "line-opacity": 0.9,
      },
    })
  }

  if (!map.getSource(ROUTES_SOURCE)) {
    map.addSource(ROUTES_SOURCE, {
      type: "geojson",
      data: toDispatchRouteFeatures(
        ctx.incidents,
        ctx.responders,
        ctx.routesByIncidentId,
        ctx.highlightedIncidentId,
        ctx.focusedIncidentId
      ),
    })
  }
  if (!map.getLayer(ROUTES_CASING_LAYER)) {
    map.addLayer({
      id: ROUTES_CASING_LAYER,
      type: "line",
      source: ROUTES_SOURCE,
      filter: ["!", ["get", "straight"]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#0c4a6e",
        "line-width": [
          "case",
          ["boolean", ["get", "highlighted"], false],
          9,
          7,
        ],
        "line-opacity": 0.9,
      },
    })
  }
  if (!map.getLayer(ROUTES_LAYER)) {
    map.addLayer({
      id: ROUTES_LAYER,
      type: "line",
      source: ROUTES_SOURCE,
      filter: ["!", ["get", "straight"]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "case",
          ["boolean", ["get", "highlighted"], false],
          "#38bdf8",
          ["==", ["get", "priority"], "PRIORITY_1_CRITICAL_IMMEDIATE"],
          t.routeLine,
          "#38bdf8",
        ],
        "line-width": [
          "case",
          ["boolean", ["get", "highlighted"], false],
          5,
          4,
        ],
        "line-opacity": 0.95,
      },
    })
  }
  if (!map.getLayer(ROUTES_STRAIGHT_LAYER)) {
    map.addLayer({
      id: ROUTES_STRAIGHT_LAYER,
      type: "line",
      source: ROUTES_SOURCE,
      filter: ["==", ["get", "straight"], true],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#38bdf8",
        "line-width": 3,
        "line-dasharray": [2, 2],
        "line-opacity": 0.85,
      },
    })
  }

  if (!map.getSource(RESPONDERS_SOURCE)) {
    map.addSource(RESPONDERS_SOURCE, {
      type: "geojson",
      data: toResponderFeatures(ctx.responders),
    })
  }
  if (!map.getLayer(RESPONDERS_LAYER)) {
    map.addLayer({
      id: RESPONDERS_LAYER,
      type: "circle",
      source: RESPONDERS_SOURCE,
      paint: {
        "circle-color": [
          "match",
          ["get", "state"],
          "AVAILABLE",
          "#10b981",
          "RESERVED",
          "#f59e0b",
          "BUSY",
          "#38bdf8",
          "UNAVAILABLE",
          "#a855f7",
          /* OFF_DUTY / default */ "#71717a",
        ],
        "circle-radius": [
          "interpolate",
          ["linear"],
          ["zoom"],
          9,
          5.5,
          13,
          7.5,
          16,
          10,
        ],
        "circle-stroke-color": t.responderStroke,
        "circle-stroke-width": 2,
      },
    })
  }
}

export function syncMapGeoJsonSources(
  map: MapLibre,
  incidents: Incident[],
  responders: ResponderUnit[],
  routesByIncidentId: Record<string, DrivingRoute>,
  responderTrailsByIncidentId: Record<string, [number, number][]>,
  highlightedIncidentId: string | null,
  focusedIncidentId: string | null
): void {
  ;(map.getSource(RESPONDERS_SOURCE) as GeoJSONSource | undefined)?.setData(
    toResponderFeatures(responders)
  )
  ;(map.getSource(ROUTES_SOURCE) as GeoJSONSource | undefined)?.setData(
    toDispatchRouteFeatures(
      incidents,
      responders,
      routesByIncidentId,
      highlightedIncidentId,
      focusedIncidentId
    )
  )
  ;(
    map.getSource(RESPONDER_TRAILS_SOURCE) as GeoJSONSource | undefined
  )?.setData(toResponderTrailFeatures(incidents, responderTrailsByIncidentId))
  ;(map.getSource(CALLER_TRAILS_SOURCE) as GeoJSONSource | undefined)?.setData(
    toCallerTrailFeatures(incidents)
  )
}
