import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchDispatches, logout, openDispatchStream, type StreamEvent } from '@/services'
import type { Dispatch, StreamState } from '@/types'

const FALLBACK_POLL_MS = 10_000

/**
 * Whether `incoming` is at least as recent as `current`. Stream events, snapshots and refetches
 * can arrive out of order (a fetch started before a withdrawal can resolve after it), so an older
 * copy must never overwrite a newer one, or a stood-down call would come back as active.
 */
function isAtLeastAsRecent(incoming: Dispatch, current: Dispatch | undefined): boolean {
  if (!current) return true
  const incomingAt = Date.parse(incoming.updatedAt)
  const currentAt = Date.parse(current.updatedAt)
  if (Number.isNaN(incomingAt) || Number.isNaN(currentAt)) return true
  if (incomingAt !== currentAt) return incomingAt > currentAt
  // Same millisecond: the copy that has seen more status changes is the newer one.
  return (incoming.statusHistory?.length ?? 0) >= (current.statusHistory?.length ?? 0)
}

interface Options {
  /** Called once per new distress-alert dispatch. */
  onNewDispatch: (dispatch: Dispatch) => void
  /** Called when the command center gives one of this responder's dispatches to someone else. */
  onRevoked: (dispatch: Dispatch) => void
}

/**
 * The responder's dispatches, kept current by the live stream. If the stream is down, it polls every
 * 10 s until the stream is back so nothing is missed.
 */
export function useDispatchFeed({ onNewDispatch, onRevoked }: Options) {
  const [dispatches, setDispatches] = useState<Map<string, Dispatch>>(new Map())
  const [streamState, setStreamState] = useState<StreamState>('connecting')
  /** Milliseconds from the command center dispatching to this device showing the alert. */
  const [alertLatencyMs, setAlertLatencyMs] = useState<Map<string, number>>(new Map())
  const callbacks = useRef({ onNewDispatch, onRevoked })
  callbacks.current = { onNewDispatch, onRevoked }
  const known = useRef(new Set<string>())

  const upsert = useCallback((dispatch: Dispatch) => {
    setDispatches((previous) =>
      isAtLeastAsRecent(dispatch, previous.get(dispatch.incidentId))
        ? new Map(previous).set(dispatch.incidentId, dispatch)
        : previous,
    )
  }, [])

  const replaceAll = useCallback((list: Dispatch[], announceNew: boolean) => {
    for (const dispatch of list) {
      const isNew = !known.current.has(dispatch.incidentId)
      known.current.add(dispatch.incidentId)
      if (isNew && announceNew && dispatch.status === 'DISPATCHED') callbacks.current.onNewDispatch(dispatch)
    }
    // The list is the full set, but keep whichever copy of each dispatch is newer.
    setDispatches(
      (previous) =>
        new Map(
          list.map((d) => {
            const current = previous.get(d.incidentId)
            return [d.incidentId, isAtLeastAsRecent(d, current) ? d : current!]
          }),
        ),
    )
  }, [])

  useEffect(() => {
    let firstSnapshot = true
    const handle = (event: StreamEvent) => {
      if (event.type === 'snapshot') {
        // Dispatches that arrived while disconnected still raise an alert
        replaceAll(event.dispatches, !firstSnapshot)
        firstSnapshot = false
        return
      }
      const { dispatch } = event
      if (event.type === 'dispatch:assigned') {
        known.current.add(dispatch.incidentId)
        setAlertLatencyMs((previous) =>
          new Map(previous).set(dispatch.incidentId, Math.max(0, Date.now() - new Date(dispatch.occurredAt).getTime())),
        )
        upsert(dispatch)
        callbacks.current.onNewDispatch(dispatch)
      } else if (event.type === 'dispatch:revoked') {
        upsert(dispatch)
        callbacks.current.onRevoked(dispatch)
      } else {
        upsert(dispatch)
      }
    }
    return openDispatchStream({
      onEvent: handle,
      onStateChange: setStreamState,
      onAuthLost: () => void logout(),
    })
  }, [replaceAll, upsert])

  useEffect(() => {
    if (streamState === 'live') return
    const timer = setInterval(() => {
      fetchDispatches().then((list) => replaceAll(list, true)).catch(() => undefined)
    }, FALLBACK_POLL_MS)
    return () => clearInterval(timer)
  }, [streamState, replaceAll])

  return { dispatches: [...dispatches.values()], streamState, alertLatencyMs, upsert }
}
