import {
  Archive,
  Moon,
  PanelLeftOpen,
  PlusCircle,
  Radio,
  RefreshCw,
  Siren,
  Sun,
} from "lucide-react"
import type { ThemeChoice } from "@/hooks/useThemeMode"
import type { OperatorSession } from "@/types"
import { RailButton } from "./RailButton"

interface PanelToggle {
  open: boolean
  onToggle: () => void
}

export interface NavigationRailProps {
  queue: PanelToggle & { panelId: string; needsReviewCount: number }
  fleet: PanelToggle & { availableCount: number }
  archive: PanelToggle & { archivedCount: number }
  /** Shows the simulate button. Omit to hide it (see `features.simulateCovertOrder`). */
  onSimulate?: () => void
  sync: { syncing: boolean; onSync: () => void }
  theme: { mode: ThemeChoice; onToggle: () => void }
  operator: OperatorSession
  onOpenOperatorLogin: () => void
}

function initials(fullName: string): string {
  return fullName
    .split(" ")
    .map((n) => n[0])
    .join("")
}

/** The left icon rail: panel toggles and tools at the top, theme and operator at the bottom. */
export function NavigationRail({
  queue,
  fleet,
  archive,
  onSimulate,
  sync,
  theme,
  operator,
  onOpenOperatorLogin,
}: NavigationRailProps) {
  return (
    <aside
      aria-label="Command Center Navigation Rail"
      className="z-30 flex w-14 shrink-0 flex-col items-center justify-between border-r border-border bg-card/95 py-3 backdrop-blur-xl"
    >
      <div className="flex flex-col items-center gap-3">
        <div
          className="flex size-9 items-center justify-center rounded-xl bg-red-600 text-white shadow-md shadow-red-600/25"
          title="Pizza Co. Covert Emergency Dispatch Command Center"
        >
          <Siren className="size-5" />
        </div>

        <RailButton
          icon={<PanelLeftOpen className="size-4.5" />}
          onClick={queue.onToggle}
          active={queue.open}
          ariaExpanded={queue.open}
          ariaControls={queue.panelId}
          title={queue.open ? "Collapse Incident Queue (/)" : "Expand Incident Queue (/)"}
          tooltip={
            queue.open
              ? "Collapse Active Incident Queue (/)"
              : "Expand Active Incident Queue (/)"
          }
          badge={
            queue.needsReviewCount > 0
              ? { count: queue.needsReviewCount, colorClassName: "bg-red-600" }
              : undefined
          }
        />

        <RailButton
          icon={<Radio className="size-4.5" />}
          onClick={fleet.onToggle}
          active={fleet.open}
          title="Calgary Responder Fleet & Assignments"
          tooltip="Calgary Responder Fleet & Assignments"
          badge={{ count: fleet.availableCount, colorClassName: "bg-emerald-600" }}
        />

        <RailButton
          icon={<Archive className="size-4.5" />}
          onClick={archive.onToggle}
          active={archive.open}
          ariaExpanded={archive.open}
          title="Incident Archive — Review Resolved, Completed & Cancelled Incidents (A)"
          tooltip="Incident Archive — Review Resolved, Completed & Cancelled Incidents (A)"
          badge={
            archive.archivedCount > 0
              ? { count: archive.archivedCount, colorClassName: "bg-sky-600" }
              : undefined
          }
        />

        {onSimulate ? (
          <RailButton
            icon={<PlusCircle className="size-4.5" />}
            onClick={onSimulate}
            variant="accent"
            title="Simulate Incoming Covert Distress Order (Kafka / Adapter Test)"
            tooltip="Simulate Incoming Covert Distress Order"
          />
        ) : null}

        <RailButton
          icon={
            <RefreshCw className={`size-4 ${sync.syncing ? "animate-spin text-primary" : ""}`} />
          }
          onClick={sync.onSync}
          title="Sync with command_center_service (:8084)"
          tooltip="Sync Telemetry with Command Center Service (:8084)"
        />
      </div>

      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          onClick={theme.onToggle}
          title={
            theme.mode === "dark"
              ? "Switch to CARTO Positron (Light Map)"
              : "Switch to CARTO Dark Matter (Dark Map)"
          }
          className="flex size-9 items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          {theme.mode === "dark" ? (
            <Sun className="size-4.5 text-amber-400" />
          ) : (
            <Moon className="size-4.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenOperatorLogin}
          title={`Operator: ${operator.fullName} (${operator.username})`}
          className="flex size-9 items-center justify-center rounded-xl border border-border bg-muted/60 text-xs font-bold text-foreground transition-colors hover:border-primary/50 hover:bg-primary/15"
        >
          {initials(operator.fullName)}
        </button>
      </div>
    </aside>
  )
}
