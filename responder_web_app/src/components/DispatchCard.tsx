import { useState } from 'react'
import { AlertTriangle, MapPin, Navigation, Phone, ShieldAlert, Timer, User, Zap } from 'lucide-react'
import { useRoute } from '@/hooks'
import type { Coordinates, Dispatch, ResponderAction } from '@/types'
import { DispatchMap } from './DispatchMap'
import { NavigationOverlay } from './NavigationOverlay'
import { StatusTracker } from './StatusTracker'
import { CATEGORY_LABELS, distanceKm, FLAGS, humanize, PRIORITY, routeSummary, SUSPECT, timeAgo } from './labels'

interface Props {
  dispatch: Dispatch
  myLocation: Coordinates | null
  callsign: string
  alertLatencyMs: number | undefined
  now: number
  onAction: (dispatch: Dispatch, action: ResponderAction, reason?: string) => Promise<void>
}

/** The next step(s) a responder can take from each status. */
const NEXT_ACTIONS: Partial<Record<Dispatch['status'], { action: ResponderAction; label: string }[]>> = {
  DISPATCHED: [{ action: 'ACCEPTED', label: 'Accept dispatch' }],
  ACCEPTED: [{ action: 'EN_ROUTE', label: 'I’m en route' }],
  EN_ROUTE: [{ action: 'ON_SCENE', label: 'Arrived on scene' }],
  ON_SCENE: [{ action: 'RESOLVED', label: 'Resolve incident' }],
}

export function DispatchCard({ dispatch, myLocation, callsign, alertLatencyMs, now, onAction }: Props) {
  const [pending, setPending] = useState<ResponderAction | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [confirmResolve, setConfirmResolve] = useState(false)
  const [navigating, setNavigating] = useState(false)

  const priority = PRIORITY[dispatch.priorityLevel ?? ''] ?? { label: humanize(dispatch.priorityLevel), className: 'bg-slate-600 text-white' }
  const suspect = SUSPECT[dispatch.suspectStatus ?? 'UNKNOWN'] ?? { label: humanize(dispatch.suspectStatus), danger: false }
  const lat = dispatch.location?.lat
  const lng = dispatch.location?.lng
  const hasPoint = lat != null && lng != null
  const away = hasPoint && myLocation ? distanceKm(myLocation, lat, lng) : null
  const target = hasPoint ? { latitude: lat, longitude: lng } : null
  const { route, state: routeState } = useRoute(myLocation, target)
  const address = dispatch.location?.fullAddress || dispatch.subject?.homeAddress || 'Address not provided'
  const person = dispatch.subject
  const contact = person?.emergencyContact
  const duress = dispatch.tacticalFlags.includes('COERCION_DURESS_ALERT')
  const canDecline = dispatch.status === 'DISPATCHED' || dispatch.status === 'ACCEPTED'
  // Already committed and en route — this isn't a decline, it's asking the command center to
  // hand this off to someone else because something is now stopping this responder specifically
  // (vehicle trouble, a medical issue, etc.), not because they don't want the call.
  const canRequestTransfer = dispatch.status === 'EN_ROUTE'
  const canResolveEarly = dispatch.status === 'EN_ROUTE'

  async function run(action: ResponderAction, declineReason?: string) {
    if (action === 'RESOLVED' && !confirmResolve) {
      setConfirmResolve(true)
      return
    }
    setPending(action)
    setError(null)
    try {
      await onAction(dispatch, action, declineReason)
      setDeclining(false)
      setConfirmResolve(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed. Please try again.')
    } finally {
      setPending(null)
    }
  }

  return (
    <article
      className={`overflow-hidden rounded-2xl border bg-slate-900 shadow-xl ${
        dispatch.status === 'DISPATCHED' ? 'border-red-500 shadow-red-950/50' : 'border-slate-700'
      }`}
      aria-label={`Dispatch ${dispatch.incidentId}`}
      data-testid="dispatch-card"
      data-incident-id={dispatch.incidentId}
      data-status={dispatch.status}
    >
      <header className={`px-4 py-3 ${dispatch.status === 'DISPATCHED' ? 'bg-red-600/15' : 'bg-slate-800/60'}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${priority.className}`}>{priority.label}</span>
          <h2 className="text-lg font-bold text-white">{CATEGORY_LABELS[dispatch.incidentCategory ?? ''] ?? humanize(dispatch.incidentCategory)}</h2>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
          <span className="font-mono">#{dispatch.incidentId.slice(0, 8).toUpperCase()}</span>
          <span className="inline-flex items-center gap-1"><Timer className="h-3 w-3" /> dispatched {timeAgo(dispatch.occurredAt, now)}</span>
          {alertLatencyMs != null && (
            <span className="inline-flex items-center gap-1 text-emerald-300" title="Time from the command center dispatching to this alert">
              <Zap className="h-3 w-3" /> alert delivered in {(alertLatencyMs / 1000).toFixed(1)} s
            </span>
          )}
        </p>
      </header>

      <div className="space-y-4 p-4">
        {duress && (
          <p className="flex items-start gap-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> Caller was forced to cancel — treat as critical, approach covertly.
          </p>
        )}

        <section aria-label="Hazards">
          <p className={`flex items-start gap-2 text-sm font-semibold ${suspect.danger ? 'text-red-300' : 'text-slate-200'}`}>
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {suspect.label}
          </p>
          {dispatch.tacticalFlags.filter((f) => f !== 'COERCION_DURESS_ALERT').length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {dispatch.tacticalFlags
                .filter((f) => f !== 'COERCION_DURESS_ALERT')
                .map((flag) => (
                  <li key={flag} className="rounded-md bg-amber-400/15 px-2 py-1 text-xs font-medium text-amber-200">
                    {FLAGS[flag] ?? humanize(flag)}
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section aria-label="Location" className="overflow-hidden rounded-xl bg-slate-800/60">
          <div className="p-3">
            <p className="flex items-start gap-2 text-base font-semibold text-white">
              <MapPin className="mt-1 h-4 w-4 shrink-0 text-sky-400" />
              {address}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {target ? routeSummary(route, routeState, myLocation != null) : 'No coordinates — use the address'}
              {away != null && !route && <span className="ml-2 font-semibold text-sky-300">{away.toFixed(1)} km straight line</span>}
            </p>
          </div>
          {target && (
            <>
              <div className="h-52 border-y border-slate-700/60">
                <DispatchMap incident={target} responder={myLocation} route={route} callsign={callsign} interactive="inline" />
              </div>
              <div className="flex items-center gap-3 p-3 text-xs text-slate-500">
                <span className="font-mono">{target.latitude.toFixed(5)}, {target.longitude.toFixed(5)}</span>
                <button
                  onClick={() => setNavigating(true)}
                  className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-sky-500 px-3 font-bold text-slate-950 hover:bg-sky-400"
                >
                  <Navigation className="h-4 w-4" /> Navigate
                </button>
              </div>
            </>
          )}
        </section>
        {navigating && target && (
          <NavigationOverlay
            address={address}
            incident={target}
            responder={myLocation}
            route={route}
            routeState={routeState}
            callsign={callsign}
            onClose={() => setNavigating(false)}
          />
        )}

        <section aria-label="Person in need" className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-500">Person in need</p>
            <p className="flex items-center gap-1.5 text-white"><User className="h-3.5 w-3.5 text-slate-400" /> {person?.name ?? 'Unknown'}</p>
            {person?.phone && (
              <a className="mt-0.5 inline-flex items-center gap-1.5 text-sky-400 hover:underline" href={`tel:${person.phone}`}>
                <Phone className="h-3.5 w-3.5" /> {person.phone}
              </a>
            )}
            {person?.homeAddress && <p className="mt-0.5 text-xs text-slate-400">Home: {person.homeAddress}</p>}
          </div>
          {contact?.name && (
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-500">Emergency contact</p>
              <p className="text-white">{contact.name}{contact.relationship ? ` (${contact.relationship})` : ''}</p>
              {contact.phone && <a className="text-sky-400 hover:underline" href={`tel:${contact.phone}`}>{contact.phone}</a>}
            </div>
          )}
        </section>

        <StatusTracker dispatch={dispatch} />

        {declining ? (
          <div className="space-y-2 rounded-xl border border-slate-700 p-3">
            <label htmlFor={`reason-${dispatch.incidentId}`} className="text-sm text-slate-300">
              {canRequestTransfer ? 'Why do you need this transferred?' : 'Why are you declining?'}
            </label>
            <select
              id={`reason-${dispatch.incidentId}`}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              <option value="">Choose a reason…</option>
              {canRequestTransfer ? (
                <>
                  <option value="Vehicle or equipment issue">Vehicle or equipment issue</option>
                  <option value="Medical or personal emergency">Medical or personal emergency</option>
                  <option value="Safety concern">Safety concern</option>
                  <option value="Other — unable to continue">Other — unable to continue</option>
                </>
              ) : (
                <>
                  <option value="Already committed to another call">Already committed to another call</option>
                  <option value="Too far / unable to reach in time">Too far / unable to reach in time</option>
                  <option value="Vehicle or equipment issue">Vehicle or equipment issue</option>
                  <option value="Not qualified for this incident">Not qualified for this incident</option>
                </>
              )}
            </select>
            <div className="flex gap-2">
              <button
                disabled={!reason || pending !== null}
                onClick={() => run('DECLINED', reason)}
                className="flex-1 rounded-lg bg-slate-200 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-40"
              >
                {pending === 'DECLINED' ? 'Sending…' : canRequestTransfer ? 'Confirm transfer request' : 'Confirm decline'}
              </button>
              <button onClick={() => setDeclining(false)} className="px-3 text-sm text-slate-400 hover:text-white">Cancel</button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {(NEXT_ACTIONS[dispatch.status] ?? []).map(({ action, label }) => (
              <button
                key={action}
                disabled={pending !== null}
                onClick={() => run(action)}
                className={`min-h-12 flex-1 rounded-xl px-4 text-base font-bold transition disabled:opacity-50 ${
                  action === 'ACCEPTED' ? 'bg-red-600 text-white hover:bg-red-500' : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {pending === action ? 'Sending…' : action === 'RESOLVED' && confirmResolve ? 'Tap again to confirm' : label}
              </button>
            ))}
            {canResolveEarly && (
              <button
                disabled={pending !== null}
                onClick={() => run('RESOLVED')}
                className="min-h-12 rounded-xl border border-slate-600 px-4 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                {confirmResolve ? 'Tap again to confirm' : 'Resolved before arrival'}
              </button>
            )}
            {canDecline && (
              <button
                disabled={pending !== null}
                onClick={() => setDeclining(true)}
                className="min-h-12 rounded-xl border border-slate-600 px-4 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Decline
              </button>
            )}
            {canRequestTransfer && (
              <button
                disabled={pending !== null}
                onClick={() => setDeclining(true)}
                title="Hand this off to another responder because of a problem on your end (vehicle, medical, etc.)"
                className="min-h-12 rounded-xl border border-amber-600/60 px-4 text-sm font-semibold text-amber-300 hover:bg-amber-900/30 disabled:opacity-50"
              >
                Request Transfer
              </button>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      </div>
    </article>
  )
}
