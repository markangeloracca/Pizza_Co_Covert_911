import { Power } from 'lucide-react'
import { DEMO_LOCATIONS } from '@/hooks'
import type { Coordinates } from '@/types'

interface Props {
  onDuty: boolean
  canGoOffDuty: boolean
  onToggle: () => void
  locationSource: string
  onLocationSourceChange: (source: string) => void
  location: Coordinates | null
  locationError: string | null
  presenceError: string | null
}

export function DutyPanel({ onDuty, canGoOffDuty, onToggle, locationSource, onLocationSourceChange, location, locationError, presenceError }: Props) {
  const toggleDisabled = onDuty && !canGoOffDuty
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4" aria-label="Duty status">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Duty status</p>
          <p className={`text-lg font-bold ${onDuty ? 'text-emerald-300' : 'text-slate-300'}`}>
            {onDuty ? 'On duty — receiving dispatches' : 'Off duty'}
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
          {Object.entries(DEMO_LOCATIONS).map(([key, place]) => (
            <option key={key} value={key}>Demo: {place.label}</option>
          ))}
        </select>
        <span className="text-xs text-slate-500">
          {locationError ?? (location ? `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}` : 'Locating…')}
        </span>
      </div>
      {presenceError && <p role="alert" className="mt-2 text-xs text-red-300">Couldn’t update duty status: {presenceError}</p>}
    </section>
  )
}
