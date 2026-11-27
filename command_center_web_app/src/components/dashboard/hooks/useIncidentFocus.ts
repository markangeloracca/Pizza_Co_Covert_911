import { useCallback, useState } from "react"
import { toast } from "sonner"
import type { ResponderUnit } from "@/types"

/**
 * Which incident or unit the dispatcher is looking at: highlighted in the queue, open in the
 * dialog, or centred on the map.
 */
export function useIncidentFocus() {
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null)
  const [focusedIncidentId, setFocusedIncidentId] = useState<string | null>(null)
  const [focusedResponderId, setFocusedResponderId] = useState<string | null>(null)

  /** Opens the incident's dialog and centres the map on it. */
  const selectIncident = useCallback((incidentId: string) => {
    setSelectedIncidentId(incidentId)
    setFocusedIncidentId(incidentId)
  }, [])

  const closeIncident = useCallback(() => setSelectedIncidentId(null), [])

  /** Centres the map on the incident and highlights it, without opening it. */
  const spotlightIncident = useCallback((incidentId: string) => {
    setFocusedIncidentId(incidentId)
    setHighlightedId(incidentId)
  }, [])

  /** Closes the dialog and re-centres the map on the incident's route (on the next frame, so the camera moves). */
  const frameRouteOnMap = useCallback(
    (incidentId: string) => {
      setSelectedIncidentId(null)
      setFocusedIncidentId(null)
      requestAnimationFrame(() => spotlightIncident(incidentId))
    },
    [spotlightIncident]
  )

  const focusResponder = useCallback((responder: ResponderUnit) => {
    setFocusedResponderId(responder.responderId)
    toast.info(`Camera locked on ${responder.callsign}`, {
      description: `${responder.responderId} · ${responder.state}`,
    })
  }, [])

  return {
    highlightedId,
    setHighlightedId,
    selectedIncidentId,
    focusedIncidentId,
    focusedResponderId,
    selectIncident,
    closeIncident,
    spotlightIncident,
    frameRouteOnMap,
    focusResponder,
  }
}
