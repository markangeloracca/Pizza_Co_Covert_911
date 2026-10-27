package com.pizzaco.commandcenter.model;

import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public final class DomainModels {

    private DomainModels() {}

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
        Instant resolvedAt
    ) {}

    public record ResponderUnit(
        String responderId,
        String callsign,
        ResponderState state,
        Double lat,
        Double lng,
        String assignedIncidentId,
        Instant updatedAt
    ) {}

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
        String operatorNotes
    ) {}
}
