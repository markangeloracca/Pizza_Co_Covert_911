import { Marker, type Map as MapLibre } from "maplibre-gl"
import { CATEGORY_LABELS, PRIORITY_META, type Incident } from "@/types"

export function updateIncidentPinElement(
  el: HTMLButtonElement,
  incident: Incident
): void {
  el.setAttribute("data-priority", incident.priorityLevel)
  const catLabel =
    CATEGORY_LABELS[incident.incidentCategory]?.shortLabel ?? "Incident"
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

export function createIncidentPinElement(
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

export function syncIncidentMarkers(
  map: MapLibre,
  markers: Map<string, Marker>,
  incidents: Incident[],
  onSelect: (id: string) => void,
  onHighlight?: (id: string | null) => void
): void {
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
      const el = createIncidentPinElement(inc, idx, onSelect, onHighlight)
      markers.set(
        inc.incidentId,
        new Marker({ element: el, anchor: "bottom" })
          .setLngLat([inc.coordinates!.lng, inc.coordinates!.lat])
          .addTo(map)
      )
    }
  })
}

export function syncHighlightedMarkers(
  markers: Map<string, Marker>,
  highlightedIncidentId: string | null
): void {
  markers.forEach((m, id) => {
    const el = m.getElement()
    const active = id === highlightedIncidentId
    el.toggleAttribute("data-active", active)
    el.style.zIndex = active ? "15" : ""
  })
}
