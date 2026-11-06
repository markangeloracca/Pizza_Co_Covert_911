import { CheckCircle2, Clock } from "lucide-react"
import type { Incident } from "@/types"

interface IncidentResponseTimelineProps {
  incident: Incident
}

export function IncidentResponseTimeline({
  incident,
}: IncidentResponseTimelineProps) {
  const steps = [
    { label: "Triaged", time: incident.createdAt },
    { label: "Dispatched", time: incident.dispatchedAt },
    { label: "Accepted", time: incident.acceptedAt },
    { label: "En Route", time: incident.enRouteAt },
    { label: "On Scene", time: incident.onSceneAt },
  ]

  return (
    <section
      aria-label="Response Timeline"
      className="rounded-xl border border-border bg-muted/20 p-4"
    >
      <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        <Clock className="size-3.5" aria-hidden />
        Incident Response Timeline
      </h3>
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
        {steps.map((step) => (
          <div
            key={step.label}
            className={`rounded-lg border p-2.5 ${
              step.time
                ? "border-emerald-500/30 bg-emerald-500/10 text-foreground"
                : "border-border/60 bg-card/50 text-muted-foreground"
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2
                className={`size-3.5 ${
                  step.time ? "text-emerald-500" : "text-muted-foreground/40"
                }`}
              />
              <span>{step.label}</span>
            </div>
            <p className="mt-1 font-mono text-[10px]">
              {step.time
                ? new Date(step.time).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })
                : "Pending"}
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}
