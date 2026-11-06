import { MAP_THEME } from "./mapConstants"
import type { MapTheme } from "./types"

interface TacticalMapLegendProps {
  theme: MapTheme
  onFitCalgary: () => void
}

export function TacticalMapLegend({
  theme,
  onFitCalgary,
}: TacticalMapLegendProps) {
  const colors = MAP_THEME[theme]

  return (
    <div
      className="pointer-events-auto absolute right-3 bottom-24 z-[1] flex flex-col gap-1.5 rounded-xl border border-border bg-background/90 px-3.5 py-2.5 text-xs text-foreground shadow-[0_1px_2px_0_rgb(0_0_0/0.05),0_4px_12px_-2px_rgb(0_0_0/0.12)] backdrop-blur md:right-14 md:bottom-6"
      aria-label="Map legend"
      role="note"
    >
      <div className="mb-1 flex items-center justify-between gap-4 border-b border-border pb-1.5">
        <span className="font-semibold tracking-tight text-foreground">
          Tactical Map Legend
        </span>
        <button
          type="button"
          onClick={onFitCalgary}
          className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          Fit Calgary
        </button>
      </div>
      <span className="flex items-center gap-2">
        <span
          className="h-[3px] w-5 rounded-full"
          style={{
            backgroundColor: colors.boundary,
            boxShadow: `0 0 0 1.5px ${colors.casing}`,
          }}
          aria-hidden
        />
        Calgary city limits
      </span>
      <span className="flex items-center gap-2">
        <span
          className="ml-1 size-2.5 rounded-full bg-red-600 ring-2 ring-white dark:bg-red-500"
          aria-hidden
        />
        <span>P1 Critical / Duress Pin</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          className="ml-1 size-2.5 rounded-full bg-amber-500 ring-2 ring-white"
          aria-hidden
        />
        <span>P2 Urgent Pin</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          className="ml-1 size-2.5 rounded-full bg-emerald-500 ring-2 ring-zinc-900"
          aria-hidden
        />
        <span>Responder (Available)</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          className="ml-1 size-2.5 rounded-full bg-sky-400 ring-2 ring-zinc-900"
          aria-hidden
        />
        <span>Responder (Busy / En Route)</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          className="h-1 w-5 rounded-full bg-sky-400 ring-1 ring-sky-900"
          aria-hidden
        />
        <span>Responder OSRM Navigation Route</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          className="h-[2.5px] w-5 border-b-2 border-dotted border-emerald-400"
          aria-hidden
        />
        <span>Responder Traversed Path</span>
      </span>
      <span className="flex items-center gap-2">
        <span
          className="h-[2.5px] w-5 border-b-2 border-dashed border-amber-400"
          aria-hidden
        />
        <span>Caller Live GPS Trail</span>
      </span>
    </div>
  )
}
