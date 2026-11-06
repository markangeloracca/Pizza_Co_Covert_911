import { Sparkles, Wrench } from "lucide-react"
import type {
  NeedsReviewAnalysis,
  NeedsReviewDiagnosticItem,
} from "@/utils/needsReviewDiagnostics"

interface NeedsReviewDiagnosticsPanelProps {
  analysis: NeedsReviewAnalysis
  submitting: boolean
  onApplyDiagnosticFix: (item: NeedsReviewDiagnosticItem) => Promise<void>
  onResolveAllReviewIssues: () => Promise<void>
}

export function NeedsReviewDiagnosticsPanel({
  analysis,
  submitting,
  onApplyDiagnosticFix,
  onResolveAllReviewIssues,
}: NeedsReviewDiagnosticsPanelProps) {
  if (!analysis.needsReview) return null

  return (
    <section
      aria-label="Smart Needs Review Diagnostics and Recommended Fixes"
      className="space-y-3 rounded-xl border border-amber-500/45 bg-amber-500/10 p-4 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 shrink-0 text-amber-500" aria-hidden />
          <h3 className="text-sm font-bold tracking-tight text-foreground">
            Why This Incident Needs Operator Review (
            {analysis.diagnostics.length})
          </h3>
        </div>
        {analysis.diagnostics.length > 1 && (
          <button
            type="button"
            disabled={submitting}
            onClick={() => void onResolveAllReviewIssues()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Wrench className="size-3.5" aria-hidden />
            <span>Apply All Recommended Fixes &amp; Clear Review</span>
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {analysis.diagnostics.map((item) => (
          <div
            key={item.id}
            className="flex flex-col justify-between gap-3 rounded-xl border border-border/80 bg-card/95 p-3.5 sm:flex-row sm:items-center"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    item.severity === "critical"
                      ? "bg-red-500/15 text-red-700 dark:text-red-300"
                      : item.severity === "warning"
                        ? "bg-amber-500/20 text-amber-800 dark:text-amber-200"
                        : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                  }`}
                >
                  {item.severity}
                </span>
                <p className="font-semibold text-foreground">{item.title}</p>
              </div>
              <p className="text-muted-foreground">
                <span className="font-medium text-foreground/85">Cause:</span>{" "}
                {item.whyItNeedsReview}
              </p>
              <p className="text-emerald-700 dark:text-emerald-300">
                <span className="font-semibold">Recommended Fix:</span>{" "}
                {item.recommendedFixSummary}
              </p>
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void onApplyDiagnosticFix(item)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Wrench className="size-3.5" aria-hidden />
              <span>{item.actionButtonLabel}</span>
            </button>
          </div>
        ))}
      </div>
    </section>
  )
}
