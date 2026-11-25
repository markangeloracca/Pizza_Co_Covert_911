// Live dispatch alerts: Engine.IO v4 / Socket.IO v4 long-polling from responder_service,
// mounted under /api/v1/responders/socket.io so api-gateway's existing ROLE_RESPONDER JWT
// check + X-User-Id header relay apply to every poll — same auth boundary as every other
// responder API call.
import { io, type Socket } from 'socket.io-client'
import type { Dispatch, StreamState } from '@/types'
import { AuthError, getAccessToken, loadSession, onSessionChange } from './auth'
import { API_BASE } from './api'

export type StreamEvent =
  | { type: 'snapshot'; serverTime: string; dispatches: Dispatch[] }
  | { type: 'dispatch:assigned' | 'dispatch:updated' | 'dispatch:revoked'; dispatch: Dispatch }

interface Handlers {
  onEvent: (event: StreamEvent) => void
  onStateChange: (state: StreamState) => void
  onAuthLost: () => void
}

const RETRY_DELAYS_MS = [500, 1_000, 2_000, 5_000, 10_000]
/** Recreate the socket this long before the access token expires, so a fresh one is always used. */
const REFRESH_MARGIN_BEFORE_EXPIRY_MS = 45_000

/** Keeps a live connection open, reconnecting with backoff. Returns a function that closes it. */
export function openDispatchStream({ onEvent, onStateChange, onAuthLost }: Handlers): () => void {
  let closed = false
  let attempt = 0
  let socket: Socket | null = null
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let refreshTimer: ReturnType<typeof setTimeout> | undefined

  const teardownSocket = () => {
    clearTimeout(refreshTimer)
    socket?.removeAllListeners()
    socket?.disconnect()
    socket = null
  }

  const retry = () => {
    teardownSocket()
    if (closed) return
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]
    attempt += 1
    onStateChange('reconnecting')
    retryTimer = setTimeout(() => void connect(), delay)
  }

  const scheduleProactiveRefresh = () => {
    clearTimeout(refreshTimer)
    const expiresAt = loadSession()?.accessTokenExpiresAt
    const delay = expiresAt ? Math.max(0, expiresAt - Date.now() - REFRESH_MARGIN_BEFORE_EXPIRY_MS) : REFRESH_MARGIN_BEFORE_EXPIRY_MS
    refreshTimer = setTimeout(retry, delay)
  }

  const connect = async () => {
    onStateChange(attempt === 0 ? 'connecting' : 'reconnecting')
    let token: string
    try {
      token = await getAccessToken(attempt > 0)
    } catch (error) {
      if (error instanceof AuthError) {
        closed = true
        onAuthLost()
        return
      }
      retry()
      return
    }

    socket = io(API_BASE || window.location.origin, {
      path: '/api/v1/responders/socket.io',
      transports: ['polling'],
      upgrade: false,
      // Retries are driven by this module (so a fresh token is fetched every time); the
      // library's own reconnection would otherwise keep reusing the now-stale extraHeaders.
      reconnection: false,
      extraHeaders: { Authorization: `Bearer ${token}` },
    })

    socket.on('snapshot', (payload: { serverTime: string; dispatches: Dispatch[] }) => {
      attempt = 0
      onStateChange('live')
      scheduleProactiveRefresh()
      onEvent({ type: 'snapshot', serverTime: payload.serverTime, dispatches: payload.dispatches })
    })
    for (const type of ['dispatch:assigned', 'dispatch:updated', 'dispatch:revoked'] as const) {
      socket.on(type, (dispatch: Dispatch) => onEvent({ type, dispatch }))
    }
    socket.on('connect_error', retry)
    socket.on('disconnect', (reason) => {
      if (reason !== 'io client disconnect') retry()
    })
  }

  const unsubscribeSessionChange = onSessionChange((session) => {
    if (!session) {
      closed = true
      teardownSocket()
      clearTimeout(retryTimer)
    }
  })

  void connect()
  return () => {
    closed = true
    clearTimeout(retryTimer)
    teardownSocket()
    unsubscribeSessionChange()
  }
}
