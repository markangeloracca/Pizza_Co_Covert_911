import type { ReactNode } from "react"

const BASE =
  "group relative flex size-9 items-center justify-center rounded-xl border transition-colors"
const IDLE = "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground"
const ACTIVE = "border-primary/40 bg-primary/15 text-primary"
const ACCENT =
  "border-transparent text-amber-500 hover:border-amber-500/30 hover:bg-amber-500/15"

export interface RailBadge {
  count: number
  /** Background colour class, e.g. `bg-red-600`. */
  colorClassName: string
}

interface RailButtonProps {
  icon: ReactNode
  /** Native tooltip. */
  title: string
  /** Styled tooltip shown on hover and keyboard focus. */
  tooltip: ReactNode
  onClick: () => void
  /** Toggle buttons show as pressed while their panel is open. */
  active?: boolean
  variant?: "default" | "accent"
  badge?: RailBadge
  ariaExpanded?: boolean
  ariaControls?: string
}

/** A square icon button in the navigation rail, with an optional count badge and a tooltip. */
export function RailButton({
  icon,
  title,
  tooltip,
  onClick,
  active = false,
  variant = "default",
  badge,
  ariaExpanded,
  ariaControls,
}: RailButtonProps) {
  const tone = variant === "accent" ? ACCENT : active ? ACTIVE : IDLE
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      title={title}
      className={`${BASE} ${tone}`}
    >
      {icon}
      {badge && (
        <span
          className={`absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full ${badge.colorClassName} text-[9px] font-bold text-white`}
        >
          {badge.count}
        </span>
      )}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1 text-xs font-medium text-popover-foreground shadow-lg group-hover:block group-focus-visible:block"
      >
        {tooltip}
      </span>
    </button>
  )
}
