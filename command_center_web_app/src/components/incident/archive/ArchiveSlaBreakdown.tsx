import { CheckCircle2, Clock } from "lucide-react"
import type { Incident } from "@/types"
import {
  buildLifecycleStages,
  formatDurationMs,
  getIncidentDurationMs,
} from "./archiveUtils"

interface ArchiveSlaBreakdownProps {
  incident: Incident
}

export function ArchiveSlaBreakdown({ incident }: ArchiveSlaBreakdownProps) {
  const stages = buildLifecycleStages(incident)
  const totalDuration = formatDurationMs(getIncidentDurationMs(incident))

  return (
    <section
      aria-label="Response SLA and Phase Timings"
      className="rounded-xl border border-border bg-muted/20 p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          <Clock className="size-3.5 text-primary" aria-hidden />
          Lifecycle Timestamps &amp; SLA Phase Breakdown
        </h4>
        <span className="rounded-lg bg-primary/15 px-2.5 py-0.5 font-mono text-xs font-bold text-primary">
          Total Duration: {totalDuration}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-6">
        {stages.map((stage) => (
          <div
            key={stage.label}
            className={`rounded-lg border p-2.5 ${
              stage.time
                ? "border-emerald-500/30 bg-emerald-500/8 text-foreground"
                : "border-border/60 bg-card/50 text-muted-foreground"
            }`}
          >
            <div className="flex items-center justify-between gap-1 font-semibold">
              <span className="truncate">{stage.label}</span>
              <CheckCircle2
                className={`size-3.5 shrink-0 ${
                  stage.time ? "text-emerald-500" : "text-muted-foreground/35"
                }`}
                aria-hidden
              />
            </div>
            <p className="mt-1 font-mono text-[10px]">
              {stage.time
                ? new Date(stage.time).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "—"}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
              Δ {stage.delta}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}
