import { useEffect, useRef } from 'react'
import 'maplibre-gl/dist/maplibre-gl.css'
import {
  AttributionControl,
  LngLatBounds,
  Map as MapLibre,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl'
import type { Route } from '@/services'
import type { Coordinates } from '@/types'

// Same basemap and worker setup as command_center_web_app (MapLibre v6 serves its worker from /public)
setWorkerUrl('/maplibre-gl-worker.mjs')
const STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json'
const ROUTE_SOURCE = 'route'

interface Props {
  incident: Coordinates
  responder: Coordinates | null
  route: Route | null
  callsign: string
  /** Inline maps need two fingers / ctrl+scroll to move so they don't hijack page scrolling. */
  interactive: 'inline' | 'full'
  /** Increment to re-frame the responder and the incident. */
  recenterSignal?: number
}

function lineFor(route: Route | null, responder: Coordinates | null, incident: Coordinates) {
  if (route) return { coordinates: route.coordinates, straight: false }
  if (responder) {
    return { coordinates: [[responder.longitude, responder.latitude], [incident.longitude, incident.latitude]] as [number, number][], straight: true }
  }
  return { coordinates: [] as [number, number][], straight: true }
}

function incidentMarker() {
  const el = document.createElement('div')
  el.setAttribute('aria-label', 'Incident location')
  el.innerHTML = `
    <span class="relative flex h-6 w-6 items-center justify-center">
      <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60"></span>
      <span class="relative inline-flex h-4 w-4 rounded-full border-2 border-white bg-red-600"></span>
    </span>`
  return el
}

function responderMarker(callsign: string) {
  const el = document.createElement('div')
  el.setAttribute('aria-label', `Your position (${callsign})`)
  el.className = 'flex flex-col items-center'
  el.innerHTML = `
    <span class="h-4 w-4 rounded-full border-2 border-white bg-sky-500 shadow-[0_0_0_6px_rgba(14,165,233,0.25)]"></span>
    <span class="mt-1 rounded bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">${callsign.replace(/[<>&"]/g, '')}</span>`
  return el
}

/** Map with the incident, the responder's live position and the driving route between them. */
export function DispatchMap({ incident, responder, route, callsign, interactive, recenterSignal = 0 }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const incidentMarkerRef = useRef<Marker | null>(null)
  const responderMarkerRef = useRef<Marker | null>(null)
  const latest = useRef({ incident, responder, route })
  latest.current = { incident, responder, route }
  const framedWithRoute = useRef(false)

  const frame = (animate: boolean) => {
    const map = mapRef.current
    if (!map) return
    const { incident: target, responder: me, route: path } = latest.current
    const bounds = new LngLatBounds([target.longitude, target.latitude], [target.longitude, target.latitude])
    if (me) bounds.extend([me.longitude, me.latitude])
    path?.coordinates.forEach((point) => bounds.extend(point))
    map.fitBounds(bounds, { padding: interactive === 'full' ? 80 : 40, maxZoom: 15.5, duration: animate ? 600 : 0 })
  }

  const drawRoute = () => {
    const map = mapRef.current
    const source = map?.getSource(ROUTE_SOURCE) as GeoJSONSource | undefined
    if (!map || !source) return
    const { coordinates, straight } = lineFor(latest.current.route, latest.current.responder, latest.current.incident)
    source.setData({ type: 'Feature', properties: { straight }, geometry: { type: 'LineString', coordinates } })
  }

  useEffect(() => {
    const map = new MapLibre({
      container: containerRef.current!,
      style: STYLE,
      center: [incident.longitude, incident.latitude],
      zoom: 14,
      attributionControl: false,
      cooperativeGestures: interactive === 'inline',
    })
    mapRef.current = map
    map.addControl(new NavigationControl({ showCompass: interactive === 'full' }), 'top-right')
    map.addControl(new AttributionControl({ compact: true }), 'bottom-right')

    // Keep the route layers through style reloads
    map.on('style.load', () => {
      if (map.getSource(ROUTE_SOURCE)) return
      map.addSource(ROUTE_SOURCE, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })
      map.addLayer({
        id: 'route-casing',
        type: 'line',
        source: ROUTE_SOURCE,
        filter: ['!', ['get', 'straight']],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#0c4a6e', 'line-width': 9 },
      })
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: ROUTE_SOURCE,
        filter: ['!', ['get', 'straight']],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#38bdf8', 'line-width': 5 },
      })
      // No road route (routing unavailable): a dashed straight line
      map.addLayer({
        id: 'route-straight',
        type: 'line',
        source: ROUTE_SOURCE,
        filter: ['get', 'straight'],
        paint: { 'line-color': '#38bdf8', 'line-width': 3, 'line-dasharray': [2, 2] },
      })
      drawRoute()
    })

    incidentMarkerRef.current = new Marker({ element: incidentMarker() }).setLngLat([incident.longitude, incident.latitude]).addTo(map)
    frame(false)

    // The map often mounts inside a card or overlay that is still settling; keep the canvas in sync
    const resizeObserver = new ResizeObserver(() => map.resize())
    resizeObserver.observe(containerRef.current!)
    return () => {
      resizeObserver.disconnect()
      map.remove()
      mapRef.current = null
      responderMarkerRef.current = null
    }
    // The map is created once per mount; later changes are applied by the effects below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    incidentMarkerRef.current?.setLngLat([incident.longitude, incident.latitude])
  }, [incident.latitude, incident.longitude])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!responder) {
      responderMarkerRef.current?.remove()
      responderMarkerRef.current = null
      return
    }
    if (responderMarkerRef.current) {
      responderMarkerRef.current.setLngLat([responder.longitude, responder.latitude])
    } else {
      responderMarkerRef.current = new Marker({ element: responderMarker(callsign) })
        .setLngLat([responder.longitude, responder.latitude])
        .addTo(map)
      frame(false)
    }
    drawRoute()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [responder?.latitude, responder?.longitude, callsign])

  useEffect(() => {
    drawRoute()
    // Frame the whole road route the first time it arrives
    if (route && !framedWithRoute.current) {
      framedWithRoute.current = true
      frame(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route])

  useEffect(() => {
    if (recenterSignal > 0) frame(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recenterSignal])

  return <div ref={containerRef} className="h-full w-full" role="region" aria-label="Map to incident" />
}
