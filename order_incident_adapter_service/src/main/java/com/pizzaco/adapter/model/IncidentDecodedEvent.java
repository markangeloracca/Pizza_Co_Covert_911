package com.pizzaco.adapter.model;

import java.time.Instant;
import java.util.List;

public record IncidentDecodedEvent(
    String eventId,
    String eventType,
    Instant occurredAt,
    String incidentId,
    String sourceEventId,
    String sourceEventType,
    String sourceOrderId,
    String victimId,
    String victimPhone,
    String victimName,
    String homeAddress,
    EmergencyContact emergencyContact,
    IncidentCategory incidentCategory,
    PriorityLevel priorityLevel,
    SuspectStatus suspectStatus,
    List<String> tacticalFlags,
    List<String> unrecognized,
    Coordinates coordinates,
    String fullAddress,
    String rawCovertNotes,
    IncidentStatus incidentStatus,
    Instant decodedAt
) {
    public record EmergencyContact(
        String name,
        String phone,
        String relationship
    ) {}

    public record Coordinates(
        Double lat,
        Double lng,
        Double accuracyMeters,
        Instant capturedAt
    ) {}
}
