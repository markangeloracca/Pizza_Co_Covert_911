import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Crosshair, MapPin, X } from 'lucide-react'
import type { RouteState } from '@/hooks'
import type { Route } from '@/services'
import type { Coordinates } from '@/types'
import { DispatchMap } from './DispatchMap'
import { routeSummary } from './labels'

interface Props {
  address: string
  incident: Coordinates
  responder: Coordinates | null
  route: Route | null
  routeState: RouteState
  callsign: string
  onClose: () => void
}

/** Full-screen in-app navigation: stays inside the portal so the responder never loses their dispatch. */
export function NavigationOverlay({ address, incident, responder, route, routeState, callsign, onClose }: Props) {
  const [recenter, setRecenter] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose])

  // Rendered on <body> so no card styling (overflow, stacking) can clip or cover it
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Navigation to incident" className="fixed inset-0 z-50 flex flex-col bg-slate-950">
      <header className="flex items-start gap-3 border-b border-slate-800 px-4 py-3">
        <MapPin className="mt-1 h-5 w-5 shrink-0 text-red-400" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-bold text-white">{address}</p>
          <p className="text-sm text-sky-300">{routeSummary(route, routeState, responder != null)}</p>
        </div>
        <button onClick={onClose} className="rounded-full p-2 text-slate-300 hover:bg-slate-800 hover:text-white" aria-label="Close map">
          <X className="h-6 w-6" />
        </button>
      </header>
      <div className="relative flex-1">
        <DispatchMap
          incident={incident}
          responder={responder}
          route={route}
          callsign={callsign}
          interactive="full"
          recenterSignal={recenter}
        />
        <button
          onClick={() => setRecenter((n) => n + 1)}
          className="absolute bottom-8 left-4 inline-flex items-center gap-2 rounded-full bg-slate-900/90 px-4 py-2.5 text-sm font-semibold text-white shadow-lg ring-1 ring-slate-700 hover:bg-slate-800"
        >
          <Crosshair className="h-4 w-4" /> Show route
        </button>
      </div>
    </div>,
    document.body,
  )
}
