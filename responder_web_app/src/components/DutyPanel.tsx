import { Power } from 'lucide-react'
import { DEMO_LOCATIONS } from '@/hooks'
import type { Coordinates } from '@/types'
import { LocationPicker } from './LocationPicker'

function formatCountdown(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

interface Props {
  onDuty: boolean
  canGoOffDuty: boolean
  /** True once at least one active dispatch has been accepted, not merely offered. */
  hasAcceptedDispatch: boolean
  /** Set while the responder is sorting out a mid-call issue (a requested transfer). */
  midCallIssue: { reason: string; secondsRemaining: number } | null
  onResolveMidCallIssue: () => void
  onToggle: () => void
  locationSource: string
  onLocationSourceChange: (source: string) => void
  location: Coordinates | null
  /** Reverse-geocoded human-readable address for `location`, when available. */
  locationAddress: string | null
  locationError: string | null
  presenceError: string | null
  pickedLocation: Coordinates | null
  onPickLocation: (location: Coordinates) => void
}

export function DutyPanel({
  onDuty,
  canGoOffDuty,
  hasAcceptedDispatch,
  midCallIssue,
  onResolveMidCallIssue,
  onToggle,
  locationSource,
  onLocationSourceChange,
  location,
  locationAddress,
  locationError,
  presenceError,
  pickedLocation,
  onPickLocation,
}: Props) {
  // A pending, unanswered offer still blocks going off duty (toggleDisabled), but the
  // responder hasn't committed to anything yet, so the status label itself stays "On duty"
  // until they actually accept.
  const busy = onDuty && hasAcceptedDispatch
  const toggleDisabled = onDuty && !canGoOffDuty
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4" aria-label="Duty status">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Duty status</p>
          <p className={`text-lg font-bold ${midCallIssue || busy ? 'text-amber-300' : onDuty ? 'text-emerald-300' : 'text-slate-300'}`}>
            {midCallIssue ? 'On duty — unavailable' : busy ? 'Busy — on an active dispatch' : onDuty ? 'On duty — receiving dispatches' : 'Off duty'}
          </p>
        </div>
        <button
          onClick={onToggle}
          disabled={toggleDisabled}
          title={toggleDisabled ? 'Finish or decline your active dispatch first' : undefined}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            onDuty ? 'border border-slate-600 text-slate-200 hover:bg-slate-800' : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
          }`}
        >
          <Power className="h-4 w-4" /> {onDuty ? 'Go off duty' : 'Go on duty'}
        </button>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="location-source" className="text-slate-400">Location</label>
        <select
          id="location-source"
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-slate-100"
          value={locationSource}
          onChange={(e) => onLocationSourceChange(e.target.value)}
        >
          <option value="gps">Device GPS</option>
          <option value="map">Pick on map</option>
          {Object.entries(DEMO_LOCATIONS).map(([key, place]) => (
            <option key={key} value={key}>Demo: {place.label}</option>
          ))}
        </select>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {location
          ? (locationAddress ?? 'Resolving address…')
          : locationError
            ? ''
            : locationSource === 'map'
              ? 'Not set yet'
              : 'Locating…'}
      </p>
      {location && (
        <p className="font-mono text-[11px] text-slate-600">
          {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
        </p>
      )}
      {midCallIssue && (
        <div className="mt-3 rounded-xl border border-amber-600/50 bg-amber-950/30 p-3">
          <p className="text-sm font-bold text-amber-300">Unavailable — {midCallIssue.reason}</p>
          <p className="mt-1 font-mono text-xs text-amber-200">
            Auto-available again in {formatCountdown(midCallIssue.secondsRemaining)}
          </p>
          <button
            onClick={onResolveMidCallIssue}
            className="mt-2 inline-flex min-h-9 items-center rounded-lg bg-amber-500 px-3 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Issue resolved — I’m ready
          </button>
        </div>
      )}
      {locationError && (
        <p role="status" className="mt-2 rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
          {locationError}{' '}
          <button className="font-semibold underline" onClick={() => onLocationSourceChange('map')}>Pick on map</button>
        </p>
      )}
      {locationSource === 'map' && <LocationPicker value={pickedLocation} onChange={onPickLocation} />}
      {presenceError && <p role="alert" className="mt-2 text-xs text-red-300">Couldn’t update duty status: {presenceError}</p>}
    </section>
  )
}
