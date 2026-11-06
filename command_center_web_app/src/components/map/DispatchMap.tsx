import "maplibre-gl/dist/maplibre-gl.css"
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibre,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl"
import type {
  Feature,
  FeatureCollection,
  LineString,
  MultiPolygon,
  Point,
  Polygon,
  Position,
} from "geojson"
import { useEffect, useRef, useState } from "react"
import {
  CATEGORY_LABELS,
  PRIORITY_META,
  type Incident,
  type ResponderUnit,
} from "@/types"

export type MapTheme = "light" | "dark"

/**
 * Per-theme map colours (modeled on filipino-fill's WCAG 2.1 AA contrast-checked palette).
 */
const MAP_THEME: Record<
  MapTheme,
  {
    style: string
    boundary: string
    casing: string
    mask: string
    maskOpacity: number
    routeLine: string
    responderStroke: string
  }
> = {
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

const CALGARY_BOUNDS: [[number, number], [number, number]] = [
  [-114.3158, 50.84283],
  [-113.85991, 51.21243],
]
const BOUNDARY_URL = "/data/calgary-boundary.geojson"
const CITY_ATTRIBUTION =
  'City limits: <a href="https://data.calgary.ca/d/erra-cqp9" target="_blank" rel="noreferrer">City of Calgary</a> (OGL – City of Calgary)'

const BOUNDARY_SOURCE = "calgary-boundary"
const MASK_SOURCE = "calgary-mask"
const MASK_LAYER = "calgary-outside-mask"
const BOUNDARY_CASING_LAYER = "calgary-boundary-casing"
const BOUNDARY_LINE_LAYER = "calgary-boundary-line"

const RESPONDERS_SOURCE = "responders-source"
const RESPONDERS_LAYER = "responder-dots-layer"
const ROUTES_SOURCE = "dispatch-routes-source"
const ROUTES_LAYER = "dispatch-routes-layer"
const CALLER_TRAILS_SOURCE = "caller-trails-source"
const CALLER_TRAILS_LINE_LAYER = "caller-trails-line-layer"
const CALLER_TRAILS_POINTS_LAYER = "caller-trails-points-layer"

setWorkerUrl("/maplibre-gl-worker.mjs")

type BoundaryCollection = FeatureCollection<MultiPolygon | Polygon>

export interface DispatchMapProps {
  incidents: Incident[]
  responders: ResponderUnit[]
  highlightedIncidentId: string | null
  focusedIncidentId: string | null
  focusedResponderId: string | null
  theme: MapTheme
  onSelectIncident: (incidentId: string) => void
  onHighlightIncident?: (incidentId: string | null) => void
  panelOpen: boolean
}

function toResponderFeatures(responders: ResponderUnit[]): FeatureCollection<Point> {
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

function toDispatchRouteFeatures(
  incidents: Incident[],
  responders: ResponderUnit[]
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

    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [
          [unit.lng, unit.lat],
          [inc.coordinates.lng, inc.coordinates.lat],
        ],
      },
      properties: {
        incidentId: inc.incidentId,
        responderId: unit.responderId,
        priority: inc.priorityLevel,
      },
    })
  }

  return { type: "FeatureCollection", features }
}

function toCallerTrailFeatures(
  incidents: Incident[]
): FeatureCollection<LineString | Point> {
  const features: Feature<LineString | Point>[] = []

  for (const inc of incidents) {
    if (inc.state === "RESOLVED" || !inc.locationHistory || inc.locationHistory.length < 2) {
      continue
    }
    const validPoints = inc.locationHistory.filter(
      (pt) => pt.lat !== null && pt.lng !== null && Number.isFinite(pt.lat) && Number.isFinite(pt.lng)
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
function outsideMask(boundary: BoundaryCollection): Feature<Polygon> {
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

function fitPadding(panelOpen: boolean): {
  top: number
  bottom: number
  left: number
  right: number
} {
  const wide = typeof window !== "undefined" && window.innerWidth >= 768
  if (wide) return { top: 96, bottom: 72, left: panelOpen ? 460 : 80, right: 80 }
  return { top: panelOpen ? 310 : 88, bottom: 48, left: 40, right: 40 }
}

function updateIncidentPinElement(
  el: HTMLButtonElement,
  incident: Incident
): void {
  el.setAttribute("data-priority", incident.priorityLevel)
  const catLabel = CATEGORY_LABELS[incident.incidentCategory]?.shortLabel ?? "Incident"
  const prioLabel = PRIORITY_META[incident.priorityLevel]?.shortLabel ?? "P1"
  el.setAttribute(
    "aria-label",
    `${prioLabel}: ${catLabel} at ${incident.fullAddress}. Click to open triage & dispatch details.`
  )

  const isDuress =
    incident.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
    incident.tacticalFlags.includes("COERCION_DURESS_ALERT")

  el.innerHTML = `
    <span class="cc-pin-pulse" aria-hidden="true"></span>
    <span class="cc-pin-pulse cc-pin-pulse--late" aria-hidden="true"></span>
    <span class="cc-pin-body" aria-hidden="true">
      <svg viewBox="0 0 34 44" width="34" height="44">
        <path class="cc-pin-shape" d="M17 42s13.5-14.6 13.5-25C30.5 8.8 24.5 2.5 17 2.5S3.5 8.8 3.5 17C3.5 27.4 17 42 17 42z" stroke="#fff" stroke-width="2.5"/>
        <circle cx="17" cy="16.5" r="5.5" fill="#fff"/>
        ${
          isDuress || incident.needsOperatorReview
            ? `<circle cx="27" cy="8" r="5.5" fill="#facc15" stroke="#18181b" stroke-width="1.5"/>`
            : ""
        }
      </svg>
    </span>`
}

function createIncidentPinElement(
  incident: Incident,
  index: number,
  onSelect: (id: string) => void,
  onHighlight?: (id: string | null) => void
): HTMLButtonElement {
  const el = document.createElement("button")
  el.type = "button"
  el.className = "cc-pin"
  el.style.setProperty("--cc-delay", `${(index % 8) * 90}ms`)
  updateIncidentPinElement(el, incident)

  el.addEventListener("click", (ev) => {
    ev.stopPropagation()
    onSelect(incident.incidentId)
  })
  el.addEventListener("mouseenter", () => onHighlight?.(incident.incidentId))
  el.addEventListener("mouseleave", () => onHighlight?.(null))
  el.addEventListener("focus", () => onHighlight?.(incident.incidentId))
  el.addEventListener("blur", () => onHighlight?.(null))
  return el
}

export function DispatchMap({
  incidents,
  responders,
  highlightedIncidentId,
  focusedIncidentId,
  focusedResponderId,
  theme,
  onSelectIncident,
  onHighlightIncident,
  panelOpen,
}: DispatchMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const markersRef = useRef(new Map<string, Marker>())
  const [ready, setReady] = useState(false)

  const incidentsRef = useRef(incidents)
  const respondersRef = useRef(responders)
  const themeRef = useRef(theme)
  const panelOpenRef = useRef(panelOpen)
  const boundaryRef = useRef<BoundaryCollection | null>(null)
  const appliedStyleRef = useRef<string | null>(null)
  const onSelectRef = useRef(onSelectIncident)
  const onHighlightRef = useRef(onHighlightIncident)

  useEffect(() => {
    onSelectRef.current = onSelectIncident
    onHighlightRef.current = onHighlightIncident
    panelOpenRef.current = panelOpen
    incidentsRef.current = incidents
    respondersRef.current = responders
  })

  // --- Initialize MapLibre GL instance ---
  useEffect(() => {
    if (!containerRef.current) return
    const initialStyle = MAP_THEME[themeRef.current].style
    const map = new MapLibre({
      container: containerRef.current,
      style: initialStyle,
      bounds: CALGARY_BOUNDS,
      fitBoundsOptions: { padding: fitPadding(panelOpenRef.current) },
      minZoom: 8.5,
      maxZoom: 18,
      maxBounds: [
        [-114.75, 50.65],
        [-113.45, 51.4],
      ],
      attributionControl: false,
    })
    mapRef.current = map
    appliedStyleRef.current = initialStyle
    map.addControl(new NavigationControl({ showCompass: false }), "bottom-right")
    map.addControl(
      new AttributionControl({ compact: true, customAttribution: CITY_ATTRIBUTION }),
      "bottom-left"
    )

    const hoverPopup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 10,
      anchor: "bottom",
      className: "cc-popup",
    })

    const applyOverlays = () => {
      const t = MAP_THEME[themeRef.current]
      const boundary = boundaryRef.current

      if (boundary) {
        if (!map.getSource(MASK_SOURCE)) {
          map.addSource(MASK_SOURCE, { type: "geojson", data: outsideMask(boundary) })
        }
        if (!map.getSource(BOUNDARY_SOURCE)) {
          map.addSource(BOUNDARY_SOURCE, { type: "geojson", data: boundary })
        }
        if (!map.getLayer(MASK_LAYER)) {
          const firstLabel = map.getStyle().layers.find((l) => l.type === "symbol")?.id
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
          data: toCallerTrailFeatures(incidentsRef.current),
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

      if (!map.getSource(ROUTES_SOURCE)) {
        map.addSource(ROUTES_SOURCE, {
          type: "geojson",
          data: toDispatchRouteFeatures(incidentsRef.current, respondersRef.current),
        })
      }
      if (!map.getLayer(ROUTES_LAYER)) {
        map.addLayer({
          id: ROUTES_LAYER,
          type: "line",
          source: ROUTES_SOURCE,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": t.routeLine,
            "line-width": 2.5,
            "line-dasharray": [2, 2],
            "line-opacity": 0.85,
          },
        })
      }

      if (!map.getSource(RESPONDERS_SOURCE)) {
        map.addSource(RESPONDERS_SOURCE, {
          type: "geojson",
          data: toResponderFeatures(respondersRef.current),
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
              /* OFF_DUTY / default */ "#71717a",
            ],
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 5.5, 13, 7.5, 16, 10],
            "circle-stroke-color": t.responderStroke,
            "circle-stroke-width": 2,
          },
        })
      }
    }

    map.on("style.load", () => {
      applyOverlays()
      setReady(true)
    })

    fetch(BOUNDARY_URL)
      .then((res) => (res.ok ? (res.json() as Promise<BoundaryCollection>) : null))
      .then((data) => {
        if (!data || mapRef.current !== map) return
        boundaryRef.current = data
        if (map.isStyleLoaded()) applyOverlays()
      })
      .catch(() => {
        /* Decorative boundary context */
      })

    map.on("mouseenter", RESPONDERS_LAYER, (ev) => {
      map.getCanvas().style.cursor = "pointer"
      const f = ev.features?.[0]
      if (!f || f.geometry.type !== "Point") return
      const props = f.properties as {
        callsign: string
        responderId: string
        state: string
        assignedIncidentId: string
      }
      const node = document.createElement("div")
      const strong = document.createElement("strong")
      strong.textContent = `${props.callsign} (${props.responderId})`
      const span = document.createElement("span")
      span.textContent = props.assignedIncidentId
        ? `${props.state} · Incident ${props.assignedIncidentId}`
        : `Status: ${props.state}`
      node.append(strong, span)
      hoverPopup
        .setLngLat(f.geometry.coordinates as [number, number])
        .setDOMContent(node)
        .addTo(map)
    })

    map.on("mouseleave", RESPONDERS_LAYER, () => {
      map.getCanvas().style.cursor = ""
      hoverPopup.remove()
    })

    const markers = markersRef.current
    return () => {
      markers.forEach((m) => m.remove())
      markers.clear()
      hoverPopup.remove()
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  // --- Swap basemap style on theme toggle ---
  useEffect(() => {
    themeRef.current = theme
    const map = mapRef.current
    const style = MAP_THEME[theme].style
    if (!map || appliedStyleRef.current === style) return
    appliedStyleRef.current = style
    map.setStyle(style, { diff: false })
  }, [theme])

  // --- Sync Responder GeoJSON, Caller Trail Breadcrumbs & Dispatch Route Lines ---
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    ;(map.getSource(RESPONDERS_SOURCE) as GeoJSONSource | undefined)?.setData(
      toResponderFeatures(responders)
    )
    ;(map.getSource(ROUTES_SOURCE) as GeoJSONSource | undefined)?.setData(
      toDispatchRouteFeatures(incidents, responders)
    )
    ;(map.getSource(CALLER_TRAILS_SOURCE) as GeoJSONSource | undefined)?.setData(
      toCallerTrailFeatures(incidents)
    )
  }, [responders, incidents, ready])

  // --- Render & Smoothly Update HTML Incident Pins (.cc-pin) ---
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const markers = markersRef.current

    const mappableIncidents = incidents.filter(
      (inc) =>
        inc.coordinates &&
        inc.coordinates.lat !== null &&
        inc.coordinates.lng !== null
    )
    const activeIds = new Set(mappableIncidents.map((inc) => inc.incidentId))

    markers.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        marker.remove()
        markers.delete(id)
      }
    })

    mappableIncidents.forEach((inc, idx) => {
      const existing = markers.get(inc.incidentId)
      if (existing) {
        existing.setLngLat([inc.coordinates!.lng, inc.coordinates!.lat])
        const el = existing.getElement() as HTMLButtonElement
        updateIncidentPinElement(el, inc)
      } else {
        const el = createIncidentPinElement(
          inc,
          idx,
          (id) => onSelectRef.current(id),
          (id) => onHighlightRef.current?.(id)
        )
        markers.set(
          inc.incidentId,
          new Marker({ element: el, anchor: "bottom" })
            .setLngLat([inc.coordinates!.lng, inc.coordinates!.lat])
            .addTo(map)
        )
      }
    })
  }, [incidents, ready])

  // --- Highlight Pin on Queue Hover ---
  useEffect(() => {
    markersRef.current.forEach((m, id) => {
      const el = m.getElement()
      const active = id === highlightedIncidentId
      el.toggleAttribute("data-active", active)
      el.style.zIndex = active ? "15" : ""
    })
  }, [highlightedIncidentId, incidents])

  // --- Focus Camera on Selected Incident ---
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !focusedIncidentId) return
    const target = incidents.find((inc) => inc.incidentId === focusedIncidentId)
    if (target?.coordinates) {
      map.easeTo({
        center: [target.coordinates.lng, target.coordinates.lat],
        zoom: Math.max(map.getZoom(), 13.8),
        padding: fitPadding(panelOpenRef.current),
        duration: 700,
      })
    }
  }, [focusedIncidentId, ready, incidents])

  // --- Focus Camera on Selected Responder ---
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !focusedResponderId) return
    const unit = responders.find((r) => r.responderId === focusedResponderId)
    if (unit && unit.lat !== null && unit.lng !== null) {
      map.easeTo({
        center: [unit.lng, unit.lat],
        zoom: Math.max(map.getZoom(), 13.8),
        padding: fitPadding(panelOpenRef.current),
        duration: 700,
      })
    }
  }, [focusedResponderId, ready, responders])

  const fitAllIncidents = () => {
    const map = mapRef.current
    if (!map) return
    const pts = incidents.filter((i) => i.coordinates)
    if (!pts.length) {
      map.fitBounds(CALGARY_BOUNDS, { padding: fitPadding(panelOpen), duration: 750 })
      return
    }
    const bounds = new LngLatBounds()
    pts.forEach((i) => bounds.extend([i.coordinates!.lng, i.coordinates!.lat]))
    responders
      .filter((r) => r.lat !== null && r.lng !== null)
      .forEach((r) => bounds.extend([r.lng as number, r.lat as number]))
    map.fitBounds(bounds, { padding: fitPadding(panelOpen), maxZoom: 14, duration: 850 })
  }

  const colors = MAP_THEME[theme]

  return (
    <div className="absolute inset-0">
      <div
        ref={containerRef}
        className="h-full w-full"
        role="region"
        aria-label="Calgary Emergency Dispatch Map (MapLibre GL)"
      />
      {!ready && (
        <div
          className="pointer-events-none absolute inset-0 animate-pulse bg-muted"
          aria-hidden
        />
      )}

      {/* Fit Calgary Bounds Button + Accessible Map Legend */}
      <div
        className="pointer-events-auto absolute right-3 bottom-24 z-[1] flex flex-col gap-1.5 rounded-xl border border-border bg-background/90 px-3.5 py-2.5 text-xs text-foreground shadow-[0_1px_2px_0_rgb(0_0_0/0.05),0_4px_12px_-2px_rgb(0_0_0/0.12)] backdrop-blur md:right-14 md:bottom-6"
        aria-label="Map legend"
        role="note"
      >
        <div className="mb-1 flex items-center justify-between gap-4 border-b border-border pb-1.5">
          <span className="font-semibold tracking-tight text-foreground">
            Tactical Map Legend
          </span>
          <button
            type="button"
            onClick={fitAllIncidents}
            className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            Fit Calgary
          </button>
        </div>
        <span className="flex items-center gap-2">
          <span
            className="h-[3px] w-5 rounded-full"
            style={{
              backgroundColor: colors.boundary,
              boxShadow: `0 0 0 1.5px ${colors.casing}`,
            }}
            aria-hidden
          />
          Calgary city limits
        </span>
        <span className="flex items-center gap-2">
          <span className="ml-1 size-2.5 rounded-full bg-red-600 ring-2 ring-white dark:bg-red-500" aria-hidden />
          <span>P1 Critical / Duress Pin</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="ml-1 size-2.5 rounded-full bg-amber-500 ring-2 ring-white" aria-hidden />
          <span>P2 Urgent Pin</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="ml-1 size-2.5 rounded-full bg-emerald-500 ring-2 ring-zinc-900" aria-hidden />
          <span>Responder (Available)</span>
        </span>
        <span className="flex items-center gap-2">
          <span className="ml-1 size-2.5 rounded-full bg-sky-400 ring-2 ring-zinc-900" aria-hidden />
          <span>Responder (Busy / En Route)</span>
        </span>
        <span className="flex items-center gap-2">
          <span
            className="h-[2.5px] w-5 border-b-2 border-dashed border-amber-400"
            aria-hidden
          />
          <span>Caller Live GPS Trail</span>
        </span>
      </div>
    </div>
  )
}
