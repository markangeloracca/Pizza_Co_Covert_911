// REST client for the password-gated investigation archive on responder_service
import type { ArchivedIncidentDetail, ArchivedIncidentSummary, ArchivedShiftDetail, ArchivedShiftSummary } from '@/types'
import { ApiError, authorizedFetch } from './api'

/** The investigation password was missing or wrong (archive endpoints answer 403), not a signed-in-session problem. */
export class ArchiveAuthError extends Error {}

async function archiveRequest<T>(path: string, password: string): Promise<T> {
  let response: Response
  try {
    response = await authorizedFetch(path, { headers: { 'X-Archive-Password': password, Accept: 'application/json' } })
  } catch (error) {
    if (error instanceof Error) throw error
    throw new ApiError(0, 'No connection. Check your network and try again.')
  }
  if (response.status === 403) {
    throw new ArchiveAuthError('Incorrect investigation password.')
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string } | null
    throw new ApiError(response.status, body?.message ?? `Request failed (${response.status})`)
  }
  return (await response.json()) as T
}

export function fetchArchiveSummaries(password: string): Promise<ArchivedIncidentSummary[]> {
  return archiveRequest('/api/v1/responders/archive', password)
}

export function fetchArchiveDetail(incidentId: string, password: string): Promise<ArchivedIncidentDetail> {
  return archiveRequest(`/api/v1/responders/archive/${encodeURIComponent(incidentId)}`, password)
}

export function fetchShiftSummaries(password: string): Promise<ArchivedShiftSummary[]> {
  return archiveRequest('/api/v1/responders/archive/shifts', password)
}

export function fetchShiftDetail(shiftId: string, password: string): Promise<ArchivedShiftDetail> {
  return archiveRequest(`/api/v1/responders/archive/shifts/${encodeURIComponent(shiftId)}`, password)
}
