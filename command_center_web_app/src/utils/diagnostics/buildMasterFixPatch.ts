import type { TriageOverrideRequest } from "@/types"
import type { NeedsReviewDiagnosticItem } from "./types"

/**
 * Aggregates individual diagnostic triage patches into a single composite
 * `TriageOverrideRequest` for the "Apply All Recommended Fixes" action.
 */
export function buildMasterFixPatch(
  diagnostics: NeedsReviewDiagnosticItem[]
): TriageOverrideRequest {
  const masterPatch: TriageOverrideRequest = {
    clearOperatorReview: true,
  }
  const masterNotes: string[] = []

  for (const item of diagnostics) {
    if (item.masterNoteSummary) {
      masterNotes.push(item.masterNoteSummary)
    }
    const patch = item.triagePatch
    if (!patch) continue

    if (patch.incidentCategory) {
      masterPatch.incidentCategory = patch.incidentCategory
    }
    if (patch.priorityLevel) {
      masterPatch.priorityLevel = patch.priorityLevel
    }
    if (patch.suspectStatus) {
      masterPatch.suspectStatus = patch.suspectStatus
    }
    if (patch.resetDeclinedResponders) {
      masterPatch.resetDeclinedResponders = true
    }
  }

  masterPatch.operatorNotes =
    masterNotes.length > 0
      ? `Smart Review Resolution: ${masterNotes.join("; ")}.`
      : "Dispatcher verified triage and cleared NEEDS_REVIEW hold."

  return masterPatch
}
