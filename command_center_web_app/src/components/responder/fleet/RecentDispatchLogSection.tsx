import { CheckCircle2, Clock } from "lucide-react"
import type { DispatchAssignment } from "@/types"

interface RecentDispatchLogSectionProps {
  assignments: DispatchAssignment[]
  onOpenIncident: (incidentId: string) => void
}

export function RecentDispatchLogSection({
  assignments,
  onOpenIncident,
}: RecentDispatchLogSectionProps) {
  return (
    <section className="space-y-2.5">
      <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        Recent Dispatch Log ({assignments.length})
      </h3>
      {assignments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          No dispatch assignments recorded yet.
        </p>
      ) : (
        <div className="space-y-2">
          {assignments.slice(0, 12).map((assignment) => (
            <div
              key={assignment.assignmentId}
              className="flex items-start justify-between gap-3 rounded-xl border border-border/80 bg-background/50 px-3 py-2.5 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <CheckCircle2 className="size-3.5 text-emerald-500" />
                  <span className="font-mono">{assignment.responderId}</span>
                  <span className="text-muted-foreground">→</span>
                  <button
                    type="button"
                    onClick={() => onOpenIncident(assignment.incidentId)}
                    className="font-mono text-primary hover:underline"
                  >
                    {assignment.incidentId}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Status:{" "}
                  <span className="font-mono font-semibold text-foreground/80">
                    {assignment.status}
                  </span>
                  {assignment.distanceKm !== null
                    ? ` · ${assignment.distanceKm.toFixed(1)} km`
                    : ""}
                  {assignment.reason ? ` · ${assignment.reason}` : ""}
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground">
                <Clock className="size-3" />
                {new Date(assignment.assignedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
