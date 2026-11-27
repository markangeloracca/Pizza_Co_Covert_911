// REST client for the responder APIs on responder_service, via api-gateway
import type { Coordinates, Dispatch, ResponderAction } from '@/types'
import { AuthError, getAccessToken } from './auth'

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Authenticated fetch: adds the bearer token and retries once with a fresh token on 401. */
export async function authorizedFetch(path: string, init: RequestInit = {}, retried = false): Promise<Response> {
  const token = await getAccessToken(retried)
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  })
  if (response.status === 401 && !retried) {
    return authorizedFetch(path, init, true)
  }
  if (response.status === 401) {
    throw new AuthError('Your session has ended. Please sign in again.')
  }
  return response
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await authorizedFetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...init.headers },
    })
  } catch (error) {
    if (error instanceof AuthError) throw error
    throw new ApiError(0, 'No connection. Check your network and try again.')
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    throw new ApiError(response.status, body?.message ?? `Request failed (${response.status})`)
  }
  return (await response.json()) as T
}

const dispatchPath = (incidentId: string) => `/api/v1/responders/dispatches/${encodeURIComponent(incidentId)}`

export function fetchDispatches(): Promise<Dispatch[]> {
  return request('/api/v1/responders/dispatches')
}

/** Logs the start of the shift; call right after sign-in succeeds. */
export function logSessionLogin(): Promise<unknown> {
  return request('/api/v1/responders/session/login', { method: 'POST' })
}

/** Logs the end of the shift and archives its full action report; call before the Keycloak sign-out request. */
export function logSessionLogout(): Promise<unknown> {
  return request('/api/v1/responders/session/logout', { method: 'POST' })
}

/**
 * Reports duty status and position. `ready` is sent only when the responder clears a mid-call
 * issue: the command center keeps a unit that asked for a transfer UNAVAILABLE through routine
 * heartbeats, and only this tells it the problem is over before its 30-minute window ends.
 */
export function updatePresence(onDuty: boolean, location: Coordinates | null, ready = false): Promise<unknown> {
  return request('/api/v1/responders/presence', {
    method: 'POST',
    body: JSON.stringify({
      status: onDuty ? 'AVAILABLE' : 'OFF_DUTY',
      lat: location?.latitude ?? null,
      lng: location?.longitude ?? null,
      ...(ready ? { ready: true } : {}),
    }),
  })
}

/** Reports the responder's decision or progress; the command center gets it via dispatches.status-changed. */
export function reportStatus(
  incidentId: string,
  action: ResponderAction,
  location: Coordinates | null,
  reason?: string,
): Promise<unknown> {
  const position = { lat: location?.latitude ?? null, lng: location?.longitude ?? null }
  if (action === 'ACCEPTED') {
    return request(`${dispatchPath(incidentId)}/accept`, { method: 'POST', body: JSON.stringify(position) })
  }
  if (action === 'DECLINED') {
    return request(`${dispatchPath(incidentId)}/decline`, { method: 'POST', body: JSON.stringify({ ...position, reason }) })
  }
  return request(`${dispatchPath(incidentId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ ...position, status: action }),
  })
}
