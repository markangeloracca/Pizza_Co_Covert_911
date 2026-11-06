import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  Radio,
  ShieldAlert,
  Siren,
  UserCheck,
  X,
} from "lucide-react"
import { useEffect, useState } from "react"
import { CategoryIcon } from "@/components/incident/IncidentQueuePanel"
import { haversineDistanceKm } from "@/services/api"
import {
  CATEGORY_LABELS,
  INCIDENT_CATEGORIES,
  PRIORITY_LEVELS,
  PRIORITY_META,
  SUSPECT_META,
  SUSPECT_STATUSES,
  TACTICAL_FLAG_META,
  type Incident,
  type IncidentCategory,
  type PriorityLevel,
  type ResponderUnit,
  type SuspectStatus,
  type TriageOverrideRequest,
} from "@/types"

interface IncidentDialogProps {
  incident: Incident | null
  responders: ResponderUnit[]
  onClose: () => void
  onManualAssign: (incidentId: string, responderId: string) => Promise<void>
  onTriageOverride: (
    incidentId: string,
    payload: TriageOverrideRequest
  ) => Promise<void>
}

export function IncidentDialog({
  incident,
  responders,
  onClose,
  onManualAssign,
  onTriageOverride,
}: IncidentDialogProps) {
  const [category, setCategory] = useState<IncidentCategory>("VIOLENT_ASSAULT")
  const [priority, setPriority] = useState<PriorityLevel>(
    "PRIORITY_1_CRITICAL_IMMEDIATE"
  )
  const [suspectStatus, setSuspectStatus] = useState<SuspectStatus>("UNKNOWN")
  const [operatorNotes, setOperatorNotes] = useState("")
  const [clearReview, setClearReview] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!incident) return
    setCategory(incident.incidentCategory)
    setPriority(incident.priorityLevel)
    setSuspectStatus(incident.suspectStatus)
    setOperatorNotes("")
    setClearReview(incident.needsOperatorReview)
  }, [incident])

  useEffect(() => {
    if (!incident) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [incident, onClose])

  if (!incident) return null

  const isDuress =
    incident.latestReportStatus === "COERCION_DURESS_ESCALATION" ||
    incident.tacticalFlags.includes("COERCION_DURESS_ALERT")

  const respondersWithDistance = responders
    .map((r) => {
      const dist =
        incident.coordinates && r.lat !== null && r.lng !== null
          ? haversineDistanceKm(
              incident.coordinates.lat,
              incident.coordinates.lng,
              r.lat,
              r.lng
            )
          : null
      return { unit: r, distanceKm: dist }
    })
    .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))

  const handleTriageSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      await onTriageOverride(incident.incidentId, {
        incidentCategory: category,
        priorityLevel: priority,
        suspectStatus,
        operatorNotes: operatorNotes.trim() || undefined,
        clearOperatorReview: clearReview,
      })
      setOperatorNotes("")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incident-dialog-title"
      onClick={onClose}
    >
      <article
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close incident dialog"
          className="absolute top-4 right-4 z-10 flex size-9 items-center justify-center rounded-full border border-border bg-muted/80 text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <X className="size-4" aria-hidden />
        </button>

        <div className="space-y-6 p-6 sm:p-8">
          {/* Critical Coercion / Duress 9999 Banner */}
          {isDuress && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-red-500/50 bg-red-500/15 p-4 text-red-800 dark:text-red-200"
            >
              <Siren className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="text-sm font-bold tracking-tight">
                  COERCION / DURESS PIN 9999 DETECTED — DO NOT CANCEL DISPATCH
                </p>
                <p>
                  The victim entered universal duress code <code className="font-mono font-bold">9999</code>{" "}
                  on order <code className="font-mono">{incident.sourceOrderId}</code>. The customer app
                  displayed a fake cancellation receipt to protect the victim. Maintain Priority 1 silent
                  approach.
                </p>
              </div>
            </div>
          )}

          {/* Header Metadata */}
          <header className="space-y-3 pr-10">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  PRIORITY_META[incident.priorityLevel].badgeClass
                }`}
              >
                {PRIORITY_META[incident.priorityLevel].label}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-medium text-foreground">
                <CategoryIcon category={incident.incidentCategory} className="size-3.5" />
                {CATEGORY_LABELS[incident.incidentCategory].label}
              </span>
              <span className="inline-flex items-center rounded-full bg-sky-500/15 px-2.5 py-1 font-mono text-xs font-semibold text-sky-700 ring-1 ring-sky-500/30 dark:text-sky-300">
                State: {incident.state}
              </span>
            </div>

            <h2
              id="incident-dialog-title"
              className="text-[clamp(1.35rem,1.1rem+1vw,1.75rem)] leading-tight font-semibold tracking-tight text-foreground"
            >
              {incident.victimName} — {incident.fullAddress}
            </h2>

            <p className="text-xs text-muted-foreground">
              Incident ID: <code className="font-mono text-foreground">{incident.incidentId}</code> ·
              Source Order: <code className="font-mono text-foreground">{incident.sourceOrderId}</code> ·
              Suspect Status:{" "}
              <span className="font-semibold text-foreground">
                {SUSPECT_META[incident.suspectStatus]?.label ?? incident.suspectStatus}
              </span>
            </p>
          </header>

          {/* Unrecognized Covert Menu Items Alert */}
          {incident.unrecognized.length > 0 && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
              <div>
                <p className="font-semibold text-foreground">
                  Unrecognized Covert Menu Codes Flagged for Operator Review:
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {incident.unrecognized.map((code) => (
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
          )}

          {/* Decoded Tactical Flags & Covert Notes */}
          <div className="grid gap-4 sm:grid-cols-2">
            <section
              aria-label="Decoded Tactical Flags"
              className="rounded-xl border border-border bg-muted/30 p-4"
            >
              <h3 className="mb-2.5 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <ShieldAlert className="size-3.5 text-red-500" aria-hidden />
                Decoded Tactical Flags ({incident.tacticalFlags.length})
              </h3>
              {incident.tacticalFlags.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No additional add-on tactical flags reported.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {incident.tacticalFlags.map((flag) => {
                    const meta = TACTICAL_FLAG_META[flag]
                    return (
                      <li
                        key={flag}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border/80 bg-card px-3 py-1.5 text-xs"
                      >
                        <span className="font-medium text-foreground">
                          {meta?.label ?? flag}
                        </span>
                        {meta?.covertSource && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {meta.covertSource}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section
              aria-label="Victim & Emergency Contact"
              className="space-y-2.5 rounded-xl border border-border bg-muted/30 p-4 text-xs"
            >
              <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <MapPin className="size-3.5 text-sky-500" aria-hidden />
                Subject &amp; Location Intelligence
              </h3>
              <div className="space-y-1">
                <p className="text-muted-foreground">
                  Victim Phone:{" "}
                  <a
                    href={`tel:${incident.victimPhone}`}
                    className="font-medium text-foreground underline"
                  >
                    {incident.victimPhone}
                  </a>
                </p>
                <p className="text-muted-foreground">
                  Home Address:{" "}
                  <span className="text-foreground">{incident.homeAddress}</span>
                </p>
                {incident.coordinates && (
                  <div className="mt-1 space-y-1">
                    <p className="font-mono text-[11px] text-muted-foreground">
                      GPS: {incident.coordinates.lat.toFixed(5)},{" "}
                      {incident.coordinates.lng.toFixed(5)} (±
                      {incident.coordinates.accuracyMeters ?? 5}m)
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {incident.state !== "RESOLVED" ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-500/30 dark:text-emerald-300">
                          <span className="size-1.5 animate-pulse rounded-full bg-emerald-500" aria-hidden />
                          LIVE GPS TRACKING ACTIVE
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                          GPS TRACKING STOPPED (RESOLVED)
                        </span>
                      )}
                      {incident.coordinates.capturedAt && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          Fix:{" "}
                          {new Date(incident.coordinates.capturedAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      )}
                      {incident.locationHistory && incident.locationHistory.length > 0 && (
                        <span className="font-mono text-[10px] text-muted-foreground">
                          · {incident.locationHistory.length} trail pts
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {incident.emergencyContact && (
                <div className="mt-2 rounded-lg border border-border bg-card p-2.5">
                  <p className="text-[11px] font-semibold text-foreground">
                    Emergency Contact ({incident.emergencyContact.relationship})
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Phone className="size-3" aria-hidden />
                    <span>{incident.emergencyContact.name}:</span>
                    <a
                      href={`tel:${incident.emergencyContact.phone}`}
                      className="font-medium text-foreground underline"
                    >
                      {incident.emergencyContact.phone}
                    </a>
                  </p>
                </div>
              )}

              {incident.covertNotesHistory.length > 0 && (
                <div className="mt-2 space-y-1">
                  <p className="text-[11px] font-semibold text-muted-foreground">
                    Delivery / Situation Notes History:
                  </p>
                  {incident.covertNotesHistory.map((note, idx) => (
                    <p
                      key={idx}
                      className="rounded-md bg-card px-2.5 py-1.5 text-xs italic text-foreground/90 ring-1 ring-border"
                    >
                      “{note}”
                    </p>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Incident Timeline */}
          <section
            aria-label="Response Timeline"
            className="rounded-xl border border-border bg-muted/20 p-4"
          >
            <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              <Clock className="size-3.5" aria-hidden />
              Incident Response Timeline
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
              {[
                { label: "Triaged", time: incident.createdAt },
                { label: "Dispatched", time: incident.dispatchedAt },
                { label: "Accepted", time: incident.acceptedAt },
                { label: "En Route", time: incident.enRouteAt },
                { label: "On Scene", time: incident.onSceneAt },
              ].map((step) => (
                <div
                  key={step.label}
                  className={`rounded-lg border p-2.5 ${
                    step.time
                      ? "border-emerald-500/30 bg-emerald-500/10 text-foreground"
                      : "border-border/60 bg-card/50 text-muted-foreground"
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <CheckCircle2
                      className={`size-3.5 ${
                        step.time ? "text-emerald-500" : "text-muted-foreground/40"
                      }`}
                    />
                    <span>{step.label}</span>
                  </div>
                  <p className="mt-1 font-mono text-[10px]">
                    {step.time
                      ? new Date(step.time).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })
                      : "Pending"}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Manual Responder Dispatch Override + Triage Classification Form */}
          <div className="grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
            {/* Manual Responder Assignment */}
            <section aria-label="Manual Responder Dispatch">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
                <Radio className="size-4 text-sky-500" aria-hidden />
                Responder Dispatch Assignment
              </h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Units sorted by Haversine distance from incident coordinates. Click to dispatch or
                reassign immediately (`POST /api/v1/dispatch/incidents/{incident.incidentId}/assign`).
              </p>
              <ul className="space-y-2">
                {respondersWithDistance.map(({ unit, distanceKm }) => {
                  const isAssignedHere = incident.assignedResponderId === unit.responderId
                  return (
                    <li
                      key={unit.responderId}
                      className={`flex items-center justify-between rounded-xl border p-2.5 text-xs ${
                        isAssignedHere
                          ? "border-sky-500/50 bg-sky-500/10"
                          : "border-border bg-muted/30"
                      }`}
                    >
                      <div>
                        <p className="font-semibold text-foreground">
                          {unit.callsign}{" "}
                          <span className="font-normal text-muted-foreground">
                            ({unit.responderId})
                          </span>
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          State: <span className="font-medium text-foreground">{unit.state}</span>
                          {distanceKm !== null && ` · ${distanceKm.toFixed(2)} km away`}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={submitting || isAssignedHere}
                        onClick={() => onManualAssign(incident.incidentId, unit.responderId)}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isAssignedHere
                            ? "bg-sky-500/20 text-sky-400 cursor-default"
                            : "bg-primary text-primary-foreground hover:opacity-90"
                        }`}
                      >
                        <UserCheck className="size-3.5" aria-hidden />
                        {isAssignedHere ? "Assigned" : "Assign Unit"}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>

            {/* Triage Override Form */}
            <form onSubmit={handleTriageSubmit} className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">
                Operator Triage Override (`PATCH /triage`)
              </h3>

              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Incident Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as IncidentCategory)}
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
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Priority Level
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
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
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Suspect Status
                </label>
                <select
                  value={suspectStatus}
                  onChange={(e) => setSuspectStatus(e.target.value as SuspectStatus)}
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
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Append Operator Note
                </label>
                <input
                  type="text"
                  value={operatorNotes}
                  onChange={(e) => setOperatorNotes(e.target.value)}
                  placeholder="e.g., Confirmed silent approach with UNIT-101…"
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-foreground">
                <input
                  type="checkbox"
                  checked={clearReview}
                  onChange={(e) => setClearReview(e.target.checked)}
                  className="size-4 rounded border-input"
                />
                <span>Clear `NEEDS_REVIEW` operator flag</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-primary py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {submitting ? "Saving Triage Override…" : "Save Triage Classification"}
              </button>
            </form>
          </div>
        </div>
      </article>
    </div>
  )
}
