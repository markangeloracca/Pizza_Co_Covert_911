import { AlertTriangle, Siren } from "lucide-react"

export function DuressEscalationAlert({
  sourceOrderId,
}: {
  sourceOrderId: string
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-red-500/50 bg-red-500/15 p-4 text-red-800 dark:text-red-200"
    >
      <Siren
        className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-400"
        aria-hidden
      />
      <div className="space-y-1 text-xs leading-relaxed">
        <p className="text-sm font-bold tracking-tight">
          COERCION / DURESS PIN 9999 DETECTED — DO NOT CANCEL DISPATCH
        </p>
        <p>
          The victim entered universal duress code{" "}
          <code className="font-mono font-bold">9999</code> on order{" "}
          <code className="font-mono">{sourceOrderId}</code>. The customer app
          displayed a fake cancellation receipt to protect the victim. Maintain
          Priority 1 silent approach.
        </p>
      </div>
    </div>
  )
}

export function UnrecognizedMenuAlert({ codes }: { codes: string[] }) {
  if (codes.length === 0) return null

  return (
    <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
      <AlertTriangle
        className="mt-0.5 size-4 shrink-0 text-amber-500"
        aria-hidden
      />
      <div>
        <p className="font-semibold text-foreground">
          Unrecognized Covert Menu Codes Flagged for Operator Review:
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {codes.map((code) => (
            <code
              key={code}
              className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono text-amber-800 dark:text-amber-200"
            >
              {code}
            </code>
          ))}
        </div>
      </div>
    </div>
  )
}
