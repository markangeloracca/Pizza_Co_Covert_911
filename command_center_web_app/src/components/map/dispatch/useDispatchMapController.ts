import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibre,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
} from "maplibre-gl"
import { useCallback, useEffect, useRef, useState } from "react"
import { syncHighlightedMarkers, syncIncidentMarkers } from "./incidentPinDom"
import {
  BOUNDARY_URL,
  CALGARY_BOUNDS,
  CALGARY_MAX_BOUNDS,
  CITY_ATTRIBUTION,
  MAP_THEME,
} from "./mapConstants"
import { fitPadding } from "./mapGeoJson"
import {
  applyMapOverlays,
  registerMapHoverInteractions,
  syncMapGeoJsonSources,
} from "./mapLayersAndPopups"
import type { BoundaryCollection, DispatchMapProps } from "./types"

setWorkerUrl("/maplibre-gl-worker.mjs")

export function useDispatchMapController({
  incidents,
  responders,
  routesByIncidentId,
  responderTrailsByIncidentId,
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
  const routesRef = useRef(routesByIncidentId)
  const responderTrailsRef = useRef(responderTrailsByIncidentId)
  const highlightedIdRef = useRef(highlightedIncidentId)
  const focusedIdRef = useRef(focusedIncidentId)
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
    routesRef.current = routesByIncidentId
    responderTrailsRef.current = responderTrailsByIncidentId
    highlightedIdRef.current = highlightedIncidentId
    focusedIdRef.current = focusedIncidentId
  })

  // Initialize MapLibre GL instance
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
      maxBounds: CALGARY_MAX_BOUNDS,
      attributionControl: false,
    })
    mapRef.current = map
    appliedStyleRef.current = initialStyle

    map.addControl(
      new NavigationControl({ showCompass: false }),
      "bottom-right"
    )
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: CITY_ATTRIBUTION,
      }),
      "bottom-left"
    )

    const hoverPopup = new Popup({
      closeButton: false,
      closeOnClick: false,
      offset: 10,
      anchor: "bottom",
      className: "cc-popup",
    })

    const applyCurrentOverlays = () => {
      applyMapOverlays(map, {
        theme: themeRef.current,
        boundary: boundaryRef.current,
        incidents: incidentsRef.current,
        responders: respondersRef.current,
        routesByIncidentId: routesRef.current,
        responderTrailsByIncidentId: responderTrailsRef.current,
        highlightedIncidentId: highlightedIdRef.current,
        focusedIncidentId: focusedIdRef.current,
      })
    }

    map.on("style.load", () => {
      applyCurrentOverlays()
      setReady(true)
    })

    fetch(BOUNDARY_URL)
      .then((res) =>
        res.ok ? (res.json() as Promise<BoundaryCollection>) : null
      )
      .then((data) => {
        if (!data || mapRef.current !== map) return
        boundaryRef.current = data
        if (map.isStyleLoaded()) applyCurrentOverlays()
      })
      .catch(() => {
        /* Decorative boundary context */
      })

    registerMapHoverInteractions(map, hoverPopup, (id) =>
      onSelectRef.current(id)
    )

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

  // Swap basemap style on theme toggle
  useEffect(() => {
    themeRef.current = theme
    const map = mapRef.current
    const style = MAP_THEME[theme].style
    if (!map || appliedStyleRef.current === style) return
    appliedStyleRef.current = style
    map.setStyle(style, { diff: false })
  }, [theme])

  // Sync Responder GeoJSON, Caller Trail Breadcrumbs & OSRM Dispatch Navigation Routes
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    syncMapGeoJsonSources(
      map,
      incidents,
      responders,
      routesByIncidentId,
      responderTrailsByIncidentId,
      highlightedIncidentId,
      focusedIncidentId
    )
  }, [
    responders,
    incidents,
    routesByIncidentId,
    responderTrailsByIncidentId,
    highlightedIncidentId,
    focusedIncidentId,
    ready,
  ])

  // Render & Smoothly Update HTML Incident Pins (.cc-pin)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    syncIncidentMarkers(
      map,
      markersRef.current,
      incidents,
      (id) => onSelectRef.current(id),
      (id) => onHighlightRef.current?.(id)
    )
  }, [incidents, ready])

  // Highlight Pin on Queue Hover
  useEffect(() => {
    syncHighlightedMarkers(markersRef.current, highlightedIncidentId)
  }, [highlightedIncidentId, incidents])

  // Focus Camera on Selected Incident (and its Responder + OSRM Route when assigned)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || !focusedIncidentId) return
    const target = incidents.find((inc) => inc.incidentId === focusedIncidentId)
    if (!target?.coordinates) return

    const assignedUnit = target.assignedResponderId
      ? responders.find((r) => r.responderId === target.assignedResponderId)
      : undefined
    const activeRoute = routesByIncidentId[target.incidentId]

    if (
      target.state !== "RESOLVED" &&
      assignedUnit &&
      assignedUnit.lat !== null &&
      assignedUnit.lng !== null
    ) {
      const bounds = new LngLatBounds(
        [target.coordinates.lng, target.coordinates.lat],
        [target.coordinates.lng, target.coordinates.lat]
      )
      bounds.extend([assignedUnit.lng, assignedUnit.lat])
      activeRoute?.coordinates.forEach((pt) => bounds.extend(pt))
      map.fitBounds(bounds, {
        padding: fitPadding(panelOpenRef.current),
        maxZoom: 15.2,
        duration: 700,
      })
      return
    }

    map.easeTo({
      center: [target.coordinates.lng, target.coordinates.lat],
      zoom: Math.max(map.getZoom(), 13.8),
      padding: fitPadding(panelOpenRef.current),
      duration: 700,
    })
  }, [focusedIncidentId, ready, incidents, responders, routesByIncidentId])

  // Focus Camera on Selected Responder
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

  const fitAllIncidents = useCallback(() => {
    const map = mapRef.current
    if (!map) return
    const pts = incidents.filter((i) => i.coordinates)
    if (!pts.length) {
      map.fitBounds(CALGARY_BOUNDS, {
        padding: fitPadding(panelOpen),
        duration: 750,
      })
      return
    }
    const bounds = new LngLatBounds()
    pts.forEach((i) => bounds.extend([i.coordinates!.lng, i.coordinates!.lat]))
    responders
      .filter((r) => r.lat !== null && r.lng !== null)
      .forEach((r) => bounds.extend([r.lng as number, r.lat as number]))
    map.fitBounds(bounds, {
      padding: fitPadding(panelOpen),
      maxZoom: 14,
      duration: 850,
    })
  }, [incidents, responders, panelOpen])

  return {
    containerRef,
    ready,
    fitAllIncidents,
  }
}
