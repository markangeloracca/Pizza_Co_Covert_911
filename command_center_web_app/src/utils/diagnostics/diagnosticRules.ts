import {
  CATEGORY_LABELS,
  PRIORITY_META,
  SUSPECT_META,
} from "@/types"
import {
  buildStandbyResponderNearIncident,
  pickBestAvailableResponder,
} from "./responderCandidates"
import {
  inferRecommendedCategory,
  inferRecommendedSuspectStatus,
} from "./triageInference"
import type {
  DiagnosticContext,
  DiagnosticRule,
  NeedsReviewDiagnosticItem,
} from "./types"

export const evaluateUnclassifiedCategoryRule: DiagnosticRule = ({
  incident,
}) => {
  if (incident.incidentCategory !== "UNCLASSIFIED_SILENT_ALARM") return null

  const inferred = inferRecommendedCategory(incident)
  const catLabel = CATEGORY_LABELS[inferred.category].label

  return {
    id: "unclassified-category",
    severity: "critical",
    title: "Unclassified Silent Alarm (Missing Pizza Category Trigger)",
    whyItNeedsReview: `The order used an unmapped base item (${CATEGORY_LABELS.UNCLASSIFIED_SILENT_ALARM.pizzaCode}), so automated triage could not classify the emergency type. ${inferred.rationale}`,
    recommendedFixSummary: `Reclassify incident category as "${catLabel}" based on tactical flags & delivery notes, then clear the review hold.`,
    actionButtonLabel: `Fix: Reclassify as ${CATEGORY_LABELS[inferred.category].shortLabel} & Clear Review`,
    masterNoteSummary: `Reclassified UNCLASSIFIED_SILENT_ALARM → ${catLabel}`,
    triagePatch: {
      incidentCategory: inferred.category,
      clearOperatorReview: true,
      operatorNotes: `Smart Triage Fix: Reclassified silent alarm as ${catLabel}.`,
    },
  }
}

export const evaluateUnrecognizedMenuCodesRule: DiagnosticRule = ({
  incident,
}) => {
  if (incident.unrecognized.length === 0) return null

  const codesText = incident.unrecognized.join(", ")
  return {
    id: "unrecognized-codes",
    severity: "warning",
    title: `Unrecognized Covert Menu Item(s): ${codesText}`,
    whyItNeedsReview: `The caller included ${incident.unrecognized.length} item code(s) (${codesText}) not found in the covert cipher table. Until acknowledged, situation updates keep re-flagging this incident for review.`,
    recommendedFixSummary: `Verify the delivery instructions below and acknowledge [${codesText}] so the system clears the unmapped-item hold.`,
    actionButtonLabel: "Fix: Acknowledge Unmapped Codes & Clear Review",
    masterNoteSummary: `Acknowledged unmapped menu codes (${codesText})`,
    triagePatch: {
      clearOperatorReview: true,
      operatorNotes: `Verified and acknowledged unmapped menu item(s): ${codesText}.`,
    },
  }
}

export const evaluateDuressEscalationRule: DiagnosticRule = ({ incident }) => {
  const isDuress =
    incident.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
    incident.tacticalFlags.includes("COERCION_DURESS_ALERT")
  if (!isDuress) return null

  return {
    id: "duress-9999-review",
    severity: "critical",
    title: "Duress PIN 9999 Coercion Escalation Requires Operator Sign-Off",
    whyItNeedsReview:
      "Victim entered coercion code 9999 on the cancellation screen. Automated triage escalated the call to P1 Critical Immediate and flagged it so a dispatcher confirms silent approach (no sirens) with the field unit.",
    recommendedFixSummary:
      "Confirm Priority 1 Critical classification, verify silent approach protocol, and clear the operator review flag.",
    actionButtonLabel: "Fix: Confirm P1 Silent Approach & Clear Review",
    masterNoteSummary: "Confirmed P1 Silent Approach for Duress PIN 9999",
    triagePatch: {
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      clearOperatorReview: true,
      operatorNotes:
        "Confirmed P1 Silent Approach protocol for Duress 9999 coercion escalation.",
    },
  }
}

export const evaluateDeclinedRespondersRule: DiagnosticRule = (ctx) => {
  const { incident, responderById } = ctx
  if (
    incident.declinedResponderIds.length === 0 ||
    incident.assignedResponderId
  ) {
    return null
  }

  const declinedLabels = incident.declinedResponderIds.map((id) => {
    const u = responderById.get(id)
    return u ? `${u.callsign} (${id})` : id
  })
  const nextCandidate = pickBestAvailableResponder(ctx)

  return {
    id: "declined-responders-blocking",
    severity: "critical",
    title: `Previous Unit(s) Declined or Went Off-Duty (${declinedLabels.join(", ")})`,
    whyItNeedsReview: `Automatic Haversine dispatch excludes units in declinedResponderIds (${incident.declinedResponderIds.join(
      ", "
    )}). When all available units are on that exclusion list, the incident stays stuck in NEEDS_REVIEW without a responder.`,
    recommendedFixSummary: nextCandidate
      ? `Reset declined unit exclusions and immediately dispatch ${nextCandidate.callsign} (${nextCandidate.responderId}).`
      : "Reset the declined responder exclusion list so any unit coming available can be matched immediately.",
    actionButtonLabel: nextCandidate
      ? `Fix: Reset Exclusions & Dispatch ${nextCandidate.callsign}`
      : "Fix: Reset Declined Unit Exclusions & Re-Queue",
    masterNoteSummary: `Reset declined responder exclusions (${incident.declinedResponderIds.join(", ")})`,
    triagePatch: {
      clearOperatorReview: true,
      resetDeclinedResponders: true,
      operatorNotes: `Reset declined responder exclusions (${incident.declinedResponderIds.join(
        ", "
      )}) and re-queued for immediate dispatch.`,
    },
    assignResponderId: nextCandidate?.responderId,
  }
}

export const evaluateNoAvailableRespondersRule: DiagnosticRule = ({
  incident,
  responders,
  availableUnits,
}) => {
  if (incident.assignedResponderId || availableUnits.length > 0) return null

  const fallbackExistingUnit = responders[0]

  return {
    id: "no-available-responders",
    severity: "warning",
    title: "Incident Unassigned — 0 Field Units Currently AVAILABLE",
    whyItNeedsReview:
      responders.length === 0
        ? "No field responder units have checked in on duty yet, so automated Haversine dispatch has no candidates to assign."
        : `All ${responders.length} registered responder unit(s) are currently ${responders
            .map((r) => `${r.callsign}: ${r.state}`)
            .join(", ")}.`,
    recommendedFixSummary: fallbackExistingUnit
      ? `Override unit state to assign ${fallbackExistingUnit.callsign} (${fallbackExistingUnit.responderId}), or bring a standby tactical unit on-duty.`
      : "Activate a standby Calgary responder unit (CPS-101) near the incident and dispatch immediately.",
    actionButtonLabel: fallbackExistingUnit
      ? `Fix: Force Assign ${fallbackExistingUnit.callsign}`
      : "Fix: Activate Standby Unit CPS-101 & Dispatch",
    assignResponderId: fallbackExistingUnit?.responderId,
    activateStandbyResponder: fallbackExistingUnit
      ? undefined
      : buildStandbyResponderNearIncident(incident),
  }
}

export const evaluateUnknownSuspectRule: DiagnosticRule = ({ incident }) => {
  if (incident.suspectStatus !== "UNKNOWN") return null

  const inferredSuspect = inferRecommendedSuspectStatus(incident)
  const suspectLabel = SUSPECT_META[inferredSuspect.suspectStatus].label

  return {
    id: "unknown-suspect-status",
    severity: "info",
    title: "Suspect Threat Posture Is UNKNOWN",
    whyItNeedsReview: `The covert order crust code was unmapped, leaving field units without confirmation of whether a suspect is armed on scene. ${inferredSuspect.rationale}`,
    recommendedFixSummary: `Set suspect status to "${suspectLabel}" so responding units receive clear tactical posture guidance.`,
    actionButtonLabel: `Fix: Set Posture to "${
      inferredSuspect.suspectStatus ===
      "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER"
        ? "Armed / Imminent"
        : "On Scene Unarmed"
    }" & Clear Review`,
    masterNoteSummary: `Set suspect posture → ${suspectLabel}`,
    triagePatch: {
      suspectStatus: inferredSuspect.suspectStatus,
      clearOperatorReview: true,
      operatorNotes: `Updated suspect posture from UNKNOWN to ${suspectLabel}.`,
    },
  }
}

export function buildManualVerificationFallbackItem(
  ctx: DiagnosticContext
): NeedsReviewDiagnosticItem {
  const { incident } = ctx
  const nearestCandidate = pickBestAvailableResponder(ctx)

  return {
    id: "manual-operator-signoff",
    severity: "info",
    title: "Pending Dispatcher Triage Verification Sign-Off",
    whyItNeedsReview: `Incident ${incident.incidentId} is flagged for human operator verification (${PRIORITY_META[incident.priorityLevel].shortLabel} · ${CATEGORY_LABELS[incident.incidentCategory].shortLabel}) before clearing the review queue.`,
    recommendedFixSummary:
      nearestCandidate && !incident.assignedResponderId
        ? `Approve the decoded triage classification, clear NEEDS_REVIEW, and dispatch nearest unit ${nearestCandidate.callsign} (${nearestCandidate.responderId}).`
        : "Approve the decoded triage classification and clear the NEEDS_REVIEW flag.",
    actionButtonLabel:
      nearestCandidate && !incident.assignedResponderId
        ? `Fix: Approve Triage & Dispatch ${nearestCandidate.callsign}`
        : "Fix: Approve Triage & Clear Review Flag",
    triagePatch: {
      clearOperatorReview: true,
      operatorNotes:
        "Dispatcher verified covert triage classification and cleared NEEDS_REVIEW flag.",
    },
    assignResponderId:
      !incident.assignedResponderId && nearestCandidate
        ? nearestCandidate.responderId
        : undefined,
  }
}

export const DIAGNOSTIC_RULES: DiagnosticRule[] = [
  evaluateUnclassifiedCategoryRule,
  evaluateUnrecognizedMenuCodesRule,
  evaluateDuressEscalationRule,
  evaluateDeclinedRespondersRule,
  evaluateNoAvailableRespondersRule,
  evaluateUnknownSuspectRule,
]
