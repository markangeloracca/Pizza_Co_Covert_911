import type {
  Incident,
  IncidentCategory,
} from "@/types"
import type {
  CategoryInferenceResult,
  SuspectInferenceResult,
} from "./types"

type TacticalFlag = Incident["tacticalFlags"][number]

interface CategoryHeuristicRule {
  category: IncidentCategory
  rationale: string
  flags?: TacticalFlag[]
  keywords?: string[]
  predicate?: (incident: Incident) => boolean
}

const CATEGORY_HEURISTIC_RULES: CategoryHeuristicRule[] = [
  {
    category: "MEDICAL_EMERGENCY",
    flags: [
      "PARAMEDIC_CODE_BLUE",
      "INDICATOR_NOT_MOVING",
      "INDICATOR_BLEEDING",
    ],
    keywords: ["bleeding", "breathing", "medical"],
    rationale:
      "Medical / trauma tactical indicators (Code Blue / Bleeding / Not Moving) detected in order.",
  },
  {
    category: "UNLAWFUL_CONFINEMENT_OR_STALKING",
    flags: ["COERCION_DURESS_ALERT"],
    keywords: ["locked", "trapped", "following"],
    predicate: (inc) =>
      inc.latestReportStatus === "COERCION_DURESS_ESCALATION",
    rationale:
      "Coercion / confinement indicators detected in covert report.",
  },
  {
    category: "DOMESTIC_DISTURBANCE",
    flags: ["CHILDREN_PRESENT_IN_RESIDENCE"],
    keywords: ["shouting", "argument", "partner"],
    rationale:
      "Residence / household disturbance indicators (Children Present / domestic notes) detected.",
  },
  {
    category: "VIOLENT_ASSAULT",
    flags: ["SILENT_APPROACH_NO_SIRENS", "MULTIPLE_VICTIMS"],
    predicate: (inc) =>
      inc.suspectStatus === "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
    rationale:
      "High-threat armed suspect or silent approach flags indicate an active violent threat.",
  },
]

/**
 * Infers the most appropriate IncidentCategory from tactical flags and covert notes
 * when an incident arrived as UNCLASSIFIED_SILENT_ALARM.
 */
export function inferRecommendedCategory(
  incident: Incident
): CategoryInferenceResult {
  const flagSet = new Set(incident.tacticalFlags)
  const notesText = incident.covertNotesHistory.join(" ").toLowerCase()

  for (const rule of CATEGORY_HEURISTIC_RULES) {
    const matchedFlag = rule.flags?.some((f) => flagSet.has(f)) ?? false
    const matchedKeyword =
      rule.keywords?.some((kw) => notesText.includes(kw)) ?? false
    const matchedPredicate = rule.predicate?.(incident) ?? false

    if (matchedFlag || matchedKeyword || matchedPredicate) {
      return {
        category: rule.category,
        rationale: rule.rationale,
      }
    }
  }

  return {
    category: "DOMESTIC_DISTURBANCE",
    rationale:
      "Standard residential covert silent alarm fallback when no specific trauma trigger is present.",
  }
}

export function inferRecommendedSuspectStatus(
  incident: Incident
): SuspectInferenceResult {
  if (
    incident.priorityLevel === "PRIORITY_1_CRITICAL_IMMEDIATE" ||
    incident.tacticalFlags.includes("SILENT_APPROACH_NO_SIRENS") ||
    incident.tacticalFlags.includes("COERCION_DURESS_ALERT")
  ) {
    return {
      suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
      rationale:
        "P1 Critical / Silent Approach flags warrant treating suspect as on-scene with imminent danger.",
    }
  }
  return {
    suspectStatus: "SUSPECT_ON_SCENE_UNARMED",
    rationale:
      "Default active-scene precaution for non-P1 covert distress calls.",
  }
}
