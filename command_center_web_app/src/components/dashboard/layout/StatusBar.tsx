import { Activity, UserCheck, Wifi, WifiOff } from "lucide-react"
import type { OperatorSession } from "@/types"

interface ConnectionStatusProps {
  socketConnected: boolean
  liveBackend: boolean
  availableUnits: number
  totalUnits: number
  onOpenFleet: () => void
}

/** Socket.IO / REST health and how many units are ready. */
export function ConnectionStatus({
  socketConnected,
  liveBackend,
  availableUnits,
  totalUnits,
  onOpenFleet,
}: ConnectionStatusProps) {
  return (
    <div
      data-testid="cc-connection"
      data-socket={socketConnected ? "live" : liveBackend ? "rest" : "offline"}
      className="flex items-center gap-2 rounded-2xl border border-border bg-card/90 px-3 py-1.5 text-xs shadow-lg backdrop-blur-xl"
    >
      {socketConnected ? (
        <span className="flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
          <Wifi className="size-3.5" />
          Socket.IO Live
        </span>
      ) : (
        <span className="flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400">
          <WifiOff className="size-3.5" />
          {liveBackend ? "REST Connected" : "Backend Offline"}
        </span>
      )}
      <span className="text-border">|</span>
      <button
        type="button"
        onClick={onOpenFleet}
        className="flex items-center gap-1.5 font-medium text-foreground transition-colors hover:text-primary"
      >
        <Activity className="size-3.5 text-emerald-500" />
        <span>
          {availableUnits}/{totalUnits} Units Ready
        </span>
      </button>
    </div>
  )
}

interface OperatorPillProps {
  operator: OperatorSession
  onClick: () => void
}

/** The signed-in dispatcher. Clicking it opens the login dialog to switch operator. */
export function OperatorPill({ operator, onClick }: OperatorPillProps) {
  return (
    <button
      type="button"
      data-testid="cc-operator-pill"
      onClick={onClick}
      className="flex items-center gap-2 rounded-2xl border border-border bg-card/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-lg backdrop-blur-xl transition-colors hover:border-primary/40"
    >
      <UserCheck className="size-3.5 text-primary" />
      <span>{operator.fullName}</span>
      <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
        {operator.username}
      </span>
    </button>
  )
}

type StatusBarProps = ConnectionStatusProps & { operator: OperatorSession; onOpenOperatorLogin: () => void }

/** Top-right overlay on the map: connection health and the operator session. */
export function StatusBar({ operator, onOpenOperatorLogin, ...connection }: StatusBarProps) {
  return (
    <div className="pointer-events-auto absolute top-4 right-4 z-20 flex flex-wrap items-center gap-2">
      <ConnectionStatus {...connection} />
      <OperatorPill operator={operator} onClick={onOpenOperatorLogin} />
    </div>
  )
}
