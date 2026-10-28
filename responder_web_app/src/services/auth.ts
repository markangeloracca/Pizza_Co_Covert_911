// Keycloak sign-in for responders (realm pizza-co, client responder-app, role ROLE_RESPONDER)
import type { ResponderSession } from '@/types'

const KEYCLOAK_URL = import.meta.env.VITE_KEYCLOAK_URL ?? ''
const REALM = import.meta.env.VITE_KEYCLOAK_REALM || 'pizza-co'
const CLIENT_ID = import.meta.env.VITE_KEYCLOAK_CLIENT_ID || 'responder-app'
const OIDC_BASE = `${KEYCLOAK_URL}/realms/${REALM}/protocol/openid-connect`
const SESSION_KEY = 'pizzaco.responder.session'
const REFRESH_MARGIN_MS = 30_000

interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
  refresh_expires_in: number
}

interface AccessTokenClaims {
  sub: string
  preferred_username?: string
  name?: string
  unit_callsign?: string
  specialization?: string
  realm_access?: { roles?: string[] }
}

export class AuthError extends Error {}

function decodeClaims(jwt: string): AccessTokenClaims {
  const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  const json = decodeURIComponent(
    atob(payload)
      .split('')
      .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
      .join(''),
  )
  return JSON.parse(json) as AccessTokenClaims
}

function toSession(tokens: TokenResponse): ResponderSession {
  const claims = decodeClaims(tokens.access_token)
  if (!claims.realm_access?.roles?.includes('ROLE_RESPONDER')) {
    throw new AuthError('This account is not a responder account.')
  }
  const now = Date.now()
  return {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    accessTokenExpiresAt: now + tokens.expires_in * 1000,
    refreshTokenExpiresAt: tokens.refresh_expires_in > 0 ? now + tokens.refresh_expires_in * 1000 : Number.MAX_SAFE_INTEGER,
    // Matches the X-User-Id the gateway forwards: the username, e.g. responder1
    responderId: claims.preferred_username ?? claims.sub,
    username: claims.preferred_username ?? claims.sub,
    name: claims.name ?? claims.preferred_username ?? 'Responder',
    callsign: claims.unit_callsign ?? claims.preferred_username ?? 'UNIT',
    specialization: claims.specialization ?? null,
  }
}

async function requestTokens(form: Record<string, string>): Promise<TokenResponse> {
  let response: Response
  try {
    response = await fetch(`${OIDC_BASE}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: CLIENT_ID, ...form }),
    })
  } catch {
    throw new AuthError('Sign-in service is unreachable. Check your connection and try again.')
  }
  if (response.status === 400 || response.status === 401) {
    throw new AuthError('Incorrect username or password.')
  }
  if (!response.ok) {
    throw new AuthError(`Sign-in failed (${response.status}). Please try again.`)
  }
  return (await response.json()) as TokenResponse
}

export function loadSession(): ResponderSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    const session = raw ? (JSON.parse(raw) as ResponderSession) : null
    return session && session.refreshTokenExpiresAt > Date.now() ? session : null
  } catch {
    return null
  }
}

function saveSession(session: ResponderSession | null) {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // Storage unavailable (private mode): the session lasts until the tab is reloaded.
  }
}

let current: ResponderSession | null = loadSession()
let refreshing: Promise<ResponderSession> | null = null
const listeners = new Set<(session: ResponderSession | null) => void>()

function setSession(session: ResponderSession | null) {
  current = session
  saveSession(session)
  listeners.forEach((listener) => listener(session))
}

export function onSessionChange(listener: (session: ResponderSession | null) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export async function login(username: string, password: string): Promise<ResponderSession> {
  const session = toSession(await requestTokens({ grant_type: 'password', username, password, scope: 'openid profile email' }))
  setSession(session)
  return session
}

/** A token that is valid for at least 30 more seconds, refreshing it if needed (one refresh at a time). */
export async function getAccessToken(forceRefresh = false): Promise<string> {
  if (!current) throw new AuthError('Please sign in.')
  if (!forceRefresh && current.accessTokenExpiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return current.accessToken
  }
  refreshing ??= requestTokens({ grant_type: 'refresh_token', refresh_token: current.refreshToken })
    .then(toSession)
    .then((session) => {
      setSession(session)
      return session
    })
    .catch((error) => {
      setSession(null)
      throw error instanceof AuthError ? new AuthError('Your session has ended. Please sign in again.') : error
    })
    .finally(() => {
      refreshing = null
    })
  return (await refreshing).accessToken
}

export async function logout(): Promise<void> {
  const session = current
  setSession(null)
  if (!session) return
  // End the Keycloak session too; best-effort, the local session is already gone.
  await fetch(`${OIDC_BASE}/logout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, refresh_token: session.refreshToken }),
  }).catch(() => undefined)
}
