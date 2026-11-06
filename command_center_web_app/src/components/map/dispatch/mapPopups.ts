import type { Map as MapLibre, MapLayerMouseEvent, Popup } from "maplibre-gl"
import {
  RESPONDERS_LAYER,
  ROUTES_LAYER,
  ROUTES_STRAIGHT_LAYER,
} from "./mapConstants"

export function registerMapHoverInteractions(
  map: MapLibre,
  hoverPopup: Popup,
  onSelectIncident?: (incidentId: string) => void
): void {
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

  const onRouteHover = (ev: MapLayerMouseEvent) => {
    map.getCanvas().style.cursor = "pointer"
    const f = ev.features?.[0]
    if (!f) return
    const props = f.properties as {
      incidentId: string
      responderId: string
      callsign: string
      incidentState: string
      distanceLabel: string
      etaLabel: string
      straight: boolean
    }
    const node = document.createElement("div")
    const strong = document.createElement("strong")
    strong.textContent = `${props.callsign} → ${props.incidentId} (${props.incidentState})`
    const span = document.createElement("span")
    span.textContent =
      props.distanceLabel && props.etaLabel
        ? `${props.distanceLabel} · ${props.etaLabel} (${
            props.straight ? "Direct Vector" : "OSRM Shortest Road Route"
          })`
        : "Active Responder Navigation Path"
    node.append(strong, span)
    hoverPopup
      .setLngLat([ev.lngLat.lng, ev.lngLat.lat])
      .setDOMContent(node)
      .addTo(map)
  }

  const onRouteClick = (ev: MapLayerMouseEvent) => {
    const f = ev.features?.[0]
    const incidentId = f?.properties?.incidentId as string | undefined
    if (incidentId && onSelectIncident) {
      onSelectIncident(incidentId)
    }
  }

  map.on("mouseenter", ROUTES_LAYER, onRouteHover)
  map.on("mouseenter", ROUTES_STRAIGHT_LAYER, onRouteHover)
  map.on("click", ROUTES_LAYER, onRouteClick)
  map.on("click", ROUTES_STRAIGHT_LAYER, onRouteClick)

  map.on("mouseleave", ROUTES_LAYER, () => {
    map.getCanvas().style.cursor = ""
    hoverPopup.remove()
  })
  map.on("mouseleave", ROUTES_STRAIGHT_LAYER, () => {
    map.getCanvas().style.cursor = ""
    hoverPopup.remove()
  })
}
