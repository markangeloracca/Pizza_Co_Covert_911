import { History } from "lucide-react"
import type { TimelineAuditEvent } from "./types"

interface ArchiveAuditTimelineProps {
  events: TimelineAuditEvent[]
}

const DOT_COLOR_BY_TONE: Record<TimelineAuditEvent["tone"], string> = {
  critical: "bg-red-500 ring-red-500/30",
  success: "bg-emerald-500 ring-emerald-500/30",
  warning: "bg-amber-500 ring-amber-500/30",
  info: "bg-sky-500 ring-sky-500/30",
  neutral: "bg-zinc-400 ring-zinc-400/30",
}

export function ArchiveAuditTimeline({ events }: ArchiveAuditTimelineProps) {
  return (
    <section
      aria-label="Chronological Incident Event Audit Log"
      className="rounded-xl border border-border bg-muted/20 p-4"
    >
      <h4 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        <History className="size-3.5 text-sky-500" aria-hidden />
        Reconstructed Incident Event &amp; Dispatch Audit Log ({events.length})
      </h4>

      <ol className="relative ml-2 space-y-3 border-l border-border pl-4">
        {events.map((ev) => (
          <li key={ev.id} className="relative text-xs">
            <span
              className={`absolute top-1 -left-[21px] size-2.5 rounded-full ring-4 ${
                DOT_COLOR_BY_TONE[ev.tone]
              }`}
              aria-hidden
            />
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold text-foreground">{ev.title}</span>
              <time className="font-mono text-[10px] text-muted-foreground">
                {new Date(ev.timestamp).toLocaleString([], {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </time>
            </div>
            <p className="mt-0.5 text-muted-foreground">{ev.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
