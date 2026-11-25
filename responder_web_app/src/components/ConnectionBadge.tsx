import { Wifi, WifiOff } from 'lucide-react'
import type { StreamState } from '@/types'

const STATES: Record<StreamState, { label: string; icon: typeof Wifi; text: string }> = {
  live: { label: 'Socket.IO Live', icon: Wifi, text: 'text-emerald-300' },
  connecting: { label: 'Socket.IO Connecting…', icon: Wifi, text: 'text-amber-200' },
  reconnecting: { label: 'Socket.IO Reconnecting — checking every 10 s', icon: WifiOff, text: 'text-red-300' },
}

export function ConnectionBadge({ state }: { state: StreamState }) {
  const s = STATES[state]
  const Icon = s.icon
  return (
    <span role="status" className={`inline-flex items-center gap-1.5 rounded-full border border-slate-700 px-2.5 py-1 text-xs font-semibold ${s.text}`}>
      <Icon className="h-3.5 w-3.5" /> {s.label}
    </span>
  )
}
