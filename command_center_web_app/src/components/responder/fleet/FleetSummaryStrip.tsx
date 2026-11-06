import type { ResponderState } from "@/types"
import { FLEET_STATES, RESPONDER_STATE_CONFIG } from "./types"

interface FleetSummaryStripProps {
  counts: Record<ResponderState, number>
}

export function FleetSummaryStrip({ counts }: FleetSummaryStripProps) {
  return (
    <div className="grid grid-cols-4 gap-2 border-b border-border bg-muted/30 px-5 py-3">
      {FLEET_STATES.map((state) => {
        const cfg = RESPONDER_STATE_CONFIG[state]
        return (
          <div
            key={state}
            className="rounded-lg border border-border/80 bg-background/80 px-2.5 py-2 text-center"
          >
            <div className="flex items-center justify-center gap-1.5">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: cfg.color }}
              />
              <span className="text-sm font-bold text-foreground">
                {counts[state]}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
              {cfg.label}
            </p>
          </div>
        )
      })}
    </div>
  )
}
