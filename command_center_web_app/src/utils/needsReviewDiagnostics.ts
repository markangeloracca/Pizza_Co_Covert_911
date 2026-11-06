import type { Incident, ResponderUnit } from "@/types"
import {
  buildDiagnosticContext,
  buildManualVerificationFallbackItem,
  buildMasterFixPatch,
  DIAGNOSTIC_RULES,
  inferRecommendedCategory,
  inferRecommendedSuspectStatus,
  type NeedsReviewAnalysis,
  type NeedsReviewDiagnosticItem,
} from "./diagnostics"

export {
  inferRecommendedCategory,
  inferRecommendedSuspectStatus,
  type NeedsReviewAnalysis,
  type NeedsReviewDiagnosticItem,
}

/**
 * Analyzes why an incident has `needsOperatorReview = true` or `state === "NEEDS_REVIEW"`
 * and generates smart explanations + one-click recommended fixes.
 */
export function analyzeNeedsReview(
  incident: Incident,
  responders: ResponderUnit[]
): NeedsReviewAnalysis {
  const isFlagged =
    incident.state !== "RESOLVED" &&
    (incident.needsOperatorReview || incident.state === "NEEDS_REVIEW")

  if (!isFlagged) {
    return {
      needsReview: false,
      shortQueueReason: null,
      diagnostics: [],
      masterFixPatch: { clearOperatorReview: true },
    }
  }

  const ctx = buildDiagnosticContext(incident, responders)

  const diagnostics: NeedsReviewDiagnosticItem[] = DIAGNOSTIC_RULES.map(
    (rule) => rule(ctx)
  ).filter((item): item is NeedsReviewDiagnosticItem => item !== null)

  if (diagnostics.length === 0) {
    diagnostics.push(buildManualVerificationFallbackItem(ctx))
  }

  return {
    needsReview: true,
    shortQueueReason: diagnostics[0]?.title ?? "Operator review required",
    diagnostics,
    masterFixPatch: buildMasterFixPatch(diagnostics),
  }
}
