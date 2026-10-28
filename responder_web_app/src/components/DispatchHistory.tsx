import type { Dispatch } from '@/types'
import { CATEGORY_LABELS, clockTime, humanize, STATUS_LABELS } from './labels'

export function DispatchHistory({ dispatches }: { dispatches: Dispatch[] }) {
  if (dispatches.length === 0) return null
  return (
    <section aria-label="Earlier dispatches">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Earlier this shift</h2>
      <ul className="divide-y divide-slate-800 rounded-2xl border border-slate-800 bg-slate-900/50">
        {dispatches.map((d) => (
          <li key={d.incidentId} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <div className="min-w-0">
              <p className="truncate text-slate-200">{CATEGORY_LABELS[d.incidentCategory ?? ''] ?? humanize(d.incidentCategory)} · {d.location?.fullAddress ?? '—'}</p>
              <p className="text-xs text-slate-500">#{d.incidentId.slice(0, 8).toUpperCase()} · {clockTime(d.updatedAt)}</p>
            </div>
            <span className={`shrink-0 text-xs font-semibold ${d.status === 'RESOLVED' ? 'text-emerald-300' : 'text-slate-400'}`}>
              {STATUS_LABELS[d.status] ?? d.status}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
