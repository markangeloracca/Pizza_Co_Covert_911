import { useCallback, useEffect, useRef, useState } from 'react'
import { Archive, BellRing, LogOut, X } from 'lucide-react'
import { ConnectionBadge, DispatchCard, DispatchHistory, DutyPanel } from '@/components'
import { unlockAlerts, useAlert, useDispatchFeed, useLocation, usePresence, useReverseGeocode } from '@/hooks'
import { ApiError, fetchDispatches, logout, logSessionLogout, reportStatus, updatePresence } from '@/services'
import type { Coordinates, Dispatch, ResponderAction, ResponderSession } from '@/types'
import { ArchivePage } from './ArchivePage'

const DUTY_KEY = 'pizzaco.responder.onDuty'
const LOCATION_KEY = 'pizzaco.responder.locationSource'
const PICKED_KEY = 'pizzaco.responder.pickedLocation'
const MID_CALL_ISSUE_KEY = 'pizzaco.responder.midCallIssue'
const MID_CALL_ISSUE_MS = 30 * 60 * 1000

function readStored(key: string): string | null {
  try {
    return sessionStorage.getItem(key)
  } catch {
    return null
  }
}

function store(key: string, value: string) {
  try {
    sessionStorage.setItem(key, value)
  } catch {
    // Storage unavailable: the choice lasts until reload.
  }
}

function clearStored(key: string) {
  try {
    sessionStorage.removeItem(key)
  } catch {
    // Storage unavailable: nothing to clear.
  }
}

const isActive = (d: Dispatch) => !['RESOLVED', 'DECLINED', 'REASSIGNED', 'WITHDRAWN'].includes(d.status)
// Offered (DISPATCHED) doesn't count as accepted — only once the responder has committed.
const isAccepted = (d: Dispatch) => ['ACCEPTED', 'EN_ROUTE', 'ON_SCENE'].includes(d.status)

export function ResponderDashboard({ session }: { session: ResponderSession }) {
  // null = not chosen yet this session; nothing is reported until the responder chooses
  const [onDuty, setOnDuty] = useState<boolean | null>(() => {
    const stored = readStored(DUTY_KEY)
    return stored === null ? null : stored === 'true'
  })
  const [locationSource, setLocationSource] = useState(() => readStored(LOCATION_KEY) ?? 'gps')
  const [banner, setBanner] = useState<{ kind: 'new' | 'revoked'; text: string } | null>(null)
  const [showArchive, setShowArchive] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [pickedLocation, setPickedLocation] = useState<Coordinates | null>(() => {
    try {
      const saved = readStored(PICKED_KEY)
      return saved ? (JSON.parse(saved) as Coordinates) : null
    } catch {
      return null
    }
  })
  const { location, error: locationError } = useLocation(locationSource, pickedLocation)
  const locationAddress = useReverseGeocode(location)
  const presenceError = usePresence(onDuty, location)
  const { alert, acknowledge } = useAlert()
  // Dispatches we auto-corrected away: still DISPATCHED/left as-is in our own records (we never
  // decline on the responder's behalf without telling them), but command center has already been
  // told this device can't take it, so it should never render as if we're still holding it.
  const autoHandledIds = useRef<Set<string>>(new Set())
  const [midCallIssue, setMidCallIssue] = useState<{ reason: string; startedAt: number } | null>(() => {
    try {
      const saved = readStored(MID_CALL_ISSUE_KEY)
      return saved ? (JSON.parse(saved) as { reason: string; startedAt: number }) : null
    } catch {
      return null
    }
  })

  const onNewDispatch = useCallback(
    (d: Dispatch) => {
      if (midCallIssue) {
        // Command center still thinks we're available while this device is sorting out a
        // problem it reported itself — decline this one so it reaches a responder who actually
        // can go, without ever bothering this one with it.
        autoHandledIds.current.add(d.incidentId)
        reportStatus(d.incidentId, 'DECLINED', location, `Still resolving: ${midCallIssue.reason}`).catch(() => undefined)
        return
      }
      if (onDuty !== true) {
        // Command center still thinks we're available (e.g. a stale presence from a dropped
        // session). Re-asserting off-duty presence — not declining — tells it the truth: the
        // command center already re-triages an incident still held by a responder who just
        // went off duty, so this reaches another responder without this one ever looking like
        // it deliberately rejected the dispatch.
        autoHandledIds.current.add(d.incidentId)
        updatePresence(false, location).catch(() => undefined)
        return
      }
      alert('New distress-alert dispatch', d.location?.fullAddress ?? 'Open the responder app for details')
      setBanner({ kind: 'new', text: 'New distress-alert dispatch — review and accept below.' })
    },
    [alert, onDuty, location, midCallIssue],
  )
  const onRevoked = useCallback((d: Dispatch) => {
    const ref = `#${d.incidentId.slice(0, 8).toUpperCase()}`
    setBanner({
      kind: 'revoked',
      text:
        d.status === 'WITHDRAWN'
          ? `Command center stood you down from ${ref}. No further action is needed.`
          : `Command center reassigned ${ref} to another unit.`,
    })
  }, [])
  const { dispatches, streamState, alertLatencyMs, upsert } = useDispatchFeed({ onNewDispatch, onRevoked })

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  // If the responder forgets to clear it themselves, this device starts accepting dispatches
  // again on its own after 30 minutes.
  useEffect(() => {
    if (midCallIssue && now - midCallIssue.startedAt >= MID_CALL_ISSUE_MS) {
      setMidCallIssue(null)
      clearStored(MID_CALL_ISSUE_KEY)
    }
  }, [now, midCallIssue])

  const active = dispatches
    .filter(isActive)
    .filter((d) => !autoHandledIds.current.has(d.incidentId))
    .sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime())
  const hasAcceptedDispatch = active.some(isAccepted)
  const finished = dispatches
    .filter((d) => !isActive(d))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())

  const refresh = useCallback(async () => {
    const latest = await fetchDispatches().catch(() => null)
    latest?.forEach(upsert)
  }, [upsert])

  const handleAction = useCallback(
    async (dispatch: Dispatch, action: ResponderAction, reason?: string) => {
      acknowledge()
      setBanner(null)
      try {
        await reportStatus(dispatch.incidentId, action, location, reason)
      } catch (e) {
        // Someone else changed it (e.g. reassigned): show the current state before the error
        if (e instanceof ApiError && (e.status === 409 || e.status === 404)) await refresh()
        throw e
      }
      if (action === 'DECLINED' && dispatch.status === 'EN_ROUTE') {
        // A transfer request, not a plain decline — this device isn't ready for another
        // dispatch instantly; it stays paused until the responder clears it or 30 minutes pass.
        const next = { reason: reason ?? 'Unable to continue', startedAt: Date.now() }
        setMidCallIssue(next)
        store(MID_CALL_ISSUE_KEY, JSON.stringify(next))
      }
      await refresh()
    },
    [acknowledge, location, refresh],
  )

  function resolveMidCallIssue() {
    setMidCallIssue(null)
    clearStored(MID_CALL_ISSUE_KEY)
  }

  /** The responder says the problem is sorted: tell the command center they can take work again. */
  function declareReady() {
    resolveMidCallIssue()
    if (onDuty) updatePresence(true, location, true).catch(() => undefined)
  }

  function toggleDuty() {
    unlockAlerts()
    const next = !onDuty
    setOnDuty(next)
    store(DUTY_KEY, String(next))
    if (!next) resolveMidCallIssue()
  }

  function pickLocation(next: Coordinates) {
    setPickedLocation(next)
    store(PICKED_KEY, JSON.stringify(next))
  }

  function changeLocationSource(source: string) {
    setLocationSource(source)
    store(LOCATION_KEY, source)
  }

  async function signOut() {
    if (onDuty) await updatePresence(false, location).catch(() => undefined)
    store(DUTY_KEY, 'false')
    resolveMidCallIssue()
    await logSessionLogout().catch(() => undefined) // best-effort, and must run before the token is cleared
    await logout()
  }

  if (showArchive) {
    return <ArchivePage onClose={() => setShowArchive(false)} />
  }

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-16 pt-4 sm:px-6 lg:px-8">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-400">{session.callsign}</p>
          <h1 className="truncate text-xl font-bold text-white">{session.name}</h1>
          {session.specialization && <p className="text-xs text-slate-500">{session.specialization.replace(/_/g, ' ').toLowerCase()}</p>}
        </div>
        <div className="flex items-center gap-2">
          <ConnectionBadge state={streamState} />
          <button
            onClick={() => setShowArchive(true)}
            title="Investigation archive"
            className="rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Open investigation archive"
          >
            <Archive className="h-5 w-5" />
          </button>
          <button
            onClick={signOut}
            disabled={active.length > 0}
            title={active.length > 0 ? 'Finish or decline your active dispatch first' : 'Sign out'}
            className="rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-30"
            aria-label="Sign out"
          >
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>

      {banner && (
        <div
          role="alert"
          className={`mt-4 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold ${
            banner.kind === 'new' ? 'animate-pulse bg-red-600 text-white' : 'bg-amber-400 text-slate-950'
          }`}
        >
          <BellRing className="h-5 w-5 shrink-0" />
          <span className="flex-1">{banner.text}</span>
          <button
            onClick={() => {
              acknowledge()
              setBanner(null)
            }}
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr] lg:items-start">
        <div className="lg:sticky lg:top-6">
          <DutyPanel
            onDuty={onDuty === true}
            canGoOffDuty={active.length === 0}
            hasAcceptedDispatch={hasAcceptedDispatch}
            midCallIssue={
              midCallIssue
                ? { reason: midCallIssue.reason, secondsRemaining: Math.max(0, Math.ceil((midCallIssue.startedAt + MID_CALL_ISSUE_MS - now) / 1000)) }
                : null
            }
            onResolveMidCallIssue={declareReady}
            onToggle={toggleDuty}
            locationSource={locationSource}
            onLocationSourceChange={changeLocationSource}
            location={location}
            locationAddress={locationAddress}
            locationError={locationError}
            presenceError={presenceError}
            pickedLocation={pickedLocation}
            onPickLocation={pickLocation}
          />
        </div>

        <div className="space-y-8">
          <section className="space-y-4" aria-label="Active dispatches">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {active.length > 1 ? `${active.length} active dispatches` : 'Current dispatch'}
            </h2>
            {active.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
                {midCallIssue
                  ? 'Paused while you sort out your mid-call issue — see Duty status to clear it.'
                  : onDuty
                    ? 'Standing by. You’ll be alerted the moment the command center dispatches you.'
                    : 'Go on duty to receive distress-alert dispatches.'}
              </p>
            ) : (
              <div className={active.length > 1 ? 'grid gap-4 xl:grid-cols-2' : ''}>
                {active.map((d) => (
                  <DispatchCard
                    key={d.incidentId}
                    dispatch={d}
                    myLocation={location}
                    callsign={session.callsign}
                    alertLatencyMs={alertLatencyMs.get(d.incidentId)}
                    now={now}
                    onAction={handleAction}
                  />
                ))}
              </div>
            )}
          </section>

          <DispatchHistory dispatches={finished} />
        </div>
      </div>
    </div>
  )
}
