package com.pizzaco.commandcenter.model;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import java.time.Instant;
import java.util.List;
import java.util.Set;
public final class DomainModels {
    private DomainModels() {}
    public record LocationBreadcrumb(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Instant capturedAt
    ) {}
    public record IncidentLocationUpdatedPayload(
        String incidentId,
        String victimId,
        String sourceOrderId,
        Coordinates coordinates,
        List<LocationBreadcrumb> locationHistory,
        Instant updatedAt
    ) {}
    public record Incident(
        String incidentId,
        String sourceOrderId,
        String victimId,
        String victimName,
        String victimPhone,
        String homeAddress,
        EmergencyContact emergencyContact,
        IncidentCategory incidentCategory,
        PriorityLevel priorityLevel,
        SuspectStatus suspectStatus,
        List<String> tacticalFlags,
        List<String> unrecognized,
        Coordinates coordinates,
        String fullAddress,
        List<String> covertNotesHistory,
        IncidentStatus latestReportStatus,
        IncidentState state,
        boolean needsOperatorReview,
        String assignedResponderId,
        Set<String> declinedResponderIds,
        Instant createdAt,
        Instant updatedAt,
        Instant dispatchedAt,
        Instant acceptedAt,
        Instant enRouteAt,
        Instant onSceneAt,
        Instant resolvedAt,
        List<LocationBreadcrumb> locationHistory
    ) {
        public Incident {
            locationHistory = locationHistory != null ? List.copyOf(locationHistory) : List.of();
        }

        public Incident(
            String incidentId,
            String sourceOrderId,
            String victimId,
            String victimName,
            String victimPhone,
            String homeAddress,
            EmergencyContact emergencyContact,
            IncidentCategory incidentCategory,
            PriorityLevel priorityLevel,
            SuspectStatus suspectStatus,
            List<String> tacticalFlags,
            List<String> unrecognized,
            Coordinates coordinates,
            String fullAddress,
            List<String> covertNotesHistory,
            IncidentStatus latestReportStatus,
            IncidentState state,
            boolean needsOperatorReview,
            String assignedResponderId,
            Set<String> declinedResponderIds,
            Instant createdAt,
            Instant updatedAt,
            Instant dispatchedAt,
            Instant acceptedAt,
            Instant enRouteAt,
            Instant onSceneAt,
            Instant resolvedAt
        ) {
            this(
                incidentId,
                sourceOrderId,
                victimId,
                victimName,
                victimPhone,
                homeAddress,
                emergencyContact,
                incidentCategory,
                priorityLevel,
                suspectStatus,
                tacticalFlags,
                unrecognized,
                coordinates,
                fullAddress,
                covertNotesHistory,
                latestReportStatus,
                state,
                needsOperatorReview,
                assignedResponderId,
                declinedResponderIds,
                createdAt,
                updatedAt,
                dispatchedAt,
                acceptedAt,
                enRouteAt,
                onSceneAt,
                resolvedAt,
                coordinates != null && coordinates.lat() != null && coordinates.lng() != null
                    ? List.of(new LocationBreadcrumb(
                        coordinates.lat(),
                        coordinates.lng(),
                        coordinates.accuracyMeters(),
                        coordinates.capturedAt() != null ? coordinates.capturedAt() : createdAt
                    ))
                    : List.of()
            );
        }
    }
    /**
     * @param lastSeenAt        last time the responder's device was heard from (a presence
     *                          heartbeat or a dispatch status update); null when never heard
     *                          from since this service started tracking it
     * @param unavailableReason why the unit is {@link ResponderState#UNAVAILABLE}, else null
     * @param unavailableUntil  when an UNAVAILABLE unit becomes dispatchable on its own, else null
     */
    public record ResponderUnit(
        String responderId,
        String callsign,
        ResponderState state,
        Double lat,
        Double lng,
        String assignedIncidentId,
        Instant updatedAt,
        Instant lastSeenAt,
        String unavailableReason,
        Instant unavailableUntil
    ) {
        public ResponderUnit(
            String responderId,
            String callsign,
            ResponderState state,
            Double lat,
            Double lng,
            String assignedIncidentId,
            Instant updatedAt
        ) {
            this(responderId, callsign, state, lat, lng, assignedIncidentId, updatedAt, null, null, null);
        }

        /** True when the device has not been heard from within {@code timeout} of {@code now}. */
        public boolean isStale(Instant now, java.time.Duration timeout) {
            return lastSeenAt == null || lastSeenAt.isBefore(now.minus(timeout));
        }
    }
    public record DispatchAssignment(
        String assignmentId,
        String incidentId,
        String orderId,
        String responderId,
        PriorityLevel priorityLevel,
        IncidentCategory incidentCategory,
        String status,
        String reason,
        Double distanceKm,
        Instant assignedAt,
        Instant updatedAt
    ) {}
    public record ManualAssignRequest(
        String responderId
    ) {}
    public record TriageOverrideRequest(
        String incidentCategory,
        String priorityLevel,
        String suspectStatus,
        Boolean clearOperatorReview,
        String operatorNotes,
        Boolean resetDeclinedResponders
    ) {
        public TriageOverrideRequest(
            String incidentCategory,
            String priorityLevel,
            String suspectStatus,
            Boolean clearOperatorReview,
            String operatorNotes
        ) {
            this(
                incidentCategory,
                priorityLevel,
                suspectStatus,
                clearOperatorReview,
                operatorNotes,
                null
            );
        }
    }
    public record SimulateIncidentRequest(
        String incidentId,
        String sourceOrderId,
        String victimId,
        String victimName,
        String victimPhone,
        String homeAddress,
        EmergencyContact emergencyContact,
        String incidentCategory,
        String priorityLevel,
        String suspectStatus,
        List<String> tacticalFlags,
        List<String> unrecognized,
        Coordinates coordinates,
        String fullAddress,
        String rawCovertNotes,
        String incidentStatus
    ) {}
}
