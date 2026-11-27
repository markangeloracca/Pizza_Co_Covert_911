import type { FormEvent } from "react"
import {
  CATEGORY_LABELS,
  INCIDENT_CATEGORIES,
  PRIORITY_LEVELS,
  PRIORITY_META,
  SUSPECT_META,
  SUSPECT_STATUSES,
  type IncidentCategory,
  type PriorityLevel,
  type SuspectStatus,
} from "@/types"

interface TriageOverrideFormProps {
  category: IncidentCategory
  onCategoryChange: (cat: IncidentCategory) => void
  priority: PriorityLevel
  onPriorityChange: (prio: PriorityLevel) => void
  suspectStatus: SuspectStatus
  onSuspectStatusChange: (status: SuspectStatus) => void
  operatorNotes: string
  onOperatorNotesChange: (notes: string) => void
  clearReview: boolean
  onClearReviewChange: (clear: boolean) => void
  submitting: boolean
  onSubmit: (e: FormEvent) => Promise<void>
}

export function TriageOverrideForm({
  category,
  onCategoryChange,
  priority,
  onPriorityChange,
  suspectStatus,
  onSuspectStatusChange,
  operatorNotes,
  onOperatorNotesChange,
  clearReview,
  onClearReviewChange,
  submitting,
  onSubmit,
}: TriageOverrideFormProps) {
  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground">
        Operator Triage Override (`PATCH /triage`)
      </h3>

      <div>
        <label htmlFor="triage-category" className="mb-1 block text-xs font-medium text-muted-foreground">
          Incident Category
        </label>
        <select
          id="triage-category"
          value={category}
          onChange={(e) =>
            onCategoryChange(e.target.value as IncidentCategory)
          }
          className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground"
        >
          {INCIDENT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c].label} ({CATEGORY_LABELS[c].pizzaCode})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="triage-priority" className="mb-1 block text-xs font-medium text-muted-foreground">
          Priority Level
        </label>
        <select
          id="triage-priority"
          value={priority}
          onChange={(e) => onPriorityChange(e.target.value as PriorityLevel)}
          className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground"
        >
          {PRIORITY_LEVELS.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_META[p].label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="triage-suspect" className="mb-1 block text-xs font-medium text-muted-foreground">
          Suspect Status
        </label>
        <select
          id="triage-suspect"
          value={suspectStatus}
          onChange={(e) =>
            onSuspectStatusChange(e.target.value as SuspectStatus)
          }
          className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs text-foreground"
        >
          {SUSPECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {SUSPECT_META[s].label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="triage-note" className="mb-1 block text-xs font-medium text-muted-foreground">
          Append Operator Note
        </label>
        <input
          id="triage-note"
          type="text"
          value={operatorNotes}
          onChange={(e) => onOperatorNotesChange(e.target.value)}
          placeholder="e.g., Confirmed silent approach with UNIT-101…"
          className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground"
        />
      </div>

      <label className="flex items-center gap-2 text-xs text-foreground">
        <input
          type="checkbox"
          checked={clearReview}
          onChange={(e) => onClearReviewChange(e.target.checked)}
          className="size-4 rounded border-input"
        />
        <span>Clear `NEEDS_REVIEW` operator flag</span>
      </label>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-xl bg-primary py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {submitting
          ? "Saving Triage Override…"
          : "Save Triage Classification"}
      </button>
    </form>
  )
}
