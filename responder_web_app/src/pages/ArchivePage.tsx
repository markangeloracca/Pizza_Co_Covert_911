import { useState, type FormEvent } from 'react'
import { Archive, ArrowLeft, Clock, Lock, ShieldAlert, Unlock, UserRound } from 'lucide-react'
import { ArchiveAuthError, fetchArchiveDetail, fetchArchiveSummaries, fetchShiftDetail, fetchShiftSummaries } from '@/services'
import type { ArchiveLogEntry, ArchivedIncidentDetail, ArchivedIncidentSummary, ArchivedShiftDetail, ArchivedShiftSummary } from '@/types'
import { CATEGORY_LABELS, clockTime, humanize, PRIORITY } from '@/components/labels'

const EVENT_LABELS: Record<string, string> = {
  LOGIN: 'Signed in',
  LOGOUT: 'Signed out',
  PRESENCE_UPDATE: 'Duty status changed',
  DISPATCHED: 'Dispatch received',
  DISPATCH_UPDATED: 'Dispatch information updated',
  ACCEPTED: 'Accepted dispatch',
  DECLINED: 'Declined dispatch',
  EN_ROUTE: 'Reported en route',
  ON_SCENE: 'Reported on scene',
  RESOLVED: 'Reported resolved',
  REASSIGNED: 'Reassigned to another unit',
  WITHDRAWN: 'Stood down by command center',
}

function describeEntry(entry: ArchiveLogEntry): string {
  if (entry.eventType === 'PRESENCE_UPDATE') {
    return entry.status === 'AVAILABLE' ? 'Went on duty' : 'Went off duty'
  }
  return EVENT_LABELS[entry.eventType] ?? humanize(entry.eventType)
}

function dateAndTime(iso: string) {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

function formatDuration(startIso: string, endIso: string) {
  const totalMinutes = Math.max(0, Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours === 0 ? `${minutes} min` : `${hours} h ${minutes} min`
}

type Tab = 'incidents' | 'shifts'

/**
 * Password-gated investigation archive: every responder action, from sign-in through duty
 * changes and incident handling to sign-out, as per-incident reports and full per-shift action
 * reports. The password is separate from the responder's own Keycloak sign-in and is only held
 * in this component's state — it is never persisted to storage.
 */
export function ArchivePage({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState('')
  const [unlockedPassword, setUnlockedPassword] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [tab, setTab] = useState<Tab>('incidents')
  const [incidentSummaries, setIncidentSummaries] = useState<ArchivedIncidentSummary[]>([])
  const [shiftSummaries, setShiftSummaries] = useState<ArchivedShiftSummary[]>([])
  const [selectedIncident, setSelectedIncident] = useState<ArchivedIncidentDetail | null>(null)
  const [selectedShift, setSelectedShift] = useState<ArchivedShiftDetail | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)

  async function unlock(e: FormEvent) {
    e.preventDefault()
    setPending(true)
    setError(null)
    try {
      const [incidents, shifts] = await Promise.all([fetchArchiveSummaries(password), fetchShiftSummaries(password)])
      setIncidentSummaries(incidents)
      setShiftSummaries(shifts)
      setUnlockedPassword(password)
    } catch (err) {
      setError(err instanceof ArchiveAuthError ? err.message : err instanceof Error ? err.message : 'Could not load the archive.')
      setPassword('')
    } finally {
      setPending(false)
    }
  }

  function lock() {
    setUnlockedPassword(null)
    setPassword('')
    setIncidentSummaries([])
    setShiftSummaries([])
    setSelectedIncident(null)
    setSelectedShift(null)
  }

  async function openIncident(incidentId: string) {
    if (!unlockedPassword) return
    setDetailError(null)
    try {
      setSelectedIncident(await fetchArchiveDetail(incidentId, unlockedPassword))
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Could not load this incident.')
    }
  }

  async function openShift(shiftId: string) {
    if (!unlockedPassword) return
    setDetailError(null)
    try {
      setSelectedShift(await fetchShiftDetail(shiftId, unlockedPassword))
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Could not load this shift report.')
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-4 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-3">
        <button onClick={onClose} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
          <ArrowLeft className="h-4 w-4" /> Back to dispatches
        </button>
        {unlockedPassword && (
          <button onClick={lock} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
            <Lock className="h-4 w-4" /> Lock archive
          </button>
        )}
      </header>

      <div className="mt-4 flex items-center gap-2">
        <Archive className="h-5 w-5 text-emerald-400" />
        <h1 className="text-xl font-bold text-white">Investigation archive</h1>
      </div>
      <p className="mt-1 text-sm text-slate-400">Every responder action, from sign-in to sign-out, as incident and shift action reports.</p>

      {!unlockedPassword ? (
        <form onSubmit={unlock} className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
          <label htmlFor="archive-password" className="block text-sm text-slate-300">Investigation password</label>
          <input
            id="archive-password"
            type="password"
            autoFocus
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-white"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && (
            <p role="alert" className="mt-3 flex items-center gap-1.5 text-sm text-red-300">
              <ShieldAlert className="h-4 w-4 shrink-0" /> {error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending || !password}
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-500 px-4 font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
          >
            <Unlock className="h-4 w-4" /> {pending ? 'Checking…' : 'Unlock'}
          </button>
        </form>
      ) : selectedIncident ? (
        <IncidentDetail detail={selectedIncident} onBack={() => setSelectedIncident(null)} />
      ) : selectedShift ? (
        <ShiftDetail detail={selectedShift} onBack={() => setSelectedShift(null)} />
      ) : (
        <div className="mt-6">
          <div className="flex gap-1 rounded-xl bg-slate-900/60 p-1 text-sm font-semibold">
            <button
              onClick={() => setTab('incidents')}
              className={`flex-1 rounded-lg py-2 ${tab === 'incidents' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              Incidents ({incidentSummaries.length})
            </button>
            <button
              onClick={() => setTab('shifts')}
              className={`flex-1 rounded-lg py-2 ${tab === 'shifts' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
            >
              Shift reports ({shiftSummaries.length})
            </button>
          </div>

          {detailError && <p role="alert" className="mt-3 text-sm text-red-300">{detailError}</p>}

          {tab === 'incidents' ? (
            incidentSummaries.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
                No resolved incidents archived yet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/50">
                {incidentSummaries.map((s) => {
                  const priority = PRIORITY[s.priorityLevel ?? ''] ?? { label: humanize(s.priorityLevel), className: 'bg-slate-600 text-white' }
                  return (
                    <li key={s.incidentId}>
                      <button
                        onClick={() => openIncident(s.incidentId)}
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-slate-800/60"
                      >
                        <div className="min-w-0">
                          <p className="flex items-center gap-2 truncate text-slate-200">
                            <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${priority.className}`}>{priority.label}</span>
                            {CATEGORY_LABELS[s.incidentCategory ?? ''] ?? humanize(s.incidentCategory)}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            #{s.incidentId.slice(0, 8).toUpperCase()} · {s.responderId} · resolved {clockTime(s.resolvedAt)}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-slate-500">{s.logEntryCount} log {s.logEntryCount === 1 ? 'entry' : 'entries'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )
          ) : shiftSummaries.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
              No shift reports archived yet — one is created each time a responder signs out.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/50">
              {shiftSummaries.map((s) => (
                <li key={s.shiftId}>
                  <button
                    onClick={() => openShift(s.shiftId)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-slate-800/60"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate text-slate-200">
                        <UserRound className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        {s.responderName ?? s.responderId} {s.responderCallsign ? `· ${s.responderCallsign}` : ''}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {dateAndTime(s.loginAt)} → {clockTime(s.logoutAt)} · {formatDuration(s.loginAt, s.logoutAt)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-500">{s.logEntryCount} {s.logEntryCount === 1 ? 'action' : 'actions'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

function IncidentDetail({ detail, onBack }: { detail: ArchivedIncidentDetail; onBack: () => void }) {
  const { summary, entries } = detail
  const priority = PRIORITY[summary.priorityLevel ?? ''] ?? { label: humanize(summary.priorityLevel), className: 'bg-slate-600 text-white' }
  return (
    <div className="mt-6">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> All archived incidents
      </button>

      <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${priority.className}`}>{priority.label}</span>
          <h2 className="text-lg font-bold text-white">{CATEGORY_LABELS[summary.incidentCategory ?? ''] ?? humanize(summary.incidentCategory)}</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          #{summary.incidentId.slice(0, 8).toUpperCase()} · responder {summary.responderId}
          {summary.subject?.name ? ` · ${summary.subject.name}` : ''}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Dispatched {summary.dispatchedAt ? clockTime(summary.dispatchedAt) : '—'} · Resolved {clockTime(summary.resolvedAt)} · Archived {clockTime(summary.archivedAt)}
        </p>
      </div>

      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Activity log ({entries.length})</h3>
      <ActivityTimeline entries={entries} />
    </div>
  )
}

function ShiftDetail({ detail, onBack }: { detail: ArchivedShiftDetail; onBack: () => void }) {
  const { summary, entries } = detail
  return (
    <div className="mt-6">
      <button onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" /> All shift reports
      </button>

      <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-400">
          <UserRound className="h-3.5 w-3.5" /> Shift action report
        </p>
        <h2 className="mt-1 text-lg font-bold text-white">
          {summary.responderName ?? summary.responderId}
          {summary.responderCallsign ? ` — ${summary.responderCallsign}` : ''}
        </h2>
        <p className="mt-0.5 text-xs text-slate-500">Responder ID: {summary.responderId} · Shift #{summary.shiftId.slice(0, 8).toUpperCase()}</p>
        <dl className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Signed in</dt>
            <dd className="text-slate-200">{dateAndTime(summary.loginAt)}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Signed out</dt>
            <dd className="text-slate-200">{dateAndTime(summary.logoutAt)}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs uppercase tracking-wide text-slate-500"><Clock className="h-3 w-3" /> Duration</dt>
            <dd className="text-slate-200">{formatDuration(summary.loginAt, summary.logoutAt)}</dd>
          </div>
        </dl>
      </div>

      <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Full action log ({entries.length})</h3>
      <ActivityTimeline entries={entries} />
    </div>
  )
}

function ActivityTimeline({ entries }: { entries: ArchiveLogEntry[] }) {
  return (
    <ol className="mt-2 space-y-2">
      {entries.map((entry) => (
        <li key={entry.logId} className="rounded-xl border border-slate-800 bg-slate-900/50 px-3 py-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-200">{describeEntry(entry)}</span>
            <span className="shrink-0 font-mono text-xs text-slate-500">{clockTime(entry.occurredAt)}</span>
          </div>
          {entry.incidentId && (
            <p className="mt-0.5 text-xs text-slate-500">incident #{entry.incidentId.slice(0, 8).toUpperCase()}</p>
          )}
          {(entry.reason || (entry.lat != null && entry.lng != null)) && (
            <p className="mt-0.5 text-xs text-slate-400">
              {entry.reason && <>reason: {entry.reason} </>}
              {entry.lat != null && entry.lng != null && <>· {entry.lat.toFixed(5)}, {entry.lng.toFixed(5)}</>}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}
