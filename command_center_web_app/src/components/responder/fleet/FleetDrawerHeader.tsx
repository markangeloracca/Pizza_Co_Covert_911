import { Radio, X } from "lucide-react"

interface FleetDrawerHeaderProps {
  onClose: () => void
}

export function FleetDrawerHeader({ onClose }: FleetDrawerHeaderProps) {
  return (
    <div className="flex items-center justify-between border-b border-border px-5 py-4">
      <div className="flex items-center gap-2.5">
        <div className="flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Radio className="size-4.5" />
        </div>
        <div>
          <h2 className="text-sm font-bold tracking-tight text-foreground">
            Calgary Responder Fleet
          </h2>
          <p className="text-xs text-muted-foreground">
            Live unit telemetry, availability &amp; dispatch history
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        aria-label="Close Responder Fleet drawer"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
