export { prependMissing, upsertBy } from "./collections"
export {
  buildSampleArchive,
  buildSimulatedDistressOrder,
  DEFAULT_SIMULATION_UNIT,
} from "./demoData"
export { describeIncidentChange, type IncidentNotice } from "./incidentChangeNotice"
export {
  buildIncidentQueue,
  compareByUrgency,
  countAvailableResponders,
  countIncidents,
  isDuress,
  type IncidentCounts,
  type QueueCriteria,
} from "./incidentQueue"
export {
  applyTriageOverride,
  availableUnit,
  buildManualAssignment,
  markDispatched,
  reassignResponders,
  type ActivatedUnit,
} from "./localFallbacks"
