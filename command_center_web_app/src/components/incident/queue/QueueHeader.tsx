import { ChevronLeft, Flame } from "lucide-react"

interface QueueHeaderProps {
  panelId: string
  p1Count: number
  onCollapse: () => void
}

export function QueueHeader({
  panelId,
  p1Count,
  onCollapse,
}: QueueHeaderProps) {
  return (
    <header className="flex items-center gap-3 pt-4 pr-3 pb-3 pl-5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h1 className="text-[clamp(1.05rem,1rem+0.3vw,1.2rem)] leading-tight font-semibold tracking-tight text-foreground">
            Pizza Co. Command Center
          </h1>
          {p1Count > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-red-500/30 dark:text-red-300">
              <Flame className="size-3" aria-hidden />
              {p1Count} P1
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Calgary covert pizza order triage &amp; Haversine dispatch
        </p>
      </div>
      <button
        type="button"
        onClick={onCollapse}
        aria-controls={panelId}
        aria-expanded
        aria-label="Hide incident queue panel"
        title="Hide incident queue panel"
        className="flex size-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none active:scale-95"
      >
        <ChevronLeft className="size-5" aria-hidden />
      </button>
    </header>
  )
}
