import { Siren, XCircle } from "lucide-react"
import type { Incident } from "@/types"
import { getIncidentDisposition } from "./archiveUtils"

interface ArchiveDispositionBannerProps {
  incident: Incident
}

export function ArchiveDispositionBanner({
  incident,
}: ArchiveDispositionBannerProps) {
  const disposition = getIncidentDisposition(incident)

  if (disposition === "DURESS_RESOLVED") {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-800 dark:text-red-200">
        <Siren
          className="mt-0.5 size-4.5 shrink-0 text-red-600 dark:text-red-400"
          aria-hidden
        />
        <div>
          <p className="font-bold">
            COERCION / DURESS PIN 9999 ESCALATION — RESOLVED ON SCENE
          </p>
          <p className="mt-0.5">
            Caller entered universal duress code{" "}
            <code className="font-mono font-bold">9999</code> on order{" "}
            <code className="font-mono">{incident.sourceOrderId}</code>. Silent
            P1 response was executed and resolved by field unit.
          </p>
        </div>
      </div>
    )
  }

  if (disposition === "CANCELLED") {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
        <XCircle
          className="mt-0.5 size-4.5 shrink-0 text-amber-600 dark:text-amber-400"
          aria-hidden
        />
        <div>
          <p className="font-bold">VERIFIED CALLER SAFE-PIN CANCELLATION</p>
          <p className="mt-0.5">
            Caller cancelled order{" "}
            <code className="font-mono">{incident.sourceOrderId}</code> using
            their registered personal cancellation PIN. Incident was closed and
            any assigned responder was stood down.
          </p>
        </div>
      </div>
    )
  }

  return null
}
