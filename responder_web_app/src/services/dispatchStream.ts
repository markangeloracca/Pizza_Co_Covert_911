// Live dispatch alerts: Server-Sent Events from responder_service, read with fetch so the Keycloak token can be sent
import type { Dispatch, StreamState } from '@/types'
import { AuthError } from './auth'
import { authorizedFetch } from './api'

export type StreamEvent =
  | { type: 'snapshot'; serverTime: string; dispatches: Dispatch[] }
  | { type: 'dispatch:assigned' | 'dispatch:updated' | 'dispatch:revoked'; dispatch: Dispatch }

interface Handlers {
  onEvent: (event: StreamEvent) => void
  onStateChange: (state: StreamState) => void
  onAuthLost: () => void
}

const RETRY_DELAYS_MS = [500, 1_000, 2_000, 5_000, 10_000]
/** The server sends a keep-alive every 10 s; missing two of them means the connection is dead. */
const STALL_TIMEOUT_MS = 25_000

function parseEvent(block: string): StreamEvent | null {
  let name = 'message'
  const data: string[] = []
  for (const line of block.split('\n')) {
    if (line.startsWith('event:')) name = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''))
  }
  if (data.length === 0) return null
  const payload = JSON.parse(data.join('\n'))
  if (name === 'snapshot') return { type: 'snapshot', serverTime: payload.serverTime, dispatches: payload.dispatches }
  if (name === 'dispatch:assigned' || name === 'dispatch:updated' || name === 'dispatch:revoked') {
    return { type: name, dispatch: payload as Dispatch }
  }
  return null
}

/** Keeps a live connection open, reconnecting with backoff. Returns a function that closes it. */
export function openDispatchStream({ onEvent, onStateChange, onAuthLost }: Handlers): () => void {
  let closed = false
  let attempt = 0
  let controller: AbortController | null = null
  let retryTimer: ReturnType<typeof setTimeout> | undefined

  const connect = async () => {
    controller = new AbortController()
    const stall = { timer: undefined as ReturnType<typeof setTimeout> | undefined }
    const resetStallTimer = () => {
      clearTimeout(stall.timer)
      stall.timer = setTimeout(() => controller?.abort(), STALL_TIMEOUT_MS)
    }
    onStateChange(attempt === 0 ? 'connecting' : 'reconnecting')
    try {
      const response = await authorizedFetch('/api/v1/responders/stream', {
        headers: { Accept: 'text/event-stream' },
        signal: controller.signal,
        cache: 'no-store',
      })
      if (!response.ok || !response.body) throw new Error(`Stream failed (${response.status})`)

      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      resetStallTimer()
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        resetStallTimer()
        buffer += value.replace(/\r\n/g, '\n')
        let boundary = buffer.indexOf('\n\n')
        while (boundary !== -1) {
          const event = parseEvent(buffer.slice(0, boundary))
          buffer = buffer.slice(boundary + 2)
          if (event) {
            if (event.type === 'snapshot') {
              attempt = 0
              onStateChange('live')
            }
            onEvent(event)
          }
          boundary = buffer.indexOf('\n\n')
        }
      }
    } catch (error) {
      if (error instanceof AuthError) {
        closed = true
        onAuthLost()
        return
      }
    } finally {
      clearTimeout(stall.timer)
    }
    if (closed) return
    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)]
    attempt += 1
    onStateChange('reconnecting')
    retryTimer = setTimeout(() => void connect(), delay)
  }

  void connect()
  return () => {
    closed = true
    clearTimeout(retryTimer)
    controller?.abort()
  }
}
