package com.pizzaco.orderservice.model;

import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class ResponderModels {

    private ResponderModels() {}

    public record ResponderPresenceRequest(
        String status,
        Double lat,
        Double lng
    ) {}

    public record ResponderPresenceEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String responderId,
        String callsign,
        String status,
        Double lat,
        Double lng
    ) {}

    public record DispatchAssignedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String priorityLevel,
        String incidentCategory,
        String suspectStatus,
        List<String> tacticalFlags,
        Map<String, Object> location,
        Map<String, Object> subject
    ) {}

    public record DispatchDecisionRequest(
        String reason,
        Double lat,
        Double lng
    ) {}

    public record DispatchStatusUpdateRequest(
        String status,
        Double lat,
        Double lng
    ) {}

    public record DispatchStatusChangedEvent(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String status,
        String reason,
        Double lat,
        Double lng
    ) {}

    /** One step of a dispatch's lifecycle as seen by the responder. */
    public record StatusChange(
        String status,
        Instant at
    ) {}

    /**
     * A dispatch in the responder's inbox: everything from {@link DispatchAssignedEvent} plus its current
     * lifecycle status and history. {@code incidentId} doubles as the dispatch id in responder URLs.
     */
    public record ResponderDispatchView(
        String eventId,
        String eventType,
        Instant occurredAt,
        String incidentId,
        String orderId,
        String responderId,
        String priorityLevel,
        String incidentCategory,
        String suspectStatus,
        List<String> tacticalFlags,
        Map<String, Object> location,
        Map<String, Object> subject,
        String status,
        List<StatusChange> statusHistory,
        Instant receivedAt,
        Instant updatedAt
    ) {}
}
