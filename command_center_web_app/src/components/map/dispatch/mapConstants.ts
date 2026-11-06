import type { MapTheme, MapThemeColors } from "./types"

/**
 * Per-theme map colours (modeled on filipino-fill's WCAG 2.1 AA contrast-checked palette).
 */
export const MAP_THEME: Record<MapTheme, MapThemeColors> = {
  light: {
    style: "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json",
    boundary: "#1d4ed8",
    casing: "#ffffff",
    mask: "#18181b",
    maskOpacity: 0.07,
    routeLine: "#dc2626",
    responderStroke: "#ffffff",
  },
  dark: {
    style: "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json",
    boundary: "#60a5fa",
    casing: "#0a0a0a",
    mask: "#000000",
    maskOpacity: 0.45,
    routeLine: "#f87171",
    responderStroke: "#18181b",
  },
}

export const CALGARY_BOUNDS: [[number, number], [number, number]] = [
  [-114.3158, 50.84283],
  [-113.85991, 51.21243],
]

export const CALGARY_MAX_BOUNDS: [[number, number], [number, number]] = [
  [-114.75, 50.65],
  [-113.45, 51.4],
]

export const BOUNDARY_URL = "/data/calgary-boundary.geojson"
export const CITY_ATTRIBUTION =
  'City limits: <a href="https://data.calgary.ca/d/erra-cqp9" target="_blank" rel="noreferrer">City of Calgary</a> (OGL – City of Calgary)'

export const BOUNDARY_SOURCE = "calgary-boundary"
export const MASK_SOURCE = "calgary-mask"
export const MASK_LAYER = "calgary-outside-mask"
export const BOUNDARY_CASING_LAYER = "calgary-boundary-casing"
export const BOUNDARY_LINE_LAYER = "calgary-boundary-line"

export const RESPONDERS_SOURCE = "responders-source"
export const RESPONDERS_LAYER = "responder-dots-layer"
export const ROUTES_SOURCE = "dispatch-routes-source"
export const ROUTES_CASING_LAYER = "dispatch-routes-casing-layer"
export const ROUTES_LAYER = "dispatch-routes-layer"
export const ROUTES_STRAIGHT_LAYER = "dispatch-routes-straight-layer"
export const RESPONDER_TRAILS_SOURCE = "responder-trails-source"
export const RESPONDER_TRAILS_LAYER = "responder-trails-layer"
export const CALLER_TRAILS_SOURCE = "caller-trails-source"
export const CALLER_TRAILS_LINE_LAYER = "caller-trails-line-layer"
export const CALLER_TRAILS_POINTS_LAYER = "caller-trails-points-layer"
