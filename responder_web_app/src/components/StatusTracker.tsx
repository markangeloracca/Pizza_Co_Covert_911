import { Check } from 'lucide-react'
import type { Dispatch } from '@/types'
import { clockTime, LIFECYCLE } from './labels'

/** TRIAGED → DISPATCHED → ACCEPTED → EN ROUTE → ON SCENE → RESOLVED, with the time each step happened. */
export function StatusTracker({ dispatch }: { dispatch: Dispatch }) {
  const reached = new Map(dispatch.statusHistory.map((s) => [s.status as string, s.at]))
  const currentIndex = Math.max(...LIFECYCLE.map((step, i) => (step.status === 'TRIAGED' || reached.has(step.status) ? i : 0)))

  return (
    <ol className="grid grid-cols-6 gap-1" aria-label="Dispatch status">
      {LIFECYCLE.map((step, i) => {
        const done = i <= currentIndex
        const at = reached.get(step.status)
        return (
          <li key={step.status} className="flex flex-col items-center gap-1 text-center" aria-current={i === currentIndex ? 'step' : undefined}>
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold ${
                done ? 'bg-emerald-500 text-slate-950' : 'border border-slate-600 text-slate-500'
              } ${i === currentIndex ? 'ring-2 ring-emerald-300 ring-offset-2 ring-offset-slate-900' : ''}`}
            >
              {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={`text-[10px] font-semibold leading-tight ${done ? 'text-emerald-300' : 'text-slate-500'}`}>{step.label}</span>
            <span className="text-[9px] text-slate-500">{at ? clockTime(at) : step.status === 'TRIAGED' ? 'Command' : ''}</span>
          </li>
        )
      })}
    </ol>
  )
}
