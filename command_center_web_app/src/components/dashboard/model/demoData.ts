/**
 * Made-up data for the dashboard's demo tools: the "simulate covert order" button and the
 * archive's "load samples" action. No real personal data.
 */
import type {
  DispatchAssignment,
  Incident,
  IncidentCategory,
  SimulateIncidentRequest,
} from "@/types"

/** The unit registered on duty before simulating, when no responder is known yet. */
export const DEFAULT_SIMULATION_UNIT = {
  responderId: "responder1",
  callsign: "UNIT-101",
  status: "AVAILABLE",
  lat: 51.0447,
  lng: -114.0719,
} as const

export interface SimulatedDistressOrder {
  /** Sent to command_center_service, which persists and matches it. */
  request: SimulateIncidentRequest
  /** Shown locally when command_center_service is offline. */
  fallbackIncident: Incident
}

/**
 * A covert distress order somewhere near downtown Calgary. Even runs give a standard P1 order;
 * odd runs give a NEEDS_REVIEW order with an unrecognized menu item.
 */
export function buildSimulatedDistressOrder(run: number, nowIso: string): SimulatedDistressOrder {
  const randomSuffix = Math.floor(100 + Math.random() * 899)
  const lat = 51.0379 + (Math.random() - 0.5) * 0.018
  const lng = -114.0805 + (Math.random() - 0.5) * 0.024

  const isReviewScenario = run % 2 === 1
  const category: IncidentCategory = isReviewScenario
    ? "UNCLASSIFIED_SILENT_ALARM"
    : "UNLAWFUL_CONFINEMENT_OR_STALKING"
  const covertNotes = isReviewScenario
    ? "Covert order decoded: LARGE UNKNOWN_ITEM + STUFFED crust + Creamy Garlic Dip + SPECIAL_GARLIC_KNOTS. Caller whispered: 'Locked in back office, please hurry — do not use sirens.'"
    : "Covert order decoded: LARGE VEGGIE_DELIGHT + STUFFED crust + Creamy Garlic Dip. Please do not ring buzzer — dog barks."

  const coordinates = { lat, lng, accuracyMeters: 5.2, capturedAt: nowIso }
  const shared = {
    incidentId: `inc-calgary-${randomSuffix}`,
    sourceOrderId: `ord-sim-${randomSuffix}`,
    victimId: `sim-caller-${randomSuffix}`,
    victimName: "Jordan Vance",
    victimPhone: "+14035550177",
    homeAddress: "820 17 Ave SW, Calgary, AB",
    emergencyContact: { name: "Sam Vance", phone: "+14035550188", relationship: "Partner" },
    incidentCategory: category,
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
    tacticalFlags: ["SILENT_APPROACH_NO_SIRENS", "MULTIPLE_VICTIMS", "STAGE_EMS_NEARBY"],
    unrecognized: isReviewScenario ? ["SPECIAL_GARLIC_KNOTS"] : [],
    coordinates,
    fullAddress: "820 17 Ave SW, Calgary, AB, Suite 202 (Side stairwell entrance)",
  } satisfies Partial<Incident>

  return {
    request: { ...shared, rawCovertNotes: covertNotes, incidentStatus: "NEW_REPORT" },
    fallbackIncident: {
      ...shared,
      locationHistory: [{ ...coordinates }],
      covertNotesHistory: [covertNotes],
      latestReportStatus: "NEW_REPORT",
      state: isReviewScenario ? "NEEDS_REVIEW" : "AWAITING_RESPONDER",
      needsOperatorReview: isReviewScenario,
      assignedResponderId: null,
      declinedResponderIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      dispatchedAt: null,
      acceptedAt: null,
      enRouteAt: null,
      onSceneAt: null,
      resolvedAt: null,
    },
  }
}

export interface SampleArchive {
  incidents: Incident[]
  assignments: DispatchAssignment[]
}

/** Three resolved incidents (completed, duress resolved, safe-PIN cancelled) and their assignment log. */
export function buildSampleArchive(nowMs: number): SampleArchive {
  const isoMinusMinutes = (mins: number) => new Date(nowMs - mins * 60_000).toISOString()

  const completed: Incident = {
    incidentId: "inc-arch-901",
    sourceOrderId: "ord-arch-901",
    victimId: "customer1",
    victimName: "Elena Rostova",
    victimPhone: "+14035550112",
    homeAddress: "412 Memorial Dr NW, Calgary, AB",
    emergencyContact: {
      name: "Victor Rostov",
      phone: "+14035550119",
      relationship: "Brother",
    },
    incidentCategory: "VIOLENT_ASSAULT",
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
    tacticalFlags: ["SILENT_APPROACH_NO_SIRENS", "STAGE_EMS_NEARBY"],
    unrecognized: [],
    coordinates: {
      lat: 51.0548,
      lng: -114.0708,
      accuracyMeters: 4.1,
      capturedAt: isoMinusMinutes(22),
    },
    locationHistory: [
      { lat: 51.0532, lng: -114.0731, accuracyMeters: 5.0, capturedAt: isoMinusMinutes(34) },
      { lat: 51.0541, lng: -114.0719, accuracyMeters: 4.5, capturedAt: isoMinusMinutes(29) },
      { lat: 51.0548, lng: -114.0708, accuracyMeters: 4.1, capturedAt: isoMinusMinutes(22) },
    ],
    fullAddress: "412 Memorial Dr NW, Apt 4B, Calgary, AB",
    covertNotesHistory: [
      "Covert order decoded: LARGE SUPREME_SPECIAL + STUFFED crust + Creamy Garlic Dip.",
      "[OPERATOR DISPATCHER1]: Confirmed silent approach with UNIT-101; EMS staged 2 blocks east.",
    ],
    latestReportStatus: "SITUATION_UPDATE",
    state: "RESOLVED",
    needsOperatorReview: false,
    assignedResponderId: "responder1",
    declinedResponderIds: [],
    createdAt: isoMinusMinutes(35),
    updatedAt: isoMinusMinutes(18),
    dispatchedAt: isoMinusMinutes(34),
    acceptedAt: isoMinusMinutes(33),
    enRouteAt: isoMinusMinutes(31),
    onSceneAt: isoMinusMinutes(24),
    resolvedAt: isoMinusMinutes(18),
  }

  const duressResolved: Incident = {
    incidentId: "inc-arch-902",
    sourceOrderId: "ord-arch-902",
    victimId: "customer2",
    victimName: "Marcus Sterling",
    victimPhone: "+14035550144",
    homeAddress: "1108 10 Ave SW, Calgary, AB",
    emergencyContact: {
      name: "Claire Sterling",
      phone: "+14035550145",
      relationship: "Spouse",
    },
    incidentCategory: "UNLAWFUL_CONFINEMENT_OR_STALKING",
    priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
    suspectStatus: "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
    tacticalFlags: [
      "COERCION_DURESS_ALERT",
      "SILENT_APPROACH_NO_SIRENS",
      "CHILDREN_PRESENT_IN_RESIDENCE",
    ],
    unrecognized: [],
    coordinates: {
      lat: 51.0442,
      lng: -114.0865,
      accuracyMeters: 3.8,
      capturedAt: isoMinusMinutes(55),
    },
    locationHistory: [
      { lat: 51.0435, lng: -114.0878, accuracyMeters: 4.2, capturedAt: isoMinusMinutes(68) },
      { lat: 51.0442, lng: -114.0865, accuracyMeters: 3.8, capturedAt: isoMinusMinutes(55) },
    ],
    fullAddress: "1108 10 Ave SW, Unit 904, Calgary, AB",
    covertNotesHistory: [
      "Initial covert order decoded: MEDIUM VEGGIE_DELIGHT + Extra Napkins.",
      "Universal Duress Code 9999 entered on order cancellation screen — escalated to P1 Critical.",
      "[OPERATOR DISPATCHER1]: Suspect taken into custody by CPS tactical team; victims safe.",
    ],
    latestReportStatus: "COERCION_DURESS_ESCALATION",
    state: "RESOLVED",
    needsOperatorReview: false,
    assignedResponderId: "responder2",
    declinedResponderIds: ["responder1"],
    createdAt: isoMinusMinutes(70),
    updatedAt: isoMinusMinutes(48),
    dispatchedAt: isoMinusMinutes(68),
    acceptedAt: isoMinusMinutes(67),
    enRouteAt: isoMinusMinutes(65),
    onSceneAt: isoMinusMinutes(56),
    resolvedAt: isoMinusMinutes(48),
  }

  const cancelled: Incident = {
    incidentId: "inc-arch-903",
    sourceOrderId: "ord-arch-903",
    victimId: "customer3",
    victimName: "Priya Dhaliwal",
    victimPhone: "+14035550199",
    homeAddress: "2404 Kensington Rd NW, Calgary, AB",
    emergencyContact: {
      name: "Rohan Dhaliwal",
      phone: "+14035550198",
      relationship: "Parent",
    },
    incidentCategory: "DOMESTIC_DISTURBANCE",
    priorityLevel: "PRIORITY_2_URGENT",
    suspectStatus: "SUSPECT_FLED_SCENE",
    tacticalFlags: [],
    unrecognized: [],
    coordinates: {
      lat: 51.0525,
      lng: -114.0938,
      accuracyMeters: 6.0,
      capturedAt: isoMinusMinutes(95),
    },
    locationHistory: [
      { lat: 51.0525, lng: -114.0938, accuracyMeters: 6.0, capturedAt: isoMinusMinutes(95) },
    ],
    fullAddress: "2404 Kensington Rd NW, Calgary, AB",
    covertNotesHistory: [
      "Covert order decoded: MEDIUM PEPPERONI_FEAST + THIN crust.",
      "[SYSTEM] Order cancelled by caller with verified safe PIN; incident closed.",
    ],
    latestReportStatus: "CANCELLATION_REQUESTED",
    state: "RESOLVED",
    needsOperatorReview: false,
    assignedResponderId: "responder1",
    declinedResponderIds: [],
    createdAt: isoMinusMinutes(96),
    updatedAt: isoMinusMinutes(91),
    dispatchedAt: isoMinusMinutes(95),
    acceptedAt: isoMinusMinutes(94),
    enRouteAt: null,
    onSceneAt: null,
    resolvedAt: isoMinusMinutes(91),
  }

  const assignments: DispatchAssignment[] = [
    {
      assignmentId: "asg-arch-901-disp",
      incidentId: "inc-arch-901",
      orderId: "ord-arch-901",
      responderId: "responder1",
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      incidentCategory: "VIOLENT_ASSAULT",
      status: "DISPATCHED",
      reason: null,
      distanceKm: 1.4,
      assignedAt: isoMinusMinutes(34),
      updatedAt: isoMinusMinutes(34),
    },
    {
      assignmentId: "asg-arch-901-res",
      incidentId: "inc-arch-901",
      orderId: "ord-arch-901",
      responderId: "responder1",
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      incidentCategory: "VIOLENT_ASSAULT",
      status: "RESOLVED",
      reason: "Scene secured; EMS transport completed",
      distanceKm: 0.0,
      assignedAt: isoMinusMinutes(34),
      updatedAt: isoMinusMinutes(18),
    },
    {
      assignmentId: "asg-arch-902-dec",
      incidentId: "inc-arch-902",
      orderId: "ord-arch-902",
      responderId: "responder1",
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      incidentCategory: "UNLAWFUL_CONFINEMENT_OR_STALKING",
      status: "DECLINED",
      reason: "ENGAGED_ON_PRIOR_CALL",
      distanceKm: 2.1,
      assignedAt: isoMinusMinutes(69),
      updatedAt: isoMinusMinutes(68),
    },
    {
      assignmentId: "asg-arch-902-res",
      incidentId: "inc-arch-902",
      orderId: "ord-arch-902",
      responderId: "responder2",
      priorityLevel: "PRIORITY_1_CRITICAL_IMMEDIATE",
      incidentCategory: "UNLAWFUL_CONFINEMENT_OR_STALKING",
      status: "RESOLVED",
      reason: "Duress 9999 intervention completed",
      distanceKm: 0.9,
      assignedAt: isoMinusMinutes(68),
      updatedAt: isoMinusMinutes(48),
    },
    {
      assignmentId: "asg-arch-903-canc",
      incidentId: "inc-arch-903",
      orderId: "ord-arch-903",
      responderId: "responder1",
      priorityLevel: "PRIORITY_2_URGENT",
      incidentCategory: "DOMESTIC_DISTURBANCE",
      status: "CANCELLED",
      reason: "Verified caller PIN cancellation — unit stood down",
      distanceKm: 1.8,
      assignedAt: isoMinusMinutes(95),
      updatedAt: isoMinusMinutes(91),
    },
  ]

  return { incidents: [completed, duressResolved, cancelled], assignments }
}
