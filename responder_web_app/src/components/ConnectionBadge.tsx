import type { StreamState } from '@/types'

const STATES: Record<StreamState, { label: string; dot: string; text: string }> = {
  live: { label: 'Live', dot: 'bg-emerald-400 animate-pulse', text: 'text-emerald-300' },
  connecting: { label: 'Connecting…', dot: 'bg-amber-400', text: 'text-amber-200' },
  reconnecting: { label: 'Reconnecting — checking every 10 s', dot: 'bg-red-400', text: 'text-red-300' },
}

export function ConnectionBadge({ state }: { state: StreamState }) {
  const s = STATES[state]
  return (
    <span role="status" className={`inline-flex items-center gap-1.5 rounded-full border border-slate-700 px-2.5 py-1 text-xs font-semibold ${s.text}`}>
      <span className={`h-2 w-2 rounded-full ${s.dot}`} /> {s.label}
    </span>
  )
}
