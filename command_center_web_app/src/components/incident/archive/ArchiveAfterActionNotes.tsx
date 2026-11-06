import { UserCheck } from "lucide-react"
import type { FormEvent } from "react"

interface ArchiveAfterActionNotesProps {
  notes: string[]
  draftNote: string
  onDraftNoteChange: (val: string) => void
  submitting: boolean
  onSubmitNote: () => Promise<void>
}

export function ArchiveAfterActionNotes({
  notes,
  draftNote,
  onDraftNoteChange,
  submitting,
  onSubmitNote,
}: ArchiveAfterActionNotesProps) {
  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    void onSubmitNote()
  }

  return (
    <section
      aria-label="Covert Notes and After-Action Review"
      className="space-y-3 rounded-xl border border-border bg-muted/20 p-4 text-xs"
    >
      <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        <UserCheck className="size-3.5 text-emerald-500" aria-hidden />
        Delivery Instructions, System Audit &amp; Operator After-Action Notes (
        {notes.length})
      </h4>

      {notes.length === 0 ? (
        <p className="text-muted-foreground">
          No covert notes or operator annotations recorded for this incident.
        </p>
      ) : (
        <div className="space-y-1.5">
          {notes.map((note, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground/95"
            >
              {note}
            </div>
          ))}
        </div>
      )}

      {/* Append Post-Incident After-Action Note Form */}
      <form
        onSubmit={handleFormSubmit}
        className="flex flex-wrap items-center gap-2 pt-1"
      >
        <input
          type="text"
          value={draftNote}
          onChange={(e) => onDraftNoteChange(e.target.value)}
          placeholder="Append post-incident after-action review note (e.g., Debriefed with unit, case #)..."
          aria-label="Append after-action review note"
          className="h-9 min-w-[220px] flex-1 rounded-xl border border-input bg-background px-3 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary"
        />
        <button
          type="submit"
          disabled={submitting || !draftNote.trim()}
          className="h-9 rounded-xl bg-primary px-4 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Saving Note…" : "Add After-Action Note"}
        </button>
      </form>
    </section>
  )
}
